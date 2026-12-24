// dex279: at zoom 4 and 5 the network log carries one admin-1 pack.
// The place-bar crumb wins, else the open profile country, else the country
// covering the view. A US zoom 4 view fetches no neighbour pack. Zoom 6 is
// unchanged and still fetches the countries in view.
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFileSync, statSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../..");
const pub = join(here, "../public");
const geo = join(root, "geo-worker/public/wadm-2026");
const { chromium } = createRequire(join(here, "../qa/package.json"))("playwright");

const wadm = readFileSync(join(pub, "wadm.js"), "utf8").replace(
  'const BASE = "https://ultredex-geo.ultredex.workers.dev/wadm-2026/";',
  'const BASE = "/wadm-2026/";',
);
const idx = JSON.parse(readFileSync(join(geo, JSON.parse(readFileSync(join(geo, "wadm/current.json"), "utf8")).index), "utf8"));

function pageOf({ lat, lon, z, crumb, hash }) {
  const crumbs = crumb
    ? `<div id="crumbs"><button class="crumb" data-k="cc:${crumb}">${crumb}</button></div>`
    : `<div id="crumbs"></div>`;
  return `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/lib/leaflet.css">
<style>html,body,#map{height:100%;margin:0;overflow:hidden}</style>${crumbs}<div id="map"></div>
<script src="/lib/leaflet.js"></script>
<script>
${hash ? `location.hash=${JSON.stringify(hash)};` : ""}
const map = L.map("map", { zoomControl: false, zoomSnap: 1, fadeAnimation: false, zoomAnimation: false }).setView([${lat}, ${lon}], ${z});
window.__map = map;
</script>
<script src="/wadm.js"></script>`;
}

function profileHash(cc) {
  const b64 = Buffer.from(JSON.stringify({ open: "country:" + cc }), "utf8").toString("base64")
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return "#s=" + b64;
}

const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname);
  const send = (code, type, body) => {
    res.writeHead(code, { "content-type": type, "access-control-allow-origin": "*", "cache-control": "no-store" });
    res.end(body);
  };
  if (path === "/" || path === "/harness.html") return send(200, "text/html; charset=utf-8", pageOf(server.view));
  if (path === "/wadm.js") return send(200, "text/javascript; charset=utf-8", wadm);
  const file = path.startsWith("/wadm-2026/")
    ? join(geo, normalize(path.slice("/wadm-2026/".length)))
    : join(pub, normalize(path.slice(1)));
  const rootDir = path.startsWith("/wadm-2026/") ? geo : pub;
  if (!file.startsWith(rootDir)) return send(403, "text/plain", "no");
  try {
    const body = readFileSync(file);
    const type = file.endsWith(".css") ? "text/css" : file.endsWith(".js") ? "text/javascript" : file.endsWith(".gz") ? "application/gzip" : "application/json";
    send(200, type, body);
  } catch {
    send(404, "text/plain", "missing");
  }
});
server.view = { lat: 0, lon: 0, z: 2 };
await new Promise((res) => server.listen(0, "127.0.0.1", res));
const port = server.address().port;

function ccOf(url) {
  const name = url.split("/").pop().split("?")[0];
  return name.slice(0, 2);
}
function isAdm1(url) {
  return url.includes("/world-adm1-");
}

const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/opt/google/chrome/chrome",
  headless: true,
  args: ["--disable-gpu", "--no-first-run", "--disable-dev-shm-usage"],
});

async function load(view) {
  server.view = view;
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const hits = [];
  page.on("response", async (res) => {
    const url = res.url();
    if (!url.includes("/wadm-2026/")) return;
    let bytes = 0;
    try { bytes = (await res.body()).length; } catch { bytes = Number(res.headers()["content-length"] || 0); }
    hits.push({ url: url.slice(url.indexOf("/wadm-2026/")), status: res.status(), bytes });
  });
  await page.goto(`http://127.0.0.1:${port}/harness.html`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__wadm && window.__map, null, { timeout: 8000 });
  await page.waitForFunction(() => {
    const keys = (window.__wadm.shown() || []).slice().sort().join("|");
    if (keys !== window.__last) { window.__last = keys; window.__stable = 0; }
    else window.__stable = (window.__stable || 0) + 1;
    return window.__stable >= 5;
  }, null, { timeout: 8000, polling: 80 });
  // One more beat so a pack that started on the last draw is in the log.
  await page.waitForTimeout(200);
  const shown = await page.evaluate(() => window.__wadm.shown());
  const z = await page.evaluate(() => window.__map.getZoom());
  await page.close();
  const packs = hits.filter((h) => h.url.includes("/geo/"));
  const adm1 = packs.filter((h) => isAdm1(h.url));
  return { hits, packs, adm1, shown, z, bytes: adm1.reduce((s, h) => s + h.bytes, 0) };
}

try {
  const us = await load({ lat: 39.5, lon: -97, z: 4 });
  const eu = await load({ lat: 50, lon: 10, z: 4 });
  const de = await load({ lat: 51.2, lon: 10.4, z: 5 });
  const crumb = await load({ lat: 51.2, lon: 10.4, z: 5, crumb: "fr" });
  const profile = await load({ lat: 39.5, lon: -97, z: 5, hash: profileHash("it") });
  const de6 = await load({ lat: 51.2, lon: 10.4, z: 6 });

  const names = (rows) => [...new Set(rows.map((h) => ccOf(h.url)))].sort();
  assert.deepEqual(us.adm1, [], "US zoom 4 fetches no neighbour pack");
  assert.equal(us.packs.some((h) => /\/(mx|gl|cu)\./.test(h.url)), false, "US zoom 4 network log has MX, GL or CU");
  assert.deepEqual(names(de.adm1), ["de"], "Germany zoom 5 fetches DE only");
  assert.equal(de.packs.filter((h) => h.url.includes("/world-adm2-")).length, 0, "Germany zoom 5 fetches no admin-2");
  assert.equal(names(eu.adm1).length, 1, "Europe zoom 4 fetches one country");
  assert.deepEqual(names(eu.adm1), ["de"]);
  assert.deepEqual(names(crumb.adm1), ["fr"], "the place-bar crumb wins over the country under the center");
  assert.deepEqual(names(profile.adm1), ["it"], "the open profile country wins when the place bar has no country");
  assert.ok(names(de6.adm1).length > 1, "zoom 6 still fetches the countries in view");
  assert.ok(de6.shown.some((k) => k.includes("/world-adm2-") && k.includes("/de.")), "zoom 6 still fetches Germany admin-2");
  for (const row of [us, eu, de, crumb, profile, de6]) {
    assert.ok(row.hits.every((h) => h.status === 200), JSON.stringify(row.hits.filter((h) => h.status !== 200)));
  }
  assert.equal(statSync(join(geo, idx.c.de.a1)).size, de.bytes);

  const line = (label, row) => `${label}\t${row.bytes}\t${names(row.adm1).join(",") || "-"}`;
  console.log([
    "dex279 wadm z4-5 network",
    line("us-z4", us),
    line("europe-z4", eu),
    line("de-z5", de),
    line("crumb-fr", crumb),
    line("profile-it", profile),
    line("de-z6", de6),
  ].join("\n"));
} finally {
  await browser.close();
  await new Promise((res) => server.close(res));
}
