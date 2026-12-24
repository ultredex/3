// dex300: malformed #s= and restoreState fields fall back to the default
// state types. A non-string q must not throw i.q.trim, on cold load or
// on a warm restoreState, including a warm restore sent before any bad q.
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
assert.match(app, /function udxCleanState\(/);
assert.match(app, /function udxStateVal\(/);

function encodeRaw(obj) {
  return "#s=" + Buffer.from(JSON.stringify(obj), "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const SNAP = `(() => {
  const q = document.getElementById("q");
  return {
    ready: document.body.dataset.ready || "",
    full: document.body.dataset.full || "",
    qValue: q ? q.value : null,
    qType: q ? typeof q.value : "",
    interactive: !!(q && !q.disabled),
  };
})()`;

async function waitReady(page, label) {
  await page.waitForFunction(() => document.body && document.body.dataset.ready === "1" && document.getElementById("q"), null, { timeout: 25000 });
  await page.waitForFunction(() => document.body.dataset.full === "1", null, { timeout: 25000 });
  const snap = await page.evaluate(SNAP);
  assert.equal(snap.ready, "1", label + " ready");
  assert.equal(snap.interactive, true, label + " search field");
}

function watch(page, errors) {
  page.on("pageerror", (err) => errors.push(String(err && err.message || err)));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
}

function typeErrors(errors) {
  return errors.filter((text) => /TypeError|is not a function/i.test(text));
}

async function coldCase(browser, base, hash, label) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  watch(page, errors);
  try {
    await page.goto(base + "/" + hash, { waitUntil: "commit" });
    await waitReady(page, label);
    await page.waitForTimeout(250);
    const snap = await page.evaluate(SNAP);
    assert.equal(snap.qType, "string", label + " q input type");
    assert.equal(typeof snap.qValue, "string", label + " q value type");
    assert.equal(snap.qValue, "", label + " malformed q stayed " + JSON.stringify(snap.qValue));
    await page.evaluate(() => {
      const q = document.getElementById("q");
      q.value = "ada";
      q.dispatchEvent(new Event("input", { bubbles: true }));
    });
    assert.equal(await page.locator("#q").inputValue(), "ada", label + " app stayed interactive");
    assert.deepEqual(typeErrors(errors), [], label + " type errors " + JSON.stringify(errors));
    assert.deepEqual(errors.filter((text) => /TypeError/i.test(text)), [], label + " page errors");
  } finally {
    await page.close();
  }
}

async function warmRestore(page, state, hash) {
  await page.evaluate(({ state, hash }) => {
    window.postMessage({ v: 1, type: "restoreState", hash: hash || "", state, payload: { hash: hash || "", state } }, location.origin);
  }, { state, hash });
  await page.waitForTimeout(200);
}

const server = await startServer();
const browser = await chromium.launch();
const base = `http://127.0.0.1:${server.port}`;
try {
  const cold = [
    ["q-number", { q: 12345 }],
    ["q-null", { q: null }],
    ["q-object", { q: {} }],
    ["q-array", { q: [] }],
    ["mixed", { q: 12345, view: 1, dex: false, office: {}, topic: [], gs: 6, gc: null, gd: true, gl: {}, open: 9, area: "nope" }],
  ];
  for (const [label, state] of cold) {
    await coldCase(browser, base, encodeRaw(state), "cold " + label);
  }

  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  watch(page, errors);
  try {
    await page.goto(base + "/?embed=1", { waitUntil: "commit" });
    await waitReady(page, "warm");

    // Warm restore of a valid state, before any malformed q is sent.
    await warmRestore(page, { q: "maine", gs: "23", view: "dex", area: -1 }, encodeRaw({ q: "maine", gs: "23" }));
    await page.waitForFunction(() => document.getElementById("q").value === "maine", null, { timeout: 8000 });
    assert.equal(await page.locator("#q").inputValue(), "maine", "valid warm restore");
    assert.deepEqual(typeErrors(errors), [], "valid warm restore type errors " + JSON.stringify(errors));

    const bad = [
      { q: 12345 },
      { q: null },
      { q: [] },
      { q: {} },
      { q: "ok", view: 1, dex: false, gs: 23, area: "nope", open: {} },
    ];
    for (const state of bad) {
      await warmRestore(page, state, encodeRaw(state));
      const snap = await page.evaluate(SNAP);
      assert.equal(typeof snap.qValue, "string", "warm q type " + JSON.stringify(state));
      if (state.q !== "ok") assert.equal(snap.qValue, "", "warm malformed q " + JSON.stringify(state) + " -> " + JSON.stringify(snap.qValue));
      else assert.equal(snap.qValue, "ok", "warm kept valid q beside bad fields");
      assert.equal(await page.evaluate(() => {
        const q = document.getElementById("q");
        return !!(q && !q.disabled && typeof q.value === "string");
      }), true, "warm field stayed a string");
    }

    await warmRestore(page, { q: "boston", gs: "25", view: "dex", area: -1 }, encodeRaw({ q: "boston", gs: "25" }));
    await page.waitForFunction(() => document.getElementById("q").value === "boston", null, { timeout: 8000 });
    assert.equal(await page.locator("#q").inputValue(), "boston", "valid warm restore after malformed payloads");
    assert.deepEqual(typeErrors(errors), [], "warm type errors " + JSON.stringify(errors));
    console.log("cold malformed #s= and warm restoreState kept q a string with zero TypeErrors");
  } finally {
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
console.log("bug289-2 state types ok");
