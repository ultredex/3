// dex279: a place with no detail record uses the census profile. The old
// "detail subset (PA)" sentence is not part of that profile. A Pennsylvania
// town that has a detail record still shows that record.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { openPage, startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(here, "../public/app.js"), "utf8");
const html = readFileSync(join(here, "../public/index.html"), "utf8");
const src = readFileSync(join(here, "../src/web/main.ts"), "utf8");

assert.match(app, /Qo="dex300"/);
assert.match(html, /<!-- dex300 -->/);
assert.equal(app.includes("detail subset"), false);
assert.equal(src.includes("detail subset"), false);
assert.match(app, /Census functional status/);
assert.match(app, /t\.dx\?\{dex:t\.i\}:\{\}/);

function hashFor(id) {
  const b = Buffer.from(JSON.stringify({ open: id })).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return "#s=" + b;
}

async function openProfile(page, id, name) {
  const url = "/" + hashFor(id);
  await page.evaluate(`(() => { history.pushState(null, "", ${JSON.stringify(url)}); window.dispatchEvent(new PopStateEvent("popstate")); })()`);
  return page.evaluate(`new Promise((res, rej) => {
    const want = ${JSON.stringify(name)};
    const t0 = Date.now();
    const t = setInterval(() => {
      const el = document.getElementById("profile");
      const h = el && el.querySelector("h1");
      const text = el ? el.innerText.replace(/\\s+/g, " ").trim() : "";
      if (h && h.textContent === want && el.hidden === false && !text.includes("Loading")) {
        clearInterval(t);
        res(text);
      } else if (Date.now() - t0 > 20000) {
        clearInterval(t);
        rej(new Error("profile " + ${JSON.stringify(id)} + " " + text.slice(0, 240)));
      }
    }, 40);
  })`);
}

const server = await startServer();
const page = await openPage(server.port);
try {
  const chicago = await openProfile(page, "muni:place:1714000", "Chicago city");
  assert.match(chicago, /Municipality/);
  assert.match(chicago, /2 counties, IL/);
  assert.match(chicago, /Cook County/);
  assert.match(chicago, /Map areas/);
  assert.match(chicago, /Geo id\s*muni:place:1714000/);
  assert.match(chicago, /Government\?\s*Yes/);
  assert.match(chicago, /Census functional status A \(active government\)/);
  assert.match(chicago, /Census TIGER\/Line 2024/);
  assert.equal(chicago.includes("detail subset"), false);
  assert.equal(chicago.includes("outside this snapshot"), false);
  assert.equal(chicago.includes("(PA)"), false);
  assert.equal(chicago.includes("wikidata"), false, "Chicago has no detail record to add");

  const town = await openProfile(page, "town:cousub:4202747456", "Marion township");
  assert.match(town, /Township \/ town · Pennsylvania/);
  assert.match(town, /Centre County/);
  assert.match(town, /Q6765402/);
  assert.match(town, /Government\?\s*Yes/);
  assert.match(town, /Geo id\s*muni:cousub:4202747456/);
  assert.equal(town.includes("detail subset"), false);
  assert.equal(town.includes("(PA)"), false);
  console.log("dex279 place profile: Chicago city has the census profile; Marion township keeps its detail record");
} finally {
  await page.close();
  await server.close();
}
