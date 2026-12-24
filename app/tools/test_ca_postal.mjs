// dex300: a Canadian FSA or full postal code filters the list to that province.
// m5v and k1a 0a6 are Ontario, from the geo picker and from the top search
// bar #q, including while New York is selected. A US ZIP still filters to its state.
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { startServer } from "./udx_page.mjs";

const appSrc = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../public/app.js"), "utf8");
assert.match(appSrc, /Qo="dex300"/);
assert.match(appSrc, /function udxQPostal\(q\)/);
assert.match(appSrc, /ho=\(\)=>\{udxGeoRefresh\(\);i\.q\.trim\(\)&&la\(i\.q\)&&\(yt="",Dt\(\)\)\}/);

const CHROME = process.env.CHROME || "/opt/google/chrome/chrome";
const shots = process.env.UDX_SHOTS || "/opt/cursor/artifacts";
mkdirSync(shots, { recursive: true });

const server = await startServer();
const port = server.port;
const dir = `/tmp/udx-chrome-ca-postal-${port}`;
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
const wsUrl = await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error("chrome did not open a devtools port\n" + stderr.slice(-400))), 20000);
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
const call = (method, params, sessionId) => {
  const id = ++seq;
  browser.send(JSON.stringify({ id, method, params, sessionId }));
  return new Promise((resolve) => waiters.set(id, resolve));
};

