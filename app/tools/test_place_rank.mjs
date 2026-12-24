// dex279: a global #gq query returns the city first. Exact place, county and
// city names rank ahead of school districts. School fuzzy matching is tighter,
// so a 1-edit token (Worth vs North) does not put a North school first.
// paris is below the gcities area cutoff, so Enter must still open the
// largest exact place (Paris city, TX) ahead of Paris School District.
import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";
import { startServer } from "./udx_page.mjs";

const CITIES = {
  Chicago: "x:muni:place:1714000",
  Toronto: "x:ca-csd:3520005",
  London: "x:ca-csd:3539036",
  "Fort Worth": "x:muni:place:4827000",
  paris: "x:muni:place:4855080",
};

async function rows(page) {
  return page.evaluate(() => [...document.querySelectorAll("#geofsList .mi, #geoMenu .mi")].slice(0, 5).map((el) => ({
    k: el.dataset.k || "",
    t: (el.innerText || "").replace(/\s+/g, " ").trim(),
  })));
}

async function query(page, q, match) {
  const box = page.locator("#gq");
  await box.click();
  await box.fill("");
  await box.fill(q);
  await page.waitForFunction(match, null, { timeout: 20000 });
  let last = "";
  let stable = 0;
  let found = [];
  const t0 = Date.now();
  while (Date.now() - t0 < 4000) {
    found = await rows(page);
    const sig = JSON.stringify(found);
    if (sig && sig === last && found.length) stable++;
    else stable = 0;
    last = sig;
    if (stable >= 2) break;
    await page.waitForTimeout(200);
  }
  return found;
}

const server = await startServer();
const engines = [
  ["chromium", () => chromium.launch({ channel: "chrome", headless: true, args: ["--disable-gpu", "--no-sandbox"] })],
  ["webkit", () => webkit.launch({ headless: true })],
];
try {
  for (const [name, launch] of engines) {
    const browser = await launch();
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    try {
      await page.goto(`http://127.0.0.1:${server.port}/`, { waitUntil: "domcontentloaded" });
      await page.waitForFunction(() => document.body && document.body.dataset.full === "1", null, { timeout: 30000 });
      const brand = await page.evaluate(() => ({
        title: document.title,
        tip: document.getElementById("build").title,
        build: document.getElementById("build").textContent,
      }));
      assert.equal(brand.title, "Ultredex");
      assert.match(brand.tip, /^Ultredex\b/);
      assert.equal(brand.build, "dex300");
      const found = {};
      for (const [q, id] of Object.entries(CITIES)) {
        found[q] = await query(page, q, `(() => { const el = document.querySelector("#geofsList .mi, #geoMenu .mi"); return !!(el && el.dataset.k === ${JSON.stringify(id)}); })()`);
        assert.equal(found[q][0].k, id, name + " " + q + " " + JSON.stringify(found[q]));
        assert.doesNotMatch(found[q][0].t, /school/i, name + " " + q);
      }
      const worth = await query(page, "Worth", `(() => { const el = document.querySelector("#geofsList .mi, #geoMenu .mi"); return !!(el && /^Worth County/.test((el.innerText || "").replace(/\\s+/g, " ").trim())); })()`);
      assert.match(worth[0].t, /^Worth County/, name + " Worth " + JSON.stringify(worth));
      assert.equal(worth.some((row) => /^North\b/.test(row.t)), false, name + " North school " + JSON.stringify(worth));
      // Enter uses yo()[st], the same list the menu renders. The highlighted
      // row is the first hit, so Enter follows this ranking.
      const entered = {};
      for (const [q, id] of [["chicago", "muni:place:1714000"], ["toronto", "ca-csd:3520005"], ["paris", "muni:place:4855080"]]) {
        const box = page.locator("#gq");
        await box.click();
        await box.fill("");
        await box.fill(q);
        await page.waitForFunction((want) => document.querySelector("#geofsList .mi, #geoMenu .mi")?.dataset.k === "x:" + want, id, { timeout: 20000 });
        await box.press("Enter");
        const title = q === "chicago" ? "Chicago city" : q === "paris" ? "Paris city" : "Toronto";
        await page.waitForFunction((want) => {
          try {
            const raw = location.hash.replace(/^#s=/, "").replace(/-/g, "+").replace(/_/g, "/");
            const pad = raw + "=".repeat((4 - raw.length % 4) % 4);
            const h1 = document.querySelector("#profile h1")?.textContent?.trim();
            return JSON.parse(decodeURIComponent(escape(atob(pad)))).open === want.open && h1 === want.title;
          } catch { return false; }
        }, { open: id, title }, { timeout: 15000 });
        entered[q] = await page.evaluate(() => ({
          open: (() => {
            const raw = location.hash.replace(/^#s=/, "").replace(/-/g, "+").replace(/_/g, "/");
            const pad = raw + "=".repeat((4 - raw.length % 4) % 4);
            return JSON.parse(decodeURIComponent(escape(atob(pad)))).open;
          })(),
          crumbs: (document.getElementById("crumbs")?.innerText || "").replace(/\s+/g, " ").trim(),
          h1: (document.querySelector("#profile h1")?.textContent || "").trim(),
        }));
        assert.equal(entered[q].open, id, name + " Enter " + q + " " + JSON.stringify(entered[q]));
        assert.doesNotMatch(entered[q].h1 + " " + entered[q].crumbs, /school/i, name + " Enter " + q);
        await page.evaluate(() => document.getElementById("geoX").click());
        await page.waitForFunction(() => {
          if (location.hash === "" || location.hash === "#") return true;
          try {
            const raw = location.hash.replace(/^#s=/, "").replace(/-/g, "+").replace(/_/g, "/");
            const pad = raw + "=".repeat((4 - raw.length % 4) % 4);
            return !JSON.parse(decodeURIComponent(escape(atob(pad)))).gs;
          } catch { return false; }
        }, null, { timeout: 5000 });
      }
      assert.equal(entered.chicago.h1, "Chicago city");
      assert.match(entered.chicago.crumbs, /Illinois/);
      assert.equal(entered.toronto.h1, "Toronto");
      assert.match(entered.toronto.crumbs, /Ontario/);
      assert.doesNotMatch(entered.toronto.crumbs, /Ohio/);
      assert.equal(entered.paris.h1, "Paris city");
      assert.match(entered.paris.crumbs, /Texas/);
      assert.doesNotMatch(entered.paris.h1 + " " + entered.paris.crumbs, /Arkansas|school/i);
      console.log(name + " cities: " + Object.entries(found).map(([q, list]) => q + " -> " + list[0].t).join(", "));
      console.log(name + " Enter: chicago -> " + entered.chicago.h1 + ", toronto -> " + entered.toronto.h1 + ", paris -> " + entered.paris.h1);
    } finally {
      await page.close();
      await browser.close();
    }
  }
} finally {
  await server.close();
}
console.log("place rank: Chicago, Toronto, London, Fort Worth and Paris lead with the place");
