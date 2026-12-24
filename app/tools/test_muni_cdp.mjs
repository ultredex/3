// Municipal (towns) drops Census CDPs, including Puerto Rico comunidad and
// zona urbana, and draws the remaining outlines at 0.8 px. Pennsylvania's
// us-place-2024 file goes from 2,002 outlines to 1,013.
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

const oldLoad = 'let n=await A(e).catch(()=>null);if(await St(),t!==pi||!n)return;ue=n,';
assert.equal(app.includes(oldLoad), false, "municipal load still keeps every place");
const mark = 'C.cur==="towns"&&(n={...n,features:n.features.filter(';
const at = app.indexOf(mark);
assert.ok(at > 0, "CDP filter missing");
const tail = ".test(f.properties.n))})";
const end = app.indexOf(tail, at);
assert.ok(end > at, "CDP filter did not close");
const expr = app.slice(at, end + tail.length);
assert.match(expr, /\/ \(CDP\|comunidad\|zona urbana\)\$\//);

function apply(features, cur) {
  let n = { type: "FeatureCollection", features };
  const C = { cur };
  eval(expr);
  return n;
}

const sample = [
  "Pittsburgh city",
  "Aaronsburg CDP",
  "Adjuntas comunidad",
  "Aguada zona urbana",
  "CDP",
  "North CDP",
  "Foo township",
  "Barrio zona urbana",
].map((n) => ({ type: "Feature", properties: { n, k: n }, geometry: null }));

const towns = apply(sample, "towns").features.map((f) => f.properties.n);
assert.deepEqual(towns, ["Pittsburgh city", "CDP", "Foo township"]);
const house = apply(sample, "ushouse").features.map((f) => f.properties.n);
assert.equal(house.length, sample.length);

const styleAt = app.indexOf("style:s=>{");
assert.ok(styleAt > 0, "boundary style missing");
const arrowAt = styleAt + "style:".length;
let depth = 0;
let styleEnd = -1;
for (let i = app.indexOf("{", arrowAt); i < app.length; i++) {
  if (app[i] === "{") depth++;
  else if (app[i] === "}") {
    depth--;
    if (depth === 0) { styleEnd = i + 1; break; }
  }
}
assert.ok(styleEnd > arrowAt, "boundary style did not close");
const arrow = app.slice(arrowAt, styleEnd);
assert.match(arrow, /lv==="town"\?1\.2:lv==="county"\?1\.6:lv==="state"\?2\.6:C\.cur==="towns"\?\.8:1\.6/);
assert.equal(arrow.includes("weight:o?3.5:1.6"), false);
const makeStyle = new Function("i", "C", "window", "lv", "return (" + arrow + ");");

function paint(cur, k, extra = {}) {
  const i = { gd: extra.gd || "", gl: extra.gl || "", gc: "", gs: "42" };
  const lv = extra.lv ?? (cur === "towns" ? "town" : "");
  const style = makeStyle(i, { cur }, { __pcShape: null }, lv);
  return style({ properties: { k, n: extra.n || "X" } });
}

const town = paint("towns", "4261000");
assert.equal(town.weight, 1.2);
assert.equal(paint("towns", "42001", { lv: "county" }).weight, 1.6);
assert.equal(paint("towns", "42", { lv: "state" }).weight, 2.6);
assert.equal(paint("towns", "42", { lv: "state" }).color, "#111");
assert.equal(town.color, "#1f2937");
assert.equal(town.fill, false);
assert.equal(paint("ushouse", "4261000").weight, 1.6);
assert.equal(paint("schools", "4261000").weight, 1.6);
assert.equal(paint("postal", "4261000").weight, 1.6);
assert.equal(paint("senate", "4261000").weight, 1.6);
const selected = paint("towns", "4261000", { gd: "4261000" });
assert.equal(selected.weight, 3.5);
assert.equal(selected.color, "#111");

const manPath = html.match(/\/snap\/udx046\/manifest\.[0-9a-f]+\.json/);
assert.ok(manPath, "udx046 manifest missing from index.html");
const manifest = await (await fetch(origin + manPath[0])).json();
const rel = manifest.geo["us-place-2024/42"];
assert.ok(rel, "Pennsylvania places missing from the manifest");
const buf = Buffer.from(await (await fetch(origin + "/snap/udx046/" + rel)).arrayBuffer());
const fc = JSON.parse((buf[0] === 0x1f && buf[1] === 0x8b ? gunzipSync(buf) : buf).toString("utf8"));
assert.equal(fc.features.length, 2002);
const kept = apply(fc.features, "towns");
assert.equal(kept.features.length, 1013);
const names = new Set(kept.features.map((f) => f.properties.n));
assert.equal(names.has("Pittsburgh city"), true);
assert.equal(names.has("Philadelphia city"), true);
assert.equal(names.has("Aaronsburg CDP"), false);
assert.equal(names.has("Hershey CDP"), false);
for (const f of kept.features) {
  assert.equal(/ (CDP|comunidad|zona urbana)$/.test(f.properties.n), false);
}
const untouched = apply(fc.features, "ushouse");
assert.equal(untouched.features.length, 2002);

console.log(`${id}: Municipal keeps ${kept.features.length} of ${fc.features.length} Pennsylvania outlines; town lines are 1.2 px`);
