// udx.055: map/list sync + 119th-Congress district filter scenario (Chromium). Local only.
// Usage: UDX_URL=http://127.0.0.1:8914 node qa/sync055.mjs   (prints JSON lines; exit 1 on a failed check)
import * as pw from "playwright";
const BASE = process.env.UDX_URL ?? "http://127.0.0.1:8914";
const out = []; let fail = 0;
const ok = (name, c, info) => { out.push({ name, pass: !!c, info }); if (!c) fail++; console.log(`${c ? "PASS" : "FAIL"} ${name}${info !== undefined ? " — " + JSON.stringify(info) : ""}`); };
const b = await pw.chromium.launch();

const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.route("**/*", (r) => (/^https?:\/\/(127\.0\.0\.1|localhost)/.test(r.request().url()) ? r.continue() : r.abort()));
const page = await ctx.newPage();
const errs = []; page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
await page.goto(BASE + "/"); await page.waitForSelector("body[data-ready='1'][data-map='1']", { timeout: 30000 });
const settle = async () => { await page.waitForTimeout(150); await page.waitForFunction(() => window.__mapPts && window.__mapPts.key === window.__dexCheck && true, null, { timeout: 100 }).catch(() => {}); await page.waitForTimeout(500); };
// independent count: listed rows (all, not only rendered) x lp state file, filter re-applied here
const indep = () => page.evaluate(async () => {
  const S = (() => { const m = /#s=([A-Za-z0-9_-]+)/.exec(location.hash); return m ? JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/-/g, "+").replace(/_/g, "/"))))) : {}; })();
  const ids = window.__dexCheck().list;
  const cur = await (await fetch("/current.json")).json(); const man = await (await fetch(cur.manifest)).json(); const base = cur.manifest.replace(/[^/]+$/, "");
  if (!S.gs) { const nat = await (await fetch(base + man.lp.b + "nat.json")).json(); const by = new Map(nat.o.map((o, i) => [o, nat.c[i]])); let n = 0; for (const id of ids) { const c = by.get(id); if (c) for (let t = 1; t < c.length; t += 2) n += c[t]; } return { n, rows: ids.length }; }
  const lp = await (await fetch(base + man.lp.b + "s" + S.gs + ".json")).json(); let off = 0; const at = new Map(); lp.o.forEach((o, i) => { at.set(o, [off, lp.n[i]]); off += lp.n[i]; });
  const ci = S.gc ? lp.cl.indexOf(S.gc) : -1, dn = S.gd ? +S.gd.slice(2) : -1; let n = 0;
  const inA = (id) => { const a = at.get(id); let k = 0; if (a) for (let j = a[0]; j < a[0] + a[1]; j++) if (S.gd ? lp.d[j] === dn : S.gc ? lp.c[j] === ci : true) k++; return k; };
  const listed = new Set(ids); let orphans = 0, missing = 0; const orphanIds = [], missingIds = [];
  for (const id of ids) { const k = inA(id); n += k; if (at.has(id) && !k) { orphans++; if (orphanIds.length < 5) orphanIds.push(id); } }
  if (!S.q && !S.topic && !S.dex) for (const id of lp.o) if (!listed.has(id) && inA(id)) { missing++; if (missingIds.length < 5) missingIds.push(id); }
  return { n, rows: ids.length, orphans, missing, orphanIds, missingIds };
});
const rowsSum = () => page.evaluate(() => [...document.querySelectorAll("#list li .sub")].reduce((a, e) => { const m = /· ([\d,]+) in /.exec(e.textContent); return a + (m ? +m[1].replace(/,/g, "") : 0); }, 0));
const state = () => page.evaluate(() => ({ pts: window.__mapPts, count: document.getElementById("count").textContent, crumbs: document.getElementById("crumbs").innerText.replace(/\s+/g, " "), note: document.getElementById("ptsNote")?.textContent, shown: document.querySelectorAll("#list li").length }));
// 1. search starbucks (national)
await page.locator("#q").fill("starbucks"); await settle();
let s = await state(), x = await indep();
ok("national: bubbles sum = listed rows' US-state locations", s.pts.mode === "bubbles" && s.pts.total === x.n && s.pts.total > 0, { pts: s.pts.total, indep: x.n, outside: s.pts.outside, count: s.count, note: s.note });
// 2. PA
await page.locator("#gq").click(); await page.locator("#gq").fill("Pennsylvania"); await page.waitForSelector("#geoMenu .mi"); await page.keyboard.press("Enter"); await settle();
s = await state(); x = await indep(); let rs = await rowsSum();
ok("PA: drawn points = independent count = sum of row counts", s.pts.mode === "points" && s.pts.total === x.n && rs === x.n && x.n > 0, { pts: s.pts.total, indep: x.n, rows: rs, count: s.count, crumbs: s.crumbs, painted: s.pts.stat });
// 3. PA-03
await page.locator("#gq").click(); await page.locator("#gq").fill("PA-03"); await page.waitForSelector("#geoMenu .mi"); const first = await page.locator("#geoMenu .mi").first().innerText(); await page.keyboard.press("Enter"); await settle();
s = await state(); x = await indep(); rs = await rowsSum();
const S3 = await page.evaluate(() => location.hash);
ok("PA-03: geo menu offers the district first", /PA-03/.test(first), first.replace(/\s+/g, " "));
ok("PA-03: crumbs US › Pennsylvania › PA-03", /PA-03/.test(s.crumbs), s.crumbs);
ok("PA-03: drawn points = independent count = sum of row counts", s.pts.total === x.n && rs === x.n && x.n > 0, { pts: s.pts.total, indep: x.n, rows: rs, count: s.count, note: s.note });
// 4. clear search -> all of PA-03
await page.locator("#qx").click(); await settle();
s = await state(); x = await indep(); rs = await rowsSum();
ok("PA-03 all rows: drawn = independent", s.pts.total === x.n, { pts: s.pts.total, indep: x.n, renderedRowsSum: rs, count: s.count, shown: s.shown });
// 5. hover row -> highlight ; click point -> row highlighted
await page.locator("#q").fill("starbucks"); await settle();
const hl = await page.evaluate(async () => { const li = document.querySelector("#list li"); li.dispatchEvent(new MouseEvent("mouseover", { bubbles: true })); await new Promise((r) => setTimeout(r, 100)); return window.__pts._hl; });
ok("row hover highlights its points (layer hl = row index 0)", hl === 0, hl);
const clicked = await page.evaluate(async () => {
  const L = window.__pts, g = L._grid; if (!g || !g.nv) return { err: "no grid" };
  const r = document.getElementById("map").getBoundingClientRect();
  return { x: r.left + g.px[0], y: r.top + g.py[0] };
});
if (clicked.x) { await page.mouse.click(clicked.x, clicked.y); await page.waitForTimeout(400); }
const after = await page.evaluate(() => ({ hl: document.querySelector("#list li.hl")?.dataset.id, popup: document.querySelector(".leaflet-popup-content")?.textContent }));
ok("point click highlights its row and opens a popup", !!after.hl && !!after.popup, after);
// 6. county filter consistency (Philadelphia)
await page.locator("#qx").click();
await page.locator("#gq").click(); await page.locator("#gq").fill("Philadelphia County"); await page.waitForSelector("#geoMenu .mi"); await page.keyboard.press("Enter"); await settle();
s = await state(); x = await indep();
ok("Philadelphia County: drawn = independent", s.pts.total === x.n, { pts: s.pts.total, indep: x.n, count: s.count, crumbs: s.crumbs });
ok("Philadelphia County: no listed row without a location there, no located row missing", x.orphans === 0 && x.missing === 0, { orphans: x.orphans, missing: x.missing, o: x.orphanIds, m: x.missingIds });
// 6b. PA all rows + PA-03 all rows: list membership = map points
await page.locator("#gq").click(); await page.locator("#gq").fill("Pennsylvania"); await page.waitForSelector("#geoMenu .mi"); await page.keyboard.press("Enter"); await settle();
s = await state(); x = await indep();
ok("PA all rows: drawn = independent, no orphan/missing rows", s.pts.total === x.n && x.orphans === 0 && x.missing === 0, { pts: s.pts.total, indep: x.n, orphans: x.orphans, missing: x.missing, o: x.orphanIds, m: x.missingIds, count: s.count });
await page.locator("#gq").click(); await page.locator("#gq").fill("PA-03"); await page.waitForSelector("#geoMenu .mi"); await page.keyboard.press("Enter"); await settle();
s = await state(); x = await indep();
ok("PA-03 all rows: no orphan/missing rows", s.pts.total === x.n && x.orphans === 0 && x.missing === 0, { pts: s.pts.total, indep: x.n, orphans: x.orphans, missing: x.missing, count: s.count });
// 6c. at-large states (WY-AL, VT-AL): district = whole state
for (const [q, st] of [["WY-AL", "Wyoming"], ["VT-AL", "Vermont"]]) {
  await page.locator("#gq").click(); await page.locator("#gq").fill(q); await page.waitForFunction((q) => document.querySelector("#geoMenu .mi")?.textContent.includes(q), q); const f1 = await page.locator("#geoMenu .mi").first().innerText(); await page.keyboard.press("Enter"); await settle();
  s = await state(); x = await indep();
  ok(`${q}: menu first, crumbs, drawn = independent, no orphan/missing`, new RegExp(q).test(f1) && new RegExp(q).test(s.crumbs) && s.pts.total === x.n && x.orphans === 0 && x.missing === 0, { first: f1.replace(/\s+/g, " "), crumbs: s.crumbs, pts: s.pts.total, indep: x.n, orphans: x.orphans, missing: x.missing, count: s.count, note: s.note });
  // at-large: the district holds every in-state location -> same points as the state pick
  await page.locator("#geoX").click(); await settle();
  await page.locator("#gq").click(); await page.locator("#gq").fill(st); await page.waitForSelector("#geoMenu .mi"); await page.keyboard.press("Enter"); await settle();
  const s2 = await state();
  ok(`${q}: same point count as ${st} state pick`, s2.pts.total === s.pts.total, { district: s.pts.total, state: s2.pts.total, stCount: s2.count, cdCount: s.count });
}
// 7. deep link to district
await page.goto(BASE + "/" + S3); await page.waitForSelector("body[data-ready='1'][data-map='1']"); await settle();
s = await state(); x = await indep();
ok("deep link PA-03 + starbucks: same result", /PA-03/.test(s.crumbs) && s.pts.total === x.n && x.n > 0, { pts: s.pts.total, indep: x.n, count: s.count });
// 8. people in PA-03
await page.locator("#qx").click(); await page.locator("#tPeople").click(); await page.waitForSelector("body[data-people='1']"); await page.waitForTimeout(800);
const ppl = await page.evaluate(() => ({ head: document.getElementById("listHead").innerText, n: document.querySelectorAll("#list li").length, names: [...document.querySelectorAll("#list li .sub")].slice(0, 8).map((e) => e.textContent) }));
ok("People in PA-03: House members/candidates on 119th lines + PA senators", ppl.n > 0 && ppl.names.every((t) => /PA-03|Senate PA/.test(t)), ppl);
ok("no page errors", errs.length === 0, errs.slice(0, 3));
await b.close();
process.exit(fail ? 1 : 0);
