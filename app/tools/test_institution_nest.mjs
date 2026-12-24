// dex300: the institution field lists institutions nested in the category.
// A parent with children adds one subsidiary step and lists only those
// children. The category menu opens from the category row. The institution
// button still opens and closes that sheet.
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
assert.equal(app.includes('q!=="catMenu"&&at("catMenu")'), false, "opening the institution sheet still opens the category menu");

const parAt = app.indexOf("var UdxPar=") + "var UdxPar=".length;
const udxPar = JSON.parse(app.slice(parAt, app.indexOf(";", parAt)));
const kidsOf = {};
for (const [child, parent] of Object.entries(udxPar)) {
  (kidsOf[parent] || (kidsOf[parent] = [])).push(child);
}
let parentId = "";
for (const [id, kids] of Object.entries(kidsOf)) {
  if (udxPar[id]) continue;
  if (!parentId || kids.length > kidsOf[parentId].length) parentId = id;
}
assert.ok(parentId && kidsOf[parentId].length > 1, "a parent with subsidiaries");
const kidSet = new Set(kidsOf[parentId]);

const WIDTHS = [375, 430];

function launch() {
  const dir = `/tmp/udx-inst-nest-${Date.now()}`;
  const chrome = spawn(CHROME, [
    "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
    "--disable-dev-shm-usage", "--window-size=430,900", "--remote-debugging-port=0",
    `--user-data-dir=${dir}`, "about:blank",
  ], { stdio: ["ignore", "ignore", "pipe"] });
  let stderr = "";
  chrome.stderr.on("data", (b) => { stderr += b.toString(); });
  const ready = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("chrome did not open a devtools port\n" + stderr.slice(-400))), 20000);
    chrome.stderr.on("data", () => {
      const m = stderr.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) { clearTimeout(timer); resolve(m[1]); }
    });
  });
  return { chrome, ready };
}

const server = await startServer();
const session = launch();
const browser = new WebSocket(await session.ready);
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
  const box = (id) => {
    const el = document.getElementById(id);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    let hidden = el.hidden || s.display === "none" || s.visibility === "hidden";
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const ps = getComputedStyle(p);
      if (ps.display === "none" || ps.visibility === "hidden") hidden = true;
    }
    if (r.width < 1 || r.height < 1) hidden = true;
    return { top: r.top, bottom: r.bottom, hidden, text: (el.innerText || "").replace(/\\s+/g, " ").trim().slice(0, 160) };
  };
  const ids = [...document.querySelectorAll("#list li[data-id]")].map((li) => li.dataset.id);
  const menu = document.getElementById("catMenu");
  return {
    fltfs: document.body.classList.contains("fltfs"),
    subv: document.body.classList.contains("subv"),
    pressed: document.getElementById("bInst").getAttribute("aria-pressed"),
    active: document.activeElement && document.activeElement.id,
    menuHidden: !!(menu && (menu.hidden || getComputedStyle(menu).display === "none")),
    menuText: menu ? (menu.innerText || "").replace(/\\s+/g, " ").trim().slice(0, 200) : "",
    cat: box("barCat"),
    geo: box("barGeo"),
    sub: box("barSub"),
    bottom: box("barBottom"),
    catBtn: box("catBtn"),
    ids,
    n: ids.length,
  };
})()`;

async function boot(width) {
  await call("Emulation.setDeviceMetricsOverride", {
    width, height: 900, deviceScaleFactor: 2, mobile: true,
  }, sid);
  await call("Page.navigate", { url: `http://127.0.0.1:${server.port}/` }, sid);
  await evaluate(`new Promise((res, rej) => {
    const t0 = Date.now();
    const t = setInterval(() => {
      if (document.body && document.body.classList.contains("d096") && document.getElementById("dq")) { clearInterval(t); res(1); }
      else if (Date.now() - t0 > 20000) { clearInterval(t); rej(new Error("ui timeout")); }
    }, 30);
  })`);
  await evaluate(`document.getElementById("q").focus(); new Promise((res, rej) => {
    const t0 = Date.now();
    const t = setInterval(() => {
      if (document.body.dataset.full === "1" && window.__udxSetParent) { clearInterval(t); res(1); }
      else if (Date.now() - t0 > 25000) { clearInterval(t); rej(new Error("full timeout")); }
    }, 40);
  })`);
  await evaluate(`document.getElementById("navDir").click()`);
  await evaluate(`(() => { const g = document.getElementById("bGlobe"); if (g && !g.classList.contains("on")) g.click(); })()`);
  await evaluate("new Promise(r => setTimeout(r, 200))");
}

