// dex279: a failed boundary range clears on the next success. The short
// backoff inside je() runs first. One delayed retry redraws the layer; a
// second failure does not arm another timer.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import vm from "node:vm";

const app = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../public/app.js"), "utf8");
assert.match(app, /Qo="dex300"/);
const start = app.indexOf("var Le=new Map");
const end = app.indexOf("var lc=4096", start);
assert.ok(start > 0 && end > start, "boundary loader missing");
const src = app.slice(start, end);
assert.match(src, /function boundsRecover\(/);
assert.match(src, /boundsDelay=\[3e3,1e4,3e4,6e4,12e4\]/);

const timers = [];
let seq = 0;
let rjsonCalls = 0;
let rangeCalls = 0;
let chunkCalls = 0;
let warn = null;
const body = { dataset: {} };
const document = {
  body,
  getElementById(id) { return id === "boundWarn" ? warn : null; },
  createElement() {
    return {
      id: "",
      hidden: true,
      style: {},
      textContent: "",
      setAttribute() {},
      replaceChildren() {},
      appendChild() {},
    };
  },
};
body.appendChild = (el) => { if (el && el.id === "boundWarn") warn = el; };

function setTimeout(fn, ms) {
  const id = ++seq;
  timers.push({ id, fn, ms, cleared: false });
  return id;
}
function clearTimeout(id) {
  const t = timers.find((x) => x.id === id);
  if (t) t.cleared = true;
}
function Ht(url, opts) {
  const u = String(url);
  if (u.endsWith(".r.json")) {
    rjsonCalls++;
    return Promise.resolve({ ok: false, status: 404, body: { cancel() { return Promise.resolve(); } } });
  }
  if (u.includes(".r/")) {
    chunkCalls++;
    return Promise.reject(new Error("chunk"));
  }
  rangeCalls++;
  if (rangeCalls <= 8) return Promise.reject(new Error("net"));
  const m = /bytes=(\d+)-(\d+)/.exec(opts?.headers?.Range || "");
  const n = m ? Number(m[2]) - Number(m[1]) + 1 : 0;
  const b = new Uint8Array(n);
  return Promise.resolve({ status: 206, arrayBuffer: async () => b.buffer });
}

const sandbox = {
  timers, document, console, setTimeout, clearTimeout, Ht,
  Gs: () => false,
  window: {},
  Uint8Array, Map, Set, Promise, Error, Math, Number, String, Array, Object, JSON,
};
async function drive(p) {
  let settled = false, error;
  p.then(() => { settled = true; }, (e) => { settled = true; error = e; });
  for (let n = 0; n < 50 && !settled; n++) {
    for (let k = 0; k < 12; k++) await Promise.resolve();
    if (settled) break;
    const next = timers.find((t) => !t.cleared && !t.ran && t.fn.name !== "boundsRecover" && t.fn.name !== "boundsNoteHide");
    if (!next) continue;
    next.ran = true;
    next.fn();
  }
  if (!settled) throw new Error("drive timed out");
  if (error) throw error;
}
sandbox.drive = drive;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(src, sandbox);

const out = await vm.runInContext(`(async () => {
  const redraws = [];
  const url = "/tiles/a.pmtiles";
  const src = { url, hdr: null, leafAll: null, leaves: new Map(), tiles: new Map() };
  boundsSrc.push(src);
  boundsLy.push({ src, layer: { redraw() { redraws.push(1); return je(url, 0, 8, true); } } });
  let failed = 0;
  try { await drive(je(url, 0, 8, true)); } catch { failed++; }
  try { await drive(je(url, 0, 8, true)); } catch { failed++; }
  const armed = timers.filter((t) => !t.cleared && !t.ran && t.fn.name !== "boundsNoteHide");
  const flag = document.body.dataset.bounds;
  const hidden = document.getElementById("boundWarn").hidden;
  const text = document.getElementById("boundWarn");
  await armed[0].fn();
  let rejected = 0;
  for (const p of [...Le.values(), ...Un.values()]) {
    const bad = await Promise.race([p.then(() => false, () => true), Promise.resolve(false)]);
    if (bad) rejected++;
  }
  await sc(url, 0, 8, 100).catch(() => {});
  await sc(url, 0, 8, 100).catch(() => {});
  return {
    failed, flag, hidden,
    armed: armed.map((t) => t.ms),
    timers: timers.filter((t) => t.fn.name === "boundsRecover").length,
    redraws: redraws.length,
    bounds: document.body.dataset.bounds,
    hasBounds: Object.prototype.hasOwnProperty.call(document.body.dataset, "bounds"),
    toast: document.getElementById("boundWarn").hidden,
    rejected, le: Le.size,
  };
})()`, sandbox);

assert.equal(out.failed, 2, "both loads fail");
assert.equal(out.flag, "fail");
assert.equal(out.hidden, false, "toast is shown");
assert.deepEqual(out.armed, [3000], "one 3s retry");
assert.equal(out.redraws, 1, "retry redraws once");
assert.equal(out.timers, 1, "retries do not stack");
assert.equal(out.hasBounds, false, "dataset.bounds deleted");
assert.equal(out.toast, true, "toast hidden");
assert.equal(out.rejected, 0, "failed promises are not cached");
assert.equal(out.le, 0, "Le does not keep a failed chunk");
assert.equal(rjsonCalls, 2, "retry refetches the sidecar index");
assert.equal(rangeCalls, 9, "eight failed ranges then one success");
assert.equal(chunkCalls, 2, "a failed chunk is fetched again");
assert.equal(warn && warn.hidden, true);

console.log("dex279 bounds recover: flag cleared, toast hidden, one retry");
