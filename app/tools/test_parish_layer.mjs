// dex279: Church filter puts parishes on the map and in the Dex list.
// The static parish pack (/packs/parishes.json -> parishes.<sha8>.json, built by
// tools/churches/build_parish_pack.py from the gzip pins in data/churches/) is fetched only
// when the Dex filter is institution/church. Dots are one canvas GridLayer; the list is #parList
// under #listView; the OSM (ODbL) attribution is added to the credits while the layer is on.
import { readFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import vm from "node:vm";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../..");
const pub = join(here, "../public");
const app = readFileSync(join(pub, "app.js"), "utf8");
const man = JSON.parse(readFileSync(join(pub, "packs/parishes.json"), "utf8"));
const packPath = join(pub, "packs", man.file);
if (!existsSync(packPath)) execFileSync("python3", [join(root, "tools/churches/build_parish_pack.py"), join(pub, "packs")], { stdio: "pipe" });
const packBuf = readFileSync(packPath);
const pack = JSON.parse(packBuf.toString("utf8"));

// --- wiring in the shipped bundle
assert.match(app, /Qo="dex300"/);
assert.match(app, /async function Du\(\)\{udxParSync\(\);/, "list render syncs the parish layer");
assert.match(app, /ut=udxParTopics\(n\),/, "Church topic is added to the Dex filter list");
assert.match(app, /udxParCount\(e\);let n=_c\(\),s=ut\.filter/, "Dex menu counts parishes");
assert.equal((app.match(/A\("\/packs\/parishes\.json"\)/g) || []).length, 1, "one loader for the pack manifest");
assert.ok(app.includes("OpenStreetMap</a> contributors (ODbL)"), "OSM attribution text ships");
assert.doesNotMatch(app.slice(app.indexOf("var udxParOn="), app.indexOf("async function Du(){")), /(?:window|globalThis|self)\s*(?:\.\s*|\[\s*["'])__(?:udx|dex|flush)/, "the parish module adds no test hooks (check_dex145 checks the whole bundle)");

// --- pack and manifest agree with the constants baked into app.js
assert.equal(man.v, 2);
assert.match(man.file, /^parishes\.[0-9a-f]{8}\.json$/);
assert.equal(createHash("sha256").update(packBuf).digest("hex").slice(0, 8), man.file.slice(9, 17), "pack name is its sha256");
assert.equal(pack.n.length, man.n);
for (const k of ["c", "g", "e", "d", "dx", "dy", "w"]) assert.equal(pack[k].length, man.n, `column ${k}`);
assert.deepEqual(pack.den, ["rcc", "episcopal", "anglican"]);
assert.equal(Object.values(man.by).reduce((a, b) => a + b, 0), man.n);
assert.ok(man.by.rcc > 20000 && man.by.episcopal > 5000 && man.by.anglican > 2000, JSON.stringify(man.by));
assert.ok(pack.attribution[0].includes("OpenStreetMap"));
const start = app.indexOf("var udxParOn=");
const end = app.indexOf("async function Du(){", start);
assert.ok(start > 0 && end > start, "parish module sits before the list renderer");
const mod = app.slice(start, end);
assert.match(mod, new RegExp(`UDX_PAR_TOTAL=${man.n}[,;]`), "baked total matches the manifest");

// --- tiny DOM / Leaflet / map stand-ins
class El {
  constructor(id) { this.id = id; this.hidden = false; this.innerHTML = ""; this.children = []; this.listeners = {}; this.style = {}; this.dataset = {}; this.textContent = ""; }
  appendChild(c) { this.children.push(c); return c; }
  addEventListener(t, fn, cap) { (this.listeners[t] ||= []).push(fn); }
  getBoundingClientRect() { return { left: 0, top: 0 }; }
  querySelector(sel) {
    if (sel === ".crline") return this.line || null;
    if (sel === ".crlist") return this.list || null;
    return null;
  }
}
const els = new Map([["listView", new El("listView")]]);
const info = new El("udxInfo");
info.line = new El("crline");
info.list = new El("crlist");
els.set("udxInfo", info);
const document = {
  getElementById: (id) => els.get(id) || null,
  createElement: (t) => { const e = new El(); return new Proxy(e, { set(o, k, v) { o[k] = v; if (k === "id") els.set(v, o); return true; } }); },
  querySelector: () => null,
};
const K = 100; // px per degree at every zoom in this fake projection
const pt = (x, y) => ({ x, y, subtract(o) { const [a, b] = Array.isArray(o) ? o : [o.x, o.y]; return pt(this.x - a, this.y - b); }, add(o) { const [a, b] = Array.isArray(o) ? o : [o.x, o.y]; return pt(this.x + a, this.y + b); }, scaleBy(s) { return pt(this.x * s.x, this.y * s.y); } });
function fakeMap() {
  const layers = new Set(), bag = Object.create(null), panes = {}, on = {};
  const m = {
    zoom: 6, view: { w: -125, s: 24, e: -66, n: 50 },
    getZoom() { return this.zoom; },
    getBounds() { const v = this.view; return { getWest: () => v.w, getSouth: () => v.s, getEast: () => v.e, getNorth: () => v.n }; },
    hasLayer: (l) => layers.has(l), removeLayer(l) { layers.delete(l); }, _layers: layers,
    getPane: (n) => panes[n], createPane: (n) => (panes[n] = { style: {} }), panes,
    on(t, fn) { (on[t] ||= []).push(fn); }, fire(t) { (on[t] || []).forEach((f) => f()); },
    attributionControl: { addAttribution(a) { bag[a] = (bag[a] || 0) + 1; }, removeAttribution(a) { if (bag[a] && --bag[a] <= 0) delete bag[a]; }, _bag: bag },
    container: new El("map"), getContainer() { return this.container; },
    containerPointToLatLng([x, y]) { return { lng: x / K - 180, lat: 90 - y / K }; },
    latLngToContainerPoint([lat, lng]) { return pt((lng + 180) * K, (90 - lat) * K); },
    project([lat, lng]) { return pt((lng + 180) * K, (90 - lat) * K); },
    unproject(p) { return { lng: p.x / K - 180, lat: 90 - p.y / K }; },
    setView(ll, z) { this.center = ll; this.zoom = z; },
    dragging: { moved: () => false },
  };
  return m;
}
const fetched = [];
const popups = [];
const L = {
  GridLayer: { extend(proto) { return class { constructor(o) { this.options = o; Object.assign(this, proto); } addTo(m) { m._layers.add(this); this._map = m; return this; } getTileSize() { return pt(256, 256); } }; } },
  point: (x, y) => pt(x, y),
  popup: () => { const p = { setLatLng(ll) { p.ll = ll; return p; }, setContent(c) { p.html = c; return p; }, openOn() { popups.push(p); return p; } }; return p; },
};
const T = new Map([["06", { a: "CA", n: "California" }], ["42", { a: "PA", n: "Pennsylvania" }]]);
const sandbox = {
  console, Math, Map, Float64Array, Array, Object, JSON, setTimeout: (fn) => 0, clearTimeout() {}, window: { devicePixelRatio: 1 }, document, L, T,
  i: { view: "dex", dex: "", gs: "" }, x: null,
  f: (id) => document.getElementById(id),
  h: (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]),
  B: (n) => n.toLocaleString("en-US"),
  A: (u) => { fetched.push(u); if (u === "/packs/parishes.json") return Promise.resolve(man); if (u === "/packs/" + man.file) return Promise.resolve(pack); return Promise.reject(new Error("404 " + u)); },
};
vm.createContext(sandbox);
vm.runInContext(mod + ";this.api={udxParTopics,udxParCount,udxParSync,udxParHit,udxParHtml,udxParRows,udxParIn,get pk(){return udxParPk},get lay(){return udxParLay},set page(v){udxParPage=v}};", sandbox);
const api = sandbox.api;
const flush = () => new Promise((r) => setImmediate(r));

// topics: Church slots in after the other institution children, once
const topics = [{ slug: "company", label: "Companies", level: 1 }, { slug: "institution", label: "Institutions", level: 1 }, { slug: "institution/school", label: "Schools", level: 2, parent: "institution" }, { slug: "place", label: "Places", level: 1 }];
const t2 = api.udxParTopics(topics);
assert.deepEqual(t2.map((t) => t.slug), ["company", "institution", "institution/school", "institution/church", "place"]);
assert.equal(t2[3].label, "Church");
assert.equal(api.udxParTopics(t2), t2, "already present: unchanged");
assert.deepEqual(api.udxParTopics([{ slug: "company", level: 1 }]).map((t) => t.slug), ["company", "institution", "institution/church"]);

// menu counts follow the geo filter; people view untouched
let e = new Map([["institution", 5]]);
api.udxParCount(e);
assert.equal(e.get("institution/church"), man.n); assert.equal(e.get("institution"), 5 + man.n);
sandbox.i.gs = "06"; e = new Map(); api.udxParCount(e); assert.equal(e.get("institution/church"), man.gs["06"]);
sandbox.i.gs = "ca-on"; e = new Map(); api.udxParCount(e); assert.equal(e.get("institution/church"), man.gs["ca-on"]);
sandbox.i.gs = "*world"; e = new Map(); api.udxParCount(e); assert.equal(e.has("institution/church"), false);
sandbox.i.gs = ""; sandbox.i.view = "people"; e = new Map(); api.udxParCount(e); assert.equal(e.size, 0);
sandbox.i.view = "dex";

// lazy: nothing is fetched while another filter (or none) is on
sandbox.x = fakeMap();
api.udxParSync(); sandbox.i.dex = "company"; api.udxParSync();
assert.deepEqual(fetched, [], "pack is not loaded unless Church is on");
assert.equal(els.get("parList").hidden, true);

// Church on: manifest, then the hashed pack; dots layer, attribution, list
sandbox.i.dex = "institution/church";
api.udxParSync();
assert.match(els.get("parList").innerHTML, /Loading parishes/);
await flush(); await flush(); await flush();
assert.deepEqual(fetched, ["/packs/parishes.json", "/packs/" + man.file]);
const x = sandbox.x;
assert.ok(api.lay && x.hasLayer(api.lay), "dots layer is on the map");
assert.equal(api.lay.options.pane, "udxPar"); assert.equal(x.panes.udxPar.style.pointerEvents, "none");
assert.ok(Object.keys(x.attributionControl._bag).some((a) => a.includes("OpenStreetMap") && a.includes("ODbL")), "OSM credit added");
assert.match(info.line.innerHTML, /OpenStreetMap/);
assert.match(info.line.innerHTML, /Census/);
assert.match(info.line.innerHTML, /Esri/);
const P = api.pk;
assert.equal(P.N, man.n);
const inView = api.udxParRows().length;
assert.ok(inView > 20000 && inView < man.n, `lower-48 view lists ${inView}`);
assert.match(els.get("parList").innerHTML, new RegExp(`<b>${inView.toLocaleString("en-US")}</b> parishes in this map view`));
assert.equal((els.get("parList").innerHTML.match(/data-par="/g) || []).length, 200, "first page is 200");
assert.match(els.get("parList").innerHTML, /Show more/);
assert.ok(els.get("parList").innerHTML.includes("OpenStreetMap</a> contributors (ODbL)"), "list repeats the OSM credit");

// state filter lists every parish in that state, sorted by name
sandbox.i.gs = "42"; api.udxParSync();
const pa = api.udxParRows();
assert.equal(pa.length, man.gs["42"]);
for (let k = 1; k < pa.length; k++) assert.ok(P.n[pa[k - 1]] <= P.n[pa[k]]);
assert.match(els.get("parList").innerHTML, /parishes in Pennsylvania/);
const dens = new Set(pa.map((k) => P.den[P.e[k]]));
assert.ok(dens.has("rcc") && dens.has("episcopal"), "Catholic and Episcopal parishes both listed");
sandbox.i.gs = "ca-on"; api.udxParSync();
assert.match(els.get("parList").innerHTML, /parishes in Ontario/);
assert.ok(api.udxParRows().some((k) => P.den[P.e[k]] === "anglican"));

// Church has no snapshot institutions. Typing in #dq still narrows by name,
// with the sheet closed and udxMapRows() empty, and clearing restores the set.
const savedView = { ...sandbox.x.view };
sandbox.udxMapRows = () => [];
sandbox.I = (s) => String(s ?? "").trim().toLowerCase().replace(/\./g, "").replace(/\s+/g, " ");
const dq = new El("dq");
dq.value = "";
els.set("dq", dq);
sandbox.x.view = { w: -180, s: -90, e: 180, n: 90 };
sandbox.i.gs = "";
sandbox.i.dex = "institution/church";
assert.equal(api.udxParRows().length, man.n, "empty institution set still lists every parish");
dq.value = "Philadelphia";
const phila = api.udxParRows();
assert.ok(phila.length > 0 && phila.length < man.n, `Philadelphia narrowed to ${phila.length}`);
assert.ok(phila.every((k) => sandbox.I(P.n[k]).includes("philadelphia")));
dq.value = "";
assert.equal(api.udxParRows().length, man.n, "clearing the field restores 28,625");
sandbox.i.gs = "42";
assert.equal(api.udxParRows().length, 1211);
dq.value = "St. Mary";
const mary = api.udxParRows();
assert.ok(mary.length > 0 && mary.length < 1211, `St. Mary in PA narrowed to ${mary.length}`);
assert.ok(mary.every((k) => sandbox.I(P.n[k]).includes("st mary")));
const drawnTyped = [];
const prevCreate = sandbox.document.createElement;
sandbox.document.createElement = () => ({ style: {}, getContext: () => ({ scale() {}, beginPath() {}, arc() { drawnTyped.push(1); }, fill() {}, stroke() {} }) });
const kMary = mary[0];
const origin = pt((P.lon[kMary] + 180) * K - 30, (90 - P.lat[kMary]) * K - 30);
api.lay.createTile.call(api.lay, Object.assign(pt(0, 0), { z: 12, scaleBy() { return origin; } }));
assert.ok(drawnTyped.length > 0, "typed name still draws matching parish dots");
dq.value = "";
sandbox.document.createElement = prevCreate;
assert.equal(api.udxParRows().length, 1211, "clearing the field restores Pennsylvania");
sandbox.x.view = savedView;

// map tap: the nearest dot within the tolerance opens its popup
const k0 = pa[0];
const cp = x.latLngToContainerPoint([P.lat[k0], P.lon[k0]]);
const hit = api.udxParHit(pt(cp.x + 2, cp.y + 2));
assert.ok(hit >= 0);
assert.ok(Math.hypot(x.latLngToContainerPoint([P.lat[hit], P.lon[hit]]).x - cp.x - 2, x.latLngToContainerPoint([P.lat[hit], P.lon[hit]]).y - cp.y - 2) <= Math.hypot(2, 2) + 1e-9);
assert.equal(api.udxParHit(pt(10, 10)), -1, "no dot near the North Pole corner");
assert.match(api.udxParHtml(k0), new RegExp(P.n[k0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/&/g, "&amp;").replace(/'/g, "&#39;")));
const click = x.container.listeners.click[0];
let stopped = 0;
click({ target: { closest: () => null }, clientX: cp.x, clientY: cp.y, stopPropagation() { stopped++; }, preventDefault() {} });
assert.equal(stopped, 1); assert.equal(popups.length, 1);

// a drawn tile has canvas work only where parishes are
const drawn = [];
const ctx = { scale() {}, beginPath() {}, arc(px, py) { drawn.push([px, py]); }, fill() {}, stroke() {} };
sandbox.document.createElement = () => ({ style: {}, getContext: () => ctx });
const tile = api.lay.createTile.call(api.lay, Object.assign(pt(0, 0), { z: 6, scaleBy(s) { return pt(((-80 + 180) * K), ((90 - 41) * K)); } }));
assert.ok(tile && drawn.length > 0, "tile over Pennsylvania draws dots");

// Church off again: layer, credit and list go away
sandbox.i.dex = ""; api.udxParSync();
assert.equal(x.hasLayer(api.lay), false);
assert.equal(Object.keys(x.attributionControl._bag).some((a) => a.includes("OpenStreetMap")), false);
assert.equal(els.get("parList").hidden, true);
assert.match(info.line.innerHTML, /Census/);
assert.match(info.line.innerHTML, /Esri/);
assert.doesNotMatch(info.line.innerHTML, /OpenStreetMap/);

// pack decodes to the pinned coordinates, and rebuilds byte-identically when the pins are present
const pins = ["data/churches/rcc/parishes_rcc_us.csv.gz", "data/churches/rcc/parishes_rcc_ca.csv.gz", "data/churches/anglican/parishes_tec_us.csv.gz", "data/churches/anglican/parishes_acc_ca.csv.gz"];
if (pins.every((p) => existsSync(join(root, p)))) {
  const out = mkdtempSync(join(tmpdir(), "parpack-"));
  try {
    execFileSync("python3", [join(root, "tools/churches/build_parish_pack.py"), out], { stdio: "pipe" });
    const again = JSON.parse(readFileSync(join(out, "parishes.json"), "utf8"));
    assert.equal(again.file, man.file, "rebuild from the pins gives the committed pack");
    assert.ok(readFileSync(join(out, again.file)).equals(packBuf));
  } finally { rmSync(out, { recursive: true, force: true }); }
  console.log("pack rebuild: byte-identical");
} else console.log("pack rebuild: skipped (Episcopal/Anglican pins not on this branch yet)");

console.log(`dex279 parishes: ${man.n} (${Object.entries(man.by).map(([k, v]) => k + " " + v).join(", ")}) load only with Church on; dots, list, OSM credit`);
