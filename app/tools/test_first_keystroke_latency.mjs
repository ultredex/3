// dex300: first keystroke in #q stays under 60 ms.
// Latency is keydown -> requestAnimationFrame -> requestAnimationFrame.
// Desktop 1280x800 and mobile 390x844, real key events, port 8863.
import { createServer } from "node:http";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { chromium } from "../node_modules/playwright/index.mjs";
import { ensureLocalBoot } from "./minify_boot.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, "../public");
const app = readFileSync(join(pub, "app.js"), "utf8");
const html = readFileSync(join(pub, "index.html"), "utf8");
const PORT = Number(process.env.PORT || 8863);
const ORIGIN = "https://ultredex.ultredex.workers.dev";
const CHARS = ["s", "m", "c", "h", "w", "t", "a", "b", "n", "p", "k", "d"];
const LIMIT = 60;

await ensureLocalBoot();
assert.match(app, /Qo="dex300"/);
assert.match(html, /<!-- dex300 -->/);
assert.match(app, /let udxSeen=new Set\(J\.map\(b=>b\.i\)\);e\.here=e\.here\.filter\(a=>!udxSeen\.has\(a\.i\)\)/);
assert.equal(app.includes("e.here=e.here.filter(a=>!J.some(b=>b.i===a.i))"), false);
assert.match(app, /function udxToks\(t\)\{let g=Hn\(t\),m=te\.get\(g\)/);

function typeOf(file) {
  if (file.endsWith(".js")) return "text/javascript; charset=utf-8";
  if (file.endsWith(".css")) return "text/css; charset=utf-8";
  if (file.endsWith(".html")) return "text/html; charset=utf-8";
  if (file.endsWith(".json")) return "application/json";
  if (file.endsWith(".svg")) return "image/svg+xml";
  if (file.endsWith(".png")) return "image/png";
  if (file.endsWith(".webp")) return "image/webp";
  return "application/octet-stream";
}

function startServer() {
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://127.0.0.1");
      const path = decodeURIComponent(url.pathname);
      if (path.startsWith("/snap/") || path === "/valid-to.json") {
        const upstream = await fetch(ORIGIN + path + url.search);
        const buf = Buffer.from(await upstream.arrayBuffer());
        res.writeHead(upstream.status, {
          "content-type": upstream.headers.get("content-type") || "application/octet-stream",
          "cache-control": "no-cache",
        });
        res.end(buf);
        return;
      }
      const rel = path === "/" ? "index.html" : path.replace(/^\/+/, "");
      const file = normalize(join(pub, rel));
      if (!file.startsWith(pub) || !existsSync(file) || !statSync(file).isFile()) {
        res.writeHead(404);
        res.end("missing");
        return;
      }
      res.writeHead(200, { "content-type": typeOf(file), "cache-control": "no-cache" });
      if (file.endsWith(".js") || file.endsWith(".html") || file.endsWith(".css") || file.endsWith(".json")) res.end(readFileSync(file));
      else createReadStream(file).pipe(res);
    } catch (err) {
      res.writeHead(502);
      res.end(String(err && err.message || err));
    }
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(PORT, "127.0.0.1", () => resolve(server));
  });
}

async function measure(browser, width, height, mobile) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: mobile ? 2 : 1,
    isMobile: mobile,
    hasTouch: mobile,
  });
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.body && document.body.dataset.full === "1" && document.body.dataset.people === "1" && document.body.dataset.first === "1", null, { timeout: 30000 });
  await page.locator("#bSearch").click();
  await page.waitForFunction(() => document.body.classList.contains("srchfs") && document.activeElement && document.activeElement.id === "q", null, { timeout: 4000 });
  const rows = [];
  for (const ch of CHARS) {
    await page.evaluate(() => {
      const q = document.getElementById("q");
      q.focus();
      q.value = "";
      q.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "deleteContentBackward" }));
    });
    await page.waitForFunction(() => /23,629 entries/.test((document.getElementById("count") || {}).textContent || ""), null, { timeout: 8000 });
    await page.waitForTimeout(150);
    await page.evaluate((ch) => {
      const q = document.getElementById("q");
      q.focus();
      window.__ks = new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("keydown timeout " + ch)), 8000);
        q.addEventListener("keydown", function onKey(ev) {
          if (ev.key !== ch) return;
          q.removeEventListener("keydown", onKey);
          const t0 = performance.now();
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              clearTimeout(timer);
              resolve(performance.now() - t0);
            });
          });
        });
      });
    }, ch);
    await page.keyboard.type(ch);
    const ms = await page.evaluate(() => window.__ks);
    const q = await page.evaluate(() => document.getElementById("q").value);
    assert.equal(q, ch);
    rows.push({ ch, ms: Math.round(ms * 10) / 10 });
  }
  const brand = await page.evaluate(async () => {
    const q = document.getElementById("q");
    q.focus();
    q.value = "7-eleven";
    q.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: "7-eleven" }));
    const t0 = Date.now();
    while (Date.now() - t0 < 8000) {
      const row = [...document.querySelectorAll("#list li[data-id]")].find((li) => (li.querySelector(".nm") || {}).textContent === "7-Eleven Inc.");
      const img = row && row.querySelector("img");
      if (img && img.getAttribute("src")) {
        return { src: img.getAttribute("src"), broken: img.complete && img.naturalWidth === 0 };
      }
      await new Promise((r) => setTimeout(r, 40));
    }
    return null;
  });
  assert.ok(brand && brand.src, "7-Eleven Inc. did not inherit a child brand logo");
  assert.equal(brand.broken, false, "7-Eleven Inc. logo is broken");
  await context.close();
  return rows;
}

const server = await startServer();
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/opt/google/chrome/chrome",
  headless: true,
  args: ["--disable-gpu", "--no-first-run", "--disable-dev-shm-usage"],
});
try {
  const desktop = await measure(browser, 1280, 800, false);
  const mobile = await measure(browser, 390, 844, true);
  for (const [label, rows] of [["desktop", desktop], ["mobile", mobile]]) {
    for (const row of rows) assert.ok(row.ms < LIMIT, `${label} ${row.ch} first keystroke ${row.ms} ms`);
  }
  const fmt = (rows) => rows.map((r) => `${r.ch}:${r.ms}`).join(" ");
  console.log(`dex300 first keystroke: desktop ${fmt(desktop)}; mobile ${fmt(mobile)}; 7-Eleven Inc. logo ok`);
} finally {
  await browser.close();
  await new Promise((r) => server.close(r));
}
