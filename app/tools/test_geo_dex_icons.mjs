// dex279: a selected state in the geo bar is that state's Ultrevote flag
// (img/stateflags, already the flag in the state shape). The United States
// bar and the geo list keep Ultrevote's silhouette SVGs.
// Sources, pinned by sha256:
//   https://v3.ge0r9b.workers.dev/data/usstates.js?v=202611191529
//     fb7707f766887145afca307052ab6398493d2dc8bbced4c02cc206a03f95d94f
//     (etag e64173592f69af6d5077b74dbacdc6a4; the file the build
//     202611191529 page loaded. The homepage BUILD later moved to
//     202611240304; this geometry file did not.)
//   https://v3.ge0r9b.workers.dev/v2/ui.js  svgOf / __usSil / __stSil
//     The 30x22 fill="#222" renderer is unchanged from build 202611191529.
//     Globe fallback (no country ring): the GLOBE literal in that function.
//   ge0r9b/v4 @ 6bebb1b3671895e657168f9452c853aa03831fa7 matches these
//   bytes: v2/data/usstates.js is this file, v3/app/public/v2/topo3-worker.js
//   is the inlined decodeRing/decodeNational (sha256
//   45e476805c49166c00578d1e104166a1e63fa29f2edc0e93377a9b9fd8accddc),
//   and v3/app/public/v2/ui-late.js holds the same svgOf, __usSil, __stSil,
//   and GLOBE. No second geometry copy.
// Derived path-d sha256 (svgOf of those rings, no star):
//   United States  ae8a52e332be0082a6ef6122aee4fb0d47d451a92339f5d4d23f31c8fd6ea1ed
//   Texas          c836a2cc14b153fec42e00fd251833ae8bd256f829a399c610b8ebd295d0e1c6
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { openPage, startServer } from "./udx_page.mjs";

const US_SHA = "ae8a52e332be0082a6ef6122aee4fb0d47d451a92339f5d4d23f31c8fd6ea1ed";
const TX_SHA = "c836a2cc14b153fec42e00fd251833ae8bd256f829a399c610b8ebd295d0e1c6";
const SRC_STATES = "fb7707f766887145afca307052ab6398493d2dc8bbced4c02cc206a03f95d94f";
assert.equal(SRC_STATES.length, 64);

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, "../public");
const fixtures = join(here, "test-fixtures");
const app = readFileSync(join(pub, "app.js"), "utf8");
assert.match(app, /Qo="dex300"/);
assert.equal(createHash("sha256").update(readFileSync(join(pub, "uv-usstates.js"))).digest("hex"), SRC_STATES);

function sha(text) {
  return createHash("sha256").update(text).digest("hex");
}

// Tiny stand-ins for the keep_assets state flags. The dex filter only
// checks the src path; these are not shipped under app/public.
function flagFixture(name) {
  return readFileSync(join(fixtures, "img/stateflags", name));
}

