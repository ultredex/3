// dex279: a Kansas z6 view must not download Mexico. The centre is inside the
// US/Canada boxes, so the index stays unloaded and no mx pack is fetched.
// Hermosillo still loads Mexico and Sonora. A profile for Mexico, while the
// map stays over the US, still loads the Mexico outline.
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, "../public");
const require = createRequire(join(here, "../qa/package.json"));
const { chromium } = require("playwright");
const wadm = readFileSync(join(pub, "wadm.js"), "utf8");
const app = readFileSync(join(pub, "app.js"), "utf8");
const html = readFileSync(join(pub, "index.html"), "utf8");

assert.match(app, /Qo="dex300"/);
assert.match(html, /<!-- dex300 -->/);
assert.match(wadm, /if \(!best && US_CA\.some\(\(b\) => inBox\(b, c\.lng, c\.lat\)\)\) return "";/);
assert.match(wadm, /function needIndex\(\) \{\n\s*if \(selectedCc\(\)\) return true;\n\s*const c = map\.getCenter\(\);\n\s*return !US_CA\.some\(\(b\) => inBox\(b, c\.lng, c\.lat\)\);/);

const PORT = 8863;
const ORIGIN = "https://ultredex.ultredex.workers.dev";
const MX = "geo/world-adm1-2026/mx.fbee328e.json.gz";
const SON = "geo/world-adm2-2026/mx-mxson.3a836839.json.gz";
const HASH = Buffer.from(JSON.stringify({ open: "country:mx" }), "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

function start() {
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://127.0.0.1");
      const path = decodeURIComponent(url.pathname);
      if (path.startsWith("/snap/") || path === "/valid-to.json") {
        const upstream = await fetch(ORIGIN + path + url.search);
        const buf = Buffer.from(await upstream.arrayBuffer());
        res.writeHead(upstream.status, { "content-type": upstream.headers.get("content-type") || "application/octet-stream", "cache-control": "no-cache" });
        res.end(buf);
        return;
      }
      const rel = path === "/" ? "index.html" : path.replace(/^\/+/, "");
      const file = normalize(join(pub, rel));
      if (!file.startsWith(pub) || !existsSync(file) || !statSync(file).isFile()) {
        res.writeHead(404); res.end("missing"); return;
      }
      const ext = file.slice(file.lastIndexOf("."));
      const type = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png" }[ext] || "application/octet-stream";
      res.writeHead(200, { "content-type": type, "cache-control": "no-cache" });
      createReadStream(file).pipe(res);
    } catch (err) {
      res.writeHead(502); res.end(String(err && err.message || err));
    }
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(PORT, "127.0.0.1", () => resolve(server));
  });
}

function watch(page) {
  const rows = [];
  page.on("response", (res) => {
    const url = res.url();
    if (!url.includes("ultredex-geo.ultredex.workers.dev/wadm-2026/")) return;
    rows.push(url.replace("https://ultredex-geo.ultredex.workers.dev/wadm-2026/", ""));
  });
  return rows;
}

async function ev(cdp, expr) {
  const r = await cdp.send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text || "eval failed");
  return r.result.value;
}

async function ready(page, cdp) {
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: "domcontentloaded" });
  for (let i = 0; i < 80; i++) {
    if (await ev(cdp, "!!(document.body && document.body.dataset.ready === '1' && window.__map && window.__wadm)")) return;
    await page.waitForTimeout(250);
  }
  throw new Error("map not ready");
}

async function settle(page, cdp, expr, ms) {
  await ev(cdp, expr);
  await page.waitForTimeout(ms);
}

const server = await start();
const browser = await chromium.launch({ args: ["--disable-dev-shm-usage"] });
let failed = 0;
function bad(msg) {
  failed++;
  console.error("FAIL", msg);
}

async function open(w, h) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const rows = watch(page);
  const cdp = await page.context().newCDPSession(page);
  await ready(page, cdp);
  return { page, rows, cdp };
}

