// dex279: a failed or cancelled Esri street tile is requested again.
// The first try for a random set of tiles is aborted or answered 503.
// A retry uses ?udxr= and must not run while that tile is already loading.
// After a fast zoom to Brazil at zoom 5, every tile in view has pixels.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, "../qa/package.json"));
const { chromium, webkit } = require("playwright");
const pub = join(here, "../public");
const app = readFileSync(join(pub, "app.js"), "utf8");
const html = readFileSync(join(pub, "index.html"), "utf8");
assert.match(app, /Qo="dex300"/);
assert.match(html, /<!-- dex300 -->/);
assert.equal(html.match(/<title>[^<]*<\/title>/)[0], "<title>Ultredex</title>");
const fn = app.slice(app.indexOf("function udxAddEsriBasemap"), app.indexOf("function udxInstallCredits"));
assert.match(fn, /tileerror/);
assert.match(fn, /moveend/);
assert.match(fn, /"idle"/);
assert.match(fn, /n\?900:300/);
assert.match(fn, /n>=2/);
assert.equal(fn.includes("tileloadstart"), false);
assert.equal(fn.includes("zoomend"), false);

const TILES = `(() => {
  const map = window.__map;
  let layer = null;
  map.eachLayer((l) => { if (l._url && String(l._url).includes("World_Street_Map")) layer = l; });
  if (!layer || layer._tileZoom == null) return { n: 0, empty: -1, zoom: map.getZoom(), z: null };
  const z = layer._tileZoom;
  const range = layer._pxBoundsToTileRange(layer._getTiledPixelBounds(map.getCenter()));
  let n = 0, empty = 0;
  for (let y = range.min.y; y <= range.max.y; y++) {
    for (let x = range.min.x; x <= range.max.x; x++) {
      n++;
      const tile = layer._tiles[x + ":" + y + ":" + z];
      const el = tile && tile.el;
      if (!el || !(el.naturalWidth > 0)) empty++;
    }
  }
  return { n, empty, zoom: map.getZoom(), z };
})()`;

function install(page, stats) {
  const seen = new Set();
  const inflight = new Map();
  return page.route(/World_Street_Map\/MapServer\/tile\//, async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const now = (inflight.get(path) || 0) + 1;
    inflight.set(path, now);
    if (now > 1) stats.overlap++;
    if (url.searchParams.has("udxr")) stats.retries++;
    let fail = false;
    if (!url.searchParams.has("udxr") && !seen.has(path)) {
      seen.add(path);
      stats.decided++;
      fail = stats.decided === 1 || Math.random() < 0.45;
    }
    try {
      if (fail) {
        stats.failed++;
        if (Math.random() < 0.5) await route.abort();
        else await route.fulfill({ status: 503, contentType: "text/plain", body: "no" });
      } else {
        stats.ok++;
        await route.continue();
      }
    } finally {
      inflight.set(path, inflight.get(path) - 1);
    }
  });
}

async function brazil(engine, name) {
  const browser = await engine.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const stats = { failed: 0, ok: 0, retries: 0, overlap: 0, decided: 0 };
  await install(page, stats);
  try {
    await page.goto(`http://127.0.0.1:${server.port}/`, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForFunction(() => document.body && document.body.dataset.map === "1" && document.body.dataset.basemap === "1", null, { timeout: 40000 });
    assert.equal(await page.title(), "Ultredex");
    const tip = await page.locator("#build").getAttribute("title");
    assert.match(tip, /^Ultredex · app dex300 · snapshot /);
    await page.evaluate(() => {
      const m = window.__map;
      m.setView([12, -70], 3, { animate: true });
      m.setView([-5, -58], 4, { animate: true });
      m.flyTo([-14.2, -51.9], 5, { duration: 0.35 });
    });
    await page.waitForFunction(() => window.__map && Math.round(window.__map.getZoom()) === 5, null, { timeout: 10000 });
    const t0 = Date.now();
    let report;
    do {
      report = await page.evaluate(TILES);
      if (report.n > 0 && report.empty === 0) break;
      await page.waitForTimeout(100);
    } while (Date.now() - t0 < 6000);
    assert.ok(stats.failed > 0, name + " did not fail any tile");
    assert.equal(stats.overlap, 0, name + " requested a tile that was already loading");
    assert.ok(stats.retries > 0, name + " did not retry");
    assert.equal(report.zoom, 5, name + " zoom");
    assert.ok(report.n > 0, name + " saw no tiles");
    assert.equal(report.empty, 0, name + " empty tiles " + report.empty + "/" + report.n);
    console.log(`dex279 tiles ${name}: failed ${stats.failed}, retried ${stats.retries}, overlap ${stats.overlap}, in view ${report.n} loaded in ${Date.now() - t0} ms`);
  } finally {
    await browser.close();
  }
}

const server = await startServer();
try {
  await brazil(chromium, "chromium");
  await brazil(webkit, "webkit");
} finally {
  await server.close();
}
