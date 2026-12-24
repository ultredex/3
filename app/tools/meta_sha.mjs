// dex071 (udx160, UDX-034): meta.<h>.json "sha256" must cover every snapshot file (udx.035 meta_rule: "every snapshot file
// except this file and the manifest"). Files written after the export (people_shape.mjs's people file, split_geo_index,
// split_cousub_county, list points, postal copy) kept the export's meta, so the table missed them (the bugs udx.035 case
// failed on search/people.abc4e6b5.json in dex069/dex070). This walks the current snapshot dir, keeps every existing entry
// (and checks it still matches its bytes), adds the missing ones, writes a NEW meta.<sha256[:8]>.json (+.gz/.br) and a NEW
// manifest naming it, points current.json at the new manifest (keeps manifest_*_base keys), then re-hints, re-precompresses
// index.html and runs check_preload. Old files are kept and never written through a hard link (new names only).
// Skipped: manifest.*.json, meta.*.json, and .br/.gz siblings of a file that exists (served variants of the same bytes).
// Usage: node tools/meta_sha.mjs [--dry] [--no-hints]
import { readFileSync, writeFileSync, existsSync, renameSync, readdirSync, statSync } from "node:fs";
import { join, dirname, resolve, relative } from "node:path";
import { createHash } from "node:crypto";
import { gzipSync, brotliCompressSync, constants as Z } from "node:zlib";
import { fileURLToPath } from "node:url";
const APP = resolve(dirname(fileURLToPath(import.meta.url)), ".."), PUB = join(APP, "public");

export async function refreshMeta({ dry = false, hints = true, log = console.log } = {}) {
  const curP = join(PUB, "current.json"), cur = JSON.parse(readFileSync(curP, "utf8"));
  const SNAP = join(PUB, dirname(cur.manifest)), M = JSON.parse(readFileSync(join(PUB, cur.manifest), "utf8"));
  const meta = JSON.parse(readFileSync(join(SNAP, M.meta), "utf8")), old = meta.sha256 ?? {};
  const all = []; (function w(d) { for (const n of readdirSync(d).sort()) { const p = join(d, n); statSync(p).isDirectory() ? w(p) : all.push(relative(SNAP, p)); } })(SNAP);
  const have = new Set(all);
  const want = all.filter((p) => !/^(manifest|meta)\.[0-9a-f]{8}\.json(\.br|\.gz)?$/.test(p) && !(/\.(br|gz)$/.test(p) && have.has(p.replace(/\.(br|gz)$/, ""))));
  const sha = {}, bad = [], added = [];
  for (const p of want) {
    const h = createHash("sha256").update(readFileSync(join(SNAP, p))).digest("hex");
    if (p in old && old[p] !== h) bad.push(p);
    if (!(p in old)) added.push(p);
    sha[p] = h;
  }
  const gone = Object.keys(old).filter((p) => !have.has(p));
  const paths = [...Object.values(M.files), ...Object.values(M.files_lazy ?? {})], uncovered = paths.filter((p) => !sha[p]);
  const groups = {}; for (const p of added) { const k = p.includes("/") ? p.split("/").slice(0, 2).join("/") : p; groups[k] = (groups[k] ?? 0) + 1; }
  const stats = { files: all.length, covered: want.length, kept: want.length - added.length, added: added.length, groups, mismatched: bad, gone, uncovered };
  if (bad.length || gone.length || uncovered.length) { log(JSON.stringify(stats)); throw new Error("meta_sha: existing sha256 entries do not match the snapshot"); }
  // keep the export's key order for kept entries, then the added ones sorted
  const ordered = {}; for (const p of Object.keys(old)) ordered[p] = sha[p]; for (const p of added.sort()) ordered[p] = sha[p];
  const nm = { ...meta, sha256: ordered, meta_rule: meta.meta_rule, sha256_refresh: "dex071 (UDX-034): tools/meta_sha.mjs adds files written after the export" };
  const mb = Buffer.from(JSON.stringify(nm)), mfn = `meta.${createHash("sha256").update(mb).digest("hex").slice(0, 8)}.json`;
  const mj = { ...M, meta: mfn }, jb = Buffer.from(JSON.stringify(mj));
  const jfn = `manifest.${createHash("sha1").update(jb).digest("hex").slice(0, 8)}.json`;
  log(JSON.stringify({ ...stats, meta: [M.meta, mfn], manifest: [cur.manifest, jfn], meta_bytes: [readFileSync(join(SNAP, M.meta)).length, mb.length] }));
  if (dry || mfn === M.meta) return { ...stats, changed: false };
  const wr3 = (p, b) => { if (existsSync(p)) return; writeFileSync(p, b); writeFileSync(p + ".gz", gzipSync(b, { level: 9 })); writeFileSync(p + ".br", brotliCompressSync(b, { params: { [Z.BROTLI_PARAM_QUALITY]: 11 } })); };
  wr3(join(SNAP, mfn), mb); wr3(join(SNAP, jfn), jb);
  const nc = { ...cur, manifest_meta_base: cur.manifest, manifest: "/" + relative(PUB, join(SNAP, jfn)) };
  writeFileSync(curP + ".tmp", JSON.stringify(nc)); renameSync(curP + ".tmp", curP);
  log("current.json -> " + nc.manifest);
  if (hints) {
    (await import("./preload_hints.mjs")).writePreloadHints();
    (await import("./precompress.mjs")).precompress(["public/index.html"]);
    (await import("./check_preload.mjs")).assertPreload();
  }
  return { ...stats, changed: true, meta: mfn, manifest: jfn };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await refreshMeta({ dry: process.argv.includes("--dry"), hints: !process.argv.includes("--no-hints") });
