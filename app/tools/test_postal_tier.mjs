// dex279: postal outlines follow ge0r9b/v3 ui.js. span >= 20 is ZIP1, span >= 1.5
// or zoom under 6 is ZIP2, and ZCTA loads only once the span is under 1.5.
// Hashed files come from /geo/postal.json. A missing build uses a tiny fixture.
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import vm from "node:vm";

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, "../public");
const app = readFileSync(join(pub, "app.js"), "utf8");
assert.match(app, /Qo="dex300"/);
assert.match(app, /A\("\/geo\/postal\.json"\)/);
const start = app.indexOf("var bndCap=");
const end = app.indexOf("function ad(", start);
const src = app.slice(start, end);
assert.match(src, /POSTAL_ZIP1_SPAN=20/);
assert.match(src, /POSTAL_ZIP_SPAN=1\.5/);
assert.match(src, /POSTAL_ALL_Z=6/);
assert.equal(src.includes("uszip1.42f3d186"), false, "app.js must not hardcode a built hash");

const manPath = join(pub, "geo/postal.json");
const built = existsSync(manPath) ? JSON.parse(readFileSync(manPath, "utf8")) : null;
const gz1 = built && existsSync(join(pub, "geo", built.zip1));
const gz2 = built && existsSync(join(pub, "geo", built.zip2));
function fixture(keys, bbs) {
  return {
    type: "FeatureCollection",
    features: keys.map((k, i) => ({ type: "Feature", properties: { k, n: k, tier: String(k.length), bb: bbs[i] }, geometry: { type: "Polygon", coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] } })),
  };
}
let man, files;
if (gz1 && gz2) {
  man = built;
  const zip1 = JSON.parse(gunzipSync(readFileSync(join(pub, "geo", built.zip1))));
  const zip2 = JSON.parse(gunzipSync(readFileSync(join(pub, "geo", built.zip2))));
  assert.equal(zip1.features.length, 10);
  assert.equal(zip2.features.length, 96);
  assert.ok(zip1.features.some((f) => f.properties.k === "1" && f.properties.n === "10000"));
  assert.ok(zip2.features.some((f) => f.properties.k === "19" && f.properties.n === "19000"));
  assert.equal(built.gz.zip1, 18372);
  assert.equal(built.gz.zip2, 96797);
  files = { "/geo/postal.json": man, ["/geo/" + man.zip1]: zip1, ["/geo/" + man.zip2]: zip2 };
} else {
  man = { v: 1, zip1: "uszip1.fixture.json.gz", zip2: "uszip2.fixture.json.gz" };
  files = { "/geo/postal.json": man, ["/geo/" + man.zip1]: fixture(["1", "6"], [[-130, 20, -60, 50], [-160, 50, -140, 72]]), ["/geo/" + man.zip2]: fixture(["19", "60"], [[-80, 37, -70, 43], [-95, 41, -87, 46]]) };
}

const calls = [];
const draws = [];
let zoom = 4;
const box = { w: -125, s: 24, e: -67, n: 49 };
const size = { x: 390, y: 844 };
function spanOf() {
  const lat = (box.n + box.s) / 2;
  const w = (box.e - box.w) * Math.cos(lat * Math.PI / 180);
  return size.x <= size.y ? w : Math.min(w, box.n - box.s);
}
const sandbox = {
  calls, draws,
  i: { gs: "42", gc: "", gd: "", gl: "", open: "" },
  C: { cur: "postal", on: true },
  Xb: { postal: "us-zcta-2024", towns: "us-place-2024" },
  Mn: () => !sandbox.C.cur,
  T: new Map([["42", { k: "42", b: [-80.52, 39.72, -74.69, 42.27] }], ["17", { k: "17", b: [-91.5, 36.97, -87.02, 42.51] }]]),
  x: {
    getZoom: () => zoom,
    getBounds: () => ({ getWest: () => box.w, getSouth: () => box.s, getEast: () => box.e, getNorth: () => box.n }),
    getCenter: () => ({ lat: (box.n + box.s) / 2, lng: (box.e + box.w) / 2 }),
    getSize: () => size,
    removeLayer() {},
  },
  Ve: null, ue: null, pi: 0, Zr: new Map(), Kr: null,
  $: { geo: { "us-zcta-2024/42": "geo/us-zcta-2024/42.json.gz", "us-zcta-2024/17": "geo/us-zcta-2024/17.json.gz" } },
  window: {},
  document: { getElementById() { return null; }, createElement() { return {}; }, head: { appendChild() {} }, body: { dataset: {}, appendChild() {} } },
  L: {
    featureGroup() { return { addTo() { return this; } }; },
    // Leaflet calls onEachFeature once per feature. Record the style and the
    // tooltips bndAdd actually binds, which is the label path the old stub skipped.
    geoJSON(fc, opt) {
      const tips = [];
      const layer = {
        addTo() { return this; },
        _fc: fc,
        bindTooltip(name, opts) { tips.push({ name, permanent: !!(opts && opts.permanent), className: opts && opts.className }); return this; },
      };
      if (opt && opt.onEachFeature) for (const f of fc.features) opt.onEachFeature(f, layer);
      draws.push({ keys: fc.features.map((f) => f.properties.k), tier: fc.__tier, style: opt && opt.style, tips });
      return layer;
    },
  },
  St: () => Promise.resolve(),
  boundsClear() {},
  setTimeout, clearTimeout,
  A(rel) {
    calls.push(rel);
    if (files[rel]) return Promise.resolve(files[rel]);
    return Promise.resolve({ type: "FeatureCollection", features: [{ type: "Feature", properties: { k: "19104", n: rel }, geometry: { type: "Polygon", coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] } }] });
  },
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(src, sandbox);

