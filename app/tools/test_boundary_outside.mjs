// dex279: the open boundary row collapses on a tap outside it.
// Chromium and WebKit, touch, iPad 1024x640 and phone 390x844.
// A press on the map closes the row. Choosing a boundary is not this test.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { startServer } from "./udx_page.mjs";

const require = createRequire(new URL("../qa/package.json", import.meta.url));
const { chromium, webkit } = require("playwright");

const VIEWS = [
  { w: 1024, h: 640, name: "iPad 1024x640" },
  { w: 390, h: 844, name: "mobile 390x844" },
];
const ENGINES = [
  ["Chromium", chromium],
  ["WebKit", webkit],
];

const OPEN = `(() => {
  const row = document.getElementById("lyrRow");
  const icons = [...row.querySelectorAll(".lbtn")].filter((b) => !b.hidden && b.getBoundingClientRect().width > 8);
  return !row.hidden && icons.length >= 6;
})()`;

function stateExpr() {
  return `(() => {
    const row = document.getElementById("lyrRow");
    const shown = [...row.querySelectorAll(".lbtn")].filter((b) => !b.hidden && b.getBoundingClientRect().width > 8);
    return {
      hidden: row.hidden,
      expanded: document.getElementById("bLyr").getAttribute("aria-expanded"),
      shown: shown.length,
    };
  })()`;
}

const server = await startServer();
try {
  for (const [engineName, engine] of ENGINES) {
    for (const view of VIEWS) {
      const browser = await engine.launch({ headless: true });
      const page = await browser.newPage({
        viewport: { width: view.w, height: view.h },
        hasTouch: true,
        isMobile: true,
      });
      const where = `${engineName} ${view.name}`;
      try {
        await page.goto(`http://127.0.0.1:${server.port}/`, { waitUntil: "domcontentloaded", timeout: 20000 });
        await page.waitForFunction(
          () => document.querySelector("#lyrRow .lbtn") && document.getElementById("bLyr") && document.body.classList.contains("d096"),
          null,
          { timeout: 20000 },
        );
        const toggle = await page.locator("#bLyr").boundingBox();
        assert.ok(toggle && toggle.width > 20, where + " boundary toggle is missing");
        await page.touchscreen.tap(toggle.x + toggle.width / 2, toggle.y + toggle.height / 2);
        await page.waitForFunction(OPEN, null, { timeout: 5000 });
        const map = await page.locator("#map").boundingBox();
        assert.ok(map && map.width > 40 && map.height > 40, where + " map is missing");
        const x = map.x + Math.min(map.width * 0.32, 280);
        const y = map.y + Math.min(map.height * 0.38, 220);
        await page.touchscreen.tap(x, y);
        await page.waitForFunction(() => document.getElementById("lyrRow").hidden === true, null, { timeout: 3000 });
        const state = await page.evaluate(stateExpr());
        assert.equal(state.hidden, true, where + " boundary row stayed open");
        assert.equal(state.expanded, "false", where + " toggle stayed expanded");
        assert.equal(state.shown, 0, where + " boundary icons stayed on screen");
        console.log(`${where}: map tap collapsed the boundary row`);
      } finally {
        await browser.close();
      }
    }
  }
} finally {
  await server.close();
}
console.log("dex279 boundary row collapses on an outside map tap");
