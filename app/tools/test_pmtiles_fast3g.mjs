// dex300: the states PMTiles sidecar is seeded in the preload, so home boot
// does not fetch states_2024.*.pmtiles.r.json. Chunk reads that span more than
// one 64 KiB part run together and rebuild the same bytes as the archive.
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
const app = readFileSync(join(pub, "app.js"), "utf8");
const html = readFileSync(join(pub, "index.html"), "utf8");

assert.match(app, /Qo="dex300"/);
assert.match(html, /<!-- dex300 -->/);
assert.match(html, /\(window\.__udxSide=window\.__udxSide\|\|\{\}\)\[u\]=\{size:2000783,chunk:65536\}/);
assert.match(app, /window\.__udxSide&&window\.__udxSide\[t\]/);
assert.match(app, /Promise\.all\(Array\.from\(\{length:d-c\+1\}/);
assert.equal(app.includes("for(let m=c;m<=d;m++){let p=await sc("), false, "chunk reads are no longer serial");

const PORT = 8864;
const ORIGIN = "https://ultredex.ultredex.workers.dev";
const ARCHIVE = "/snap/udx046/tiles/states_2024.7fe16384.pmtiles";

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

async function ink(page) {
  return page.evaluate(() => {
    let n = 0;
    for (const c of document.querySelectorAll("#map canvas.leaflet-tile")) {
      const g = c.getContext("2d");
      if (!g || !c.width) continue;
      const d = g.getImageData(0, 0, c.width, c.height).data;
      for (let i = 3; i < d.length; i += 16) if (d[i]) { n++; break; }
    }
    return n;
  });
}

const server = await start();
const browser = await chromium.launch({ args: ["--disable-dev-shm-usage"] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const hits = [];
  const chunkAt = new Map();
  page.on("request", (r) => {
    const u = r.url();
    if (!u.includes("states_2024.") || !u.includes(".pmtiles")) return;
    hits.push(u);
    const m = /\.pmtiles\.r\/(\d+)/.exec(u);
    if (m && !chunkAt.has(m[1])) chunkAt.set(m[1], { start: Date.now(), end: 0 });
  });
  const done = (r) => {
    const m = /\.pmtiles\.r\/(\d+)/.exec(r.url());
    const row = m && chunkAt.get(m[1]);
    if (row && !row.end) row.end = Date.now();
  };
  page.on("requestfinished", done);
  page.on("requestfailed", done);
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.body && document.body.dataset.ready === "1" && window.__map, null, { timeout: 30000 });
  let painted = 0;
  for (let i = 0; i < 40; i++) {
    painted = await ink(page);
    if (painted > 0) break;
    await page.waitForTimeout(150);
  }
  const side = hits.filter((u) => u.includes("states_2024.") && u.includes(".pmtiles.r.json"));
  assert.equal(side.length, 0, "home boot fetched " + side.join(" "));
  assert.ok(painted > 0, "state outlines did not paint");
  const homeInk = painted;
  const homeHits = hits.length;

  // Tile z7/33/52 starts at byte 261299 and is 917 B, so it crosses the
  // boundary between chunks 000003 and 000004. Neither chunk is the preload.
  await page.route("**/states_2024.*.pmtiles.r/**", async (route) => {
    await new Promise((r) => setTimeout(r, 300));
    await route.continue();
  });
  await page.evaluate(() => window.__map.setView([30.751, -85.781], 7, { animate: false }));
  let zoomInk = 0;
  for (let i = 0; i < 60; i++) {
    zoomInk = await ink(page);
    const a = chunkAt.get("000003");
    const b = chunkAt.get("000004");
    if (a && b && a.end && b.end && zoomInk > 0) break;
    await page.waitForTimeout(150);
  }
  const chunks = [...chunkAt.keys()].sort();
  const a = chunkAt.get("000003");
  const b = chunkAt.get("000004");
  assert.ok(a && b, "crossing tile did not fetch chunks 000003 and 000004: " + chunks.join(","));
  assert.ok(a.start < b.end && b.start < a.end, `chunks 000003 and 000004 did not overlap: ${JSON.stringify({ a, b })}`);
  assert.ok(zoomInk > 0, "state outlines did not paint after the zoom");
  const overlap = 1;

  const archive = Buffer.from(await (await fetch(ORIGIN + ARCHIVE)).arrayBuffer());
  assert.equal(archive.length, 2000783);
  for (const name of chunks) {
    const part = Buffer.from(await (await fetch(`${ORIGIN}${ARCHIVE}.r/${name}`)).arrayBuffer());
    const at = Number(name) * 65536;
    assert.equal(part.length, Math.min(65536, archive.length - at), name + " length");
    assert.ok(part.equals(archive.subarray(at, at + part.length)), name + " differs from the archive");
  }
  console.log(`dex300 pmtiles: 0 states r.json, home ink ${homeInk}, zoom ink ${zoomInk}, chunks ${chunks.join(",")}, 000003/000004 overlapped`);
  await page.close();
} finally {
  await browser.close();
  server.close();
}
