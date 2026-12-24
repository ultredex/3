// udx.065b: every county's per-county town file (manifest cc) equals the old main.ts filter of the state file
// (features whose k starts with the county GEOID, same order, byte-identical JSON). Also lists the skip set. Local only.
import { readFileSync, existsSync } from "node:fs"; import { join, dirname, resolve } from "node:path"; import { gunzipSync } from "node:zlib"; import { fileURLToPath } from "node:url";
const APP = resolve(dirname(fileURLToPath(import.meta.url)), ".."); const cur = JSON.parse(readFileSync(join(APP, "public/current.json"), "utf8"));
const SNAP = join(APP, "public", dirname(cur.manifest)); const M = JSON.parse(readFileSync(join(APP, "public", cur.manifest), "utf8"));
const rd = (p) => JSON.parse(gunzipSync(readFileSync(p)).toString());
let ok = 0, bad = 0, n = 0; const skip = new Set(M.cc.x.split(" "));
for (const k of Object.keys(M.geo).filter((k) => k.startsWith("us-county-2024/"))) {
  const st = k.split("/")[1]; const sk = M.geo[`us-cousub-2024/${st}`]; if (!sk) continue;
  const all = rd(join(SNAP, sk)).features;
  for (const c of rd(join(SNAP, M.geo[k])).features.map((f) => String(f.properties.k))) {
    n++; const old = JSON.stringify(all.filter((f) => String(f.properties.k).startsWith(c)));
    const p = join(SNAP, M.cc.b, `${c}.json.gz`); const neu = existsSync(p) ? JSON.stringify(rd(p).features) : "[]";
    if (old === neu) ok++; else { bad++; console.log("DIFF", c); }
  }
}
console.log(JSON.stringify({ counties: n, identical: ok, diff: bad, skip: skip.size, sample_skip: [...skip].slice(0, 12) }));
