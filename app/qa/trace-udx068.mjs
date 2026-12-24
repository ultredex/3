// udx068: copy of app-fix24/qa/trace-udx067x.mjs; only change: the result line ends with the tile canvas pool counters (pool hits/new, 0/0 on builds without a pool). Was: copy of trace-panzoom059.mjs with extra trace categories (toplevel, cc, gpu, viz, timeline.frame) for long-task attribution; UDX_URL, out dir argv[2]. Local only.
// udx.059 copy of trace-panzoom.mjs (udx.039) + experiments ptsdpr1, nopts, nooutline, UDX_NOTRACE=1, UDX_RUNS.
// udx.039: Chromium trace + CPU profile of perf.mjs's pan/zoom measure (same phone, throttling, gestures). Local only.
// Usage: UDX_URL=http://127.0.0.1:8905 node trace-panzoom.mjs <outdir>
import * as pw from "playwright";
import { writeFileSync, mkdirSync } from "node:fs";
const BASE = process.env.UDX_URL ?? "http://127.0.0.1:8905";
const OUT = process.argv[2] ?? "/tmp/udx039-trace"; mkdirSync(OUT, { recursive: true });
const NET = { offline: false, latency: 562.5, downloadThroughput: (1474.56 * 1024) / 8, uploadThroughput: (607.5 * 1024) / 8 };
const PHONE = { viewport: { width: 412, height: 823 }, deviceScaleFactor: 1.75, isMobile: true, hasTouch: false,
  userAgent: "Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36" };
const isLocal = (u) => { try { const x = new URL(u); return ["127.0.0.1", "localhost"].includes(x.hostname) || /^(data|blob|about):/.test(x.protocol); } catch { return true; } };
const hashOf = (o) => "#s=" + Buffer.from(JSON.stringify(o)).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const browser = await pw.chromium.launch();
const LAYERS = [];
const ctx = await browser.newContext({ ...PHONE });
await ctx.route("**/*", (r) => (isLocal(r.request().url()) ? r.continue() : r.abort()));
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await cdp.send("Network.enable");
await cdp.send("Network.emulateNetworkConditions", NET);
await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
await page.addInitScript(() => { const P = (window.__perf = { lt: [] }); new PerformanceObserver((l) => { for (const e of l.getEntries()) P.lt.push([e.startTime, e.duration]); }).observe({ type: "longtask", buffered: true });
  new MutationObserver(() => { if (P.ready == null && document.body?.dataset.ready === "1") P.ready = performance.now(); }).observe(document, { attributes: true, subtree: true, attributeFilter: ["data-ready"] }); });
if ((process.env.UDX_EXP ?? "").includes("ptsdpr1")) await page.addInitScript(() => { Object.defineProperty(window, "devicePixelRatio", { get: () => 1 }); });
if (process.env.UDX_DPR) await page.addInitScript((d) => { window.__udxDpr = d; }, Number(process.env.UDX_DPR));
if ((process.env.UDX_EXP ?? "").includes("nofadeinit")) await page.addInitScript(() => { window.__udxNoFade = 1; });
await page.goto(BASE + "/" + hashOf({ gs: "42" }), { waitUntil: "commit", timeout: 180000 });
await page.waitForFunction(() => window.__perf?.ready != null, null, { timeout: 180000, polling: 100 });
await page.waitForTimeout(3000);
const EXP = process.env.UDX_EXP ?? "";
if (EXP) { await page.evaluate((exp) => { const css = (t) => { const s = document.createElement("style"); s.textContent = t; document.head.appendChild(s); };
  for (const e of exp.split(",")) {
    if (e === "noblur") css("*{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}");
    if (e === "nopanel") css("#panel{display:none!important}");
    if (e === "nowc") css(".leaflet-tile,.leaflet-zoom-animated{will-change:auto!important}");
    if (e === "nofade") { const m = window.__map; m._fadeAnimated = false; m.getContainer().classList.remove("leaflet-fade-anim"); }
    if (e === "noptspath") { const m = window.__map; m.eachLayer((l) => { if (!(l instanceof L.GridLayer) && !(l instanceof L.TileLayer)) { try { if (l._renderer || l.options?.renderer || l instanceof L.Path || l instanceof L.Renderer) m.removeLayer(l); } catch {} } }); }
    if (e === "nocounty") { const m = window.__map; let n = 0; m.eachLayer((l) => { if (l instanceof L.GridLayer && l.options.zIndex === 2) { m.removeLayer(l); n++; } }); }
    if (e === "nopts") css(".udx-pts{display:none!important}");
    if (e === "nooutline") { const m = window.__map; m.eachLayer((l) => { if (l instanceof L.GridLayer && l.options.zIndex === 3) m.removeLayer(l); }); }
    if (e === "noshadow") css("*{box-shadow:none!important}");
  } }, EXP); await page.waitForTimeout(1500); }
