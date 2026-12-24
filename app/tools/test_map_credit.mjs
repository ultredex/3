// dex279: the "Data: Census, Esri" chip is not on the map. The same
// credit, and the list the chip's info button used to open, is in Profile.
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(here, "../public/app.js"), "utf8");
const html = readFileSync(join(here, "../public/index.html"), "utf8");
assert.match(app, /Qo="dex300"/);
assert.match(html, /<!-- dex300 -->/);
assert.doesNotMatch(app, /class='crbtn'/);
assert.doesNotMatch(app, /textContent="© Esri"/);
assert.match(app, /function udxInfoLine\(\)/);
assert.match(app, /id="udxInfo"/);
assert.match(app, /Census TIGER\/Line/);
assert.match(app, /Esri World Street Map/);
assert.match(app, /https:\/\/leafletjs\.com/);

const CHROME = process.env.CHROME || "/opt/google/chrome/chrome";
const VIEWS = [{ w: 390, h: 844 }, { w: 1280, h: 800 }];
const { port, close } = await startServer();
const chrome = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
  "--disable-dev-shm-usage", "--window-size=1400,1000", "--remote-debugging-port=0",
  `--user-data-dir=/tmp/udx-chrome-credit-${port}`, "about:blank",
], { stdio: ["ignore", "ignore", "pipe"] });
let stderr = "";
chrome.stderr.on("data", (b) => { stderr += b.toString(); });
const wsUrl = await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error("chrome did not open a devtools port\n" + stderr.slice(-500))), 20000);
  chrome.stderr.on("data", () => {
    const m = stderr.match(/DevTools listening on (ws:\/\/\S+)/);
    if (m) { clearTimeout(timer); resolve(m[1]); }
  });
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
  const msg = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sessionId);
  if (msg.result?.exceptionDetails) {
    throw new Error(msg.result.exceptionDetails.text + " " + JSON.stringify(msg.result.exceptionDetails.exception || ""));
  }
  return msg.result?.result?.value;
}

const CHIP = `(() => {
  const els = [...document.querySelectorAll(".crbtn, .esria, .udxCredits, .leaflet-control-attribution")];
  return els.filter((el) => {
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return s.display !== "none" && s.visibility !== "hidden" && r.width > 0 && r.height > 0;
  }).map((el) => el.className + ":" + (el.textContent || "").trim().slice(0, 40));
})()`;

try {
  for (const view of VIEWS) {
    await call("Emulation.setDeviceMetricsOverride", {
      width: view.w, height: view.h, deviceScaleFactor: 1, mobile: view.w < 700,
    }, sessionId);
    await call("Page.navigate", { url: `http://127.0.0.1:${port}/` }, sessionId);
    await evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { if (document.body && document.body.dataset.map === "1") { clearInterval(t); res(1); } else if (Date.now() - t0 > 20000) { clearInterval(t); rej(new Error("map timeout")); } }, 40); })`);
    const chips = await evaluate(CHIP);
    assert.deepEqual(chips, [], view.w + " shows " + chips.join(", "));
  }
  await evaluate(`document.getElementById("navProf").click()`);
  const info = await evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { const el = document.getElementById("udxInfo"); if (el && el.querySelector(".crlist li")) { clearInterval(t); const r = el.getBoundingClientRect(); const s = getComputedStyle(el); res({ html: el.innerHTML, text: el.innerText, w: r.width, h: r.height, hidden: el.hidden || s.display === "none" || s.visibility === "hidden" }); } else if (Date.now() - t0 > 5000) { clearInterval(t); rej(new Error("info timeout")); } }, 40); })`);
  assert.equal(info.hidden, false, "profile info is hidden");
  assert.ok(info.w > 40 && info.h > 20, "profile info has no box");
  assert.match(info.html, /href="https:\/\/www\.census\.gov\/geographies\/mapping-files\/time-series\/geo\/tiger-line-file\.html"/);
  assert.match(info.html, /href="https:\/\/www\.esri\.com\/"/);
  assert.match(info.text, /Data: Census, Esri/);
  for (const line of ["Census TIGER/Line", "Esri World Street Map", "Leaflet", "U.S. Department of State LSIB", "Statistics Canada 2021 Census Boundary Files", "Elections Canada 2023"]) {
    assert.match(info.text, new RegExp(line.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  }
  const still = await evaluate(CHIP);
  assert.deepEqual(still, [], "opening Profile put a chip on the map");
  console.log("dex279 map credit: chip hidden at 390 and 1280; Profile lists Census, Esri and Leaflet");
} finally {
  try { browser.close(); } catch {}
  chrome.kill("SIGKILL");
  await close();
}
