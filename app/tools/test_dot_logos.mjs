// dex279: each brand's logo is rasterized once into a round sprite. A failed,
// blank, or CORS/ORB-tainted image falls back to the colored dot. URLs come
// from _udxLogo only: the dex row's th via Ie, plus the existing local map.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const here = dirname(fileURLToPath(import.meta.url));
const pts = readFileSync(join(here, "../public/listpts.js"), "utf8");
const app = readFileSync(join(here, "../public/app.js"), "utf8");

assert.match(app, /Qo="dex300"/);
assert.match(pts, /udxLogoZ=8/);
assert.match(pts, /setBrand\(t,i\)/);
assert.match(pts, /this\._fill\|\|"#111"/);
assert.match(pts, /this\._fill\|\|"rgba\(17,17,17,0\.88\)"/);
assert.equal(pts.includes('"#1d4ed8"'), false, "highlight must not paint blue discs over logos");
assert.match(pts, /udxLogoAny\(url\)/);
assert.match(app, /udxLogoZ=8/);
assert.match(pts, /zoom 8/);
assert.match(pts, /y>3e3\?2:y>300\?3:4\.5/);
assert.match(app, /function udxDotLogos\(t\)/);
assert.match(app, /pts=udxDotLogos\(pts\);return udxDotsNote\(pts\?pts\.n:0\),\{bub:null,pts\}/);
assert.match(app, /_udxLogo\(rows\[i\]\)/);

