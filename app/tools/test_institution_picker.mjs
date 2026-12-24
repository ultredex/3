// dex279: the institution picker has one text input, the institution field.
// Typing in that field filters the suggestion list. The list sits under the
// field and scrolls inside itself. Choosing a row still selects it.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { startServer } from "./udx_page.mjs";

const CHROME = process.env.CHROME || "/opt/google/chrome/chrome";
const here = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(here, "../public/app.js"), "utf8");
assert.match(app, /Qo="dex300"/);

const server = await startServer();
const dir = `/tmp/udx-inst-picker-${Date.now()}`;
const chrome = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
  "--disable-dev-shm-usage", "--window-size=390,844", "--remote-debugging-port=0",
  `--user-data-dir=${dir}`, "about:blank",
], { stdio: ["ignore", "ignore", "pipe"] });
let stderr = "";
chrome.stderr.on("data", (b) => { stderr += b.toString(); });
const wsUrl = await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error("chrome did not open a devtools port\n" + stderr.slice(-400))), 20000);
  chrome.stderr.on("data", () => {
    const m = stderr.match(/DevTools listening on (ws:\/\/\S+)/);
    if (m) { clearTimeout(timer); resolve(m[1]); }
  });
});
const browser = new WebSocket(wsUrl);
await new Promise((resolve, reject) => { browser.onopen = resolve; browser.onerror = reject; });
let seq = 0;
const waiters = new Map();
browser.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && waiters.has(msg.id)) { waiters.get(msg.id)(msg); waiters.delete(msg.id); }
};
const call = (method, params, sessionId) => {
  const id = ++seq;
  browser.send(JSON.stringify({ id, method, params, sessionId }));
  return new Promise((resolve) => waiters.set(id, resolve));
};
const targets = await call("Target.getTargets");
let page = (targets.result?.targetInfos || []).find((t) => t.type === "page");
if (!page) page = { targetId: (await call("Target.createTarget", { url: "about:blank" })).result.targetId };
const sid = (await call("Target.attachToTarget", { targetId: page.targetId, flatten: true })).result.sessionId;
await call("Page.enable", {}, sid);
await call("Runtime.enable", {}, sid);
await call("Emulation.setDeviceMetricsOverride", {
  width: 390, height: 844, deviceScaleFactor: 2, mobile: true,
}, sid);

async function evaluate(expression) {
  const msg = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sid);
  if (msg.result?.exceptionDetails) {
    throw new Error(msg.result.exceptionDetails.text + " " + JSON.stringify(msg.result.exceptionDetails.exception || ""));
  }
  return msg.result?.result?.value;
}

const SNAP = `(() => {
  const visibleInput = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    if (el.disabled || el.readOnly) return false;
    if (s.display === "none" || s.visibility === "hidden" || Number(s.opacity) === 0) return false;
    if (s.pointerEvents === "none") return false;
    return r.width >= 1 && r.height >= 1;
  };
  const inputs = [...document.querySelectorAll("input, textarea")].filter(visibleInput).map((el) => el.id);
  const field = document.getElementById("barGeo").getBoundingClientRect();
  const list = document.getElementById("list");
  const lr = list.getBoundingClientRect();
  const ls = getComputedStyle(list);
  const rows = [...list.querySelectorAll("li[data-id]")].map((li) => ({
    id: li.dataset.id,
    text: (li.innerText || "").replace(/\\s+/g, " ").trim(),
  }));
  const th2 = document.getElementById("th2");
  const img = th2 && th2.querySelector("img");
  return {
    fltfs: document.body.classList.contains("fltfs"),
    active: document.activeElement && document.activeElement.id,
    inputs,
    fieldBottom: field.bottom,
    listTop: lr.top,
    listHeight: lr.height,
    overflowY: ls.overflowY,
    scrollHeight: list.scrollHeight,
    clientHeight: list.clientHeight,
    n: rows.length,
    rows: rows.slice(0, 8),
    name: ((document.getElementById("instSum") || {}).innerText || "").replace(/\\s+/g, " ").trim(),
    logo: img ? img.getAttribute("src") : "",
  };
})()`;

