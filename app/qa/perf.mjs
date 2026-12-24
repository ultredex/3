// udx.027: performance budgets (PERF.md). Chromium only (CDP throttling). Local only: every non-loopback request is aborted.
// Budgets: qa/perf-budgets.json. Each metric is the median of UDX_PERF_RUNS (default 5) runs.
//   value > limit  -> FAIL (regression; the build fails)
//   value > target -> WARN "over target" (a known gap; FAIL only with UDX_PERF_STRICT=1)
// Env: UDX_URL (default http://127.0.0.1:8898), UDX_PERF_RUNS, UDX_PERF_OUT (JSON results path), UDX_PERF_LH=0 (skip Lighthouse),
//      UDX_PERF_ONLY=boot,cold,search,profile,panzoom,lh (subset), UDX_PERF_STRICT=1.
import * as pw from "playwright";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { gzipSync, brotliCompressSync, constants as Z } from "node:zlib";
import { dirname } from "node:path";

const BASE = process.env.UDX_URL ?? "http://127.0.0.1:8898";
const RUNS = Number(process.env.UDX_PERF_RUNS ?? 5);
const ONLY = (process.env.UDX_PERF_ONLY ?? "boot,cold,search,profile,panzoom,lh").split(",");
const STRICT = process.env.UDX_PERF_STRICT === "1";
const OUTP = process.env.UDX_PERF_OUT ?? "";
const CHROME = "/workspace/ms-playwright/chromium-1194/chrome-linux/chrome";
const LH_DIR = "/workspace/qa-tools/lighthouse/node_modules/lighthouse";
const BUDGETS = JSON.parse(readFileSync(new URL("./perf-budgets.json", import.meta.url), "utf8")).metrics;

// Mid-range phone on throttled 4G: Lighthouse's mobile profile (Moto G Power, 412x823 @1.75x) with DevTools "Slow 4G" as
// Lighthouse applies it when it throttles through DevTools (562.5 ms request latency, 1,474.56 Kbps down, 607.5 Kbps up), CPU 4x.
const NET = { offline: false, latency: 562.5, downloadThroughput: (1474.56 * 1024) / 8, uploadThroughput: (607.5 * 1024) / 8 };
const CPU = 4;
const PHONE = { viewport: { width: 412, height: 823 }, deviceScaleFactor: 1.75, isMobile: true, hasTouch: false,
  userAgent: "Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36" };

const isLocal = (u) => { try { const x = new URL(u); return ["127.0.0.1", "localhost"].includes(x.hostname) || /^(data|blob|about):/.test(x.protocol); } catch { return true; } };
const med = (a) => { const s = a.filter((x) => x != null && !Number.isNaN(x)).sort((x, y) => x - y); if (!s.length) return null; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))] : null; };
const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10);
const out = { url: BASE, runs: RUNS, at: new Date().toISOString(), profile: { net: NET, cpu: CPU, device: PHONE }, metrics: {}, samples: {} };
const log = (...a) => console.log(...a);

const browser = await pw.chromium.launch({ executablePath: process.env.UDX_PERF_HEADLESS_SHELL ? undefined : undefined });
async function newCtx(cacheOff) {
  const ctx = await browser.newContext({ ...PHONE });
  await ctx.route("**/*", (r) => (isLocal(r.request().url()) ? r.continue() : r.abort()));
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Network.enable");
  if (cacheOff) await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.send("Network.emulateNetworkConditions", NET);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return { ctx, page, cdp, errors };
}
// In-page probes, installed before any app script runs.
const PROBES = () => {
  const P = (window.__perf = { lt: [], fcp: null, lcp: null, ready: null, full: null, people: null });
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) P.lt.push([e.startTime, e.duration]); }).observe({ type: "longtask", buffered: true }); } catch {}
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.name === "first-contentful-paint") P.fcp = e.startTime; }).observe({ type: "paint", buffered: true }); } catch {}
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) P.lcp = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true }); } catch {}
  new MutationObserver(() => { if (P.ready == null && document.body?.dataset.ready === "1") P.ready = performance.now(); if (P.full == null && document.body?.dataset.full === "1") P.full = performance.now(); if (P.people == null && document.body?.dataset.people === "1") P.people = performance.now(); if (P.geo == null && document.body?.dataset.geo === "1") P.geo = performance.now(); })
    .observe(document, { attributes: true, subtree: true, attributeFilter: ["data-ready", "data-full", "data-people", "data-geo"] }); // udx.050: data-geo = full geo index (counties) loaded; // udx.034: data-full = full Dex index loaded; udx.049: data-people = people index loaded (before udx.049 people is a boot file, so people = ready)
};

