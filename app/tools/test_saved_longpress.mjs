// dex279: press and hold Saved stores a v4 preset and a tap still opens the tab.
// Chromium and WebKit, touch, iPad 1024x640 and phone 390x844.
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { startServer } from "./udx_page.mjs";

const require = createRequire(join(dirname(fileURLToPath(import.meta.url)), "../qa/package.json"));
const { chromium, webkit } = require("playwright");
const shots = "/opt/cursor/artifacts";
mkdirSync(shots, { recursive: true });

const VIEWS = [
  { name: "ipad", width: 1024, height: 640 },
  { name: "mobile", width: 390, height: 844 },
];

function holdScript() {
  return `(() => new Promise((resolve) => {
    const el = document.getElementById("navSaved");
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const ptr = (type, buttons) => el.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, clientX: x, clientY: y,
      pointerId: 1, pointerType: "touch", isPrimary: true, button: 0, buttons,
    }));
    let touch = () => {};
    try {
      const t = new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
      touch = (type, active) => el.dispatchEvent(new TouchEvent(type, {
        bubbles: true, cancelable: true, touches: active ? [t] : [], changedTouches: [t],
      }));
    } catch (e) { touch = () => {}; }
    try {
      ptr("pointerdown", 1);
      touch("touchstart", true);
      setTimeout(() => {
        ptr("pointerup", 0);
        touch("touchend", false);
        const pop = document.getElementById("udxSavedPop");
        const pr = pop ? pop.getBoundingClientRect() : null;
        const br = el.getBoundingClientRect();
        const span = el.querySelector("span");
        const sr = span ? span.getBoundingClientRect() : null;
        let db = null;
        try { db = JSON.parse(localStorage.getItem("uv3.saved.v1") || "null"); } catch (e) { db = null; }
        resolve({
          tab: document.querySelector("#navTabs .nt.on") && document.querySelector("#navTabs .nt.on").id,
          savedHidden: document.getElementById("savedView").hidden,
          text: pop ? pop.textContent : "",
          hidden: !pop || pop.hidden,
          opacity: pop ? getComputedStyle(pop).opacity : "0",
          pop: pr && { w: pr.width, h: pr.height, bottom: pr.bottom, top: pr.top },
          btnTop: br.top,
          label: sr && { w: sr.width, h: sr.height },
          db,
        });
      }, 650);
    } catch (err) {
      resolve({ error: String(err) });
    }
  }))()`;
}

async function run(browserType, view) {
  const browser = await browserType.launch();
  const page = await browser.newPage({
    viewport: { width: view.width, height: view.height },
    hasTouch: true,
    isMobile: view.width < 500,
    deviceScaleFactor: 1,
  });
  const tag = browserType.name() + "-" + view.name;
  try {
    await page.goto("http://127.0.0.1:" + port + "/", { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.body && document.body.dataset.ready === "1" && window.__map, null, { timeout: 25000 });
    const held = await page.evaluate(holdScript());
    assert.equal(held.error, undefined, tag + " " + held.error);
    assert.equal(held.text, "Saved", tag + " popup");
    assert.equal(held.hidden, false, tag + " popup hidden");
    assert.ok(Number(held.opacity) > 0.5, tag + " popup faded");
    assert.ok(held.pop.bottom <= held.btnTop + 2, tag + " popup not above the button");
    assert.ok(held.pop.h <= Math.max(22, (held.label ? held.label.h : 12) + 10), tag + " popup taller than the Saved label");
    assert.ok(held.pop.w <= Math.max(72, (held.label ? held.label.w : 28) + 24), tag + " popup wider than the Saved label");
    assert.equal(held.tab, "navDir", tag + " long press changed the tab");
    assert.equal(held.savedHidden, true, tag + " Saved panel opened on hold");
    assert.equal(held.db && held.db.v, 1, tag + " store version");
    assert.equal(held.db.order.length, 1, tag + " one preset");
    const preset = held.db.items[held.db.order[0]];
    assert.equal(preset.kind, "view");
    assert.equal(typeof preset.id, "string");
    assert.equal(typeof preset.created, "string");
    assert.ok(preset.ref && typeof preset.ref.camera.lat === "number" && typeof preset.ref.camera.lng === "number" && typeof preset.ref.camera.zoom === "number", tag + " camera");
    await page.screenshot({ path: join(shots, "dex279-popup-" + tag + ".png") });
    const again = await page.evaluate(holdScript());
    assert.equal(again.db.order.length, 1, tag + " duplicate save");
    assert.equal(again.db.order[0], held.db.order[0], tag + " dedupe kept the same id");
    await page.waitForTimeout(1000);
    await page.locator("#navSaved").tap();
    await page.waitForFunction(() => {
      const on = document.querySelector("#navTabs .nt.on");
      const pane = document.querySelector(".leaflet-udxSaved-pane");
      return on && on.id === "navSaved" && pane && pane.querySelector("path") && !document.getElementById("savedView").hidden;
    }, null, { timeout: 8000 });
    const seen = await page.evaluate(() => {
      const path = document.querySelector(".leaflet-udxSaved-pane path");
      const label = document.querySelector(".leaflet-udxSaved-pane .provlbl span");
      const pr = path.getBoundingClientRect();
      return { label: label ? label.textContent : "", w: pr.width, h: pr.height, n: document.querySelectorAll(".leaflet-udxSaved-pane path").length };
    });
    assert.equal(seen.n >= 1, true, tag + " marker");
    assert.ok(seen.w > 4 && seen.h > 4, tag + " marker box");
    assert.ok(seen.label.length > 0, tag + " label");
    await page.screenshot({ path: join(shots, "dex279-saved-map-" + tag + ".png") });
    console.log("dex279 saved " + tag + " label " + JSON.stringify(seen.label));
  } finally {
    await browser.close();
  }
}

const server = await startServer();
const port = server.port;
try {
  for (const type of [chromium, webkit]) {
    for (const view of VIEWS) await run(type, view);
  }
} finally {
  await server.close();
}
console.log("dex279 long-press Saved: popup, uv3.saved.v1, marker, tap still opens the tab");
