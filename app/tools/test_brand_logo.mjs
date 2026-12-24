// dex279: #th2 uses the cached brand logo on the map and in the list.
// McDonald's directory row uses that logo. Publix has no cached logo,
// so the Dex field leaves the icon slot empty.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { openPage, startServer } from "./udx_page.mjs";

const MCD = "/img/logos/mcdonalds-golden-arches.svg";
const SBX = "/img/logos/starbucks-siren.svg";
const here = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(here, "../public/app.js"), "utf8");
assert.match(app, /Qo="dex300"/);
assert.match(app, /function _udxLocalLogo\(t\)/);
assert.match(app, /mcdonalds-golden-arches\.svg/);
assert.match(app, /starbucks-siren\.svg/);

// The siren is a stage-only file. Serve a stand-in so a 404 does not
// replace #th2 with the generic icon before the assertion reads it.
const server = await startServer({
  overlays: {
    [SBX]: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"></svg>'),
  },
});
const page = await openPage(server.port, { find: false });

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function field() {
  return page.evaluate(`(() => {
    const th2 = document.getElementById("th2");
    const img = th2 && th2.querySelector("img");
    const panel = document.getElementById("panel");
    return {
      src: img ? img.getAttribute("src") : "",
      html: th2 ? th2.innerHTML : "",
      listv: document.body.classList.contains("listv"),
      closed: !!(panel && panel.classList.contains("closed")),
      name: (document.getElementById("instSum") || {}).textContent || "",
    };
  })()`);
}

async function pick(id, name) {
  await page.evaluate(`__udxRe(${JSON.stringify(id)})`);
  let s = null;
  for (let i = 0; i < 50; i++) {
    s = await field();
    if (s.name && s.name.includes(name)) return s;
    await sleep(100);
  }
  return s;
}

async function show(open) {
  await page.evaluate(`__udxSheet(${open ? "true" : "false"})`);
  let s = null;
  for (let i = 0; i < 20; i++) {
    s = await field();
    if (s.listv === open && s.closed === !open) return s;
    await sleep(100);
  }
  return s;
}

try {
  await page.evaluate(`(() => {
    const q = document.getElementById("q");
    q.focus();
    q.value = "mcdonald";
    q.dispatchEvent(new InputEvent("input", { bubbles: true }));
    __udxSheet(true);
  })()`);
  let row = null;
  for (let i = 0; i < 50; i++) {
    row = await page.evaluate(`(() => {
      const li = document.querySelector('#list li[data-id="wikidata:Q38076"]');
      const img = li && li.querySelector("img");
      return li ? { src: img ? img.getAttribute("src") : "", name: (li.querySelector(".nm") || {}).textContent || "" } : null;
    })()`);
    if (row && row.src) break;
    await sleep(100);
  }
  assert.ok(row, "McDonald's list row missing");
  assert.equal(row.name, "McDonald's");
  assert.equal(row.src, MCD);

  await pick("wikidata:Q38076", "McDonald's");
  const mcdMap = await show(false);
  assert.equal(mcdMap.name, "McDonald's");
  assert.equal(mcdMap.closed, true);
  assert.equal(mcdMap.listv, false);
  assert.equal(mcdMap.src, MCD, "map #th2");
  const mcdList = await show(true);
  assert.equal(mcdList.closed, false);
  assert.equal(mcdList.listv, true);
  assert.equal(mcdList.src, MCD, "list #th2");

  await pick("wikidata:Q37158", "Starbucks");
  const sbMap = await show(false);
  assert.equal(sbMap.name, "Starbucks");
  assert.equal(sbMap.listv, false);
  assert.equal(sbMap.src, SBX, "map #th2");
  const sbList = await show(true);
  assert.equal(sbList.listv, true);
  assert.equal(sbList.src, SBX, "list #th2");

  await pick("wikidata:Q672170", "Publix");
  const pubList = await show(true);
  assert.equal(pubList.name, "Publix");
  assert.equal(pubList.listv, true);
  assert.equal(pubList.src, "");
  assert.equal(pubList.html, "");
  const pubMap = await show(false);
  assert.equal(pubMap.listv, false);
  assert.equal(pubMap.src, "");
  assert.equal(pubMap.html, "");

  console.log("dex279 brand logos: McDonald's and Starbucks in #th2 on the map and in the list; Publix leaves the slot empty");
} finally {
  await page.close();
  await server.close();
}
