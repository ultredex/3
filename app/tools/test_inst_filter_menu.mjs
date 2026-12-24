// dex300: institution filter button and fullscreen menu.
// #bInst stays (332, 84, 48, 48) at 390x844 and (1382, 84, 48, 48) at 1440x900.
// Fullscreen row 1 is one level. Text starts at x=54. No Brand, no clear x,
// no logo on the search row or on location rows.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { startServer } from "./udx_page.mjs";

const CHROME = process.env.CHROME || "/opt/google/chrome/chrome";
const here = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(here, "../public/app.js"), "utf8");
function shotDir() {
  const fromEnv = process.env.INST_SHOT_DIR;
  if (fromEnv) {
    mkdirSync(fromEnv, { recursive: true });
    return fromEnv;
  }
  if (existsSync("/cursor/stores/self")) {
    const dir = "/cursor/stores/self/screenshots";
    mkdirSync(dir, { recursive: true });
    return dir;
  }
  return mkdtempSync(join(tmpdir(), "inst-filter-"));
}
const shots = shotDir();

assert.match(app, /Qo="dex300"/);
assert.equal(app.includes("fltfs.orgsel #bInst"), false, "orgsel still moves #bInst");
assert.match(app, /ix&&\(ix\.hidden=!0\)/);
assert.equal(app.includes('?"Brand"'), false, "a subtitle still says Brand");

const SBX = "/img/logos/starbucks-siren.svg";
const KROGER = "wikidata:Q153417";
let siren;
try { siren = readFileSync("/tmp/starbucks-siren.svg"); }
catch { siren = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"></svg>'); }
const server = await startServer({
  overlays: { [SBX]: siren },
});
const dir = `/tmp/udx-inst-menu-${Date.now()}`;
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

async function evaluate(expression) {
  const msg = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sid);
  if (msg.result?.exceptionDetails) {
    throw new Error(msg.result.exceptionDetails.text + " " + JSON.stringify(msg.result.exceptionDetails.exception || ""));
  }
  return msg.result?.result?.value;
}
async function setViewport(width, height) {
  await call("Emulation.setDeviceMetricsOverride", {
    width, height, deviceScaleFactor: 1, mobile: width < 900,
  }, sid);
}
async function shot(name) {
  const msg = await call("Page.captureScreenshot", { format: "png" }, sid);
  const path = join(shots, name);
  writeFileSync(path, Buffer.from(msg.result.data, "base64"));
  return path;
}
function sleep(ms) {
  return evaluate(`new Promise(r => setTimeout(r, ${ms}))`);
}
const PAINTED = `(() => {
  function shown(el) {
    if (!el) return false;
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (s.display === "none" || s.visibility === "hidden" || r.width < 1 || r.height < 1) return false;
    for (let p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) {
      const ps = getComputedStyle(p);
      if (ps.display === "none" || ps.visibility === "hidden") return false;
    }
    return true;
  }
  const text = (el) => ((el && (el.innerText || el.textContent)) || "").replace(/\\s+/g, " ").trim();
  const sum = document.getElementById("instSum");
  const cat = document.getElementById("catBtn");
  const b = document.getElementById("bInst");
  const panel = document.getElementById("panel");
  return {
    fltfs: document.body.classList.contains("fltfs"),
    on: b.classList.contains("on"),
    bg: getComputedStyle(b).backgroundColor,
    pressed: b.getAttribute("aria-pressed"),
    sumShown: shown(sum),
    sumText: text(sum),
    catShown: shown(cat),
    catText: text(cat),
    panelClosed: !!(panel && panel.classList.contains("closed")),
  };
})()`;
function assertVisibleAll(painted, label) {
  assert.equal(painted.fltfs, false, label + " menu stayed open");
  assert.equal(painted.on, false, label + " #bInst stayed dark");
  assert.equal(painted.pressed, "false", label + " pressed");
  assert.equal(painted.bg, "rgb(255, 255, 255)", label + " button");
  assert.equal(painted.catShown && painted.catText.includes("[all]"), false, label + " placeholder is painted " + JSON.stringify(painted));
  assert.equal(painted.sumShown, true, label + " institution field is hidden " + JSON.stringify(painted));
  assert.equal(painted.sumText, "All", label + " visible institution field " + JSON.stringify(painted));
}
async function waitLocSettled(label) {
  await evaluate(`new Promise((res, rej) => {
    const t0 = Date.now();
    let prev = "";
    let stable = 0;
    const t = setInterval(() => {
      const foot = document.getElementById("locFoot");
      const rows = [...document.querySelectorAll("#locList .lrow")];
      const names = rows.map((row) => ((row.querySelector(".nm") || {}).textContent || "").replace(/\\s+/g, " ").trim());
      const loading = rows.some((row) => row.classList.contains("wait")) || names.some((name) => /Loading/i.test(name)) || (foot && /Loading/i.test(foot.textContent || ""));
      const key = names.join("|");
      const unique = names.length > 0 && new Set(names.map((name) => name.toLowerCase())).size === names.length;
      const shaped = names.every((name) => /^[^,]+, [A-Z]{2}$/.test(name));
      if (!loading && unique && shaped && key === prev) stable++;
      else stable = 0;
      prev = loading ? "" : key;
      if (stable >= 4) { clearInterval(t); res(names.length); }
      else if (Date.now() - t0 > 20000) {
        clearInterval(t);
        rej(new Error(${JSON.stringify(label)} + " locations " + JSON.stringify(names)));
      }
    }, 50);
  })`);
}

