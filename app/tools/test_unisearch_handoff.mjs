// dex300: v4 Unisearch hands a Directory pick to the embedded app.
// Initial #dex/ paths and postMessage open / unisearch-query.
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, "../public");
const ORIGIN = process.env.UDX_ORIGIN || "https://ultredex.ultredex.workers.dev";
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".pmtiles": "application/octet-stream",
};

function typeOf(file) {
  const dot = file.lastIndexOf(".");
  return TYPES[file.slice(dot)] || "application/octet-stream";
}

function startServer() {
  const bad = [];
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://127.0.0.1");
      const path = decodeURIComponent(url.pathname);
      const rel = path === "/" ? "index.html" : path.replace(/^\/+/, "");
      const file = normalize(join(pub, rel));
      if (file.startsWith(pub) && existsSync(file) && statSync(file).isFile()) {
        res.writeHead(200, { "content-type": typeOf(file), "cache-control": "no-cache" });
        createReadStream(file).pipe(res);
        return;
      }
      const headers = {};
      if (req.headers.range) headers.range = req.headers.range;
      const upstream = await fetch(ORIGIN + path + url.search, { headers, signal: AbortSignal.timeout(20000) });
      if (upstream.status >= 400) bad.push(upstream.status + " " + path);
      const buf = Buffer.from(await upstream.arrayBuffer());
      const out = {
        "content-type": upstream.headers.get("content-type") || "application/octet-stream",
        "cache-control": "no-cache",
      };
      if (upstream.headers.get("content-range")) out["content-range"] = upstream.headers.get("content-range");
      res.writeHead(upstream.status, out);
      res.end(buf);
    } catch (err) {
      bad.push("502 " + req.url);
      res.writeHead(502);
      res.end(String(err && err.message || err));
    }
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({
        port,
        bad,
        close: () => new Promise((done) => server.close(done)),
      });
    });
  });
}

function decodeHash(hash) {
  const m = /#s=([A-Za-z0-9_-]+)/.exec(hash || "");
  if (!m) return {};
  try {
    const pad = m[1].replace(/-/g, "+").replace(/_/g, "/");
    const json = Buffer.from(pad, "base64").toString("utf8");
    return JSON.parse(json);
  } catch {
    return {};
  }
}

const SNAP = `(() => {
  const lbl = document.querySelector("#instSum .lbl");
  const tile = document.querySelector("#map .leaflet-tile");
  return {
    ready: document.body.dataset.ready || "",
    map: document.body.dataset.map || "",
    name: lbl ? lbl.textContent : "",
    hasorg: document.getElementById("barGeo").classList.contains("hasorg"),
    crumbs: (document.getElementById("crumbs").innerText || "").replace(/\\s+/g, " ").trim(),
    crumbTitle: [...document.querySelectorAll("#crumbs .crumb")].map((el) => el.getAttribute("title") || el.textContent).join(" "),
    q: document.getElementById("q").value,
    hash: location.hash,
    tile: tile ? tile.getAttribute("src") : "",
    logo: (document.querySelector("#th2 img") || {}).src || "",
  };
})()`;

async function waitFor(page, pred, label) {
  const started = Date.now();
  let last = null;
  while (Date.now() - started < 25000) {
    last = await page.evaluate(SNAP);
    if (pred(last)) return last;
    await page.waitForTimeout(80);
  }
  throw new Error(label + " " + JSON.stringify(last));
}

