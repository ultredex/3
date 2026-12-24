// dex300: a selected institution stays filtered on after a shared #s= link
// and after Map -> Directory. The name on that row is the value label
// beside the logo, not placeholder text. Holding that filter must not
// freeze #panel: Montgomery County PA (42091) scrolls through all 48
// Starbucks rows on desktop and on a phone.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { startServer } from "./udx_page.mjs";

const CHROME = process.env.CHROME || "/opt/google/chrome/chrome";
const SBX = "/img/logos/starbucks-siren.svg";
const DEX = "wikidata:Q37158";
const here = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(here, "../public/app.js"), "utf8");
assert.match(app, /Qo="dex300"/);
assert.match(app, /udxFltHold/);
assert.match(readFileSync(join(here, "../public/app.css"), "utf8"), /body\.d096\.fltfs:not\(\.locv\) \.panel/);

const token = Buffer.from(JSON.stringify({ dex: DEX }), "utf8").toString("base64url");
const county = Buffer.from(JSON.stringify({ dex: DEX, gs: "42", gc: "42091" }), "utf8").toString("base64url");
const server = await startServer({
  overlays: {
    [SBX]: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"></svg>'),
    // uvEnsure() calls W() when this file loads. On a local server that
    // finishes before the snapshot, W() would replace the #s= link with /
    // before boot reads it. A body that does not parse skips that rewrite.
    "/uv-usstates.js": Buffer.from("bogus"),
  },
});
const dir = `/tmp/udx-inst-hold-${Date.now()}`;
const chrome = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
  "--disable-dev-shm-usage", "--window-size=1280,800", "--remote-debugging-port=0",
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

async function evaluate(expression) {
  const msg = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sid);
  if (msg.result?.exceptionDetails) {
    throw new Error(msg.result.exceptionDetails.text + " " + JSON.stringify(msg.result.exceptionDetails.exception || ""));
  }
  return msg.result?.result?.value;
}

const SNAP = `(() => {
  const lbl = document.querySelector("#instSum .lbl");
  const ph = document.querySelector("#instSum .ph");
  const dq = document.getElementById("dq");
  const btn = document.getElementById("bInst");
  const bar = document.getElementById("barGeo");
  const th2 = document.getElementById("th2");
  const thCat = document.getElementById("thCat");
  const img = th2 && th2.querySelector("img");
  const catImg = thCat && thCat.querySelector("img");
  const cs = lbl ? getComputedStyle(lbl) : null;
  const shown = bar ? getComputedStyle(bar).display : "none";
  const box = bar ? bar.getBoundingClientRect() : { width: 0, height: 0 };
  return {
    fltfs: document.body.classList.contains("fltfs"),
    on: !!(btn && btn.classList.contains("on")),
    pressed: btn ? btn.getAttribute("aria-pressed") : "",
    closed: document.getElementById("panel").classList.contains("closed"),
    name: lbl ? lbl.textContent : "",
    ph: ph ? ph.textContent : "",
    typing: document.getElementById("instLbl").classList.contains("typing"),
    weight: cs ? cs.fontWeight : "",
    color: cs ? cs.color : "",
    dqOpacity: dq ? getComputedStyle(dq).opacity : "",
    dqValue: dq ? dq.value : "",
    shown,
    row: box.width > 1 && box.height > 1 && shown !== "none",
    logo: img ? img.getAttribute("src") : "",
    catLogo: catImg ? catImg.getAttribute("src") : "",
    n: document.querySelectorAll("#list li[data-id]").length,
    cat: ((document.getElementById("catBtn") || {}).textContent || "").replace(/\s+/g, " ").trim(),
    dex: (location.hash || ""),
    oy: getComputedStyle(document.getElementById("panel")).overflowY,
  };
})()`;

function assertHeld(snap, label) {
  assert.equal(snap.fltfs, true, label + " filter is off");
  assert.equal(snap.on, true, label + " #bInst is light");
  assert.equal(snap.pressed, "true", label + " #bInst is not pressed");
  assert.equal(snap.closed, false, label + " directory list is closed");
  assert.equal(snap.name, "Starbucks", label + " name");
  assert.match(snap.cat, /Compan/, label + " category row missing " + JSON.stringify(snap.cat));
  assert.equal(snap.ph, "", label + " name is placeholder text");
  assert.equal(snap.typing, false, label + " the field is in search mode");
  assert.equal(snap.weight, "600", label + " name weight");
  assert.equal(snap.color, "rgb(17, 17, 17)", label + " name color");
  assert.equal(snap.dqOpacity, "0", label + " the placeholder input is showing");
  assert.equal(snap.dqValue, "", label + " the name was typed into the field");
  assert.equal(snap.row, true, label + " filter row is hidden");
  assert.equal(snap.logo, SBX, label + " logo is not on the filter row");
  assert.equal(snap.catLogo, "", label + " logo stayed on the category row");
  assert.ok(snap.n > 0, label + " location list is empty");
  assert.match(snap.oy, /^(auto|scroll)$/, label + " #panel overflow-y is " + snap.oy);
}

