// dex279: a location dot's popup is the official name from the lpa pack.
// The count line is gone. A null name (the pack's stand-in for "same as
// the org") and a pack that has not loaded yet both show the brand name.
// The link still opens that brand.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { openPage, startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(here, "../public/app.js"), "utf8");
const html = readFileSync(join(here, "../public/index.html"), "utf8");
assert.match(app, /Qo="dex300"/);
assert.match(html, /<!-- dex300 -->/);
assert.equal(app.includes("in total"), false, "the location count line is gone");

const popup = app.slice(app.indexOf("function udxDotName("), app.indexOf("var k=null;async function Ad"));
assert.match(popup, /function udxDotName\(i\)/);
assert.match(popup, /if\(!nm\)return gl\(seg\.st\),null;return nm\.name\[j\]\|\|null/);
assert.match(popup, /<a class="lnk" data-open="\$\{h\(o\.i\)\}"><b>\$\{h\(udxDotName\(n\)\|\|o\.n\)\}<\/b><\/a>/);
const dir = popup.slice(popup.lastIndexOf("return Yi"));
assert.equal(dir.includes('class="muted"'), false);
assert.equal(dir.includes("<br>"), false, "the directory dot popup is one line");
assert.match(popup, /<b>\$\{h\(_e\.name\)\}<\/b>/, "a profile's own points keep their label");

const ORIGIN = process.env.UDX_ORIGIN || "https://ultredex.ultredex.workers.dev";
const UA = { "user-agent": "Mozilla/5.0" };

async function getJSON(path) {
  const res = await fetch(ORIGIN + path, { headers: UA });
  if (!res.ok) throw new Error(`${path} ${res.status}`);
  return res.json();
}

const [lp, lpa, dex] = await Promise.all([
  getJSON("/snap/udx046/lp/35e4df14/s42.json"),
  getJSON("/snap/udx046/lpa/35e4df14.b0855253/s42.json"),
  getJSON("/snap/udx046/search/dex.cd72a872.json"),
]);
assert.equal(lpa.st, "42");
assert.equal(lpa.name.length, lp.dx.length);
assert.equal(lpa.address.length, lp.dx.length);

const brandName = new Map(dex.map((r) => [r.i, r.n]));
const orgAt = [];
lp.o.forEach((id, i) => { for (let n = 0; n < lp.n[i]; n++) orgAt.push(id); });
assert.equal(orgAt.length, lp.dx.length);

let x = 0, y = 0;
const lon = new Float64Array(lp.dx.length), lat = new Float64Array(lp.dy.length);
for (let i = 0; i < lp.dx.length; i++) {
  x += lp.dx[i];
  y += lp.dy[i];
  lon[i] = x / lp.sc;
  lat[i] = y / lp.sc;
}

const named = lpa.name.indexOf("Starbucks Hermitage, E. State Street");
assert.ok(named >= 0, "udx046 still has the Hermitage Starbucks name");
assert.equal(orgAt[named], "wikidata:Q37158");
assert.equal(brandName.get("wikidata:Q37158"), "Starbucks");

let blank = -1, blankGap = -1;
for (let i = 0; i < lpa.name.length; i++) {
  if (lpa.name[i] || orgAt[i] !== "wikidata:Q38076") continue;
  let gap = Infinity;
  for (let j = 0; j < lon.length; j++) {
    if (j === i) continue;
    const dlat = (lat[i] - lat[j]) * 111000;
    const dlon = (lon[i] - lon[j]) * 111000 * Math.cos(lat[i] * Math.PI / 180);
    const d = Math.hypot(dlat, dlon);
    if (d < gap) gap = d;
  }
  if (gap > blankGap) { blankGap = gap; blank = i; }
}
assert.ok(blank >= 0 && blankGap > 500, "a null McDonald's name sits alone on the map");
assert.equal(brandName.get("wikidata:Q38076"), "McDonald's");
assert.equal(lpa.name[blank], null);

const spots = {
  named: { lat: lat[named], lon: lon[named], name: lpa.name[named], brand: "Starbucks", id: "wikidata:Q37158" },
  blank: { lat: lat[blank], lon: lon[blank], brand: "McDonald's", id: "wikidata:Q38076", address: lpa.address[blank] || "" },
};

function popupOf(spot) {
  return `(() => {
    const map = window.__map;
    map.closePopup();
    const ll = L.latLng(${spot.lat}, ${spot.lon});
    map.setView(ll, 16, { animate: false });
    const cp = map.latLngToContainerPoint(ll);
    const hit = window.__pts.hit(cp.x, cp.y);
    if (!hit || hit.i == null) return null;
    map.fire("click", { latlng: ll, containerPoint: cp, layerPoint: map.latLngToLayerPoint(ll) });
    const pops = [...document.querySelectorAll(".leaflet-popup-content")];
    const pop = pops[pops.length - 1];
    const a = pop && pop.querySelector("[data-open]");
    return pop && a ? { text: pop.textContent, html: pop.innerHTML, open: a.getAttribute("data-open"), n: pops.length } : null;
  })()`;
}

