// dex279: the display menu is three equal circles. Bubbles, Dots and Heat map
// are named only in the tooltip. Heat map is a boundary choropleth for an
// allowlisted brand, and switching to it does not request anything new.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { startServer } from "./udx_page.mjs";

const require = createRequire(new URL("../qa/package.json", import.meta.url));
const { chromium } = require("playwright");
const CHROME = process.env.CHROME || "/opt/google/chrome/chrome";

const { port, close } = await startServer();
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const near = (a, b, slack = 0.75) => Math.abs(a - b) <= slack;

try {
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.body.dataset.full === "1" && document.body.dataset.geo === "1" && document.getElementById("dexLyrBtn") && document.body.classList.contains("d096") && window.__udxSetParent);
  await page.evaluate(() => {
    const root = document.getElementById("dexLyr");
    if (!root.classList.contains("open")) document.getElementById("dexLyrBtn").click();
  });
  await page.waitForTimeout(280);
  const closed = await page.evaluate(() => {
    const box = (el) => {
      const r = el.getBoundingClientRect();
      return { w: r.width, h: r.height, label: el.getAttribute("aria-label"), ly: el.dataset.ly, on: el.classList.contains("on"), disabled: el.disabled };
    };
    return {
      opts: [...document.querySelectorAll("#dexLyr .opt")].map(box),
      toggle: box(document.getElementById("dexLyrBtn")),
      lab: document.getElementById("dexLyrLab").textContent,
    };
  });
  assert.deepEqual(closed.opts.map((b) => b.ly), ["dots", "heat"]);
  assert.deepEqual(closed.opts.map((b) => b.label), ["Dots", "Heat map"]);
  assert.equal(closed.toggle.ly, "bubbles");
  assert.equal(closed.toggle.on, true);
  assert.equal(closed.opts[1].disabled, true, "Heat map starts disabled");
  assert.equal(closed.opts.length + 1, 3, "the open menu is not exactly 3 buttons");
  assert.equal(closed.lab, "Bubbles");
  for (const b of closed.opts.concat([closed.toggle])) {
    assert.ok(near(b.w, b.h) && near(b.w, closed.toggle.w), `button ${b.label} is ${b.w}x${b.h}`);
  }
  await page.hover('#dexLyr .opt[data-ly="heat"]');
  await page.waitForTimeout(40);
  const denied = await page.locator("#dexLyrLab").textContent();
  assert.match(denied, /Starbucks/);

  await page.evaluate(() => window.__udxSetParent("wikidata:Q37158"));
  await page.waitForFunction(() => {
    const b = document.querySelector('#dexLyr .opt[data-ly="heat"]');
    return b && !b.disabled && document.body.dataset.dexLayer === "bubbles";
  }, null, { timeout: 20000 });
  await page.evaluate(() => {
    const row = document.getElementById("lyrRow");
    if (row.hidden) document.getElementById("bLyr").click();
    const house = document.querySelector('#lyrRow .lbtn[data-k="ushouse"]');
    if (house && !house.classList.contains("on")) house.click();
  });
  await page.waitForFunction(() => document.querySelectorAll(".leaflet-overlay-pane path").length > 10, null, { timeout: 25000 });
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(400);

  const seen = [];
  const onReq = (req) => seen.push(req.url());
  page.on("request", onReq);
  await page.evaluate(() => {
    const root = document.getElementById("dexLyr");
    if (!root.classList.contains("open")) document.getElementById("dexLyrBtn").click();
    document.querySelector('#dexLyr .opt[data-ly="heat"]').click();
  });
  await page.waitForFunction(() => document.body.dataset.dexLayer === "heat");
  await page.waitForTimeout(1200);
  page.off("request", onReq);
  assert.deepEqual(seen, [], "Heat map requested " + seen.join(" "));

  const painted = await page.evaluate(() => {
    const paths = [...document.querySelectorAll(".leaflet-overlay-pane path")];
    const filled = paths.filter((p) => {
      const op = parseFloat(p.getAttribute("fill-opacity") || getComputedStyle(p).fillOpacity || "0");
      const fill = p.getAttribute("fill") || getComputedStyle(p).fill;
      return op > 0.15 && fill && fill !== "none";
    });
    return { paths: paths.length, filled: filled.length, fill: filled[0] ? (filled[0].getAttribute("fill") || "") : "" };
  });
  assert.ok(painted.filled > 0, "no boundary was shaded " + JSON.stringify(painted));
  assert.equal(painted.fill.toLowerCase(), "#00754a");

  const modes = [];
  for (const ly of ["dots", "bubbles", "heat"]) {
    await page.evaluate((id) => {
      const root = document.getElementById("dexLyr");
      if (!root.classList.contains("open")) document.getElementById("dexLyrBtn").click();
      document.querySelector(`#dexLyr .opt[data-ly="${id}"]`).click();
    }, ly);
    await page.waitForTimeout(220);
    const pack = await page.evaluate(() => {
      const box = (el) => {
        const r = el.getBoundingClientRect();
        return { w: r.width, h: r.height, label: el.getAttribute("aria-label") };
      };
      const opts = [...document.querySelectorAll("#dexLyr .opt")].map(box);
      return {
        layer: document.body.dataset.dexLayer,
        lab: document.getElementById("dexLyrBtn").getAttribute("aria-label"),
        opts,
        toggle: box(document.getElementById("dexLyrBtn")),
      };
    });
    modes.push(pack.layer);
    const labels = { bubbles: "Bubbles", dots: "Dots", heat: "Heat map" };
    assert.equal(pack.layer, ly);
    assert.equal(pack.lab, labels[ly]);
    for (const b of pack.opts.concat([pack.toggle])) {
      assert.ok(near(b.w, pack.toggle.w) && near(b.h, pack.toggle.h), `${ly} ${b.label} ${b.w}x${b.h}`);
    }
  }
  assert.deepEqual(modes, ["dots", "bubbles", "heat"]);
  console.log(`dex279 heat map: equal circles, tooltips ${modes.join(" ")}, shaded ${painted.filled} of ${painted.paths}, no new requests`);
} finally {
  await browser.close();
  await close();
}
