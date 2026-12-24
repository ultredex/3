// dex279: a trackpad pinch over the map zooms the map, anchored at the cursor,
// and does not zoom the page. Chromium/Edge/Firefox deliver that pinch as a
// wheel event with ctrlKey. Safari delivers gesturestart/change/end. A wheel
// without ctrlKey still pans. The same pinch on a fixed bar or round button
// is handled too. A ctrl+wheel on the list is left alone. Finger pinch stays
// on Leaflet touchZoom.
import assert from "node:assert/strict";
import { lstatSync, mkdirSync, readFileSync, readlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, webkit } from "playwright";
import { startServer } from "./udx_page.mjs";
import { ensureLocalBoot } from "./minify_boot.mjs";

await ensureLocalBoot();

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, "../public");
const app = readFileSync(join(pub, "app.js"), "utf8");
const html = readFileSync(join(pub, "index.html"), "utf8");
const pinch = app.slice(app.indexOf("function udxPinch"), app.indexOf("function wc()"));

assert.ok(pinch.startsWith("function udxPinch"), "udxPinch missing");
assert.match(app, /Qo="dex300"/);
assert.match(html, /<!-- dex300 -->/);
assert.match(html, /<title>Ultredex<\/title>/);
assert.match(html, /id="build" title="Ultredex"/);
assert.match(html, /name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover"/);
assert.match(pinch, /addEventListener\("wheel",onWheel,wopt\)/);
assert.match(pinch, /wopt=\{passive:!1\}/);
assert.match(pinch, /addEventListener\("gesturestart",gStart,gopt\)/);
assert.match(pinch, /addEventListener\("gesturechange",gChange,gopt\)/);
assert.match(pinch, /addEventListener\("gestureend",gEnd,gopt\)/);
assert.match(pinch, /gopt=\{passive:!1,capture:!0\}/);
assert.match(pinch, /scrollWheelZoom&&map\.scrollWheelZoom\.disable\(\)/);
assert.equal(pinch.includes("touchZoom.disable"), false);
assert.equal(app.includes("touchZoom:!1"), false);
const src = html.match(/src="(\/app\.dex300\.[0-9a-f]{32}\.js)"/);
assert.ok(src, "hashed script missing");
assert.equal(lstatSync(join(pub, src[1].slice(1))).isSymbolicLink(), false);
assert.equal(readFileSync(join(pub, src[1].slice(1)), "utf8").includes('Qo="dex300"'), true);

const PROBE = `(() => {
  const map = window.__map;
  const root = map.getContainer();
  const je = () => {
    const d = window.devicePixelRatio || 1;
    const ua = navigator.userAgent || "";
    const pl = navigator.platform || "";
    return /Linux/.test(pl) && /Chrome|Chromium|Edg\\//.test(ua) ? d : /Mac/.test(pl) ? 3 * d : 2 * d;
  };
  const scale = () => (window.visualViewport ? window.visualViewport.scale : 1);
  const bars = () => {
    const out = {};
    for (const id of ["barSearch", "barGeo", "barTopic", "barBottom", "navTabs", "rail2"]) {
      const r = document.getElementById(id).getBoundingClientRect();
      out[id] = [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
    }
    return out;
  };
  const zoom = () => map.getZoom();
  const center = () => { const c = map.getCenter(); return { lat: c.lat, lng: c.lng }; };
  const fireWheel = (el, o) => {
    const ev = new WheelEvent("wheel", {
      bubbles: true, cancelable: true, ctrlKey: !!o.ctrl, deltaX: o.dx || 0, deltaY: o.dy || 0,
      deltaMode: 0, clientX: o.x, clientY: o.y,
    });
    el.dispatchEvent(ev);
    return ev.defaultPrevented;
  };
  const fireGesture = (el, type, sc, x, y) => {
    const ev = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperties(ev, {
      scale: { value: sc },
      clientX: { value: x },
      clientY: { value: y },
    });
    el.dispatchEvent(ev);
    return ev.defaultPrevented;
  };
  const anchorErr = (x, y, ll) => {
    const back = map.latLngToContainerPoint(ll);
    const pt = map.mouseEventToContainerPoint({ clientX: x, clientY: y });
    return Math.hypot(back.x - pt.x, back.y - pt.y);
  };
  const spot = () => {
    const r = root.getBoundingClientRect();
    const x = Math.round(r.left + r.width * 0.42);
    for (let y = Math.round(r.top + 8); y < r.bottom - 8; y += 6) {
      const el = document.elementFromPoint(x, y);
      if (el && root.contains(el)) return { x, y };
    }
    return null;
  };
  const mid = (el) => {
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
  };
  const at = spot();
  if (!at) throw new Error("no exposed map point");
  const snap0 = map.options.zoomSnap;
  const bars0 = bars();
  const scale0 = scale();
  const touchZoom = !!(map.touchZoom && map.touchZoom.enabled());
  const wheelZoom = !!(map.scrollWheelZoom && map.scrollWheelZoom.enabled());

  const zPan = zoom();
  const cPan = center();
  const p0 = map.latLngToContainerPoint(map.getCenter());
  const panPrevented = fireWheel(root, { dx: 30, dy: 180, x: at.x, y: at.y });
  const p1 = map.latLngToContainerPoint([cPan.lat, cPan.lng]);
  const pan = {
    prevented: panPrevented, dz: zoom() - zPan,
    dx: p1.x - p0.x, dy: p1.y - p0.y,
  };

  const j = je();
  const expected = 120 / (j * 60);
  const zWheel = zoom();
  const llWheel = map.containerPointToLatLng(map.mouseEventToContainerPoint({ clientX: at.x, clientY: at.y }));
  const wheelPrevented = fireWheel(root, { ctrl: true, dy: -120, x: at.x, y: at.y });
  const wheel = {
    prevented: wheelPrevented, dz: zoom() - zWheel, expected,
    px: anchorErr(at.x, at.y, llWheel),
  };

  const zGest = zoom();
  const llGest = map.containerPointToLatLng(map.mouseEventToContainerPoint({ clientX: at.x, clientY: at.y }));
  const g0 = fireGesture(root, "gesturestart", 1, at.x, at.y);
  const g1 = fireGesture(root, "gesturechange", 2, at.x, at.y);
  const g2 = fireGesture(root, "gestureend", 2, at.x, at.y);
  const gesture = {
    prevented: g0 && g1 && g2, dz: zoom() - zGest,
    px: anchorErr(at.x, at.y, llGest),
  };

  const bar = document.getElementById("barSearch");
  const bp = mid(bar);
  const zBar = zoom();
  const llBar = map.containerPointToLatLng(map.mouseEventToContainerPoint({ clientX: bp.x, clientY: bp.y }));
  const barPrevented = fireWheel(bar, { ctrl: true, dy: -120, x: bp.x, y: bp.y });
  const overlayWheel = {
    prevented: barPrevented, dz: zoom() - zBar, expected,
    px: anchorErr(bp.x, bp.y, llBar),
  };

  const btn = document.getElementById("bLyr");
  const lp = mid(btn);
  const zBtn = zoom();
  const llBtn = map.containerPointToLatLng(map.mouseEventToContainerPoint({ clientX: lp.x, clientY: lp.y }));
  const b0 = fireGesture(btn, "gesturestart", 1, lp.x, lp.y);
  const b1 = fireGesture(btn, "gesturechange", 2, lp.x, lp.y);
  const b2 = fireGesture(btn, "gestureend", 2, lp.x, lp.y);
  const overlayGesture = {
    prevented: b0 && b1 && b2, dz: zoom() - zBtn,
    px: anchorErr(lp.x, lp.y, llBtn),
  };

  const list = document.getElementById("list");
  const zOut = zoom();
  const cOut = center();
  const outsidePrevented = fireWheel(list, { ctrl: true, dy: -240, x: 12, y: 12 });
  const outside = {
    prevented: outsidePrevented, dz: zoom() - zOut,
    moved: Math.abs(center().lat - cOut.lat) + Math.abs(center().lng - cOut.lng),
    inMap: root.contains(list),
  };

  const zBarScroll = zoom();
  const cBarScroll = center();
  const barScrollPrevented = fireWheel(bar, { dy: 90, x: bp.x, y: bp.y });
  const barScroll = {
    prevented: barScrollPrevented, dz: zoom() - zBarScroll,
    moved: Math.abs(center().lat - cBarScroll.lat) + Math.abs(center().lng - cBarScroll.lng),
  };

  return {
    ua: navigator.userAgent, platform: navigator.platform, dpr: window.devicePixelRatio || 1, je: j,
    title: document.title,
    build: document.getElementById("build").textContent,
    tip: document.getElementById("build").title,
    touchZoom, wheelZoom, snap0, snap1: map.options.zoomSnap,
    scale0, scale1: scale(), bars0, bars1: bars(),
    pan, wheel, gesture, overlayWheel, overlayGesture, outside, barScroll,
  };
})()`;

function near(actual, expected, slack, label) {
  assert.ok(Math.abs(actual - expected) <= slack, `${label}: ${actual} expected ${expected} ± ${slack}`);
}

function sameBars(a, b) {
  assert.deepEqual(a, b, "fixed bars moved: " + JSON.stringify({ before: a, after: b }));
}

function check(engine, r) {
  assert.equal(r.title, "Ultredex", engine + " page title");
  assert.equal(r.build, "dex300", engine + " build label");
  assert.match(r.tip, /^Ultredex · app dex300 · snapshot /);
  assert.equal(r.touchZoom, true, engine + " touchZoom disabled");
  assert.equal(r.wheelZoom, false, engine + " scrollWheelZoom still zooms every wheel");
  assert.equal(r.snap0, r.snap1, engine + " zoomSnap not restored");
  assert.equal(r.scale0, 1, engine + " visualViewport.scale before");
  assert.equal(r.scale1, 1, engine + " visualViewport.scale after");
  sameBars(r.bars0, r.bars1);

  assert.equal(r.pan.prevented, true, engine + " plain wheel default not prevented");
  near(r.pan.dz, 0, 1e-6, engine + " plain wheel changed zoom");
  near(r.pan.dx, -30, 2, engine + " pan x");
  near(r.pan.dy, -180, 2, engine + " pan y");

  assert.equal(r.wheel.prevented, true, engine + " ctrl+wheel default not prevented");
  near(r.wheel.dz, r.wheel.expected, 0.05, engine + " ctrl+wheel zoom");
  assert.ok(r.wheel.dz > 0, engine + " ctrl+wheel did not zoom in");
  assert.ok(r.wheel.px < 1.5, engine + ` ctrl+wheel anchor ${r.wheel.px}px`);

  assert.equal(r.gesture.prevented, true, engine + " gesture default not prevented");
  near(r.gesture.dz, 1, 0.05, engine + " gesture zoom");
  assert.ok(r.gesture.px < 1.5, engine + ` gesture anchor ${r.gesture.px}px`);

  assert.equal(r.overlayWheel.prevented, true, engine + " bar pinch default not prevented");
  near(r.overlayWheel.dz, r.overlayWheel.expected, 0.05, engine + " bar ctrl+wheel zoom");
  assert.ok(r.overlayWheel.px < 1.5, engine + ` bar pinch anchor ${r.overlayWheel.px}px`);

  assert.equal(r.overlayGesture.prevented, true, engine + " button gesture default not prevented");
  near(r.overlayGesture.dz, 1, 0.05, engine + " button gesture zoom");
  assert.ok(r.overlayGesture.px < 1.5, engine + ` button gesture anchor ${r.overlayGesture.px}px`);

  assert.equal(r.outside.inMap, false, engine + " list is inside the map");
  assert.equal(r.outside.prevented, false, engine + " ctrl+wheel outside the map was hijacked");
  near(r.outside.dz, 0, 1e-6, engine + " outside ctrl+wheel changed zoom");
  assert.ok(r.outside.moved < 1e-8, engine + " outside ctrl+wheel moved the map");

  assert.equal(r.barScroll.prevented, false, engine + " plain wheel on a bar was hijacked");
  near(r.barScroll.dz, 0, 1e-6, engine + " plain wheel on a bar zoomed");
  assert.ok(r.barScroll.moved < 1e-8, engine + " plain wheel on a bar panned the map");

  console.log(
    `${engine}: ctrl+wheel dz ${r.wheel.dz.toFixed(3)} (je ${r.je}) anchor ${r.wheel.px.toFixed(2)}px; ` +
    `gesture dz ${r.gesture.dz.toFixed(3)} anchor ${r.gesture.px.toFixed(2)}px; ` +
    `pan ${r.pan.dx.toFixed(1)},${r.pan.dy.toFixed(1)}; ` +
    `bar pinch dz ${r.overlayWheel.dz.toFixed(3)}; button gesture dz ${r.overlayGesture.dz.toFixed(3)}; ` +
    `outside prevented ${r.outside.prevented}; scale ${r.scale1}; touchZoom on`,
  );
}

const server = await startServer();
const url = `http://127.0.0.1:${server.port}/`;
mkdirSync("/opt/cursor/artifacts", { recursive: true });
const shotPath = "/opt/cursor/artifacts/dex279-mobile-map.png";

async function openReady(browserType, viewport) {
  const browser = await browserType.launch({ headless: true });
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on("pageerror", (err) => errors.push(String(err)));
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForFunction(
    () => document.body && document.body.dataset.map === "1" && window.__map && window.__map.getSize().x > 0,
    null,
    { timeout: 45000 },
  );
  await page.waitForTimeout(250);
  return { browser, page, errors };
}

try {
  for (const [name, browserType] of [["chromium", chromium], ["webkit", webkit]]) {
    const { browser, page, errors } = await openReady(browserType, { width: 1280, height: 800 });
    try {
      const result = await page.evaluate(PROBE);
      check(name, result);
      const fatal = errors.filter((e) => !/map boundaries|Failed to load resource|net::|Load failed/i.test(e));
      assert.deepEqual(fatal, [], name + " page errors " + fatal.join(" | "));
    } finally {
      await browser.close();
    }
  }

  const mobile = await openReady(chromium, { width: 390, height: 844 });
  try {
    await mobile.page.waitForFunction(() => {
      const imgs = [...document.querySelectorAll("#map img.leaflet-tile")];
      const canv = document.querySelectorAll("#map canvas.leaflet-tile").length;
      return (imgs.length + canv) > 0 && imgs.every((img) => img.classList.contains("leaflet-tile-loaded"));
    }, null, { timeout: 20000 }).catch(() => {});
    await mobile.page.waitForTimeout(400);
    const view = await mobile.page.evaluate(() => {
      const map = document.getElementById("map").getBoundingClientRect();
      const search = document.getElementById("barSearch").getBoundingClientRect();
      const nav = document.getElementById("navTabs").getBoundingClientRect();
      return {
        title: document.title,
        map: document.body.dataset.map,
        w: Math.round(map.width),
        h: Math.round(map.height),
        searchY: Math.round(search.y),
        navBottom: Math.round(nav.bottom),
        tiles: document.querySelectorAll("#map .leaflet-tile-loaded, #map canvas").length,
        scale: window.visualViewport ? window.visualViewport.scale : 1,
      };
    });
    assert.equal(view.title, "Ultredex");
    assert.equal(view.map, "1");
    assert.equal(view.scale, 1);
    assert.equal(view.w, 390);
    assert.equal(view.h, 844);
    assert.ok(view.searchY <= 2, "search bar left the top");
    assert.ok(view.navBottom >= 840, "nav left the bottom");
    assert.ok(view.tiles > 0, "mobile map did not paint");
    await mobile.page.screenshot({ path: shotPath });
    console.log(`mobile 390x844 map painted (${view.tiles} tiles) ${shotPath}`);
  } finally {
    await mobile.browser.close();
  }
} finally {
  await server.close();
}

console.log("dex279 map pinch: chromium ctrl+wheel and webkit gesture both zoom the map; plain wheel pans; outside wheel is not hijacked");
