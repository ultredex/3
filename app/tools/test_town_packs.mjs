// dex279: Playwright network log. Pennsylvania is selected and the view touches
// New York and West Virginia. Municipal loads the Pennsylvania place and
// county-subdivision packs and draws 2,572 towns. Neighbor packs stay unloaded.
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, "../public");
const ORIGIN = process.env.UDX_ORIGIN || "https://ultredex.ultredex.workers.dev";
const CHROME = process.env.CHROME || "/opt/google/chrome/chrome";
const NY = [-79.7626, 40.4766, -71.7775, 45.0159];
const WV = [-82.6444, 37.2015, -77.7195, 40.6388];

const overlays = {};
if (!existsSync(join(pub, "muni-gov/42.json"))) {
  const res = await fetch(ORIGIN + "/muni-gov/42.json");
  assert.equal(res.ok, true, "muni-gov/42.json");
  overlays["/muni-gov/42.json"] = Buffer.from(await res.arrayBuffer());
}

const server = await startServer({ overlays });
const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--disable-gpu", "--no-first-run", "--disable-dev-shm-usage"],
});
const rows = [];
const pending = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const client = await page.context().newCDPSession(page);
  await client.send("Network.setCacheDisabled", { cacheDisabled: true });
  page.on("requestfinished", (req) => {
    const url = req.url();
    if (!/us-(?:place|cousub)-2024|muni-gov\//.test(url)) return;
    const at = Date.now();
    pending.push((async () => {
      let bytes = 0;
      try {
        const sizes = await req.sizes();
        bytes = (sizes.responseBodySize || 0) + (sizes.responseHeadersSize || 0);
      } catch {}
      rows.push({ url, bytes, at });
    })());
  });
  await page.goto(`http://127.0.0.1:${server.port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.body && document.body.dataset.full === "1" && window.__map, null, { timeout: 25000 });
  await page.evaluate(() => {
    const menu = document.getElementById("geoMenu");
    const item = document.createElement("div");
    item.className = "mi";
    item.dataset.k = "42";
    menu.append(item);
    item.click();
    item.remove();
  });
  await page.waitForTimeout(700);
  await page.evaluate(() => {
    window.__map.fitBounds([[39.72, -80.52], [42.52, -74.69]], { padding: [8, 8], maxZoom: 8, animate: false });
  });
  await page.waitForTimeout(400);
  const view = await page.evaluate(() => {
    const b = window.__map.getBounds();
    return { z: window.__map.getZoom(), w: b.getWest(), s: b.getSouth(), e: b.getEast(), n: b.getNorth() };
  });
  const hits = (box) => !(box[2] < view.w || box[0] > view.e || box[3] < view.s || box[1] > view.n);
  assert.equal(hits(NY), true, "the Pennsylvania view touches New York");
  assert.equal(hits(WV), true, "the Pennsylvania view touches West Virginia");
  const tClick = Date.now();
  await page.evaluate(() => {
    const row = document.getElementById("lyrRow");
    if (row.hidden) document.getElementById("bLyr").click();
    document.querySelector('#lyrRow .lbtn[data-k="towns"]').click();
  });
  const drawn = await page.waitForFunction(() => {
    const keys = [];
    window.__map.eachLayer((layer) => {
      const feats = layer._fc && layer._fc.features;
      if (!feats) return;
      for (const f of feats) keys.push(String(f.properties.k));
    });
    const paTowns = keys.filter((k) => k.length === 10 && k.startsWith("42")).length;
    const paPlaces = keys.filter((k) => k.length === 7 && k.startsWith("42")).length;
    const ny = keys.filter((k) => k.startsWith("36")).length;
    const wv = keys.filter((k) => k.startsWith("54")).length;
    if (paTowns === 2572) return { paTowns, paPlaces, ny, wv, n: keys.length };
    return false;
  }, null, { timeout: 30000 });
  const counts = await drawn.jsonValue();
  let quiet = 0;
  let last = rows.length;
  for (let i = 0; i < 30; i++) {
    await page.waitForTimeout(100);
    if (rows.length === last) quiet++;
    else { quiet = 0; last = rows.length; }
    if (quiet >= 5) break;
  }
  await Promise.all(pending);
  const town = rows.filter((r) => r.at >= tClick - 50);
  const pathOf = (url) => new URL(url).pathname;
  const neighbor = town.filter((r) => /us-(?:place|cousub)-2024\/(?:36|54)\./.test(pathOf(r.url)) || /\/muni-gov\/(?:36|54)\.json$/.test(pathOf(r.url)));
  assert.equal(neighbor.length, 0, "NY and WV packs were fetched: " + neighbor.map((r) => pathOf(r.url)).join(" "));
  for (const r of town) {
    assert.match(pathOf(r.url), /(?:us-(?:place|cousub)-2024\/42\.|\/muni-gov\/42\.json$)/, pathOf(r.url));
  }
  assert.equal(town.some((r) => /us-place-2024\/42\./.test(r.url)), true);
  assert.equal(town.some((r) => /us-cousub-2024\/42\./.test(r.url)), true);
  assert.equal(counts.paTowns, 2572);
  assert.equal(counts.paPlaces, 0);
  assert.equal(counts.ny, 0);
  assert.equal(counts.wv, 0);
  const bytes = town.reduce((sum, r) => sum + r.bytes, 0);
  const settle = town.reduce((max, r) => Math.max(max, r.at - tClick), 0);
  console.log(`dex279 town packs: PA ${counts.paTowns} towns, ${bytes} bytes, settle ${settle} ms, zoom ${view.z}; no NY or WV place or cousub fetch`);
} finally {
  await browser.close();
  await server.close();
}
