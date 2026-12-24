// dex089: global search spot check (~40 well-known entities of every kind) + profile opens. Usage: UDX_URL=... UDX_ENGINE=chromium|webkit [UDX_W=1280,390] node search089.mjs
import { chromium, webkit } from "playwright";
const URL0 = process.env.UDX_URL, ENG = process.env.UDX_ENGINE || "chromium", SH = process.env.UDX_SHOTS;
const WS = (process.env.UDX_W || "1280,390").split(",").map(Number);
const br = await (ENG === "webkit" ? webkit : chromium).launch({ headless: true });
const res = []; const ok = (w, n, c, i = "") => { res.push(!!c); console.log(`${c ? "PASS" : "FAIL"} ${ENG} ${w} ${n}${i ? " — " + i : ""}`); };
// [query, regex for row 1 (name · sub), topN (default 1)]
const Q = [
  ["Boston", /^Boston city .*Suffolk County, MA/], ["New York City", /^New York city/], ["Chicago", /^Chicago city .*Cook/], ["Los Angeles", /^Los Angeles city/],
  ["Seattle", /^Seattle city/], ["Houston", /^Houston city/], ["Phoenix", /^Phoenix city .*AZ/], ["San Francisco", /^San Francisco city/], ["Denver", /^Denver city/],
  ["Miami", /^Miami city .*FL/], ["Atlanta", /^Atlanta city/], ["Detroit", /^Detroit city/], ["Springfield", /^Springfield city .*MO/], ["Honolulu", /Honolulu/],
  ["Philadelphia", /^Philadelphia city/], ["Pittsburgh", /^Pittsburgh city/], ["Washington", /^Washington\b/], ["New York", /^New York\b/],
  ["Harvard", /^Harvard University/], ["Stanford", /^Stanford University/], ["Yale", /^Yale University/], ["Massachusetts Institute of Technology", /^Massachusetts Institute of Technology/],
  ["Los Angeles Unified", /^Los Angeles Unified School District/], ["Seattle Public Schools", /^Seattle Public Schools/], ["Chicago Public School", /^Chicago Public School District 299/],
  ["Houston Independent", /^Houston Independent School District/], ["New York City Department", /^New York City Department Of Education/], ["Boston School District", /^Boston School District/],
  ["CVS Health", /^CVS Health/], ["Walgreens", /^Walgreens/], ["7-Eleven", /^7-Eleven/], ["Level 3", /^Level 3 Communications/], ["Lufthansa", /^Lufthansa/],
  ["Paris", /^Paris .*France/], ["Berlin", /^Berlin\b/], ["Toronto", /^Toronto\b/], ["Montreal", /^Montréal/], ["Marseille", /^Marseille/], ["Tokyo", /^Tokyo/],
  ["Japan", /^Japan/], ["Germany", /^Germany/], ["Bayern", /^Bayern/], ["Manchester", /Manchester/, 5], ["Cook County", /^Cook County/],
];
const OPEN = [["Boston", /Boston city/, /Massachusetts|MA/], ["Seattle Public Schools", /Seattle Public Schools/, /Washington/], ["Paris", /Paris/, /France/], ["Toronto", /Toronto/, /Ontario|ON/], ["Japan", /Japan/, /Country|Japan/], ["CVS Health", /CVS Health/, /Company/]];
const rowsNow = (page) => page.evaluate(() => [...document.querySelectorAll("#list li[data-id]")].slice(0, 5).map((li) => ({ id: li.dataset.id, t: ((li.querySelector(".nm")?.textContent || "") + " · " + (li.querySelector(".sub")?.textContent || "")).trim().slice(0, 90) })));
async function search(page, q) {
  await page.fill("#q", ""); await page.keyboard.type(q, { delay: 20 });
  // wait for the list to settle (gx bucket fetch re-renders)
  let last = "", same = 0;
  for (let i = 0; i < 40 && same < 3; i++) { await page.waitForTimeout(100); const n = JSON.stringify(await rowsNow(page)); same = n === last ? same + 1 : 0; last = n; }
  return rowsNow(page);
}
for (const w of WS) {
  const ctx = await br.newContext({ viewport: { width: w, height: w === 390 ? 844 : 800 }, ...(w === 390 ? { hasTouch: true, isMobile: ENG === "chromium" } : {}) });
  const page = await ctx.newPage(); page.setDefaultTimeout(15000);
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  const t0 = Date.now();
  await page.goto(URL0 + "/", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("body[data-ready='1']", { timeout: 30000 }); const tReady = Date.now() - t0;
  await page.waitForSelector("body[data-full='1']", { timeout: 30000 }); const tFull = Date.now() - t0;
  console.log(`TIME ${ENG} ${w} ready=${tReady}ms fullIndex=${tFull}ms`);
  await page.click("#bSearch"); await page.waitForTimeout(200);
  // time from the 3rd keystroke of 'Bos' to the City of Boston row (cold gx bucket)
  { await page.fill("#q", ""); const t = Date.now(); await page.keyboard.type("Bos", { delay: 20 });
    await page.waitForFunction(() => [...document.querySelectorAll("#list li[data-id]")].some((li) => li.dataset.id === "muni:place:2507000"), null, { timeout: 8000 }).catch(() => null);
    console.log(`TIME ${ENG} ${w} 'Bos' -> City of Boston row ${Date.now() - t}ms (incl. typing)`); }
  for (const [q, re, top = 1] of Q) {
    const rows = await search(page, q);
    ok(w, `'${q}' ${top === 1 ? "first row" : "top " + top}`, rows.slice(0, top).some((r) => re.test(r.t)), JSON.stringify(rows.slice(0, 3)));
  }
  for (const [q, h, sub] of OPEN) {
    await search(page, q); await page.keyboard.press("Enter");
    await page.waitForFunction(() => !document.getElementById("profile").hidden && !/Loading…/.test(document.getElementById("profile").innerText), null, { timeout: 10000 }).catch(() => null);
    await page.waitForTimeout(400);
    const prof = await page.evaluate(() => ({ hidden: document.getElementById("profile").hidden, h1: document.querySelector("#profile h1")?.textContent ?? "", t: document.getElementById("profile").innerText.slice(0, 300) }));
    if (SH) await page.screenshot({ path: `${SH}/${ENG}-${w}-${q.replace(/\W+/g, "_")}.png` });
    ok(w, `Enter on '${q}' opens its profile`, !prof.hidden && h.test(prof.h1) && sub.test(prof.t) && !/Not in this snapshot/.test(prof.t), JSON.stringify(prof).slice(0, 240));
    await page.evaluate(() => document.getElementById("back")?.click()); await page.waitForTimeout(300);
    if (!(await page.isVisible("#q"))) { await page.click("#bSearch"); await page.waitForTimeout(200); }
  }
  ok(w, "no page errors", errs.length === 0, JSON.stringify(errs.slice(0, 3)));
  await ctx.close();
}
await br.close();
console.log(`${res.filter(Boolean).length}/${res.length} passed`); process.exit(res.every(Boolean) ? 0 : 1);
