// udx061 probe: deep link #s={view:people,gs:"42"} with the people file held 1.5 s (as bugs.mjs udx.049 part 3), Chromium 1280x800.
// Records ms to body[data-ready=1][data-map=1]; a load that is not ready after 40 s is reported as STUCK with page state.
import { chromium } from "playwright";
const BASE = process.env.UDX_URL; const N = +(process.env.N ?? 10);
const hash = (o) => "#s=" + Buffer.from(JSON.stringify(o)).toString("base64url");
const PEOPLE_RE = /\/search\/people\.[0-9a-f]+\.json$/;
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
const out = [];
for (let i = 0; i < N; i++) {
  const p = await ctx.newPage(); const t0 = Date.now();
  await p.route(PEOPLE_RE, async (r) => { await new Promise((z) => setTimeout(z, 1500)); await r.continue(); });
  await p.goto(BASE + "/" + hash({ view: "people", gs: "42" }));
  try { await p.waitForSelector("body[data-ready='1'][data-map='1']", { timeout: 40000 }); out.push(Date.now() - t0); console.log(i, "ready ms", Date.now() - t0); }
  catch { const st = await p.evaluate(() => ({ ds: { ...document.body.dataset }, count: document.querySelector("#count")?.textContent, n: document.querySelectorAll("#list > li").length })).catch((e) => String(e)); out.push("STUCK"); console.log(i, "STUCK", JSON.stringify(st)); }
  await p.close();
}
console.log("SUMMARY", BASE, out.join(","), "stuck:", out.filter((x) => x === "STUCK").length, "of", N);
await b.close();
