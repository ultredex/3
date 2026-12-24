// udx061 probe: deep link #s={view:people,office:us_senate} at 1280x(H), Chromium; does the list render a 2nd page (240 rows) by itself?
import { chromium } from "playwright";
const BASE = process.env.UDX_URL; const N = +(process.env.N ?? 8);
const hash = (o) => "#s=" + Buffer.from(JSON.stringify(o)).toString("base64url");
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: +(process.env.H ?? 800) } });
const out = [];
for (let i = 0; i < N; i++) {
  const p = await ctx.newPage();
  await p.goto(BASE + "/" + hash({ view: "people", office: "us_senate" }));
  await p.waitForSelector("body[data-ready='1'][data-map='1']", { timeout: 40000 });
  await p.waitForTimeout(2500);
  const r = await p.evaluate(() => ({ n: document.querySelectorAll("#list > li").length, more: document.querySelector("#listMore")?.textContent, top: document.querySelector("#panel")?.scrollTop }));
  out.push(r.n); console.log(i, JSON.stringify(r)); await p.close();
}
console.log("SUMMARY", BASE, "n per load:", out.join(","), "page2 loads:", out.filter((n) => n > 120).length, "of", N);
await b.close();
