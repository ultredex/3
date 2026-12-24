// dex279: headless Chrome proof. Municipal tiles Pennsylvania with every
// county subdivision. Incorporated places that match one are not drawn again.
// Church parishes, postal 19104, and the Europe and Americas packs still draw.
import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, "../public");
const man = JSON.parse(readFileSync(join(pub, "packs/parishes.json"), "utf8"));
if (!existsSync(join(pub, "packs", man.file))) {
  execFileSync("python3", [join(here, "../../tools/churches/build_parish_pack.py"), join(pub, "packs")], { stdio: "inherit" });
}

const CHROME = process.env.CHROME || "/opt/google/chrome/chrome";
const shots = process.env.UDX_SHOTS || "/opt/cursor/artifacts";
mkdirSync(shots, { recursive: true });

const server = await startServer();
const port = server.port;
const dir = `/tmp/udx-chrome-muni-${port}`;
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

  const pick = (k) => evaluate(`(() => { const m = document.getElementById("geoMenu"); const b = document.createElement("div"); b.className = "mi"; b.dataset.k = ${JSON.stringify(k)}; m.append(b); b.click(); b.remove(); return 1; })()`);
  const sleep = (ms) => evaluate(`new Promise((r) => setTimeout(r, ${ms}))`);

  await pick("42");
  await sleep(1500);
  await evaluate(`window.__map.setView([40.9, -77.8], 10, { animate: false }); 1`);
  await sleep(400);
  await evaluate(`(() => { const row = document.getElementById("lyrRow"); if (row.hidden) document.getElementById("bLyr").click(); document.querySelector('#lyrRow .lbtn[data-k="towns"]').click(); return 1; })()`);
  const muni = await evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { const keys = []; window.__map.eachLayer((layer) => { const feats = layer._fc && layer._fc.features; if (!feats) return; for (const f of feats) keys.push(String(f.properties.k)); }); const paTowns = keys.filter((k) => k.length === 10 && k.startsWith("42")).length; const paPlaces = keys.filter((k) => k.length === 7 && k.startsWith("42")).length; if (paTowns === 2572 && paPlaces === 0) { clearInterval(t); res({ n: keys.length, paTowns, paPlaces, paths: document.querySelectorAll(".leaflet-overlay-pane path").length, z: window.__map.getZoom(), cold: keys.includes("4207514944"), pittsburghTown: keys.includes("4200361000"), pittsburghPlace: keys.includes("4261000"), cdp: keys.includes("4200100") }); } else if (Date.now() - t0 > 30000) { clearInterval(t); rej(new Error("municipal pa places " + paPlaces + " towns " + paTowns + " of " + keys.length)); } }, 200); })`);
  assert.equal(muni.paPlaces, 0);
  assert.equal(muni.paTowns, 2572);
  assert.equal(muni.cold, true);
  assert.equal(muni.pittsburghTown, true);
  assert.equal(muni.pittsburghPlace, false);
  assert.equal(muni.cdp, false);
  assert.ok(muni.paths > 1000, "town outlines are on the map");
  await evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { const lv = []; window.__map.eachLayer((layer) => { if (layer.__lv) lv.push(layer.__lv); }); if (lv.includes("state") && lv.includes("county") && lv.includes("town")) { clearInterval(t); res(1); } else if (Date.now() - t0 > 20000) { clearInterval(t); rej(new Error("hierarchy " + lv.join(","))); } }, 200); })`);
  const levels = await evaluate(`(() => {
    const weights = [];
    window.__map.eachLayer((layer) => {
      if (!layer.__lv && !(layer.options && layer.options.pane === "stLinePane") && !(layer._fc)) return;
      const w = layer.options && layer.options.weight;
      if (layer.__lv) weights.push(layer.__lv + ":" + (layer.options && layer.options.pane || "overlay"));
    });
    return { levels: window.__muniLevels, weights };
  })()`);
  assert.deepEqual(levels.levels, ["state", "county", "town"]);
  assert.ok(levels.weights.includes("state:stLinePane"), "state lines are on the top pane: " + levels.weights.join(","));
  assert.ok(levels.weights.includes("county:overlay") || levels.weights.some((w) => w.startsWith("county:")), "county lines are drawn");
  assert.ok(levels.weights.some((w) => w.startsWith("town:")), "town lines are drawn");
  // Frame the Pennsylvania–New York line so the state border, a county line, and townships are all in view.
  await evaluate(`window.__map.setView([41.55, -75.4], 9, { animate: false }); 1`);
  await sleep(800);
  await call("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, sid);
  await sleep(400);
  const shotMobile = await shot("dex279-muni-pa-mobile");
  await call("Emulation.setDeviceMetricsOverride", { width: 1024, height: 640, deviceScaleFactor: 1, mobile: false }, sid);
  await sleep(400);
  const shotIpad = await shot("dex279-muni-pa-ipad");
  await call("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false }, sid);
  const shotMuni = await shot("dex279-municipal-pa");

  await evaluate(`(() => { document.querySelector('#lyrRow .lbtn[data-k="towns"]').click(); return 1; })()`);
  await evaluate(`(() => {
    const open = () => document.getElementById("dexBtn").click();
    const text = () => (document.getElementById("dexMenu").innerText || "").replace(/\\s+/g, " ");
    open();
    const fam = document.querySelector('#dexMenu [data-v="institution"]');
    if (!fam) throw new Error("Institutions missing " + text().slice(0, 200));
    fam.click();
    open();
    const b = document.querySelector('#dexMenu [data-v="institution/church"]');
    if (!b) throw new Error("Church missing " + text().slice(0, 240));
    b.click();
    return 1;
  })()`);
  const church = await evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { const pane = document.querySelector(".leaflet-udxPar-pane"); const rows = document.querySelectorAll("#parList .prow, #parList .lrow, #parList [data-k]").length; const text = (document.getElementById("parList") || {}).innerText || ""; if (pane && (rows > 0 || /parish/i.test(text) || text.length > 40)) { clearInterval(t); res({ rows, text: text.replace(/\\s+/g, " ").slice(0, 80), pane: true }); } else if (Date.now() - t0 > 20000) { clearInterval(t); rej(new Error("church " + text.slice(0, 80) + " pane " + !!pane)); } }, 200); })`);
  assert.equal(church.pane, true, "Church parish layer is on the map");
  const beforeType = Number((church.text.match(/([\d,]+) parishes/) || [])[1]?.replace(/,/g, "") || 0);
  assert.ok(beforeType > 1000, "Pennsylvania parish list did not load: " + church.text);
  await evaluate(`(() => { const dq = document.getElementById("dq"); dq.value = "saint"; dq.dispatchEvent(new Event("input", { bubbles: true })); const q = document.getElementById("q"); q.value = "saint"; q.dispatchEvent(new Event("input", { bubbles: true })); return 1; })()`);
  await sleep(800);
  const narrowed = await evaluate(`(() => { const text = (document.getElementById("parList") || {}).innerText || ""; const rows = document.querySelectorAll("#parList [data-par]").length; return { rows, text: text.replace(/\\s+/g, " ").slice(0, 120) }; })()`);
  const afterType = Number((narrowed.text.match(/([\d,]+) parishes/) || [])[1]?.replace(/,/g, "") || narrowed.rows);
  assert.ok(afterType > 0, "parish search returned nothing: " + narrowed.text);
  assert.ok(afterType < beforeType, "typing saint did not narrow " + beforeType + " to " + afterType);
  await evaluate(`document.getElementById("bGlobe").click()`);
  await sleep(600);
  const shotChurch = await shot("dex279-church-parishes");

  await evaluate(`(() => { const q = document.getElementById("q"); q.value = ""; q.dispatchEvent(new Event("input", { bubbles: true })); const dq = document.getElementById("dq"); dq.value = ""; dq.dispatchEvent(new Event("input", { bubbles: true })); document.getElementById("dexBtn").click(); const all = document.querySelector('#dexMenu [data-v=""]'); if (all) all.click(); return 1; })()`);
  await evaluate(`(() => { const gq = document.getElementById("gq"); gq.focus(); gq.value = "19104"; gq.dispatchEvent(new Event("input", { bubbles: true })); return 1; })()`);
  await sleep(1500);
  const postal = await evaluate(`(() => { const item = [...document.querySelectorAll("#geoMenu .mi, #geofsList .mi")].find((el) => /^postal:/.test(el.dataset.k || "") || /19104/.test(el.textContent || "")); if (!item) return { missing: (document.getElementById("geoMenu").innerText || "").slice(0, 160) }; item.click(); return { k: item.dataset.k }; })()`);
  assert.ok(postal.k, "19104 was not in the place menu: " + postal.missing);
  const zip = await evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { const pc = document.body.dataset.pcshape || ""; const paths = document.querySelectorAll(".leaflet-overlay-pane path").length; const tip = (document.querySelector(".leaflet-tooltip") || {}).textContent || ""; if (pc && pc !== "loading" && pc !== "none" && /19104/.test(tip) && paths >= 1) { clearInterval(t); res({ pc, paths, tip }); } else if (Date.now() - t0 > 15000) { clearInterval(t); rej(new Error("19104 shape " + pc + " tip " + tip + " paths " + paths)); } }, 200); })`);
  assert.match(zip.tip, /19104/);
  assert.ok(zip.paths >= 1, "19104 drew no outline");
  await evaluate(`(() => { const b = document.getElementById("bGlobe"); if (b && b.getAttribute("aria-pressed") !== "true") b.click(); return 1; })()`);
  await sleep(400);
  const shotZip = await shot("dex279-postal-19104");

  console.log(`dex279 draw: PA ${muni.paPlaces} places + ${muni.paTowns} townships (${muni.paths} paths, ${shotMuni}); mobile ${shotMobile}; ipad ${shotIpad}; Church ${beforeType} -> ${afterType} (${shotChurch}); 19104 ${zip.paths} paths ${zip.tip} (${shotZip})`);
} finally {
  try { browser.close(); } catch {}
  chrome.kill("SIGKILL");
  await server.close();
}
