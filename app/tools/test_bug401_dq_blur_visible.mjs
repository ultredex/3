// dex300: Directory #dq stays visible after blur when it still has text,
// and a visible round-trip re-syncs typing from #dq.value.trim().
// Standalone and ?embed=1. Empty or whitespace clears drop typing and
// restore the #instSum placeholder.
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
assert.match(app, /function udxDqTypingSync\(/);

const SNAP = `(() => {
  const dq = document.getElementById("dq");
  const lbl = document.getElementById("instLbl");
  const sum = document.getElementById("instSum");
  const style = dq ? getComputedStyle(dq) : null;
  const sumStyle = sum ? getComputedStyle(sum) : null;
  return {
    ready: document.body.dataset.ready || "",
    full: document.body.dataset.full || "",
    embed: document.documentElement.classList.contains("udx-embed"),
    fltfs: document.body.classList.contains("fltfs"),
    value: dq ? dq.value : "",
    typing: !!(lbl && lbl.classList.contains("typing")),
    opacity: style ? style.opacity : "",
    pointerEvents: style ? style.pointerEvents : "",
    disabled: !!(dq && (dq.disabled || dq.readOnly)),
    sum: sum ? (sum.innerText || "").replace(/\\s+/g, " ").trim() : "",
    sumVis: sumStyle ? sumStyle.visibility : "",
    cat: ((document.getElementById("catBtn") || {}).textContent || "").replace(/\\s+/g, " ").trim(),
    active: document.activeElement && document.activeElement.id,
  };
})()`;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitReady(page, label) {
  await page.waitForFunction(() => document.body && document.body.dataset.ready === "1" && document.body.classList.contains("d096") && document.getElementById("dq"), null, { timeout: 25000 });
  await page.evaluate(() => {
    const q = document.getElementById("q");
    if (q) q.focus();
  });
  await page.waitForFunction(() => document.body.dataset.full === "1", null, { timeout: 25000 });
  const snap = await page.evaluate(SNAP);
  assert.equal(snap.ready, "1", label + " ready");
}

async function openGovernment(page, embed) {
  if (!embed) {
    await page.evaluate(() => {
      const dir = document.getElementById("navDir");
      if (dir) dir.click();
      const globe = document.getElementById("bGlobe");
      if (globe && !globe.classList.contains("on")) globe.click();
    });
    await sleep(200);
  }
  await page.evaluate(() => {
    if (!document.body.classList.contains("fltfs")) document.getElementById("bInst").click();
  });
  await sleep(200);
  await page.evaluate(() => {
    const dq = document.getElementById("dq");
    if (dq) dq.blur();
  });
  await sleep(140);
  await page.evaluate(() => document.getElementById("catBtn").click());
  await sleep(140);
  await page.evaluate(() => {
    const all = document.querySelector('#catMenu .mi[data-a="all"]');
    if (all) all.click();
  });
  await sleep(180);
  await page.evaluate(() => document.getElementById("catBtn").click());
  await sleep(140);
  await page.evaluate(() => {
    const gov = [...document.querySelectorAll("#catMenu .mi")].find((el) => /^Government/.test((el.textContent || "").trim()));
    if (!gov) throw new Error("Government missing");
    gov.click();
  });
  await sleep(250);
  await page.evaluate(() => {
    if (!document.body.classList.contains("fltfs")) document.getElementById("bInst").click();
  });
  await sleep(220);
  await page.evaluate(() => {
    document.getElementById("instLbl").click();
    document.getElementById("dq").focus();
  });
  await page.waitForFunction(() => document.activeElement && document.activeElement.id === "dq", null, { timeout: 10000 });
}

async function typeDq(page, text) {
  await page.evaluate(() => {
    document.getElementById("instLbl").click();
    document.getElementById("dq").focus();
  });
  await page.locator("#dq").fill("");
  if (text) await page.locator("#dq").pressSequentially(text, { delay: 15 });
  await page.waitForFunction((want) => document.getElementById("dq").value === want, text, { timeout: 5000 });
}

async function blurDq(page) {
  await page.evaluate(() => {
    const dq = document.getElementById("dq");
    dq.blur();
    const other = document.getElementById("q") || document.body;
    if (other && other.focus) other.focus();
  });
  await sleep(220);
}

function assertVisibleSenate(snap, label) {
  assert.equal(snap.value, "senate", label + " value");
  assert.equal(snap.typing, true, label + " typing " + JSON.stringify(snap));
  assert.notEqual(snap.opacity, "0", label + " opacity");
  assert.notEqual(snap.pointerEvents, "none", label + " pointer-events");
  assert.equal(snap.disabled, false, label + " editable");
}

function assertPlaceholder(snap, label) {
  assert.equal(snap.value.trim(), "", label + " empty value " + JSON.stringify(snap));
  assert.equal(snap.typing, false, label + " typing removed " + JSON.stringify(snap));
  assert.match(snap.sum, /select institution/, label + " placeholder " + JSON.stringify(snap));
  assert.equal(snap.sumVis, "visible", label + " instSum visible");
}

async function exercise(browser, base, embed) {
  const label = embed ? "embed" : "standalone";
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  try {
    await page.goto(base + (embed ? "/?embed=1" : "/"), { waitUntil: "commit" });
    await waitReady(page, label);
    if (embed) assert.equal((await page.evaluate(SNAP)).embed, true, label + " embed class");
    await openGovernment(page, embed);
    const opened = await page.evaluate(SNAP);
    assert.equal(opened.fltfs, true, label + " filter open");
    assert.match(opened.cat, /Government/, label + " Government " + opened.cat);

    await typeDq(page, "senate");
    await blurDq(page);
    const afterBlur = await page.evaluate(SNAP);
    assertVisibleSenate(afterBlur, label + " after blur");

    await typeDq(page, "   ");
    await blurDq(page);
    assertPlaceholder(await page.evaluate(SNAP), label + " whitespace blur");

    await typeDq(page, "senate");
    await blurDq(page);
    await page.evaluate(() => {
      document.getElementById("instLbl").classList.remove("typing");
    });
    const stripped = await page.evaluate(SNAP);
    assert.equal(stripped.typing, false, label + " typing stripped for visible round-trip");
    await page.evaluate(() => {
      window.postMessage({ v: 1, type: "visible", bool: false }, location.origin);
    });
    await sleep(40);
    await page.evaluate(() => {
      window.postMessage({ v: 1, type: "visible", bool: true }, location.origin);
    });
    await page.waitForFunction(() => document.getElementById("instLbl").classList.contains("typing"), null, { timeout: 3000 });
    const afterVisible = await page.evaluate(SNAP);
    assertVisibleSenate(afterVisible, label + " after visible round-trip");
    await page.evaluate(() => {
      document.getElementById("dq").focus();
    });
    await page.locator("#dq").press("End");
    assert.equal(await page.locator("#dq").inputValue(), "senate", label + " still editable");

    await page.evaluate(() => {
      const dq = document.getElementById("dq");
      dq.focus();
      dq.value = "";
    });
    await sleep(40);
    const clearedFocused = await page.evaluate(SNAP);
    assert.equal(clearedFocused.value, "", label + " programmatic clear value");
    assert.equal(clearedFocused.typing, true, label + " focused empty field stays editable");
    await blurDq(page);
    assertPlaceholder(await page.evaluate(SNAP), label + " programmatic clear");

    await typeDq(page, "senate");
    await page.locator("#dq").fill("");
    await blurDq(page);
    assertPlaceholder(await page.evaluate(SNAP), label + " empty blur");

    await page.evaluate(() => {
      document.getElementById("instLbl").classList.add("typing");
      const dq = document.getElementById("dq");
      dq.value = "";
    });
    await page.evaluate(() => {
      window.postMessage({ v: 1, type: "visible", bool: true }, location.origin);
    });
    await sleep(60);
    assertPlaceholder(await page.evaluate(SNAP), label + " visible empty re-sync");

    assert.deepEqual(errors, [], label + " page errors");
    console.log(label + " #dq stayed visible with senate after blur and visible round-trip; empty, whitespace, and programmatic clear restored the placeholder");
  } finally {
    await page.close();
  }
}

const server = await startServer();
const browser = await chromium.launch();
try {
  const base = `http://127.0.0.1:${server.port}`;
  await exercise(browser, base, false);
  await exercise(browser, base, true);
} finally {
  await browser.close();
  await server.close();
}
console.log("bug401 dq blur visible ok");
