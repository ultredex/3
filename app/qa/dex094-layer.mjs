import { chromium, webkit } from "playwright";
import { mkdirSync } from "node:fs";
const U = process.env.U || "http://127.0.0.1:8793", E = process.env.E || "chromium", O = process.env.O || "/workspace/scratch/d094/final";
mkdirSync(O, { recursive: true });
const b = await (E === "webkit" ? webkit : chromium).launch();
const errs = []; let fails = 0;
const ok = (c, m, x) => { if (!c) fails++; console.log((c ? "PASS " : "FAIL ") + E + " " + m + (x !== undefined ? " — " + JSON.stringify(x).slice(0, 300) : "")); };
const h = (o) => "/#s=" + Buffer.from(JSON.stringify(o)).toString("base64url");
for (const w of [320, 390, 1280]) {
  const ctx = await b.newContext({ viewport: { width: w, height: w < 900 ? (w === 320 ? 640 : 844) : 800 } });
  const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(w + " " + e.message));
  await p.goto(U + "/", { waitUntil: "load" }); await p.waitForTimeout(3000);
  await p.screenshot({ path: `${O}/${E}-${w}-nav-home.png` });
  const nav = await p.evaluate(() => { const n = document.getElementById("navTabs"), r = n.getBoundingClientRect(); const kids = [...n.children]; const cs = (el) => getComputedStyle(el);
    return { n: document.querySelectorAll("#navTabs").length, tab: document.querySelectorAll("#tabBar").length, labels: kids.map((k) => k.textContent.trim()), w: kids.map((k) => Math.round(k.getBoundingClientRect().width)), svgs: n.querySelectorAll("svg").length, bg: cs(n).backgroundColor, on: cs(n.querySelector(".nt.on")).color, off: cs(n.querySelector(".nt:not(.on)")).color, fs: cs(n.querySelector(".nt")).fontSize, bottom: r.bottom, vh: innerHeight, h: r.height, bb: document.getElementById("barBottom").getBoundingClientRect().bottom, top: r.top }; });
  ok(nav.n === 1 && nav.tab === 0, `${w} exactly one nav`, nav);
  ok(nav.labels.join("|") === "Profile|Directory||Saved|News" && Math.max(...nav.w) - Math.min(...nav.w) <= 1, `${w} five equal slots, empty centre`, nav.labels);
  ok(nav.svgs === 4 && nav.bg === "rgb(0, 0, 0)" && nav.on === "rgb(255, 255, 255)" && nav.off === "rgb(142, 142, 147)" && nav.fs === "10px", `${w} v3 look (black, white active, #8e8e93, 10px, 4 glyphs)`, nav);
  ok(Math.abs(nav.bottom - nav.vh) < 1 && nav.h >= 48 && Math.abs(nav.bb - nav.top) < 1, `${w} bar flush bottom, bottom field directly above`, nav);
  const hit = await p.evaluate(() => { const s = document.querySelector("#navTabs .ntslot").getBoundingClientRect(); const el = document.elementFromPoint(s.left + s.width / 2, s.top + s.height / 2); return !!el.closest("button,a"); });
  ok(!hit, `${w} centre slot has no tap target`);
  await p.click("#dxInsBtn"); await p.waitForSelector("#dxInsBody .ich", { timeout: 20000 });
  await p.evaluate(() => document.getElementById("dxIns").scrollIntoView());
  await p.screenshot({ path: `${O}/${E}-${w}-insights.png` });
  const t = await p.textContent("#dxInsBody");
  ok(/22,032Dex entries/.test(t) && /Companies3,531/.test(t) && /Government14,051/.test(t), `${w} Directory Insights totals match the shipped index`, t.slice(0, 120));
  await p.locator("#dxInsBody button.brow", { hasText: "Companies" }).first().click(); await p.waitForTimeout(1500);
  const lh = await p.textContent("#listHead");
  ok(/^3,531 Dex entries/.test(lh.trim()), `${w} By type cross-links into Directory`, lh.slice(0, 60));
  await p.locator("#dxInsBody button.brow", { hasText: "Texas" }).first().click(); await p.waitForTimeout(1500);
  const lh2 = await p.textContent("#listHead"), it2 = await p.textContent("#dxInsBody");
  ok(/^354 Dex entries · Texas/.test(lh2.trim()) && /354Dex entries/.test(it2), `${w} By state cross-link (Companies in Texas = 354 in list and Insights)`, lh2.slice(0, 50));
  await p.screenshot({ path: `${O}/${E}-${w}-insights-tx-companies.png` });
  await p.goto(U + "/", { waitUntil: "load" }); await p.goto(U + h({ open: "state:42" }), { waitUntil: "load" }); await p.reload({ waitUntil: "load" });
  await p.waitForSelector("#pIns:not([hidden])", { timeout: 25000 }).catch(() => {});
  await p.locator("#pInsBtn").click().catch(() => {}); await p.waitForTimeout(300); // profile Insights open on tap
  const pi = await p.textContent("#pIns").catch(() => "");
  ok(/3,841Dex entries/.test(pi) && /116federal people/.test(pi), `${w} state profile Insights (PA)`, pi.slice(0, 80));
  await p.evaluate(() => document.getElementById("pIns")?.scrollIntoView());
  await p.screenshot({ path: `${O}/${E}-${w}-profile-insights.png` });
  await p.locator("#pIns button.brow", { hasText: "Companies" }).first().click(); await p.waitForTimeout(1500);
  const lh3 = await p.textContent("#listHead").catch(() => "");
  ok(/^210 Dex entries · Pennsylvania/.test(lh3.trim()) && !(await p.isVisible("#profile")), `${w} profile Insights cross-link opens the filtered list`, lh3.slice(0, 50));
  await p.goto(U + h({ open: "wikidata:Q5609934" }), { waitUntil: "load" }); await p.reload({ waitUntil: "load" });
  await p.waitForSelector("#pIns:not([hidden])", { timeout: 25000 }).catch(() => {});
  await p.locator("#pInsBtn").click().catch(() => {}); await p.waitForTimeout(300); // profile Insights open on tap
  const bi = await p.textContent("#pIns").catch(() => "");
  ok(/564map locations/.test(bi) && /12states listed/.test(bi), `${w} brand profile Insights (Grocery Outlet)`, bi.slice(0, 80));
  await p.goto(U + h({ view: "people", gs: "42" }), { waitUntil: "load" }); await p.reload({ waitUntil: "load" }); await p.waitForTimeout(2000);
  if (!(await p.isVisible("#dxInsBody"))) await p.click("#dxInsBtn");
  await p.waitForSelector("#dxInsBody .ich", { timeout: 20000 });
  const pp = await p.textContent("#dxInsBody");
  ok(/116people/.test(pp) && /U\.S\. Senate11/.test(pp), `${w} People Insights (PA)`, pp.slice(0, 80));
  await p.goto(U + "/", { waitUntil: "load" }); await p.reload({ waitUntil: "load" }); await p.waitForTimeout(1500);
  for (const t of ["prof", "saved", "news", "dir"]) {
    await p.click(`#navTabs .nt[data-tab=${t}]`); await p.waitForTimeout(500);
    const cur = await p.evaluate(() => document.querySelector("#navTabs .nt.on")?.dataset.tab);
    ok(cur === t, `${w} tab ${t} active`, cur);
    await p.screenshot({ path: `${O}/${E}-${w}-tab-${t}.png` });
  }
  await ctx.close();
}
ok(errs.length === 0, "no page errors", errs);
console.log(`fails ${fails}`);
await b.close(); process.exit(fails ? 1 : 0);