// ---------------------------------------------------------------- 1. boot bytes (build output as served)
async function bootBytes() {
  const get = async (p) => Buffer.from(await (await fetch(BASE + p)).arrayBuffer());
  const html = (await get("/")).toString();
  const assets = [...html.matchAll(/<(?:script[^>]*src|link[^>]*rel="stylesheet"[^>]*href)="(\/[^"]+)"/g)].map((m) => m[1]);
  const cur = JSON.parse((await get("/current.json")).toString());
  const man = JSON.parse((await get(cur.manifest)).toString());
  const base = cur.manifest.replace(/[^/]+$/, "");
  // udx.049: people.json is boot only when index.html early-fetches it (udx.047/048); from udx.049 it loads after ready
  // dex072: current.json inlined in index.html (window.__udxCur) is no boot request, its bytes are in the html
  const data = [...(html.includes("window.__udxCur=") ? [] : ["/current.json"]), cur.manifest, ...Object.entries(man.files).filter(([k, f]) => k !== "people" || html.includes(base + f)).map(([k, f]) => {
    // udx.050: when index.html early-fetches the slim geo part, only that part is a boot file (counties load after ready)
    const slim = k === "geo_index" ? base + f.replace(/\.json$/, ".boot.json") : "";
    return slim && html.includes(slim) ? slim : base + f; })];
  const files = [["/", "html"], ...assets.map((a) => [a, a.endsWith(".css") ? "css" : "js"]), ...data.map((d) => [d, "data"])];
  const rows = [];
  for (const [p, kind] of files) {
    const b = await get(p);
    rows.push({ path: p, kind, raw: b.length, gzip: gzipSync(b, { level: 6 }).length,
      br: brotliCompressSync(b, { params: { [Z.BROTLI_PARAM_QUALITY]: 11, [Z.BROTLI_PARAM_SIZE_HINT]: b.length } }).length });
  }
  const sum = (k, f = () => true) => rows.filter(f).reduce((a, r) => a + r[k], 0);
  const by = (kind) => ({ raw: sum("raw", (r) => r.kind === kind), gzip: sum("gzip", (r) => r.kind === kind), br: sum("br", (r) => r.kind === kind) });
  // what the server actually sends (Content-Encoding) for each boot file
  const enc = {};
  for (const [p] of files) { const r = await fetch(BASE + p, { headers: { "Accept-Encoding": "br, gzip" } }); enc[p] = r.headers.get("content-encoding") ?? "identity"; await r.arrayBuffer(); }
  out.samples.boot_files = rows.map((r) => ({ ...r, served_encoding: enc[r.path] }));
  out.metrics.boot_gzip_kb = sum("gzip") / 1000;
  out.metrics.boot_br_kb = sum("br") / 1000;
  out.metrics.boot_raw_kb = sum("raw") / 1000;
  out.metrics.boot_js_gzip_kb = by("js").gzip / 1000;
  out.metrics.boot_css_gzip_kb = by("css").gzip / 1000;
  out.metrics.boot_data_gzip_kb = by("data").gzip / 1000;
  out.metrics.boot_served_compressed_files = Object.values(enc).filter((e) => e !== "identity").length;
  out.metrics.boot_files = rows.length;
}