async function exercise(browserType, name, viewport) {
  const server = await startServer();
  const browser = await browserType.launch();
  const errors = [];
  const failed = [];
  const base = `http://127.0.0.1:${server.port}`;
  async function open(url) {
    const page = await browser.newPage({ viewport });
    page.setDefaultTimeout(45000);
    page.setDefaultNavigationTimeout(45000);
    page.on("pageerror", (err) => errors.push("page " + err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push("console " + msg.text());
    });
    page.on("response", (res) => {
      if (res.status() >= 400) failed.push(res.status() + " " + res.url());
    });
    await page.goto(base + url, { waitUntil: "commit" });
    return page;
  }
  const pages = [];
  try {
    const starPage = await open("/?embed=1&q=Starbucks&dq=Starbucks#dex/companies/starbucks");
    pages.push(starPage);
    const star = await waitFor(starPage, (s) => s.name === "Starbucks" && s.hasorg, "initial Starbucks");
    const starState = decodeHash(star.hash);
    assert.equal(star.name, "Starbucks");
    assert.equal(star.hasorg, true);
    assert.match(starState.dex || "", /Q37158|starbucks/i);
    assert.equal(star.map, "1", "map did not finish");
    await starPage.close();

    const paPage = await open("/?embed=1#dex/places/pennsylvania");
    pages.push(paPage);
    const pa = await waitFor(paPage, (s) => /Pennsylvania/.test(s.crumbs) && decodeHash(s.hash).gs === "42", "Pennsylvania");
    assert.match(pa.crumbs, /Pennsylvania/);
    assert.equal(decodeHash(pa.hash).gs, "42");
    assert.equal(pa.name === "Starbucks", false);
    await paPage.close();

    const townPage = await open("/?embed=1#dex/places/pennsylvania/president-township");
    pages.push(townPage);
    const town = await waitFor(townPage, (s) => /President/.test(s.crumbs) && /Pennsylvania/.test(s.crumbTitle + " " + s.crumbs), "President township");
    assert.match(town.crumbs, /President/);
    assert.match(town.crumbTitle + " " + town.crumbs, /Pennsylvania/);
    const townState = decodeHash(town.hash);
    assert.equal(townState.gs, "42");
    assert.equal(townState.gc, "42121");
    await townPage.close();

    const page = await open("/?embed=1");
    pages.push(page);
    await waitFor(page, (s) => s.ready === "1" && s.map === "1" && /United States/.test(s.crumbs), "default map");
    await page.evaluate(() => {
      window.postMessage({ v: 1, type: "open", payload: { id: "companies/starbucks", name: "Starbucks", kind: "company", path: "companies/starbucks" } }, location.origin);
    });
    const live = await waitFor(page, (s) => s.name === "Starbucks" && s.hasorg, "live open Starbucks");
    assert.match(decodeHash(live.hash).dex || "", /Q37158|starbucks/i);
    await page.evaluate(() => {
      window.postMessage({ v: 1, type: "open", payload: { id: "companies/mcdonalds", name: "McDonald's", kind: "company", path: "companies/mcdonalds" } }, location.origin);
    });
    const mac = await waitFor(page, (s) => /McDonald/.test(s.name) && s.hasorg, "live open McDonald's");
    assert.match(mac.name, /McDonald/);
    assert.equal(mac.name === "Starbucks", false);
    await page.evaluate(() => {
      window.postMessage({ v: 1, type: "open", payload: { id: "places/pennsylvania", name: "Pennsylvania", kind: "place", path: "places/pennsylvania" } }, location.origin);
    });
    const livePa = await waitFor(page, (s) => /Pennsylvania/.test(s.crumbs) && decodeHash(s.hash).gs === "42" && s.name !== "McDonald's", "live open Pennsylvania");
    assert.equal(decodeHash(livePa.hash).gs, "42");
    assert.equal(livePa.hasorg, false);

    const results = await page.evaluate(() => new Promise((resolve) => {
      const onMsg = (event) => {
        const data = event.data;
        if (!data || data.type !== "unisearch-results") return;
        window.removeEventListener("message", onMsg);
        resolve(data);
      };
      window.addEventListener("message", onMsg);
      window.postMessage({ v: 1, type: "unisearch-query", payload: { id: "q1", q: "starbucks" } }, location.origin);
    }));
    assert.equal(results.v, 1);
    assert.equal(results.type, "unisearch-results");
    assert.equal(results.payload.id, "q1");
    assert.equal(results.payload.q, "starbucks");
    assert.ok(Array.isArray(results.payload.hits));
    assert.ok(results.payload.hits.length > 0 && results.payload.hits.length <= 40);
    assert.ok(results.payload.hits.some((hit) => hit.name === "Starbucks" && hit.path === "companies/starbucks"));
    for (const hit of results.payload.hits) {
      assert.match(hit.path, /^[a-z0-9/-]+$/);
      assert.equal(hit.path.includes(".."), false);
      assert.equal(hit.path.startsWith("/"), false);
    }
    assert.deepEqual(errors, [], name + " console/page errors");
    assert.deepEqual(failed, [], name + " http errors");
    assert.deepEqual(server.bad, [], name + " proxy errors");
    console.log(`${name} ${viewport.width}x${viewport.height} starbucks, pennsylvania, president township, open, unisearch ${results.payload.hits.length}`);
  } finally {
    await browser.close();
    await server.close();
  }
}

const viewports = [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
];
for (const [type, label] of [[chromium, "chromium"], [webkit, "webkit"]]) {
  for (const viewport of viewports) {
    await exercise(type, label, viewport);
  }
}
console.log("unisearch handoff ok");
