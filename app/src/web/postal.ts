// udx.051: postal code search (points only). Nothing here runs at boot: the index (snap/<dv>/postal/points/index.json,
// ~10 KB gz) is fetched on the first code-like Geo query, then exactly one chunk ({cc}/{first_key}.tsv.gz) for the
// inferred country and key. Rows are "code, place, lat, lon" sorted by key (index.json "key" rule); lookup is a binary
// search for the first row whose key starts with the query key. Chunks are cached in memory. One retry, then an error.
export type PostalRow = { cc: string; code: string; place: string; lat: number; lon: number };
export type PostalIdx = { countries: Record<string, { rows: number; gz_bytes: number; chunks: [string, number, number][] }> };
export const GISCO = new Set("at be bg ch cy cz de dk ee es fi fr gr hr hu it lt lu lv mt nl no pl pt ro rs se si sk tr".split(" "));
export const EXCLUDED = new Set(["ae"]);
/** index.json key rule: uppercase; drop a leading country prefix (LU "L-", else "<CC>", "<CC>-" or "<CC> " before a digit); keep 0-9/A-Z. */
export function postalKey(cc: string, raw: string): string {
  let s = raw.toUpperCase().trim();
  if (cc === "lu") s = s.replace(/^L-(?=\d)/, "");
  s = s.replace(new RegExp(`^${cc.toUpperCase()}[- ]?(?=\\d)`), "");
  return s.replace(/[^0-9A-Z]/g, "");
}
/** A Geo query that could be a postal code: has a digit, short, only code characters. */
export const codeLike = (q: string) => /\d/.test(q) && /^[A-Za-z0-9][A-Za-z0-9 -]{0,11}$/.test(q.trim());
const CA_FIRST = "ABCEGHJKLMNPRSTVXY";
/** The one country to look in: an explicit ISO prefix ("DE 10115", "LV-1050", "L-1050", "GB SW1A"), else the code
 *  pattern, else the selected country. Returns "" when nothing fits (no fetch, no group). */
export function inferCountry(q: string, idx: PostalIdx | null, sel: string): string {
  const u = q.toUpperCase().trim();
  const has = (cc: string) => !idx || (!!idx.countries[cc] && !EXCLUDED.has(cc));
  if (/^L-\d/.test(u)) return "lu";
  const ex = /^([A-Z]{2})(?:[- ]+(.+)|(\d+))$/.exec(u);
  if (ex) { const cc = ex[1].toLowerCase(), rest = (ex[2] ?? ex[3]).replace(/[- ]/g, "");
    if (has(cc) && (/^\d{3,}$/.test(rest) || (ex[2] && /^[A-Z0-9]{2,}$/.test(rest) && cc === "gb") || (ex[2] && /^\d/.test(rest)))) return cc; }
  const k = u.replace(/[^0-9A-Z]/g, "");
  if (EXCLUDED.has(sel)) return "";
  if (sel && has(sel) && sel !== "us" && sel !== "ca" && sel !== "au") return sel; // a picked world country wins
  if (new RegExp(`^[${CA_FIRST}]\\d[A-Z](\\d[A-Z]\\d?)?$`).test(k) && !(/^[A-Z]{2}/.test(k))) return sel === "gb" ? "gb" : "ca";
  if (/^[A-Z]{1,2}\d[A-Z\d]?(\d[A-Z]{0,2})?$/.test(k)) return "gb";
  if (/^\d{5}$/.test(k) || /^\d{3}$/.test(k) && sel === "us") return "us";
  if (/^\d{4}$/.test(k)) return sel && has(sel) ? sel : "au";
  if (/^\d{3,}$/.test(k)) return sel && has(sel) ? sel : "us";
  return "";
}
export function chunkFor(idx: PostalIdx, cc: string, key: string): string | null {
  const c = idx.countries[cc]?.chunks; if (!c?.length || EXCLUDED.has(cc)) return null;
  let lo = 0, hi = c.length - 1, at = 0;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (c[m][0] <= key) { at = m; lo = m + 1; } else hi = m - 1; }
  return `${cc}/${c[at][0]}`;
}
export function parseChunk(cc: string, txt: string): { rows: PostalRow[]; keys: string[] } {
  const rows: PostalRow[] = [], keys: string[] = [];
  for (const ln of txt.split("\n")) { if (!ln) continue; const [code, place, la, lo] = ln.split("\t");
    rows.push({ cc, code, place, lat: +la, lon: +lo }); keys.push(postalKey(cc, code)); }
  return { rows, keys };
}
/** Up to `max` rows whose key starts with `key` (keys sorted). */
export function lookup(ch: { rows: PostalRow[]; keys: string[] }, key: string, max = 12): PostalRow[] {
  let lo = 0, hi = ch.keys.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (ch.keys[m] < key) lo = m + 1; else hi = m; }
  const out: PostalRow[] = [];
  for (let i = lo; i < ch.keys.length && out.length < max && ch.keys[i].startsWith(key); i++) out.push(ch.rows[i]);
  return out;
}

