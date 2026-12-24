// dex279: the institution filter drives the map. Category, parent, subsidiary
// and typed text narrow the dots, including when a state is selected.
// Clearing a state filter restores that state's points. Clearing the
// national filter does not force location counts. Geography and the
// boundary layer stay in effect.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { openPage, startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(here, "../public/app.js"), "utf8");
assert.match(app, /Qo="dex300"/);
assert.match(app, /function udxMapRows\(\)/);
assert.match(app, /let n=udxMapRows\(\)/);
assert.match(app, /let o=udxMapRows\(\)/);
assert.match(app, /udxMapKey\(\)/);
assert.equal(app.includes("let n=J,"), false, "the national map walk still uses the unfiltered list");
assert.equal(app.includes("let o=J,"), false, "the state point pack still uses the unfiltered list");

const udxPar = JSON.parse(app.slice(app.indexOf("var UdxPar=") + "var UdxPar=".length, app.indexOf(";", app.indexOf("var UdxPar="))));
const kidsOf = {};
for (const [child, parent] of Object.entries(udxPar)) (kidsOf[parent] || (kidsOf[parent] = [])).push(child);
const parentId = "ipeds:443650";
assert.ok((kidsOf[parentId] || []).length > 1, "Miller-Motte has subsidiaries");

const server = await startServer();
const page = await openPage(server.port, { find: false });

async function paint() {
  return page.evaluate(`(() => {
    const stat = window.__pts && window.__pts.stat ? window.__pts.stat() : {};
    const dots = window.__dexDots;
    return {
      n: dots && typeof dots.n === "number" ? dots.n : 0,
      painted: stat.painted || 0,
      inView: stat.inView || 0,
      level: document.body.dataset.cluLevel || "",
      layer: window.__dexLayer || "",
    };
  })()`);
}

async function waitPaint(label, pred, ms = 30000) {
  const expr = `new Promise((res, rej) => {
    const t0 = Date.now();
    let last = "";
    let stable = 0;
    const t = setInterval(() => {
      const stat = window.__pts && window.__pts.stat ? window.__pts.stat() : {};
      const dots = window.__dexDots;
      const n = dots && typeof dots.n === "number" ? dots.n : 0;
      const painted = stat.painted || 0;
      const snap = n + ":" + painted + ":" + (document.body.dataset.cluLevel || "");
      const ok = (${pred});
      if (ok && snap === last) stable++; else stable = 0;
      last = snap;
      if (ok && stable >= 2) {
        clearInterval(t);
        res({ n, painted, inView: stat.inView || 0, level: document.body.dataset.cluLevel || "" });
      } else if (Date.now() - t0 > ${ms}) {
        clearInterval(t);
        rej(new Error(${JSON.stringify(label)} + " " + snap));
      }
    }, 100);
  })`;
  return page.evaluate(expr);
}

try {
  await page.evaluate(`document.getElementById("navDir").click()`);
  await page.evaluate(`(() => { const g = document.getElementById("bGlobe"); if (g && !g.classList.contains("on")) g.click(); })()`);
  await page.evaluate(`(() => { document.getElementById("dexLyrBtn").click(); document.querySelector('#dexLyr .opt[data-ly="dots"]').click(); })()`);
  await page.evaluate(`__udxSetParent(${JSON.stringify(parentId)})`);
  const parent = await waitPaint("parent dots", "Math.max(n, painted) > 0");
  const parentN = Math.max(parent.n, parent.painted);
  const base = parentN;

  const leaf = kidsOf[parentId][0];
  await page.evaluate(`__udxSetParent(${JSON.stringify(leaf)})`);
  const one = await waitPaint("one subsidiary", "Math.max(n, painted) > 0 && Math.max(n, painted) < " + parentN);
  assert.ok(Math.max(one.n, one.painted) < parentN, "parent map is not larger than one subsidiary");
  await page.evaluate(`__udxSetParent(${JSON.stringify(parentId)})`);
  const parentAgain = await waitPaint("parent restored", "Math.max(n, painted) >= " + parentN);
  assert.ok(Math.max(parentAgain.n, parentAgain.painted) > Math.max(one.n, one.painted), "parent plus subsidiaries did not return");

  await page.evaluate(`(() => {
    document.getElementById("instLbl").click();
    const dq = document.getElementById("dq");
    dq.value = "Augusta";
    dq.dispatchEvent(new Event("input", { bubbles: true }));
  })()`);
  const typed = await waitPaint("typed dots", "Math.max(n, painted) >= 0 && Math.max(n, painted) < " + parentN);
  assert.ok(Math.max(typed.n, typed.painted) < parentN, "typing did not narrow the parent dots");

  await page.evaluate(`(() => {
    const dq = document.getElementById("dq");
    dq.value = "";
    dq.dispatchEvent(new Event("input", { bubbles: true }));
  })()`);
  const untyped = await waitPaint("typing cleared", "Math.max(n, painted) > " + Math.max(typed.n, typed.painted));
  assert.ok(Math.max(untyped.n, untyped.painted) > Math.max(typed.n, typed.painted), "clearing the typed text did not widen the map");

  await page.evaluate(`__udxClearParent()`);
  await page.evaluate(`__udxEt("42")`);
  const stateNone = await waitPaint("pennsylvania without an institution", "n === 0 && painted === 0", 40000);
  assert.equal(Math.max(stateNone.n, stateNone.painted), 0, "locations appeared with no institution selected");
  await page.evaluate(`__udxSetParent(${JSON.stringify(parentId)})`);
  const stateParent = await waitPaint("parent in pennsylvania", "Math.max(n, painted) > 0");
  assert.ok(Math.max(stateParent.n, stateParent.painted) > 0, "a selected institution drew no locations");
  await page.evaluate(`__udxClearParent()`);
  const stateClear = await waitPaint("institution cleared", "n === 0 && painted === 0");
  assert.equal(Math.max(stateClear.n, stateClear.painted), 0, "clearing the institution left locations on the map");

  console.log(`dex300 map filter: national parent ${base} -> one ${Math.max(one.n, one.painted)} -> typed ${Math.max(typed.n, typed.painted)} -> text cleared ${Math.max(untyped.n, untyped.painted)}; PA none 0 -> parent ${Math.max(stateParent.n, stateParent.painted)} -> cleared ${Math.max(stateClear.n, stateClear.painted)}`);
} finally {
  await page.close();
  await server.close();
}
