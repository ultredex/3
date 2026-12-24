// dex279: a boundary layer draws every state the view intersects.
// Pennsylvania is selected and the view covers PA, NY, OH and NJ, so county
// lines are drawn in all four, the selected state first. Municipal draws
// town, then county, then state, with the state line on top.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import vm from "node:vm";

const app = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../public/app.js"), "utf8");
assert.match(app, /Qo="dex300"/);
const start = app.indexOf("var bndCap=");
const end = app.indexOf("function ad(", start);
assert.ok(start > 0 && end > start, "viewport boundary loader missing");
const src = app.slice(start, end);
assert.match(src, /lv==="town"\?1\.2:lv==="county"\?1\.6:lv==="state"\?2\.6:C\.cur==="towns"\?\.8:1\.6/);
assert.match(src, /opt\.pane="stLinePane"/);
assert.match(src, /window\.__muniLevels=\["state","county","town"\]/);
assert.match(src, /us-cousub-2024\/\$\{i\.gs\}/);
assert.match(src, /C\.cur==="towns"&&\(n=\{\.\.\.n,features:n\.features\.filter/);
assert.match(src, /function bndTownStates\(list\)/);
assert.match(src, /plan==="us-place-2024"\)\{if\(!\(i\.gs&&\/\^\\d\{2\}\$\/\.test\(i\.gs\)\)&&!\(typeof ct!=="undefined"&&ct&&ct\.size\)&&typeof ge==="function"\)await ge\(\)/);
assert.match(src, /String\(f\.properties\.k\)\.startsWith\(i\.gs\)/);
assert.match(src, /ccMiss/);
assert.match(src, /ccState/);

const boxes = {
  42: [-80.52, 39.72, -74.69, 42.27],
  36: [-79.76, 40.5, -71.86, 45.02],
  39: [-84.82, 38.4, -80.52, 41.98],
  34: [-75.56, 38.93, -73.89, 41.36],
  10: [-75.79, 38.45, -75.05, 39.84],
};

function fcFor(rel) {
  const st = /\/(\d{2})(?:\.|$)/.exec(rel);
  const k = st ? st[1] + "001" : "state";
  return {
    type: "FeatureCollection",
    features: [{ type: "Feature", properties: { k, n: rel }, geometry: { type: "Polygon", coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] } }],
  };
}

const els = {};
const draws = [];
const calls = [];
let inflight = 0;
let maxInflight = 0;
let zoom = 7;
const box = { w: -85.5, s: 39.0, e: -73.5, n: 45.2 };

const sandbox = {
  boundsClear() {},
  draws, calls, els,
  i: { gs: "42", gc: "", gd: "", gl: "", open: "" },
  C: { cur: "", on: true },
  Xb: { ushouse: "us-cd-119", statehouse: "us-sldl-2024", senate: "us-sldu-2024", schools: "us-school-unified-2024", towns: "us-place-2024", postal: "us-zcta-2024" },
  Mn: () => !sandbox.C.cur,
  T: new Map(),
  x: {
    getZoom: () => zoom,
    getBounds: () => ({ getWest: () => box.w, getSouth: () => box.s, getEast: () => box.e, getNorth: () => box.n }),
    removeLayer() {},
  },
  Ve: null,
  ue: null,
  pi: 0,
  Zr: new Map(),
  Kr: null,
  $: { geo: {}, cc: null },
  window: {},
  document: {
    getElementById(id) { return els[id] || null; },
    createElement() { return { id: "", hidden: true, textContent: "" }; },
    head: { appendChild(el) { if (el.id) els[el.id] = el; } },
    body: { appendChild(el) { if (el.id) els[el.id] = el; } },
  },
  L: {
    geoJSON(fc, opts) {
      draws.push({ keys: fc.features.map((f) => f.properties.k), style: opts.style });
      return { _fc: fc, addTo() { return this; } };
    },
  },
  St: () => Promise.resolve(),
  setTimeout, clearTimeout,
  A(rel) {
    calls.push(rel);
    inflight++;
    maxInflight = Math.max(maxInflight, inflight);
    const slow = /us-county-2024\/42/.test(rel);
    return new Promise((res) => setTimeout(() => { inflight--; res(fcFor(rel)); }, slow ? 30 : 5));
  },
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(src, sandbox);

function reset(states) {
  draws.length = 0;
  calls.length = 0;
  inflight = 0;
  maxInflight = 0;
  sandbox.bndCache.clear();
  sandbox.bndLayers.clear();
  sandbox.ue = null;
  sandbox.Ve = null;
  sandbox.i.gs = "42";
  sandbox.i.gc = "";
  sandbox.i.gd = "";
  sandbox.i.gl = "";
  sandbox.i.open = "";
  sandbox.C.cur = "";
  zoom = 7;
  box.w = -85.5; box.s = 39.0; box.e = -73.5; box.n = 45.2;
  sandbox.T = new Map();
  for (const k of states) sandbox.T.set(k, { k, b: boxes[k] || [-80, 40, -70, 45] });
  sandbox.$.geo = {};
  for (const k of states) {
    sandbox.$.geo["us-county-2024/" + k] = "geo/us-county-2024/" + k + ".json.gz";
    sandbox.$.geo["us-place-2024/" + k] = "geo/us-place-2024/" + k + ".json.gz";
    sandbox.$.geo["us-cd-119/" + k] = "geo/us-cd-119/" + k + ".json.gz";
  }
  sandbox.$.geo["us-state-2024/us"] = "geo/us-state-2024/us.json.gz";
  sandbox.$.geo["us-cd-119-simp/42"] = "geo/us-cd-119-simp/42.json.gz";
}

const four = ["36", "39", "34", "42"];
reset(four);
await sandbox.rd();
const drawn = draws.map((d) => d.keys[0].slice(0, 2));
assert.equal(drawn[0], "42", "the selected state is drawn first");
assert.deepEqual(drawn.slice(1).sort(), ["34", "36", "39"], "county lines also draw in NY, OH and NJ");
assert.ok(maxInflight <= 3, "concurrency stays at " + maxInflight);
assert.equal(draws[0].style({ properties: { k: "42003" } }).weight, 1.6);
assert.equal(calls.filter((r) => r.startsWith("geo/us-county-2024/")).length, 4);

const before = calls.length;
await sandbox.rd();
assert.equal(calls.length, before, "a second draw uses the cache");
assert.equal(draws.at(-4).keys[0].slice(0, 2), "42");
assert.deepEqual(draws.slice(-3).map((d) => d.keys[0].slice(0, 2)).sort(), ["34", "36", "39"]);

sandbox.T.set("10", { k: "10", b: boxes[10] });
sandbox.$.geo["us-county-2024/10"] = "geo/us-county-2024/10.json.gz";
box.s = 38.4;
const nCalls = calls.length;
sandbox.bndPan();
await new Promise((r) => setTimeout(r, 120));
assert.ok(calls.slice(nCalls).includes("geo/us-county-2024/10.json.gz"), "panning into Delaware loads that county file");
assert.equal(calls.slice(nCalls).filter((r) => /\/(?:36|39|34|42)\.json/.test(r)).length, 0, "states already drawn are not fetched again");
assert.ok(draws.some((d) => d.keys[0].startsWith("10")));

reset(four);
zoom = 6;
sandbox.C.cur = "towns";
await sandbox.rd();
assert.equal(calls.some((r) => r.includes("us-place-2024")), false, "towns stay unloaded below the zoom gate");
assert.equal(calls[0], "geo/us-county-2024/42.json.gz", "county outlines start with the selected state");
assert.deepEqual(calls.filter((r) => r.includes("us-county-2024")).map((r) => r.match(/(\d{2})\.json/)[1]).sort(), ["34", "36", "39", "42"]);
assert.equal(calls.at(-1), "geo/us-state-2024/us.json.gz", "the state outline is drawn after the counties");
assert.match(sandbox.els.bndZoom.textContent, /Zoom in to see Municipal/);
assert.equal(sandbox.els.bndZoom.hidden, false);
assert.equal(JSON.stringify(sandbox.window.__muniLevels), '["state","county","town"]');

reset(four);
zoom = 9;
sandbox.C.cur = "towns";
await sandbox.rd();
assert.equal(calls[0], "geo/us-place-2024/42.json.gz", "towns start with the selected state");
assert.deepEqual(calls.filter((r) => r.includes("us-place-2024")).map((r) => r.match(/(\d{2})\.json/)[1]), ["42"]);
assert.equal(calls.filter((r) => r.includes("us-county-2024"))[0], "geo/us-county-2024/42.json.gz");
assert.equal(calls.at(-1), "geo/us-state-2024/us.json.gz", "state is the last layer, so it paints on top");
assert.equal(draws[0].style({ properties: { k: "42003" } }).weight, 1.2);
assert.ok(draws.some((d) => d.style({ properties: { k: "42003" } }).weight === 1.6));
assert.equal(draws.at(-1).style({ properties: { k: "42" } }).weight, 2.6);
assert.equal(draws.at(-1).style({ properties: { k: "42" } }).color, "#111");
assert.equal(sandbox.els.bndZoom.hidden, true);

reset(["42", "36", "39", "34", "10", "11", "12", "13", "15", "16", "17", "18"]);
zoom = 5;
sandbox.C.cur = "";
await sandbox.rd();
assert.deepEqual(calls, ["geo/us-state-2024/us.json.gz"], "a low zoom with many states fetches the state file once");

reset(four);
zoom = 6;
sandbox.C.cur = "ushouse";
await sandbox.rd();
assert.ok(calls.includes("geo/us-cd-119-simp/42.json.gz"), "a simplified county file is used when the manifest has one");
assert.equal(calls.includes("geo/us-cd-119/42.json.gz"), false);

reset(four);
sandbox.i.gs = "ca-on";
sandbox.T.set("ca-on", { k: "ca-on", b: [-95, 41, -74, 57] });
await sandbox.rd();
assert.equal(calls.length, 0, "Canada keeps its own layers and does not load US county files");

reset(four);
zoom = 9;
sandbox.C.cur = "towns";
sandbox.i.gs = "";
box.w = -78.5; box.s = 40.2; box.e = -76.5; box.n = 41.6;
sandbox.T.set("54", { k: "54", b: [-82.64, 37.2, -77.72, 40.64] });
sandbox.$.geo["us-place-2024/54"] = "geo/us-place-2024/54.json.gz";
sandbox.ct = new Map([
  ["42003", { k: "42003", s: "42", b: [-80.2, 40.0, -75.0, 42.2] }],
  ["36003", { k: "36003", s: "36", b: [-78.4, 41.55, -76.6, 42.5] }],
  ["54001", { k: "54001", s: "54", b: [-78.4, 40.15, -76.6, 40.25] }],
]);
await sandbox.rd();
assert.deepEqual(calls.filter((r) => r.includes("us-place-2024")).map((r) => r.match(/(\d{2})\.json/)[1]), ["42"], "a county sliver does not load a town pack");

reset(["42"]);
zoom = 9;
sandbox.C.cur = "towns";
sandbox.ct = undefined;
const savedA = sandbox.A;
sandbox.A = (rel) => {
  calls.push(rel);
  const fc = fcFor(rel);
  fc.features.push({ type: "Feature", properties: { k: "3610000", n: "Other village" }, geometry: fc.features[0].geometry });
  return Promise.resolve(fc);
};
await sandbox.rd();
assert.deepEqual(draws[0].keys, ["42001"], "town outlines are clipped to the selected state");
sandbox.A = savedA;

const poly = { type: "Polygon", coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] };
const feat = (k, n) => ({ type: "Feature", properties: { k, n }, geometry: poly });
function armCounty(mode) {
  reset(["42"]);
  sandbox.Kr = null;
  sandbox.Zr = new Map();
  sandbox.ccMiss.clear();
  sandbox.ccState.clear();
  sandbox.$.cc = { b: "geo/us-cousub-2024-c/79daab27/", x: "42101" };
  sandbox.$.geo["us-cousub-2024/42"] = "geo/us-cousub-2024/42.json.gz";
  sandbox.A = (rel) => {
    calls.push(rel);
    if (String(rel).includes("us-cousub-2024-c/")) {
      if (mode === "miss") return Promise.reject(new Error("404"));
      return Promise.resolve({ type: "FeatureCollection", features: [feat("4203502032", "Allison township")] });
    }
    if (String(rel).includes("us-cousub-2024/")) {
      return Promise.resolve({ type: "FeatureCollection", features: [
        feat("4203502032", "Allison township"),
        feat("3600100001", "Other"),
        feat("4203511640", "Castanea township"),
      ] });
    }
    return Promise.resolve(fcFor(rel));
  };
}
armCounty("miss");
sandbox.i.gc = "42101";
await sandbox.rd();
assert.equal(calls.length, 0, "a county in cc.x is not requested");

armCounty("hit");
sandbox.i.gc = "42035";
await sandbox.rd();
assert.equal(calls[0], "geo/us-cousub-2024-c/79daab27/42035.json.gz");
assert.equal(calls.some((r) => r.includes("us-cousub-2024/42")), false, "a present county tile is not replaced by the state file");
assert.deepEqual(draws[0].keys, ["4203502032"]);

armCounty("miss");
sandbox.i.gc = "42035";
await sandbox.rd();
assert.deepEqual(calls.slice(0, 2), [
  "geo/us-cousub-2024-c/79daab27/42035.json.gz",
  "geo/us-cousub-2024/42.json.gz",
]);
assert.deepEqual(draws[0].keys, ["4203502032", "4203511640"], "a 404 county tile falls back to that county's rows in the state file");
assert.ok(calls.includes("geo/us-county-2024/42.json.gz"), "county outlines still draw after the fallback");

reset(["42"]);
sandbox.Kr = null;
sandbox.Zr = new Map();
sandbox.ccMiss.clear();
sandbox.ccState.clear();
sandbox.$.cc = { b: "geo/us-cousub-2024-c/79daab27/", x: "42101" };
sandbox.$.geo["us-cousub-2024/42"] = "geo/us-cousub-2024/42.97828152.json.gz";
sandbox.A = (rel) => {
  calls.push(rel);
  if (String(rel).includes("us-cousub-2024-c/")) return Promise.reject(new Error("404"));
  if (String(rel).includes("42.97828152")) {
    const body = { type: "FeatureCollection", features: [
      feat("4203502032", "Allison township"),
      feat("4200301000", "Allegheny township"),
      feat("4202912340", "London Grove township"),
      feat("3600100001", "Other"),
    ] };
    return new Promise((res) => { setTimeout(() => res(body), 30); });
  }
  return Promise.resolve(fcFor(rel));
};
const counties = ["42035", "42003", "42029"];
const pending = [];
for (const gc of counties) {
  sandbox.i.gc = gc;
  pending.push(sandbox.rd());
}
await Promise.all(pending);
const stateFetches = calls.filter((r) => r.includes("42.97828152"));
assert.equal(stateFetches.length, 1, "three counties share one fetch of 42.97828152.json.gz");
assert.equal(new Set(calls.filter((r) => r.includes("us-cousub-2024-c/"))).size, 3);
assert.equal(sandbox.Zr.get("42035").features.length, 1);
assert.equal(sandbox.Zr.get("42003").features[0].properties.n, "Allegheny township");
assert.equal(sandbox.Zr.get("42029").features[0].properties.n, "London Grove township");
const afterFirst = calls.length;
sandbox.Zr = new Map();
for (const gc of counties) {
  sandbox.i.gc = gc;
  await sandbox.rd();
}
assert.equal(calls.length, afterFirst, "a remembered county 404 is not fetched again");
assert.equal(calls.filter((r) => r.includes("42.97828152")).length, 1);

sandbox.udxHeatRestyle = () => {};
reset(["42", "36", "39", "34", "10", "11", "12", "13", "15", "16", "17", "18"]);
zoom = 5;
sandbox.udxLayer = "heat";
sandbox.udxHeatPick = () => "wikidata:Q37158";
await sandbox.rd();
assert.deepEqual(calls, ["geo/us-state-2024/us.json.gz"], "zoomed-out heat keeps one state file");

reset(["42", "36", "39", "34", "10", "11", "12", "13", "15", "16", "17", "18"]);
zoom = 6;
sandbox.udxLayer = "heat";
sandbox.udxHeatPick = () => "wikidata:Q37158";
await sandbox.rd();
assert.deepEqual(
  calls.filter((r) => r.includes("us-county-2024")).map((r) => r.match(/(\d{2})\.json/)[1]).sort(),
  ["10", "11", "12", "13", "15", "16", "17", "18", "34", "36", "39", "42"],
  "county heat loads every state in view",
);
assert.equal(calls.some((r) => r.includes("us-state-2024/us")), false, "county heat does not collapse to the state outline");

reset(["42", "36", "39", "34", "10", "11", "12", "13", "15", "16", "17", "18"]);
zoom = 6;
sandbox.udxLayer = "bubbles";
sandbox.udxHeatPick = () => "wikidata:Q37158";
await sandbox.rd();
assert.equal(calls.filter((r) => r.includes("us-county-2024")).length, 12, "bubbles at county zoom load the same county packs");

sandbox.Math = Math;
const opSrc = app.slice(app.indexOf("function udxHeatOp"), app.indexOf("function udxHeatSwatches"));
assert.match(opSrc, /Math\.sqrt\(hn\/max\)/);
assert.match(app, /padding:6px 8px 10px/);
assert.match(app, /#dexHeatLeg\{[^}]*overflow:visible/);
vm.runInContext(opSrc + "\nthis.udxHeatOp=udxHeatOp;", sandbox);
assert.equal(sandbox.udxHeatOp(1, 2998), 0.08);
assert.equal(sandbox.udxHeatOp(2998, 2998), 0.9);
assert.ok(sandbox.udxHeatOp(20, 2998) < 0.2, "a low count stays pale");

console.log("dex279 boundaries: county lines in PA NY OH NJ, selected state first; municipal stacks town, county, state; town packs stay on the selected state; a missing county tile uses the state file");
