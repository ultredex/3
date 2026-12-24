// dex279: typing a digit must not download every state's legislative boundary
// file. Those files were fetched only to put a star on a list thumbnail.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { startServer } from "./udx_page.mjs";

const server = await startServer();
const browser = await chromium.launch();
try {
  async function run(width, height) {
    const page = await browser.newPage({ viewport: { width, height } });
    const legs = [];
    page.on("request", (r) => {
      const u = r.url();
      if (/us-sld[lu]-2024|nh-floterial/.test(u)) legs.push(u);
    });
    await page.goto(`http://127.0.0.1:${server.port}/`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.body && document.body.dataset.full === "1", null, { timeout: 30000 });
    const before = await page.locator("#count").innerText();
    legs.length = 0;
    const listed = await page.evaluate(async (before) => {
      const b = document.getElementById("bSearch");
      if (b) b.click();
      const q = document.getElementById("q");
      q.focus();
      q.value = "7";
      q.dispatchEvent(new InputEvent("input", { bubbles: true, data: "7", inputType: "insertText" }));
      const t0 = Date.now();
      let n = 0;
      let count = "";
      while (Date.now() - t0 < 8000) {
        count = (document.getElementById("count") || {}).textContent || "";
        n = Number((count.match(/([\d,]+)/) || [, "0"])[1].replace(/,/g, ""));
        if (q.value === "7" && count !== before && n > 0 && !/Loading/.test(count)) break;
        await new Promise((r) => setTimeout(r, 80));
      }
      await new Promise((r) => setTimeout(r, 800));
      count = (document.getElementById("count") || {}).textContent || "";
      n = Number((count.match(/([\d,]+)/) || [, "0"])[1].replace(/,/g, ""));
      return { n, count, q: q.value };
    }, before);
    assert.equal(listed.q, "7", width + " query");
    assert.notEqual(listed.count, before, width + " count did not change");
    assert.equal(legs.length, 0, width + " legislature files " + legs.length);
    assert.ok(listed.n > 0, width + " " + listed.count);
    await page.close();
    return listed.n;
  }
  const desk = await run(1280, 800);
  const phone = await run(390, 844);
  console.log(`dex279 digit search: desktop ${desk} entries, mobile ${phone} entries, no legislative boundary files`);
} finally {
  await browser.close();
  await server.close();
}
