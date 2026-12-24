// dex279: Municipal draws every county subdivision in the MCD states, so the
// outlines tile the state. The id lists are app/public/muni-gov/<FIPS>.json
// from tools/build_muni_gov.py and are gitignored. A place that shares a name
// and bounding box with a subdivision is not stroked again. CDPs stay off.
// Pennsylvania's us-cousub-2024 file has 2,572 subdivisions; the list also
// names the Lake Erie water unit, which that file does not contain.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(here, "../public/app.js"), "utf8");
const html = readFileSync(join(here, "../public/index.html"), "utf8");
const id = app.match(/Qo="(dex\d+)"/)[1];
const origin = process.env.UDX_ORIGIN || "https://ultredex.ultredex.workers.dev";

assert.match(app, /udxMG=new Set\("09 17 18 19 20 23 25 26 27 29 31 33 34 36 38 39 42 44 46 50 55"\.split\(" "\)\)/);
assert.match(app, /async function bndWithTowns\(job,fc\)/);
assert.match(app, /us-cousub-2024\/"\+job\.st/);
assert.match(app, /fetch\("\/muni-gov\/"\+job\.st\+"\.json"\)/);
assert.match(app, /await bndWithTowns\(got\.job,stampTier\(got\.job,got\.fc\)\)/);
assert.match(app, /await bndWithTowns\(first,stampTier\(first,fc\)\)/);
assert.match(app, /return udxMuniMerge\(fc,extra\)/);
assert.match(app, /features:extra\.concat\(base\)/);
assert.match(app, /function kn\(\)\{bs\(\),x&&\(i\.open\|\|\(Ee=""\),ts="",Hs\(\)\)\}/);
assert.match(app, /return i\.gs\?T\.get\(i\.gs\)\?\.n\?\?i\.gs:"United States"\}/);

const cdp = app.slice(app.indexOf('C.cur==="towns"&&(n='), app.indexOf(".test(f.properties.n))})"));
assert.match(cdp, /\/ \(CDP\|comunidad\|zona urbana\)\$\//);
const rx = / (CDP|comunidad|zona urbana)$/;

function grab(name) {
  const start = app.indexOf("function " + name);
  assert.ok(start > 0, name);
  let depth = 0;
  let end = -1;
  for (let i = app.indexOf("{", start); i < app.length; i++) {
    if (app[i] === "{") depth++;
    else if (app[i] === "}") {
      depth--;
      if (depth === 0) { end = i + 1; break; }
    }
  }
  assert.ok(end > start, name);
  return app.slice(start, end);
}
const udxMuniMerge = new Function(grab("udxBBox") + "\n" + grab("udxBoxHit") + "\n" + grab("udxMuniMerge") + "\nreturn udxMuniMerge;")();
const box = (x0, y0, x1, y1) => ({ type: "Polygon", coordinates: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]] });
const feat = (k, n, g) => ({ type: "Feature", properties: { k, n }, geometry: g });
const synthetic = udxMuniMerge(
  { type: "FeatureCollection", features: [
    feat("4261000", "Pittsburgh city", box(0, 0, 1, 1)),
    feat("3957792", "Oakwood village", box(10, 10, 11, 11)),
    feat("4200100", "Aaronsburg CDP", box(2, 2, 3, 3)),
    feat("3610000", "Some village", box(4, 4, 5, 5)),
  ] },
  [
    feat("4200361000", "Pittsburgh city", box(0, 0, 1, 1)),
    feat("3903557750", "Oakwood village", box(0, 0, 1, 1)),
    feat("4207514944", "Cold Spring township", box(6, 6, 7, 7)),
  ],
);
assert.deepEqual(synthetic.features.map((f) => f.properties.k), [
  "4200361000", "3903557750", "4207514944", "3957792", "4200100", "3610000",
]);

const gov = JSON.parse(readFileSync(join(here, "../public/muni-gov/42.json"), "utf8"));
assert.equal(gov.st, "42");
assert.equal(gov.funcstat, "all");
assert.equal(gov.ids.length, 2573);
const keep = new Set(gov.ids);
assert.equal(keep.has("4204900000"), true);
assert.equal(keep.has("4207514944"), true);

const manPath = html.match(/\/snap\/udx046\/manifest\.[0-9a-f]+\.json/);
assert.ok(manPath, "udx046 manifest missing");
const manifest = await (await fetch(origin + manPath[0])).json();
async function geo(key) {
  const rel = manifest.geo[key];
  assert.ok(rel, key);
  const buf = Buffer.from(await (await fetch(origin + "/snap/udx046/" + rel)).arrayBuffer());
  const raw = buf[0] === 0x1f && buf[1] === 0x8b ? gunzipSync(buf) : buf;
  return JSON.parse(raw.toString("utf8"));
}
const places = await geo("us-place-2024/42");
const cousub = await geo("us-cousub-2024/42");
const keptPlaces = places.features.filter((f) => !rx.test(f.properties.n));
const towns = cousub.features.filter((f) => keep.has(String(f.properties.k)));
assert.equal(places.features.length, 2002);
assert.equal(keptPlaces.length, 1013);
assert.equal(cousub.features.length, 2572);
assert.equal(towns.length, 2572);
assert.equal(cousub.features.every((f) => keep.has(String(f.properties.k))), true);
assert.equal(cousub.features.some((f) => f.properties.k === "4204900000"), false);
assert.equal(towns.every((f) => String(f.properties.k).length === 10), true);
const merged = udxMuniMerge({ type: "FeatureCollection", features: places.features }, towns);
const drawn = merged.features.filter((f) => !rx.test(f.properties.n));
const drawnPlaces = drawn.filter((f) => String(f.properties.k).length === 7);
const drawnTowns = drawn.filter((f) => String(f.properties.k).length === 10);
assert.equal(drawnTowns.length, 2572);
assert.equal(drawnPlaces.length, 0);
assert.equal(drawn.some((f) => f.properties.k === "4207514944" && f.properties.n === "Cold Spring township"), true);
assert.equal(drawn.some((f) => f.properties.k === "4200361000" && f.properties.n === "Pittsburgh city"), true);
assert.equal(drawn.some((f) => f.properties.k === "4261000"), false);
assert.equal(drawn.some((f) => rx.test(f.properties.n)), false);
assert.equal(keptPlaces.some((f) => f.properties.n === "Pittsburgh city"), true);

console.log(`${id}: Municipal Pennsylvania draws all ${drawnTowns.length} county subdivisions; ${keptPlaces.length} incorporated places match one and are not drawn again; CDPs stay off`);