// ---------------------------------------------------------------- 2. cold load (throttled, cache off)
async function coldOnce() {
  const { ctx, page, cdp, errors } = await newCtx(true);
  await page.addInitScript(PROBES);
  let wire = 0, req = 0, inflight = 0, lastNet = Date.now();
  cdp.on("Network.requestWillBeSent", () => { inflight++; lastNet = Date.now(); });
  cdp.on("Network.loadingFinished", (e) => { wire += e.encodedDataLength; req++; inflight = Math.max(0, inflight - 1); lastNet = Date.now(); });
  cdp.on("Network.loadingFailed", () => { inflight = Math.max(0, inflight - 1); lastNet = Date.now(); });
  await page.goto(BASE + "/", { waitUntil: "commit", timeout: 180000 });
  await page.waitForFunction(() => window.__perf?.ready != null, null, { timeout: 180000, polling: 100 });
  const wireAtReady = wire, reqAtReady = req;
  await page.waitForTimeout(3000); // quiet window: long tasks that start before ready+3 s count toward "interactive"
  // then wait for the network to go quiet (home map tiles), max 120 s
  const t0 = Date.now();
  while (Date.now() - t0 < 120000 && !(inflight === 0 && Date.now() - lastNet > 2000)) await page.waitForTimeout(250);
  const p = await page.evaluate(() => window.__perf);
  const res = await page.evaluate(() => { const r = performance.getEntriesByType("resource"); const t = r.filter((e) => /\.pmtiles/.test(e.name));
    return { settled: Math.max(0, ...r.map((e) => e.responseEnd)), tiles_b: t.reduce((a, e) => a + e.transferSize, 0), tiles_n: t.length,
      county_b: t.filter((e) => /county_/.test(e.name)).reduce((a, e) => a + e.transferSize, 0) }; });
  const lastLt = p.lt.filter(([s]) => s < p.ready + 3000).reduce((a, [s, d]) => Math.max(a, s + d), 0);
  const tbt = p.lt.filter(([s]) => s < p.ready).reduce((a, [, d]) => a + Math.max(0, d - 50), 0);
  await ctx.close();
  return { fcp: p.fcp, lcp: p.lcp, ready: p.ready, people: p.people ?? p.ready, people_after_ready: (p.people ?? p.ready) - p.ready, geo: p.geo ?? p.ready, full: p.full ?? p.ready, interactive: Math.max(p.ready, lastLt), tbt, longtasks: p.lt.length, max_lt: Math.max(0, ...p.lt.map(([, d]) => d)),
    wire_kb_ready: wireAtReady / 1000, req_ready: reqAtReady, wire_kb_total: wire / 1000, req_total: req, settled: res.settled,
    tiles_kb: res.tiles_b / 1000, tiles_n: res.tiles_n, county_tiles_kb: res.county_b / 1000, errors: errors.length };
}
async function cold() {
  const s = [];
  for (let i = 0; i < RUNS; i++) { const r = await coldOnce(); s.push(r); log(`  cold run ${i + 1}: fcp ${r1(r.fcp)} ready ${r1(r.ready)} interactive ${r1(r.interactive)} wire ${r1(r.wire_kb_ready)} KB; settled ${r1(r.settled)} total ${r1(r.wire_kb_total)} KB tiles ${r1(r.tiles_kb)} KB (county ${r1(r.county_tiles_kb)})`); }
  out.samples.cold = s;
  const m = (k) => med(s.map((x) => x[k]));
  Object.assign(out.metrics, { fcp_ms: m("fcp"), lcp_ms: m("lcp"), ready_ms: m("ready"), full_index_ms: m("full"), interactive_ms: m("interactive"), load_tbt_ms: m("tbt"),
    load_max_longtask_ms: m("max_lt"), boot_wire_kb: m("wire_kb_ready"), boot_requests: m("req_ready"), home_wire_kb: m("wire_kb_total"), home_requests: m("req_total"),
    home_settled_ms: m("settled"), people_ready_ms: m("people"), people_after_ready_ms: m("people_after_ready"), geo_full_ready_ms: m("geo"), home_tiles_kb: m("tiles_kb"), home_tile_requests: m("tiles_n"), home_county_tiles_kb: m("county_tiles_kb"), load_page_errors: m("errors") });
}

