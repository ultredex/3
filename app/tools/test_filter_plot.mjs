// dex279: plotting follows the filter. Companies with no state draws the
// national counts the old # button turned on. An empty home does not, and
// it does not fetch point packs. A state and a boundary button still narrow.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(here, "../public/app.js"), "utf8");
const html = readFileSync(join(here, "../public/index.html"), "utf8");
assert.match(app, /Qo="dex300"/);
assert.match(html, /<!-- dex300 -->/);
assert.equal(app.includes("bPin"), false);
assert.equal(app.includes("bNums"), false);
assert.equal(/\bKe\b/.test(app), false, "Ke is not a plotting switch");
assert.match(app, /let a=!!\(i\.dex\|\|i\.topic\|\|i\.q\.trim\(\)\)/);

const CHROME = process.env.CHROME || "/opt/google/chrome/chrome";
// Home load at 1280x800. 24 ArcGIS tiles, 1 nat.json, no /pts/ pack.
// The other 103 are the boot lock (page, snapshot, flags, shapes, wadm.js).
// The states PMTiles sidecar is seeded, so home boot does not fetch .r.json.
// BUG-010: a zoom 4 US home does not fetch wadm current.json or the index.
// At zoom 4 a US view no longer fetches the 15 neighbour ADM1 packs (Mexico,
// Greenland, Cuba, and the rest of the countries that only clip the edge).
// From zoom 6 one country is drawn.
const HOME_NON_TILE = 103;

const dir = `/tmp/udx-filter-plot-${Date.now()}`;
const chrome = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
  "--disable-dev-shm-usage", "--window-size=1280,800", "--remote-debugging-port=0",
  `--user-data-dir=${dir}`, "about:blank",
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
const reqs = new Map();
browser.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && waiters.has(msg.id)) { waiters.get(msg.id)(msg); waiters.delete(msg.id); }
  if (msg.method === "Network.requestWillBeSent") {
    reqs.set(msg.params.requestId, { url: msg.params.request.url, bytes: 0 });
  }
  if (msg.method === "Network.loadingFinished") {
    const row = reqs.get(msg.params.requestId);
    if (row) row.bytes = msg.params.encodedDataLength || 0;
  }
};
const call = (method, params, sessionId) => {
  const id = ++seq;
  browser.send(JSON.stringify({ id, method, params, sessionId }));
  return new Promise((resolve) => waiters.set(id, resolve));
};

function pathOf(url) {
  try { return new URL(url).pathname; } catch { return url; }
}
function bucket(rows) {
  const pts = [];
  const nat = [];
  const tile = [];
  const rest = [];
  for (const row of rows) {
    const path = pathOf(row.url);
    const host = (() => { try { return new URL(row.url).host; } catch { return ""; } })();
    if (path.includes("/pts/")) pts.push(row);
    else if (path.endsWith("/nat.json") || path.includes("/nat.json")) nat.push(row);
    else if (host.includes("arcgisonline.com") || host.includes("arcgis.com")) tile.push(row);
    else rest.push(row);
  }
  const bytes = (list) => list.reduce((sum, row) => sum + row.bytes, 0);
  return { n: rows.length, bytes: bytes(rows), pts: pts.length, ptsBytes: bytes(pts), nat: nat.length, natBytes: bytes(nat), tile: tile.length, tileBytes: bytes(tile), rest: rest.length, restBytes: bytes(rest) };
}

