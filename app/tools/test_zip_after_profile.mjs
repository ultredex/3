// dex279: a place profile leaves its directory query in place. Entering a ZIP
// must drop that query, or the list stays empty inside the ZIP's state.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { startServer } from "./udx_page.mjs";

const server = await startServer();
const browser = await chromium.launch();

function num(count) {
  const m = String(count).match(/([\d,]+)/);
  return m ? Number(m[1].replace(/,/g, "")) : 0;
}

try {
  async function read(page) {
    return page.evaluate(() => {
      const hash = location.hash || "";
      let gs = "";
      const m = hash.match(/#s=([^&]*)/);
      if (m) {
        try {
          gs = JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/-/g, "+").replace(/_/g, "/"))))).gs || "";
        } catch (e) { gs = ""; }
      }
      return {
        gs,
        count: (document.getElementById("count") || {}).textContent || "",
        crumbs: (document.getElementById("crumbs") || {}).innerText || "",
        q: (document.getElementById("q") || {}).value || "",
      };
    });
  }
  async function enterZip(page, zip) {
    await page.evaluate(async (zip) => {
      const x = document.getElementById("geoX");
      if (x && !x.hidden) x.click();
      const gq = document.getElementById("gq");
      gq.focus();
      gq.value = zip;
      gq.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertFromPaste", data: zip }));
      const t0 = Date.now();
      while (Date.now() - t0 < 20000) {
        const row = document.querySelector("#geoMenu .mi, #geofsList .mi");
        if (row && (row.dataset.k || "").startsWith("postal:")) break;
        await new Promise((r) => setTimeout(r, 50));
      }
      gq.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    }, zip);
  }
  async function settled(page, gs, label) {
    let prev = "";
    let same = 0;
    const start = Date.now();
    let last = null;
    while (Date.now() - start < 20000) {
      const view = await read(page);
      last = view;
      const n = num(view.count);
      const ok = view.gs === gs && n > 0 && view.count.includes(label) && view.crumbs.includes(label);
      if (ok && view.count === prev) same++;
      else same = 0;
      prev = ok ? view.count : "";
      if (ok && same >= 2) return view;
      await page.waitForTimeout(120);
    }
    throw new Error("settle " + gs + " " + JSON.stringify(last));
  }
  async function fresh(page) {
    await page.goto(`http://127.0.0.1:${server.port}/`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.body && document.body.dataset.full === "1", null, { timeout: 30000 });
  }
  async function openBySearch(page, typed, label) {
    const ok = await page.evaluate(async ({ typed, label }) => {
      const q = document.getElementById("q");
      q.focus();
      q.value = typed;
      q.dispatchEvent(new InputEvent("input", { bubbles: true, data: typed, inputType: "insertText" }));
      const re = new RegExp(label);
      const t0 = Date.now();
      while (Date.now() - t0 < 15000) {
        const li = [...document.querySelectorAll("#list > li")].find((el) => re.test(el.innerText || ""));
        if (li) { li.click(); return true; }
        await new Promise((r) => setTimeout(r, 80));
      }
      return false;
    }, { typed, label });
    assert.ok(ok, "no list row for " + typed);
    await page.waitForFunction((label) => {
      const h = document.querySelector("#profile h1");
      return h && new RegExp(label).test(h.textContent || "");
    }, label, { timeout: 20000 });
  }

  async function run(width, height) {
    const page = await browser.newPage({ viewport: { width, height } });
    await fresh(page);
    await enterZip(page, "10001");
    const ny = num((await settled(page, "36", "New York")).count);
    await fresh(page);
    await enterZip(page, "19103");
    const pa = num((await settled(page, "42", "Pennsylvania")).count);
    assert.ok(ny > 100 && pa > 100, width + " fresh " + ny + " " + pa);

    await fresh(page);
    await openBySearch(page, "Chicago", "Chicago city");
    await enterZip(page, "10001");
    let view = await settled(page, "36", "New York");
    assert.equal(num(view.count), ny, width + " Chicago then 10001 " + view.count);
    assert.equal(view.q, "", width + " query left on 10001");
    assert.match(view.crumbs, /New York/);
    assert.doesNotMatch(view.crumbs, /France/);

    await enterZip(page, "19103");
    view = await settled(page, "42", "Pennsylvania");
    assert.equal(num(view.count), pa, width + " then 19103 " + view.count);
    assert.match(view.crumbs, /Pennsylvania/);
    assert.doesNotMatch(view.crumbs, /France/);

    await fresh(page);
    await enterZip(page, "10001");
    await settled(page, "36", "New York");
    await page.evaluate(async () => {
      const q = document.getElementById("q");
      q.focus();
      q.value = "harvard";
      q.dispatchEvent(new InputEvent("input", { bubbles: true, data: "harvard", inputType: "insertText" }));
    });
    await page.waitForFunction(() => {
      const lis = [...document.querySelectorAll("#list > li")];
      const count = (document.getElementById("count") || {}).textContent || "";
      const n = Number(((count.match(/([\d,]+)/) || [])[1] || "").replace(/,/g, "") || 0);
      return n > 0 && lis.some((el) => (el.innerText || "").includes("Harvard University"));
    }, null, { timeout: 20000 });
    await enterZip(page, "19103");
    await settled(page, "42", "Pennsylvania");
    await page.evaluate(async () => {
      const q = document.getElementById("q");
      q.focus();
      q.value = "chicago";
      q.dispatchEvent(new InputEvent("input", { bubbles: true, data: "chicago", inputType: "insertText" }));
    });
    await page.waitForFunction(() => {
      const lis = [...document.querySelectorAll("#list > li")];
      const count = (document.getElementById("count") || {}).textContent || "";
      const n = Number(((count.match(/([\d,]+)/) || [])[1] || "").replace(/,/g, "") || 0);
      return n > 0 && lis.some((el) => (el.innerText || "").includes("Chicago city"));
    }, null, { timeout: 20000 });

    await fresh(page);
    await openBySearch(page, "Harrisburg", "Harrisburg city");
    await enterZip(page, "10001");
    view = await settled(page, "36", "New York");
    assert.equal(num(view.count), ny, width + " Harrisburg then 10001 " + view.count);
    assert.match(view.crumbs, /New York/);
    assert.doesNotMatch(view.crumbs, /France|Pennsylvania/);
    await page.close();
    return { ny, pa };
  }

  const desk = await run(1280, 800);
  const phone = await run(390, 844);
  console.log(`dex300 zip after profile: desktop 10001 ${desk.ny}, 19103 ${desk.pa}; mobile 10001 ${phone.ny}, 19103 ${phone.pa}`);
} finally {
  await browser.close();
  await server.close();
}
