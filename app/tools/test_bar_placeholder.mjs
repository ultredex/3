// dex300: the search row never shows an institution logo. The 30px gutter
// stays reserved so the label starts with the institution row. A selected
// logo is on #th2. The place bar (#th3) keeps a real flag, not a generic glyph.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { openPage, startServer } from "./udx_page.mjs";

const MCD = "/img/logos/mcdonalds-golden-arches.svg";
const HOUSE = "M3 21h18";
const here = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(here, "../public/app.js"), "utf8");
assert.match(app, /Qo="dex300"/);

const server = await startServer();
const page = await openPage(server.port, { find: false });

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function bars() {
  return page.evaluate(`(() => {
    const slot = (id) => {
      const el = document.getElementById(id);
      const r = el.getBoundingClientRect();
      const img = el.querySelector("img");
      const before = getComputedStyle(el, "::before").content;
      return {
        d: getComputedStyle(el).display,
        w: r.width,
        h: r.height,
        html: el.innerHTML,
        src: img ? img.getAttribute("src") : "",
        svg: !!el.querySelector("svg"),
        before,
      };
    };
    const x = (id) => document.getElementById(id).getBoundingClientRect().x;
    return {
      srch: document.body.classList.contains("srchfs"),
      list: document.body.classList.contains("listv"),
      search: document.getElementById("vtitle").textContent,
      ph: document.getElementById("dq").placeholder,
      place: document.getElementById("gq").placeholder,
      name: document.getElementById("instSum").textContent,
      vx: x("vtitle"),
      ix: x("instLbl"),
      th1: slot("th1"),
      th2: slot("th2"),
      th3: slot("th3"),
    };
  })()`);
}

try {
  await page.evaluate(`document.getElementById("bBack").click()`);
  await sleep(50);
  const empty = await bars();
  assert.equal(empty.srch, false);
  assert.equal(empty.list, false);
  assert.equal(empty.search, "[search directory]");
  assert.equal(empty.ph, "[select institution]");
  assert.equal(empty.name, "All");
  for (const slot of [empty.th1, empty.th2]) {
    assert.equal(slot.svg, false);
    assert.equal(slot.src, "");
    assert.equal(slot.html.includes(HOUSE), false);
    assert.equal(slot.before, "none");
    assert.equal(slot.d, "flex");
    assert.equal(slot.w, 30);
  }
  assert.ok(Math.abs(empty.ix - empty.vx) < 1, `text x ${empty.ix} vs ${empty.vx}`);
  assert.equal(empty.place, "United States");
  assert.ok(empty.th3.w > 0, "place bar keeps the United States icon");
  assert.equal(empty.th3.html.includes(HOUSE), false);
  assert.ok(empty.th3.svg || empty.th3.src.includes("/img/"), empty.th3.html.slice(0, 120));

  await page.evaluate(`__udxEt("42")`);
  let pa = null;
  for (let i = 0; i < 30; i++) {
    pa = await bars();
    if (pa.place === "Pennsylvania" && pa.th3.src.includes("Pennsylvania")) break;
    await sleep(100);
  }
  assert.equal(pa.place, "Pennsylvania");
  assert.equal(pa.th3.src, "/img/stateflags/Pennsylvania.png");
  assert.ok(pa.th3.w > 0, "place bar shows the state flag");
  assert.equal(pa.th1.src, "");
  assert.equal(pa.th1.w, 30);

  await page.evaluate(`__udxRe("wikidata:Q38076")`);
  let picked = null;
  for (let i = 0; i < 50; i++) {
    picked = await bars();
    if (picked.name === "McDonald's" && picked.list && picked.th2.src === MCD && !picked.th1.src) break;
    await sleep(100);
  }
  assert.equal(picked.name, "McDonald's");
  assert.equal(picked.list, true, "directory list");
  assert.equal(picked.th1.src, "");
  assert.equal(picked.th1.html.includes("<img"), false, "search bar has no logo while the institution row shows it");
  assert.equal(picked.th2.src, MCD);
  await page.evaluate(`__udxSheet(false); document.getElementById("bBack").click()`);
  await sleep(80);
  const on = await bars();
  assert.equal(on.name, "McDonald's");
  assert.equal(on.srch, false);
  assert.equal(on.list, false);
  assert.equal(on.th1.src, "");
  assert.equal(on.th1.html.includes("<img"), false, "collapsed search row leaked the logo");
  assert.equal(on.th2.src, MCD);
  assert.equal(on.th1.w, 30);
  assert.equal(on.th2.w, 30);

  console.log("dex300 bar slots: #th1 stays empty; #th2 holds the logo; the place bar keeps the real flag");
} finally {
  await page.close();
  await server.close();
}
