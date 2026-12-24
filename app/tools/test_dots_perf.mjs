// dex177: national Dots stayed inside the phone limits, so Dots stays available
// at every zoom. The point index is built in short slices, and a pan at the
// home zoom must not freeze the main thread.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(here, "../public/app.js"), "utf8");
const pts = readFileSync(join(here, "../public/listpts.js"), "utf8");
const html = readFileSync(join(here, "../public/index.html"), "utf8");

assert.match(app, /Qo="dex300"/);
assert.match(html, /<!-- dex300 -->/);
assert.match(html, /<title>Ultredex<\/title>/);
assert.equal(app.includes("window.__udxFind"), false);
assert.equal(app.includes('if(k==="dots"){b.disabled'), false);
assert.equal(app.includes("Zoom in to see dots"), false);
assert.match(pts, /y>3e3\?2:y>300\?3:4\.5/, "dot radius is unchanged");
assert.match(pts, /setTimeout\(grid,0\)/, "the point index yields while it is built");
assert.match(pts, /setTimeout\(A,0\)/);

const CHROME = process.env.CHROME || "/opt/google/chrome/chrome";

function launch() {
  const dir = `/tmp/udx-dots-perf-test-${Date.now()}`;
  const chrome = spawn(CHROME, [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-dev-shm-usage",
    "--window-size=1280,800",
    "--remote-debugging-port=0",
    `--user-data-dir=${dir}`,
    "about:blank",
  ], { stdio: ["ignore", "ignore", "pipe"] });
  let stderr = "";
  chrome.stderr.on("data", (b) => { stderr += b.toString(); });
  const ready = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("chrome did not open a devtools port\n" + stderr.slice(-400))), 20000);
    chrome.stderr.on("data", () => {
      const m = stderr.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) { clearTimeout(timer); resolve(m[1]); }
    });
  });
  return { chrome, ready };
}

const session = launch();
const browser = new WebSocket(await session.ready);
await new Promise((resolve, reject) => { browser.onopen = resolve; browser.onerror = reject; });
let seq = 0;
const waiters = new Map();
browser.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && waiters.has(msg.id)) { waiters.get(msg.id)(msg); waiters.delete(msg.id); }
};
const call = (method, params, sessionId) => {
  const id = ++seq;
  browser.send(JSON.stringify({ id, method, params, sessionId }));
  return new Promise((resolve) => waiters.set(id, resolve));
};

const { port, close } = await startServer();
try {
  const targets = await call("Target.getTargets");
  let page = (targets.result?.targetInfos || []).find((t) => t.type === "page");
  if (!page) page = { targetId: (await call("Target.createTarget", { url: "about:blank" })).result.targetId };
  const sid = (await call("Target.attachToTarget", { targetId: page.targetId, flatten: true })).result.sessionId;
  await call("Page.enable", {}, sid);
  await call("Runtime.enable", {}, sid);
  await call("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false }, sid);
  await call("Page.addScriptToEvaluateOnNewDocument", {
    source: `window.__dotsLt=[];try{new PerformanceObserver(l=>{for(const e of l.getEntries())window.__dotsLt.push(e.duration)}).observe({type:"longtask",buffered:true})}catch(e){}`,
  }, sid);
  await call("Page.navigate", { url: `http://127.0.0.1:${port}/` }, sid);
  const evaluate = async (expression) => {
    const msg = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sid);
    if (msg.result?.exceptionDetails) {
      throw new Error(msg.result.exceptionDetails.text + " " + JSON.stringify(msg.result.exceptionDetails.exception || ""));
    }
    return msg.result?.result?.value;
  };
  await evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { if (document.body && document.body.dataset.map === "1" && document.body.dataset.full === "1" && document.body.dataset.geo === "1" && window.__map && window.__pts && document.getElementById("dexLyrBtn")) { clearInterval(t); res(1); } else if (Date.now() - t0 > 40000) { clearInterval(t); rej(new Error("ready timeout")); } }, 40); })`);
  assert.equal(await evaluate(`document.title`), "Ultredex");
  const homeZoom = await evaluate(`window.__map.getZoom()`);
  assert.ok(homeZoom < 5, "home zoom is below the Texas click zoom");
  await evaluate(`__udxSetParent("wikidata:Q37158")`);
  await evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { if ((document.body.dataset.cluLevel || "") && window.__pts.stat().inView > 0) { clearInterval(t); res(1); } else if (Date.now() - t0 > 30000) { clearInterval(t); rej(new Error("counts timeout")); } }, 40); })`);
  await evaluate(`(() => { document.getElementById("dexLyrBtn").click(); document.querySelector('#dexLyr .opt[data-ly="dots"]').click(); })()`);
  const opt = await evaluate(`(() => { const b = document.querySelector('#dexLyr .opt[data-ly="dots"]'); return { disabled: !!b.disabled, text: b.textContent, label: b.getAttribute("aria-label"), pressed: b.getAttribute("aria-pressed") }; })()`);
  assert.equal(opt.disabled, false, "Dots stays enabled at the national zoom");
  assert.equal(opt.text.trim(), "");
  assert.equal(opt.label, "Dots");
  assert.equal(opt.pressed, "true");
  await evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { const d = window.__dexDots; if (window.__dexLayer === "dots" && d && d.n > 0 && window.__pts.stat().painted > 0) { clearInterval(t); res(1); } else if (Date.now() - t0 > 25000) { clearInterval(t); rej(new Error("dots did not paint")); } }, 40); })`);
  const beforePan = await evaluate(`window.__dotsLt.length`);
  await evaluate(`(() => { window.__map.panBy([160, -40], { animate: false }); window.__map.setZoom(Math.max(2, window.__map.getZoom() - 1), { animate: false }); })()`);
  await evaluate(`new Promise((res) => setTimeout(res, 600))`);
  const after = await evaluate(`(() => { const tasks = window.__dotsLt.slice(${beforePan}); const max = tasks.reduce((m, d) => Math.max(m, d), 0); const mem = performance.memory && performance.memory.usedJSHeapSize; return { layer: window.__dexLayer, zoom: window.__map.getZoom(), max, n: tasks.length, painted: window.__pts.stat().painted, title: document.getElementById("build").title, heap: mem || 0 }; })()`);
  assert.equal(after.layer, "dots", "zooming out keeps Dots");
  assert.ok(after.zoom < homeZoom, "the map zoomed out");
  assert.ok(after.painted > 0, "dots stay on the map");
  assert.ok(after.max < 200, `pan long task ${after.max} ms`);
  assert.match(after.title, /^Ultredex · app dex300 · snapshot /);
  console.log(`dex279 dots perf: national zoom ${homeZoom} stays on dots, pan long task ${Math.round(after.max)} ms, zoomed to ${after.zoom}, heap ${after.heap}`);
} finally {
  try { browser.close(); } catch {}
  session.chrome.kill("SIGKILL");
  await close();
}
