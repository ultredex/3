// dex300: the active location-layer button hides plotted dots and cluster bubbles.
// There is no #bHideDots button. Pennsylvania, desktop and phone, Chromium and
// WebKit. Hiding sets visibility to none on every point, cluster, and
// cluster-count layer, including a layer added after the toggle and dots drawn
// by a later pan. Tapping the button again restores them. The list, filters,
// selection, and URL stay put, and the point source stays on the map.
import { readFileSync } from "node:fs";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";
import { startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, "../public");
const app = readFileSync(join(pub, "app.js"), "utf8");
const id = app.match(/Qo="(dex\d+)"/)[1];
assert.equal(id, "dex300");
assert.equal(app.includes("bHideDots"), false, "the hide-dots button is gone");
assert.equal(app.includes("Hide plotted dots"), false);
assert.match(app, /if\(!udxDotsOff\)\{udxDotsOff=!0;mark\(\);syncPane\(\)/);
assert.match(app, /x\.getPane\("udxPts"\)/);
assert.match(app, /DomUtil\.setOpacity\(pane,udxDotsOff\?0:1\)/);
assert.match(app, /layer\.setOpacity\(udxDotsOff\?0:1\)/);
assert.match(app, /x\.eachLayer/);
assert.equal(app.includes("setLayoutProperty"), false, "the map is Leaflet");
assert.match(app, /udxDotsOff/);
const clickAt = app.indexOf('btn.addEventListener("click"');
const click = app.slice(clickAt, app.indexOf('opts.addEventListener("pointerover"', clickAt));
assert.equal(click.includes("removeLayer"), false, "hide removes a layer");
assert.equal(click.includes("history."), false, "hide writes the URL");
assert.equal(click.includes("location."), false, "hide writes the URL");

const VIEWS = [
  { name: "desktop", width: 1280, height: 800 },
  { name: "mobile", width: 390, height: 844 },
];

const LAYERS = `(() => {
  const map = window.__map;
  const out = [];
  const pane = map && map.getPane ? map.getPane("udxPts") : null;
  if (pane) {
    const hidden = getComputedStyle(pane).visibility === "hidden" || parseFloat(pane.style.opacity) === 0;
    const canvases = [...pane.querySelectorAll("canvas")];
    for (const c of canvases) {
      const kinds = (c.dataset.udxKind || "point cluster cluster-count").split(/\\s+/);
      const cv = getComputedStyle(c).visibility === "hidden" || hidden;
      for (const kind of kinds) out.push({ id: "udxPts-" + kind, kind, vis: cv ? "none" : "visible", via: "canvas" });
    }
  }
  return out;
})()`;

const STATE = `(() => {
  const on = document.querySelector("#list li.hl, #list li.on");
  const btn = document.getElementById("dexLyrBtn");
  const r = btn.getBoundingClientRect();
  const open = document.getElementById("dexLyr").classList.contains("open");
  const buttons = [...document.querySelectorAll("#dexLyr .opt, #dexLyrBtn")];
  return {
    href: location.pathname + location.search + location.hash,
    q: document.getElementById("q").value,
    gq: document.getElementById("gq").value,
    dex: document.getElementById("dexBtn").textContent,
    layer: document.body.dataset.dexLayer || "",
    list: document.querySelectorAll("#list li").length,
    sel: on ? (on.dataset.id || on.textContent || "") : "",
    pts: document.body.dataset.pts || "",
    pressed: btn.classList.contains("on") ? "false" : "true",
    label: btn.getAttribute("aria-label"),
    hideGone: !document.getElementById("bHideDots"),
    open, nButtons: open ? buttons.length : buttons.filter((b) => b.id === "dexLyrBtn" || getComputedStyle(b).visibility !== "hidden").length,
    w: r.width, h: r.height,
    x: r.left, y: r.top, right: r.right, bottom: r.bottom,
  };
})()`;

const LAYOUT = `(() => {
  const box = (el) => {
    if (!el || el.hidden) return null;
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (s.display === "none" || s.visibility === "hidden" || r.width < 1 || r.height < 1) return null;
    return { x: r.left, y: r.top, right: r.right, bottom: r.bottom, w: r.width, h: r.height };
  };
  const btn = box(document.getElementById("dexLyrBtn"));
  const names = ["boundGap", "boundWarn", "dexLyr", "bLyr", "bGlobe", "bSearch", "bInst", "barSearch", "barBottom", "navTabs"];
  const obs = names.map((n) => [n, box(document.getElementById(n))]);
  for (const el of document.querySelectorAll(".leaflet-control-attribution, .udxCredits, .esria")) obs.push(["attribution", box(el)]);
  return { btn, obs, vw: innerWidth, vh: innerHeight };
})()`;

function overlaps(a, b) {
  if (!a || !b) return false;
  return Math.min(a.right, b.right) - Math.max(a.x, b.x) > 0.5
    && Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y) > 0.5;
}

