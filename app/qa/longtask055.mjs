// udx.055: main-thread long tasks at CPU 4x (Chromium, 1280x800 desktop so the map draws). Local only.
// Usage: node qa/longtask055.mjs http://127.0.0.1:8913 http://127.0.0.1:8914
import * as pw from "playwright";
const URLS = process.argv.slice(2);
const hash = (o) => "#s=" + Buffer.from(JSON.stringify(o)).toString("base64url");
const CASES = [
  ["7-Eleven profile (54,175 pts)", { open: "wikidata:Q259340" }],
  ["Starbucks profile (34,980 pts)", { open: "wikidata:Q37158" }],
  ["home default (national)", null],
  ["search 7-eleven (national)", { q: "7-eleven" }],
  ["Texas, all rows", { gs: "48" }],
  ["California, all rows", { gs: "06" }],
  ["Pennsylvania, all rows", { gs: "42" }],
  ["Philadelphia County, all rows", { gs: "42", gc: "42101" }],
  ["PA-03, all rows", { gs: "42", gd: "4203" }],
  ["WY-AL, all rows", { gs: "56", gd: "5600" }],
];
const SKIP_8913 = new Set(["PA-03, all rows", "WY-AL, all rows"]); // 8913 has no district filter
const b = await pw.chromium.launch();
const res = [];
for (const base of URLS) for (const [name, st] of CASES) {
  if (base.endsWith(":8913") && SKIP_8913.has(name)) continue;
  const runs = [];
  for (let k = 0; k < 3; k++) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.route("**/*", (r) => (/^https?:\/\/(127\.0\.0\.1|localhost)/.test(r.request().url()) ? r.continue() : r.abort()));
    await ctx.addInitScript(() => { window.__lt = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push(e.duration); }).observe({ type: "longtask", buffered: true }); });
    const p = await ctx.newPage();
    const cdp = await ctx.newCDPSession(p); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    let bytes = 0; await cdp.send("Network.enable"); cdp.on("Network.loadingFinished", (e) => { bytes += e.encodedDataLength; });
    const t0 = Date.now();
    await p.goto(base + "/" + (st ? hash(st) : ""));
    await p.waitForSelector("body[data-ready='1'][data-map='1']", { timeout: 60000 });
    const tr = Date.now() - t0;
    await p.waitForTimeout(4000);
    const lt = await p.evaluate(() => window.__lt);
    runs.push({ kb: Math.round(bytes / 102.4) / 10, ready: tr, max: Math.round(Math.max(0, ...lt)), sum: Math.round(lt.reduce((a, c) => a + c, 0)), n: lt.length, over100: lt.filter((d) => d > 100).length });
    await ctx.close();
  }
  const med = (f) => runs.map(f).sort((a, c) => a - c)[1];
  const r = { base, name, kb: med((x) => x.kb), maxLong: med((x) => x.max), sumLong: med((x) => x.sum), over100: med((x) => x.over100), readyMs: med((x) => x.ready) };
  res.push(r); console.log(JSON.stringify(r));
}
await b.close();