const box = await page.evaluate(() => { const m = document.getElementById("map").getBoundingClientRect(); const p = document.getElementById("panel").getBoundingClientRect(); return { x: m.left + m.width / 2, y: Math.max(200, p.top / 2 + 60) }; });
await cdp.send("Profiler.enable"); await cdp.send("Profiler.setSamplingInterval", { interval: 200 }); await cdp.send("Profiler.start");
const TR = process.env.UDX_NOTRACE !== "1";
if (TR) await browser.startTracing(page, { categories: ["devtools.timeline", "disabled-by-default-devtools.timeline", "disabled-by-default-devtools.timeline.frame", "v8.execute", "v8", "blink.user_timing", "loading", "latencyInfo", "toplevel", "cc", "gpu", "viz", "benchmark", "blink", "disabled-by-default-cc.debug", "disabled-by-default-skia", "disabled-by-default-gpu.service", "blink.canvas", "disabled-by-default-blink.canvas"] });
await page.evaluate(() => { window.__fr = []; window.__frOn = true; const f = (ts) => { window.__fr.push(ts); if (window.__frOn) requestAnimationFrame(f); }; requestAnimationFrame(f); window.__lt0 = window.__perf.lt.length; window.__t0 = performance.now(); });
for (const [dx, dy] of [[-140, 0], [140, 0], [0, -90], [0, 90], [-100, -60], [100, 60]]) {
  await page.mouse.move(box.x, box.y); await page.mouse.down();
  for (let s = 1; s <= 20; s++) { await page.mouse.move(box.x + (dx * s) / 20, box.y + (dy * s) / 20); await page.waitForTimeout(16); }
  await page.mouse.up(); await page.waitForTimeout(350);
}
for (const d of [-240, -240, 240, 240, -240, 240]) { await page.mouse.move(box.x, box.y); await page.mouse.wheel(0, d); await page.waitForTimeout(700); }
const r = await page.evaluate(() => { window.__frOn = false; return { fr: window.__fr, lt: window.__perf.lt.slice(window.__lt0).filter(([s]) => s >= window.__t0) }; });
const trace = TR ? await browser.stopTracing() : null;
const { profile } = await cdp.send("Profiler.stop");
if (trace) writeFileSync(OUT + "/trace.json", trace); writeFileSync(OUT + "/cpu.cpuprofile", JSON.stringify(profile));
const fps = ((r.fr.length - 1) / (r.fr.at(-1) - r.fr[0])) * 1000;
writeFileSync(OUT + "/run.json", JSON.stringify({ fps, lt: r.lt }, null, 1));
console.log("fps", fps.toFixed(1), "longtasks", r.lt.length, "max", Math.max(0, ...r.lt.map((x) => x[1])).toFixed(0), "lt_total", r.lt.reduce((a, x) => a + x[1], 0).toFixed(0), "canvases", await page.evaluate(() => document.querySelectorAll("#map canvas").length), "pool", await page.evaluate(() => `${window.__udxPoolHits || 0}/${window.__udxPoolMiss || 0}`));
await browser.close();