const local = app.match(/function _udxLocalLogo\(t\)\{let e=(\{.*?\});/);
assert.ok(local, "local logo map missing");
assert.deepEqual(JSON.parse(local[1]), {
  "wikidata:Q37158": "/img/logos/starbucks-siren.svg",
  "wikidata:Q38076": "/img/logos/mcdonalds-golden-arches.svg",
});
assert.equal((app.match(/\/img\/logos\//g) || []).length, 2, "no new local logo path");

const md5At = app.indexOf("function udxMd5(");
const ieAt = app.indexOf("function Ie(");
const localAt = app.indexOf("function _udxLocalLogo(");
const logoEnd = app.indexOf("function _udxLocP(");
assert.ok(md5At > 0 && ieAt > md5At && localAt > ieAt && logoEnd > localAt);
const logoSrc = app.slice(md5At, ieAt) + app.slice(ieAt, app.indexOf("function hn(")) + app.slice(localAt, logoEnd);
const logoBox = {
  TextEncoder,
  Uint8Array,
  DataView,
  Math,
  String,
};
vm.createContext(logoBox);
vm.runInContext(logoSrc + "\nthis._udxLogo=_udxLogo;", logoBox);
const logoOf = logoBox._udxLogo;
assert.equal(logoOf({ i: "wikidata:Q37158", th: null }), "/img/logos/starbucks-siren.svg");
assert.equal(logoOf({ i: "wikidata:Q38076", th: null }), "/img/logos/mcdonalds-golden-arches.svg");
for (const row of [
  { i: "wikidata:Q672170", n: "Publix", th: null },
  { i: "wikidata:Q5936320", n: "Wawa", th: null },
  { i: "wikidata:Q41171672", n: "Aldi Süd", th: null },
  { i: "wikidata:Q1508234", n: "Safeway", th: null },
]) {
  assert.equal(logoOf(row), null, row.n + " has no logo and must stay a dot");
}
const seven = logoOf({ i: "wikidata:Q259340", th: "https://commons.wikimedia.org/wiki/Special:FilePath/7-Eleven_logo_2021.svg" });
assert.equal(typeof seven, "string");
assert.match(seven, /thumb\.wikimedia\.org/);
assert.equal(seven.includes("/img/logos/"), false);

const made = [];
function makeCanvas() {
  const rec = [];
  const ctx = {
    _taint: false,
    _blank: false,
    save() { rec.push("save"); },
    restore() { rec.push("restore"); },
    beginPath() { rec.push("begin"); },
    arc() { rec.push("arc"); },
    clip() { rec.push("clip"); },
    scale() {},
    stroke() { rec.push("stroke"); },
    fill() {},
    drawImage(img) {
      rec.push("img");
      if (img && img.taint) ctx._taint = true;
      if (img && img.blank) ctx._blank = true;
    },
    getImageData(_x, _y, w, h) {
      if (ctx._taint) throw new Error("tainted");
      const data = new Uint8ClampedArray(Math.max(4, w * h * 4));
      if (!ctx._blank) {
        const cx = (w / 2) | 0, cy = (h / 2) | 0;
        data[(cy * w + cx) * 4 + 3] = 255;
      }
      return { data };
    },
  };
  Object.defineProperties(ctx, {
    fillStyle: { set() {}, get() { return ""; } },
    strokeStyle: { set() {}, get() { return ""; } },
    lineWidth: { set() {}, get() { return 1; } },
  });
  const canvas = { width: 0, height: 0, getContext() { return ctx; }, ops: rec };
  made.push(canvas);
  return canvas;
}
const images = [];
class FakeImage {
  constructor() {
    this.crossOrigin = "";
    this._src = "";
    images.push(this);
  }
  set src(v) { this._src = v; }
  get src() { return this._src; }
}
const sandbox = {
  Image: FakeImage,
  document: { createElement: makeCanvas },
  Map,
  Set,
  Uint8ClampedArray,
  Math,
  requestAnimationFrame(fn) { return setTimeout(fn, 0); },
  console,
};
vm.createContext(sandbox);
vm.runInContext(pts, sandbox);
const kit = sandbox.UdxPts.logoKit;
assert.equal(kit.zoom, 8);
assert.equal(kit.cap, 4);
assert.equal(sandbox.UdxPts.logoZoom, 8);

const redraws = [];
kit.want(["a.svg", "b.svg", "c.svg", "d.svg", "e.svg", "f.svg"], 4.5, 2, () => redraws.push(1));
assert.equal(images.length, 4, "at most 4 logo fetches run at once");
assert.equal(kit.stat().queued, 2);
assert.equal(kit.stat().busy, 4);
assert.equal(images.every((img) => img.crossOrigin === "anonymous"), true);

images[0].onload();
assert.equal(images.length, 5, "a finished fetch starts the next queued logo");
const sprite = kit.sprite("a.svg", 4.5, 2);
assert.ok(sprite, "a loaded logo becomes a sprite");
assert.equal(kit.sprite("a.svg", 4.5, 2), sprite, "the same brand and size reuses one sprite");
assert.equal(made.length, 1, "the sprite canvas is created once");
assert.ok(sprite.ops.indexOf("clip") >= 0 && sprite.ops.indexOf("clip") < sprite.ops.indexOf("img"), sprite.ops.join(","));
assert.ok(sprite.ops.indexOf("stroke") > sprite.ops.indexOf("img"), "white ring is stroked after the logo");
const again = kit.sprite("a.svg", 3, 2);
assert.notEqual(again, sprite, "a different radius gets its own sprite");
assert.equal(images.filter((img) => img.src === "a.svg").length, 1, "a new radius does not fetch the logo again");

kit.reset();
images.length = 0;
made.length = 0;
kit.want(["gone.svg"], 4.5, 1, () => redraws.push(1));
assert.equal(images.length, 1);
images[0].onerror();
assert.equal(kit.sprite("gone.svg", 4.5, 1), null, "a failed logo falls back to the dot");
const before = images.length;
kit.want(["gone.svg"], 4.5, 1, () => {});
assert.equal(images.length, before, "a failed logo is not fetched again");

kit.want(["taint.svg"], 4.5, 1, () => {});
const tainted = images[images.length - 1];
tainted.taint = true;
tainted.onload();
assert.equal(kit.sprite("taint.svg", 4.5, 1), null, "a CORS/ORB-tainted canvas falls back to the dot");

kit.want(["blank.svg"], 4.5, 1, () => {});
const blank = images[images.length - 1];
blank.blank = true;
blank.onload();
assert.equal(kit.sprite("blank.svg", 4.5, 1), null, "a blank decode falls back to the dot");

console.log("dex279 dot logos: one sprite per brand, failed and tainted images fall back to the dot");
