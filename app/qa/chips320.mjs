// dex089 (dex087 fold-in): at 320 px the open search bar keeps the Dex chip labels County / Candidates / Members whole and
// #dexX clear of #bSearch. Usage: UDX_URL=... UDX_ENGINE=chromium|webkit node chips320.mjs
import { chromium, webkit } from "playwright";
const URL0 = process.env.UDX_URL, ENG = process.env.UDX_ENGINE || "chromium", SH = process.env.UDX_SHOTS;
const br = await (ENG === "webkit" ? webkit : chromium).launch({ headless: true });
const res = []; const ok = (n, c, i = "") => { res.push(!!c); console.log(`${c ? "PASS" : "FAIL"} ${ENG} 320 ${n}${i ? " — " + i : ""}`); };
const enc = (o) => "#s=" + Buffer.from(JSON.stringify(o)).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
for (const [label, st] of [["County", { dex: "government/county" }], ["Candidates", { view: "people", office: "cand" }], ["Members", { view: "people", office: "member" }]]) {
  for (const q of ["", "a"]) {
    const ctx = await br.newContext({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: ENG === "chromium" });
    const page = await ctx.newPage(); page.setDefaultTimeout(15000);
    await page.goto(URL0 + "/" + enc(q ? { ...st, q } : st), { waitUntil: "domcontentloaded" });
    await page.waitForSelector("body[data-ready='1']", { timeout: 30000 });
    if (!(await page.evaluate(() => document.body.classList.contains("srchfs")))) await page.click("#bSearch");
    await page.waitForTimeout(400);
    const m = await page.evaluate(() => {
      const r = (id) => { const e = document.getElementById(id); if (!e || e.hidden) return null; const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width }; };
      const lbl = document.querySelector("#dexBtn .lbl");
      return { srch: document.body.classList.contains("srchfs"), text: lbl?.textContent, sw: lbl?.scrollWidth, cw: lbl?.clientWidth, dexBtn: r("dexBtn"), dexX: r("dexX"), bSearch: r("bSearch"), vw: innerWidth };
    });
    if (SH) await page.screenshot({ path: `${SH}/chips320-${ENG}-${label}${q ? "-q" : ""}.png` });
    const inter = (a, b) => a && b && a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
    ok(`${label}${q ? " (with query)" : ""}: chip label whole`, m.srch && m.text === label && m.sw <= m.cw + 0.5 && m.dexBtn && m.dexBtn.r <= m.vw, JSON.stringify(m));
    ok(`${label}${q ? " (with query)" : ""}: #dexX clear of #bSearch`, m.dexX && m.bSearch && !inter(m.dexX, m.bSearch) && m.dexX.r <= m.bSearch.l, JSON.stringify({ dexX: m.dexX, bSearch: m.bSearch }));
    await ctx.close();
  }
}
await br.close();
console.log(`${res.filter(Boolean).length}/${res.length} passed`); process.exit(res.every(Boolean) ? 0 : 1);