const { port, close } = await startServer();
try {
  const created = await call("Target.createTarget", { url: "about:blank" });
  const attached = await call("Target.attachToTarget", { targetId: created.result.targetId, flatten: true });
  const sid = attached.result.sessionId;
  await call("Network.enable", {}, sid);
  await call("Page.enable", {}, sid);
  await call("Runtime.enable", {}, sid);
  await call("Page.navigate", { url: `http://127.0.0.1:${port}/` }, sid);
  const evaluate = async (expression) => {
    const msg = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sid);
    if (msg.result?.exceptionDetails) {
      throw new Error(msg.result.exceptionDetails.text + " " + JSON.stringify(msg.result.exceptionDetails.exception || ""));
    }
    return msg.result?.result?.value;
  };
  await evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { if (document.body && document.body.dataset.map === "1" && document.body.dataset.ready === "1" && document.body.dataset.full === "1" && document.getElementById("catBtn")) { clearInterval(t); res(1); } else if (Date.now() - t0 > 40000) { clearInterval(t); rej(new Error("ready timeout")); } }, 40); })`);
  await evaluate("new Promise(r => setTimeout(r, 2500))");
  const absent = await evaluate(`({ pin: document.getElementById("bPin"), nums: document.getElementById("bNums"), plot: (() => { const s = window.__pts && window.__pts.stat ? window.__pts.stat() : { inView: 0, painted: 0 }; return { inView: s.inView || 0, painted: s.painted || 0, clu: document.body.dataset.cluLevel || "" }; })() })`);
  assert.equal(absent.pin, null);
  assert.equal(absent.nums, null);
  assert.equal(absent.plot.inView, 0, "home plots before a filter");
  assert.equal(absent.plot.painted, 0, "home paints points before a filter");
  const home = bucket([...reqs.values()]);
  assert.equal(home.pts, 0, "home boot fetched point packs");
  assert.equal(home.nat, 1, "home boot nat.json count");
  assert.equal(home.rest, HOME_NON_TILE, "home boot request count changed: " + JSON.stringify(home));

  const beforeFilter = reqs.size;
  await evaluate(`(() => { document.getElementById("catBtn").click(); const b = document.querySelector('#catMenu [data-a="fam:company"]'); if (!b) throw new Error("company category missing"); b.click(); })()`);
  await evaluate("new Promise(r => setTimeout(r, 1200))");
  const bare = await evaluate(`(() => { const s = window.__pts && window.__pts.stat ? window.__pts.stat() : { inView: 0, painted: 0 }; return { inView: s.inView || 0, painted: s.painted || 0 }; })()`);
  assert.equal(Math.max(bare.inView, bare.painted), 0, "locations plotted with no institution selected");
  await evaluate(`__udxSetParent("wikidata:Q37158")`);
  const companies = await evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { const s = window.__pts && window.__pts.stat ? window.__pts.stat() : { inView: 0, painted: 0 }; const n = Math.max(s.inView || 0, s.painted || 0); const clu = document.body.dataset.cluLevel || ""; if (n > 0 || clu) { clearInterval(t); res({ inView: s.inView || 0, painted: s.painted || 0, clu }); } else if (Date.now() - t0 > 30000) { clearInterval(t); rej(new Error("companies did not plot " + n + " " + clu)); } }, 40); })`);
  assert.ok(Math.max(companies.inView, companies.painted) > 0 || companies.clu, "a selected institution plotted nothing");
  const added = [...reqs.values()].slice(beforeFilter);
  const category = bucket(added);
  const categoryKinds = {};
  for (const row of added) {
    let host = "";
    try { host = new URL(row.url).host; } catch {}
    const path = pathOf(row.url);
    const kind = path.includes("/pts/") ? "pts" : path.includes("nat.json") ? "nat" : path.includes("/img/") ? "img" : path.includes("/snap/") ? "snap" : host.includes("arcgis") ? "tile" : host || "other";
    categoryKinds[kind] = categoryKinds[kind] || { n: 0, bytes: 0 };
    categoryKinds[kind].n++;
    categoryKinds[kind].bytes += row.bytes;
  }

  await evaluate(`__udxEt("42")`);
  const state = await evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { const crumbs = document.getElementById("crumbs")?.textContent || ""; const s = window.__pts && window.__pts.stat ? window.__pts.stat() : { inView: 0, painted: 0 }; const n = Math.max(s.inView || 0, s.painted || 0); if (crumbs.includes("Pennsylvania") && n > 0) { clearInterval(t); res({ n, inView: s.inView || 0, painted: s.painted || 0, clu: document.body.dataset.cluLevel || "" }); } else if (Date.now() - t0 > 30000) { clearInterval(t); rej(new Error("Pennsylvania did not plot " + crumbs + " " + n)); } }, 40); })`);
  const nationalN = Math.max(companies.inView, companies.painted);
  assert.ok(state.n > 0, "a state cleared the company plot");
  assert.ok(state.n < nationalN, "Pennsylvania did not narrow the company plot " + state.n + " vs " + nationalN);

  await evaluate(`(() => { const row = document.getElementById("lyrRow"); if (row.hidden) document.getElementById("bLyr").click(); const b = document.querySelector('#lyrRow .lbtn[data-k="towns"]'); if (!b) throw new Error("towns boundary missing"); b.click(); })()`);
  const towns = await evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { const b = document.querySelector('#lyrRow .lbtn[data-k="towns"]'); const s = window.__pts && window.__pts.stat ? window.__pts.stat() : { inView: 0, painted: 0 }; const n = Math.max(s.inView || 0, s.painted || 0); if (b && b.classList.contains("on") && n > 0) { clearInterval(t); res({ n, on: true }); } else if (Date.now() - t0 > 20000) { clearInterval(t); rej(new Error("towns boundary " + (b && b.className) + " " + n)); } }, 40); })`);
  assert.equal(towns.on, true);
  assert.ok(towns.n > 0, "the towns boundary cleared the plot");

  console.log(`dex279 filter plot: home ${home.n} requests ${home.bytes} bytes (non-tile ${home.rest} ${home.restBytes} bytes, nat ${home.natBytes} bytes, pts ${home.pts}); Companies +${category.n} requests ${category.bytes} bytes ${JSON.stringify(categoryKinds)}, plot ${nationalN}; Pennsylvania ${state.n}; towns ${towns.n}`);
} finally {
  try { browser.close(); } catch {}
  chrome.kill("SIGKILL");
  await close();
}