const server = await startServer();
const url = `http://127.0.0.1:${server.port}/`;
mkdirSync("/opt/cursor/artifacts", { recursive: true });

async function run(engine, browserType, view) {
  const browser = await browserType.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: view.width, height: view.height } });
  const where = engine + " " + view.name;
  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForFunction(
      () => document.body && document.body.dataset.map === "1" && window.__map && document.getElementById("dexLyrBtn") && !document.getElementById("bHideDots") && window.__udxSetParent,
      null,
      { timeout: 45000 },
    );
    await page.evaluate(() => window.__udxSetParent("wikidata:Q37158"));
    await page.evaluate(() => {
      const menu = document.getElementById("geoMenu");
      const item = document.createElement("div");
      item.className = "mi";
      item.dataset.k = "42";
      menu.append(item);
      item.click();
      item.remove();
    });
    await page.waitForFunction(() => {
      const gq = document.getElementById("gq");
      return gq && /Pennsylvania/i.test(gq.value || gq.placeholder || "");
    }, null, { timeout: 20000 });
    await page.evaluate(() => window.__map.setView([39.95, -75.16], 8, { animate: false }));
    await page.waitForFunction(() => {
      const pane = document.querySelector(".leaflet-udxPts-pane");
      const c = pane && pane.querySelector("canvas");
      if (!c || !c.width) return false;
      const ctx = c.getContext("2d");
      const sx = Math.max(4, Math.floor(c.width / 70));
      const sy = Math.max(4, Math.floor(c.height / 70));
      for (let y = 0; y < c.height; y += sy) {
        const row = ctx.getImageData(0, y, c.width, 1).data;
        for (let x = 0; x < c.width; x += sx) if (row[x * 4 + 3] > 16) return true;
      }
      return false;
    }, null, { timeout: 30000 });

    const beforeLayers = await page.evaluate(LAYERS);
    assert.ok(beforeLayers.length >= 3, where + " point layers " + JSON.stringify(beforeLayers));
    assert.ok(beforeLayers.some((l) => l.kind === "point"), where + " missing point layer");
    assert.ok(beforeLayers.some((l) => l.kind === "cluster"), where + " missing cluster layer");
    assert.ok(beforeLayers.some((l) => l.kind === "cluster-count"), where + " missing cluster-count layer");
    assert.ok(beforeLayers.every((l) => l.vis === "visible"), where + " layers started hidden " + JSON.stringify(beforeLayers));

    const before = await page.evaluate(STATE);
    assert.equal(before.hideGone, true, where + " hide button is in the DOM");
    assert.equal(before.pressed, "false", where + " layer starts off");
    assert.equal(before.label, "Bubbles", where + " aria-label");
    assert.ok(before.w >= 44 && before.h >= 44, where + " touch target " + before.w + "x" + before.h);
    assert.ok(Math.abs(before.w - before.h) < 1.5, where + " control is not a circle");

    const layout = await page.evaluate(LAYOUT);
    assert.ok(layout.btn, where + " layer button is not shown");
    assert.ok(layout.btn.x >= -0.5 && layout.btn.y >= -0.5 && layout.btn.right <= layout.vw + 0.5 && layout.btn.bottom <= layout.vh + 0.5, where + " layer button leaves the screen");
    assert.ok(Math.abs(layout.btn.w - layout.btn.h) < 1.5, where + " layer button is not a circle");

    if (engine === "chromium") {
      const shot = view.name === "mobile" ? "hide-dots-mobile-on.png" : "hide-dots-desktop-on.png";
      await page.screenshot({ path: join("/opt/cursor/artifacts", shot) });
    }

    const ink = () => page.evaluate(() => {
      const c = document.querySelector(".leaflet-udxPts-pane canvas");
      if (!c || !c.width) return 0;
      const ctx = c.getContext("2d");
      const sx = Math.max(6, Math.floor(c.width / 40));
      const sy = Math.max(6, Math.floor(c.height / 40));
      let n = 0;
      for (let y = 0; y < c.height; y += sy) {
        const row = ctx.getImageData(0, y, c.width, 1).data;
        for (let x = 0; x < c.width; x += sx) if (row[x * 4 + 3] > 16) n++;
      }
      return n;
    });
    const ink0 = await ink();
    assert.ok(ink0 > 0, where + " nothing painted before hide");

    await page.locator("#dexLyrBtn").click();
    await page.locator("#dexLyrBtn").click();
    const hiddenLayers = await page.evaluate(LAYERS);
    assert.equal(hiddenLayers.length, beforeLayers.length, where + " layer set changed on hide");
    assert.ok(hiddenLayers.every((l) => l.vis === "none"), where + " a layer stayed visible " + JSON.stringify(hiddenLayers));
    const hidden = await page.evaluate(STATE);
    assert.equal(hidden.pressed, "true");
    assert.equal(hidden.label, "Bubbles");
    assert.equal(hidden.open, true, where + " menu closed on deselect");
    assert.equal(hidden.nButtons, 3, where + " open menu is not 3 buttons");
    assert.deepEqual(
      { href: hidden.href, q: hidden.q, gq: hidden.gq, dex: hidden.dex, layer: hidden.layer, list: hidden.list, sel: hidden.sel },
      { href: before.href, q: before.q, gq: before.gq, dex: before.dex, layer: before.layer, list: before.list, sel: before.sel },
      where + " list, filters, selection, or URL changed",
    );
    assert.equal(await page.evaluate(() => !!document.querySelector(".leaflet-udxPts-pane canvas")), true, where + " point canvas was removed");

    await page.evaluate(() => {
      window.__map.setView([40.44, -79.99], 12, { animate: false });
    });
    await page.waitForFunction(() => {
      const c = document.querySelector(".leaflet-udxPts-pane canvas");
      return c && c.dataset.udxKind && getComputedStyle(c).visibility === "hidden";
    }, null, { timeout: 20000 });
    await page.waitForTimeout(600);
    const panned = await page.evaluate(LAYERS);
    assert.ok(panned.length >= beforeLayers.length, where + " pan dropped a point layer");
    assert.ok(panned.every((l) => l.vis === "none"), where + " a layer loaded by the pan is visible " + JSON.stringify(panned));
    const late = await page.evaluate(() => {
      const pane = document.querySelector(".leaflet-udxPts-pane");
      const extra = document.createElement("canvas");
      extra.className = "udx-pts";
      extra.dataset.udxKind = "point cluster cluster-count";
      extra.width = 8;
      extra.height = 8;
      pane.appendChild(extra);
      return new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => {
        const kinds = (extra.dataset.udxKind || "").split(/\s+/);
        const vis = getComputedStyle(extra).visibility;
        extra.remove();
        res({ kinds, vis });
      })));
    });
    assert.deepEqual(late.kinds.filter(Boolean).sort(), ["cluster", "cluster-count", "point"]);
    assert.equal(late.vis, "hidden", where + " a layer added after the toggle was visible");
    const afterPan = await page.evaluate(STATE);
    assert.deepEqual(
      { href: afterPan.href, q: afterPan.q, gq: afterPan.gq, dex: afterPan.dex, layer: afterPan.layer, list: afterPan.list, sel: afterPan.sel },
      { href: before.href, q: before.q, gq: before.gq, dex: before.dex, layer: before.layer, list: before.list, sel: before.sel },
      where + " pan while hidden changed list state",
    );

    await page.locator("#dexLyrBtn").click();
    const restored = await page.evaluate(LAYERS);
    assert.ok(restored.length >= 3, where + " restore dropped layers");
    assert.ok(restored.every((l) => l.vis === "visible"), where + " restore left a layer hidden " + JSON.stringify(restored));
    const shown = await page.evaluate(STATE);
    assert.equal(shown.pressed, "false");
    assert.equal(shown.label, "Bubbles");
    assert.deepEqual(
      { href: shown.href, q: shown.q, gq: shown.gq, dex: shown.dex, layer: shown.layer, list: shown.list, sel: shown.sel },
      { href: before.href, q: before.q, gq: before.gq, dex: before.dex, layer: before.layer, list: before.list, sel: before.sel },
    );
    await page.waitForFunction(() => {
      const c = document.querySelector(".leaflet-udxPts-pane canvas");
      if (!c || getComputedStyle(c).visibility === "hidden") return false;
      const ctx = c.getContext("2d");
      const sx = Math.max(4, Math.floor(c.width / 70));
      const sy = Math.max(4, Math.floor(c.height / 70));
      for (let y = 0; y < c.height; y += sy) {
        const row = ctx.getImageData(0, y, c.width, 1).data;
        for (let x = 0; x < c.width; x += sx) if (row[x * 4 + 3] > 16) return true;
      }
      return false;
    }, null, { timeout: 20000 });

    if (engine === "chromium") {
      await page.locator("#dexLyrBtn").click();
      const shot = view.name === "mobile" ? "hide-dots-mobile-off.png" : "hide-dots-desktop-off.png";
      await page.screenshot({ path: join("/opt/cursor/artifacts", shot) });
      await page.locator("#dexLyrBtn").click();
    }
    console.log(`${id} hide dots ${where}: ${beforeLayers.length} layers, target ${Math.round(before.w)}px, list ${before.list}`);
  } finally {
    await browser.close();
  }
}

try {
  for (const engine of [["chromium", chromium], ["webkit", webkit]]) {
    for (const view of VIEWS) await run(engine[0], engine[1], view);
  }
} finally {
  await server.close();
}
console.log(id + " hide dots: chromium and webkit, desktop and mobile, PA");
