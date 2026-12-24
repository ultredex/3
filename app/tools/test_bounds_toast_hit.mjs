// dex279: the boundary notice stays tappable with Starbucks results open.
// On a phone and on the desktop the pill sits on the sheet's top edge, above
// the result rows, at z-index 1004. With the sheet closed it sits on the map.
// elementFromPoint at the pill and the dismiss control must hit the notice.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, "../public");
const app = readFileSync(join(pub, "app.js"), "utf8");
const html = readFileSync(join(pub, "index.html"), "utf8");
assert.match(app, /Qo="dex300"/);
assert.equal(app.includes("__boundsAc"), false, "shipped app.js must not expose the test hook");
assert.match(app, /z-index:1004/);
const src = html.match(/src="(\/app\.dex300\.[0-9a-f]{32}\.js)"/);
assert.ok(src, "dex279 script src");
const hooked = app.replace(
  "boundsAnchor(o)}var boundsLy",
  "boundsAnchor(o)}globalThis.__boundsAc=ac;var boundsLy",
);
assert.notEqual(hooked, app);
const CHROME = process.env.CHROME || "/opt/google/chrome/chrome";
if (!existsSync(CHROME)) {
  console.log("dex279 bounds toast hit: chrome is not installed, layout check not run");
  process.exit(0);
}

