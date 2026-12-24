var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// range.mjs
var MAX_DIGITS = 16;
function int(s) {
  if (s.length === 0 || s.length > MAX_DIGITS) return null;
  const n = Number(s);
  if (!Number.isSafeInteger(n) || n < 0) return null;
  return n;
}
__name(int, "int");
function parseByteRange(header, size) {
  if (header == null) return null;
  const raw = String(header).trim();
  if (!raw) return null;
  if (raw.includes(",")) return null;
  const m = /^bytes=(\d*)-(\d*)$/i.exec(raw);
  if (!m) return null;
  if (!Number.isSafeInteger(size) || size < 0) return null;
  const a = m[1], b = m[2];
  if (a === "" && b === "") return null;
  let start;
  let end;
  if (a === "") {
    const suffix = int(b);
    if (suffix == null || suffix === 0 || size === 0) return "unsatisfiable";
    start = size > suffix ? size - suffix : 0;
    end = size - 1;
  } else {
    start = int(a);
    if (start == null) return null;
    if (start >= size) return "unsatisfiable";
    if (b === "") end = size === 0 ? -1 : size - 1;
    else {
      end = int(b);
      if (end == null) return null;
    }
    if (end < start) return "unsatisfiable";
    if (end >= size) end = size - 1;
  }
  if (end < start) return "unsatisfiable";
  return { start, end };
}
__name(parseByteRange, "parseByteRange");
function partName(index) {
  const n = index >>> 0;
  return String(n).padStart(6, "0");
}
__name(partName, "partName");
function chunkSpan(start, end, chunk) {
  if (!Number.isSafeInteger(chunk) || chunk < 1) throw new Error("chunk");
  return { first: Math.floor(start / chunk), last: Math.floor(end / chunk) };
}
__name(chunkSpan, "chunkSpan");

