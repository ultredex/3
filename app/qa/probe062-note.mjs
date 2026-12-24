// udx062 probe: home load; records every text of #ptsNote (and the list head) over time until 4 s after ready.
import { chromium } from "playwright";
const BASE = process.env.UDX_URL; const N = +(process.env.N ?? 8);
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(() => {
  window.__notes = []; let last = null;
  const rec = () => { const el = document.getElementById("ptsNote"); const t = el ? el.textContent : null; if (t !== last) { last = t; window.__notes.push({ t: Math.round(performance.now()), note: t, full: document.body?.dataset.full ?? "", map: document.body?.dataset.map ?? "", mode: document.body?.dataset.ptsMode ?? "" }); } };
  new MutationObserver(rec).observe(document, { subtree: true, childList: true, characterData: true });
});
let bad = 0;
for (let i = 0; i < N; i++) {
  const p = await ctx.newPage();
  await p.goto(BASE + "/");
  await p.waitForSelector("body[data-ready='1'][data-map='1']", { timeout: 40000 });
  await p.waitForTimeout(4000);
  const r = await p.evaluate(() => window.__notes);
  const no = r.some((x) => /no locations/.test(x.note ?? ""));
  if (no) bad++;
  console.log(i, no ? "NO-LOC" : "ok", JSON.stringify(r));
  await p.close();
}
console.log("SUMMARY", BASE, "loads showing 'no locations':", bad, "of", N);
await b.close();
