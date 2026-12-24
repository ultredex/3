// udx.003 helper: 390x844 layout screenshots + map-strip measurement (before/after). Local only.
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
const BASE = process.env.UDX_URL ?? "http://127.0.0.1:8890";
const TAG = process.argv[2] ?? "after";
const OUT = new URL(`../screenshots/${process.env.UDX_SHOTS ?? "udx003"}/`, import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const h = (o) => BASE + "/#s=" + Buffer.from(JSON.stringify(o)).toString("base64url");
const strip = () => page.evaluate(() => {
  const top = Math.max(...[...document.querySelectorAll(".v2bar")].filter((e) => e.getBoundingClientRect().top < 300).map((e) => e.getBoundingClientRect().bottom));
  const pan = document.getElementById("panel").getBoundingClientRect();
  return { mapTop: Math.round(top), sheetTop: Math.round(pan.top), strip: Math.round(pan.top - top), pct: +((pan.top - top) / innerHeight * 100).toFixed(1), sheet: Math.round(pan.height) };
});
const out = {};
for (const [name, st] of [["list-us", {}], ["list-pa", { gs: "42" }], ["profile-tx", { open: "state:48" }], ["profile-pittsburgh", { open: "muni:place:4261000" }], ["profile-person", { view: "people", open: "bioguide:F000466" }]]) {
  await page.goto("about:blank");
  await page.goto(h(st), { waitUntil: "networkidle" });
  await page.waitForSelector("body[data-ready='1']");
  await page.waitForTimeout(1200);
  out[name] = await strip();
  await page.screenshot({ path: `${OUT}${TAG}-${name}-390.png` });
}
await page.click("#dexBtn"); await page.waitForTimeout(300);
await page.screenshot({ path: `${OUT}${TAG}-menu-open-390.png` });
writeFileSync(`${OUT}${TAG}-strip.json`, JSON.stringify(out, null, 1));
console.log(TAG, JSON.stringify(out));
await b.close();
