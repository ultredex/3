// dex279: two quick range failures are a blip, not a toast. A read that
// keeps failing shows the toast, and a later boundary read clears it.
// Retries stop when the request is superseded. The happy path fetches once.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import vm from "node:vm";

const app = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../public/app.js"), "utf8");
assert.match(app, /Qo="dex300"/);
assert.match(app, /boundsGap=\[800,2500,6e3\]/);
assert.match(app, /function boundsNoteHide\(\)/);
assert.match(app, /setTimeout\(boundsNoteHide,6e3\)/);
assert.match(app, /aria-label","Dismiss map boundaries notice"/);
assert.match(app, /z-index:1004;/);
assert.match(app, /function boundsAnchor\(/);
assert.match(app, /boundGap/);
assert.match(app, /borderTopWidth/);
assert.match(app, /clipPath/);
assert.equal(app.includes('translateY("'), false, "the row offset must not scroll with the list");
assert.equal(app.includes('setProperty("top"'), false, "the sheet top is not moved out from under the rows");
assert.match(app, /pointer-events:none/);
assert.match(app, /pointer-events:auto/);
assert.match(app, /boundsTold===v\)return/);
assert.match(app, /Ultredex: map boundaries unavailable \(\$\{n\}\) \$\{t\}/);
assert.match(app, /\(M\|\|S\)&&boundsClear\(\)/);
assert.match(app, /fc&&boundsClear\(\)/);
assert.match(app, /bndLayers\.set\(key,layer\);(?:typeof udxLayer!=="undefined"&&\(udxLayer==="heat"\|\|udxLayer==="bubbles"\)&&udxHeatRestyle\(\);)?boundsClear\(\)/);

const start = app.indexOf("var Le=new Map");
const end = app.indexOf("var lc=4096", start);
assert.ok(start > 0 && end > start, "boundary loader missing");
const src = app.slice(start, end);

function harness(fail) {
  const timers = [];
  const ctl = { fail };
  const gate = { on: true };
  let seq = 0;
  let rangeCalls = 0;
  let warns = 0;
  let warn = null;
  const body = { dataset: {} };
  const document = {
    body,
    getElementById(id) { return id === "boundWarn" ? warn : null; },
    createElement() {
      const el = {
        id: "",
        hidden: true,
        style: {},
        textContent: "",
        type: "",
        attrs: {},
        children: [],
        listeners: {},
        setAttribute(k, v) { el.attrs[k] = String(v); },
        replaceChildren() { el.children.length = 0; el.textContent = ""; },
        appendChild(child) {
          el.children.push(child);
          el.textContent += child && (child.textContent || child.nodeValue) || "";
          return child;
        },
        addEventListener(type, fn) { (el.listeners[type] || (el.listeners[type] = [])).push(fn); },
      };
      return el;
    },
    createTextNode(text) { return { textContent: text, nodeValue: text }; },
  };
  body.appendChild = (el) => { if (el && el.id === "boundWarn") warn = el; };
  function setTimeout(fn, ms) {
    const id = ++seq;
    timers.push({ id, fn, ms, cleared: false, ran: false });
    return id;
  }
  function clearTimeout(id) {
    const t = timers.find((x) => x.id === id);
    if (t) t.cleared = true;
  }
  function Ht(url, opts) {
    const u = String(url);
    if (u.endsWith(".r.json")) {
      return Promise.resolve({ ok: false, status: 404, body: { cancel() { return Promise.resolve(); } } });
    }
    if (u.includes(".r/")) return Promise.reject(new Error("chunk"));
    rangeCalls++;
    if (ctl.fail > 0) {
      ctl.fail--;
      return Promise.reject(new Error("net"));
    }
    const m = /bytes=(\d+)-(\d+)/.exec(opts?.headers?.Range || "");
    const n = m ? Number(m[2]) - Number(m[1]) + 1 : 0;
    const b = new Uint8Array(n);
    return Promise.resolve({ status: 206, arrayBuffer: async () => b.buffer });
  }
  const sandbox = {
    timers, document, setTimeout, clearTimeout, Ht, gate,
    live: () => gate.on,
    console: { warn(...a) { warns++; console.warn(...a); } },
    Gs: () => false,
    window: {},
    Uint8Array, Map, Set, Promise, Error, Math, Number, String, Array, Object, JSON,
  };
  async function drive(p) {
    let settled = false, error, value;
    p.then((v) => { settled = true; value = v; }, (e) => { settled = true; error = e; });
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
    return value;
  }
  sandbox.drive = drive;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox);
  return {
    sandbox, timers,
    get rangeCalls() { return rangeCalls; },
    get warns() { return warns; },
  };
}

const flaky = harness(2);
const flakyResult = await vm.runInContext(`(async () => {
  const bytes = await drive(je("/tiles/flaky.pmtiles", 0, 8, true));
  return {
    n: bytes.length,
    flag: document.body.dataset.bounds || "",
    toast: document.getElementById("boundWarn"),
    waits: timers.filter((t) => t.ran).map((t) => t.ms),
  };
})()`, flaky.sandbox);
assert.equal(flakyResult.n, 8);
assert.equal(flakyResult.flag, "");
assert.equal(flakyResult.toast, null);
assert.deepEqual(flakyResult.waits, [800, 2500]);
assert.equal(flaky.rangeCalls, 3, "third read succeeds");
assert.equal(flaky.warns, 0, "a blip does not warn");