try {
  await call("Page.navigate", { url: `http://127.0.0.1:${server.port}/` }, sid);
  await evaluate(`new Promise((res, rej) => {
    const t0 = Date.now();
    const t = setInterval(() => {
      if (document.body && document.body.dataset.ready === "1" && document.body.classList.contains("d096") && document.getElementById("dq")) { clearInterval(t); res(1); }
      else if (Date.now() - t0 > 20000) { clearInterval(t); rej(new Error("ui timeout")); }
    }, 30);
  })`);
  await evaluate(`document.getElementById("q").focus(); new Promise((res, rej) => {
    const t0 = Date.now();
    const t = setInterval(() => {
      if (document.body.dataset.full === "1") { clearInterval(t); res(1); }
      else if (Date.now() - t0 > 25000) { clearInterval(t); rej(new Error("full timeout")); }
    }, 40);
  })`);
  await evaluate(`document.getElementById("navDir").click()`);
  await evaluate(`(() => { const g = document.getElementById("bGlobe"); if (g && !g.classList.contains("on")) g.click(); })()`);
  await evaluate(`document.getElementById("instLbl").click()`);
  await evaluate(`new Promise((res, rej) => {
    const t0 = Date.now();
    const t = setInterval(() => {
      const n = document.querySelectorAll("#list li[data-id]").length;
      const focused = document.activeElement && document.activeElement.id === "dq";
      if (document.body.classList.contains("fltfs") && focused && n > 8) { clearInterval(t); res(n); }
      else if (Date.now() - t0 > 15000) { clearInterval(t); rej(new Error("picker " + n + " fltfs " + document.body.classList.contains("fltfs"))); }
    }, 40);
  })`);

  const open = await evaluate(SNAP);
  assert.equal(open.fltfs, true, "institution picker did not open");
  assert.deepEqual(open.inputs, ["dq"], "picker has more than the institution field: " + open.inputs.join(","));
  assert.ok(open.listTop >= open.fieldBottom - 2, "suggestion list is not below the institution field");
  assert.ok(open.overflowY === "auto" || open.overflowY === "scroll", "suggestion list does not scroll: " + open.overflowY);
  assert.ok(open.scrollHeight > open.clientHeight, "suggestion list has nothing to scroll");
  assert.ok(open.clientHeight < open.scrollHeight, "suggestion list is not clipped to its own box");
  const before = open.n;

  await evaluate(`(() => {
    const dq = document.getElementById("dq");
    dq.focus();
    dq.value = "mcdonald";
    dq.dispatchEvent(new InputEvent("input", { bubbles: true }));
  })()`);
  await evaluate(`new Promise((res, rej) => {
    const t0 = Date.now();
    const t = setInterval(() => {
      const rows = [...document.querySelectorAll("#list li[data-id]")];
      const hit = rows.some((li) => /mcdonald/i.test(li.innerText || ""));
      if (hit && rows.length > 0 && rows.length < ${before}) { clearInterval(t); res(rows.length); }
      else if (Date.now() - t0 > 8000) { clearInterval(t); rej(new Error("filter left " + rows.length)); }
    }, 40);
  })`);
  const typed = await evaluate(SNAP);
  assert.deepEqual(typed.inputs, ["dq"], "typing opened another text input: " + typed.inputs.join(","));
  assert.ok(typed.n > 0 && typed.n < before, "typing did not filter the suggestion list");
  assert.ok(typed.rows.every((row) => /mcdonald/i.test(row.text)), "suggestions are not filtered to the institution field: " + typed.rows.map((r) => r.text).join(" | "));
  assert.ok(typed.listTop >= typed.fieldBottom - 2, "filtered suggestions left the field");
  const picked = typed.rows.find((row) => row.id === "wikidata:Q38076") || typed.rows[0];
  assert.ok(picked, "no suggestion to select");

  await evaluate(`document.querySelector('#list li[data-id="${picked.id}"]').click()`);
  await evaluate(`new Promise((res, rej) => {
    const t0 = Date.now();
    const t = setInterval(() => {
      const name = ((document.getElementById("instSum") || {}).innerText || "");
      const img = document.querySelector("#th2 img");
      if (/mcdonald/i.test(name) && img) { clearInterval(t); res(1); }
      else if (Date.now() - t0 > 8000) { clearInterval(t); rej(new Error("select " + name + " logo " + (img && img.getAttribute("src")))); }
    }, 40);
  })`);
  const selected = await evaluate(SNAP);
  assert.match(selected.name, /mcdonald/i, "selecting a suggestion did not fill the institution field");
  assert.match(selected.logo, /mcdonalds-golden-arches\.svg/, "the bar's left slot did not take the entity logo");
  console.log(`dex279 institution picker: one field, ${before} -> ${typed.n} suggestions, selected ${selected.name}`);
} finally {
  try { browser.close(); } catch {}
  chrome.kill("SIGKILL");
  await server.close();
}