// udx.052: postal boundaries (lazy with the rest of postal.js; main.ts draws the outline)
export const PC_ATTR: Record<string, string> = {
  us: "ZIP areas (≈ ZCTA): U.S. Census Bureau TIGER/Line 2024 ZCTA5",
  ca: "Postal areas: Source: Statistics Canada, 2021 FSA (Open Licence)",
  au: "Postal areas: © Australian Bureau of Statistics, ASGS Ed.3 POA 2021 (CC BY 4.0)",
};
export function postalShape(r: PostalRow): { id: string; file: string } | null {
  const c = r.code.toUpperCase().replace(/\s+/g, "");
  if (r.cc === "us" && /^\d{5}/.test(c)) { const d = +c[0]; return { id: `postal:us:${c.slice(0, 5)}`, file: d <= 3 ? "us-zcta5-2024-0-3" : d <= 6 ? "us-zcta5-2024-4-6" : "us-zcta5-2024-7-9" }; }
  if (r.cc === "ca" && /^[A-Z]\d[A-Z]/.test(c)) return { id: `postal:ca:${c.slice(0, 3)}`, file: c[0] === "X" ? "ca-fsa-2021-x" : "ca-fsa-2021-a-v" };
  if (r.cc === "au" && /^\d{4}$/.test(c)) return { id: `postal:au:${c}`, file: "au-poa-2021" };
  return null;
}
/** Bounds + rings of feature `id` around the point: the tile holding the point at z10, then z8/6/4/2 while the shape is clipped. */
export async function postalBounds(tile: (z: number, x: number, y: number) => Promise<{ extent: number; feats: { props: Record<string, string>; bb: number[]; rings: number[][] }[] } | null>, L: any, id: string, lat: number, lon: number): Promise<{ bb: number[]; rings: [number, number][][] } | null> {
  for (const z of [10, 8, 6, 4, 2]) { // udx.052: the deepest single tile holding the whole shape
    const n = 2 ** z, p = L.CRS.EPSG3857.latLngToPoint(L.latLng(lat, lon), z);
    const tx = Math.floor(p.x / 256), ty = Math.floor(p.y / 256);
    if (ty < 0 || ty >= n) return null;
    const t = await tile(z, ((tx % n) + n) % n, ty);
    const f = t?.feats.find((x) => x.props.id === id);
    if (!t || !f) continue;
    const [x0, y0, x1, y1] = f.bb, e = t.extent;
    if ((x0 <= 0 || y0 <= 0 || x1 >= e || y1 >= e) && z > 2) continue; // clipped at the tile edge: look one level out
    const ll = (x: number, y: number) => L.CRS.EPSG3857.pointToLatLng(L.point((tx + x / e) * 256, (ty + y / e) * 256), z);
    const a = ll(x0, y1), b = ll(x1, y0);
    const rings = f.rings.map((r) => { const o: [number, number][] = []; for (let k = 0; k < r.length; k += 2) { const q = ll(r[k], r[k + 1]); o.push([q.lat, q.lng]); } return o; });
    return { bb: [a.lng, a.lat, b.lng, b.lat], rings };
  }
  return null;
}
