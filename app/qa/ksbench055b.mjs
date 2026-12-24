// udx.055: keystroke paint A/B bench (perf.mjs method, phone + CPU 4x, no network throttle). Local only.
// Usage: node qa/ksbench055.mjs <settleMs> <variant:url|hide> ...
import * as pw from "playwright";
const SETTLE = +process.argv[2];
const VARS = process.argv.slice(3);
const QUERIES = ["phila", "starb", "washi", "montg", "hartf"], GEOQ = ["penn", "montg", "dona", "harr", "ontar"];
const med = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const b = await pw.chromium.launch();
for (let round = 0; round < +(process.env.ROUNDS||3); round++) for (const v of VARS) {
  const [url, mode] = v.split("|");
  const ctx = await b.newContext({ viewport: { width: 412, height: 823 }, deviceScaleFactor: 1.75, isMobile: true });
  await ctx.route("**/*", (r) => (/^https?:\/\/(127\.0\.0\.1|localhost)/.test(r.request().url()) ? r.continue() : r.abort()));
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.goto(url + "/"); await page.waitForSelector("body[data-ready='1']", { timeout: 60000 });
  await page.waitForTimeout(SETTLE);
  const CSS = { hide: ".udx-pts{display:none!important}", hl: ".udx-pts + .udx-pts{display:none!important}", wc: ".udx-pts{will-change:transform}", ct: "#map{contain:strict}" }; if (CSS[mode]) await page.addStyleTag({ content: CSS[mode] });
  const res = {};
  for (const [sel, tgt, qs] of [["#q", "#list", QUERIES], ["#gq", "#geoMenu", GEOQ]]) {
    await page.evaluate(([sel, target]) => { const inp = document.querySelector(sel), tg = document.querySelector(target); window.__ks = []; let t0 = null;
      inp.addEventListener("keydown", (e) => { t0 = e.timeStamp; }, true);
      new MutationObserver(() => { if (t0 == null) return; const a = t0; t0 = null; requestAnimationFrame(() => setTimeout(() => window.__ks.push(performance.now() - a), 0)); }).observe(tg, { childList: true, subtree: true, characterData: true }); }, [sel, tgt]);
    const all = [];
    for (const q of qs) { await page.click(sel); await page.keyboard.press("Control+A"); await page.keyboard.press("Backspace"); await page.waitForTimeout(400); await page.evaluate(() => { window.__ks.length = 0; });
      for (const ch of q) { await page.keyboard.press(ch); await page.waitForTimeout(450); } all.push(...(await page.evaluate(() => window.__ks.splice(0)))); }
    res[sel] = Math.round(med(all) * 10) / 10;
    await page.keyboard.press("Control+A"); await page.keyboard.press("Backspace"); await page.waitForTimeout(500);
  }
  console.log(JSON.stringify({ round, v, settle: SETTLE, dex: res["#q"], geo: res["#gq"] }));
  await ctx.close();
}
await b.close();