const MEASURE = `(() => {
  const textStart = (el) => {
    if (!el) return null;
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n = w.nextNode();
    while (n && !String(n.textContent).trim()) n = w.nextNode();
    if (!n) return null;
    const r = document.createRange();
    r.setStart(n, 0);
    r.setEnd(n, Math.min(1, n.textContent.length));
    const b = r.getBoundingClientRect();
    if (b.width < 0.5 && b.height < 0.5) return null;
    return Math.round(b.x * 10) / 10;
  };
  const boxOf = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    const hidden = s.display === "none" || s.visibility === "hidden" || r.width < 1 || r.height < 1;
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), hidden };
  };
  const btn = document.getElementById("bInst");
  const br = btn.getBoundingClientRect();
  const bs = getComputedStyle(btn);
  const svg = btn.querySelector("svg");
  const stroke = svg ? getComputedStyle(svg).stroke : "";
  const visibleRows = [...document.querySelectorAll("#catMenu .mi, #list > li, #locList .lrow")].filter((el) => {
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (s.display === "none" || r.height < 2 || r.bottom < 0 || r.top > innerHeight) return false;
    const hit = document.elementFromPoint(Math.min(innerWidth - 20, Math.max(8, r.left + 70)), r.top + r.height / 2);
    return !!(hit && (hit === el || el.contains(hit)));
  });
  const rowInfo = (el) => {
    const label = el.querySelector(".lbl, .nm, .ph");
    const img = el.querySelector("img");
    const ir = img ? img.getBoundingClientRect() : null;
    const box = el.getBoundingClientRect();
    return {
      text: (el.innerText || "").replace(/\\s+/g, " ").trim().slice(0, 90),
      x: textStart(label || el),
      h: Math.round(box.height),
      y: Math.round(box.top),
      img: img ? img.getAttribute("src") : "",
      imgX: ir ? Math.round(ir.x) : null,
      imgR: ir ? Math.round(ir.right) : null,
      n: (el.querySelector(".n") || {}).textContent || "",
      dr: !!el.querySelector(".dr"),
    };
  };
  const header = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return { hidden: true, text: (el.textContent || "").trim() };
    return { hidden: false, text: (el.innerText || el.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 80), x: textStart(el) };
  };
  const instX = document.getElementById("instX");
  const xs = getComputedStyle(instX);
  return {
    w: innerWidth,
    h: innerHeight,
    fltfs: document.body.classList.contains("fltfs"),
    subv: document.body.classList.contains("subv"),
    locv: document.body.classList.contains("locv"),
    btn: [Math.round(br.x), Math.round(br.y), Math.round(br.width), Math.round(br.height)],
    bg: bs.backgroundColor,
    stroke,
    nav: [...document.querySelectorAll("#navTabs .nt")].map((n) => n.textContent.trim() + (n.classList.contains("on") ? "*" : "")).join("|"),
    search: header("#vtitle"),
    th1: (document.getElementById("th1") || {}).innerHTML || "",
    cat: header("#catBtn"),
    inst: header("#instSum"),
    sub: header("#subLbl"),
    ph: (document.getElementById("dq") || {}).placeholder || "",
    instX: xs.display !== "none" && instX.getBoundingClientRect().width > 1,
    brand: /\\bBrand\\b/.test(document.body.innerText),
    brandAt: (() => { const t = document.body.innerText; const i = t.search(/\\bBrand\\b/); return i < 0 ? "" : t.slice(Math.max(0, i - 60), i + 40); })(),
    rows: visibleRows.slice(0, 8).map(rowInfo),
    loc: [...document.querySelectorAll("#locList .lrow")].slice(0, 8).map(rowInfo),
  };
})()`;

