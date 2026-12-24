// udx062 probe: deep link People + U.S. Senate; logs every list IntersectionObserver callback (entries' isIntersecting, rows before/after).
import { chromium } from "playwright";
const BASE = process.env.UDX_URL; const N = +(process.env.N ?? 16);
const hash = (o) => "#s=" + Buffer.from(JSON.stringify(o)).toString("base64url");
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(() => {
  const IO = window.IntersectionObserver; window.__io = [];
  window.IntersectionObserver = class extends IO { constructor(cb, o) { super((ents, obs) => {
    const isList = ents.some((e) => e.target.id === "listMore");
    const before = document.querySelectorAll("#list > li").length;
    cb(ents, obs);
    if (isList) window.__io.push({ t: Math.round(performance.now()), ents: ents.map((e) => e.isIntersecting), top: ents.map((e) => Math.round(e.boundingClientRect.top)), before, after: document.querySelectorAll("#list > li").length, wait: !!document.getElementById("peopleWait") });
  }, o); } };
});
const out = [];
for (let i = 0; i < N; i++) {
  const p = await ctx.newPage();
  await p.goto(BASE + "/" + hash({ view: "people", office: "us_senate" }));
  await p.waitForSelector("body[data-ready='1'][data-map='1']", { timeout: 40000 });
  await p.waitForTimeout(2500);
  const r = await p.evaluate(() => ({ n: document.querySelectorAll("#list > li").length, io: window.__io }));
  out.push(r.n); console.log(i, r.n, JSON.stringify(r.io)); await p.close();
}
console.log("SUMMARY", BASE, "n per load:", out.join(","), "page2 loads:", out.filter((n) => n > 120).length, "of", N);
await b.close();
