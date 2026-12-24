// The bottom-bar placeholder is vn(). It must be the state name alone.
// The old " · US House" suffix was written on the US House geo pick and
// left in place, because a boundary click does not call vn() again.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const app = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../public/app.js"), "utf8");
const id = app.match(/Qo="(dex\d+)"/)[1];
const start = app.indexOf("function vn()");
const end = app.indexOf("var yu=", start);
assert.ok(start > 0 && end > start, "vn() missing");
const src = app.slice(start, end);
assert.equal(src.includes("US House"), false);
assert.equal(src.includes("ushouse"), false);
assert.equal(app.split("function vn()").length - 1, 1);

const zMatch = app.match(/z=(t=>\/\^ca-\[a-z\]\{2\}\$\/\.test\(t\))/);
assert.ok(zMatch, "Canadian province predicate missing");

const T = new Map([
  ["42", { n: "Pennsylvania", a: "PA" }],
  ["ca-on", { n: "Ontario", a: "ON" }],
]);

function label(state) {
  const i = {
    gs: state.gs ?? "",
    gc: state.gc ?? "",
    gd: state.gd ?? "",
    gl: state.gl ?? "",
  };
  const C = { cur: state.cur ?? "" };
  return new Function("T", "i", "C", "Pi", "udxPlaceTail", "Ne", "udxLegLabel", "Ue", `
    const z = ${zMatch[1]};
    ${src}
    return vn();
  `)(
    T,
    i,
    C,
    () => state.place ?? null,
    (t) => t,
    () => "district",
    () => "legislature",
    () => state.county ?? null,
  );
}

assert.equal(label({ gs: "42", cur: "ushouse" }), "Pennsylvania");
assert.equal(label({ gs: "42", cur: "towns" }), "Pennsylvania");
assert.equal(label({ gs: "42", cur: "schools" }), "Pennsylvania");
assert.equal(label({ gs: "42" }), "Pennsylvania");
assert.equal(label({ cur: "ushouse" }), "United States");
assert.equal(label({}), "United States");
assert.equal(label({ gs: "99", cur: "ushouse" }), "99");
assert.equal(label({ gs: "ca-on", cur: "ushouse" }), "Ontario");
assert.equal(label({ gs: "42", gd: "4201", cur: "ushouse" }), "district");
assert.equal(label({ gs: "42", gl: "school:1", cur: "schools" }), "legislature");
assert.equal(label({ gs: "42", gc: "42003", county: "Allegheny", cur: "ushouse" }), "Allegheny, PA");
assert.equal(label({ gs: "42", gc: "42003", cur: "towns" }), "Pennsylvania");
assert.equal(label({ gs: "42", place: "Pittsburgh city", cur: "ushouse" }), "Pittsburgh city");

console.log(`${id}: bottom bar is the state name, with no US House suffix`);