// ---------------------------------------------------------------- warm page helper
const OPEN_CTX = new Set(); // udx174 (UDX-038): contexts left open by a step that threw are closed before a retry
async function closeStale() { for (const c of OPEN_CTX) { try { await c.close(); } catch {} } OPEN_CTX.clear(); }
async function warmPage(hash = "") {
  const w = await newCtx(false); OPEN_CTX.add(w.ctx); w.ctx.on("close", () => OPEN_CTX.delete(w.ctx));
  await w.page.addInitScript(PROBES);
  await w.page.goto(BASE + "/" + hash, { waitUntil: "commit", timeout: 180000 });
  await w.page.waitForFunction(() => window.__perf?.ready != null, null, { timeout: 180000, polling: 100 });
  await w.page.waitForTimeout(1500);
  return w;
}
const hashOf = (o) => "#s=" + Buffer.from(JSON.stringify(o)).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

// ---------------------------------------------------------------- 3. search keystroke -> results (Dex search and Geo menu)
const QUERIES = ["phila", "starb", "washi", "montg", "hartf"];
const GEOQ = ["penn", "montg", "dona", "harr", "ontar"];
async function searchOnce() {
  const { ctx, page, errors } = await warmPage();
  const hook = (sel, target) => page.evaluate(([sel, target]) => {
    const inp = document.querySelector(sel), tgt = document.querySelector(target);
    window.__ks = []; let t0 = null;
    inp.addEventListener("keydown", (e) => { t0 = e.timeStamp; }, true);
    new MutationObserver(() => { if (t0 == null) return; const a = t0; t0 = null; const dom = performance.now() - a;
      requestAnimationFrame(() => setTimeout(() => window.__ks.push({ dom, paint: performance.now() - a }), 0)); })
      .observe(tgt, { childList: true, subtree: true, characterData: true });
  }, [sel, target]);
  const typeAll = async (sel, qs) => {
    for (const q of qs) {
      await page.click(sel); await page.keyboard.press("Control+A"); await page.keyboard.press("Backspace"); await page.waitForTimeout(400);
      await page.evaluate(() => { window.__ks.length = 0; });
      for (const ch of q) { await page.keyboard.press(ch); await page.waitForTimeout(450); }
      const ks = await page.evaluate(() => window.__ks.splice(0));
      all.push(...ks.map((k) => ({ ...k, q })));
    }
  };
  let all = [];
  // dex082h: open v3 srchfs before measuring #q keystrokes
  if (await page.locator("#bSearch").count()) {
    const open = await page.evaluate(() => document.body.classList.contains("srchfs"));
    if (!open) { await page.locator("#bSearch").click(); await page.waitForFunction(() => document.body.classList.contains("srchfs")); }
  }
  await hook("#q", "#list"); await typeAll("#q", QUERIES); const dex = all;
  await page.keyboard.press("Control+A"); await page.keyboard.press("Backspace"); await page.waitForTimeout(500);
  all = [];
  await page.evaluate(() => { window.__ks = []; });
  await hook("#gq", "#geoMenu"); await typeAll("#gq", GEOQ); const geo = all;
  const lt = await page.evaluate(() => window.__perf.lt.length);
  await ctx.close();
  return { dex, geo, errors: errors.length, lt };
}
async function search() {
  const runs = [];
  for (let i = 0; i < RUNS; i++) {
    const r = await searchOnce(); runs.push(r);
    log(`  search run ${i + 1}: dex keystrokes ${r.dex.length} median paint ${r1(med(r.dex.map((k) => k.paint)))} ms p95 ${r1(pct(r.dex.map((k) => k.paint), 95))}; geo ${r.geo.length} median ${r1(med(r.geo.map((k) => k.paint)))} ms`);
  }
  out.samples.search = runs.map((r) => ({ dex: r.dex, geo: r.geo }));
  out.metrics.search_keystroke_ms = med(runs.map((r) => med(r.dex.map((k) => k.paint))));
  out.metrics.search_keystroke_p95_ms = med(runs.map((r) => pct(r.dex.map((k) => k.paint), 95)));
  out.metrics.geo_keystroke_ms = med(runs.map((r) => med(r.geo.map((k) => k.paint))));
  out.metrics.geo_keystroke_p95_ms = med(runs.map((r) => pct(r.geo.map((k) => k.paint), 95)));
  out.metrics.search_keystrokes_measured = med(runs.map((r) => r.dex.length + r.geo.length));
}

