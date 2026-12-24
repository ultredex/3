// dex088: real-snapshot search for institutions that udx045 left out + load timing. Usage: UDX_URL=... UDX_ENGINE=chromium|webkit node search088.mjs
import { chromium, webkit } from "playwright";
const URL0 = process.env.UDX_URL, ENG = process.env.UDX_ENGINE || "chromium", SH = process.env.UDX_SHOTS;
const br = await (ENG === "webkit" ? webkit : chromium).launch({ headless: true });
const res = []; const ok = (w, n, c, i = "") => { res.push(!!c); console.log(`${c ? "PASS" : "FAIL"} ${ENG} ${w} ${n}${i ? " — " + i : ""}`); };
const Q = [["Harvard", /^Harvard University/], ["Harvard University", /^Harvard University/], ["Massachusetts Institute of Technology", /^Massachusetts Institute of Technology/], ["Stanford", /^Stanford University/], ["Yale", /^Yale University/], ["Carnegie Mellon", /Carnegie Mellon/]];
for (const [w, h] of [[1280, 800], [390, 844]]) {
  const ctx = await br.newContext({ viewport: { width: w, height: h }, ...(w === 390 ? { hasTouch: true, isMobile: ENG === "chromium" } : {}) });
  const page = await ctx.newPage(); page.setDefaultTimeout(15000);
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  const t0 = Date.now();
  await page.goto(URL0 + "/", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("body[data-ready='1']", { timeout: 30000 }); const tReady = Date.now() - t0;
  await page.waitForSelector("body[data-full='1']", { timeout: 30000 }); const tFull = Date.now() - t0;
  console.log(`TIME ${ENG} ${w} ready=${tReady}ms fullIndex=${tFull}ms`);
  await page.click("#bSearch"); await page.waitForTimeout(200);
  for (const [q, re] of Q) {
    await page.fill("#q", ""); await page.keyboard.type(q, { delay: 25 }); await page.waitForTimeout(500);
    const names = await page.evaluate(() => [...document.querySelectorAll("#list li[data-id]")].slice(0, 3).map((li) => ({ id: li.dataset.id, n: (li.querySelector(".nm")?.textContent || li.textContent || "").trim().slice(0, 60) })));
    ok(w, `'${q}' first row`, names[0] && re.test(names[0].n), JSON.stringify(names));
  }
  await page.fill("#q", ""); await page.keyboard.type("Harvard", { delay: 25 }); await page.waitForTimeout(500);
  const head = await page.evaluate(() => document.getElementById("listHead").textContent);
  ok(w, "'Harvard' list head counts its map point", /1 location/.test(head) || !/no locations/.test(head), head);
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => !document.getElementById("profile").hidden, null, { timeout: 8000 }).catch(() => null);
  await page.waitForTimeout(1000);
  const prof = await page.evaluate(() => ({ hidden: document.getElementById("profile").hidden, t: document.getElementById("profile").innerText.slice(0, 200), url: location.pathname }));
  if (SH) await page.screenshot({ path: `${SH}/${ENG}-${w}-harvard-profile.png` });
  ok(w, "Enter on 'Harvard' opens Harvard University profile", !prof.hidden && /Harvard University/.test(prof.t) && /Massachusetts/.test(prof.t), JSON.stringify(prof));
  ok(w, "no page errors", errs.length === 0, JSON.stringify(errs.slice(0, 3)));
  await ctx.close();
}
await br.close();
console.log(`${res.filter(Boolean).length}/${res.length} passed`); process.exit(res.every(Boolean) ? 0 : 1);