const down = harness(4);
const downResult = await vm.runInContext(`(async () => {
  let failed = 0;
  try { await drive(je("/tiles/down.pmtiles", 0, 8, true)); } catch { failed++; }
  const shown = document.getElementById("boundWarn");
  return {
    failed,
    hidden: shown ? shown.hidden : null,
    text: shown ? shown.textContent : "",
    flag: document.body.dataset.bounds,
  };
})()`, down.sandbox);
assert.equal(downResult.failed, 1);
assert.equal(downResult.flag, "fail");
assert.equal(downResult.hidden, false);
const fullNotice = "Map boundaries couldn't be loaded. State, county, country, province, and ZIP outlines are unavailable.";
assert.match(downResult.text, /^Map outlines unavailable/);
assert.doesNotMatch(downResult.text, /couldn't be loaded/);
assert.equal(down.rangeCalls, 4, "three backoff tries after the first miss");
assert.equal(down.warns, 1);

function walk(el, acc = []) {
  if (!el || typeof el !== "object") return acc;
  acc.push(el);
  for (const child of el.children || []) walk(child, acc);
  return acc;
}
const shown = down.sandbox.document.getElementById("boundWarn");
assert.match(shown.style.cssText, /z-index:1004/);
assert.match(shown.style.cssText, /pointer-events:none/);
assert.match(shown.style.cssText, /right:auto/);
assert.doesNotMatch(shown.style.cssText, /z-index:1020/);
const nodes = walk(shown);
const btn = nodes.find((n) => n.attrs && n.attrs["aria-label"] === "Dismiss map boundaries notice");
assert.ok(btn, "dismiss button");
assert.equal(btn.type, "button");
assert.equal(btn.textContent, "\u00d7");
assert.match(btn.style.cssText, /pointer-events:auto/);
const pill = nodes.find((n) => typeof n.style?.cssText === "string" && n.style.cssText.includes("border-radius:999px"));
assert.ok(pill, "map pill");
assert.match(pill.style.cssText, /pointer-events:auto/);
assert.equal(shown.attrs["aria-label"], fullNotice);
assert.equal(pill.attrs.title, fullNotice);
const textEl = nodes.find((n) => n.attrs && n.attrs.title === fullNotice && n.style?.cssText?.includes("text-overflow:ellipsis"));
assert.ok(textEl, "title holds the full sentence");
assert.equal(textEl.attrs["aria-label"], fullNotice);
assert.equal(textEl.textContent, "Map outlines unavailable");
assert.equal(nodes.some((n) => typeof n.style?.cssText === "string" && n !== shown && n.style.cssText.includes("pointer-events:none")), true);
const note = down.timers.filter((t) => t.fn.name === "boundsNoteHide");
assert.equal(note.length, 1, "one auto-hide timer");
assert.equal(note[0].ms, 6000);
assert.equal(note[0].cleared, false);
btn.listeners.click[0]();
assert.equal(shown.hidden, true, "dismiss hides the pill");
assert.equal(note[0].cleared, true, "dismiss clears the auto-hide timer");
await vm.runInContext(`ac("/tiles/down.pmtiles", new Error("again"))`, down.sandbox);
assert.equal(shown.hidden, true, "the same view does not show the toast again");
assert.equal(down.timers.filter((t) => t.fn.name === "boundsNoteHide").length, 1, "a repeat does not arm another timer");

const recovered = await vm.runInContext(`(async () => {
  const bytes = await drive(je("/tiles/down.pmtiles", 32, 8, true));
  return {
    n: bytes.length,
    hidden: document.getElementById("boundWarn").hidden,
    hasBounds: Object.prototype.hasOwnProperty.call(document.body.dataset, "bounds"),
  };
})()`, down.sandbox);
assert.equal(recovered.n, 8);
assert.equal(recovered.hasBounds, false, "dataset.bounds deleted");
assert.equal(recovered.hidden, true, "toast cleared by the later read");
await vm.runInContext(`ac("/tiles/down.pmtiles", new Error("after"))`, down.sandbox);
assert.equal(down.sandbox.document.getElementById("boundWarn").hidden, true, "a repeat after recovery stays hidden in this view");
down.sandbox.document.body.classList = { contains(c) { return c === "locopen"; } };
await vm.runInContext(`ac("/tiles/down.pmtiles", new Error("map"))`, down.sandbox);
const again = down.sandbox.document.getElementById("boundWarn");
assert.equal(again.hidden, false, "a new view may show the notice once");
assert.equal(down.timers.filter((t) => t.fn.name === "boundsNoteHide" && !t.cleared).length, 1);

const happy = harness(0);
const happyResult = await vm.runInContext(`(async () => {
  const bytes = await drive(je("/tiles/ok.pmtiles", 0, 8, true));
  return { n: bytes.length, waits: timers.length, flag: document.body.dataset.bounds || "" };
})()`, happy.sandbox);
assert.equal(happyResult.n, 8);
assert.equal(happyResult.waits, 0, "no retry timer on the happy path");
assert.equal(happy.rangeCalls, 1, "one range read");
assert.equal(happyResult.flag, "");

const old = harness(20);
const superseded = await vm.runInContext(`(async () => {
  const p = je("/tiles/old.pmtiles", 0, 4, true, live);
  for (let k = 0; k < 20; k++) await Promise.resolve();
  const waits = timers.filter((t) => !t.ran).map((t) => t.ms);
  gate.on = false;
  const next = timers.find((t) => !t.ran);
  next.ran = true;
  next.fn();
  let failed = 0;
  try { await p; } catch { failed++; }
  return {
    failed,
    waits,
    flag: document.body.dataset.bounds || "",
    toast: document.getElementById("boundWarn"),
  };
})()`, old.sandbox);
assert.deepEqual(superseded.waits, [800]);
assert.equal(superseded.failed, 1);
assert.equal(superseded.flag, "");
assert.equal(superseded.toast, null);
assert.equal(old.rangeCalls, 1, "no further read after the request is superseded");
assert.equal(old.warns, 0);

console.log("dex279 bounds retry: two misses stay quiet, a real miss clears on the next read");
