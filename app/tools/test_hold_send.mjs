// dex279: long-press a list row, a map point, or the profile header.
// One handler, a short vibrate where navigator.vibrate exists, and a menu
// with the entity, Send, and Save. Chromium and WebKit.
import { createRequire } from "node:module";
import { readFileSync, readlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { startServer } from "./udx_page.mjs";
import { ensureLocalBoot } from "./minify_boot.mjs";

await ensureLocalBoot();

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, "../public");
const app = readFileSync(join(pub, "app.js"), "utf8");
const html = readFileSync(join(pub, "index.html"), "utf8");
const require = createRequire(join(here, "../qa/package.json"));
const { chromium, webkit } = require("playwright");

assert.match(app, /Qo="dex300"/);
assert.match(html, /<!-- dex300 -->/);
assert.match(html, /<title>Ultredex<\/title>/);
assert.equal(readFileSync(join(pub, "app.dex300.2d303a031e6fab4918de5780d1b58cf9.js")).includes('Qo="dex300"'), true);
assert.equal(app.split("function udxSavedHold(").length - 1, 1, "one hold function");
assert.equal(app.includes("function udxHoldArm("), false, "no second hold function");
const holdFn = app.slice(app.indexOf("function udxSavedHold()"), app.indexOf("\nudxSavedHold();"));
assert.equal(holdFn.split('addEventListener("pointerdown"').length - 1, 1, "one pointerdown listener");
assert.equal(holdFn.split("setTimeout(").length - 1, 1, "one hold timer");
assert.match(holdFn, /const HOLD=500,SLOP=18/);
assert.match(holdFn, /kind:"saved"/);
assert.match(holdFn, /#lyrRow/);
assert.match(holdFn, /#bLyr/);
const down = holdFn.slice(holdFn.indexOf('addEventListener("pointerdown"'), holdFn.indexOf('addEventListener("pointermove"'));
assert.equal(down.includes("stopPropagation"), false, "outside press still reaches the boundary menu");
assert.match(app, /typeof navigator\.vibrate==="function"/);
assert.match(app, /err\.name==="AbortError"/);
assert.match(app, /udxToast\("Link copied"\)/);
assert.match(app, /navigator\.share\(\{title:title,url:url\}\)/);
assert.match(app, /-webkit-touch-callout:none/);
assert.match(app, /setAttribute\("role","menu"\)/);
assert.equal(app.slice(app.indexOf("#list li[data-id]"), app.indexOf("#udxHoldMenu")).includes("#q{"), false);

function decodeOpen(url) {
  const hash = String(url).split("#")[1] || "";
  const m = /(?:^|&)s=([A-Za-z0-9_-]+)/.exec(hash) || /s=([A-Za-z0-9_-]+)/.exec(String(url));
  if (!m) {
    const path = /\/p\/([^?#]+)/.exec(url);
    return path ? decodeURIComponent(path[1]) : "";
  }
  const json = decodeURIComponent(escape(Buffer.from(m[1].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8")));
  return JSON.parse(json).open || "";
}

async function center(page, selector) {
  await page.evaluate(() => window.__udxSheet && window.__udxSheet(true));
  await page.waitForFunction((sel) => {
    const el = document.querySelector(sel);
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return r.width > 2 && r.height > 2;
  }, selector, { timeout: 8000 });
  const box = await page.locator(selector).first().boundingBox();
  assert.ok(box && box.width > 2 && box.height > 2, selector + " has no box");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, box };
}

async function hold(page, x, y) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.waitForTimeout(640);
  await page.mouse.up();
  await page.waitForTimeout(40);
}

async function tap(page, x, y) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.waitForTimeout(40);
  await page.mouse.up();
  await page.waitForTimeout(60);
}

function menuState() {
  const m = document.getElementById("udxHoldMenu");
  const r = m && !m.hidden ? m.getBoundingClientRect() : null;
  const toast = document.getElementById("udxHoldToast");
  let db = null;
  try { db = JSON.parse(localStorage.getItem("uv3.saved.v1") || "null"); } catch (e) { db = null; }
  const prof = document.getElementById("profile");
  const h1 = document.querySelector("#profile .phead h1");
  return {
    open: !!(m && !m.hidden),
    name: (document.getElementById("udxHoldName") || {}).textContent || "",
    label: m ? m.getAttribute("aria-label") || "" : "",
    role: m ? m.getAttribute("role") || "" : "",
    send: (document.getElementById("udxHoldSend") || {}).textContent || "",
    save: (document.getElementById("udxHoldSave") || {}).textContent || "",
    pressed: (document.getElementById("udxHoldSave") || {}).getAttribute ? document.getElementById("udxHoldSave").getAttribute("aria-pressed") : "",
    active: document.activeElement && document.activeElement.id,
    toast: toast && !toast.hidden ? toast.textContent : "",
    href: location.href,
    profHidden: !prof || prof.hidden,
    h1: h1 ? h1.textContent : "",
    tab: (document.querySelector("#navTabs .nt.on") || {}).id || "",
    popup: document.querySelectorAll(".leaflet-popup").length,
    db,
    vib: window.__vib.slice(),
    copied: window.__copied,
    rect: r && { left: r.left, top: r.top, right: r.right, bottom: r.bottom },
    center: window.__map ? { lat: window.__map.getCenter().lat, lng: window.__map.getCenter().lng, z: window.__map.getZoom() } : null,
    drag: window.__map && window.__map.dragging ? window.__map.dragging.enabled() : null,
  };
}

async function run(browserType) {
  const browser = await browserType.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const tag = browserType.name();
  try {
    await page.addInitScript(() => {
      window.__vib = [];
      window.__copied = "";
      navigator.vibrate = (n) => { window.__vib.push(n); return true; };
      localStorage.removeItem("uv3.saved.v1");
      localStorage.removeItem("uv3.saved.v1.blob");
    });
    await page.goto("http://127.0.0.1:" + port + "/", { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.body && document.body.dataset.ready === "1" && document.querySelector("#list li[data-id]"), null, { timeout: 25000 });
    await page.evaluate(() => window.__udxSheet(true));
    await page.waitForTimeout(200);
    const row = await center(page, "#list li[data-id]");
    const id = await page.locator("#list li[data-id]").first().getAttribute("data-id");
    const before = await page.evaluate(menuState);
    assert.equal(before.profHidden, true, tag + " profile already open");

    await page.mouse.move(row.x, row.y);
    await page.mouse.down();
    await page.mouse.move(row.x + 48, row.y);
    await page.waitForTimeout(640);
    await page.mouse.up();
    let moved = await page.evaluate(menuState);
    assert.equal(moved.open, false, tag + " move opened the menu");
    if (!moved.profHidden) {
      await page.locator("#back").click();
      await page.waitForFunction(() => document.getElementById("profile").hidden, null, { timeout: 8000 });
    }

    await page.mouse.move(row.x, row.y);
    await page.mouse.down();
    await page.evaluate(() => document.getElementById("panel").dispatchEvent(new Event("scroll")));
    await page.waitForTimeout(640);
    await page.mouse.up();
    moved = await page.evaluate(menuState);
    assert.equal(moved.open, false, tag + " scroll opened the menu");
    if (!moved.profHidden) {
      await page.locator("#back").click();
      await page.waitForFunction(() => document.getElementById("profile").hidden, null, { timeout: 8000 });
    }

    const againRow = await center(page, "#list li[data-id]");
    row.x = againRow.x;
    row.y = againRow.y;
    const callout = await page.evaluate(() => {
      const row = document.querySelector("#list li[data-id]");
      const head = document.querySelector("#profile");
      const q = document.getElementById("q");
      const cs = (el) => el ? getComputedStyle(el).getPropertyValue("-webkit-user-select") || getComputedStyle(el).userSelect : "";
      return { row: cs(row), q: cs(q) };
    });
    assert.equal(callout.row, "none", tag + " row selection");
    assert.notEqual(callout.q, "none", tag + " search field selection was suppressed");

    const hrefHold = await page.evaluate(() => location.href);
    const firesBefore = await page.evaluate(() => Number(document.documentElement.dataset.udxHoldFires || "0"));
    await page.evaluate((pt) => new Promise((resolve) => {
      const el = document.querySelector("#list li[data-id]");
      const opt = { bubbles: true, cancelable: true, clientX: pt.x, clientY: pt.y, pointerId: 1, pointerType: "touch", isPrimary: true, button: 0, buttons: 1 };
      el.dispatchEvent(new PointerEvent("pointerdown", opt));
      try {
        const touch = new Touch({ identifier: 1, target: el, clientX: pt.x, clientY: pt.y });
        el.dispatchEvent(new TouchEvent("touchstart", { bubbles: true, cancelable: true, touches: [touch], changedTouches: [touch] }));
      } catch (e) {}
      setTimeout(() => {
        el.dispatchEvent(new PointerEvent("pointerup", { ...opt, buttons: 0 }));
        resolve(1);
      }, 640);
    }), { x: row.x, y: row.y });
    const once = await page.evaluate(menuState);
    const firesOnce = await page.evaluate(() => document.documentElement.dataset.udxHoldFires);
    assert.equal(Number(firesOnce), firesBefore + 1, tag + " hold fired once");
    assert.equal(once.open, true, tag + " one menu");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    await hold(page, row.x, row.y);
    const opened = await page.evaluate(menuState);
    assert.equal(opened.open, true, tag + " row menu");
    assert.equal(opened.role, "menu", tag + " role");
    assert.equal(opened.send, "Send", tag + " send");
    assert.equal(opened.save, "Save", tag + " save");
    assert.ok(opened.name.length > 0, tag + " entity name");
    assert.ok(opened.label.includes(opened.name), tag + " aria label");
    assert.equal(opened.active, "udxHoldSend", tag + " focus");
    assert.equal(opened.href, hrefHold, tag + " long press navigated");
    assert.equal(opened.profHidden, true, tag + " long press clicked the row");
    assert.equal(opened.tab, "navDir", tag + " tab");
    assert.ok(opened.vib.indexOf(12) >= 0, tag + " vibrate");
    assert.ok(opened.rect, tag + " menu box");
    const near = Math.hypot(opened.rect.left - row.x, (opened.rect.top + opened.rect.bottom) / 2 - row.y);
    assert.ok(near < 280, tag + " menu not next to the press " + near);

    await page.evaluate(() => {
      window.__copied = "";
      const deny = () => Promise.reject(Object.assign(new Error("denied"), { name: "NotAllowedError" }));
      Object.defineProperty(navigator, "share", { configurable: true, writable: true, value: deny });
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t) => { window.__copied = t; } } });
    });
    await page.locator("#udxHoldSend").click();
    await page.waitForFunction(() => {
      const t = document.getElementById("udxHoldToast");
      return t && !t.hidden && t.textContent === "Link copied";
    }, null, { timeout: 3000 });
    const sent = await page.evaluate(menuState);
    assert.equal(sent.toast, "Link copied", tag + " toast");
    assert.equal(sent.open, false, tag + " menu stayed after send");
    assert.equal(decodeOpen(sent.copied), id, tag + " copied link " + sent.copied);

    await hold(page, row.x, row.y);
    await page.evaluate(() => {
      const t = document.getElementById("udxHoldToast");
      if (t) t.hidden = true;
      Object.defineProperty(navigator, "share", { configurable: true, writable: true, value: () => Promise.reject(Object.assign(new Error("abort"), { name: "AbortError" })) });
    });
    const copiedBefore = await page.evaluate(() => window.__copied);
    await page.locator("#udxHoldSend").click();
    await page.waitForTimeout(80);
    const aborted = await page.evaluate(menuState);
    assert.equal(aborted.open, true, tag + " abort closed the menu");
    assert.equal(aborted.toast, "", tag + " abort toasted");
    assert.equal(aborted.copied, copiedBefore, tag + " abort copied");

    await page.locator("#udxHoldSave").click();
    const saved = await page.evaluate(menuState);
    assert.equal(saved.save, "Saved", tag + " saved label");
    assert.equal(saved.pressed, "true", tag + " aria-pressed");
    assert.equal(saved.db && saved.db.v, 1, tag + " store");
    assert.equal(saved.db.order.length, 1, tag + " one preset");
    const preset = saved.db.items[saved.db.order[0]];
    assert.equal(preset.kind, "view");
    assert.ok(preset.ref.inst.indexOf(id) >= 0, tag + " inst");
    await page.locator("#udxHoldSave").click();
    const again = await page.evaluate(menuState);
    assert.equal(again.db.order.length, 1, tag + " duplicate");
    assert.equal(again.db.order[0], saved.db.order[0], tag + " same id");
    assert.equal(again.save, "Saved", tag + " stayed saved");

    await page.locator("#udxHoldSend").focus();
    await page.keyboard.press("ArrowDown");
    assert.equal(await page.evaluate(() => document.activeElement.id), "udxHoldSave", tag + " arrow");
    await page.keyboard.press("Escape");
    assert.equal((await page.evaluate(menuState)).open, false, tag + " escape");

    await hold(page, row.x, row.y);
    await page.mouse.click(20, 20);
    const outside = await page.evaluate(menuState);
    assert.equal(outside.open, false, tag + " outside tap");
    assert.equal(outside.profHidden, true, tag + " outside tap opened a profile");

    await page.waitForTimeout(1000);
    const hrefBeforeTap = await page.evaluate(() => location.href);
    await tap(page, row.x, row.y);
    await page.waitForFunction(() => {
      const h = document.querySelector("#profile .phead h1");
      const p = document.getElementById("profile");
      return h && p && !p.hidden && h.textContent;
    }, null, { timeout: 15000 });
    const prof = await page.evaluate(menuState);
    assert.equal(prof.profHidden, false, tag + " quick tap");
    assert.notEqual(prof.href, hrefBeforeTap, tag + " quick tap did not navigate");
    assert.ok(prof.h1.length > 0, tag + " header");

    const head = await center(page, "#profile .phead h1");
    const hrefHead = prof.href;
    await page.evaluate(() => { navigator.vibrate = undefined; });
    await hold(page, head.x, head.y);
    const header = await page.evaluate(menuState);
    assert.equal(header.open, true, tag + " header menu");
    assert.equal(header.name, header.h1, tag + " header entity");
    assert.equal(header.href, hrefHead, tag + " header navigated");
    assert.equal(header.profHidden, false, tag + " header left the profile");
    await page.keyboard.press("Escape");
    await page.locator("#back").click();
    await page.waitForFunction(() => document.getElementById("profile").hidden && !document.body.dataset.ready || document.getElementById("profile").hidden, null, { timeout: 8000 });

    await page.evaluate(() => window.__udxSheet(false));
    await page.evaluate(`(() => { document.getElementById("dexLyrBtn").click(); document.querySelector('#dexLyr .opt[data-ly="dots"]').click(); window.__udxEt("42"); const dim=document.getElementById("dexLyrDim"); if(dim) dim.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true,cancelable:true})); })()`);
    await page.waitForFunction(() => window.__dexLayer === "dots" && window.__pts && window.__pts._d && window.__pts._d.n > 0, null, { timeout: 25000 });
    const spot = await page.evaluate(() => new Promise((resolve, reject) => {
      const map = window.__map;
      const d = window.__pts._d;
      const lat = (wy) => { const n = Math.PI * (1 - 2 * wy); return Math.atan(Math.sinh(n)) * 180 / Math.PI; };
      const lon = (wx) => wx * 360 - 180;
      const i = Math.min(d.n - 1, Math.floor(d.n / 3));
      map.setView(L.latLng(lat(d.wy[i]), lon(d.wx[i])), 16, { animate: false });
      const t0 = Date.now();
      const tick = () => {
        const cp = map.latLngToContainerPoint(map.getCenter());
        const hit = window.__pts.hit(cp.x, cp.y);
        if (hit && hit.i != null && !hit.zoom && !hit.k) {
          const c = map.getCenter();
          resolve({ x: cp.x, y: cp.y, lat: c.lat, lng: c.lng, z: map.getZoom() });
          return;
        }
        if (Date.now() - t0 > 12000) reject(new Error("no map point"));
        else setTimeout(tick, 80);
      };
      tick();
    }));
    const mapBox = await page.locator("#map").boundingBox();
    const mx = mapBox.x + spot.x;
    const my = mapBox.y + spot.y;
    const cam = await page.evaluate(menuState);
    await hold(page, mx, my);
    const pointed = await page.evaluate(menuState);
    assert.equal(pointed.open, true, tag + " map menu");
    assert.ok(pointed.name.length > 0, tag + " map entity");
    assert.equal(pointed.popup, 0, tag + " map long press opened a popup");
    assert.ok(pointed.center, tag + " center");
    assert.ok(Math.abs(pointed.center.lat - cam.center.lat) < 1e-4, tag + " pan lat");
    assert.ok(Math.abs(pointed.center.lng - cam.center.lng) < 1e-4, tag + " pan lng");
    assert.equal(pointed.center.z, cam.center.z, tag + " zoom");
    assert.equal(pointed.drag, true, tag + " drag left disabled");
    const mapId = pointed.name;
    await page.locator("#udxHoldSave").click();
    await page.locator("#udxHoldSave").click();
    const mapSaved = await page.evaluate(menuState);
    const ids = mapSaved.db.order.map((pid) => {
      const p = mapSaved.db.items[pid];
      return (p.ref.inst || [])[0] || (p.ref.ultredex && p.ref.ultredex.open) || "";
    });
    assert.equal(new Set(ids).size, ids.length, tag + " map duplicate ids " + ids.join(","));
    assert.ok(ids.length >= 1 && ids.length <= 2, tag + " map save count " + ids.length);
    assert.equal(mapSaved.save, "Saved", tag + " map saved state");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
    await tap(page, mx, my);
    await page.waitForFunction(() => document.querySelector(".leaflet-popup-content [data-open]"), null, { timeout: 8000 });
    const popped = await page.evaluate(() => {
      const a = document.querySelector(".leaflet-popup-content [data-open]");
      return a ? a.getAttribute("data-open") : "";
    });
    assert.ok(popped.length > 0, tag + " quick tap map point");
    assert.ok(mapId.length > 0, tag + " map name");
    console.log("dex279 hold " + tag + " row " + id + " map " + popped);
  } finally {
    await browser.close();
  }
}

const server = await startServer();
const port = server.port;
try {
  for (const type of [chromium, webkit]) await run(type);
} finally {
  await server.close();
}
console.log("dex279 press-and-hold: menu on a row, a map point, and the profile header; send copies; save does not duplicate; a tap still clicks");
