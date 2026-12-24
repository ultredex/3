// udx.033: precompressed static files. Writes <file>.br (brotli q11) and <file>.gz (gzip -9) next to every compressible
// file under the given paths (default: public/ app assets + the current snapshot). The uncompressed original is ALWAYS
// kept (src/server.ts falls back to it when the client sends no usable Accept-Encoding). Skips: files < 1 KB, files that
// are already compressed (.gz shapes, .br, .pmtiles, images), and variants that would not be smaller. A variant is
// rewritten only when it is missing or older than its source, so re-running is cheap. Local only, no network.
// Usage: node tools/precompress.mjs [path ...]   (paths relative to the app dir; directories are walked)
import { readFileSync, writeFileSync, statSync, readdirSync, existsSync, utimesSync } from "node:fs";
import { join, relative, resolve, dirname } from "node:path";
import { brotliCompressSync, gzipSync, constants as Z } from "node:zlib";
import { fileURLToPath } from "node:url";

const APP = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const COMPRESSIBLE = /\.(json|js|css|html|svg|txt|map|tsv|csv|geojson|xml)$/i;
export const MIN_BYTES = 1024;

function* walk(p) {
  const st = statSync(p);
  if (st.isDirectory()) { for (const n of readdirSync(p).sort()) yield* walk(join(p, n)); }
  else if (st.isFile()) yield p;
}
function fresh(variant, srcMtime) { try { return statSync(variant).mtimeMs >= srcMtime - 1; } catch { return false; } }

export function precompress(paths, log = console.log) {
  const t = { files: 0, raw: 0, br: 0, gz: 0, written: 0, skipped_small: 0, kept_identity: 0 };
  for (const root of paths) {
    const abs = resolve(APP, root);
    if (!existsSync(abs)) continue;
    for (const f of walk(abs)) {
      if (!COMPRESSIBLE.test(f)) continue;
      const st = statSync(f);
      if (st.size < MIN_BYTES) { t.skipped_small++; continue; }
      t.files++; t.raw += st.size;
      let buf = null;
      for (const [ext, make] of [[".br", (b) => brotliCompressSync(b, { params: { [Z.BROTLI_PARAM_QUALITY]: 11, [Z.BROTLI_PARAM_SIZE_HINT]: b.length } })],
                                 [".gz", (b) => gzipSync(b, { level: 9 })]]) {
        const v = f + ext;
        if (!fresh(v, st.mtimeMs)) {
          buf ??= readFileSync(f);
          const out = make(buf);
          if (out.length >= buf.length) { t.kept_identity++; continue; }
          writeFileSync(v, out); utimesSync(v, st.atime, st.mtime); t.written++;
        }
        if (existsSync(v)) t[ext.slice(1)] += statSync(v).size;
      }
    }
  }
  log(`precompress: ${t.files} files ${(t.raw / 1e3).toFixed(1)} KB -> br ${(t.br / 1e3).toFixed(1)} KB, gz ${(t.gz / 1e3).toFixed(1)} KB; ${t.written} variants written, ${t.skipped_small} small files left as is`);
  return t;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let paths = process.argv.slice(2);
  if (!paths.length) {
    // udx.047: a new snapshot changes the boot URLs, so refresh the index.html preload hints first
    (await import("./preload_hints.mjs")).writePreloadHints();
    const cur = JSON.parse(readFileSync(join(APP, "public/current.json"), "utf8"));
    const dv = cur.manifest.split("/")[2];
    paths = ["public/index.html", "public/app.js", "public/app.css", "public/lib", `public/snap/${dv}`];
  }
  precompress(paths);
  if (!process.argv.slice(2).length) (await import("./check_preload.mjs")).assertPreload(); // dex069 (UDX-033)
}
