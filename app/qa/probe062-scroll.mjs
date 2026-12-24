// udx062 probe: scrolling still loads the next pages (People + U.S. Senate deep link, and the Dex home), at 1280 and 390.
import { chromium } from "playwright";
const BASE = process.env.UDX_URL;
const hash = (o) => "#s=" + Buffer.from(JSON.stringify(o)).toString("base64url");
const b = await chromium.launch(); let bad = 0;
for (const [w, h] of [[1280, 800], [390, 844]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } });
  for (const [name, path] of [["people-senate", "/" + hash({ view: "people", office: "us_senate" })], ["dex-home", "/"]]) {
    const p = await ctx.newPage(); await p.goto(BASE + path);
    await p.waitForSelector("body[data-ready='1'][data-map='1']", { timeout: 40000 }); await p.waitForTimeout(1500);
    const n = [await p.evaluate(() => document.querySelectorAll("#list > li").length)];
    for (let k = 0; k < 2; k++) {
      await p.evaluate(() => { const el = document.getElementById("listMore"); el.scrollIntoView({ block: "end" }); });
      await p.waitForTimeout(1200);
      n.push(await p.evaluate(() => document.querySelectorAll("#list > li").length));
    }
    const ok = n[0] === 120 && n[1] === 240 && n[2] === 360; if (!ok) bad++;
    console.log(ok ? "PASS" : "FAIL", w, name, "rows after load, scroll 1, scroll 2:", n.join(", "), "| more:", await p.evaluate(() => document.getElementById("listMore").textContent));
    await p.close();
  }
  await ctx.close();
}
console.log("SUMMARY", BASE, "fails", bad); await b.close();
