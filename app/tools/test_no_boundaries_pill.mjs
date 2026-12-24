// dex279: the Boundaries pill is gone. Bubbles, Dots, and Heat map are equal
// circles in that order, on the same line as the layer toggle. A boundary
// icon still draws its layer.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { openPage, startServer } from "./udx_page.mjs";

const app = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../public/app.js"), "utf8");
assert.match(app, /Qo="dex300"/);
assert.equal(app.includes('["boundaries","Boundaries"]'), false, "Boundaries pill is still built");
assert.match(app, /\["dots","Dots"\],\["heat","Heat map"\],\["bubbles","Bubbles"\]\]/);

const server = await startServer();
const page = await openPage(server.port, { find: false });

const MEASURE = `(() => {
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return {
      ly: el.dataset.ly || "",
      label: el.getAttribute("aria-label") || el.textContent,
      on: el.classList.contains("on"),
      x: r.left, y: r.top, w: r.width, h: r.height, right: r.right, bottom: r.bottom,
    };
  };
  const root = document.getElementById("dexLyr");
  const pills = [...root.querySelectorAll(".opt")].map(box);
  const icons = [...document.querySelectorAll("#lyrRow .lbtn")].filter((b) => !b.hidden).map(box);
  return {
    pills,
    icons,
    toggle: box(document.getElementById("dexLyrBtn")),
    bLyr: box(document.getElementById("bLyr")),
    open: root.classList.contains("open"),
    layer: document.body.dataset.dexLayer,
    lab: document.getElementById("dexLyrLab").textContent,
  };
})()`;

function near(a, b, slack = 1.5) {
  return Math.abs(a - b) <= slack;
}

