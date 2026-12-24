// udx.051: Geo search timing (Chromium, 4x CPU throttle): keystroke -> menu painted. Postal warm (chunk cached), first
// uncached postal search (index + chunk over the wire, WARN only), and a non-postal place query. Local only.
import pw from "playwright";
const BASE = process.env.UDX_URL ?? "http://127.0.0.1:8910", RUNS = Number(process.env.RUNS ?? 5);
const b = await pw.chromium.launch(); const out = { warm: [], first: [], place: [], first_bytes: [] };
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
for (let i = 0; i < RUNS; i++) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await cdp.send("Network.enable"); await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
  let bytes = 0; cdp.on("Network.loadingFinished", (e) => { if (ids.has(e.requestId)) bytes += e.encodedDataLength; }); const ids = new Set();
  cdp.on("Network.requestWillBeSent", (e) => { if (/\/postal\//.test(e.request.url)) ids.add(e.requestId); });
  await p.goto(BASE + "/"); await p.waitForSelector("body[data-ready='1'][data-map='1'][data-geo='1']", { timeout: 60000 }); await p.waitForTimeout(1500);
  const t = (q, sel) => p.evaluate(([q, sel]) => new Promise((res) => { const i = document.getElementById("gq"); i.focus(); const t0 = performance.now(); i.value = q; i.dispatchEvent(new Event("input"));
    const chk = () => { if (document.querySelector(sel)) requestAnimationFrame(() => res(performance.now() - t0)); else setTimeout(chk, 2); }; chk(); }), [q, sel]);
  const PSEL = "#geoMenu .mi[data-k^='postal:']";
  out.first.push(await t("02139", PSEL)); out.first_bytes.push(bytes);
  for (const q of ["02139", "02138", "02140"]) { await t("", "#geoMenu"); out.warm.push(await t(q, PSEL)); }
  for (const q of ["montgomery", "cook", "york"]) { await t("", "#geoMenu"); out.place.push(await t(q, "#geoMenu .mi")); }
  await ctx.close();
}
await b.close();
const r = { geo_postal_warm_median_ms: med(out.warm), geo_place_median_ms: med(out.place), first_postal_search_median_ms: med(out.first), first_postal_bytes: med(out.first_bytes), raw: out };
console.log(JSON.stringify(r)); 