// ---------------------------------------------------------------- 4. warm profile open (click -> profile rendered + map fitted)
async function profileOnce() {
  const { ctx, page, errors } = await warmPage();
  await page.evaluate(() => {
    window.__po = []; let t0 = null;
    document.addEventListener("pointerdown", (e) => { if (e.target.closest("#list li")) t0 = e.timeStamp; }, true);
    window.__poArm = () => { window.__fit = null; const tick = () => { const h = document.querySelector("#profile:not([hidden]) h1");
      if (t0 != null && h && window.__fit) { const a = t0; t0 = null; window.__po.push(performance.now() - a); return; } requestAnimationFrame(tick); }; requestAnimationFrame(tick); };
  });
  const samples = [];
  for (const view of ["dex", "people"]) {
    if (view === "people") { await page.click("#tPeople"); await page.waitForTimeout(800); }
    for (let i = 0; i < 5; i++) {
      for (const pass of ["cold", "warm"]) {
        await page.waitForSelector("#list li", { state: "visible" });
        await page.evaluate(() => window.__poArm());
        await page.locator("#list li").nth(i).click();
        await page.waitForFunction((n) => window.__po.length >= n, samples.length * 2 + (pass === "warm" ? 2 : 1), { timeout: 60000 });
        await page.waitForTimeout(300);
        await page.click("#back"); await page.waitForTimeout(600);
      }
      const po = await page.evaluate(() => window.__po);
      samples.push({ view, i, cold: po[po.length - 2], warm: po[po.length - 1] });
    }
  }
  await ctx.close();
  return { samples, errors: errors.length };
}
async function profile() {
  const runs = [];
  // udx170 (UDX-038): one stalled sample (60 s waitForFunction on a loaded box) no longer crashes the run: the run is retried once
  const once = async () => { try { return await profileOnce(); } catch (e) { log(`NOTE perf profile run timed out, retrying once: ${String(e?.message ?? e).split("\n")[0]}`); await closeStale(); return await profileOnce(); } };
  for (let i = 0; i < RUNS; i++) { const r = await once(); runs.push(r);
    log(`  profile run ${i + 1}: warm median ${r1(med(r.samples.map((s) => s.warm)))} ms max ${r1(Math.max(...r.samples.map((s) => s.warm)))}; first open median ${r1(med(r.samples.map((s) => s.cold)))} ms`); }
  out.samples.profile = runs.map((r) => r.samples);
  out.metrics.profile_warm_ms = med(runs.map((r) => med(r.samples.map((s) => s.warm))));
  out.metrics.profile_warm_max_ms = med(runs.map((r) => Math.max(...r.samples.map((s) => s.warm))));
  out.metrics.profile_first_open_ms = med(runs.map((r) => med(r.samples.map((s) => s.cold))));
}