const server = await startServer({ overlays: { [src[1]]: hooked, "/app.js": hooked } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function open(width, height) {
  const dir = `/tmp/udx-toast-${width}x${height}`;
  const chrome = spawn(CHROME, [
    "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
    "--disable-dev-shm-usage", `--window-size=${width},${height}`,
    "--remote-debugging-port=0", `--user-data-dir=${dir}`, "about:blank",
  ], { stdio: ["ignore", "ignore", "pipe"] });
  let stderr = "";
  chrome.stderr.on("data", (b) => { stderr += b.toString(); });
  const wsUrl = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("devtools\n" + stderr.slice(-400))), 20000);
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
  const infos = targets.result?.targetInfos || [];
  const page = infos.find((t) => t.type === "page") || { targetId: (await call("Target.createTarget", { url: "about:blank" })).result.targetId };
  const attached = await call("Target.attachToTarget", { targetId: page.targetId, flatten: true });
  const sid = attached.result.sessionId;
  await call("Page.enable", {}, sid);
  await call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 900 }, sid);
  await call("Page.navigate", { url: `http://127.0.0.1:${server.port}/` }, sid);
  const evaluate = async (expression) => {
    const msg = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sid);
    if (msg.result?.exceptionDetails) throw new Error(JSON.stringify(msg.result.exceptionDetails).slice(0, 800));
    return msg.result?.result?.value;
  };
  await evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { if (document.body && document.body.dataset.full === "1" && window.__boundsAc) { clearInterval(t); res(1); } else if (Date.now() - t0 > 20000) { clearInterval(t); rej(new Error("ready " + (document.body && document.body.dataset.full) + " hook " + typeof window.__boundsAc)); } }, 40); })`);
  return {
    evaluate,
    async close() { try { browser.close(); } catch {} chrome.kill("SIGKILL"); },
  };
}

const HIT = `(() => {
  const warn = document.getElementById("boundWarn");
  const btn = warn && warn.querySelector("button");
  const row = document.querySelector("#locList .lrow");
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom };
  };
  const name = (el) => !el ? null : (el.id ? el.tagName + "#" + el.id : el.tagName + "." + String(el.className || "").split(/\\s+/)[0]);
  const at = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const hit = document.elementFromPoint(x, y);
    return { x, y, hit: name(hit), warn: !!(hit && hit.closest && hit.closest("#boundWarn")), label: hit && hit.getAttribute && hit.getAttribute("aria-label") };
  };
  const pill = warn && warn.firstElementChild;
  const pr = box(pill), rr = box(row), wr = box(warn);
  const overlap = pr && rr ? !(pr.right <= rr.x || rr.right <= pr.x || pr.bottom <= rr.y || rr.bottom <= pr.y) : false;
  const map = document.getElementById("map");
  let behind = null;
  if (pill) {
    const r = pill.getBoundingClientRect();
    warn.style.visibility = "hidden";
    const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    behind = name(el && el.closest ? (el.closest("#map, #panel, .lrow, #boundWarn") || el) : el);
    warn.style.visibility = "";
  }
  return {
    cls: document.body.className,
    z: warn ? getComputedStyle(warn).zIndex : "",
    hidden: warn ? warn.hidden : null,
    pe: warn ? getComputedStyle(warn).pointerEvents : "",
    pillPe: pill ? getComputedStyle(pill).pointerEvents : "",
    warn: wr, pill: pr, row: rr, overlap,
    center: at(pill),
    dismiss: at(btn),
    mapVis: map ? getComputedStyle(map).visibility : "",
    behind,
    shift: (document.getElementById("locList") || {}).style ? document.getElementById("locList").style.transform : "",
    gap: (() => {
      const g = document.getElementById("boundGap");
      const panel = document.getElementById("panel");
      if (!g || g.hidden) return null;
      const r = g.getBoundingClientRect();
      return { y: r.y, h: r.height, panelTop: panel ? panel.getBoundingClientRect().top : null };
    })(),
  };
})()`;

const results = {};
try {
  for (const [w, h] of [[390, 844], [1280, 800]]) {
    const page = await open(w, h);
    try {
      await page.evaluate(`__udxRe("wikidata:Q37158")`);
      await sleep(600);
      await page.evaluate(`__udxSheet(true)`);
      await sleep(200);
      await page.evaluate(`__boundsAc("/tiles/toast.pmtiles", new Error("net"))`);
      await sleep(50);
      const openSheet = await page.evaluate(HIT);
      const scrolls = [];
      for (const y of [0, 130, "bottom"]) {
        await page.evaluate(`(() => { const p = document.getElementById("panel"); p.scrollTop = ${y === "bottom" ? "p.scrollHeight" : y}; })()`);
        await sleep(60);
        scrolls.push(await page.evaluate(`(() => {
          const pill = document.querySelector("#boundWarn > div").getBoundingClientRect();
          const gap = document.getElementById("boundGap");
          const gr = gap && !gap.hidden ? gap.getBoundingClientRect() : pill;
          const rowOf = (el) => el && el.closest && (el.closest(".lrow") || (el.closest("#list > li")));
          const bad = [];
          const ys = [];
          for (let y = Math.min(pill.top, gr.top) + 2; y < Math.max(pill.bottom, gr.bottom) - 1; y += 6) ys.push(y);
          const xs = [pill.left + 8, pill.left + pill.width / 2, pill.right - 8, Math.min(innerWidth - 8, pill.right + 24)];
          for (const y of ys) for (const x of xs) {
            const stack = document.elementsFromPoint(x, y);
            const top = stack.find((el) => el && el !== document.body && el !== document.documentElement);
            if (rowOf(top)) bad.push({ x: Math.round(x), y: Math.round(y), top: top.id || top.className, t: (rowOf(top).innerText || "").slice(0, 40) });
          }
          let covered = 0;
          for (const el of document.querySelectorAll(".lrow, #list > li")) {
            const r = el.getBoundingClientRect();
            const oy = Math.min(r.bottom, pill.bottom) - Math.max(r.top, pill.top);
            if (oy <= 0.5 || r.right <= pill.left || r.left >= pill.right) continue;
            const x = Math.min(Math.max(pill.left + 12, r.left + 8), pill.right - 8);
            const y = Math.min(Math.max(pill.top + 2, r.top + 2), pill.bottom - 2);
            const stack = document.elementsFromPoint(x, y);
            if (stack.some((n) => n === el || (el.contains && el.contains(n)))) covered = Math.max(covered, oy);
          }
          return { y: ${JSON.stringify(y)}, n: document.querySelectorAll(".lrow").length, bad, covered };
        })()`));
      }
      await page.evaluate(`document.getElementById("panel").scrollTop = 0`);
      await page.evaluate(`__udxSheet(false)`);
      await sleep(100);
      const closed = await page.evaluate(HIT);
      results[w + "x" + h] = { open: openSheet, closed };
      const tag = w + "x" + h;
      assert.equal(openSheet.hidden, false, tag + " toast hidden while the sheet is open");
      assert.equal(openSheet.z, "1004", tag + " z-index");
      assert.equal(openSheet.pe, "none", tag + " host pointer-events");
      assert.equal(openSheet.pillPe, "auto", tag + " pill pointer-events");
      assert.equal(openSheet.center.warn, true, tag + " pill centre hit " + JSON.stringify(openSheet.center));
      assert.equal(openSheet.dismiss.warn, true, tag + " dismiss hit " + JSON.stringify(openSheet.dismiss));
      assert.equal(openSheet.dismiss.label, "Dismiss map boundaries notice", tag + " dismiss label");
      assert.equal(openSheet.overlap, false, tag + " pill covers a result row " + JSON.stringify({ pill: openSheet.pill, row: openSheet.row }));
      assert.equal(openSheet.behind && openSheet.behind.includes("lrow"), false, tag + " behind pill is a row " + openSheet.behind);
      assert.equal(openSheet.shift, "", tag + " row transform scrolls away " + openSheet.shift);
      assert.ok(openSheet.gap && openSheet.gap.h >= 28, tag + " spacer missing " + JSON.stringify(openSheet.gap));
      assert.ok(openSheet.gap.panelTop + openSheet.gap.h <= openSheet.pill.bottom + 8, tag + " strip " + JSON.stringify(openSheet.gap));
      for (const scrolled of scrolls) {
        assert.equal(scrolled.bad.length, 0, tag + " scroll " + scrolled.y + " " + JSON.stringify(scrolled));
        assert.equal(scrolled.covered, 0, tag + " visible overlap " + JSON.stringify(scrolled));
        assert.ok(scrolled.n > 0, tag + " no location rows");
      }
      assert.equal(closed.hidden, false, tag + " toast hidden when the sheet is closed");
      assert.equal(closed.center.warn, true, tag + " closed pill centre " + JSON.stringify(closed.center));
      assert.equal(closed.dismiss.label, "Dismiss map boundaries notice", tag + " closed dismiss");
      assert.equal(closed.mapVis, "visible", tag + " map hidden");
      assert.equal(closed.overlap, false, tag + " closed pill covers a row");
      assert.match(closed.behind || "", /map|leaflet/i, tag + " pill is not over the map (" + closed.behind + ")");
      assert.equal(closed.shift, "", tag + " row shift left on after the sheet closed");
      assert.equal(closed.gap, null, tag + " spacer left on after the sheet closed");
    } finally {
      await page.close();
    }
  }
} finally {
  await server.close();
}
console.log(JSON.stringify(results, null, 2));
console.log("dex279 bounds toast hit: pill and dismiss are on top at 390x844 and 1280x800");
