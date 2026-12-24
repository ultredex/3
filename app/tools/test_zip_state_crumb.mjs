// dex279: a ZIP entry sets that ZIP's state, and the location crumb stays on
// the US path. 10001 must not lose to a place whose name only shares a shorter
// number, and a later ZIP must not keep a foreign profile in the crumb.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { startServer } from "./udx_page.mjs";

const cases = [
  { q: "10001", gs: "36", crumb: /New York/, chip: /10001/, us: true },
  { q: "19103", gs: "42", crumb: /Pennsylvania/, chip: /19103/, us: true },
  { q: "02108", gs: "25", crumb: /Massachusetts/, chip: /02108/, us: true },
  { q: "m5v", gs: "ca-on", crumb: /Ontario/, chip: /M5V/, us: false },
];

const server = await startServer();
const browser = await chromium.launch();
try {
  async function run(width, height) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.goto(`http://127.0.0.1:${server.port}/`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.body && document.body.dataset.full === "1" && window.__map, null, { timeout: 30000 });
    const out = [];
    for (const item of cases) {
      const first = await page.evaluate(async (q) => {
        const x = document.getElementById("geoX");
        if (x && !x.hidden) x.click();
        const gq = document.getElementById("gq");
        gq.focus();
        gq.value = q;
        gq.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertFromPaste", data: q }));
        const t0 = Date.now();
        let key = "";
        while (Date.now() - t0 < 20000) {
          const row = document.querySelector("#geoMenu .mi, #geofsList .mi");
          key = (row && row.dataset.k) || "";
          if (key.startsWith("postal:")) break;
          await new Promise((r) => setTimeout(r, 80));
        }
        gq.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
        return key;
      }, item.q);
      const view = await page.waitForFunction((expect) => {
        const hash = location.hash || "";
        let gs = "";
        const m = hash.match(/#s=([^&]*)/);
        if (m) {
          try {
            const b = m[1].replace(/-/g, "+").replace(/_/g, "/");
            gs = JSON.parse(decodeURIComponent(escape(atob(b)))).gs || "";
          } catch (e) { gs = ""; }
        }
        const crumbs = (document.getElementById("crumbs") || {}).innerText || "";
        const chip = ((document.getElementById("pcPick") || {}).innerText || "").replace(/\s+/g, " ");
        if (gs !== expect.gs) return false;
        if (!new RegExp(expect.crumb).test(crumbs)) return false;
        if (!chip.includes(expect.chip)) return false;
        return { gs, crumbs, chip };
      }, { gs: item.gs, crumb: item.crumb.source, chip: item.q === "m5v" ? "M5V" : item.q }, { timeout: 20000 }).then((h) => h.jsonValue());
      out.push({ q: item.q, first, ...view });
      assert.ok(String(first).startsWith("postal:"), `${width} ${item.q} first row ${first}`);
      assert.equal(view.gs, item.gs, `${width} ${item.q} ${JSON.stringify(view)}`);
      assert.match(view.crumbs, item.crumb, `${width} ${item.q} crumbs ${view.crumbs}`);
      assert.match(view.chip, item.chip, `${width} ${item.q} chip ${view.chip}`);
      if (item.us) assert.doesNotMatch(view.crumbs, /France/, `${width} ${item.q} crumbs ${view.crumbs}`);
    }
    await page.close();
    return out;
  }
  const desk = await run(1280, 800);
  const phone = await run(390, 844);
  console.log("dex279 zip state crumb desktop " + desk.map((v) => `${v.q} ${v.gs} ${v.crumbs.replace(/\s+/g, "")}`).join("; "));
  console.log("dex279 zip state crumb mobile " + phone.map((v) => `${v.q} ${v.gs} ${v.crumbs.replace(/\s+/g, "")}`).join("; "));
} finally {
  await browser.close();
  await server.close();
}
