// dex175: Dots draws each loaded location on the points canvas, and a failed
// out-of-state pack does not throw, warn, or drop the points already loaded.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import vm from "node:vm";
import { injectHooks } from "./udx_page.mjs";

const app = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../public/app.js"), "utf8");
assert.match(app, /Qo="dex300"/);
assert.equal(app.includes('if(k==="dots"){b.disabled'), false, "Dots is not a disabled stub");
assert.equal(app.includes('aria-disabled","true"'), false);
assert.match(app, /function udxDotsFrame\(/);
assert.match(app, /if\(udxLayer==="dots"\)return udxDotsFrame\(\)/);
assert.equal(app.includes("window.__dexDots="), false, "the dots snapshot is not shipped");
const hooked = injectHooks(app);

const src = hooked.slice(hooked.indexOf("var udxDotsMiss"), hooked.indexOf("function ea()"));
const warns = [];
const sandbox = {
  console: { warn: (...a) => warns.push(a.join(" ")), log() {}, error: (...a) => warns.push("error " + a.join(" ")) },
  _later: [],
  setTimeout(fn) { sandbox._later.push(fn); return 0; },
  clearTimeout() {},
};
vm.createContext(sandbox);
vm.runInContext(
  `
  var Ye=new Set, de=new Map, En="list", _n=1, K=new Map, Xe={key:"",d:null};
  var i={gs:"42",gc:"",gd:"",open:""}, x={ok:1}, ws=[{k:"42"},{k:"34"},{k:"36"}], Y=null;
  var Zt={mode:"bubbles",total:9,outside:2}, Cn="", udxLayer="dots", window={};
  var document={body:{dataset:{}}};
  var V={refresh(){ this.n=(this.n||0)+1; }}, vs=()=>{};
  var pa={st:"42", n:3, wx:new Float64Array([0.2,0.21,0.22]), wy:new Float64Array([0.4,0.41,0.42]), g:new Int32Array([0,1,2])};
  function At(t){ return t==="42"||t==="34"; }
  function Md(t){ return t==="34"||t==="36"; }
  function Wt(t){
    if (t==="34") return Promise.reject(new Error("404 /snap/udx046/pts/s34.json"));
    return Promise.resolve();
  }
  function Ll(t){ return t==="42"?pa:null; }
  function Sd(rows){
    let n=0; for (const r of rows) n+=r.n;
    return {n, rows: rows.map(r=>r.st)};
  }
  var ta=()=>false;
  ${src}
  de.set("42", pa);
  `,
  sandbox,
);

const frame = sandbox.udxDotsFrame();
assert.equal(frame.bub, null, "Dots does not draw count bubbles");
assert.deepEqual(JSON.parse(JSON.stringify(frame.pts.rows)), ["42"], "in-state points are drawn before other packs");
assert.equal(frame.pts.n, 3);
assert.equal(sandbox.Zt.mode, "points");
assert.equal(warns.length, 0, "building dots does not warn");

await sandbox.udxDotsRun("34");
assert.equal(warns.length, 0, "a 404 out-of-state pack does not warn");
assert.equal(sandbox.udxDotsMiss.has("34"), true);
const again = sandbox.udxDotsFrame();
assert.equal(again.bub, null);
assert.deepEqual(JSON.parse(JSON.stringify(again.pts.rows)), ["42"], "the failed pack leaves the in-state dots up");
assert.equal(sandbox.window.__dexDots.loaded.includes("42"), true);
assert.equal(sandbox.window.__dexDots.miss.includes("34"), true);

const bubSrc = app.slice(app.indexOf("function ea()"), app.indexOf("function vs()"));
assert.match(bubSrc, /if\(udxLayer==="dots"\)return udxDotsFrame\(\)/);
assert.match(bubSrc, /pts\.n>1500/, "Bubbles still aggregates a large point set");
console.log("dex279 dots: in-state points first, 404 pack ignored");
