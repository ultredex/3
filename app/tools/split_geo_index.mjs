// udx.050: slim geo-index at boot. Build step over the existing snapshot geo-index (no export, no DB): writes two derived
// files next to it, <geo-index>.boot.json (default, nation, states) and <geo-index>.counties.json (counties). The client
// derives both names from M.files.geo_index; the original file is kept untouched (fallback). Combined, the two parts are
// byte-identical to the original ({...boot, counties} re-serialised = original bytes; checked here, build fails otherwise).
// Usage: node tools/split_geo_index.mjs   (current snapshot from public/current.json). Local only.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const APP = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export function splitGeoIndex(log = console.log) {
  const cur = JSON.parse(readFileSync(join(APP, "public/current.json"), "utf8"));
  const M = JSON.parse(readFileSync(join(APP, "public", cur.manifest), "utf8"));
  const rel = M.files.geo_index; if (!rel) return null;
  const f = join(APP, "public", cur.manifest.replace(/[^/]+$/, ""), rel);
  // split on the bytes (the exporter's Python number formatting, e.g. -125.0, is kept exactly): counties is the last key
  const raw = readFileSync(f, "utf8"); const K = ',"counties":';
  const i = raw.lastIndexOf(K); if (i < 0 || !raw.endsWith("]}")) throw new Error("split_geo_index: unexpected geo-index layout");
  const b = raw.slice(0, i) + "}", c = raw.slice(i + K.length, -1);
  if (b.slice(0, -1) + K + c + "}" !== raw) throw new Error("split_geo_index: parts do not recombine to the original bytes");
  const boot = JSON.parse(b), counties = JSON.parse(c);
  if (JSON.stringify({ ...boot, counties }) !== JSON.stringify(JSON.parse(raw))) throw new Error("split_geo_index: parsed parts differ");
  const out = { boot: f.replace(/\.json$/, ".boot.json"), counties: f.replace(/\.json$/, ".counties.json") };
  for (const [p, s] of [[out.boot, b], [out.counties, c]]) if (!existsSync(p) || readFileSync(p, "utf8") !== s) writeFileSync(p, s);
  log(`split_geo_index: boot ${b.length} B, counties ${c.length} B (${counties.length}), recombine OK`);
  return out;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) splitGeoIndex();
