// BUG-014: the All category (no Dex type, no topic) lists people when the Dex
// has no row. v4's default search indexes candidates with no People filter
// (v3/app/public/v2/ui.js fillSearch phase 1, tag "Candidate").
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const app = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../public/app.js"), "utf8");
const start = app.indexOf("function udxAllPeople(");
const end = app.indexOf("function Ou(");
assert.ok(start > 0 && end > start, "udxAllPeople is missing");
const udxAllPeople = new Function(
  "U",
  "i",
  "gt",
  "Ou",
  app.slice(start, end) + "\nreturn udxAllPeople;",
);

const pelosi = { i: "person:pelosi", n: "Nancy Pelosi", r: "U.S. House", pa: "D" };
const bernie = { i: "person:sanders", n: "Bernie Sanders", r: "U.S. Senate", pa: "I" };
const fetterman = { i: "person:fetterman", n: "John Fetterman", r: "U.S. Senate", pa: "D" };
const people = [pelosi, bernie, fetterman];

function run(state, rows, here) {
  const i = { view: "dex", dex: "", topic: "", q: "", ...state };
  const out = udxAllPeople(U, i, gt, () => ({ here, away: [] }))(rows.slice());
  return { i, out };
}

let U = true;
let gt = true;
{
  const { out } = run({ q: "pelosi" }, [], people);
  assert.deepEqual(out.map((p) => p.n), ["Nancy Pelosi", "Bernie Sanders", "John Fetterman"]);
  assert.ok(out.every((p) => p.udxPerson === 1));
}
{
  const dex = [{ i: "school:1", n: "Harvard University" }];
  const { out } = run({ q: "harvard" }, dex, people);
  assert.deepEqual(out.map((row) => row.i), ["school:1"]);
}
{
  const { out } = run({ q: "pelosi", dex: "government" }, [], people);
  assert.deepEqual(out, []);
}
{
  const { out } = run({ q: "pelosi", topic: "party" }, [], people);
  assert.deepEqual(out, []);
}
{
  const { out } = run({ q: "pelosi", view: "people" }, [], people);
  assert.deepEqual(out, []);
}
U = false;
{
  const { out } = run({ q: "pelosi" }, [], people);
  assert.deepEqual(out, []);
}
U = true;
gt = false;
{
  const { out } = run({ q: "fetterman" }, [], people);
  assert.deepEqual(out, []);
}
gt = true;
{
  const { out } = run({ q: "   " }, [], people);
  assert.deepEqual(out, []);
}
{
  const { out } = run({ q: "bernie sanders" }, [], []);
  assert.deepEqual(out, []);
}

assert.match(app, /i\.view==="people"\|\|t&&t\.udxPerson/);
assert.match(app, /e\.here=e\.here\.filter\(a=>!J\.some\(b=>b\.i===a\.i\)\)/);
assert.match(app, /udxAllPeople\(udxListed\(!1\)\)/);
assert.match(app, /if\(!ua\(\)\|\|!i\.dex&&!i\.topic\)i\.q\.trim\(\)\.length<2\|\|uvCands\(\)/);
assert.match(app, /typeof i<"u"&&i\.q&&i\.q\.trim\(\)&&\(qu\(\),U&&Du\(\)\)/);
assert.match(app, /add\(e\.n\);for\(let n of e\.al\|\|\[\]\)add\(n\)/);

import { chromium } from "playwright";
import { startServer } from "./udx_page.mjs";

const server = await startServer();
const browser = await chromium.launch();
try {
  async function open(width, height) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.goto(`http://127.0.0.1:${server.port}/`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#q", { state: "attached" });
    return page;
  }
  async function typeQuery(page, q) {
    await page.evaluate((q) => {
      const input = document.getElementById("q");
      input.focus();
      input.value = q;
      input.dispatchEvent(new InputEvent("input", { bubbles: true, data: q, inputType: "insertText" }));
    }, q);
  }
  async function waitHit(page, needle, ms = 8000) {
    const t0 = Date.now();
    let text = "";
    while (Date.now() - t0 < ms) {
      text = await page.evaluate(() => {
        const list = document.getElementById("list");
        const extra = document.getElementById("listExtra");
        return ((list && list.innerText) || "") + "\n" + ((extra && extra.innerText) || "");
      });
      if (text.toLowerCase().includes(needle.toLowerCase())) return { text, ms: Date.now() - t0 };
      await page.waitForTimeout(50);
    }
    throw new Error(needle + " not listed\n" + text.slice(0, 400));
  }

  const cold = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  let geoReleased = false;
  await cold.route(/counties\.json/, async (route) => {
    await new Promise((r) => setTimeout(r, 4000));
    geoReleased = true;
    await route.continue();
  });
  await cold.goto(`http://127.0.0.1:${server.port}/`, { waitUntil: "domcontentloaded" });
  await cold.waitForSelector("#q", { state: "attached" });
  await typeQuery(cold, "Joe Biden");
  const coldHit = await waitHit(cold, "Joe Biden", 2500);
  assert.equal(geoReleased, false, "Joe Biden waited for the geography tier");
  assert.ok(coldHit.ms < 2500, "cold load " + coldHit.ms);
  await cold.close();

  const desk = await open(1280, 800);
  await typeQuery(desk, "Joe Biden");
  assert.match((await waitHit(desk, "Joe Biden")).text, /Joe Biden/);
  await typeQuery(desk, "Sununu");
  assert.match((await waitHit(desk, "Sununu")).text, /Sununu/);
  await typeQuery(desk, "Bernard Sanders");
  assert.match((await waitHit(desk, "Bernie Sanders")).text, /Bernie Sanders/);
  await desk.close();

  const phone = await open(390, 844);
  await typeQuery(phone, "Joe Biden");
  assert.match((await waitHit(phone, "Joe Biden")).text, /Joe Biden/);
  await typeQuery(phone, "Bernard Sanders");
  assert.match((await waitHit(phone, "Bernie Sanders")).text, /Bernie Sanders/);
  await phone.close();
  console.log("dex279 people all search: desktop 1280x800 Joe Biden, Sununu, Bernard Sanders -> Bernie Sanders; cold load before geography; mobile Joe Biden and Bernie Sanders");
} finally {
  await browser.close();
  await server.close();
}
