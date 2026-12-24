// dex279: a two-finger pinch must zoom the Leaflet map, not the page.
// iOS gesture events used to be cancelled only on the map and seven bars, so a
// pinch on a floating button or the search field scaled the visual viewport and
// the fixed bars drifted. WebKit uses the iPhone 13 profile. Chromium uses the
// same viewport with touch.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { chromium, webkit, devices } from "playwright";
import { startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(here, "../public/app.js"), "utf8");
const html = readFileSync(join(here, "../public/index.html"), "utf8");
const id = app.match(/Qo="(dex\d+)"/)[1];
assert.equal(id, "dex300");
assert.match(html, /maximum-scale=1/);
assert.match(html, /user-scalable=no/);
assert.match(app, /document\.addEventListener\("gesturestart",gStart,\{passive:!1,capture:!0\}\)|document\.addEventListener\("gesturestart",gStart,gopt\)/);
assert.match(app, /touch-action:none/);
assert.match(app, /touch-action:pan-y/);
assert.match(app, /input,select,textarea\{font-size:16px!important\}/);
assert.equal(app.includes("touchZoom.disable"), false);

const iphone = devices["iPhone 13"];
assert.ok(iphone, "iPhone 13 device profile");

const PINCH = `(sel) => {
  const el = document.querySelector(sel);
  if (!el) return { missing: sel };
  const r = el.getBoundingClientRect();
  const x = sel === "#map" ? Math.round(innerWidth * 0.5) : Math.round(r.left + r.width / 2);
  const y = sel === "#map" ? Math.round(innerHeight * 0.42) : Math.round(r.top + r.height / 2);
  const at = document.elementFromPoint(x, y) || el;
  const map = window.__map;
  const zoom0 = map.getZoom();
  const scale = () => (window.visualViewport ? window.visualViewport.scale : 1);
  const bars = () => {
    const out = {};
    for (const id of ["barSearch", "barBottom", "navTabs", "bGlobe", "dexLyrBtn"]) {
      const node = document.getElementById(id);
      if (!node) continue;
      const b = node.getBoundingClientRect();
      out[id] = [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)];
    }
    return out;
  };
  const fire = (type, sc) => {
    const ev = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperties(ev, {
      scale: { value: sc },
      clientX: { value: x },
      clientY: { value: y },
    });
    at.dispatchEvent(ev);
    return ev.defaultPrevented;
  };
  const touch = (type, spread) => {
    try {
      if (typeof Touch !== "function" || typeof TouchEvent !== "function") return null;
      const pts = [{ x: x - spread, y: y }, { x: x + spread, y: y }];
      const touches = pts.map((p, i) => new Touch({
        identifier: i + 1, target: at, clientX: p.x, clientY: p.y, pageX: p.x, pageY: p.y, screenX: p.x, screenY: p.y,
      }));
      const ev = new TouchEvent(type, {
        bubbles: true, cancelable: true, touches: type === "touchend" ? [] : touches, changedTouches: touches, targetTouches: type === "touchend" ? [] : touches,
      });
      at.dispatchEvent(ev);
      return ev.defaultPrevented;
    } catch (err) {
      return String(err && err.message || err);
    }
  };
  const bars0 = bars();
  const scale0 = scale();
  const t0 = touch("touchstart", 16);
  const g0 = fire("gesturestart", 1);
  touch("touchmove", 36);
  const g1 = fire("gesturechange", 1.8);
  touch("touchend", 36);
  const g2 = fire("gestureend", 1.8);
  return {
    zoom0, zoom1: map.getZoom(), scale0, scale1: scale(),
    bars0, bars1: bars(),
    prevented: [g0, g1, g2],
    touch: t0,
    tag: at.id || at.tagName,
    inMap: !!(window.__map.getContainer().contains(at)),
  };
}`;

function sameBars(a, b, where) {
  for (const key of Object.keys(a)) {
    assert.ok(b[key], where + " lost " + key);
    for (let i = 0; i < 4; i++) {
      assert.ok(Math.abs(a[key][i] - b[key][i]) <= 1, where + " " + key + " moved " + a[key] + " -> " + b[key]);
    }
  }
}

const server = await startServer();
const url = `http://127.0.0.1:${server.port}/`;

async function ready(page) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForFunction(
    () => document.body && document.body.dataset.map === "1" && window.__map && document.getElementById("dexLyrBtn") && document.getElementById("q"),
    null,
    { timeout: 45000 },
  );
}

