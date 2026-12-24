// udx.033: serve precompressed static files (written by tools/precompress.mjs next to each original).
// For a GET/HEAD of a compressible file under ./public, picks <file>.br or <file>.gz by the request's Accept-Encoding
// (q-values honoured, q=0 refuses; br preferred over gzip at equal q), and answers with the ORIGINAL Content-Type,
// Content-Encoding, Vary: Accept-Encoding and the compressed Content-Length. Without a usable encoding, or for a Range
// request (PMTiles and other byte-range reads always get the identity bytes), it falls through to serveStatic, which
// sends the uncompressed original; Vary is still set on compressible files so caches keep the variants apart.
import type { Context, Next } from "hono";
import { getMimeType } from "hono/utils/mime";
import { createReadStream, statSync, type Stats } from "node:fs";
import { Readable } from "node:stream";
import { join, normalize } from "node:path";

const COMPRESSIBLE = /\.(json|js|css|html|svg|txt|map|tsv|csv|geojson|xml)$/i;
const ENC: [string, string][] = [["br", ".br"], ["gzip", ".gz"]];

export function acceptedEncodings(header: string | undefined): Map<string, number> {
  const out = new Map<string, number>();
  for (const part of (header ?? "").split(",")) {
    const [name, ...params] = part.trim().toLowerCase().split(";");
    if (!name) continue;
    let q = 1;
    for (const p of params) { const m = /^\s*q\s*=\s*([0-9.]+)\s*$/.exec(p); if (m) q = Number(m[1]); }
    out.set(name, Number.isFinite(q) ? q : 0);
  }
  return out;
}
/** Best encoding the client accepts among those we have files for, or null (identity). */
export function pickEncoding(header: string | undefined, have: (enc: string) => boolean): string | null {
  const acc = acceptedEncodings(header);
  let best: string | null = null, bq = 0;
  for (const [enc] of ENC) {
    const q = acc.get(enc) ?? (acc.has("*") ? acc.get("*")! : 0);
    if (q > bq && have(enc)) { best = enc; bq = q; } // strict >: br wins ties (listed first)
  }
  return best;
}
const stat = (p: string): Stats | undefined => { try { const s = statSync(p); return s.isFile() ? s : undefined; } catch { return undefined; } };

export function precompressed(opts: { root: string; index?: string; path?: string; cacheControl: (path: string) => string }) {
  return async (c: Context, next: Next) => {
    if (c.req.method !== "GET" && c.req.method !== "HEAD") return next();
    let rel: string;
    try { rel = opts.path ?? decodeURIComponent(c.req.path); } catch { return next(); }
    if (!opts.path && (/(?:^|[\/\\])\.{1,2}(?:$|[\/\\])|[\/\\]{2,}|\\/.test(rel))) return next();
    if (!opts.path && rel.endsWith("/")) rel += opts.index ?? "index.html";
    const file = opts.path ? normalize(opts.path) : join(opts.root, rel);
    const os = COMPRESSIBLE.test(file) ? stat(file) : undefined;
    if (!os) return next();
    c.header("Vary", "Accept-Encoding");
    if (c.req.header("range")) return next();
    // a variant counts only if it is not older than the original (precompress.mjs gives it the original's mtime), so an
    // original rewritten without re-running precompress is served as identity, never as a stale variant
    const fresh = (e: string) => { const v = stat(file + ENC.find(([n]) => n === e)![1]); return !!v && v.mtimeMs >= os.mtimeMs - 1; };
    const enc = pickEncoding(c.req.header("accept-encoding"), fresh);
    if (!enc) return next();
    const vf = file + ENC.find(([n]) => n === enc)![1];
    const vs = stat(vf)!;
    c.header("Content-Type", getMimeType(file) ?? "application/octet-stream");
    c.header("Content-Encoding", enc);
    c.header("Content-Length", String(vs.size));
    c.header("Last-Modified", vs.mtime.toUTCString());
    c.header("Cache-Control", opts.cacheControl(file));
    if (c.req.method === "HEAD") return c.body(null, 200);
    return c.body(Readable.toWeb(createReadStream(vf)) as any, 200);
  };
}

// udx.056 (speed audit 2026-11-01): the app shell (html, js, css, leaflet, current.json; Cache-Control no-cache) gets a
// strong ETag per representation (size + mtime of the file actually sent, plus the encoding), and a revalidation with a
// matching If-None-Match (or, without one, an If-Modified-Since not older than the file) is answered 304 with no body.
// It picks the representation exactly as precompressed() and serveStatic() below it will (same fresh-variant rule), so the
// ETag always names the bytes a 200 would send. Range requests and /snap/* (immutable, hashed) are left alone.
export function etagOf(st: Stats, enc: string | null): string {
  return `"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}${enc ? "-" + enc : ""}"`;
}
export function inmMatches(header: string, etag: string): boolean {
  const bare = etag.replace(/^W\//, "");
  return header.split(",").some((t) => { const x = t.trim(); return x === "*" || x.replace(/^W\//, "") === bare; });
}
export function conditional(opts: { root: string; index?: string; path?: string; cacheControl: (path: string) => string }) {
  return async (c: Context, next: Next) => {
    if (c.req.method !== "GET" && c.req.method !== "HEAD") return next();
    if (c.req.header("range")) return next();
    let rel: string;
    try { rel = opts.path ?? decodeURIComponent(c.req.path); } catch { return next(); }
    if (!opts.path && (rel.startsWith("/snap/") || /(?:^|[\/\\])\.{1,2}(?:$|[\/\\])|[\/\\]{2,}|\\/.test(rel))) return next();
    let file = opts.path ? normalize(opts.path) : join(opts.root, rel);
    let os = stat(file);
    if (!os && !opts.path) { try { if (statSync(file).isDirectory()) { file = join(file, opts.index ?? "index.html"); os = stat(file); } } catch { /* not found */ } }
    if (!os) return next();
    let st: Stats = os, enc: string | null = null;
    if (COMPRESSIBLE.test(file)) {
      const fresh = (e: string) => { const v = stat(file + ENC.find(([n]) => n === e)![1]); return !!v && v.mtimeMs >= os!.mtimeMs - 1; };
      enc = pickEncoding(c.req.header("accept-encoding"), fresh);
      if (enc) st = stat(file + ENC.find(([n]) => n === enc)![1])!;
    }
    const etag = etagOf(st, enc);
    c.header("ETag", etag);
    const inm = c.req.header("if-none-match"), ims = c.req.header("if-modified-since");
    const notModified = inm != null ? inmMatches(inm, etag) : ims != null && !Number.isNaN(Date.parse(ims)) && Math.floor(st.mtimeMs / 1000) <= Math.floor(Date.parse(ims) / 1000);
    if (!notModified) return next();
    if (COMPRESSIBLE.test(file)) c.header("Vary", "Accept-Encoding");
    c.header("Cache-Control", opts.cacheControl(file));
    c.header("Last-Modified", st.mtime.toUTCString());
    return c.body(null, 304);
  };
}

