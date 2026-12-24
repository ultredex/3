// dex086: UniSearch regression. Desktop and phone widths.
// The full Dex index is held until the test releases it, so the loading line is observable.
// Fixture snapshot only — no live snap, no database.
import { chromium } from "playwright";
import { mkdtempSync, mkdirSync, writeFileSync, cpSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import http from "node:http";
import { extname } from "node:path";

const log = (m) => console.log(m);
const here = dirname(fileURLToPath(import.meta.url));
const app = join(here, "..");
const root = mkdtempSync(join(tmpdir(), "udx-unisearch-"));
const pub = join(app, "public");
mkdirSync(join(root, "snap/fixture/search"), { recursive: true });
let html = readFileSync(join(pub, "index.html"), "utf8");
html = html.replace(/<!-- UDX-PRELOAD -->[\s\S]*?<!-- \/UDX-PRELOAD -->/, "<!-- UDX-PRELOAD -->\n<script>window.__udxPre={};</script>\n<!-- /UDX-PRELOAD -->");
writeFileSync(join(root, "index.html"), html);
for (const f of ["app.js", "app.css"]) cpSync(join(pub, f), join(root, f));
// Leaflet is intentionally absent: a missing map must not block boot on tile fetches. Search and the place sheet do not need it.
writeFileSync(join(root, "current.json"), JSON.stringify({ v: 1, dv: "fixture", manifest: "/snap/fixture/manifest.json" }));
const dex = [
  { i: "wikidata:Q13371", n: "Harvard University", k: "university", f: "institution", c: "us", s: ["06"], t: ["institution/university"], th: null, p: "Cambridge", np: 1, na: 0, al: ["Harvard"] },
  { i: "wikidata:Q41506", n: "Stanford University", k: "university", f: "institution", c: "us", s: ["06"], t: ["institution/university"], th: null, p: "Stanford", np: 1, na: 0, al: ["Stanford"] },
  { i: "wikidata:Q49114", n: "Yale University", k: "university", f: "institution", c: "us", s: ["09"], t: ["institution/university"], th: null, p: "New Haven", np: 1, na: 0, al: ["Yale"] },
];
writeFileSync(join(root, "snap/fixture/manifest.json"), JSON.stringify({
  dataset_version: "fixture",
  files: { dex_head: "search/dex-head.json", topics: "topics.json", geo_index: "geo-index.json", people: "people.json" },
  files_lazy: { dex: "search/dex.json" },
  members: {}, shards: {},
}));
writeFileSync(join(root, "snap/fixture/search/dex-head.json"), JSON.stringify({ n: dex.length, rows: [] }));
writeFileSync(join(root, "snap/fixture/search/dex.json"), JSON.stringify(dex));
writeFileSync(join(root, "snap/fixture/topics.json"), JSON.stringify([
  { slug: "institution", label: "Institution", level: 1, n: 3 },
  { slug: "institution/university", label: "University", level: 2, parent: "institution", n: 3 },
]));
writeFileSync(join(root, "snap/fixture/geo-index.boot.json"), JSON.stringify({
  nation: { name: "United States", bbox: [-125, 24, -66, 49] },
  default: { entity_id: "state:06" },
  states: [
    { k: "06", n: "California", a: "CA", b: [-124.4, 32.5, -114.1, 42.0] },
    { k: "42", n: "Pennsylvania", a: "PA", b: [-80.5, 39.7, -74.7, 42.3] },
  ],
}));
writeFileSync(join(root, "snap/fixture/geo-index.counties.json"), JSON.stringify([
  { k: "06001", n: "Alameda County", s: "06", b: [-122.4, 37.4, -121.5, 37.9] },
]));
writeFileSync(join(root, "snap/fixture/people.json"), "[]");

const port = 8765;
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png" };
const fullBody = readFileSync(join(root, "snap/fixture/search/dex.json"));
const heldRes = [];
let fullOpen = false;
const server = http.createServer((req, res) => {
  const url = req.url.split("?")[0];
  if (url === "/snap/fixture/search/dex.json" && !fullOpen) { heldRes.push(res); return; }
  const file = join(root, url === "/" ? "index.html" : url);
  try {
    const body = readFileSync(file);
    res.writeHead(200, { "content-type": types[extname(file)] || "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404); res.end("no");
  }
});
await new Promise((r) => server.listen(port, "127.0.0.1", r));
const releaseFull = () => {
  fullOpen = true;
  for (const res of heldRes.splice(0)) {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(fullBody);
  }
};
const base = `http://127.0.0.1:${port}`;
const fail = (m) => { console.error("FAIL", m); server.close(); rmSync(root, { recursive: true, force: true }); process.exit(1); };
log("server up");

log("launching chrome");
const browser = await chromium.launch({ executablePath: process.env.CHROME || "/opt/google/chrome/chrome", headless: true });
log("chrome up");
const results = [];
const ok = (w, name, cond, info = "") => {
  results.push({ w, name, pass: !!cond });
  console.log(`${cond ? "PASS" : "FAIL"} ${w} ${name}${info ? " — " + info : ""}`);
};
// #gq sits on the bottom edge; Playwright's fill actionability times out there even when the box is on screen.
const setVal = (page, sel, text) => page.evaluate(({ sel, text }) => {
  const el = document.querySelector(sel);
  el.value = text;
  el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
}, { sel, text });
const key = (page, sel, name) => page.evaluate(({ sel, name }) => {
  document.querySelector(sel).dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true }));
}, { sel, name });

