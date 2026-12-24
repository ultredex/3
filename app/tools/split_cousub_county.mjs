// udx.065b (udx099, UDX-027): per-county town files for the FM1 towns overlay. Export/tooling layer only: no DB change,
// no geometry in Postgres. Reads the current snapshot's us-cousub-2024/<state> files (the same features the app drew) and
// writes one small gzip file per county, geo/us-cousub-2024-c/<pack hash>/<county GEOID>.json.gz, holding exactly the features
// main.ts used to filter out of the state file (same objects, same order). Then a NEW manifest (old ones kept) gets a
// "cc" block { b: base dir, x: counties to skip } and current.json points at it (app-fix37's public only; new files only,
// nothing hard-linked is rewritten).
// Skip list x: counties with no subdivision, or exactly one subdivision whose shape matches the county outline (bbox within
// 0.005 deg on every side and planar area within 1%), e.g. Philadelphia (42101): the county outline is already drawn.
// Usage: node tools/split_cousub_county.mjs [--dry]
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { gzipSync, gunzipSync, brotliCompressSync, constants as Z } from "node:zlib";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const APP = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DRY = process.argv.includes("--dry");
const curP = join(APP, "public/current.json");
const cur = JSON.parse(readFileSync(curP, "utf8"));
const baseManRel = cur.manifest_cc_base ?? cur.manifest; // re-runs start from the pre-cc manifest
const SNAP = join(APP, "public", dirname(baseManRel));
const M = JSON.parse(readFileSync(join(APP, "public", baseManRel), "utf8"));
const rd = (rel) => JSON.parse(gunzipSync(readFileSync(join(SNAP, rel))).toString("utf8"));

function rings(g) { return g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : []; }
function bbox(g) { let a = [180, 90, -180, -90]; for (const p of rings(g)) for (const r of p) for (const [x, y] of r) { if (x < a[0]) a[0] = x; if (y < a[1]) a[1] = y; if (x > a[2]) a[2] = x; if (y > a[3]) a[3] = y; } return a; }
function area(g) { let s = 0; for (const p of rings(g)) p.forEach((r, i) => { let t = 0; for (let j = 0, k = r.length - 1; j < r.length; k = j++) t += (r[k][0] - r[j][0]) * (r[k][1] + r[j][1]); s += (i === 0 ? 1 : -1) * Math.abs(t / 2); }); return s; }
const same = (a, b) => { const ba = bbox(a), bb = bbox(b); if (ba.some((v, i) => Math.abs(v - bb[i]) > 0.005)) return false; const x = area(a), y = area(b); return Math.abs(x - y) / Math.max(x, y) < 0.01; };

const files = new Map(); const skip = []; const stats = { states: 0, counties: 0, files: 0, none: 0, one_match: 0, one_nomatch: 0, multi: 0, max_gz: 0, max_county: "", sum_gz: 0 };
const states = Object.keys(M.geo).filter((k) => k.startsWith("us-cousub-2024/")).map((k) => k.split("/")[1]).sort();
for (const st of states) {
  stats.states++;
  const subs = rd(M.geo[`us-cousub-2024/${st}`]).features;
  const ckey = M.geo[`us-county-2024/${st}`];
  const counties = ckey ? rd(ckey).features : [];
  const by = new Map();
  for (const f of subs) { const c = String(f.properties.k).slice(0, 5); if (!by.has(c)) by.set(c, []); by.get(c).push(f); }
  for (const cf of counties) {
    const c = String(cf.properties.k); stats.counties++;
    const fs = by.get(c) ?? [];
    if (!fs.length) { stats.none++; skip.push(c); continue; }
    if (fs.length === 1 && same(fs[0].geometry, cf.geometry)) { stats.one_match++; skip.push(c); }
    else if (fs.length === 1) stats.one_nomatch++; else stats.multi++;
  }
  // a file for every county that has subdivisions (skipped ones too, so an old client/fallback still finds one)
  for (const [c, fs] of by) {
    const body = gzipSync(Buffer.from(JSON.stringify({ type: "FeatureCollection", features: fs })), { level: 9 });
    files.set(c, body); stats.files++; stats.sum_gz += body.length; if (body.length > stats.max_gz) { stats.max_gz = body.length; stats.max_county = c; }
  }
}
const hh = createHash("sha1"); for (const c of [...files.keys()].sort()) { hh.update(c); hh.update(files.get(c)); }
const ph = hh.digest("hex").slice(0, 8);
const b = `geo/us-cousub-2024-c/${ph}/`;
skip.sort();
const mj = { ...M, cc: { b, x: skip.join(" "), v: "udx.065b" } };
const mb = Buffer.from(JSON.stringify(mj));
const mh = createHash("sha1").update(mb).digest("hex").slice(0, 8);
const mfn = `manifest.${mh}.json`;
console.log(JSON.stringify({ ...stats, pack: b, skip: skip.length, philadelphia_skipped: skip.includes("42101"), manifest: mfn, manifest_bytes: mb.length, manifest_gz: gzipSync(mb, { level: 9 }).length, base_manifest_gz: gzipSync(Buffer.from(JSON.stringify(M)), { level: 9 }).length }));
if (DRY) process.exit(0);
const PD = join(SNAP, b); mkdirSync(PD, { recursive: true });
for (const [c, body] of files) writeFileSync(join(PD, `${c}.json.gz`), body);
const mp = join(SNAP, mfn);
if (!existsSync(mp)) { writeFileSync(mp, mb); writeFileSync(mp + ".gz", gzipSync(mb, { level: 9 })); writeFileSync(mp + ".br", brotliCompressSync(mb, { params: { [Z.BROTLI_PARAM_QUALITY]: 11 } })); }
const nc = { ...cur, manifest_cc_base: baseManRel, manifest: "/" + join(dirname(baseManRel), mfn).replace(/^\//, "") };
writeFileSync(curP + ".tmp", JSON.stringify(nc)); // new inode, then rename (never write through a hard link)
const { renameSync } = await import("node:fs"); renameSync(curP + ".tmp", curP);
console.log("current.json ->", nc.manifest);
