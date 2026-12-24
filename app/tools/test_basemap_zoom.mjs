// dex186: the Esri street basemap stays visible at the closest zooms.
// Past the last real tile, the map scales that tile instead of asking Esri
// for a zoom it answers with a grey placeholder. A load handler must not
// hide the tiles already on screen.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, "../public");
const app = readFileSync(join(pub, "app.js"), "utf8");
const start = app.indexOf("function udxAddEsriBasemap");
const end = app.indexOf("function udxInstallCredits");
assert.ok(start >= 0 && end > start, "udxAddEsriBasemap is in app.js");
const fn = app.slice(start, end);

assert.match(fn, /maxNativeZoom:18/);
assert.match(fn, /detectRetina:!0/);
assert.match(fn, /maxZoom:22/);
assert.match(fn, /updateWhenZooming:!1/);
assert.match(fn, /updateWhenIdle:!0/);
assert.match(fn, /keepBuffer:4/);
assert.match(app, /L\.map\("map",\{[^}]*maxZoom:22/);
assert.equal(fn.includes("tileloadstart"), false, "basemap hides other zooms when a tile starts loading");
assert.equal(fn.includes("visibility"), false, "basemap sets tile visibility from the load handler");
assert.equal(fn.includes("zoomend"), false, "basemap hides other zooms on zoomend");

function makeEl(tag, document) {
  const el = {
    tagName: String(tag).toUpperCase(),
    nodeType: 1,
    style: {},
    className: "",
    classList: { add() {}, remove() {}, contains() { return false; }, toggle() {} },
    children: [],
    childNodes: [],
    attributes: {},
    innerHTML: "",
    textContent: "",
    id: "",
    parentNode: null,
    ownerDocument: document,
    appendChild(c) { this.children.push(c); this.childNodes.push(c); if (c) c.parentNode = this; return c; },
    removeChild(c) {
      this.children = this.children.filter((x) => x !== c);
      this.childNodes = this.childNodes.filter((x) => x !== c);
      if (c) c.parentNode = null;
      return c;
    },
    insertBefore(c) { return this.appendChild(c); },
    setAttribute(k, v) { this.attributes[k] = String(v); if (k === "id") this.id = String(v); },
    getAttribute(k) { return this.attributes[k] ?? null; },
    removeAttribute(k) { delete this.attributes[k]; },
    hasAttribute(k) { return k in this.attributes; },
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() { return true; },
    getBoundingClientRect() { return { left: 0, top: 0, right: 1024, bottom: 768, width: 1024, height: 768, x: 0, y: 0 }; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    contains(c) { return this.children.includes(c); },
    cloneNode() { return makeEl(tag, document); },
    focus() {},
    blur() {},
    setPointerCapture() {},
    releasePointerCapture() {},
  };
  for (const p of ["offsetWidth", "clientWidth", "scrollWidth"]) Object.defineProperty(el, p, { configurable: true, get() { return 1024; } });
  for (const p of ["offsetHeight", "clientHeight", "scrollHeight"]) Object.defineProperty(el, p, { configurable: true, get() { return 768; } });
  return el;
}

const document = {
  documentElement: null,
  body: null,
  head: null,
  createElement(t) { return makeEl(t, document); },
  createElementNS(_ns, t) { return makeEl(t, document); },
  createDocumentFragment() {
    const frag = makeEl("#fragment", document);
    frag.nodeType = 11;
    return frag;
  },
  getElementById() { return null; },
  querySelector() { return null; },
  addEventListener() {},
  removeEventListener() {},
  createTextNode(t) { return { nodeType: 3, textContent: String(t) }; },
};
document.documentElement = document.createElement("html");
document.body = document.createElement("body");
document.head = document.createElement("head");
document.documentElement.appendChild(document.body);
document.body.dataset = {};

const window = {
  document,
  devicePixelRatio: 2,
  screen: { deviceXDPI: 192, logicalXDPI: 96 },
  navigator: {
    userAgent: "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15",
    platform: "iPad",
    maxTouchPoints: 5,
  },
  location: { href: "https://ultredex.test/", protocol: "https:", host: "ultredex.test" },
  addEventListener() {},
  removeEventListener() {},
  getComputedStyle() { return { getPropertyValue() { return ""; } }; },
  requestAnimationFrame(fn) { return setTimeout(() => fn(Date.now()), 0); },
  cancelAnimationFrame(id) { clearTimeout(id); },
  setTimeout,
  clearTimeout,
  setInterval,
  clearInterval,
  innerWidth: 1024,
  innerHeight: 768,
  pageXOffset: 0,
  pageYOffset: 0,
  HTMLElement: function HTMLElement() {},
  SVGElement: function SVGElement() {},
  Node: function Node() {},
  Element: function Element() {},
  Image() { return document.createElement("img"); },
  console,
  performance: { now: () => Date.now() },
};
window.window = window;
window.self = window;
window.top = window;
window.parent = window;
window.globalThis = window;

const context = vm.createContext(window);
vm.runInContext(readFileSync(join(pub, "lib/leaflet.js"), "utf8"), context, { filename: "leaflet.js" });
context.L = context.leaflet;
assert.equal(context.L.Browser.retina, true, "the iPad check needs a retina Leaflet");
vm.runInContext(`${fn}\nglobalThis.udxAddEsriBasemap = udxAddEsriBasemap;`, context);

const urls = [];
const orig = context.L.TileLayer.prototype.createTile;
context.L.TileLayer.prototype.createTile = function (coords, done) {
  urls.push(this.getTileUrl(coords));
  return orig.call(this, coords, done);
};

const el = document.createElement("div");
document.body.appendChild(el);
const map = context.L.map(el, {
  minZoom: 2,
  maxZoom: 22,
  zoomAnimation: false,
  fadeAnimation: false,
}).setView([40.71, -74.0], 22);
context.udxAddEsriBasemap(map);

const zs = urls.map((u) => {
  const m = String(u).match(/\/tile\/(\d+)\//);
  assert.ok(m, `tile url ${u}`);
  return Number(m[1]);
});
assert.ok(zs.length > 0, "map zoom 22 requested street tiles");
assert.ok(zs.every((z) => z <= 19), `tile zoom exceeded 19: ${[...new Set(zs)].join(",")}`);
assert.equal(Math.max(...zs), 19, "retina overzoom still asks Esri for the last real tile");

let layer = null;
map.eachLayer((l) => { if (typeof l.getTileUrl === "function") layer = l; });
assert.ok(layer, "street layer was added");
assert.equal(layer.options.maxNativeZoom, 18);
assert.equal(layer.options.maxZoom, 22);
assert.equal(layer.options.detectRetina, true);
assert.equal(layer.options.updateWhenZooming, false);
assert.equal(layer.options.updateWhenIdle, true);
assert.equal(layer.options.keepBuffer, 4);
assert.equal(layer.options.zoomOffset, 1);
assert.equal(layer._tileZoom, 18);
assert.equal(map.getZoom(), 22);
assert.equal(map.getMaxZoom(), 22);
assert.equal(document.body.dataset.basemap, "1");

const previous = document.createElement("div");
previous.style.visibility = "";
layer._levels[4] = { el: previous };
layer.fire("tileloadstart");
assert.notEqual(previous.style.visibility, "hidden", "a new tile load hid the tiles already on screen");

console.log(`dex198 basemap: zoom 22 uses tile z ${Math.max(...zs)} (${zs.length} tiles), previous zoom stays visible`);
