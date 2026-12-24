// dex175: Dots must keep the map in its box. The layer menu and the main
// controls stay on screen, and Bubbles can be selected again.
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { startServer } from "./udx_page.mjs";

const CHROME = process.env.CHROME || "/opt/google/chrome/chrome";

function launch(port, width, height, mobile) {
  const dir = `/tmp/udx-dots-layout-${width}-${Date.now()}`;
  const chrome = spawn(CHROME, [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-dev-shm-usage",
    `--window-size=${width},${height}`,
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
  return { chrome, ready, mobile, width, height };
}

async function connect(port, session) {
  const wsUrl = await session.ready;
  const browser = new WebSocket(wsUrl);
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
  const targets = await call("Target.getTargets");
  let page = (targets.result?.targetInfos || []).find((t) => t.type === "page");
  if (!page) page = { targetId: (await call("Target.createTarget", { url: "about:blank" })).result.targetId };
  const sid = (await call("Target.attachToTarget", { targetId: page.targetId, flatten: true })).result.sessionId;
  await call("Page.enable", {}, sid);
  await call("Runtime.enable", {}, sid);
  if (session.mobile) {
    await call("Emulation.setDeviceMetricsOverride", {
      width: session.width, height: session.height, deviceScaleFactor: 2, mobile: true,
    }, sid);
    await call("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 }, sid);
  }
  await call("Page.navigate", { url: `http://127.0.0.1:${port}/` }, sid);
  async function evaluate(expression) {
    const msg = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sid);
    if (msg.result?.exceptionDetails) {
      throw new Error(msg.result.exceptionDetails.text + " " + JSON.stringify(msg.result.exceptionDetails.exception || ""));
    }
    return msg.result?.result?.value;
  }
  return {
    evaluate,
    async close() {
      try { browser.close(); } catch {}
      session.chrome.kill("SIGKILL");
    },
  };
}

const layoutExpr = `(() => {
  const vw = innerWidth, vh = innerHeight;
  const box = (id) => {
    const el = document.getElementById(id);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    const x = Math.max(0, Math.min(vw - 1, r.left + r.width / 2));
    const y = Math.max(0, Math.min(vh - 1, r.top + Math.min(r.height / 2, 24)));
    const hit = document.elementFromPoint(x, y);
    return {
      w: r.width, h: r.height, t: r.top, l: r.left, b: r.bottom, rgt: r.right,
      d: s.display, v: s.visibility,
      hit: hit ? (hit.id || hit.tagName) : "",
    };
  };
  const map = document.getElementById("map");
  const mr = map.getBoundingClientRect();
  const canvas = document.querySelector("canvas.udx-pts");
  const cr = canvas && canvas.getBoundingClientRect();
  return {
    vw, vh,
    layer: window.__dexLayer,
    open: document.getElementById("dexLyr").classList.contains("open"),
    mapZ: getComputedStyle(map).zIndex,
    map: { w: mr.width, h: mr.height },
    canvas: canvas ? { w: cr.width, h: cr.height, sw: canvas.style.width, sh: canvas.style.height } : null,
    ids: ["barSearch", "navTabs", "bGlobe", "bSearch", "dexLyr", "rail2"].map((id) => [id, box(id)]),
  };
})()`;

function assertLayout(name, view) {
  assert.equal(view.layer, name === "back" ? "bubbles" : "dots");
  assert.equal(view.mapZ, "0", "map stacking context");
  assert.ok(view.canvas, "points canvas");
  assert.ok(view.canvas.w <= view.map.w + 1 && view.canvas.h <= view.map.h + 1, "canvas stays inside the map box");
  assert.ok(view.canvas.w > 40 && view.canvas.h > 40, "canvas has a map-sized box");
  for (const [id, box] of view.ids) {
    assert.ok(box, id);
    assert.notEqual(box.d, "none", id + " display");
    assert.notEqual(box.v, "hidden", id + " visibility");
    assert.ok(box.w > 8 && box.h > 8, id + " size");
    assert.ok(box.t >= -2 && box.l >= -2 && box.b <= view.vh + 2 && box.rgt <= view.vw + 2, id + " in viewport");
    assert.notEqual(box.hit, "CANVAS", id + " covered by canvas");
    assert.notEqual(box.hit, "dexLyrDim", id + " covered by the layer dim");
  }
}

async function runView(port, width, height, mobile) {
  const page = await connect(port, launch(port, width, height, mobile));
  try {
    await page.evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { if (window.__map && document.getElementById("dexLyrBtn") && document.body.dataset.map === "1") { clearInterval(t); res(1); } else if (Date.now() - t0 > 25000) { clearInterval(t); rej(new Error("map timeout")); } }, 40); })`);
    await page.evaluate(`(() => { const map = window.__map; const ll = L.latLng(31, -97.5); const pt = map.latLngToContainerPoint(ll); map.fire("click", { latlng: ll, containerPoint: pt, layerPoint: map.containerPointToLayerPoint(pt), originalEvent: new MouseEvent("click") }); })()`);
    await page.evaluate(`new Promise((res) => { const t0 = Date.now(); const t = setInterval(() => { if (Number(document.body.dataset.pts) > 0 || Date.now() - t0 > 8000) { clearInterval(t); res(1); } }, 50); })`);
    await page.evaluate(`(() => { document.getElementById("dexLyrBtn").click(); document.querySelector('#dexLyr .opt[data-ly="dots"]').click(); })()`);
    await page.evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { const c = document.querySelector("canvas.udx-pts"); if (window.__dexLayer === "dots" && c && c.getBoundingClientRect().width > 40) { clearInterval(t); res(1); } else if (Date.now() - t0 > 15000) { clearInterval(t); rej(new Error("dots timeout")); } }, 50); })`);
    const dots = await page.evaluate(layoutExpr);
    assert.equal(dots.open, true, "layer menu stays open so Bubbles is one tap away");
    assertLayout("dots", dots);
    await page.evaluate(`(() => { const root = document.getElementById("dexLyr"); if (!root.classList.contains("open")) document.getElementById("dexLyrBtn").click(); document.querySelector('#dexLyr .opt[data-ly="bubbles"]').click(); if (root.classList.contains("open")) document.getElementById("dexLyrBtn").click(); })()`);
    await page.evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { if (window.__dexLayer === "bubbles") { clearInterval(t); res(1); } else if (Date.now() - t0 > 5000) { clearInterval(t); rej(new Error("bubbles timeout")); } }, 40); })`);
    const back = await page.evaluate(layoutExpr);
    assertLayout("back", back);
    console.log(`${mobile ? "mobile" : "desktop"} ${width}x${height}: dots canvas ${Math.round(dots.canvas.w)}x${Math.round(dots.canvas.h)} in map ${Math.round(dots.map.w)}x${Math.round(dots.map.h)}, back to bubbles`);
  } finally {
    await page.close();
  }
}

const { port, close } = await startServer();
try {
  await runView(port, 1280, 800, false);
  await runView(port, 390, 844, true);
  console.log("dex175 dots layout: controls stay in the viewport, Bubbles returns");
} finally {
  await close();
}
