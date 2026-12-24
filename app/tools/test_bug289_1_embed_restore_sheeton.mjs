// dex300: embed restore of an open profile adds body.sheeton and shows #panel.
// Restoring the list keeps the sheet consistent, and closing the panel drops sheeton.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(here, "../public/app.js"), "utf8");
const html = readFileSync(join(here, "../public/index.html"), "utf8");
assert.match(app, /Qo="dex300"/);
assert.match(html, /<!-- dex300 -->/);
assert.match(app, /document\.body\.classList\.toggle\("sheeton", !loc\)/);

function encodeState(diff) {
  return "#s=" + Buffer.from(JSON.stringify(diff), "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const SNAP = `(() => {
  const panel = document.getElementById("panel");
  const profile = document.getElementById("profile");
  const listView = document.getElementById("listView");
  const list = document.getElementById("list");
  const panelStyle = panel ? getComputedStyle(panel) : null;
  const rect = panel ? panel.getBoundingClientRect() : { width: 0, height: 0 };
  return {
    ready: document.body.dataset.ready || "",
    embed: document.documentElement.classList.contains("udx-embed"),
    sheeton: document.body.classList.contains("sheeton"),
    panelClosed: !!(panel && panel.classList.contains("closed")),
    panelDisplay: panelStyle ? panelStyle.display : "",
    panelVisible: !!(panel && panelStyle && panelStyle.display !== "none" && rect.width > 0 && rect.height > 0),
    profileHidden: profile ? profile.hidden : true,
    listViewHidden: listView ? listView.hidden : true,
    listHidden: list ? list.hidden : true,
    profileText: profile ? (profile.innerText || "").replace(/\\s+/g, " ").trim() : "",
  };
})()`;

async function waitReady(page, label) {
  await page.waitForFunction(() => document.body && document.body.dataset.ready === "1" && document.getElementById("panel"), null, { timeout: 25000 });
  await page.waitForFunction(() => document.body.dataset.full === "1", null, { timeout: 25000 });
  const snap = await page.evaluate(SNAP);
  assert.equal(snap.ready, "1", label + " ready");
  assert.equal(snap.embed, true, label + " embed");
}

async function restore(page, hash, state) {
  await page.evaluate(({ hash, state }) => {
    window.postMessage({ v: 1, type: "restoreState", hash, state, payload: { hash, state } }, location.origin);
  }, { hash, state });
}

async function waitSnap(page, pred, label) {
  const started = Date.now();
  let last = null;
  while (Date.now() - started < 20000) {
    last = await page.evaluate(SNAP);
    if (pred(last)) return last;
    await page.waitForTimeout(80);
  }
  throw new Error(label + " " + JSON.stringify(last));
}

async function exercise(browser, base, viewport, label) {
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  try {
    await page.goto(base + "/?embed=1", { waitUntil: "commit" });
    await waitReady(page, label);

    const openHash = encodeState({ open: "wikidata:Q37158", dex: "wikidata:Q37158" });
    await restore(page, openHash, { open: "wikidata:Q37158", dex: "wikidata:Q37158" });
    const opened = await waitSnap(page, (s) => s.sheeton && s.panelVisible && s.profileHidden === false && /Starbucks/.test(s.profileText), label + " profile restore");
    assert.equal(opened.sheeton, true, label + " sheeton after profile restore");
    assert.equal(opened.panelClosed, false, label + " panel closed after profile restore");
    assert.equal(opened.panelVisible, true, label + " panel hidden after profile restore");
    assert.equal(opened.profileHidden, false, label + " profile hidden");
    assert.equal(opened.listViewHidden, true, label + " listView still shown");
    assert.match(opened.profileText, /Starbucks/);

    const listHash = encodeState({ open: "", q: "", dex: "" });
    await restore(page, listHash, { open: "", q: "" });
    const listed = await waitSnap(page, (s) => s.profileHidden === true && s.listViewHidden === false && s.panelVisible, label + " list restore");
    assert.equal(listed.profileHidden, true, label + " profile stayed open");
    assert.equal(listed.listViewHidden, false, label + " list not restored");
    assert.equal(listed.panelVisible, true, label + " panel hidden after list restore");
    assert.equal(listed.sheeton, true, label + " list sheet lost sheeton while panel open");
    assert.equal(listed.panelClosed, false, label + " list restore left the panel closed");

    await page.locator("#bGlobe").click();
    const shut = await waitSnap(page, (s) => s.panelClosed && s.sheeton === false, label + " close panel");
    assert.equal(shut.panelClosed, true, label + " panel did not close");
    assert.equal(shut.sheeton, false, label + " sheeton stuck after close");
    assert.equal(shut.panelVisible, false, label + " closed panel still painted");
    assert.deepEqual(errors, [], label + " page errors");
    console.log(`${label} ${viewport.width}x${viewport.height} profile restore sheeton, list restore, close drops sheeton`);
  } finally {
    await page.close();
  }
}

const server = await startServer();
const browser = await chromium.launch();
try {
  const base = `http://127.0.0.1:${server.port}`;
  await exercise(browser, base, { width: 1280, height: 800 }, "desktop");
  await exercise(browser, base, { width: 390, height: 844 }, "mobile");

  // Cold #s= restore of an open profile also has to show the sheet.
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  try {
    const hash = encodeState({ open: "wikidata:Q37158" });
    await page.goto(base + "/?embed=1" + hash, { waitUntil: "commit" });
    await waitReady(page, "cold");
    const cold = await waitSnap(page, (s) => s.sheeton && s.panelVisible && s.profileHidden === false && /Starbucks/.test(s.profileText), "cold #s= profile");
    assert.equal(cold.sheeton, true);
    assert.equal(cold.listViewHidden, true);
    console.log("cold #s= profile restore kept sheeton and showed #panel");
  } finally {
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
console.log("bug289-1 embed restore sheeton ok");
