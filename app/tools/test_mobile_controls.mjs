// dex198: on a phone the layer row, the boundary icons and the geo bar
// stay a gap apart. The Bubbles label does not stay up.
// dex279: the Census/Esri chip is not on the map. Desktop keeps the 8px gap above the globe.
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { startServer } from "./udx_page.mjs";

const CHROME = process.env.CHROME || "/opt/google/chrome/chrome";
const VIEWS = [
  { w: 375, h: 812, name: "375" },
  { w: 430, h: 932, name: "430" },
  { w: 1280, h: 800, name: "1280" },
];
const GAP = 12;

const { port, close } = await startServer();
const dir = `/tmp/udx-chrome-mobile-${port}`;
const chrome = spawn(CHROME, [
  "--headless=new",
  "--disable-gpu",
  "--no-first-run",
  "--no-default-browser-check",
  "--disable-dev-shm-usage",
  "--window-size=1400,1000",
  "--remote-debugging-port=0",
  `--user-data-dir=${dir}`,
  "about:blank",
], { stdio: ["ignore", "ignore", "pipe"] });
let stderr = "";
chrome.stderr.on("data", (b) => { stderr += b.toString(); });
const wsUrl = await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error("chrome did not open a devtools port\n" + stderr.slice(-500))), 20000);
  chrome.stderr.on("data", () => {
    const m = stderr.match(/DevTools listening on (ws:\/\/\S+)/);
    if (m) { clearTimeout(timer); resolve(m[1]); }
  });
  chrome.on("exit", (code) => { clearTimeout(timer); reject(new Error("chrome exited " + code)); });
});
const browser = new WebSocket(wsUrl);
await new Promise((resolve, reject) => { browser.onopen = resolve; browser.onerror = reject; });
let seq = 0;
const waiters = new Map();
browser.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && waiters.has(msg.id)) { waiters.get(msg.id)(msg); waiters.delete(msg.id); }
};
function call(method, params, sessionId) {
  const id = ++seq;
  browser.send(JSON.stringify({ id, method, params, sessionId }));
  return new Promise((resolve) => waiters.set(id, resolve));
}
const created = await call("Target.createTarget", { url: "about:blank" });
const attached = await call("Target.attachToTarget", { targetId: created.result.targetId, flatten: true });
const sessionId = attached.result.sessionId;
await call("Page.enable", {}, sessionId);
await call("Runtime.enable", {}, sessionId);

async function evaluate(expression) {
  const msg = await call("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  }, sessionId);
  if (msg.result?.exceptionDetails) {
    throw new Error(msg.result.exceptionDetails.text + " " + JSON.stringify(msg.result.exceptionDetails.exception || ""));
  }
  return msg.result?.result?.value;
}

const READ = `(() => {
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left, y: r.top, right: r.right, bottom: r.bottom, w: r.width, h: r.height };
  };
  const union = (boxes) => ({
    x: Math.min(...boxes.map((b) => b.x)),
    y: Math.min(...boxes.map((b) => b.y)),
    right: Math.max(...boxes.map((b) => b.right)),
    bottom: Math.max(...boxes.map((b) => b.bottom)),
  });
  const icons = [...document.querySelectorAll("#lyrRow .lbtn")].filter((el) => !el.hidden).map(box);
  const pills = [...document.querySelectorAll("#dexLyr .opt")].map(box);
  const toggle = box(document.getElementById("dexLyrBtn"));
  const layer = union(pills.concat([toggle]));
  const row = union(icons);
  const bar = box(document.getElementById("barBottom"));
  const globe = box(document.getElementById("bGlobe"));
  const chip = document.querySelector(".crbtn, .esria, .udxCredits, .leaflet-control-attribution");
  const lab = document.getElementById("dexLyrLab");
  const labStyle = getComputedStyle(lab);
  const shown = (el) => {
    if (!el) return false;
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return s.display !== "none" && s.visibility !== "hidden" && r.width > 0 && r.height > 0;
  };
  return {
    w: innerWidth,
    h: innerHeight,
    n: icons.length,
    layer, row, bar, globe,
    chip: shown(chip),
    lab: { display: labStyle.display, w: lab.offsetWidth, h: lab.offsetHeight, text: lab.textContent },
    gapLayer: row.y - layer.bottom,
    gapBar: bar.y - row.bottom,
    gapGlobe: globe.y - row.bottom,
  };
})()`;

function overlaps(a, b) {
  return Math.min(a.right, b.right) - Math.max(a.x, b.x) > 0.5
    && Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y) > 0.5;
}

function inside(box, w, h) {
  return box.x >= -0.5 && box.y >= -0.5 && box.right <= w + 0.5 && box.bottom <= h + 0.5;
}

try {
  for (const view of VIEWS) {
    await call("Emulation.setDeviceMetricsOverride", {
      width: view.w, height: view.h, deviceScaleFactor: 1, mobile: view.w < 700,
    }, sessionId);
    await call("Page.navigate", { url: `http://127.0.0.1:${port}/` }, sessionId);
    await evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { if (document.getElementById("dexLyrBtn") && document.body.dataset.map === "1" && document.body.classList.contains("d096")) { clearInterval(t); res(1); } else if (Date.now() - t0 > 20000) { clearInterval(t); rej(new Error("ui timeout")); } }, 40); })`);
    await evaluate(`(() => { const row = document.getElementById("lyrRow"); if (row.hidden) document.getElementById("bLyr").click(); const root = document.getElementById("dexLyr"); if (!root.classList.contains("open")) document.getElementById("dexLyrBtn").click(); })()`);
    await evaluate("new Promise(r => setTimeout(r, 350))");
    const pack = await evaluate(READ);
    const where = view.name;
    assert.equal(pack.n, 6, where + " boundary row");
    assert.ok(inside(pack.layer, pack.w, pack.h), where + " layer row leaves the screen");
    assert.ok(inside(pack.row, pack.w, pack.h), where + " boundary row leaves the screen");
    assert.ok(!overlaps(pack.layer, pack.row), where + " layer row overlaps the boundary icons");
    assert.equal(pack.chip, false, where + " attribution chip is on the map");
    if (view.w < 900) {
      assert.ok(!overlaps(pack.row, pack.bar), where + " boundary icons overlap the geo bar");
      assert.ok(Math.abs(pack.gapLayer - GAP) <= 1, where + " layer gap is " + pack.gapLayer);
      assert.ok(pack.gapBar > 0, where + " boundary row overlaps the geo bar vertically");
      assert.equal(pack.lab.display, "none", where + " Bubbles tooltip is still showing");
    } else {
      assert.ok(Math.abs(pack.gapGlobe - 8) <= 1.5, where + " desktop globe gap is " + pack.gapGlobe);
      assert.equal(pack.lab.display, "block", where + " desktop tooltip was removed");
      assert.equal(pack.lab.text, "Bubbles");
    }
  }
  console.log("dex279 mobile controls: 12px gaps at 375 and 430, no overlap, no hanging tooltip, no map credit chip; desktop globe gap stays 8px");
} finally {
  try { browser.close(); } catch {}
  chrome.kill("SIGKILL");
  await close();
}