try {
  for (const [w, h] of [[1280, 800], [1440, 900]]) {
    const { page, rows, cdp } = await open(w, h);
    await settle(page, cdp, "window.__map.setView([39.5, -98.5], 6, { animate: false }), 1", 2500);
    const shown = await ev(cdp, "window.__wadm.shown()");
    if (rows.length !== 0) bad(`${w}x${h} Kansas z6 fetched ${rows.length}: ${rows.join(" ")}`);
    if (shown.some((p) => p.includes("/mx"))) bad(`${w}x${h} Kansas z6 still shows ${shown.join(" ")}`);
    else console.log(`ok kansas ${w}x${h} 0 wadm requests`);
    await page.close();
  }

  {
    const { page, rows, cdp } = await open(1280, 800);
    await settle(page, cdp, "window.__map.setView([39.5, -98.5], 6, { animate: false }), 1", 1500);
    if (rows.length !== 0) bad(`warm-up Kansas fetched ${rows.join(" ")}`);
    const at = rows.length;
    await ev(cdp, "window.__map.setView([29.1, -110.9], 6, { animate: false }), 1");
    let shown = [];
    let drew = { n: 0, paths: 0 };
    for (let i = 0; i < 40; i++) {
      shown = await ev(cdp, "window.__wadm.shown()");
      drew = await ev(cdp, "window.__wadm.canvas()");
      if (shown.includes(MX) && shown.includes(SON) && drew.n > 0) break;
      await page.waitForTimeout(250);
    }
    const got = rows.slice(at);
    if (!got.some((p) => p.endsWith(MX))) bad(`Hermosillo did not fetch ${MX}`);
    if (!got.some((p) => p.endsWith(SON))) bad(`Hermosillo did not fetch ${SON}`);
    if (!shown.includes(MX) || !shown.includes(SON) || !(drew.n > 0)) bad(`Hermosillo did not draw mx/son ${JSON.stringify({ shown, drew })}`);
    else console.log(`ok hermosillo fetched mx + sonora and drew ${drew.n} layers`);

    const backAt = rows.length;
    await settle(page, cdp, "window.__map.setView([39.5, -98.5], 6, { animate: false }), 1", 2000);
    shown = await ev(cdp, "window.__wadm.shown()");
    const again = rows.slice(backAt).filter((p) => p.includes("/mx"));
    if (again.length) bad(`back to Kansas fetched ${again.join(" ")}`);
    if (shown.some((p) => p.includes("/mx"))) bad(`back to Kansas still shows ${shown.join(" ")}`);
    else console.log("ok back to Kansas cleared Mexico and fetched nothing new");
    await page.close();
  }

  {
    const { page, rows, cdp } = await open(1280, 800);
    await settle(page, cdp, "window.__map.setView([39.5, -98.5], 6, { animate: false }), 1", 1500);
    if (rows.length !== 0) bad(`select setup fetched ${rows.join(" ")}`);
    const at = rows.length;
    await ev(cdp, `window.__map.panBy([2, 0], { animate: false });
      history.replaceState(null, "", ${JSON.stringify("#s=" + HASH)});
      const host = document.querySelector("#crumbs") || document.body;
      const el = document.createElement("span");
      el.dataset.k = "country:mx";
      host.appendChild(el);
      1`);
    let shown = [];
    let drew = { n: 0 };
    let where = {};
    for (let i = 0; i < 40; i++) {
      shown = await ev(cdp, "window.__wadm.shown()");
      drew = await ev(cdp, "window.__wadm.canvas()");
      where = await ev(cdp, "({ lat: window.__map.getCenter().lat, lng: window.__map.getCenter().lng })");
      if (shown.includes(MX) && drew.n > 0) break;
      await page.waitForTimeout(250);
    }
    const got = rows.slice(at);
    if (!(where.lat > 35 && where.lng < -90 && where.lng > -110)) bad(`Mexico select moved off the US ${JSON.stringify(where)}`);
    if (!got.some((p) => p.endsWith(MX))) bad(`Mexico select did not fetch ${MX}: ${got.join(" ")}`);
    if (!shown.includes(MX) || !(drew.n > 0)) bad(`Mexico select did not draw ${JSON.stringify({ shown, drew })}`);
    else console.log(`ok Mexico profile over the US drew ${drew.n} layers at ${where.lat.toFixed(2)},${where.lng.toFixed(2)}`);
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}

if (failed) {
  console.error(`${failed} check(s) failed`);
  process.exit(1);
}
console.log("dex279 kansas z6: no Mexico packs over Kansas; Hermosillo draws Mexico and Sonora; a Mexico profile still draws over the US");
