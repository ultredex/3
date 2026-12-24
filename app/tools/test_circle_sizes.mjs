// dex178: every round button is one diameter in every state.
// The page is served the way udx_page.mjs serves it. No new window global.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(here, "../public/app.js"), "utf8");
const css = readFileSync(join(here, "../public/app.css"), "utf8");
const html = readFileSync(join(here, "../public/index.html"), "utf8");
assert.equal(app.includes("bPin") || app.includes("bNums"), false, "the map pin and # buttons are still in app.js");
assert.equal(css.includes("bPin") || css.includes("bNums"), false, "the map pin and # buttons are still in app.css");
assert.equal(html.includes("bPin") || html.includes("bNums"), false, "the map pin and # buttons are still in index.html");

const CHROME = process.env.CHROME || "/opt/google/chrome/chrome";
const VIEWS = [
  { w: 390, h: 844, name: "390x844" },
  { w: 360, h: 780, name: "360x780" },
  { w: 1280, h: 800, name: "1280x800" },
];
const TABS = ["navProf", "navDir", "navSaved", "navNews"];
assert.equal(html.includes('id="navDex"') || app.includes('id="navDex"'), false, "the center slot is still #navDex");
assert.equal(html.includes('<div class="ntslot" aria-hidden="true"></div>') && app.includes('<div class="ntslot" aria-hidden="true"></div>'), true, "the center slot is not an empty spacer");
const DIAMETER = 48;
const SLACK = 0.75;

const { port, close } = await startServer();
const dir = `/tmp/udx-chrome-circles-${port}`;
const chrome = spawn(CHROME, [
  "--headless=new",
  "--disable-gpu",
  "--no-first-run",
  "--no-default-browser-check",
  "--disable-dev-shm-usage",
  "--window-size=1400,900",
  "--remote-debugging-port=0",
  `--user-data-dir=${dir}`,
  "about:blank",
], { stdio: ["ignore", "ignore", "pipe"] });
let stderr = "";
chrome.stderr.on("data", (b) => { stderr += b.toString(); });
const wsUrl = await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error("chrome did not open a devtools port\n" + stderr.slice(-500))), 20000);
  chrome.stderr.on("data", () => {
    const m = stderr.match(/DevTools listening on (ws:\/\/\S+)/);
    if (m) { clearTimeout(timer); resolve(m[1]); }
  });
  chrome.on("exit", (code) => { clearTimeout(timer); reject(new Error("chrome exited " + code)); });
});
const browser = new WebSocket(wsUrl);
await new Promise((resolve, reject) => { browser.onopen = resolve; browser.onerror = reject; });
let seq = 0;
const waiters = new Map();
browser.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && waiters.has(msg.id)) { waiters.get(msg.id)(msg); waiters.delete(msg.id); }
};
function call(method, params, sessionId) {
  const id = ++seq;
  browser.send(JSON.stringify({ id, method, params, sessionId }));
  return new Promise((resolve) => waiters.set(id, resolve));
}
const created = await call("Target.createTarget", { url: "about:blank" });
const attached = await call("Target.attachToTarget", { targetId: created.result.targetId, flatten: true });
const sessionId = attached.result.sessionId;
await call("Page.enable", {}, sessionId);
await call("Runtime.enable", {}, sessionId);

