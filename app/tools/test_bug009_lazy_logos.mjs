// dex300: directory org, school, and child-brand logos use data-src until
// the panel observer promotes them. Off-screen rows must not fetch a logo
// on the initial list or after typing "s". A profile header stays eager.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, "../public");
const app = readFileSync(join(pub, "app.js"), "utf8");
const html = readFileSync(join(pub, "index.html"), "utf8");
const ru = app.slice(app.indexOf("function Ru("), app.indexOf("function Lo("));

assert.match(app, /Qo="dex300"/);
assert.match(html, /<!-- dex300 -->/);
assert.match(ru, /_udxLogo\(t\)\|\|_udxChildLogo\(t\)/);
assert.match(ru, /data-src="\$\{h\(s\)\}"/);
assert.equal(ru.split('data-src="${h(s)}"').join("").includes('src="${h(s)}"'), false);
assert.match(ru, /decoding="async"/);
assert.match(app, /#list img\[data-src\],#listExtra img\[data-src\]/);
assert.match(app, /src="'\+h\(_udxLocalLogo\(n\)\)\+'"/);

const WIKI = /thumb\.wikimedia\.org|commons\.wikimedia\.org/;

function logoState() {
  const panel = document.getElementById("panel").getBoundingClientRect();
  const rows = [...document.querySelectorAll("#list .th.org.logo img, #listExtra .th.org.logo img")].map((img) => {
    const r = img.getBoundingClientRect();
    const near = r.bottom > panel.top - 300 && r.top < panel.bottom + 300 && r.height > 0;
    const far = r.top > panel.bottom + 360;
    return {
      near,
      far,
      name: ((img.closest("li") || {}).querySelector?.(".nm") || {}).textContent || "",
      src: img.getAttribute("src") || "",
      data: img.getAttribute("data-src") || "",
    };
  });
  return { far: rows.filter((r) => r.far), near: rows.filter((r) => r.near), rows };
}

async function run(browser, width, height) {
  const page = await browser.newPage({ viewport: { width, height } });
  const hits = [];
  page.on("request", (req) => {
    if (WIKI.test(req.url())) hits.push(req.url());
  });
  await page.goto(`http://127.0.0.1:${server.port}/`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.body && document.body.dataset.full === "1", null, { timeout: 25000 });
  await page.waitForTimeout(400);
  const bootWiki = hits.length;
  assert.equal(bootWiki, 0, width + " initial load fetched " + bootWiki + " wiki logos");
  await page.locator("#bSearch").click();
  await page.locator("#q").click();
  await page.keyboard.type("s");
  await page.waitForFunction(() => document.querySelectorAll("#list .th.org.logo img").length >= 8, null, { timeout: 8000 });
  await page.waitForTimeout(1200);
  const typed = hits.length;
  const state = await page.evaluate(logoState);
  assert.ok(typed <= 14, width + " typed s fetched " + typed + " wiki logos");
  assert.ok(state.far.length > 0, "no far org logos to defer");
  assert.ok(state.far.every((r) => r.data && !r.src), "far logo was eager\n" + JSON.stringify(state.far.slice(0, 3)));
  assert.ok(state.near.some((r) => r.src && !r.data), "no visible logo was promoted");
  const before = state.near.filter((r) => r.src).length;
  await page.evaluate(() => { document.getElementById("panel").scrollTop += 900; });
  await page.waitForTimeout(600);
  const after = await page.evaluate(() => [...document.querySelectorAll("#list .th.org.logo img")].filter((img) => img.getAttribute("src")).length);
  assert.ok(after > before, "scroll did not promote more logos " + before + " -> " + after);

  await page.locator("#q").fill("");
  await page.keyboard.type("7-eleven");
  await page.waitForFunction(() => [...document.querySelectorAll("#list li[data-id]")].some((li) => ((li.querySelector(".nm") || {}).textContent || "") === "7-Eleven Inc."), null, { timeout: 8000 });
  await page.waitForTimeout(800);
  const child = await page.evaluate(() => {
    const panel = document.getElementById("panel").getBoundingClientRect();
    const li = [...document.querySelectorAll("#list li[data-id]")].find((row) => ((row.querySelector(".nm") || {}).textContent || "") === "7-Eleven Inc.");
    const img = li && li.querySelector(".th.org.logo img");
    const r = img && img.getBoundingClientRect();
    const far = !!(r && r.top > panel.bottom + 360);
    return img ? { src: img.getAttribute("src") || "", data: img.getAttribute("data-src") || "", far } : null;
  });
  assert.ok(child, "7-Eleven Inc. child logo missing");
  if (child.far) assert.ok(child.data && !child.src, "off-screen child logo was eager " + JSON.stringify(child));
  else assert.ok(child.src && !child.data, "visible child logo was not promoted " + JSON.stringify(child));

  const hash = "#s=" + Buffer.from(JSON.stringify({ open: "wikidata:Q38076" })).toString("base64url");
  await page.evaluate((hash) => { history.pushState(null, "", hash); dispatchEvent(new PopStateEvent("popstate")); }, hash);
  try {
    await page.waitForFunction(() => {
      const profile = document.getElementById("profile");
      const img = profile && profile.querySelector(".th.org.logo img");
      return profile && profile.hidden === false && img && /mcdonalds-golden-arches/.test(img.getAttribute("src") || "") && img.complete && img.naturalWidth > 0;
    }, null, { timeout: 8000 });
  } catch (err) {
    const dump = await page.evaluate(() => {
      const profile = document.getElementById("profile");
      const img = profile && profile.querySelector(".th.org.logo img");
      return { hidden: profile && profile.hidden, src: img && img.getAttribute("src") };
    });
    throw new Error("McDonald's profile logo missing " + JSON.stringify(dump) + " " + err.message);
  }
  await page.close();
  return { bootWiki, typed, far: state.far.length, near: state.near.filter((r) => r.src).length, after, child: child.src || child.data };
}

const server = await startServer();
const browser = await chromium.launch();
try {
  const desk = await run(browser, 1280, 800);
  const phone = await run(browser, 390, 844);
  console.log(`dex300 lazy logos: desktop boot ${desk.bootWiki} / s ${desk.typed} wiki (far ${desk.far}, promoted ${desk.near}->${desk.after}); mobile boot ${phone.bootWiki} / s ${phone.typed} wiki (far ${phone.far}, promoted ${phone.near}->${phone.after})`);
} finally {
  await browser.close();
  await server.close();
}
