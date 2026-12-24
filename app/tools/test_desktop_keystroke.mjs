// dex279: a 1-character dex search does not fetch candidates.json or the
// p/41, p/8c, p/c6, p/c8, p/f9 profile packs on desktop or mobile.
// People view and opening a profile still load what they need.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, "../public");
const app = readFileSync(join(pub, "app.js"), "utf8");
const html = readFileSync(join(pub, "index.html"), "utf8");
const BANNED = ["/candidates.json", "/p/41.", "/p/8c.", "/p/c6.", "/p/c8.", "/p/f9."];

assert.match(app, /Qo="dex300"/);
assert.match(html, /<!-- dex300 -->/);
assert.match(html, /<title>Ultredex<\/title>/);
assert.match(app, /if\(!ua\(\)\|\|!i\.dex&&!i\.topic\)i\.q\.trim\(\)\.length<2\|\|uvCands\(\),!gt&&!ns&&Je\(\)/);
assert.match(app, /function il\(\)\{if\(!\$\?\.shards\|\|navigator\.connection\?\.saveData\|\|i\.view!=="people"&&i\.q\.trim\(\)&&\(ua\(\)\|\|i\.q\.trim\(\)\.length<2\)\)return/);
assert.match(app, /function Wc\(\)\{uvCands\(\),uvApply\(\)/);
assert.equal(html.includes("candidates.json"), false);

const CHROME = process.env.CHROME || "/opt/google/chrome/chrome";

function banned(url) {
  const path = new URL(url).pathname;
  return BANNED.filter((part) => path.includes(part));
}

async function run(width, height, steps) {
  const dir = `/tmp/udx-keystroke-${width}-${Date.now()}`;
  const chrome = spawn(CHROME, [
    "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
    "--disable-dev-shm-usage", `--window-size=${width},${height}`, "--remote-debugging-port=0",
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
  const reqs = [];
  browser.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && waiters.has(msg.id)) { waiters.get(msg.id)(msg); waiters.delete(msg.id); }
    if (msg.method === "Network.requestWillBeSent") reqs.push({ t: Date.now(), url: msg.params.request.url });
  };
  const call = (method, params, sessionId) => {
    const id = ++seq;
    browser.send(JSON.stringify({ id, method, params, sessionId }));
    return new Promise((resolve) => waiters.set(id, resolve));
  };
  const { port, close } = await startServer();
  try {
    const created = await call("Target.createTarget", { url: "about:blank" });
    const attached = await call("Target.attachToTarget", { targetId: created.result.targetId, flatten: true });
    const sid = attached.result.sessionId;
    await call("Network.enable", {}, sid);
    await call("Page.enable", {}, sid);
    await call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 500 }, sid);
    await call("Page.navigate", { url: `http://127.0.0.1:${port}/` }, sid);
    const evaluate = async (expression) => {
      const msg = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sid);
      if (msg.result?.exceptionDetails) throw new Error(JSON.stringify(msg.result.exceptionDetails).slice(0, 500));
      return msg.result?.result?.value;
    };
    await evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { if (document.body && document.body.dataset.full === "1") { clearInterval(t); res(1); } else if (Date.now() - t0 > 25000) { clearInterval(t); rej(new Error("ready timeout")); } }, 40); })`);
    await new Promise((r) => setTimeout(r, 800));
    return await steps(evaluate, reqs);
  } finally {
    chrome.kill("SIGKILL");
    await close();
  }
}

function since(reqs, t) {
  return reqs.filter((r) => r.t >= t).map((r) => r.url);
}

const desktop = await run(1280, 800, async (evaluate, reqs) => {
  const mark = Date.now();
  const typed = await evaluate(`(() => { document.getElementById("bSearch").click(); const q = document.getElementById("q"); q.focus(); q.value = "s"; q.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: "s" })); return { q: q.value, w: innerWidth, title: document.title, desk: window.matchMedia("(min-width: 900px)").matches }; })()`);
  await new Promise((r) => setTimeout(r, 1200));
  const keyUrls = since(reqs, mark);
  const openMark = Date.now();
  const opened = await evaluate(`(() => { const li = document.querySelector("#list li[data-id]"); if (!li) return null; li.click(); return li.dataset.id; })()`);
  await new Promise((r) => setTimeout(r, 1200));
  const openUrls = since(reqs, openMark);
  const peopleMark = Date.now();
  await evaluate(`document.getElementById("tPeople").click()`);
  await new Promise((r) => setTimeout(r, 1200));
  return { typed, keyUrls, opened, openUrls, peopleUrls: since(reqs, peopleMark) };
});

assert.equal(desktop.typed.q, "s");
assert.equal(desktop.typed.w, 1280);
assert.equal(desktop.typed.desk, true);
assert.equal(desktop.typed.title, "Ultredex");
const deskHit = desktop.keyUrls.flatMap((url) => banned(url).map((part) => part + " " + url));
assert.deepEqual(deskHit, [], "desktop first keystroke fetched " + deskHit.join(", "));
assert.ok(desktop.opened, "search listed a row to open");
assert.ok(desktop.openUrls.some((url) => /\/p\/[0-9a-f]{2}\.[0-9a-f]+\.json/.test(new URL(url).pathname)), "opening a result did not load its profile pack\n" + desktop.openUrls.map((u) => new URL(u).pathname).join("\n"));
assert.ok(desktop.peopleUrls.some((url) => new URL(url).pathname === "/candidates.json"), "People view did not load candidates");

const mobile = await run(390, 844, async (evaluate, reqs) => {
  const mark = Date.now();
  const typed = await evaluate(`(() => { document.getElementById("bSearch").click(); const q = document.getElementById("q"); q.focus(); q.value = "s"; q.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: "s" })); return { q: q.value, w: innerWidth, desk: window.matchMedia("(min-width: 900px)").matches }; })()`);
  await new Promise((r) => setTimeout(r, 1200));
  return { typed, urls: since(reqs, mark) };
});

assert.equal(mobile.typed.q, "s");
assert.equal(mobile.typed.desk, false);
const mobileHit = mobile.urls.flatMap((url) => banned(url).map((part) => part + " " + url));
assert.deepEqual(mobileHit, [], "mobile first keystroke fetched " + mobileHit.join(", "));
console.log("dex279 first keystroke skips candidates and p/41 p/8c p/c6 p/c8 p/f9 on desktop and mobile; a profile and People still load");
