// dex279: the first keystroke in #bSearch stays under 60 ms. qu still lists
// people for a multi-character All search; that scan is not on the key event.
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
const WORDS = ["chicago", "harvard", "starbucks", "pennsylvania"];
const PEOPLE = [
  ["Joe Biden", "Joe Biden"],
  ["Sununu", "Sununu"],
  ["Bernard Sanders", "Bernie Sanders"],
  ["pelosi", "Nancy Pelosi"],
  ["bernie sanders", "Bernie Sanders"],
  ["fetterman", "John Fetterman"],
];
const LIMIT = 60;

assert.match(app, /Qo="dex300"/);
assert.match(html, /<!-- dex300 -->/);
assert.match(app, /t\.isTrusted\?udxArmKey\(\)/);
assert.match(app, /function udxFireKey\(\)\{if\(!udxKeyHold\)return/);
assert.match(app, /function qu\(\)\{let t=document\.getElementById\("listExtra"\)/);
assert.match(app, /if\(!ua\(\)\|\|!i\.dex&&!i\.topic\)i\.q\.trim\(\)\.length<2\|\|uvCands\(\)/);
assert.match(app, /let e=Ou\(\),n=Hu\(\)/);

const CHROME = process.env.CHROME || "/opt/google/chrome/chrome";

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function run(width, height) {
  const dir = `/tmp/udx-keylat-${width}-${Date.now()}`;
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
  browser.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && waiters.has(msg.id)) { waiters.get(msg.id)(msg); waiters.delete(msg.id); }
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
    await call("Page.enable", {}, sid);
    await call("Runtime.enable", {}, sid);
    await call("Emulation.setDeviceMetricsOverride", {
      width, height, deviceScaleFactor: width < 500 ? 2 : 1, mobile: width < 500,
    }, sid);
    await call("Page.addScriptToEvaluateOnNewDocument", {
      source: `window.__ev=[];try{new PerformanceObserver((l)=>{for(const e of l.getEntries())if(e.entryType==="event")window.__ev.push({name:e.name,dur:e.duration,start:e.startTime})}).observe({type:"event",durationThreshold:16,buffered:true})}catch(e){window.__evErr=String(e)}`,
    }, sid);
    await call("Page.navigate", { url: `http://127.0.0.1:${port}/` }, sid);
    const evaluate = async (expression) => {
      const msg = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sid);
      if (msg.result?.exceptionDetails) throw new Error(JSON.stringify(msg.result.exceptionDetails).slice(0, 500));
      return msg.result?.result?.value;
    };
    await evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { const b = document.body; if (b && b.dataset.full === "1" && b.dataset.people === "1") { clearInterval(t); res(1); } else if (Date.now() - t0 > 25000) { clearInterval(t); rej(new Error("ready " + (b && b.dataset.full) + " " + (b && b.dataset.people))); } }, 40); })`);
    await evaluate(`document.getElementById("bSearch").click()`);
    await evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { if (document.body.classList.contains("srchfs") && document.activeElement && document.activeElement.id === "q") { clearInterval(t); res(1); } else if (Date.now() - t0 > 4000) { clearInterval(t); rej(new Error("search not open")); } }, 20); })`);
    const obs = await evaluate(`window.__evErr || "ok"`);
    assert.equal(obs, "ok");

    async function clear() {
      await evaluate(`(() => { const q = document.getElementById("q"); q.focus(); q.value = ""; q.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "deleteContentBackward" })); })()`);
      await sleep(40);
    }
    async function key(ch) {
      const code = ch === " " ? "Space" : "Key" + ch.toUpperCase();
      const vk = ch === " " ? 32 : ch.toUpperCase().charCodeAt(0);
      const before = await evaluate(`performance.now()`);
      await call("Input.dispatchKeyEvent", {
        type: "keyDown", key: ch, code, text: ch, unmodifiedText: ch,
        windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk,
      }, sid);
      await call("Input.dispatchKeyEvent", {
        type: "keyUp", key: ch, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk,
      }, sid);
      return evaluate(`new Promise((res) => { const t0 = performance.now(); const tick = () => { const neu = window.__ev.filter((e) => e.start >= ${before - 5}); if (neu.length || performance.now() - t0 > 180) res({ q: document.getElementById("q").value, ev: neu }); else setTimeout(tick, 16); }; setTimeout(tick, 20); })`);
    }
    async function text() {
      return evaluate(`(() => { const list = document.getElementById("list"); const extra = document.getElementById("listExtra"); return ((list && list.innerText) || "") + "\\n" + ((extra && extra.innerText) || ""); })()`);
    }

    const rows = [];
    for (let run = 1; run <= 3; run++) {
      for (const word of WORDS) {
        await clear();
        const hit = await key(word[0]);
        const durs = (hit.ev || []).map((e) => e.dur);
        const max = durs.length ? Math.max(...durs) : 0;
        rows.push({ run, word, ch: word[0], q: hit.q, max });
        assert.equal(hit.q, word[0], word + " first key");
        assert.ok(max < LIMIT, `${width}x${height} ${word} run ${run} first key ${max} ms`);
      }
    }
    await clear();
    for (const ch of "chicago") {
      await key(ch);
      await sleep(12);
    }
    let listed = "";
    const listedAt = Date.now();
    while (Date.now() - listedAt < 4000) {
      listed = await text();
      if (/Chicago/.test(listed)) break;
      await sleep(40);
    }
    assert.match(listed, /Chicago/, "chicago did not list Chicago\n" + listed.slice(0, 240));

    for (const [typed, needle] of PEOPLE) {
      await clear();
      for (const ch of typed) {
        await key(ch);
        await sleep(12);
      }
      let body = "";
      const t0 = Date.now();
      while (Date.now() - t0 < 4000) {
        body = await text();
        if (body.toLowerCase().includes(needle.toLowerCase())) break;
        await sleep(40);
      }
      assert.match(body, new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"), typed + " missing\n" + body.slice(0, 240));
    }
    return rows;
  } finally {
    try { browser.close(); } catch {}
    chrome.kill("SIGKILL");
    await close();
  }
}

const desktop = await run(1280, 800);
const mobile = await run(390, 844);
const fmt = (rows) => rows.map((r) => `${r.word[0]}:${r.max}`).join(" ");
console.log(`dex279 keystroke: desktop ${fmt(desktop)}; mobile ${fmt(mobile)}; people Joe Biden, Sununu, Bernie Sanders, Pelosi, Fetterman`);
