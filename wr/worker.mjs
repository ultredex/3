// UDX-L01: Workers static assets ignore Range and answer 200 with the whole
// object. PMTiles then draws nothing. This Worker runs only for *.pmtiles
// (and for asset misses) and answers a single byte range with 206.
//
// It never reads an archive into memory. Deploy writes fixed-size sidecars
// next to each archive (`*.pmtiles.r/000000` … and `*.pmtiles.r.json`). A
// range request fetches only the chunks that overlap that range. A range
// that is the entire file is the original asset's body, passed through.
//
// Free plan: 10 ms CPU per request, 100k Worker requests/day, 50 subrequests,
// 128 MB. Chunk fetches go through the assets binding (not counted as
// external subrequests). A map tile is one or two 64 KiB chunks, copied
// once — well under 10 ms. The Worker does not run for HTML, JSON, or JS.

import { chunkSpan, parseByteRange, partName } from "./range.mjs";
import { healthResponse } from "./health.mjs";

const MAX_BUFFER_CHUNKS = 40; // 40 × 64 KiB = 2.5 MiB held at once
const MAX_CHUNK = 1024 * 1024;

function notFound() {
  return new Response("Not found", {
    status: 404,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}

// A filename with an extension is a static asset (hashed JS/CSS, JSON, gz, …).
// The asset layer only invokes this Worker on a miss. Answer 404. index.html
// on that URL is not a script, and a year-long immutable cache would stick.
function isAssetPath(pathname) {
  const base = pathname.split("/").pop() ?? "";
  const dot = base.lastIndexOf(".");
  if (dot <= 0) return false;
  return /^[A-Za-z0-9]{1,16}$/.test(base.slice(dot + 1));
}

function cors(headers, etag) {
  headers.set("accept-ranges", "bytes");
  headers.set("access-control-allow-origin", "*");
  headers.set("access-control-expose-headers", "Content-Range, Accept-Ranges, Content-Length, ETag");
  headers.set("content-type", "application/vnd.pmtiles");
  headers.set("cache-control", "public, max-age=31536000, immutable");
  if (etag) headers.set("etag", etag);
  return headers;
}

function unsatisfiable(size, etag) {
  const headers = cors(new Headers(), etag);
  headers.set("content-range", `bytes */${size}`);
  headers.set("content-length", "0");
  return new Response(null, { status: 416, headers });
}

function rangeHeaders(start, end, size, etag) {
  const headers = cors(new Headers(), etag);
  headers.set("content-range", `bytes ${start}-${end}/${size}`);
  headers.set("content-length", String(end - start + 1));
  return headers;
}

async function readIndex(env, indexUrl) {
  const res = await env.ASSETS.fetch(new Request(indexUrl, { method: "GET" }));
  if (!res.ok) {
    await res.body?.cancel();
    return null;
  }
  const text = await res.text();
  let meta;
  try { meta = JSON.parse(text); } catch { return null; }
  if (!meta || meta.v !== 1) return null;
  if (!Number.isSafeInteger(meta.size) || meta.size < 0) return null;
  if (!Number.isSafeInteger(meta.chunk) || meta.chunk < 1 || meta.chunk > MAX_CHUNK) return null;
  return meta;
}

async function readPart(env, partUrl) {
  const res = await env.ASSETS.fetch(new Request(partUrl, { method: "GET" }));
  if (!res.ok) {
    await res.body?.cancel();
    return null;
  }
  return new Uint8Array(await res.arrayBuffer());
}

async function sliceChunks(env, origin, pathname, chunk, start, end) {
  const { first, last } = chunkSpan(start, end, chunk);
  const out = new Uint8Array(end - start + 1);
  let pos = 0;
  for (let i = first; i <= last; i++) {
    const partUrl = new URL(`${pathname}.r/${partName(i)}`, origin);
    const buf = await readPart(env, partUrl);
    if (!buf) return null;
    const base = i * chunk;
    const from = Math.max(start, base) - base;
    const to = Math.min(end + 1, base + buf.length) - base;
    if (to < from) return null;
    out.set(buf.subarray(from, to), pos);
    pos += to - from;
  }
  return pos === out.length ? out : null;
}

function streamChunks(env, origin, pathname, chunk, start, end) {
  const { first, last } = chunkSpan(start, end, chunk);
  let next = first;
  return new ReadableStream({
    async pull(controller) {
      if (next > last) { controller.close(); return; }
      const i = next++;
      const partUrl = new URL(`${pathname}.r/${partName(i)}`, origin);
      const buf = await readPart(env, partUrl);
      if (!buf) { controller.error(new Error("missing pmtiles part")); return; }
      const base = i * chunk;
      const from = Math.max(start, base) - base;
      const to = Math.min(end + 1, base + buf.length) - base;
      if (to < from) { controller.error(new Error("bad pmtiles part")); return; }
      controller.enqueue(buf.slice(from, to));
      if (next > last) controller.close();
    },
  });
}

async function etagOf(env, fileUrl) {
  const head = await env.ASSETS.fetch(new Request(fileUrl, { method: "HEAD" }));
  await head.body?.cancel();
  return head.ok ? head.headers.get("etag") : null;
}

async function servePmtiles(request, env, url) {
  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-methods": "GET, HEAD, OPTIONS",
        "access-control-allow-headers": "Range, If-Range",
        "access-control-expose-headers": "Content-Range, Accept-Ranges, Content-Length, ETag",
        "access-control-max-age": "86400",
      },
    });
  }
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { "cache-control": "no-store", allow: "GET, HEAD, OPTIONS" } });
  }

  const pathname = url.pathname;
  const indexUrl = new URL(`${pathname}.r.json`, url.origin);
  const meta = await readIndex(env, indexUrl);
  if (!meta) {
    // Sidecars are required for a truthful range response. Never answer
    // Range by streaming the whole archive (that is the outage), and do not
    // advertise Accept-Ranges. A missing archive is a plain 404, same as any
    // other /snap miss (not the SPA page, and not cached for a year).
    const fileUrl = new URL(pathname, url.origin).toString();
    if (request.headers.has("range")) {
      return new Response("pmtiles range index missing", {
        status: 502,
        headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
      });
    }
    const full = await env.ASSETS.fetch(new Request(fileUrl, { method: request.method === "HEAD" ? "HEAD" : "GET" }));
    if (!full.ok) {
      await full.body?.cancel();
      return notFound();
    }
    const headers = new Headers(full.headers);
    headers.delete("accept-ranges");
    return new Response(request.method === "HEAD" ? null : full.body, { status: full.status, headers });
  }

  const fileUrl = new URL(pathname, url.origin).toString();
  const etag = await etagOf(env, fileUrl);
  const header = request.headers.get("range");
  if (!header) {
    const full = await env.ASSETS.fetch(new Request(fileUrl, { method: "GET" }));
    if (!full.ok) return full;
    const headers = cors(new Headers(), etag);
    headers.set("content-length", String(meta.size));
    return new Response(request.method === "HEAD" ? null : full.body, { status: 200, headers });
  }

  const parsed = parseByteRange(header, meta.size);
  if (parsed == null || parsed === "unsatisfiable") return unsatisfiable(meta.size, etag);

  const { start, end } = parsed;
  const headers = rangeHeaders(start, end, meta.size, etag);
  if (request.method === "HEAD") return new Response(null, { status: 206, headers });

  const span = end - start + 1;
  if (span === meta.size) {
    const full = await env.ASSETS.fetch(new Request(fileUrl, { method: "GET" }));
    if (!full.ok || !full.body) return notFound();
    return new Response(full.body, { status: 206, headers });
  }

  const { first, last } = chunkSpan(start, end, meta.chunk);
  const parts = last - first + 1;
  if (parts <= MAX_BUFFER_CHUNKS) {
    const body = await sliceChunks(env, url.origin, pathname, meta.chunk, start, end);
    if (!body) {
      return new Response("pmtiles range unavailable", {
        status: 502,
        headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
      });
    }
    return new Response(body, { status: 206, headers });
  }
  return new Response(streamChunks(env, url.origin, pathname, meta.chunk, start, end), { status: 206, headers });
}

