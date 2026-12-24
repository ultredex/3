// dex300: a 1-character All search does not fetch candidates.json, the
// candidate photo pins, or p/* profile shards. A 2-character query does.
// Desktop and mobile.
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
const CHROME = process.env.CHROME || "/opt/google/chrome/chrome";
const SHORT = ["s", "c"];
const PEOPLE = [
  ["bernie sanders", "Bernie Sanders"],
  ["pelosi", "Pelosi"],
  ["biden", "Biden"],
  ["sununu", "Sununu"],
  ["fetterman", "Fetterman"],
];

assert.match(app, /Qo="dex300"/);
assert.match(html, /<!-- dex300 -->/);
assert.match(app, /if\(!ua\(\)\|\|!i\.dex&&!i\.topic\)i\.q\.trim\(\)\.length<2\|\|uvCands\(\),!gt&&!ns&&Je\(\)/);
assert.match(app, /function il\(\)\{if\(!\$\?\.shards\|\|navigator\.connection\?\.saveData\|\|i\.view!=="people"&&i\.q\.trim\(\)&&\(ua\(\)\|\|i\.q\.trim\(\)\.length<2\)\)return/);
assert.match(app, /A\("\/candidates\.json"\),A\("\/cand-photos\.json"\)/);
assert.equal(html.includes("candidates.json"), false);

function pathOf(url) {
  return new URL(url).pathname;
}
function heavy(path) {
  return path === "/candidates.json" || path === "/cand-photos.json" || path === "/img/cand/fallback.json" || /\/p\/[0-9a-f]{2}\.[0-9a-f]+\.json$/.test(path);
}

async function run(width, height) {
  const dir = `/tmp/udx-1char-${width}-${Date.now()}`;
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
  const reqs = new Map();
  browser.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && waiters.has(msg.id)) { waiters.get(msg.id)(msg); waiters.delete(msg.id); }
    const p = msg.params || {};
    if (msg.method === "Network.requestWillBeSent") reqs.set(p.requestId, { url: p.request.url, t: Date.now(), enc: 0 });
    if (msg.method === "Network.loadingFinished") {
      const row = reqs.get(p.requestId);
      if (row) row.enc = p.encodedDataLength || row.enc;
    }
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
    await evaluate(`document.getElementById("bSearch").click()`);
    await new Promise((r) => setTimeout(r, 800));

    const since = (t) => [...reqs.values()].filter((r) => r.t >= t);
    const stats = (rows) => ({
      n: rows.length,
      bytes: rows.reduce((a, r) => a + (r.enc || 0), 0),
      heavy: rows.map((r) => pathOf(r.url)).filter(heavy),
    });
    async function typeQuery(q) {
      return evaluate(`(() => { const input = document.getElementById("q"); input.focus(); input.value = ${JSON.stringify(q)}; input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: ${JSON.stringify(q)} })); return input.value; })()`);
    }
    async function text() {
      return evaluate(`(() => { const list = document.getElementById("list"); const extra = document.getElementById("listExtra"); return ((list && list.innerText) || "") + "\\n" + ((extra && extra.innerText) || ""); })()`);
    }

    const short = {};
    for (const q of SHORT) {
      const mark = Date.now();
      const typed = await typeQuery(q);
      assert.equal(typed, q);
      await new Promise((r) => setTimeout(r, 2500));
      const body = await text();
      assert.ok(body.trim().length > 40, q + " cleared the directory\n" + body.slice(0, 200));
      short[q] = stats(since(mark));
      assert.deepEqual(short[q].heavy, [], width + " " + q + " fetched " + short[q].heavy.join(", "));
    }

    const waMark = Date.now();
    await typeQuery("wa");
    let waBody = "";
    const waT0 = Date.now();
    while (Date.now() - waT0 < 8000) {
      waBody = await text();
      if (/Walker Stapleton/.test(waBody) && /Walt Maddox/.test(waBody)) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    await new Promise((r) => setTimeout(r, 1500));
    assert.match(waBody, /Walker Stapleton[\s\S]{0,80}Governor\s*·\s*CO/, "Walker Stapleton missing\n" + waBody.slice(0, 500));
    assert.match(waBody, /Walt Maddox[\s\S]{0,80}Governor\s*·\s*AL/, "Walt Maddox missing\n" + waBody.slice(0, 500));
    const wa = stats(since(waMark));
    assert.ok(wa.heavy.includes("/candidates.json"), "wa did not load candidates\n" + wa.heavy.join(", "));

    const people = [];
    for (const [q, needle] of PEOPLE) {
      const mark = Date.now();
      await typeQuery(q);
      let body = "";
      const t0 = Date.now();
      while (Date.now() - t0 < 8000) {
        body = await text();
        if (body.toLowerCase().includes(needle.toLowerCase())) break;
        await new Promise((r) => setTimeout(r, 50));
      }
      await new Promise((r) => setTimeout(r, 1500));
      assert.ok(body.toLowerCase().includes(needle.toLowerCase()), q + " missing " + needle + "\n" + body.slice(0, 400));
      people.push({ q, ...stats(since(mark)) });
    }
    const warmed = [...wa.heavy, ...people.flatMap((row) => row.heavy)];
    if (width < 500) assert.ok(warmed.some((p) => /\/p\/[0-9a-f]{2}\./.test(p)), "mobile people search did not warm a profile shard");
    return { short, wa, people };
  } finally {
    chrome.kill("SIGKILL");
    await close();
  }
}

const desktop = await run(1280, 800);
const mobile = await run(390, 844);
const fmt = (row) => row.n + " req / " + row.bytes + " B";
console.log("dex300 1-char deferral: desktop s " + fmt(desktop.short.s) + ", c " + fmt(desktop.short.c) + ", wa " + fmt(desktop.wa) + "; mobile s " + fmt(mobile.short.s) + ", c " + fmt(mobile.short.c) + ", wa " + fmt(mobile.wa) + "; Walker Stapleton, Walt Maddox, bernie sanders, pelosi, biden, sununu, fetterman");
