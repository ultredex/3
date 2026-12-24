// dex164: history eviction only. A full store must keep the search just added.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import vm from "node:vm";

const app = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../public/app.js"), "utf8");

function endOfFn(src, name) {
  const at = src.indexOf("function " + name + "(");
  if (at < 0) throw new Error("missing " + name);
  let depth = 0;
  for (let k = src.indexOf("{", at); k < src.length; k++) {
    if (src[k] === "{") depth++;
    else if (src[k] === "}") {
      depth--;
      if (depth === 0) return k + 1;
    }
  }
  throw new Error("unclosed " + name);
}

const helpers = app.slice(app.indexOf("Hl="), endOfFn(app, "Hn"));
const ghostSrc = app.slice(app.indexOf("var udxGhostFull"), endOfFn(app, "udxHistAdd"));
const store = new Map();
const sandbox = {
  localStorage: {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  },
};
vm.createContext(sandbox);
vm.runInContext(
  helpers +
    "\n" +
    ghostSrc +
    `
this.api = {
  udxHistAdd,
  reset() { udxHistRows = null; },
  rows() { return udxHistRows; },
};
`,
  sandbox,
);
const api = sandbox.api;

function fresh() {
  store.clear();
  api.reset();
}

fresh();
const legacy = [];
for (let i = 0; i < 200; i++) legacy.push({ q: "popular " + i, n: 9 });
store.set("udx.qhist.v1", JSON.stringify(legacy));
api.reset();
api.udxHistAdd("brand new search");
let rows = api.rows();
assert.equal(rows.length, 200, "cap stays 200");
assert.equal(rows.filter((r) => r.q === "brand new search").length, 1, "new search survived a full history");
assert.equal(rows.filter((r) => String(r.q).startsWith("popular ")).length, 199);
assert.equal(rows.find((r) => r.q === "brand new search").n, 1);
assert.ok(rows.find((r) => r.q === "brand new search").t > 0, "new row stores a last-used time");

const stamped = [];
const now = Date.now();
for (let i = 0; i < 200; i++) stamped.push({ q: "old " + i, n: 5, t: now - 100000 + i });
store.set("udx.qhist.v1", JSON.stringify(stamped));
api.reset();
api.udxHistAdd("just typed");
rows = api.rows();
assert.equal(rows.length, 200);
assert.ok(rows.some((r) => r.q === "just typed"));
assert.ok(!rows.some((r) => r.q === "old 0"), "least recently used row is the one removed");
api.udxHistAdd("just typed");
assert.equal(api.rows().find((r) => r.q === "just typed").n, 2, "using a saved search bumps its count");
assert.equal(api.rows().length, 200);

console.log("ghost gate: history eviction keeps the new search");