try {
  await call("Page.navigate", { url: `http://127.0.0.1:${server.port}/#s=${token}` }, sid);
  await evaluate(`new Promise((res, rej) => {
    const t0 = Date.now();
    const t = setInterval(() => {
      const lbl = document.querySelector("#instSum .lbl");
      const ready = document.body && document.body.dataset.full === "1" && lbl && lbl.textContent === "Starbucks" && document.body.classList.contains("fltfs");
      if (ready) { clearInterval(t); res(1); }
      else if (Date.now() - t0 > 25000) {
        clearInterval(t);
        const btn = document.getElementById("bInst");
        rej(new Error("restore timeout href=" + location.href + " full=" + (document.body && document.body.dataset.full) + " sum=" + ((document.getElementById("instSum") || {}).textContent) + " fltfs=" + (document.body && document.body.classList.contains("fltfs")) + " pressed=" + (btn && btn.getAttribute("aria-pressed"))));
      }
    }, 40);
  })`);
  const restored = await evaluate(SNAP);
  assertHeld(restored, "shared link");
  assert.match(restored.dex, /#s=/, "shared link did not keep the hash");

  await evaluate(`document.getElementById("bGlobe").click()`);
  await evaluate(`new Promise((res, rej) => {
    const t0 = Date.now();
    const t = setInterval(() => {
      if (document.getElementById("panel").classList.contains("closed")) { clearInterval(t); res(1); }
      else if (Date.now() - t0 > 5000) { clearInterval(t); rej(new Error("map did not open")); }
    }, 30);
  })`);
  await evaluate(`document.getElementById("navDir").click()`);
  await evaluate(`new Promise((res, rej) => {
    const t0 = Date.now();
    const t = setInterval(() => {
      const lbl = document.querySelector("#instSum .lbl");
      const back = !document.getElementById("panel").classList.contains("closed") && document.body.classList.contains("fltfs") && lbl && lbl.textContent === "Starbucks" && !document.getElementById("instLbl").classList.contains("typing");
      if (back) { clearInterval(t); res(1); }
      else if (Date.now() - t0 > 10000) {
        clearInterval(t);
        rej(new Error("directory timeout fltfs=" + document.body.classList.contains("fltfs") + " name=" + (lbl && lbl.textContent) + " typing=" + document.getElementById("instLbl").classList.contains("typing")));
      }
    }, 40);
  })`);
  const returned = await evaluate(SNAP);
  assertHeld(returned, "map then directory");

  await evaluate(`document.getElementById("bInst").click()`);
  await evaluate(`new Promise((res, rej) => {
    const t0 = Date.now();
    const t = setInterval(() => {
      if (!document.body.classList.contains("fltfs")) { clearInterval(t); res(1); }
      else if (Date.now() - t0 > 4000) { clearInterval(t); rej(new Error("filter did not close")); }
    }, 30);
  })`);
  await evaluate(`document.getElementById("bInst").click()`);
  await evaluate(`new Promise((res, rej) => {
    const t0 = Date.now();
    const t = setInterval(() => {
      const lbl = document.querySelector("#instSum .lbl");
      const on = document.body.classList.contains("fltfs") && lbl && lbl.textContent === "Starbucks" && !document.getElementById("instLbl").classList.contains("typing");
      if (on) { clearInterval(t); res(1); }
      else if (Date.now() - t0 > 4000) { clearInterval(t); rej(new Error("filter reopen name=" + (lbl && lbl.textContent) + " typing=" + document.getElementById("instLbl").classList.contains("typing"))); }
    }, 30);
  })`);
  const reopened = await evaluate(SNAP);
  assertHeld(reopened, "filter button");

  async function setViewport(width, height) {
    await call("Emulation.setDeviceMetricsOverride", {
      width, height, deviceScaleFactor: 1, mobile: width < 900,
    }, sid);
  }
  async function openCounty(width) {
    await call("Page.navigate", { url: `http://127.0.0.1:${server.port}/?w=${width}#s=${county}` }, sid);
    await evaluate(`new Promise((res, rej) => {
      const t0 = Date.now();
      const t = setInterval(() => {
        const lbl = document.querySelector("#instSum .lbl");
        const sub = (document.getElementById("subN") || {}).textContent || "";
        const rows = document.querySelectorAll("#locList .lrow").length;
        const ready = document.body && document.body.dataset.full === "1" && lbl && lbl.textContent === "Starbucks" && document.body.classList.contains("fltfs") && document.body.classList.contains("locv") && rows > 0 && /^48\\b/.test(sub.trim());
        if (ready) { clearInterval(t); res(1); }
        else if (Date.now() - t0 > 40000) {
          clearInterval(t);
          rej(new Error("county timeout rows=" + rows + " sub=" + sub + " locv=" + document.body.classList.contains("locv") + " fltfs=" + document.body.classList.contains("fltfs") + " name=" + (lbl && lbl.textContent)));
        }
      }, 50);
    })`);
  }
  async function scrollCounty(label) {
    const end = await evaluate(`(async () => {
      const panel = document.getElementById("panel");
      const oy = getComputedStyle(panel).overflowY;
      const seen = new Set();
      let dup = 0;
      const take = () => {
        const labs = [];
        for (const r of document.querySelectorAll("#locList .lrow")) {
          seen.add(+r.dataset.k);
          const nm = (r.querySelector(".nm") || {}).textContent || "";
          labs.push(nm.trim().toLowerCase());
        }
        dup = new Set(labs).size === labs.length ? 0 : 1;
      };
      panel.scrollTop = 0;
      panel.dispatchEvent(new Event("scroll"));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      take();
      const startN = seen.size;
      const startMax = seen.size ? Math.max(...seen) : -1;
      const startMin = seen.size ? Math.min(...seen) : -1;
      let stuck = 0;
      let prev = -1;
      for (let i = 0; i < 80 && seen.size < 48; i++) {
        const step = Math.max(66, Math.floor(panel.clientHeight / 3));
        const room = panel.scrollHeight - panel.clientHeight;
        panel.scrollTop = Math.min(room, panel.scrollTop + step);
        panel.dispatchEvent(new Event("scroll"));
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        take();
        if (panel.scrollTop === prev) stuck++; else stuck = 0;
        prev = panel.scrollTop;
        if (stuck > 4) break;
      }
      panel.scrollTop = panel.scrollHeight;
      panel.dispatchEvent(new Event("scroll"));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      take();
      const keys = [...seen].sort((a, b) => a - b);
      const view = document.getElementById("listView");
      const box = panel.getBoundingClientRect();
      return {
        oy,
        viewOy: view ? getComputedStyle(view).overflowY : "",
        boxH: Math.round(box.height),
        startN,
        startMin,
        startMax,
        seen: seen.size,
        dup,
        max: keys.length ? keys[keys.length - 1] : -1,
        missing: [...Array(48).keys()].filter((k) => !seen.has(k)),
        scrollH: panel.scrollHeight,
        clientH: panel.clientHeight,
        scrollTop: panel.scrollTop,
        total: (document.getElementById("subN") || {}).textContent || "",
        name: (document.querySelector("#instSum .lbl") || {}).textContent || "",
      };
    })()`);
    assert.match(end.oy, /^(auto|scroll)$/, label + " #panel overflow-y is " + end.oy + " " + JSON.stringify(end));
    assert.ok(end.scrollH > end.clientH, label + " #panel does not scroll " + JSON.stringify(end));
    assert.ok(end.startN > 0 && end.startN < 48, label + " first paint was " + end.startN + " " + JSON.stringify(end));
    assert.equal(end.startMin, 0, label + " the list did not open at the top " + JSON.stringify(end));
    assert.ok(end.seen > end.startN, label + " scrolling did not render more rows " + JSON.stringify(end));
    assert.equal(end.dup, 0, label + " duplicate Town, ST rows " + JSON.stringify(end));
    assert.ok(end.seen < 48, label + " location rows were not deduped " + end.seen + " " + end.total);
    assert.equal(end.name, "Starbucks", label + " dropped the institution");
    assert.match(end.total, /^48\b/, label + " total " + end.total);
    return end;
  }

  const counts = {};
  for (const [label, width, height] of [["desktop", 1280, 800], ["mobile", 390, 844]]) {
    await setViewport(width, height);
    await openCounty(width);
    counts[label] = await scrollCounty(label + " " + width + "x" + height);
  }
  console.log(`dex300 institution filter: shared link and Map -> Directory keep Starbucks on, ${returned.n} rows; Montgomery 42091 desktop ${counts.desktop.seen}/${counts.desktop.total} (first paint ${counts.desktop.startN}), mobile ${counts.mobile.seen}/${counts.mobile.total} (first paint ${counts.mobile.startN})`);
} finally {
  try { browser.close(); } catch {}
  chrome.kill("SIGKILL");
  await server.close();
}
