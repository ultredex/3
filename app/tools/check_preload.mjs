// udx.066 / dex069 (udx148, UDX-033): guard that the index.html boot preload hints (tools/preload_hints.mjs) name exactly the
// URLs boot() will fetch for the CURRENT public/current.json, and that index.html.br/.gz are fresh copies of index.html.
// Background: udx.065g (dex068) moved current.json to a new manifest (tools/people_shape.mjs) but index.html was never
// re-hinted, so the early fetch asked for the old manifest and boot fetched the new one (udx.047 failed in both engines).
// Run by build_web.mjs, precompress.mjs (CLI), people_shape.mjs and restart-*.sh; exits 1 on any mismatch. Local only.
// Usage: node tools/check_preload.mjs
import { readFileSync, existsSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { brotliDecompressSync, gunzipSync } from "node:zlib";
import { bootUrls, CUR_INLINE, readCurrent } from "./preload_hints.mjs";

const APP = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export function checkPreload() {
  const f = join(APP, "public/index.html"), html = readFileSync(f);
  const m = html.toString("utf8").match(/window\.__udxPre=\{\};(\[[^\]]*\])\.forEach/);
  const errs = [];
  const want = bootUrls();
  const got = m ? JSON.parse(m[1]) : null;
  if (!got) errs.push("no __udxPre hint list in public/index.html");
  else if (JSON.stringify(got) !== JSON.stringify(want)) errs.push(`hints ${JSON.stringify(got)} != boot URLs ${JSON.stringify(want)}`);
  // dex072 (udx164): the inline window.__udxCur must equal public/current.json (both no-cache, written together)
  const ci = html.toString("utf8").match(/;window\.__udxCur=(\{[^<]*?\})(?=;Promise\.|<\/script>)/);
  if (CUR_INLINE) { if (!ci) errs.push("no inline window.__udxCur in public/index.html"); else if (JSON.stringify(JSON.parse(ci[1])) !== JSON.stringify(readCurrent())) errs.push("inline __udxCur != public/current.json"); }
  else if (ci) errs.push("inline __udxCur present but UDX_CUR_INLINE=0");
  for (const u of want) if (u !== "/current.json" && !existsSync(join(APP, "public", u))) errs.push(`boot file missing: ${u}`);
  for (const [ext, dec] of [[".br", brotliDecompressSync], [".gz", gunzipSync]]) {
    if (!existsSync(f + ext)) continue;
    if (!dec(readFileSync(f + ext)).equals(html)) errs.push(`public/index.html${ext} is stale (does not decompress to index.html)`);
  }
  return { ok: errs.length === 0, errs, urls: want };
}

export function assertPreload(log = console.log) {
  const r = checkPreload();
  if (!r.ok) throw new Error("check_preload: " + r.errs.join("; "));
  log(`check_preload: ok (${r.urls.length} hints match boot, index.html variants fresh)`);
  return r;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = checkPreload();
  console.log(r.ok ? `check_preload: ok ${JSON.stringify(r.urls)}` : "check_preload: FAIL\n  " + r.errs.join("\n  "));
  process.exit(r.ok ? 0 : 1);
}