// ---------------------------------------------------------------- 5. map pan/zoom frames (rAF sampling) + long tasks
async function panzoomOnce() {
  const { ctx, page, errors } = await warmPage(hashOf({ gs: "42" })); // PA picked: states + PA counties drawn
  await page.waitForTimeout(1500);
  if (process.env.UDX_PERF_ZIP) { // udx.052: pan/zoom with a postal boundary selected (e.g. UDX_PERF_ZIP=02139)
    const z = process.env.UDX_PERF_ZIP; await page.locator("#gq").click(); await page.locator("#gq").fill(z);
    await page.waitForSelector(`#geoMenu .mi[data-k^='postal:us:${z}']`, { timeout: 30000 }); await page.locator(`#geoMenu .mi[data-k^='postal:us:${z}']`).first().click();
    await page.waitForFunction((z) => document.body.dataset.pcshape === `postal:us:${z}`, z, { timeout: 30000 }); await page.waitForTimeout(1500);
  }
  const box = await page.evaluate(() => { const m = document.getElementById("map").getBoundingClientRect(); const p = document.getElementById("panel").getBoundingClientRect(); return { x: m.left + m.width / 2, y: Math.max(200, p.top / 2 + 60) }; });
  // idle reference (frame cadence with nothing happening)
  const idle = await page.evaluate(() => new Promise((res) => { const t = []; const f = (ts) => { t.push(ts); if (t.length < 61) requestAnimationFrame(f); else res((t[60] - t[0]) / 60); }; requestAnimationFrame(f); }));
  await page.evaluate(() => { window.__fr = []; window.__frOn = true; const f = (ts) => { window.__fr.push(ts); if (window.__frOn) requestAnimationFrame(f); }; requestAnimationFrame(f); window.__lt0 = window.__perf.lt.length; window.__t0 = performance.now(); });
  for (const [dx, dy] of [[-140, 0], [140, 0], [0, -90], [0, 90], [-100, -60], [100, 60]]) {
    await page.mouse.move(box.x, box.y); await page.mouse.down();
    for (let s = 1; s <= 20; s++) { await page.mouse.move(box.x + (dx * s) / 20, box.y + (dy * s) / 20); await page.waitForTimeout(16); }
    await page.mouse.up(); await page.waitForTimeout(350);
  }
  for (const d of [-240, -240, 240, 240, -240, 240]) { await page.mouse.move(box.x, box.y); await page.mouse.wheel(0, d); await page.waitForTimeout(700); }
  const r = await page.evaluate(() => { window.__frOn = false; const lt = window.__perf.lt.slice(window.__lt0).filter(([s]) => s >= window.__t0); return { fr: window.__fr, lt, dur: performance.now() - window.__t0 }; });
  await ctx.close();
  const iv = r.fr.slice(1).map((t, i) => t - r.fr[i]);
  return { idle_frame_ms: idle, frames: r.fr.length, dur: r.dur, fps: ((r.fr.length - 1) / (r.fr[r.fr.length - 1] - r.fr[0])) * 1000,
    p50: pct(iv, 50), p95: pct(iv, 95), max: Math.max(...iv), slow: iv.filter((x) => x > 1000 / 60 * 1.5).length / iv.length,
    lt_n: r.lt.length, lt_max: Math.max(0, ...r.lt.map(([, d]) => d)), lt_over50_total: r.lt.reduce((a, [, d]) => a + Math.max(0, d - 50), 0), errors: errors.length };
}
async function panzoom() {
  const runs = [];
  for (let i = 0; i < RUNS; i++) { const r = await panzoomOnce(); runs.push(r);
    log(`  panzoom run ${i + 1}: fps ${r1(r.fps)} p95 frame ${r1(r.p95)} ms max ${r1(r.max)} ms long tasks ${r.lt_n} (max ${r1(r.lt_max)} ms) idle frame ${r1(r.idle_frame_ms)} ms`); }
  out.samples.panzoom = runs;
  const m = (k) => med(runs.map((x) => x[k]));
  Object.assign(out.metrics, { panzoom_fps: m("fps"), panzoom_frame_p95_ms: m("p95"), panzoom_frame_max_ms: m("max"), panzoom_slow_frame_share: m("slow"),
    panzoom_longtasks: m("lt_n"), panzoom_longtask_max_ms: m("lt_max"), panzoom_idle_frame_ms: m("idle_frame_ms") });
}

