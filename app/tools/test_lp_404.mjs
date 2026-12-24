// dex181: a missing list-points pack is fetched once and logged once.
// Pennsylvania (42) and New Jersey (34) 404. The state's own pack is loaded
// on the default map, then Dots pans and zooms ask for those packs again.
import { spawn } from "node:child_process";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { injectHooks } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, "../public");
const ORIGIN = process.env.UDX_ORIGIN || "https://ultredex.ultredex.workers.dev";
const CHROME = process.env.CHROME || "/opt/google/chrome/chrome";
const MISS = /\/lp\/[^/]+\/s(?:34|42)\.json$/;

const app = readFileSync(join(pub, "app.js"), "utf8");
const html = readFileSync(join(pub, "index.html"), "utf8");
assert.match(app, /Qo="dex300"/);
assert.match(html, /<!-- dex300 -->/);
assert.match(app, /Wt\.miss/);
assert.match(app, /startsWith\("404"\)/);

const hits = [];
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://127.0.0.1");
    const path = decodeURIComponent(url.pathname);
    if (MISS.test(path)) {
      hits.push(path);
      res.writeHead(404, { "content-type": "text/plain", "cache-control": "no-cache" });
      res.end("missing");
      return;
    }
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
    const type = file.endsWith(".js") ? "text/javascript; charset=utf-8"
      : file.endsWith(".css") ? "text/css; charset=utf-8"
      : file.endsWith(".html") ? "text/html; charset=utf-8"
      : "application/octet-stream";
    res.writeHead(200, { "content-type": type, "cache-control": "no-cache" });
    if (file.endsWith(".js") || file.endsWith(".html") || file.endsWith(".css")) {
      const text = readFileSync(file, "utf8");
      res.end(file.endsWith(".js") && text.includes('Qo="dex300"') ? injectHooks(text) : text);
    } else createReadStream(file).pipe(res);
  } catch (err) {
    res.writeHead(502);
    res.end(String(err && err.message || err));
  }
});
const port = await new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server.address().port)));
const dir = `/tmp/udx-lp-404-${port}`;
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
const cons = [];
browser.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && waiters.has(msg.id)) { waiters.get(msg.id)(msg); waiters.delete(msg.id); }
  if (msg.method === "Runtime.consoleAPICalled") {
    const args = (msg.params.args || []).map((a) => a.value ?? a.description ?? "").join(" ");
    cons.push(args);
  }
};
function call(method, params, sessionId) {
  const id = ++seq;
  browser.send(JSON.stringify({ id, method, params, sessionId }));
  return new Promise((resolve) => waiters.set(id, resolve));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  const targets = await call("Target.getTargets");
  let page = (targets.result?.targetInfos || []).find((t) => t.type === "page");
  if (!page) page = { targetId: (await call("Target.createTarget", { url: "about:blank" })).result.targetId };
  const sid = (await call("Target.attachToTarget", { targetId: page.targetId, flatten: true })).result.sessionId;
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
  await evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { if (document.body && document.body.dataset.map === "1" && document.body.dataset.full === "1" && window.__map && window.__pts) { clearInterval(t); res(1); } else if (Date.now() - t0 > 40000) { clearInterval(t); rej(new Error("ready timeout")); } }, 40); })`);
  assert.equal(await evaluate(`document.title`), "Ultredex");

  await evaluate(`__udxEt("42")`);
  await evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { const c = document.getElementById("crumbs")?.textContent || ""; if (c.includes("Pennsylvania")) { clearInterval(t); res(1); } else if (Date.now() - t0 > 15000) { clearInterval(t); rej(new Error("Pennsylvania timeout " + c)); } }, 40); })`);
  await evaluate(`(() => { window.__map.panBy([70, -30], { animate: false }); window.__map.setZoom(window.__map.getZoom() + 1, { animate: false }); })()`);
  await sleep(400);
  await evaluate(`(() => { window.__map.panBy([-50, 24], { animate: false }); window.__map.setZoom(Math.max(2, window.__map.getZoom() - 1), { animate: false }); })()`);
  await sleep(1200);

  await evaluate(`__udxEt("us")`);
  await evaluate(`__udxSetParent("wikidata:Q37158")`);
  await sleep(300);
  await evaluate(`(() => { document.getElementById("dexLyrBtn").click(); document.querySelector('#dexLyr .opt[data-ly="dots"]').click(); })()`);
  const national = await evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { const d = window.__dexDots; const painted = window.__pts && window.__pts.stat().painted; if (window.__dexLayer === "dots" && d && d.n > 0 && painted > 0) { clearInterval(t); res({ n: d.n, painted }); } else if (Date.now() - t0 > 25000) { clearInterval(t); rej(new Error("national dots timeout " + JSON.stringify({ layer: window.__dexLayer, d, painted }))); } }, 40); })`);
  assert.ok(national.painted > 0, "Dots still paints packs that exist");
  await evaluate(`(() => { window.__map.panBy([180, -70], { animate: false }); window.__map.setZoom(window.__map.getZoom() + 1, { animate: false }); })()`);
  await sleep(500);
  await evaluate(`(() => { window.__map.panBy([-220, 90], { animate: false }); window.__map.setZoom(Math.max(2, window.__map.getZoom() - 1), { animate: false }); })()`);
  await sleep(700);
  await evaluate(`(() => { document.getElementById("dexLyrBtn").click(); })()`);
  await evaluate(`__udxEt("42")`);
  await sleep(400);
  await evaluate(`(() => { window.__map.panBy([40, -16], { animate: false }); window.__map.setZoom(window.__map.getZoom() + 1, { animate: false }); })()`);
  await sleep(800);

  const counts = new Map();
  for (const path of hits) counts.set(path, (counts.get(path) || 0) + 1);
  const lp404 = cons.filter((line) => /lp:\s*404/.test(line));
  for (const [path, n] of counts) assert.ok(n <= 1, `${path} requested ${n} times`);
  assert.ok(counts.size >= 1, "a missing pack was requested");
  assert.ok(lp404.length <= counts.size, `lp: 404 messages ${lp404.length} for ${counts.size} missing packs\n${lp404.slice(0, 8).join("\n")}`);
  assert.equal(await evaluate(`window.__dexLayer`), "dots");
  const back = await evaluate(`document.getElementById("crumbs")?.textContent || ""`);
  assert.match(back, /Pennsylvania/);
  console.log(`dex279 lp 404: ${counts.size} missing packs, ${[...counts.values()].reduce((a, n) => a + n, 0)} requests, ${lp404.length} console lines, national painted ${national.painted}`);
} finally {
  try { browser.close(); } catch {}
  chrome.kill("SIGKILL");
  await new Promise((done) => server.close(done));
}