for (const w of [1280, 390]) {
  const h = w === 390 ? 844 : 800;
  fullOpen = false;
  log("page " + w);
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => log("pageerror " + e.message));
  log("goto " + w);
  await page.goto(base + "/", { waitUntil: "domcontentloaded", timeout: 15000 });
  log("dom " + w);
  await page.waitForSelector("body[data-ready='1']", { timeout: 15000 });
  log("ready " + w);

  log("open place");
  await page.locator("#gq").click({ force: true, timeout: 5000 });
  log("place open");
  await setVal(page, "#gq", "California");
  log("place typed");
  await page.waitForSelector("#geofs .mi", { timeout: 8000 });
  const place = await page.evaluate(() => {
    const mi = document.querySelector("#geofs .mi");
    const r = mi.getBoundingClientRect();
    const g = document.getElementById("geofs").getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + Math.min(r.height / 2, 20);
    const hit = document.elementFromPoint(x, y);
    return {
      text: mi.textContent || "",
      h: r.height, y: r.y, gh: g.height, vh: innerHeight,
      mapVis: getComputedStyle(document.getElementById("map")).visibility,
      hit: !!hit && !!hit.closest("#geofs .mi, #geofs"),
      sheetCovers: g.height > innerHeight * 0.75,
    };
  });
  ok(w, "place suggestions visible while typing", place.h > 20 && place.y >= 0 && place.y < h - 20 && /California/.test(place.text) && place.hit && !place.sheetCovers, JSON.stringify(place));
  ok(w, "place sheet does not hide the map", place.mapVis === "visible", place.mapVis);
  await key(page, "#gq", "Enter");
  await page.waitForFunction(() => {
    const m = /#s=([A-Za-z0-9_-]+)/.exec(location.hash);
    if (!m) return false;
    const s = JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/-/g, "+").replace(/_/g, "/")))));
    return s.gs === "06";
  }, null, { timeout: 8000 }).catch(() => null);
  const gs = await page.evaluate(() => {
    const m = /#s=([A-Za-z0-9_-]+)/.exec(location.hash);
    return m ? JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/-/g, "+").replace(/_/g, "/"))))).gs : "";
  });
  ok(w, "place Enter selects California", gs === "06", gs);

  // Dex search with California on, full index still held.
  log("open search");
  await page.locator("#bSearch").click({ timeout: 5000 });
  await page.waitForFunction(() => document.body.classList.contains("srchfs"));
  await setVal(page, "#q", "Harvard");
  const waitBox = await page.locator("#dexWait").boundingBox().catch(() => null);
  const waitText = await page.locator("#dexWait").textContent().catch(() => "");
  ok(w, "loading line while the index is still out", !!waitBox && waitBox.height > 8 && /Loading results/.test(waitText || ""), waitText || "missing");

  releaseFull();
  await page.waitForFunction(() => [...document.querySelectorAll("#list li")].some((li) => /Harvard University/.test(li.textContent || "")), null, { timeout: 8000 }).catch(() => null);
  const hit = await page.evaluate(() => {
    const li = [...document.querySelectorAll("#list li")].find((e) => /Harvard University/.test(e.textContent || ""));
    if (!li) return null;
    const r = li.getBoundingClientRect();
    const panel = getComputedStyle(document.getElementById("panel"));
    const names = [...document.querySelectorAll("#list .nm")].map((e) => e.textContent);
    return { y: r.y, h: r.height, w: r.width, disp: panel.display, names };
  });
  ok(w, "Harvard row visible under California", !!hit && hit.h > 20 && hit.y >= 0 && hit.y < h && hit.disp !== "none" && hit.names.includes("Harvard University") && !hit.names.includes("Yale University"), JSON.stringify(hit));
  const hash = await page.evaluate(() => {
    const m = /#s=([A-Za-z0-9_-]+)/.exec(location.hash);
    return m ? JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/-/g, "+").replace(/_/g, "/")))) ) : {};
  });
  ok(w, "hash records q and California", hash.q === "Harvard" && hash.gs === "06", JSON.stringify(hash));

  await key(page, "#q", "Enter");
  await page.waitForFunction(() => !document.body.classList.contains("srchfs") && !document.getElementById("profile").hidden, null, { timeout: 8000 }).catch(() => null);
  const prof = await page.evaluate(() => ({
    srch: document.body.classList.contains("srchfs"),
    hidden: document.getElementById("profile").hidden,
    text: document.getElementById("profile").innerText.slice(0, 180),
  }));
  ok(w, "Enter opens the Harvard result", !prof.srch && !prof.hidden && /Harvard|Q13371/.test(prof.text), JSON.stringify(prof));

  await page.evaluate(() => document.getElementById("back").click());
  await page.waitForFunction(() => document.getElementById("profile").hidden, null, { timeout: 8000 }).catch(() => null);
  const backState = await page.evaluate(() => ({ hidden: document.getElementById("profile").hidden, hash: location.hash, text: document.getElementById("profile").innerText.slice(0, 80) }));
  log("back " + JSON.stringify(backState));
  await page.waitForFunction(() => document.body.classList.contains("srchfs"), null, { timeout: 3000 }).catch(() => null);
  await page.evaluate(() => { if (!document.body.classList.contains("srchfs")) document.getElementById("bSearch").click(); });
  await page.waitForFunction(() => document.body.classList.contains("srchfs"), null, { timeout: 8000 });
  await setVal(page, "#q", "zzzz-no-such-place");
  await page.waitForFunction(() => /Nothing matches these filters\./.test(document.getElementById("listMore").textContent || ""), null, { timeout: 8000 }).catch(() => null);
  const empty = await page.evaluate(() => {
    const e = document.getElementById("listMore");
    const r = e.getBoundingClientRect();
    return { t: e.textContent, h: r.height, y: r.y, n: document.querySelectorAll("#list li").length };
  });
  ok(w, "empty state when nothing matches", empty.n === 0 && empty.h > 8 && /Nothing matches these filters\./.test(empty.t || ""), JSON.stringify(empty));

  await page.evaluate(() => document.getElementById("qx").click());
  await page.waitForFunction(() => document.querySelectorAll("#list li").length >= 2, null, { timeout: 8000 }).catch(() => null);
  const cleared = await page.evaluate(() => ({
    q: document.getElementById("q").value,
    n: document.querySelectorAll("#list li").length,
  }));
  ok(w, "clear removes the query and shows rows", cleared.q === "" && cleared.n >= 2, JSON.stringify(cleared));

  await key(page, "#q", "Escape");
  await page.waitForTimeout(100);
  const closed = await page.evaluate(() => ({
    srch: document.body.classList.contains("srchfs"),
    panel: getComputedStyle(document.getElementById("panel")).display,
    map: getComputedStyle(document.getElementById("map")).visibility,
  }));
  ok(w, "Escape closes search and shows the page", !closed.srch && closed.panel !== "none" && closed.map === "visible", JSON.stringify(closed));
  await page.close();
}

await browser.close();
server.close();
rmSync(root, { recursive: true, force: true });
const bad = results.filter((r) => !r.pass);
if (bad.length) {
  console.error(bad.map((b) => b.name + " @" + b.w).join("\n"));
  process.exit(1);
}
console.log("unisearch ok", results.length);