function view(z, w, s, e, n) { zoom = z; box.w = w; box.s = s; box.e = e; box.n = n; }
async function draw() {
  calls.length = 0;
  draws.length = 0;
  sandbox.bndCache.clear();
  sandbox.bndLayers.clear();
  await sandbox.rd();
}
const zip1rel = "/geo/" + man.zip1;
const zip2rel = "/geo/" + man.zip2;

view(4, -125, 24, -67, 49);
assert.ok(spanOf() >= 20);
assert.equal(sandbox.postalTier(), "zip1");
await draw();
assert.deepEqual(calls, ["/geo/postal.json", zip1rel]);
assert.ok(draws[0].keys.includes("1"));
assert.equal(draws[0].tier, "1", "ZIP1 outline tier " + draws[0].tier);
assert.ok(draws.some((d) => d.style && d.style.color === "#fff" && d.style.weight === 4.6 && d.style.fill === false), "ZIP1 white halo");
assert.ok(draws.some((d) => d.style && d.style.color === "#1c1917" && d.style.weight === 2.2 && d.style.fill === false), "ZIP1 dark stroke");
const zip1tips = draws.flatMap((d) => d.tips);
assert.equal(zip1tips.length, draws[0].keys.length, "ZIP1 labels every region");
assert.ok(zip1tips.every((t) => t.permanent && t.className === "ziplab"));
assert.equal(calls.some((r) => r.includes("zcta")), false);

view(5, -83.2, 37.2, -67.2, 42.6);
assert.ok(spanOf() < 20 && spanOf() >= 1.5, "philly span " + spanOf());
assert.equal(sandbox.postalTier(), "zip2");
await draw();
assert.ok(calls.includes(zip2rel), calls.join(","));
assert.ok(draws[0].keys.includes("19"));
assert.equal(draws[0].tier, "2", "ZIP2 outline tier " + draws[0].tier);
assert.ok(draws.some((d) => d.style && d.style.color === "#1c1917" && d.style.weight === 1.4 && d.style.fill === false), "ZIP2 stroke");
assert.equal(draws.some((d) => d.style && d.style.weight === 4.6), false, "ZIP2 has no ZIP1 halo");
const zip2tips = draws.flatMap((d) => d.tips);
assert.ok(zip2tips.some((t) => t.permanent && t.className === "ziplab" && (t.name === "19000" || t.name === "19")), "ZIP2 labels the region under the center");
assert.equal(calls.some((r) => r.includes("zcta")), false);

view(5, -95.5, 38.5, -79.5, 45.5);
assert.equal(sandbox.postalTier(), "zip2");
await draw();
assert.ok(draws[0].keys.includes("60"));
assert.equal(calls.some((r) => r.includes("zcta")), false);

view(11, -75.22, 39.94, -75.12, 40.0);
assert.ok(spanOf() < 1.5, "county span " + spanOf());
assert.equal(sandbox.postalTier(), "zip");
await draw();
assert.deepEqual(calls, ["geo/us-zcta-2024/42.json.gz"]);
assert.equal(calls.some((r) => r.includes("uszip") || r.includes("postal.json")), false);
assert.equal(sandbox.document.body.dataset.ptier, "zip");

view(4, -125, 24, -67, 49);
await draw();
assert.equal(calls.some((r) => r.includes("zcta")), false);
console.log("dex279 postal tiers: " + (gz1 ? "built files" : "fixture") + ", zip5 only under span 1.5");
