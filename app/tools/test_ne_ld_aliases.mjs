// dex279: Nebraska's unicameral districts answer LD search aliases.
// LD-N, NE LD-N, and "legislative district N" (unpadded and 0N) resolve
// sldu:31001–31049. The on-screen label stays NE SD-N.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, "../public");
const app = readFileSync(join(pub, "app.js"), "utf8");
const html = readFileSync(join(pub, "index.html"), "utf8");
assert.match(app, /Qo="dex300"/);
assert.match(html, /<!-- dex300 -->/);
assert.match(html, /src="\/app\.dex300\.[0-9a-f]{32}\.js"/);
assert.match(app, /g=t==="sldu"\?"SD":"HD"/);
assert.match(app, /senate:"State Senate"/);
assert.equal(app.includes("Nebraska Legislature"), false);
assert.match(app, /legislative district \$\{a\}/);

const cases = [
  ["LD-1", "sldu:31001", "NE SD-01"],
  ["LD-01", "sldu:31001", "NE SD-01"],
  ["NE LD-1", "sldu:31001", "NE SD-01"],
  ["NE LD-01", "sldu:31001", "NE SD-01"],
  ["ld-5", "sldu:31005", "NE SD-05"],
  ["legislative district 5", "sldu:31005", "NE SD-05"],
  ["legislative district 05", "sldu:31005", "NE SD-05"],
  ["NE LD-49", "sldu:31049", "NE SD-49"],
  ["NE SD-1", "sldu:31001", "NE SD-01"],
  ["NE SD-01", "sldu:31001", "NE SD-01"],
];

const server = await startServer();
const browser = await chromium.launch();
try {
  async function run(width, height) {
    const page = await browser.newPage({ viewport: { width, height } });
    const legs = [];
    page.on("request", (r) => {
      const u = r.url();
      if (/us-sld[lu]-2024/.test(u)) legs.push(u);
    });
    await page.goto(`http://127.0.0.1:${server.port}/`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.body && document.body.dataset.full === "1", null, { timeout: 30000 });
    const chamber = await page.evaluate(() => {
      const b = document.querySelector('#lyrRow [data-k="senate"]');
      return {
        label: b ? b.getAttribute("aria-label") || "" : "",
        title: b ? b.getAttribute("title") || "" : "",
      };
    });
    assert.equal(chamber.label, "State Senate", width + " senate label");
    assert.equal(chamber.title, "State Senate", width + " senate title");
    const found = [];
    for (const [q, id, label] of cases) {
      const hit = await page.evaluate(async ({ q, id }) => {
        const gq = document.getElementById("gq");
        gq.focus();
        gq.value = q;
        gq.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: q }));
        const t0 = Date.now();
        let rows = [];
        while (Date.now() - t0 < 20000) {
          rows = [...document.querySelectorAll("#geoMenu .mi, #geofsList .mi")].map((el) => ({
            k: el.dataset.k || "",
            t: (el.innerText || "").replace(/\s+/g, " ").trim(),
          }));
          if (rows.some((r) => r.k === id)) break;
          await new Promise((r) => setTimeout(r, 80));
        }
        const menu = ((document.getElementById("geoMenu") || {}).innerText || "") + " " + ((document.getElementById("geofsList") || {}).innerText || "");
        return { q: gq.value, rows: rows.slice(0, 8), menu: menu.replace(/\s+/g, " ").slice(0, 400) };
      }, { q, id });
      const row = hit.rows.find((r) => r.k === id);
      assert.ok(row, width + " " + q + " missing " + id + " " + JSON.stringify(hit));
      assert.equal(hit.q, q, width + " query edited");
      assert.match(row.t, new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
      assert.doesNotMatch(row.t, /NE LD/);
      assert.doesNotMatch(row.t, /Nebraska Legislature/);
      assert.doesNotMatch(hit.menu, /Nebraska Legislature/);
      found.push(q + "→" + row.k + " " + row.t);
    }
    assert.ok(legs.length >= 1, width + " did not load Nebraska districts");
    assert.ok(legs.every((u) => /us-sld[lu]-2024\/31\./.test(u)), width + " other legislature files " + legs.join(" "));
    await page.close();
    return found;
  }
  const desk = await run(1280, 800);
  const phone = await run(390, 844);
  console.log("dex279 NE LD aliases desktop: " + desk.join(" | "));
  console.log("dex279 NE LD aliases mobile: " + phone.join(" | "));
} finally {
  await browser.close();
  await server.close();
}