function expectBtn(snap, width) {
  const x = width - 10 - 48;
  assert.deepEqual(snap.btn, [x, 84, 48, 48], width + " #bInst " + JSON.stringify(snap.btn));
  if (snap.fltfs) {
    assert.equal(snap.bg, "rgb(0, 0, 0)", "fullscreen fill");
    assert.equal(snap.stroke, "rgb(255, 255, 255)", "fullscreen icon");
  } else {
    assert.equal(snap.bg, "rgb(255, 255, 255)", "collapsed fill");
    assert.equal(snap.stroke, "rgb(0, 0, 0)", "collapsed icon");
  }
  assert.equal(snap.instX, false, "institution clear button is showing");
  assert.equal(snap.brand, false, "Brand text is on screen: " + snap.brandAt);
  assert.equal(snap.nav, "Profile|Directory*|Saved|News");
}

function expectText(snap) {
  for (const part of [snap.cat, snap.inst, snap.sub]) {
    if (!part || part.hidden || part.x == null) continue;
    assert.ok(Math.abs(part.x - 54) <= 1.5, (part.text || "") + " text x " + part.x);
    assert.equal(/\u203A|All ›/.test(part.text), false, "breadcrumb in header " + part.text);
  }
  if (snap.search && !snap.search.hidden && snap.search.x != null) {
    assert.ok(Math.abs(snap.search.x - 54) <= 1.5, "search text x " + snap.search.x);
    assert.equal(snap.th1.includes("<img"), false, "logo leaked into search");
  }
  for (const row of snap.rows) {
    if (row.x == null) continue;
    assert.ok(Math.abs(row.x - 54) <= 2, row.text + " row x " + row.x);
  }
}