async function evaluate(expression) {
  const msg = await call("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  }, sessionId);
  if (msg.result?.exceptionDetails) {
    throw new Error(msg.result.exceptionDetails.text + " " + JSON.stringify(msg.result.exceptionDetails.exception || ""));
  }
  return msg.result?.result?.value;
}

const READ = `(() => {
  const rows = [];
  for (const b of document.querySelectorAll("button.rbtn")) {
    let skip = false;
    for (let p = b; p; p = p.parentElement) {
      if (getComputedStyle(p).display === "none") { skip = true; break; }
    }
    if (skip) continue;
    const r = b.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    rows.push({
      id: b.id || "",
      k: b.dataset.k || "",
      label: b.getAttribute("aria-label") || "",
      w: r.width, h: r.height,
      x: r.left, y: r.top, right: r.right, bottom: r.bottom,
      cx: r.left + r.width / 2,
      on: b.classList.contains("on"),
    });
  }
  const g = document.getElementById("bGlobe");
  const gr = g ? g.getBoundingClientRect() : null;
  return { w: innerWidth, h: innerHeight, rows, globe: gr && gr.width ? { top: gr.top, bottom: gr.bottom } : null };
})()`;

function near(a, b, slack = SLACK) {
  return Math.abs(a - b) <= slack;
}

const COLUMN = new Set(["bSearch", "bInst", "bLyr", "bGlobe", "dexLyrBtn"]);

function checkRows(where, pack) {
  assert.ok(pack.rows.length > 0, where + " found no round buttons");
  for (const row of pack.rows) {
    assert.ok(near(row.w, row.h), `${where} ${row.label || row.id} is ${row.w}x${row.h}`);
    assert.ok(near(row.w, DIAMETER), `${where} ${row.label || row.id} is ${row.w}px, expected ${DIAMETER}`);
  }
  checkColumn(where, pack);
}

function checkColumn(where, pack) {
  const fixed = pack.rows.filter((r) => COLUMN.has(r.id));
  const bounds = pack.rows.filter((r) => r.k);
  const rightBound = bounds.reduce((a, b) => (b.right > a.right ? b : a), bounds[0]);
  const group = rightBound ? fixed.concat([rightBound]) : fixed;
  assert.ok(group.length >= 2, where + " right column is missing");
  const mid = group[0].cx;
  for (const row of group) {
    assert.ok(Math.abs(row.cx - mid) <= 0.5, `${where} ${row.label || row.id} center ${row.cx} vs ${mid}`);
  }
}

function checkLine(where, pack) {
  const row = pack.rows.filter((r) => r.k).sort((a, b) => a.x - b.x);
  assert.equal(row.length, 6, where + " boundary row has " + row.length);
  const top = Math.min(...row.map((r) => r.y));
  const bot = Math.max(...row.map((r) => r.bottom));
  assert.ok(bot - top <= DIAMETER + 1, where + " boundary row is not one line (" + (bot - top) + "px tall)");
  assert.ok(row[0].x >= -0.5, where + " boundary row starts at " + row[0].x);
  assert.ok(row[row.length - 1].right <= pack.w + 0.5, where + " boundary row ends at " + row[row.length - 1].right);
  for (let i = 1; i < row.length; i++) {
    const gap = row[i].x - row[i - 1].right;
    assert.ok(near(gap, 8, 1.5), where + ` gap ${row[i - 1].label} → ${row[i].label} is ${gap}px`);
  }
  if (pack.globe) {
    const above = pack.globe.top - Math.max(...row.map((r) => r.bottom));
    // Phone widths lift the boundary row clear of the geo bar and the Esri line.
    // Desktop keeps the 8px gap above the globe.
    const expect = pack.w < 900 ? 37 : 8;
    assert.ok(near(above, expect, 1.5), where + " gap above the globe is " + above + "px");
  }
}

async function boot() {
  await call("Page.navigate", { url: `http://127.0.0.1:${port}/` }, sessionId);
  await evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { if (document.querySelector("#lyrRow .lbtn") && document.body.classList.contains("d096") && document.getElementById("udxCircleCss")) { clearInterval(t); res(1); } else if (Date.now() - t0 > 20000) { clearInterval(t); rej(new Error("ui timeout")); } }, 30); })`);
}

async function settle() {
  await evaluate("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))");
}

try {
  const seen = [];
  for (const view of VIEWS) {
    await call("Emulation.setDeviceMetricsOverride", {
      width: view.w, height: view.h, deviceScaleFactor: 1, mobile: view.w < 700,
    }, sessionId);
    await boot();
    const slot = await evaluate(`(() => {
      const nav = document.getElementById("navTabs");
      const kids = [...nav.children];
      const s = kids[2];
      const cs = getComputedStyle(s);
      return {
        n: kids.length,
        tags: kids.map((k) => k.tagName).join(","),
        ids: kids.map((k) => k.id).join(","),
        text: (s.textContent || "").trim(),
        svg: s.querySelector("svg") ? 1 : 0,
        hidden: s.getAttribute("aria-hidden"),
        pe: cs.pointerEvents,
        tab: s.tabIndex,
        focusable: s.matches(":focus"),
        w: kids.map((k) => k.getBoundingClientRect().width),
      };
    })()`);
    assert.equal(slot.n, 5, view.name + " nav slots");
    assert.equal(slot.tags, "BUTTON,BUTTON,DIV,BUTTON,BUTTON", view.name + " center tag");
    assert.equal(slot.ids, "navProf,navDir,,navSaved,navNews", view.name + " nav ids");
    assert.equal(slot.text, "", view.name + " center text");
    assert.equal(slot.svg, 0, view.name + " center icon");
    assert.equal(slot.hidden, "true", view.name + " center aria-hidden");
    assert.equal(slot.pe, "none", view.name + " center pointer-events");
    assert.equal(slot.tab < 0, true, view.name + " center is focusable");
    const widths = slot.w;
    assert.ok(Math.max(...widths) - Math.min(...widths) <= 1, view.name + " slot widths " + widths.join(","));
    for (const tab of TABS) {
      await evaluate(`document.getElementById(${JSON.stringify(tab)}).click()`);
      await settle();
      const pack = await evaluate(READ);
      const where = `${view.name} ${tab}`;
      checkRows(where, pack);
      seen.push([where, pack.rows.map((r) => r.label || r.id)]);
    }
    await evaluate(`document.getElementById("navNews").click()`);
    await settle();
    await evaluate(`(() => { const row = document.getElementById("lyrRow"); if (!row.hidden) document.getElementById("bLyr").click(); })()`);
    await settle();
    checkRows(view.name + " menu closed", await evaluate(READ));
    await evaluate(`document.getElementById("bLyr").click()`);
    await settle();
    const opened = await evaluate(READ);
    checkRows(view.name + " boundaries open", opened);
    checkLine(view.name + " boundaries open", opened);
    await evaluate(`(() => { const b = [...document.querySelectorAll("#lyrRow .lbtn")].find((x) => x.dataset.k === "towns"); b.click(); })()`);
    await settle();
    const selected = await evaluate(READ);
    checkRows(view.name + " town selected", selected);
    checkLine(view.name + " town selected", selected);
    const on = selected.rows.filter((r) => r.on && r.k);
    const off = selected.rows.filter((r) => !r.on && r.k);
    assert.ok(on.length >= 1, view.name + " has a selected boundary");
    assert.ok(off.length >= 1, view.name + " has an unselected boundary");
    assert.ok(near(on[0].w, off[0].w) && near(on[0].h, off[0].h), view.name + " selection changes the diameter");

    assert.equal(await evaluate(`document.getElementById("bPin") == null && document.getElementById("bNums") == null`), true, view.name + " still has the map pin or # button");

    await evaluate(`document.getElementById("navDir").click()`);
    await settle();
    await evaluate(`(() => { const g = document.getElementById("bGlobe"); if (!g.classList.contains("on")) g.click(); })()`);
    await settle();
    await evaluate(`(() => { const row = document.getElementById("lyrRow"); if (row.hidden) document.getElementById("bLyr").click(); })()`);
    await settle();
    const map = await evaluate(READ);
    checkRows(view.name + " directory map", map);
    checkLine(view.name + " directory map", map);
    await evaluate(`document.getElementById("dexLyrBtn").click()`);
    await evaluate("new Promise(r => setTimeout(r, 280))");
    const layer = await evaluate(READ);
    checkRows(view.name + " layer open", layer);
    assert.ok(layer.rows.some((r) => r.id === "dexLyrBtn"), view.name + " layer button is not measurable");
    checkLine(view.name + " layer open", layer);

    const target = layer.rows.find((r) => r.id === "bSearch");
    const box = { x: target.x + target.w / 2, y: target.y + target.h / 2 };
    await call("Input.dispatchMouseEvent", { type: "mouseMoved", x: box.x, y: box.y }, sessionId);
    await settle();
    const hover = (await evaluate(READ)).rows.find((r) => r.id === "bSearch");
    assert.ok(near(hover.w, DIAMETER) && near(hover.h, DIAMETER), view.name + " search hover is " + hover.w);
    await call("Input.dispatchMouseEvent", { type: "mousePressed", x: box.x, y: box.y, button: "left", clickCount: 1 }, sessionId);
    const pressed = (await evaluate(READ)).rows.find((r) => r.id === "bSearch");
    assert.ok(pressed && near(pressed.w, DIAMETER) && near(pressed.h, DIAMETER), view.name + " search press changed the diameter");
    await call("Input.dispatchMouseEvent", { type: "mouseReleased", x: box.x, y: box.y, button: "left", clickCount: 1 }, sessionId);
    await evaluate(`new Promise(r => setTimeout(r, 50))`);
    await evaluate(`(() => { if (document.body.classList.contains("srchfs")) document.getElementById("bSearch").click(); })()`);
    await settle();
    const afterSearch = await evaluate(READ);
    checkRows(view.name + " after search toggle", afterSearch);

    const town = afterSearch.rows.find((r) => r.k === "towns") || (await evaluate(READ)).rows.find((r) => r.k);
    if (town) {
      const c = { x: town.x + town.w / 2, y: town.y + town.h / 2 };
      await call("Input.dispatchMouseEvent", { type: "mouseMoved", x: c.x, y: c.y }, sessionId);
      await call("Input.dispatchMouseEvent", { type: "mousePressed", x: c.x, y: c.y, button: "left", clickCount: 1 }, sessionId);
      const held = (await evaluate(READ)).rows.find((r) => r.k === town.k);
      assert.ok(held && near(held.w, DIAMETER) && near(held.h, DIAMETER), view.name + " boundary press is " + (held && held.w));
      await call("Input.dispatchMouseEvent", { type: "mouseReleased", x: c.x, y: c.y, button: "left", clickCount: 1 }, sessionId);
    }

    await evaluate(`document.getElementById("bInst").click()`);
    await settle();
    checkRows(view.name + " filter open", await evaluate(READ));
    await evaluate(`(() => { if (document.body.classList.contains("fltfs")) document.getElementById("bInst").click(); })()`);
    await settle();
    checkRows(view.name + " filter closed", await evaluate(READ));
  }
  console.log("circle buttons are 48px at " + VIEWS.map((v) => v.name).join(", "));
  console.log("samples " + seen.map(([w, ids]) => w + " [" + ids.join(", ") + "]").join(" | "));
} finally {
  try { browser.close(); } catch {}
  chrome.kill("SIGKILL");
  await close();
}