async function cdpPinch(page, x, y) {
  let client;
  try { client = await page.context().newCDPSession(page); }
  catch { return false; }
  const send = async (type, points) => {
    try {
      await client.send("Input.dispatchTouchEvent", { type, touchPoints: points });
      return true;
    } catch { return false; }
  };
  const a = await send("touchStart", [{ x: x - 28, y }, { x: x + 28, y }]);
  await send("touchMove", [{ x: x - 64, y }, { x: x + 64, y }]);
  await send("touchEnd", []);
  return a;
}

async function run(name, browserType, contextOptions) {
  const browser = await browserType.launch({ headless: true });
  const context = await browser.newContext(contextOptions);
  const page = await context.newPage();
  try {
    await ready(page);
    const fonts = await page.evaluate(() => [...document.querySelectorAll("input,select,textarea")].map((el) => ({
      id: el.id || el.tagName,
      fs: parseFloat(getComputedStyle(el).fontSize),
    })));
    assert.ok(fonts.length > 0, name + " no fields");
    for (const f of fonts) assert.ok(f.fs >= 16, name + " " + f.id + " font " + f.fs);

    const map = await page.evaluate(`(${PINCH})("#map")`);
    assert.equal(map.inMap, true, name + " pinch point was " + map.tag + " not the map");
    assert.equal(map.scale0, 1, name + " map scale before");
    assert.equal(map.scale1, 1, name + " map pinch scaled the page");
    assert.ok(map.prevented.every(Boolean), name + " map gesture was not cancelled " + map.prevented);
    assert.ok(map.zoom1 > map.zoom0 + 0.2, name + " map zoom " + map.zoom0 + " -> " + map.zoom1);
    sameBars(map.bars0, map.bars1, name + " map pinch");
    const spot = await page.evaluate(() => ({ x: Math.round(innerWidth * 0.5), y: Math.round(innerHeight * 0.42) }));
    const beforeCdp = await page.evaluate(() => window.visualViewport ? window.visualViewport.scale : 1);
    await cdpPinch(page, spot.x, spot.y);
    const afterCdp = await page.evaluate(() => window.visualViewport ? window.visualViewport.scale : 1);
    assert.equal(beforeCdp, 1, name + " scale before CDP pinch");
    assert.equal(afterCdp, 1, name + " CDP pinch scaled the page");

    const button = await page.evaluate(`(${PINCH})("#dexLyrBtn")`);
    assert.equal(button.scale1, 1, name + " button pinch scaled the page");
    assert.ok(button.prevented.every(Boolean), name + " button gesture was not cancelled");
    sameBars(button.bars0, button.bars1, name + " button pinch");
    const btnBox = await page.locator("#dexLyrBtn").boundingBox();
    await cdpPinch(page, btnBox.x + btnBox.width / 2, btnBox.y + btnBox.height / 2);
    assert.equal(await page.evaluate(() => window.visualViewport ? window.visualViewport.scale : 1), 1, name + " button CDP pinch scaled the page");

    await page.locator("#bSearch").click();
    await page.waitForSelector("#qWrap", { state: "visible" });
    const field = await page.evaluate(`(${PINCH})("#q")`);
    assert.equal(field.scale1, 1, name + " field pinch scaled the page");
    assert.ok(field.prevented.every(Boolean), name + " field gesture was not cancelled");
    sameBars(field.bars0, field.bars1, name + " field pinch");
    const qBox = await page.locator("#q").boundingBox();
    await cdpPinch(page, qBox.x + qBox.width / 2, qBox.y + qBox.height / 2);
    assert.equal(await page.evaluate(() => window.visualViewport ? window.visualViewport.scale : 1), 1, name + " field CDP pinch scaled the page");

    await page.locator("#q").click();
    await page.locator("#q").fill("starbucks");
    const typed = await page.evaluate(() => ({
      v: document.getElementById("q").value,
      scale: window.visualViewport ? window.visualViewport.scale : 1,
      active: document.activeElement && document.activeElement.id,
    }));
    assert.equal(typed.v, "starbucks", name + " search did not take text");
    assert.equal(typed.scale, 1, name + " focusing the search field scaled the page");
    assert.equal(typed.active, "q", name + " search field is not focused");
    console.log(`${id} pinch ${name}: map ${map.zoom0.toFixed(2)} -> ${map.zoom1.toFixed(2)}, scale 1, fields ${fonts.map((f) => f.id + ":" + f.fs).join(" ")}`);
  } finally {
    await browser.close();
  }
}

try {
  await run("webkit-iphone13", webkit, iphone);
  await run("chromium-mobile", chromium, {
    ...iphone,
    userAgent: iphone.userAgent,
  });
} finally {
  await server.close();
}
console.log(id + " pinch zoom: page scale stays 1, map zoom follows a pinch on the map");