try {
  assert.equal(await page.evaluate(`document.body.dataset.dexLayer`), "bubbles");
  await page.evaluate(`(() => {
    document.getElementById("dexLyrBtn").click();
    const row = document.getElementById("lyrRow");
    if (row.hidden) document.getElementById("bLyr").click();
  })()`);
  await page.evaluate("new Promise(r => setTimeout(r, 300))");
  const row = await page.evaluate(MEASURE);

  assert.equal(row.open, true);
  assert.deepEqual(row.pills.map((p) => p.ly), ["dots", "heat"]);
  assert.deepEqual(row.pills.map((p) => p.label), ["Dots", "Heat map"]);
  assert.equal(row.toggle.ly, "bubbles");
  assert.equal(row.toggle.on, true, "Bubbles is the selected circle on the right");
  assert.equal(row.pills.some((p) => p.on), false, "a left circle is also selected");
  assert.equal(row.pills.some((p) => /boundar/i.test(p.label) || p.ly === "boundaries"), false);
  assert.equal(await page.evaluate(`document.querySelectorAll("#dexLyr .opt, #dexLyrBtn").length`), 3);
  assert.equal(await page.evaluate(`document.querySelector('#dexLyr [data-ly="boundaries"]')`), null);

  const [dots, heat] = row.pills;
  const bubbles = row.toggle;
  assert.ok(near(dots.y, heat.y) && near(heat.y, bubbles.y), "the three circles left one row");
  assert.ok([dots, heat, bubbles].every((b) => near(b.w, 48) && near(b.h, 48) && near(b.w, b.h)));
  assert.ok(dots.x < heat.x && heat.right < bubbles.x, "Dots, Heat map, Bubbles changed order");
  assert.ok(near(heat.x - dots.right, 8), "gap between Dots and Heat map is " + (heat.x - dots.right));
  assert.ok(near(bubbles.x - heat.right, 8), "gap before the selected circle is " + (bubbles.x - heat.right));
  assert.ok(near(bubbles.x, row.bLyr.x) && near(bubbles.right, row.bLyr.right), "selected circle left the boundary column");
  assert.equal(row.icons.length, 6, "boundary icon row");
  assert.ok(row.icons.every((icon) => icon.y > bubbles.bottom), "boundary icons left the row under the circles");
  assert.equal(row.lab, "Bubbles");

  await page.evaluate(`document.getElementById("dexLyrBtn").click()`);
  const off = await page.evaluate(MEASURE);
  assert.equal(off.toggle.on, false, "tapping the active circle left it selected");
  assert.equal(off.toggle.ly, "bubbles", "the last circle left the right slot");
  assert.deepEqual(off.pills.map((p) => p.ly), ["dots", "heat"]);
  assert.ok(near(off.toggle.x, row.bLyr.x) && near(off.toggle.right, row.bLyr.right));
  await page.evaluate(`document.getElementById("dexLyrBtn").click()`);

  await page.evaluate(`document.querySelector('#dexLyr .opt[data-ly="dots"]').click()`);
  assert.equal(await page.evaluate(`document.body.dataset.dexLayer`), "dots");
  const dotsOn = await page.evaluate(MEASURE);
  assert.equal(dotsOn.toggle.ly, "dots");
  assert.equal(dotsOn.toggle.on, true);
  assert.deepEqual(dotsOn.pills.map((p) => p.ly), ["heat", "bubbles"]);
  assert.ok(near(dotsOn.toggle.x, row.bLyr.x), "Dots did not take the right slot");

  await page.evaluate(`document.querySelector('#dexLyr .opt[data-ly="bubbles"]').click()`);
  assert.equal(await page.evaluate(`document.body.dataset.dexLayer`), "bubbles");
  const back = await page.evaluate(MEASURE);
  assert.equal(back.toggle.ly, "bubbles");
  assert.equal(back.toggle.on, true);
  assert.deepEqual(back.pills.map((p) => p.ly), ["dots", "heat"]);

  await page.evaluate(`__udxEt("42")`);
  await page.evaluate(`new Promise((res, rej) => {
    const t0 = Date.now();
    const t = setInterval(() => {
      const b = document.querySelector('#lyrRow .lbtn[data-k="ushouse"]');
      if (b && !b.hidden && document.body.dataset.map === "1") { clearInterval(t); res(1); }
      else if (Date.now() - t0 > 20000) { clearInterval(t); rej(new Error("Pennsylvania timeout")); }
    }, 40);
  })`);
  const before = await page.evaluate(`(() => {
    const row = document.getElementById("lyrRow");
    if (row.hidden) document.getElementById("bLyr").click();
    const report = window.__fm1.report();
    return { extras: report.extras, paths: document.querySelectorAll(".leaflet-overlay-pane path").length, current: report.current };
  })()`);
  await page.evaluate(`document.querySelector('#lyrRow .lbtn[data-k="ushouse"]').click()`);
  const drawn = await page.evaluate(`new Promise((res, rej) => {
    const t0 = Date.now();
    const t = setInterval(() => {
      const report = window.__fm1.report();
      const paths = document.querySelectorAll(".leaflet-overlay-pane path").length;
      const on = document.querySelector('#lyrRow .lbtn[data-k="ushouse"]').classList.contains("on");
      if (report.current === "ushouse" && report.extras > 0 && paths > 0 && on) {
        clearInterval(t);
        res({ extras: report.extras, paths, on });
      } else if (Date.now() - t0 > 20000) {
        clearInterval(t);
        rej(new Error("US House did not draw " + JSON.stringify({ report, paths, on })));
      }
    }, 50);
  })`);
  assert.equal(drawn.on, true);
  assert.ok(drawn.extras > before.extras, "US House added no features");
  assert.ok(drawn.paths > before.paths, "US House added no outlines");
  console.log(`dex279 no boundaries pill: Bubbles ${Math.round(bubbles.x)},${Math.round(bubbles.y)} Dots ${Math.round(dots.x)},${Math.round(dots.y)} toggle ${Math.round(row.toggle.x)}; US House drew ${drawn.extras} outlines`);
} finally {
  await page.close();
  await server.close();
}