// ---------------------------------------------------------------- 6. Lighthouse mobile (local Chromium, offline: every non-loopback host unresolvable)
async function lighthouse() {
  if (process.env.UDX_PERF_LH === "0") { log("SKIP lighthouse (UDX_PERF_LH=0)"); return; }
  if (!existsSync(LH_DIR)) { log(`SKIP lighthouse: not installed at ${LH_DIR}`); out.metrics.lighthouse_available = 0; return; }
  const { default: lh } = await import(LH_DIR + "/core/index.js");
  const cl = await import(LH_DIR + "/../chrome-launcher/dist/index.js");
  const runs = [];
  for (let i = 0; i < RUNS; i++) {
    const chrome = await cl.launch({ chromePath: CHROME, chromeFlags: ["--headless=new", "--no-sandbox", "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1"] });
    try {
      const r = await lh(BASE + "/", { port: chrome.port, output: "json", logLevel: "error", onlyCategories: ["performance"] }); // default config = mobile, simulated Slow 4G + 4x CPU
      const a = r.lhr.audits;
      const row = { score: r.lhr.categories.performance.score * 100, fcp: a["first-contentful-paint"].numericValue, lcp: a["largest-contentful-paint"].numericValue,
        tbt: a["total-blocking-time"].numericValue, si: a["speed-index"].numericValue, cls: a["cumulative-layout-shift"].numericValue, tti: a.interactive?.numericValue ?? null,
        bytes: a["total-byte-weight"].numericValue, version: r.lhr.lighthouseVersion, runtimeError: r.lhr.runtimeError?.code ?? null, warnings: r.lhr.runWarnings };
      runs.push(row);
      log(`  lighthouse run ${i + 1}: score ${row.score} fcp ${r1(row.fcp)} lcp ${r1(row.lcp)} tbt ${r1(row.tbt)} tti ${r1(row.tti)} bytes ${row.bytes}`);
      if (i === 0 && OUTP) writeFileSync(OUTP.replace(/\.json$/, "") + "-lighthouse-run1.json", JSON.stringify(r.lhr));
    } finally { await chrome.kill(); }
  }
  out.samples.lighthouse = runs;
  const m = (k) => med(runs.map((x) => x[k]));
  Object.assign(out.metrics, { lighthouse_available: 1, lh_score: m("score"), lh_fcp_ms: m("fcp"), lh_lcp_ms: m("lcp"), lh_tbt_ms: m("tbt"), lh_tti_ms: m("tti"), lh_si_ms: m("si"), lh_bytes_kb: m("bytes") / 1000 });
}

// ---------------------------------------------------------------- run + judge
const steps = { boot: bootBytes, cold, search, profile, panzoom, lh: lighthouse };
let crashed = 0; // udx174 (UDX-038): report a crashed step as FAIL and keep the other steps' numbers
for (const k of ONLY) { log(`== ${k}`); const t = Date.now();
  try { await steps[k](); } catch (e) { crashed++; log(`FAIL perf step ${k} crashed: ${String(e?.message ?? e).split("\n")[0]}`); await closeStale(); }
  log(`   (${((Date.now() - t) / 1000).toFixed(0)} s)`); }
await browser.close();

let fails = crashed;
for (const [name, b] of Object.entries(BUDGETS)) {
  const v = out.metrics[name];
  if (v == null) { if (ONLY.includes(b.step)) { log(`FAIL perf ${name} — not measured`); fails++; } continue; }
  const worse = (x, lim) => (b.dir === "min" ? x < lim : x > lim);
  const show = `${r1(v)} ${b.unit} (limit ${b.limit}, G target ${b.target ?? "n/a"})`;
  if (worse(v, b.limit)) { log(`FAIL perf ${name} = ${show} — regression`); fails++; }
  else if (b.target != null && worse(v, b.target)) { log(`${STRICT ? "FAIL" : "WARN"} perf ${name} = ${show} — over target (known gap)`); if (STRICT) fails++; }
  else log(`PASS perf ${name} = ${show}`);
}
for (const [k, v] of Object.entries(out.metrics)) if (!BUDGETS[k]) log(`INFO perf ${k} = ${typeof v === "number" ? r1(v) : v}`);
if (OUTP) { mkdirSync(dirname(OUTP), { recursive: true }); writeFileSync(OUTP, JSON.stringify(out, null, 1)); log(`results: ${OUTP}`); }
log(`perf ${fails ? "FAILED" : "OK"}: ${fails} failing budget(s)`);
process.exit(fails ? 1 : 0);