function genericMenu(snap) {
  return /\\bPeople\\b/.test(snap.menuText) && /\\bGovernment\\b/.test(snap.menuText) && !snap.menuHidden;
}

try {
  for (const width of WIDTHS) {
    await boot(width);
    await evaluate(`document.getElementById("instLbl").click()`);
    await evaluate(`new Promise((res, rej) => {
      const t0 = Date.now();
      const t = setInterval(() => {
        const n = document.querySelectorAll("#list li[data-id]").length;
        const focused = document.activeElement && document.activeElement.id === "dq";
        if (document.body.classList.contains("fltfs") && focused && n > 0) { clearInterval(t); res(n); }
        else if (Date.now() - t0 > 15000) {
          clearInterval(t);
          rej(new Error("institution list " + n + " fltfs " + document.body.classList.contains("fltfs") + " active " + (document.activeElement && document.activeElement.id)));
        }
      }, 50);
    })`);
    const focused = await evaluate(SNAP);
    assert.equal(focused.fltfs, true, width + " institution focus did not open the sheet");
    assert.equal(focused.pressed, "true", width + " institution button");
    assert.equal(focused.active, "dq", width + " institution field is not focused");
    assert.equal(focused.menuHidden, true, width + " category menu opened on focus");
    assert.equal(genericMenu(focused), false, width + " generic category menu is showing");
    assert.equal(focused.cat.hidden, false, width + " category row is hidden");
    assert.equal(focused.geo.hidden, false, width + " institution row is hidden");
    assert.ok(focused.cat.top < focused.geo.top, width + " category row is not above the institution field");
    assert.equal(focused.bottom.hidden, false, width + " geography bar is hidden");
    assert.ok(focused.n > 0, width + " institution list is empty");
    assert.ok(focused.ids.every((id) => id.includes(":")), width + " list is not institutions");
    const leaf = focused.ids.find((id) => /^(ipeds|wikidata|school|church):/.test(id) && !kidsOf[id] && !udxPar[id])
      || kidsOf[parentId].find((id) => !kidsOf[id]);

    await evaluate(`document.getElementById("dq").value = "zzzznotaninstitution"; document.getElementById("dq").dispatchEvent(new Event("input", { bubbles: true }))`);
    await evaluate(`new Promise((res, rej) => {
      const t0 = Date.now();
      const t = setInterval(() => {
        const n = document.querySelectorAll("#list li[data-id]").length;
        if (n === 0 && document.getElementById("catMenu").hidden) { clearInterval(t); res(1); }
        else if (Date.now() - t0 > 4000) {
          clearInterval(t);
          const dq = document.getElementById("dq");
          const org = document.getElementById("orgMenu");
          const li = document.querySelector("#list li[data-id]");
          rej(new Error("typed filter left " + n + " listKids " + document.getElementById("list").children.length + " parent " + (li && li.parentElement && li.parentElement.id) + " count " + document.getElementById("count").textContent));
        }
      }, 40);
    })`);
    const typed = await evaluate(SNAP);
    assert.equal(typed.n, 0, width + " typing did not filter the institution list");
    assert.equal(typed.menuHidden, true, width + " typing opened the category menu");
    await evaluate(`document.getElementById("dq").value = ""; document.getElementById("dq").dispatchEvent(new Event("input", { bubbles: true }))`);

    await evaluate(`document.getElementById("bInst").click()`);
    await evaluate("new Promise(r => setTimeout(r, 150))");
    const closed = await evaluate(SNAP);
    assert.equal(closed.fltfs, false, width + " filter button did not close the sheet");
    assert.equal(closed.menuHidden, true, width + " closing the sheet left the category menu open");
    await evaluate(`document.getElementById("bInst").click()`);
    await evaluate(`new Promise((res, rej) => {
      const t0 = Date.now();
      const t = setInterval(() => {
        if (document.body.classList.contains("fltfs") && document.querySelectorAll("#list li[data-id]").length > 0) { clearInterval(t); res(1); }
        else if (Date.now() - t0 > 10000) { clearInterval(t); rej(new Error("filter reopen")); }
      }, 40);
    })`);
    const reopened = await evaluate(SNAP);
    assert.equal(reopened.fltfs, true, width + " filter button did not reopen the sheet");
    assert.equal(reopened.menuHidden, true, width + " filter button opened the category menu");
    assert.ok(reopened.n > 0, width + " reopened sheet has no institution list");

    await evaluate(`document.getElementById("catBtn").click()`);
    await evaluate("new Promise(r => setTimeout(r, 100))");
    const choosing = await evaluate(SNAP);
    assert.equal(choosing.menuHidden, false, width + " category row did not open the menu");
    assert.ok(/People/.test(choosing.menuText) && /Government/.test(choosing.menuText), width + " category menu is " + choosing.menuText);
    await evaluate(`document.getElementById("catBtn").click()`);
    const dismissed = await evaluate(SNAP);
    assert.equal(dismissed.fltfs, false, width + " [all] did not collapse the sheet");
    assert.equal(dismissed.menuHidden, true, width + " category row did not close the menu");
    await evaluate(`document.getElementById("bInst").click()`);
    await evaluate(`new Promise((res, rej) => {
      const t0 = Date.now();
      const t = setInterval(() => {
        if (document.body.classList.contains("fltfs") && document.querySelectorAll("#list li[data-id]").length > 0) { clearInterval(t); res(1); }
        else if (Date.now() - t0 > 10000) { clearInterval(t); rej(new Error("filter reopen after all")); }
      }, 40);
    })`);

    await evaluate(`window.__udxSetParent(${JSON.stringify(parentId)})`);
    await evaluate(`new Promise((res, rej) => {
      const t0 = Date.now();
      const t = setInterval(() => {
        const sub = document.getElementById("barSub");
        const on = sub && getComputedStyle(sub).display !== "none";
        const n = document.querySelectorAll("#list li[data-id]").length;
        if (on && n > 0) { clearInterval(t); res(n); }
        else if (Date.now() - t0 > 15000) { clearInterval(t); rej(new Error("subsidiary list " + n + " sub " + on)); }
      }, 50);
    })`);
    const subs = await evaluate(SNAP);
    assert.equal(subs.menuHidden, true, width + " picking a parent opened the category menu");
    assert.equal(subs.sub.hidden, false, width + " subsidiary row is hidden");
    assert.ok(subs.geo.top < subs.sub.top, width + " subsidiary row is not under the institution field");
    assert.ok(subs.cat.top < subs.geo.top, width + " category row left the top");
    assert.ok(subs.n > 0, width + " subsidiary list is empty");
    assert.ok(subs.ids.every((id) => kidSet.has(id)), width + " list is not this parent's subsidiaries: " + subs.ids.slice(0, 5).join(","));
    assert.equal(subs.ids.includes(parentId), false, width + " the parent is in the subsidiary list");

    if (!leaf) throw new Error(width + " no leaf institution in " + focused.ids.slice(0, 8).join(","));
    const leafIsChild = !!udxPar[leaf];
    await evaluate(`window.__udxSetParent(${JSON.stringify(leaf)})`);
    await evaluate("new Promise(r => setTimeout(r, 500))");
    const alone = await evaluate(SNAP);
    assert.equal(alone.menuHidden, true, width + " a leaf opened the category menu");
    if (leafIsChild) {
      assert.equal(alone.sub.hidden, false, width + " the picked subsidiary left the child row");
      assert.notEqual(alone.sub.text, "[child or subsidiary]", width + " a leaf subsidiary kept an empty child step");
      assert.equal((kidsOf[leaf] || []).length, 0, width + " leaf has children");
    } else {
      assert.equal(alone.sub.hidden, true, width + " a leaf institution grew a subsidiary row " + leaf);
    }
    console.log(`dex300 institution nest ${width}: ${focused.n} institutions, ${subs.n} subsidiaries of ${parentId}, leaf ${leaf}`);
  }
} finally {
  try { browser.close(); } catch {}
  session.chrome.kill("SIGKILL");
  await server.close();
}