async function spa(request, env, url) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { allow: "GET, HEAD", "cache-control": "no-store" } });
  }
  const index = await env.ASSETS.fetch(new Request(new URL("/index.html", url.origin), { method: "GET" }));
  if (!index.ok) return notFound();
  const headers = new Headers(index.headers);
  headers.set("cache-control", "no-cache");
  headers.delete("accept-ranges");
  return new Response(request.method === "HEAD" ? null : index.body, { status: 200, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path === "/api/health") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return new Response("Method not allowed", { status: 405, headers: { allow: "GET, HEAD", "cache-control": "no-store" } });
      }
      const res = await healthResponse(env, request.url);
      if (request.method === "HEAD") {
        await res.body?.cancel();
        return new Response(null, { status: res.status, headers: res.headers });
      }
      return res;
    }
    if (path.endsWith(".pmtiles")) return servePmtiles(request, env, url);
    // Asset misses land here (not_found_handling: none). Existing files are
    // served by the asset layer and never reach this branch. Extensionless
    // page routes still get the SPA shell. A missing hashed asset
    // (app.dex999.<hash>.js, *.json, *.gz, …) is a short 404 with no-store.
    if (path.startsWith("/snap/") || isAssetPath(path)) return notFound();
    // A missing candidate photo is its own 404. _headers marks /img/cand/*
    // immutable, so a miss must not keep that header.
    if (path.startsWith("/img/cand/")) return notFound();
    return spa(request, env, url);
  },
};