const server = await startServer();
const page = await openPage(server.port);
try {
  await page.evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { if (document.body.dataset.map === "1" && window.__map && window.__pts && document.getElementById("dexLyrBtn")) { clearInterval(t); res(1); } else if (Date.now() - t0 > 30000) { clearInterval(t); rej(new Error("map timeout")); } }, 40); })`);
  await page.evaluate(`(() => { document.getElementById("dexLyrBtn").click(); document.querySelector('#dexLyr .opt[data-ly="dots"]').click(); window.__udxEt("42"); })()`);
  await page.evaluate(`new Promise((res, rej) => {
    const wx = ${(spots.named.lon + 180) / 360};
    const t0 = Date.now();
    const t = setInterval(() => {
      const d = window.__pts && window.__pts._d;
      const ready = window.__dexLayer === "dots" && d && d.n > 0 && !document.body.classList.contains("locv") && [...d.wx].some((x) => Math.abs(x - wx) < 1e-7);
      if (ready) { clearInterval(t); res(1); }
      else if (Date.now() - t0 > 30000) { clearInterval(t); rej(new Error("PA dots timeout")); }
    }, 40);
  })`);
  const pre = await page.evaluate(`({
    locv: document.body.classList.contains("locv"),
    lpa: performance.getEntriesByType("resource").some((e) => e.name.includes("/lpa/") && e.name.includes("s42.json")),
  })`);
  assert.equal(pre.locv, false, "the state map is not the one-brand location list");
  assert.equal(pre.lpa, false, "the lpa pack is not loaded before the first tap");

  let cold = null;
  for (let n = 0; n < 30 && !cold; n++) {
    cold = await page.evaluate(popupOf(spots.named));
    if (!cold) await page.evaluate(`new Promise((r) => setTimeout(r, 50))`);
  }
  assert.ok(cold, "the first tap hits the Hermitage dot");
  assert.equal(cold.text, "Starbucks", "before the pack loads, the label is the brand");
  assert.equal(cold.open, "wikidata:Q37158");
  assert.equal(cold.html.includes("in total"), false);
  assert.equal(cold.html.includes("muted"), false);
  assert.equal(cold.html.includes("<br"), false);
  assert.equal(cold.html.includes("Hermitage"), false);

  await page.evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { const hit = performance.getEntriesByType("resource").some((e) => e.name.includes("/lpa/") && e.name.includes("s42.json") && e.responseEnd > 0); if (hit) { clearInterval(t); setTimeout(res, 50); } else if (Date.now() - t0 > 20000) { clearInterval(t); rej(new Error("lpa timeout")); } }, 40); })`);

  const warm = await page.evaluate(popupOf(spots.named));
  assert.ok(warm, "the second tap still hits the dot");
  assert.equal(warm.text, "Starbucks Hermitage, E. State Street");
  assert.equal(warm.open, "wikidata:Q37158", "the link still addresses the brand");
  assert.equal(warm.html.includes("in total"), false);
  assert.equal(warm.html.includes("muted"), false);
  assert.equal(warm.html.includes("<br"), false);
  assert.equal(warm.html.includes("34,980"), false);
  assert.equal(warm.html.includes("462"), false);

  let fallback = null;
  for (let n = 0; n < 30 && !fallback; n++) {
    fallback = await page.evaluate(popupOf(spots.blank));
    if (!fallback) await page.evaluate(`new Promise((r) => setTimeout(r, 50))`);
  }
  assert.ok(fallback, "a null-name dot is hittable");
  assert.equal(fallback.text, "McDonald's");
  assert.equal(fallback.open, "wikidata:Q38076");
  assert.equal(fallback.html.includes("in total"), false);
  assert.equal(fallback.html.includes(spots.blank.address.slice(0, 12)), false, "a null name does not fall through to the street");

  await page.evaluate(`(() => { const links = [...document.querySelectorAll(".leaflet-popup-content [data-open]")]; links[links.length - 1].click(); })()`);
  const profile = await page.evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { const h = document.querySelector("#profile h1"); if (h && !document.getElementById("profile").hidden && h.textContent) { clearInterval(t); res(h.textContent); } else if (Date.now() - t0 > 15000) { clearInterval(t); rej(new Error("profile timeout")); } }, 40); })`);
  assert.equal(profile, "McDonald's");
  console.log(`dex279 location popup: cold brand, official name, null name falls back (${Math.round(blankGap)} m clear)`);
} finally {
  await page.close();
  await server.close();
}