try {
  const targets = await call("Target.getTargets");
  let target = (targets.result?.targetInfos || []).find((t) => t.type === "page");
  if (!target) target = { targetId: (await call("Target.createTarget", { url: "about:blank" })).result.targetId };
  const sid = (await call("Target.attachToTarget", { targetId: target.targetId, flatten: true })).result.sessionId;
  await call("Page.enable", {}, sid);
  await call("Runtime.enable", {}, sid);
  await call("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false }, sid);
  await call("Page.navigate", { url: `http://127.0.0.1:${port}/` }, sid);
  const evaluate = async (expression) => {
    const msg = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sid);
    if (msg.result?.exceptionDetails) {
      throw new Error(msg.result.exceptionDetails.text + " " + JSON.stringify(msg.result.exceptionDetails.exception || ""));
    }
    return msg.result?.result?.value;
  };
  const shot = async (name) => {
    const msg = await call("Page.captureScreenshot", { format: "png" }, sid);
    const file = join(shots, name + ".png");
    writeFileSync(file, Buffer.from(msg.result.data, "base64"));
    return file;
  };
  await evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { if (document.body && document.body.dataset.full === "1" && window.__map) { clearInterval(t); res(1); } else if (Date.now() - t0 > 25000) { clearInterval(t); rej(new Error("ready timeout")); } }, 40); })`);

  const read = () => evaluate(`(() => {
    const hash = location.hash || "";
    let gs = "";
    const m = hash.match(/#s=([^&]*)/);
    if (m) {
      try {
        const b = m[1].replace(/-/g, "+").replace(/_/g, "/");
        gs = JSON.parse(decodeURIComponent(escape(atob(b)))).gs || "";
      } catch (e) { gs = "bad-hash"; }
    }
    const map = window.__map;
    const c = map ? map.getCenter() : null;
    const list = document.getElementById("bGlobe");
    return {
      gs,
      crumbs: (document.getElementById("crumbs") || {}).innerText || "",
      count: (document.getElementById("count") || {}).textContent || "",
      chip: (document.getElementById("pcPick") || {}).innerText || "",
      lat: c ? +c.lat.toFixed(3) : null,
      lon: c ? +c.lng.toFixed(3) : null,
      z: map ? +map.getZoom().toFixed(2) : null,
      listOn: list ? list.getAttribute("aria-pressed") : "",
    };
  })()`);

  async function enterCode(q) {
    await evaluate(`(() => {
      const x = document.getElementById("geoX");
      if (x && !x.hidden) x.click();
      const gq = document.getElementById("gq");
      gq.focus();
      gq.value = ${JSON.stringify(q)};
      gq.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertFromPaste", data: ${JSON.stringify(q)} }));
      return 1;
    })()`);
    const menu = await evaluate(`new Promise((res, rej) => {
      const t0 = Date.now();
      const t = setInterval(() => {
        const items = [...document.querySelectorAll("#geoMenu .mi, #geofsList .mi")];
        const postal = items.find((el) => (el.dataset.k || "").startsWith("postal:"));
        if (postal) {
          clearInterval(t);
          res({ k: postal.dataset.k, text: (postal.textContent || "").replace(/\\s+/g, " ").trim(), first: items[0] && items[0].dataset.k, n: items.length });
        } else if (Date.now() - t0 > 20000) {
          clearInterval(t);
          const wait = document.getElementById("postalWait");
          rej(new Error(${JSON.stringify(q)} + " menu " + ((document.getElementById("geoMenu") || {}).innerText || "").slice(0, 180) + " wait " + (wait ? wait.textContent : "")));
        }
      }, 100);
    })`);
    assert.ok(String(menu.first || "").startsWith("postal:"), q + " first row was " + menu.first);
    await evaluate(`document.getElementById("gq").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))`);
    return menu;
  }

  async function settled(label) {
    return evaluate(`new Promise((res, rej) => {
      const t0 = Date.now();
      const t = setInterval(() => {
        const count = (document.getElementById("count") || {}).textContent || "";
        const crumbs = (document.getElementById("crumbs") || {}).innerText || "";
        const chip = (document.getElementById("pcPick") || {}).innerText || "";
        if (${JSON.stringify(label)} && count.includes(${JSON.stringify(label)}) && chip && !/Loading/.test(count)) { clearInterval(t); res({ count, crumbs, chip }); }
        else if (Date.now() - t0 > 20000) { clearInterval(t); rej(new Error("filter " + count + " crumbs " + crumbs + " chip " + chip)); }
      }, 100);
    })`);
  }

  const m5vMenu = await enterCode("m5v");
  await settled("Ontario");
  let view = await read();
  assert.equal(view.gs, "ca-on", JSON.stringify(view));
  assert.match(view.crumbs, /Canada/);
  assert.match(view.crumbs, /Ontario/);
  assert.doesNotMatch(view.crumbs, /New York/);
  assert.match(view.count, /Ontario/);
  assert.doesNotMatch(view.count, /New York/);
  assert.match(view.chip, /M5V/);
  assert.match(view.chip, /Toronto/i);
  assert.ok(view.lat > 43.5 && view.lat < 43.8 && view.lon < -79.2 && view.lon > -79.6, JSON.stringify(view));
  assert.ok(view.z >= 10, JSON.stringify(view));
  await evaluate(`(() => { const b = document.getElementById("bGlobe"); if (b && b.getAttribute("aria-pressed") !== "true") b.click(); return 1; })()`);
  const shotM5v = await shot("ca-postal-m5v");

  const k1aMenu = await enterCode("k1a 0a6");
  await settled("Ontario");
  view = await read();
  assert.equal(view.gs, "ca-on", JSON.stringify(view));
  assert.match(view.crumbs, /Canada/);
  assert.match(view.crumbs, /Ontario/);
  assert.doesNotMatch(view.crumbs, /United States/);
  assert.match(view.count, /Ontario/);
  assert.match(view.chip, /K1A/);
  assert.ok(view.lat > 45.2 && view.lat < 45.6 && view.lon < -75.3 && view.lon > -76.0, JSON.stringify(view));
  assert.ok(view.z >= 10, JSON.stringify(view));
  const shotK1a = await shot("ca-postal-k1a");

  const zipMenu = await enterCode("19103");
  await settled("Pennsylvania");
  view = await read();
  assert.equal(view.gs, "42", JSON.stringify(view));
  assert.match(view.crumbs, /Pennsylvania/);
  assert.doesNotMatch(view.crumbs, /Canada/);
  assert.match(view.count, /Pennsylvania/);
  assert.match(view.chip, /19103/);
  assert.ok(view.lat > 39.8 && view.lat < 40.1 && view.lon < -75.0 && view.lon > -75.3, JSON.stringify(view));
  assert.ok(view.z >= 10, JSON.stringify(view));
  const shotZip = await shot("ca-postal-19103");

  function stateHash(gs) {
    return "#s=" + Buffer.from(JSON.stringify({ gs })).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  async function ready() {
    await evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { if (document.body && document.body.dataset.full === "1" && window.__map) { clearInterval(t); res(1); } else if (Date.now() - t0 > 25000) { clearInterval(t); rej(new Error("ready timeout")); } }, 40); })`);
  }
  async function goto(hash) {
    await call("Page.navigate", { url: `http://127.0.0.1:${port}/${hash || ""}` }, sid);
    await ready();
  }
  async function topPostal(label, hash, q, chipRe) {
    await goto(hash);
    if (hash) {
      const start = await read();
      assert.equal(start.gs, "36", label + " start " + JSON.stringify(start));
    }
    await evaluate(`(() => {
      const qel = document.getElementById("q");
      qel.focus();
      qel.value = ${JSON.stringify(q)};
      qel.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertFromPaste", data: ${JSON.stringify(q)} }));
      return 1;
    })()`);
    const row = await evaluate(`new Promise((res, rej) => {
      const t0 = Date.now();
      const t = setInterval(() => {
        const el = document.querySelector("#list li[data-id^='postal:']");
        if (el) { clearInterval(t); res({ id: el.dataset.id, text: (el.innerText || "").replace(/\\s+/g, " ").trim() }); }
        else if (Date.now() - t0 > 25000) {
          clearInterval(t);
          const head = (document.getElementById("listHead") || {}).innerText || "";
          const count = (document.getElementById("count") || {}).textContent || "";
          const list = ((document.getElementById("list") || {}).innerText || "").slice(0, 180);
          rej(new Error(${JSON.stringify(label + " " + q)} + " no postal row head=" + head + " count=" + count + " list=" + list));
        }
      }, 80);
    })`);
    assert.ok(String(row.id).startsWith("postal:"), label + " " + q + " row " + JSON.stringify(row));
    await evaluate(`document.getElementById("q").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))`);
    await evaluate(`new Promise((res, rej) => {
      const t0 = Date.now();
      const t = setInterval(() => {
        const chip = (document.getElementById("pcPick") || {}).innerText || "";
        const crumbs = (document.getElementById("crumbs") || {}).innerText || "";
        const count = (document.getElementById("count") || {}).textContent || "";
        if (/Canada/.test(crumbs) && /Ontario/.test(crumbs) && chip.includes(${JSON.stringify(chipRe)}) && /[1-9]/.test(count) && !/^0\\b/.test(count.trim()) && !/Loading/.test(count)) {
          clearInterval(t); res(1);
        } else if (Date.now() - t0 > 20000) {
          clearInterval(t);
          rej(new Error(${JSON.stringify(label + " " + q)} + " after enter chip=" + chip + " crumbs=" + crumbs + " count=" + count));
        }
      }, 80);
    })`);
    const after = await read();
    assert.equal(after.gs, "ca-on", label + " " + JSON.stringify(after));
    assert.match(after.crumbs, /Canada/);
    assert.match(after.crumbs, /Ontario/);
    assert.match(after.chip, new RegExp(chipRe));
    assert.match(after.count, /[1-9]/);
    assert.doesNotMatch(after.count, /^0\b/);
    return row.text;
  }

  const qFreshM5v = await topPostal("fresh", "", "m5v", "M5V");
  const qFreshK1a = await topPostal("fresh", "", "k1a 0a6", "K1A");
  const ny = stateHash("36");
  const qNyM5v = await topPostal("ny", ny, "m5v", "M5V");
  const qNyK1a = await topPostal("ny", ny, "k1a 0a6", "K1A");

  console.log(`dex300 postal filter: m5v ${m5vMenu.text} -> Ontario; k1a 0a6 ${k1aMenu.text} -> Ontario; 19103 ${zipMenu.text} -> Pennsylvania (${shotM5v}, ${shotK1a}, ${shotZip}); #q fresh ${qFreshM5v} / ${qFreshK1a}; #q NY ${qNyM5v} / ${qNyK1a}`);
} finally {
  try { browser.close(); } catch {}
  chrome.kill("SIGKILL");
  await server.close();
}