// worker.mjs
var MAX_BUFFER_CHUNKS = 40;
var MAX_CHUNK = 1024 * 1024;
function notFound() {
  return new Response("Not found", {
    status: 404,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff"
    }
  });
}
__name(notFound, "notFound");
function cors(headers, etag) {
  headers.set("accept-ranges", "bytes");
  headers.set("access-control-allow-origin", "*");
  headers.set("access-control-expose-headers", "Content-Range, Accept-Ranges, Content-Length, ETag");
  headers.set("content-type", "application/vnd.pmtiles");
  headers.set("cache-control", "public, max-age=31536000, immutable");
  if (etag) headers.set("etag", etag);
  return headers;
}
__name(cors, "cors");
function unsatisfiable(size, etag) {
  const headers = cors(new Headers(), etag);
  headers.set("content-range", `bytes */${size}`);
  headers.set("content-length", "0");
  return new Response(null, { status: 416, headers });
}
__name(unsatisfiable, "unsatisfiable");
function rangeHeaders(start, end, size, etag) {
  const headers = cors(new Headers(), etag);
  headers.set("content-range", `bytes ${start}-${end}/${size}`);
  headers.set("content-length", String(end - start + 1));
  return headers;
}
__name(rangeHeaders, "rangeHeaders");
async function readIndex(env, indexUrl) {
  const res = await env.ASSETS.fetch(new Request(indexUrl, { method: "GET" }));
  if (!res.ok) {
    await res.body?.cancel();
    return null;
  }
  const text = await res.text();
  let meta;
  try {
    meta = JSON.parse(text);
  } catch {
    return null;
  }
  if (!meta || meta.v !== 1) return null;
  if (!Number.isSafeInteger(meta.size) || meta.size < 0) return null;
  if (!Number.isSafeInteger(meta.chunk) || meta.chunk < 1 || meta.chunk > MAX_CHUNK) return null;
  return meta;
}
__name(readIndex, "readIndex");
async function readPart(env, partUrl) {
  const res = await env.ASSETS.fetch(new Request(partUrl, { method: "GET" }));
  if (!res.ok) {
    await res.body?.cancel();
    return null;
  }
  return new Uint8Array(await res.arrayBuffer());
}
__name(readPart, "readPart");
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
__name(sliceChunks, "sliceChunks");
function streamChunks(env, origin, pathname, chunk, start, end) {
  const { first, last } = chunkSpan(start, end, chunk);
  let next = first;
  return new ReadableStream({
    async pull(controller) {
      if (next > last) {
        controller.close();
        return;
      }
      const i = next++;
      const partUrl = new URL(`${pathname}.r/${partName(i)}`, origin);
      const buf = await readPart(env, partUrl);
      if (!buf) {
        controller.error(new Error("missing pmtiles part"));
        return;
      }
      const base = i * chunk;
      const from = Math.max(start, base) - base;
      const to = Math.min(end + 1, base + buf.length) - base;
      if (to < from) {
        controller.error(new Error("bad pmtiles part"));
        return;
      }
      controller.enqueue(buf.slice(from, to));
      if (next > last) controller.close();
    }
  });
}
__name(streamChunks, "streamChunks");
async function etagOf(env, fileUrl) {
  const head = await env.ASSETS.fetch(new Request(fileUrl, { method: "HEAD" }));
  await head.body?.cancel();
  return head.ok ? head.headers.get("etag") : null;
}
__name(etagOf, "etagOf");
async function servePmtiles(request, env, url) {
  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-methods": "GET, HEAD, OPTIONS",
        "access-control-allow-headers": "Range, If-Range",
        "access-control-expose-headers": "Content-Range, Accept-Ranges, Content-Length, ETag",
        "access-control-max-age": "86400"
      }
    });
  }
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { "cache-control": "no-store", allow: "GET, HEAD, OPTIONS" } });
  }
  const pathname = url.pathname;
  const indexUrl = new URL(`${pathname}.r.json`, url.origin);
  const meta = await readIndex(env, indexUrl);
  if (!meta) {
    const fileUrl2 = new URL(pathname, url.origin).toString();
    if (request.headers.has("range")) {
      return new Response("pmtiles range index missing", {
        status: 502,
        headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }
      });
    }
    const full = await env.ASSETS.fetch(new Request(fileUrl2, { method: request.method === "HEAD" ? "HEAD" : "GET" }));
    if (!full.ok) {
      await full.body?.cancel();
      return notFound();
    }
    const headers2 = new Headers(full.headers);
    headers2.delete("accept-ranges");
    return new Response(request.method === "HEAD" ? null : full.body, { status: full.status, headers: headers2 });
  }
  const fileUrl = new URL(pathname, url.origin).toString();
  const etag = await etagOf(env, fileUrl);
  const header = request.headers.get("range");
  if (!header) {
    const full = await env.ASSETS.fetch(new Request(fileUrl, { method: "GET" }));
    if (!full.ok) return full;
    const headers2 = cors(new Headers(), etag);
    headers2.set("content-length", String(meta.size));
    return new Response(request.method === "HEAD" ? null : full.body, { status: 200, headers: headers2 });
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
        headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }
      });
    }
    return new Response(body, { status: 206, headers });
  }
  return new Response(streamChunks(env, url.origin, pathname, meta.chunk, start, end), { status: 206, headers });
}
__name(servePmtiles, "servePmtiles");
function isStaticMiss(pathname) {
  const base = pathname.split("/").pop() ?? "";
  const dot = base.lastIndexOf(".");
  if (dot <= 0) return false;
  return /^[A-Za-z0-9]{1,8}$/.test(base.slice(dot + 1));
}
__name(isStaticMiss, "isStaticMiss");
function shellHeaders(src) {
  const headers = new Headers(src);
  headers.set("cache-control", "no-cache");
  headers.delete("accept-ranges");
  return headers;
}
__name(shellHeaders, "shellHeaders");
async function spa(request, env, url) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { allow: "GET, HEAD", "cache-control": "no-store" } });
  }
  const headers = new Headers(request.headers);
  headers.delete("range");
  const index = await env.ASSETS.fetch(new Request(new URL("/index.html", url.origin), { method: "GET", headers }));
  if (index.status === 304) {
    await index.body?.cancel();
    return new Response(null, { status: 304, headers: shellHeaders(index.headers) });
  }
  if (!index.ok) {
    await index.body?.cancel();
    return notFound();
  }
  return new Response(request.method === "HEAD" ? null : index.body, { status: 200, headers: shellHeaders(index.headers) });
}
__name(spa, "spa");
function byteRange(header, size) {
  const m = /^bytes=(\d+)-(\d+)$/.exec(header.trim());
  if (!m) return null;
  const start = Number(m[1]);
  let end = Number(m[2]);
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end < start) return null;
  if (start >= size) return "unsatisfiable";
  if (end >= size) end = size - 1;
  return { start, end };
}
__name(byteRange, "byteRange");
async function serveRangedAsset(request, env, url) {
  const headers = new Headers(request.headers);
  headers.delete("if-none-match");
  headers.delete("if-modified-since");
  headers.delete("range");
  const full = await env.ASSETS.fetch(new Request(url, { method: "GET", headers }));
  if (!full.ok || !full.body) return full;
  const buf = new Uint8Array(await full.arrayBuffer());
  const parsed = byteRange(request.headers.get("range") || "", buf.length);
  const etag = full.headers.get("etag");
  const type = full.headers.get("content-type");
  if (parsed === "unsatisfiable") {
    const h2 = shellHeaders(full.headers);
    h2.set("content-range", `bytes */${buf.length}`);
    h2.set("content-length", "0");
    return new Response(null, { status: 416, headers: h2 });
  }
  if (parsed == null) {
    const h2 = shellHeaders(full.headers);
    h2.set("content-length", String(buf.length));
    return new Response(request.method === "HEAD" ? null : buf, { status: 200, headers: h2 });
  }
  const { start, end } = parsed;
  const h = new Headers();
  if (type) h.set("content-type", type);
  if (etag) h.set("etag", etag);
  h.set("cache-control", full.headers.get("cache-control") || "no-cache");
  h.set("content-range", `bytes ${start}-${end}/${buf.length}`);
  h.set("content-length", String(end - start + 1));
  const body = buf.subarray(start, end + 1);
  return new Response(request.method === "HEAD" ? null : body, { status: 206, headers: h });
}
__name(serveRangedAsset, "serveRangedAsset");
function stamp(res) {
  const headers = new Headers(res.headers);
  headers.set("x-ultredex-worker", "1");
  const empty = res.status === 204 || res.status === 205 || res.status === 304;
  return new Response(empty ? null : res.body, { status: res.status, statusText: res.statusText, headers });
}
__name(stamp, "stamp");
var worker_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path === "/api/health" && (request.method === "GET" || request.method === "HEAD")) {
      const body = JSON.stringify({ ok: true, static: true, build: "udx.092 dex092", dv: "udx045", db: null });
      return stamp(new Response(request.method === "HEAD" ? null : body, {
        status: 200,
        headers: { "content-type": "application/json", "cache-control": "no-store" }
      }));
    }
    if (path.startsWith("/api/")) {
      return stamp(new Response(JSON.stringify({ ok: false, error: "static_only" }), {
        status: 404,
        headers: { "content-type": "application/json", "cache-control": "no-store" }
      }));
    }
    if (path.endsWith(".pmtiles")) return stamp(await servePmtiles(request, env, url));
    if (path === "/app.js" && request.headers.has("range")) return stamp(await serveRangedAsset(request, env, url));
    if (path.startsWith("/snap/")) return stamp(notFound());
    if (isStaticMiss(path)) {
      const asset = await env.ASSETS.fetch(request);
      if (asset.ok || asset.status === 304) return stamp(asset);
      await asset.body?.cancel();
      return stamp(notFound());
    }
    return stamp(await spa(request, env, url));
  }
};
export {
  worker_default as default
};
//# sourceMappingURL=worker.js.map