try {
  await setViewport(390, 844);
  await call("Page.navigate", { url: `http://127.0.0.1:${server.port}/` }, sid);
  await evaluate(`new Promise((res, rej) => {
    const t0 = Date.now();
    const t = setInterval(() => {
      if (document.body && document.body.dataset.full === "1" && window.__udxSetParent) { clearInterval(t); res(1); }
      else if (Date.now() - t0 > 25000) { clearInterval(t); rej(new Error("boot")); }
    }, 40);
  })`);
  await evaluate(`(() => { document.getElementById("navDir").click(); const g = document.getElementById("bGlobe"); if (g && !g.classList.contains("on")) g.click(); })()`);
  await sleep(300);
  let home = await evaluate(MEASURE);
  expectBtn(home, 390);
  assert.equal(home.fltfs, false);
  assert.equal(home.inst.text, "All");
  assert.equal(home.search.text, "[search directory]");
  expectText(home);
  await shot("10-collapsed-all.png");

  await evaluate(`document.getElementById("bInst").click()`);
  await sleep(250);
  await evaluate(`document.getElementById("dq").blur()`);
  await sleep(150);
  await evaluate(`document.getElementById("catBtn").click()`);
  await sleep(150);
  let top = await evaluate(MEASURE);
  expectBtn(top, 390);
  assert.equal(top.fltfs, true);
  assert.equal(top.cat.text, "[all]");
  assert.match(top.inst.text, /select institution/);
  assert.equal(top.rows.some((r) => r.text.startsWith("All")), false, "All row is still in the category list " + JSON.stringify(top.rows));
  for (const name of ["People", "Government", "Institutions", "Companies"]) {
    assert.ok(top.rows.some((r) => r.text.startsWith(name)), name + " missing " + JSON.stringify(top.rows));
  }
  expectText(top);
  assert.ok(top.rows.length >= 2, "category rows " + JSON.stringify(top.rows));
  assert.ok(top.rows.every((row) => row.h === 64), "category height " + JSON.stringify(top.rows.map((row) => [row.text, row.h])));
  for (let i = 1; i < top.rows.length; i++) {
    assert.equal(top.rows[i].y - top.rows[i - 1].y, 64, "category pitch " + top.rows[i - 1].text + " -> " + top.rows[i].text);
  }
  await shot("02-top-categories.png");

  await evaluate(`document.getElementById("catBtn").click()`);
  await sleep(300);
  assertVisibleAll(await evaluate(PAINTED), "map 390");

  await evaluate(`document.getElementById("bInst").click()`);
  await sleep(200);
  await evaluate(`document.getElementById("dq").blur()`);
  await sleep(80);
  await evaluate(`document.getElementById("catBtn").click()`);
  await sleep(150);

  await evaluate(`document.getElementById("instLbl").click()`);
  await sleep(200);
  let key = await evaluate(MEASURE);
  expectBtn(key, 390);
  assert.match(key.ph, /select institution/);
  assert.equal(key.rows.some((r) => /^(All countries|United States|Alabama|Alaska)\b/.test(r.text)), false, "geo list under the institution field " + JSON.stringify(key.rows));
  assert.ok(key.rows.some((r) => /7-Eleven|Starbucks|McDonald/.test(r.text)), "institution rows " + JSON.stringify(key.rows));
  await shot("03-top-keyboard.png");

  await evaluate(`document.querySelector('#catMenu .mi[data-a="fam:company"]').click()`);
  await sleep(300);
  await evaluate(`(() => { document.getElementById("instLbl").classList.remove("typing"); document.getElementById("dq").blur(); })()`);
  await sleep(200);
  let mid = await evaluate(MEASURE);
  expectBtn(mid, 390);
  assert.equal(mid.cat.text, "Companies");
  assert.ok(mid.rows.length >= 2 && mid.rows.every((row) => row.h === 64), "company row height " + JSON.stringify(mid.rows.map((row) => [row.text, row.h])));
  for (let i = 1; i < mid.rows.length; i++) {
    assert.equal(mid.rows[i].y - mid.rows[i - 1].y, 64, "company pitch " + mid.rows[i - 1].text);
  }
  assert.match(mid.inst.text, /select institution/);
  assert.ok(mid.rows.some((r) => r.text.startsWith("7-Eleven")), JSON.stringify(mid.rows));
  assert.ok(mid.rows.some((r) => r.text.startsWith("Starbucks")), JSON.stringify(mid.rows));
  assert.equal(mid.rows.some((r) => /\\bBrand\\b/.test(r.text)), false);
  assert.ok(mid.rows.every((r) => r.text.startsWith("Company") || r.img || r.text.includes("Company")), JSON.stringify(mid.rows[0]));
  for (const row of mid.rows) {
    if (!row.img) continue;
    assert.ok(row.imgX >= 12 && row.imgR <= 42, row.text + " logo " + row.imgX + ".." + row.imgR);
  }
  expectText(mid);
  await shot("04-mid-companies.png");

  await evaluate(`document.getElementById("dq").focus()`);
  await sleep(80);
  let midKey = await evaluate(MEASURE);
  expectBtn(midKey, 390);
  assert.match(midKey.ph, /institution or company/);
  await shot("05-mid-keyboard.png");

  const sbCounty = Buffer.from(JSON.stringify({ dex: "wikidata:Q37158", gs: "42", gc: "42091" }), "utf8").toString("base64url");
  await call("Page.navigate", { url: `http://127.0.0.1:${server.port}/#s=${sbCounty}` }, sid);
  await evaluate(`new Promise((res, rej) => {
    const t0 = Date.now();
    const t = setInterval(() => {
      const n = document.querySelectorAll("#locList .lrow").length;
      const name = (document.querySelector("#instSum .lbl") || {}).textContent;
      if (document.body && document.body.dataset.full === "1" && name === "Starbucks" && n > 0) { clearInterval(t); res(1); }
      else if (Date.now() - t0 > 40000) { clearInterval(t); rej(new Error("starbucks rows " + n + " " + name)); }
    }, 50);
  })`);
  await setViewport(390, 844);
  await evaluate(`(() => { document.getElementById("instLbl").classList.remove("typing"); const dq = document.getElementById("dq"); if (document.activeElement === dq) dq.blur(); })()`);
  await waitLocSettled("starbucks");
  let locs = await evaluate(MEASURE);
  expectBtn(locs, 390);
  assert.equal(locs.cat.text, "Companies");
  assert.equal(locs.inst.text, "Starbucks");
  assert.equal(/<img/.test(locs.th1), false);
  assert.ok(locs.loc.length > 0, "no location rows");
  const locNames = locs.loc.map((row) => row.text.toLowerCase());
  assert.equal(new Set(locNames).size, locNames.length, "duplicate towns " + JSON.stringify(locs.loc));
  for (const row of locs.loc) {
    assert.equal(row.h, 52, "location height " + row.text + " " + row.h);
    assert.equal(row.img, "", "location logo " + row.text);
    assert.match(row.text, /^[^,]+, [A-Z]{2}$/, "location label " + row.text);
    assert.ok(Math.abs(row.x - 54) <= 2, row.text + " x " + row.x);
  }
  expectText(locs);
  await shot("06-mid-starbucks-locations.png");

  await evaluate(`(() => { document.getElementById("bInst").click(); const g = document.getElementById("bGlobe"); if (g && !g.classList.contains("on")) g.click(); })()`);
  await sleep(400);
  let collapsed = await evaluate(MEASURE);
  expectBtn(collapsed, 390);
  assert.equal(collapsed.fltfs, false);
  assert.equal(collapsed.inst.text, "Starbucks");
  assert.equal(/<img/.test(collapsed.th1), false, collapsed.th1.slice(0, 80));
  const th2 = await evaluate(`(document.querySelector("#th2 img") || {}).getAttribute && document.querySelector("#th2 img").getAttribute("src")`);
  assert.equal(th2, SBX, "collapsed row 2 logo");
  await shot("11-collapsed-starbucks.png");

  await evaluate(`document.getElementById("bInst").click()`);
  await sleep(200);
  await evaluate(`(() => {
    const us = document.querySelector('#crumbs button[data-k="us"]');
    if (us) us.click();
    const dq = document.getElementById("dq");
    dq.value = "";
    dq.dispatchEvent(new Event("input", { bubbles: true }));
    if (!document.body.classList.contains("fltfs")) document.getElementById("bInst").click();
    __udxSetParent(${JSON.stringify(KROGER)});
  })()`);
  await evaluate(`new Promise((res, rej) => {
    const t0 = Date.now();
    const t = setInterval(() => {
      const sub = document.body.classList.contains("subv");
      const n = document.querySelectorAll("#list li[data-id]").length;
      if (sub && n > 1) { clearInterval(t); res(1); }
      else if (Date.now() - t0 > 8000) { clearInterval(t); rej(new Error("kroger sub " + sub + " n " + n + " " + (document.getElementById("instSum") || {}).textContent)); }
    }, 40);
  })`);
  await evaluate(`document.getElementById("dq").blur()`);
  await sleep(100);
  let sub = await evaluate(MEASURE);
  expectBtn(sub, 390);
  assert.equal(sub.cat.text, "Companies");
  assert.equal(sub.inst.text, "Kroger");
  assert.match(sub.sub.text, /child or subsidiary/);
  const subSlot = await evaluate(`(() => { const th = document.getElementById("thSub"); return { img: !!(th && th.querySelector("img")), svg: !!(th && th.querySelector("svg")) }; })()`);
  assert.equal(subSlot.img, false, "placeholder child row has a logo");
  assert.equal(subSlot.svg, false, "placeholder child row has an icon");
  assert.ok(sub.rows.length > 0, "no subsidiary rows");
  for (const row of sub.rows) {
    assert.match(row.n, /^\d[\d,]* locations?$/, row.text + " count " + row.n);
    assert.equal(row.dr, true, row.text + " missing chevron");
    assert.equal(/\\bBrand\\b/.test(row.text), false);
  }
  expectText(sub);
  await shot("07-sub-marriott-children.png");

  await evaluate(`document.getElementById("subLbl").click()`);
  await sleep(80);
  let subKey = await evaluate(MEASURE);
  expectBtn(subKey, 390);
  assert.equal(subKey.btn[0], 332);
  await shot("08-sub-keyboard.png");

  let child = null;
  for (let i = 0; i < 40; i++) {
    child = await evaluate(`(() => {
      const rows = [...document.querySelectorAll("#list li[data-id]")];
      const li = rows.find((row) => row.querySelector("img")) || rows[0];
      const img = li && li.querySelector("img");
      return li ? { id: li.dataset.id, name: ((li.querySelector(".nm") || {}).textContent || "").trim(), src: img ? img.getAttribute("src") : "" } : null;
    })()`);
    if (child && child.src) break;
    await sleep(50);
  }
  assert.ok(child && child.id, "no child id");
  assert.ok(child.src, "no subsidiary with a real logo");
  await evaluate(`(() => { const b = document.getElementById("barSub"); b && b.classList.remove("typing"); const q = document.getElementById("subQ"); q && q.blur(); __udxSetParent(${JSON.stringify(child.id)}); })()`);
  await evaluate(`new Promise((res, rej) => {
    const t0 = Date.now();
    const t = setInterval(() => {
      const name = ((document.querySelector("#subLbl .lbl") || {}).textContent || "").trim();
      const parentLogo = (document.querySelector("#th2 img") || {}).getAttribute ? document.querySelector("#th2 img").getAttribute("src") : "";
      const childLogo = (document.querySelector("#thSub img") || {}).getAttribute ? document.querySelector("#thSub img").getAttribute("src") : "";
      const rows = document.querySelectorAll("#locList .lrow").length;
      if (name === ${JSON.stringify(child.name)} && parentLogo && childLogo && rows > 0) { clearInterval(t); res(1); }
      else if (Date.now() - t0 > 12000) { clearInterval(t); rej(new Error("sub B " + name + " parent " + parentLogo + " child " + childLogo + " rows " + rows)); }
    }, 40);
  })`);
  await waitLocSettled("subsidiary");
  let childSnap = await evaluate(MEASURE);
  expectBtn(childSnap, 390);
  assert.equal(childSnap.inst.text, "Kroger");
  assert.equal(childSnap.sub.text, child.name);
  const logos = await evaluate(`(() => ({
    parent: (document.querySelector("#th2 img") || {}).getAttribute ? document.querySelector("#th2 img").getAttribute("src") : "",
    child: (document.querySelector("#thSub img") || {}).getAttribute ? document.querySelector("#thSub img").getAttribute("src") : "",
  }))()`);
  assert.ok(logos.parent, "row 2 lost the parent logo");
  assert.equal(logos.child, child.src, "row 3 logo " + logos.child);
  const childTowns = childSnap.loc.map((row) => row.text.toLowerCase());
  assert.ok(childTowns.length > 0, "selected subsidiary has no locations");
  assert.equal(new Set(childTowns).size, childTowns.length, "duplicate subsidiary towns " + JSON.stringify(childSnap.loc));
  for (const row of childSnap.loc) assert.match(row.text, /^[^,]+, [A-Z]{2}$/, row.text);
  expectText(childSnap);
  await shot("09-sub-marriott-courtyard-locations.png");

  await setViewport(1440, 900);
  await waitLocSettled("subsidiary desktop");
  let desk = await evaluate(MEASURE);
  expectBtn(desk, 1440);
  expectText(desk);
  await shot("12-desktop-sub-marriott-courtyard.png");

  await setViewport(390, 844);
  await sleep(100);
  const back = await evaluate(MEASURE);
  expectBtn(back, 390);

  async function clickAllFrom(entry, width, height) {
    await setViewport(width, height);
    await evaluate(`(() => { if (!document.body.classList.contains("fltfs")) document.getElementById("bInst").click(); })()`);
    await sleep(220);
    await evaluate(`document.getElementById("dq").blur()`);
    let header = await evaluate(`(document.getElementById("catBtn").innerText || "").replace(/\\s+/g, " ").trim()`);
    if (header !== "[all]") {
      await evaluate(`(() => { const m = document.getElementById("catMenu"); if (m.hidden) document.getElementById("catBtn").click(); })()`);
      await sleep(150);
      const stepped = await evaluate(`(() => {
        const all = document.querySelector('#catMenu .mi[data-a="all"]');
        if (all) { all.click(); return "all"; }
        const root = document.querySelector('#catMenu .mi[data-a="root"]');
        if (root) { root.click(); return "root"; }
        return "";
      })()`);
      await sleep(250);
      if (stepped === "root") {
        await evaluate(`(() => { const m = document.getElementById("catMenu"); if (m.hidden) document.getElementById("catBtn").click(); })()`);
        await sleep(120);
        await evaluate(`(() => { const all = document.querySelector('#catMenu .mi[data-a="all"]'); if (all) all.click(); })()`);
        await sleep(200);
      }
    }
    await evaluate(`(() => { if (document.body.classList.contains("fltfs")) document.getElementById("bInst").click(); })()`);
    await sleep(180);
    if (entry === "dir") {
      await evaluate(`document.getElementById("navDir").click()`);
      await sleep(180);
      await evaluate(`(() => { const p = document.getElementById("panel"); if (p.classList.contains("closed")) document.getElementById("bGlobe").click(); })()`);
    } else {
      await evaluate(`(() => { const p = document.getElementById("panel"); if (!p.classList.contains("closed")) document.getElementById("bGlobe").click(); })()`);
    }
    await sleep(220);
    await evaluate(`(() => { if (!document.body.classList.contains("fltfs")) document.getElementById("bInst").click(); })()`);
    await sleep(250);
    await evaluate(`document.getElementById("dq").blur()`);
    await sleep(80);
    await evaluate(`(() => { const m = document.getElementById("catMenu"); if (m.hidden) document.getElementById("catBtn").click(); })()`);
    await sleep(150);
    header = await evaluate(`(document.getElementById("catBtn").innerText || "").replace(/\\s+/g, " ").trim()`);
    assert.equal(header, "[all]", entry + " " + width + " header " + header);
    await evaluate(`document.getElementById("catBtn").click()`);
    await sleep(350);
    const painted = await evaluate(PAINTED);
    assertVisibleAll(painted, entry + " " + width);
    if (entry === "map") assert.equal(painted.panelClosed, true, entry + " " + width + " did not return to the map");
    else assert.equal(painted.panelClosed, false, entry + " " + width + " left the directory sheet");
  }
  for (const width of [390, 1440]) {
    const height = width === 390 ? 844 : 900;
    await clickAllFrom("dir", width, height);
    await clickAllFrom("map", width, height);
  }

  console.log("dex300 institution filter menu: #bInst locked, one-level headers, x=54, screenshots in " + shots);
} finally {
  try { browser.close(); } catch {}
  chrome.kill("SIGKILL");
  await server.close();
}
