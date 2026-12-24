// udx.051: copy the postal SEARCH files (points/index.json, points/{cc}/*.tsv.gz, NOTICE) from the static postal pack
// into the current snapshot as public/snap/<dv>/postal/. Every file is verified against the pack's SHA256SUMS before and
// after the copy; a mismatch aborts the build. udx.052 adds the boundary PMTiles (tiles/*.pmtiles). AE is excluded (absent in the pack, and
// refused here if it ever appears). Files already present with the right hash are left alone. Local only, no network.
// Source: $UDX_POSTAL or /workspace/ultredex/static/postal.
import { readFileSync, mkdirSync, copyFileSync, existsSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
const APP = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sha = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");
export function copyPostal(log = console.log) {
  const src = process.env.UDX_POSTAL ?? "/workspace/ultredex/static/postal";
  if (!existsSync(join(src, "SHA256SUMS"))) { log("postal_copy: no postal pack, skipped"); return null; }
  const dv = JSON.parse(readFileSync(join(APP, "public/current.json"), "utf8")).dv;
  const dst = join(APP, "public/snap", dv, "postal");
  const sums = new Map();
  for (const ln of readFileSync(join(src, "SHA256SUMS"), "utf8").split("\n")) {
    const m = /^([0-9a-f]{64})\s+\*?(?:static\/postal\/)?(.+)$/.exec(ln.trim()); if (m) sums.set(m[2], m[1]);
  }
  const idx = JSON.parse(readFileSync(join(src, "points/index.json"), "utf8"));
  if (idx.countries.ae) throw new Error("postal_copy: AE must stay excluded");
  // udx.052: the six boundary PMTiles (US ZCTA5 x3, CA FSA x2, AU POA) are read with HTTP range requests only
  const want = ["NOTICE", "tiles/us-zcta5-2024-0-3.pmtiles", "tiles/us-zcta5-2024-4-6.pmtiles", "tiles/us-zcta5-2024-7-9.pmtiles",
    "tiles/ca-fsa-2021-a-v.pmtiles", "tiles/ca-fsa-2021-x.pmtiles", "tiles/au-poa-2021.pmtiles", ...Object.entries(idx.countries).flatMap(([cc, c]) => c.chunks.map(([k]) => `points/${cc}/${k}.tsv.gz`))];
  let n = 0, copied = 0, bytes = 0;
  for (const rel of want) {
    const h = sums.get(rel); if (!h) throw new Error(`postal_copy: ${rel} not in SHA256SUMS`);
    const s = join(src, rel), d = join(dst, rel);
    if (sha(s) !== h) throw new Error(`postal_copy: checksum mismatch in pack: ${rel}`);
    if (!existsSync(d) || sha(d) !== h) { mkdirSync(dirname(d), { recursive: true }); copyFileSync(s, d); copied++; if (sha(d) !== h) throw new Error(`postal_copy: copy mismatch ${rel}`); }
    n++; bytes += readFileSync(d).length;
  }
  // index.json: checked against SHA256SUMS when listed there, copied as is
  const ih = sums.get("points/index.json"), is = join(src, "points/index.json"), id = join(dst, "points/index.json");
  if (ih && sha(is) !== ih) throw new Error("postal_copy: index.json checksum mismatch");
  mkdirSync(dirname(id), { recursive: true }); if (!existsSync(id) || sha(id) !== sha(is)) copyFileSync(is, id);
  log(`postal_copy: ${n} files verified (${copied} copied, ${(bytes / 1048576).toFixed(1)} MB) + index.json${ih ? " (sha ok)" : " (not in SHA256SUMS)"} -> snap/${dv}/postal`);
  return id.slice(id.indexOf("public/"));
}
if (import.meta.url === `file://${process.argv[1]}`) copyPostal();
