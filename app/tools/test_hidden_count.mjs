// dex176: the hidden-location count is recomputed for the layer that is showing.
// Bubbles and Dots each get their own count, and switching back restores
// the earlier layer instead of keeping the one just left.
import assert from "node:assert/strict";
import { openPage, startServer } from "./udx_page.mjs";

function num(s) {
  return Number(String(s).replace(/,/g, ""));
}
function parse(note) {
  const on = note.match(/·\s*([\d,]+)\s+locations?\s+on the map/);
  const out = note.match(/·\s*([\d,]+)\s+outside the US states not drawn/);
  const all = note.match(/·\s*([\d,]+)\s+locations?\s+not drawn/);
  const gap = note.match(/·\s*([\d,]+)\s+not drawn/);
  const hidden = out ? num(out[1]) : all ? num(all[1]) : gap ? num(gap[1]) : 0;
  return { on: on ? num(on[1]) : null, hidden, note };
}

const server = await startServer();
const page = await openPage(server.port, { find: false });

async function note() {
  return page.evaluate(`document.getElementById("ptsNote")?.textContent || ""`);
}
async function choose(layer) {
  await page.evaluate(`(() => {
    const root = document.getElementById("dexLyr");
    const btn = document.getElementById("dexLyrBtn");
    if (root && btn && !root.classList.contains("open")) btn.click();
    const b = document.querySelector('#dexLyr .opt[data-ly=${JSON.stringify(layer)}]');
    if (!b) throw new Error("missing layer " + ${JSON.stringify(layer)});
    b.click();
    return window.__dexLayer;
  })()`);
}
async function stable() {
  let last = "";
  let same = 0;
  for (let i = 0; i < 40; i++) {
    const n = await note();
    if (n && n === last) same++;
    else same = 0;
    last = n;
    if (same >= 3) return parse(n);
    await new Promise((r) => setTimeout(r, 150));
  }
  return parse(last);
}

try {
  await page.evaluate(`__udxEt("42")`);
  let paBub = null;
  for (let i = 0; i < 80 && !(paBub && paBub.on > 0); i++) {
    paBub = parse(await note());
    if (!(paBub && paBub.on > 0)) await new Promise((r) => setTimeout(r, 150));
  }
  assert.ok(paBub.on > 0, "Pennsylvania bubbles draw a location count");
  const paBubOn = paBub.on;
  const paBubHidden = paBub.hidden;
  assert.equal(paBubHidden, 0, "Pennsylvania bubbles draw the in-state locations");

  await choose("dots");
  let paDots = null;
  for (let i = 0; i < 40; i++) {
    paDots = parse(await note());
    if (paDots.on > paBubOn) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  assert.equal(await page.evaluate(`window.__dexLayer`), "dots");
  assert.ok(paDots.on > paBubOn, "Dots draws the loaded points, not the Pennsylvania bubble total");

  await choose("bubbles");
  const paBack = await stable();
  assert.equal(await page.evaluate(`window.__dexLayer`), "bubbles");
  assert.equal(paBack.on, paBubOn, "Bubbles restores the Pennsylvania count");
  assert.equal(paBack.hidden, paBubHidden);
  assert.equal(paBack.note, paBub.note);

  await page.evaluate(`__udxEt("us")`);
  await page.evaluate(`(() => { const q = document.getElementById("q"); q.focus(); q.value = "starbucks"; q.dispatchEvent(new InputEvent("input", { bubbles: true })); })()`);
  const opened = await page.evaluate(`new Promise((res) => {
    const t0 = Date.now();
    const t = setInterval(() => {
      const li = document.querySelector('#list li[data-id="wikidata:Q37158"]');
      if (li) { li.click(); clearInterval(t); res(1); }
      else if (Date.now() - t0 > 8000) { clearInterval(t); res(0); }
    }, 40);
  })`);
  assert.equal(opened, 1, "Starbucks is in the list");
  let sb = null;
  for (let i = 0; i < 80; i++) {
    sb = await stable();
    if (sb.hidden > 0 && sb.on > 0 && /by state/.test(sb.note)) break;
  }
  assert.match(sb.note, /by state/);
  assert.match(sb.note, /outside the US states not drawn/);
  const sbOn = sb.on;
  const sbHidden = sb.hidden;

  await choose("dots");
  let sbDots = null;
  for (let i = 0; i < 40; i++) {
    sbDots = await stable();
    if (sbDots.note !== sb.note) break;
  }
  assert.notEqual(sbDots.note, sb.note, "Dots re-renders the hidden count");
  assert.ok(sbDots.hidden >= sbHidden, "Dots counts locations the dot frame does not draw");
  assert.ok(sbDots.on !== sbOn || sbDots.hidden !== sbHidden);

  await choose("bubbles");
  const sbBack = await stable();
  assert.equal(sbBack.on, sbOn);
  assert.equal(sbBack.hidden, sbHidden);
  assert.match(sbBack.note, /outside the US states not drawn/);
  assert.equal(sbBack.note, sb.note, "Bubbles restores the outside-US count after Dots");

  console.log("dex176 hidden count: PA", paBub.note, "|", paDots.note, "|", paBack.note);
  console.log("dex176 hidden count: Starbucks", sb.note, "|", sbDots.note, "|", sbBack.note);
} finally {
  await page.close();
  await server.close();
}