const server = await startServer({
  overlays: {
    "/img/stateflags/Texas.png": flagFixture("Texas.png"),
    "/img/stateflags/California.png": flagFixture("California.png"),
  },
});
const page = await openPage(server.port, { find: false });
try {
  const geo = await page.evaluate(`(async () => {
    const waitShape = () => new Promise((res, rej) => {
      const t0 = Date.now();
      const t = setInterval(() => {
        const d = document.querySelector("#th3 path");
        if (d && d.getAttribute("d") && d.getAttribute("d").length > 100) { clearInterval(t); res(1); }
        else if (Date.now() - t0 > 15000) { clearInterval(t); rej(new Error("silhouette did not load")); }
      }, 40);
    });
    const bar = () => {
      const el = document.getElementById("th3");
      const path = el && el.querySelector("path");
      return {
        ph: document.getElementById("gq").placeholder,
        d: path ? path.getAttribute("d") : "",
        fill: path ? path.getAttribute("fill") : "",
        star: !!(el && el.querySelector('polygon[fill="#facc15"]')),
        src: el ? el.innerHTML : "",
        img: el && el.querySelector("img") ? el.querySelector("img").getAttribute("src") : "",
      };
    };
    await waitShape();
    const us = bar();
    window.__udxEt("48");
    await new Promise((r) => setTimeout(r, 300));
    const texas = bar();
    await new Promise((res, rej) => {
      const t0 = Date.now();
      const t = setInterval(() => {
        if (document.body.dataset.geo === "1") { clearInterval(t); res(1); }
        else if (Date.now() - t0 > 15000) { clearInterval(t); rej(new Error("counties")); }
      }, 40);
    });
    window.__udxEt("48201");
    await new Promise((r) => setTimeout(r, 300));
    const county = bar();
    const q = document.getElementById("q");
    q.focus();
    q.value = "houston city";
    q.dispatchEvent(new Event("input", { bubbles: true }));
    const cityRow = await new Promise((res, rej) => {
      const t0 = Date.now();
      const t = setInterval(() => {
        const row = document.querySelector('#list li[data-id="muni:place:4835000"]');
        if (row) { clearInterval(t); res(row); }
        else if (Date.now() - t0 > 10000) {
          clearInterval(t);
          rej(new Error("Houston city row missing after 10s"));
        }
      }, 40);
    });
    cityRow.click();
    await new Promise((r) => setTimeout(r, 600));
    const city = bar();
    window.__udxEt("us");
    const gq = document.getElementById("gq");
    gq.value = "";
    gq.focus();
    await new Promise((res, rej) => {
      const t0 = Date.now();
      const t = setInterval(() => {
        const rows = [...document.querySelectorAll("#geofs li, #geofsList li")];
        const us = rows.find((row) => row.dataset.k === "us");
        const path = us && us.querySelector("path");
        if (path && path.getAttribute("d") && path.getAttribute("d").length > 100) { clearInterval(t); res(1); }
        else if (Date.now() - t0 > 15000) { clearInterval(t); rej(new Error("geo list silhouette did not load")); }
      }, 40);
    });
    const rows = [...document.querySelectorAll("#geofs li, #geofsList li")];
    const pick = (k) => {
      const li = rows.find((row) => row.dataset.k === k);
      const path = li && li.querySelector("path");
      return li ? { k, t: li.textContent.slice(0, 40), d: path ? path.getAttribute("d") : "" } : null;
    };
    return { us, texas, county, city, listUs: pick("us"), listTx: pick("48") };
  })()`);

  assert.equal(geo.us.ph, "United States");
  assert.equal(geo.us.fill, "#222");
  assert.equal(sha(geo.us.d), US_SHA);
  assert.equal(geo.us.star, false);
  assert.equal(geo.us.src.includes("stateflags") || geo.us.src.includes("/img/shapes") || geo.us.src.includes("/img/flags/"), false);
  assert.equal(geo.texas.ph, "Texas");
  assert.equal(geo.texas.img, "/img/stateflags/Texas.png");
  assert.match(geo.texas.src, /\bsflag\b/);
  assert.equal(geo.county.ph, "Harris, TX");
  assert.equal(geo.county.img, "/img/stateflags/Texas.png");
  assert.equal(geo.city.img, "/img/stateflags/Texas.png", JSON.stringify({ ph: geo.city.ph }));
  assert.ok(geo.listUs, "United States row missing from the geo list");
  assert.equal(sha(geo.listUs.d), US_SHA);
  assert.ok(geo.listTx, "Texas row missing from the geo list");
  assert.equal(sha(geo.listTx.d), TX_SHA);

  const dex = await page.evaluate(`(async () => {
    const icon = (id) => {
      const el = document.getElementById(id);
      const img = el && el.querySelector("img");
      return { src: img ? img.getAttribute("src") : "", cls: img && img.parentElement ? img.parentElement.className : "" };
    };
    window.__udxRe("state:48");
    await new Promise((r) => setTimeout(r, 400));
    const texas = { th2: icon("th2"), thCat: icon("thCat"), name: document.getElementById("instSum").textContent };
    window.__udxRe("state:06");
    await new Promise((r) => setTimeout(r, 400));
    const california = { th2: icon("th2"), thCat: icon("thCat"), name: document.getElementById("instSum").textContent };
    return { texas, california };
  })()`);
  assert.equal(dex.texas.name, "Texas");
  assert.equal(dex.texas.th2.src, "/img/stateflags/Texas.png");
  assert.match(dex.texas.th2.cls, /\bsflag\b/);
  assert.equal(dex.texas.thCat.src, "/img/stateflags/Texas.png");
  assert.equal(dex.california.th2.src, "/img/stateflags/California.png");
  assert.equal(dex.california.thCat.src, "/img/stateflags/California.png");
  console.log("US and geo-list silhouettes match Ultrevote hashes; a state in the geo bar and Dex filter is the flag in the state shape");
} finally {
  await page.close();
  await server.close();
}
