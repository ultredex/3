// udx.064: FM1 map filter menu checks (mirrors v3 tests/fm1-filter-menu.test.ts, Ultredex filters). Usage: UDX_URL=... UDX_ENGINE=chromium|webkit UDX_W=390 node fm064.mjs
import { chromium, webkit } from "playwright";
const URL0 = process.env.UDX_URL ?? "http://127.0.0.1:8919", W = +(process.env.UDX_W ?? 390), E = process.env.UDX_ENGINE ?? "chromium";
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log("PASS", m); } else { fail++; console.log("FAIL", m); } };
const b = await (E === "webkit" ? webkit : chromium).launch(); const p = await b.newPage({ viewport: { width: W, height: W < 600 ? 844 : 800 } });
const errs = []; p.on("pageerror", (e) => errs.push(String(e)));
const H = (o) => "#s=" + Buffer.from(JSON.stringify(o)).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const dec = (h) => { const m = /#s=([^&]*)/.exec(h); return m ? JSON.parse(Buffer.from(m[1].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString()) : {}; };
const rep = () => p.evaluate(() => window.__fm1.report());
const ready = async () => p.waitForFunction(() => document.body.dataset.map === "1" && window.__fm1, null, { timeout: 30000 });
await p.goto(URL0 + "/"); await ready();
let r = await rep(); ok(r.current === "boundaries" && r.mode === "boundaries" && r.mainOn && r.main === "Boundaries", "default is Boundaries, darkened in main slot");
const box = await p.locator("#bLyr").boundingBox(); ok(box.x + box.width > W - 80, "main button in right slot");
await p.click("#bLyr"); r = await rep(); ok(r.open && !r.expanded.includes("Boundaries") && r.expanded.includes("Districts") && r.expanded.includes("Locations"), "row opens without the selected filter: " + r.expanded);
const rr = await p.evaluate(() => { const m = document.getElementById("bLyr").getBoundingClientRect(); return Math.max(...[...document.querySelectorAll("#lyrRow .lbtn")].filter((b) => !b.hidden).map((b) => b.getBoundingClientRect().right)) - m.left; });
ok(rr < 4, "row sits left of main button");
await p.click("#bLyr"); r = await rep(); ok(r.mode === "off" && !r.mainOn && !r.open && r.main === "Boundaries", "main click with row open turns Boundaries off");
await p.click("#bLyr"); await p.click("#bLyr"); r = await rep(); ok(r.mode === "boundaries" && r.mainOn, "toggled back on");
// state -> county -> towns
await p.goto(URL0 + "/" + H({ gs: "42", gc: "42003" })); await ready().catch(() => {});
// udx099: wait for both (towns can now land ~80 ms before the county outline; the old build had the same window, see logs/udx099/progress.md)
await p.waitForFunction(() => { const r = window.__fm1.report(); return r.extras > 0 && r.outline; }, null, { timeout: 20000 }).catch(() => {});
r = await rep(); ok(r.extras > 50 && r.outline, `county pick draws its towns/townships (${r.extras}) and outline`);
await p.click("#bLyr"); await p.click("#bLyr"); await p.waitForTimeout(300); r = await rep(); ok(r.mode === "off" && r.extras === 0 && !r.outline, "Boundaries off drops towns and outline");
await p.click("#bLyr"); await p.click('#lyrRow .lbtn[data-k="districts"]');
await p.waitForFunction(() => window.__fm1.report().extras > 0, null, { timeout: 20000 }).catch(() => {});
r = await rep(); ok(r.current === "districts" && r.mainOn && r.main === "Districts" && r.extras === 17, `Districts in main slot, PA's 17 districts drawn (${r.extras})`);
const hash0 = await p.evaluate(() => location.hash);
const mc = await p.evaluate(() => { const m = window.__map; const pt = m.latLngToContainerPoint([39.95, -75.16]); return [pt.x, pt.y]; }); // Philadelphia
await p.evaluate(([x, y]) => { const m = window.__map; m.fire("click", { latlng: m.containerPointToLatLng([x, y]), containerPoint: { x, y } }); }, mc);
await p.waitForTimeout(800); const h = await p.evaluate(() => location.hash);
ok(/^42(02|03)$/.test(dec(h).gd ?? ""), `map click picks a Philadelphia district (${hash0} -> ${h})`);
await p.click("#bLyr"); await p.click('#lyrRow .lbtn[data-k="locations"]'); await p.waitForTimeout(300); r = await rep(); ok(r.current === "locations" && r.extras === 0 && !r.open && r.mainOn, "Locations selected, no boundary extras");
await p.click("#bLyr"); await p.click('#lyrRow .lbtn[data-k="boundaries"]'); r = await rep(); ok(r.mode === "boundaries" && r.mainOn, "back to Boundaries from the row");
ok(errs.length === 0, "no page errors " + errs.join(" | "));
console.log(`fm064 ${E} ${W}: pass ${pass} fail ${fail}`); await b.close(); process.exit(fail ? 1 : 0);
