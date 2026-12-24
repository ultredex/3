// dex094: Playwright checks for UDX-L14, L15, L17, L18, L19, L20, L21, L22, L23, L25 and the 320 px chips.
// Fixture snapshot only — no live host, no database. Chromium at 1280, 390, and 320.
import { chromium } from "playwright";
import { mkdtempSync, mkdirSync, writeFileSync, cpSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import http from "node:http";

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, "..", "public");
const root = mkdtempSync(join(tmpdir(), "udx-dex094-"));
mkdirSync(join(root, "snap/fixture/search"), { recursive: true });
mkdirSync(join(root, "snap/fixture/p"), { recursive: true });
let html = readFileSync(join(pub, "index.html"), "utf8");
html = html.replace(/<!-- UDX-PRELOAD -->[\s\S]*?<!-- \/UDX-PRELOAD -->/, "<!-- UDX-PRELOAD -->\n<script>window.__udxPre={};<\/script>\n<!-- /UDX-PRELOAD -->");
writeFileSync(join(root, "index.html"), html);
for (const f of ["app.js", "app.css"]) cpSync(join(pub, f), join(root, f));
writeFileSync(join(root, "current.json"), JSON.stringify({ v: 1, dv: "fixture", manifest: "/snap/fixture/manifest.json" }));

const dex = [
  { i: "muni:place:4260000", n: "Philadelphia city", k: "municipality", f: "government", c: "us", s: ["42"], t: [], th: null, p: "Pennsylvania", np: 0, na: 1, al: ["Philadelphia"] },
  { i: "county:42101", n: "Philadelphia County", k: "county", f: "government", c: "us", s: ["42"], t: [], th: null, p: "Pennsylvania", np: 0, na: 1, al: [] },
  { i: "school:4218990", n: "Philadelphia City School District", k: "school_unified", f: "institution", c: "us", s: ["42"], t: [], th: null, p: "Pennsylvania", np: 0, na: 1, al: [] },
  { i: "town:cousub:4200340000", n: "Harmar township", k: "township", f: "government", c: "us", s: ["42"], t: [], th: null, p: "Pennsylvania", np: 0, na: 0, al: [] },
  { i: "town:cousub:4200399999", n: "Harford township", k: "township", f: "government", c: "us", s: ["42"], t: [], th: null, p: "Pennsylvania", np: 0, na: 0, al: [] },
  { i: "wikidata:Q13371", n: "Harvard University", k: "university", f: "institution", c: "us", s: ["25"], t: [], th: null, p: "Massachusetts", np: 1, na: 0, al: ["Harvard"] },
  { i: "subdivision:in-mp", n: "Madhya Pradesh", k: "province_territory", f: "world", c: "in", s: [], t: [], th: null, p: "India", np: 0, na: 0, al: [] },
];
const people = [
  { i: "bioguide:F000479", n: "John Fetterman", pa: "D", s: ["42"], th: null, r: "U.S. Senate · Pennsylvania", m: 1, cd: 0, o: ["us_senate"] },
  { i: "bioguide:C000141", n: "Bob Casey", pa: "D", s: ["42"], th: null, r: "U.S. Senate · Pennsylvania", m: 1, cd: 0, o: ["us_senate"] },
];
const topics = [
  { slug: "government", label: "Government", level: 1, n: 3 },
  { slug: "government/county", label: "County", level: 2, parent: "government", n: 1 },
  { slug: "government/municipality", label: "Municipality", level: 2, parent: "government", n: 1 },
  { slug: "government/township", label: "Township / town", level: 2, parent: "government", n: 2 },
  { slug: "institution", label: "Institutions", level: 1, n: 2 },
  { slug: "institution/university", label: "University", level: 2, parent: "institution", n: 1 },
  { slug: "institution/school_unified", label: "School district", level: 2, parent: "institution", n: 1 },
  { slug: "company", label: "Companies", level: 1, n: 0 },
  { slug: "census", label: "Census areas (not governments)", level: 1, n: 0, lazy: true },
  { slug: "world", label: "World", level: 1, n: 1 },
  { slug: "world/province_territory", label: "Province", level: 2, parent: "world", n: 1 },
];
const profiles = {
  "county:18003": {
    id: "county:18003", type: "org", name: "Allen County", kind: "county", kind_label: "County", place: "Indiana",
    country: "us", country_name: "United States", parent: { id: "state:18", name: "Indiana", in_snapshot: true },
    sources: [{ id: "v3set:dfff0105", name: "v3 source_set dfff0105" }, { id: "v3set:775998db", name: "v3 source_set 775998db" }],
    licence: [{ attribution: "Example photo.", licence: "cc0-1.0" }],
    thumb: { url: "/seal.png", license: "cc0-1.0", attribution: "Seal" },
    map: { areas: [], n_points: 0 }, topics: ["government", "government/county"], ids: {}, relations: [],
  },
  "bioguide:F000479": {
    id: "bioguide:F000479", type: "person", name: "John Fetterman", party: "D", party_label: "Democratic",
    roles: [{ office: "us_senate", state: "PA", role: "office_term", current: true, from: "2023" }],
    map: { areas: [], n_points: 0 }, ids: { bioguide: "F000479" },
  },
  "wikidata:Q13371": {
    id: "wikidata:Q13371", type: "org", name: "Harvard University", kind: "university", kind_label: "University",
    place: "Cambridge, Massachusetts", country: "us", country_name: "United States", admin1: "US-MA",
    map: { areas: [{ plan: "us-state-2024", key: "25", role: "contains" }], n_points: 0 }, topics: [], ids: {}, relations: [],
  },
};
const shards = {};
for (const [id, rec] of Object.entries(profiles)) {
  const hh = createHash("sha1").update(id).digest("hex").slice(0, 2);
  (shards[hh] ??= {})[id] = rec;
}
const shardFiles = {};
for (const [hh, body] of Object.entries(shards)) {
  shardFiles[hh] = `p/${hh}.json`;
  writeFileSync(join(root, "snap/fixture/p", `${hh}.json`), JSON.stringify(body));
}
writeFileSync(join(root, "snap/fixture/manifest.json"), JSON.stringify({
  dataset_version: "fixture",
  files: { dex_head: "search/dex-head.json", topics: "topics.json", geo_index: "geo-index.json", people: "people.json" },
  files_lazy: { dex: "search/dex.json" },
  members: {}, shards: shardFiles,
}));
writeFileSync(join(root, "snap/fixture/search/dex-head.json"), JSON.stringify({ n: dex.length, rows: dex }));
writeFileSync(join(root, "snap/fixture/search/dex.json"), JSON.stringify(dex));
writeFileSync(join(root, "snap/fixture/topics.json"), JSON.stringify(topics));
writeFileSync(join(root, "snap/fixture/people.json"), JSON.stringify(people));
writeFileSync(join(root, "snap/fixture/geo-index.boot.json"), JSON.stringify({
  nation: { name: "United States", bbox: [-125, 24, -66, 49] },
  default: { entity_id: "state:42" },
  states: [
    { k: "42", n: "Pennsylvania", a: "PA", b: [-80.5, 39.7, -74.7, 42.3] },
    { k: "25", n: "Massachusetts", a: "MA", b: [-73.5, 41.2, -69.9, 42.9] },
    { k: "18", n: "Indiana", a: "IN", b: [-88.1, 37.8, -84.8, 41.8] },
  ],
}));
writeFileSync(join(root, "snap/fixture/geo-index.counties.json"), JSON.stringify([
  { k: "42101", n: "Philadelphia County", s: "42", b: [-75.3, 39.9, -74.96, 40.14] },
]));
writeFileSync(join(root, "seal.png"), Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64"));

const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png" };
const server = http.createServer((req, res) => {
  const url = req.url.split("?")[0];
  const file = join(root, url === "/" ? "index.html" : url);
  try {
    const body = readFileSync(file);
    res.writeHead(200, { "content-type": types[extname(file)] || "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404); res.end("no");
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;
const results = [];
const ok = (w, name, cond, info = "") => {
  results.push({ w, name, pass: !!cond });
  console.log(`${cond ? "PASS" : "FAIL"} ${w} ${name}${info !== "" && info !== undefined ? " — " + (typeof info === "string" ? info : JSON.stringify(info)) : ""}`);
};
const hash = (o) => "#s=" + Buffer.from(JSON.stringify(o)).toString("base64url");

const browser = await chromium.launch({ executablePath: process.env.CHROME || "/opt/google/chrome/chrome", headless: true });
try {
  for (const w of [1280, 390, 320]) {
    const h = w === 1280 ? 800 : w === 390 ? 844 : 640;
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: w < 1000 ? 2 : 1, hasTouch: w < 1000, isMobile: w < 1000 });
    page.on("pageerror", (e) => console.log("pageerror", w, e.message));
    const go = async (o) => {
      await page.goto("about:blank");
      await page.goto(base + "/" + (o ? hash(o) : ""), { waitUntil: "domcontentloaded" });
      await page.waitForSelector("body[data-ready='1']", { timeout: 15000 });
    };
    const openSearch = async () => {
      if (await page.evaluate(() => document.body.classList.contains("srchfs"))) return;
      await page.locator("#bSearch").click();
      await page.waitForFunction(() => document.body.classList.contains("srchfs"));
    };
    const setQ = async (text) => {
      await openSearch();
      await page.evaluate((text) => {
        const el = document.getElementById("q");
        el.value = text;
        el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
      }, text);
    };

    await go(null);
    await page.waitForSelector("body[data-full='1']", { timeout: 15000 });

    if (w === 1280 || w === 390) {
      await page.locator("#topicBtn").click();
      await page.waitForSelector("#topicMenu:not([hidden]) button.mi");
      const menu = await page.evaluate(() => [...document.querySelectorAll("#topicMenu button.mi")].map((b) => ({
        v: b.dataset.v, label: b.querySelector(".lbl")?.textContent ?? "", n: b.querySelector(".n")?.textContent ?? "", dis: b.disabled,
      })));
      const gov = menu.find((r) => r.v === "government");
      const county = menu.find((r) => r.v === "government/county");
      const company = menu.find((r) => r.v === "company");
      const census = menu.find((r) => r.v === "census");
      ok(w, "L14 Government count matches its rows and County is not zero", gov && !gov.dis && gov.n === "4" && county && !county.dis && county.n === "1", { gov, county });
      ok(w, "L14 a zero-count topic is hidden or disabled", !company && !!census && census.dis && census.n === "0", { company, census });
      await page.locator('#topicMenu button.mi[data-v="government"]').click();
      await page.waitForFunction(() => /^4 Dex entries/.test((document.querySelector("#listHead")?.textContent || "").trim()));
      const filtered = await page.evaluate(() => ({
        head: document.querySelector("#listHead").textContent,
        names: [...document.querySelectorAll("#list .nm")].map((e) => e.textContent),
        topic: JSON.parse(decodeURIComponent(escape(atob((location.hash.match(/#s=([A-Za-z0-9_-]+)/) || [])[1].replace(/-/g, "+").replace(/_/g, "/"))))).topic,
      }));
      ok(w, "L14 Government keeps government rows and drops Harvard", filtered.topic === "government" && filtered.names.includes("Philadelphia city") && !filtered.names.includes("Harvard University") && !/Nothing matches/.test(filtered.head), filtered);
      await page.locator("#topicBtn").click();
      await page.evaluate(() => document.querySelector("#topicMenu button.mi:disabled")?.click());
      const stayed = await page.evaluate(() => {
        const m = (location.hash.match(/#s=([A-Za-z0-9_-]+)/) || [])[1];
        return JSON.parse(decodeURIComponent(escape(atob(m.replace(/-/g, "+").replace(/_/g, "/"))))).topic;
      });
      ok(w, "L14 a disabled zero topic does not apply", stayed === "government", stayed);
    }

    await go(null);
    const rail = await page.evaluate(() => {
      const b = document.getElementById("bLyr").getBoundingClientRect();
      const t = document.getElementById("barTopic").getBoundingClientRect();
      const el = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      return { below: b.top >= t.bottom - 1, id: el && (el.closest("#bLyr") ? "bLyr" : (el.id || el.tagName)) };
    });
    ok(w, "L17 Boundaries is below the Topic bar and is the hit target", rail.below && rail.id === "bLyr", rail);
    await page.locator("#bLyr").click({ timeout: 3000 });
    ok(w, "L17 Boundaries click is received", true);

    await go(null);
    await openSearch();
    const icon = await page.evaluate(() => {
      const b = document.getElementById("bSearch");
      return { bg: getComputedStyle(b).backgroundColor, stroke: getComputedStyle(b.querySelector("svg")).stroke };
    });
    ok(w, "L20 search icon is white on the black button", icon.bg === "rgb(0, 0, 0)" && icon.stroke === "rgb(255, 255, 255)", icon);

    await go(null);
    const nav = await page.evaluate(() => {
      const kids = [...document.getElementById("navTabs").children];
      const widths = kids.map((el) => Math.round(el.getBoundingClientRect().width));
      return {
        labels: kids.map((el) => el.textContent.trim()),
        buttons: kids.filter((el) => el.tagName === "BUTTON").map((el) => el.textContent.trim()),
        centerBtn: kids[2].tagName === "BUTTON",
        clickable: kids[2].querySelector("button, a") || kids[2].tabIndex >= 0,
        equal: Math.max(...widths) - Math.min(...widths) <= 1,
        analytics: !!document.querySelector("#navTabs")?.innerText?.includes("Analytics"),
      };
    });
    ok(w, "L15 five equal tabs with an empty center and no Analytics tab", nav.labels.join("|") === "Profile|Directory||Saved|News" && nav.buttons.join("|") === "Profile|Directory|Saved|News" && !nav.centerBtn && !nav.clickable && nav.equal && !nav.analytics, nav);

    await page.locator("#navNews").click();
    await page.waitForSelector("#newsView:not([hidden])");
    const news = (await page.textContent("#newsView")) ?? "";
    ok(w, "L15 News is empty and invents nothing", /No news in this snapshot/.test(news) && !/headline/i.test(news), news.trim().slice(0, 80));
    await page.locator("#navProf").click();
    await page.waitForFunction(() => /No profile is open/.test(document.getElementById("profile")?.innerText || ""));
    ok(w, "L15 Profile tab explains that nothing is open", true);

    if (w === 1280 || w === 390) {
      await go(null);
      await page.waitForSelector("body[data-people='1']", { timeout: 15000 });
      await setQ("John Fetterman");
      await page.waitForSelector("#secPeople", { timeout: 8000 });
      const fet = await page.evaluate(() => ({
        row: [...document.querySelectorAll("#listExtra li")].some((li) => /John Fetterman/.test(li.textContent || "")),
        empty: document.querySelector("#listMore")?.textContent ?? "",
        head: document.querySelector("#listHead")?.textContent ?? "",
      }));
      ok(w, "L18 John Fetterman is a People match, not an empty filter", fet.row && !/Nothing matches these filters/.test(fet.empty) && /1 person/.test(fet.head), fet);

      await go({ gs: "42", q: "Harvard" });
      await page.waitForSelector("body[data-full='1']");
      await page.waitForFunction(() => document.querySelector("#secElse"), null, { timeout: 8000 }).catch(() => {});
      const scoped = await page.evaluate(() => ({
        main: [...document.querySelectorAll("#list .nm")].map((e) => e.textContent),
        elseNames: [...document.querySelectorAll("#listExtra .nm")].map((e) => e.textContent),
        head: document.querySelector("#secElse")?.textContent ?? "",
      }));
      ok(w, "L19 scoped Harvard drops Harmar and lists Harvard under Elsewhere", !scoped.main.some((n) => /Harmar|Harford/.test(n || "")) && /Elsewhere/.test(scoped.head) && scoped.elseNames.some((n) => /Harvard University/.test(n || "")), scoped);

      await go({ q: "Philadelphia" });
      await page.waitForSelector("#list li");
      const names = await page.evaluate(() => [...document.querySelectorAll("#list .nm")].map((e) => e.textContent));
      const city = names.indexOf("Philadelphia city");
      const county = names.indexOf("Philadelphia County");
      const school = names.findIndex((n) => /School District/.test(n || ""));
      ok(w, "L25 city then county rank ahead of the school district", city === 0 && county === 1 && school > county, names);

      await go({ view: "people", q: "Fetterman" });
      await page.waitForFunction(() => /federal person/.test(document.querySelector("#listHead")?.textContent || ""), null, { timeout: 8000 });
      const phead = (await page.textContent("#listHead")) ?? "";
      ok(w, "L21 one federal person, not people", /^1 federal person\b/.test(phead.trim()) && !/1 federal people/.test(phead), phead.slice(0, 90));

      await go({ open: "county:18003" });
      await page.waitForSelector("#profile h1");
      const allen = (await page.textContent("#profile")) ?? "";
      const crumbs = ((await page.textContent("#crumbs")) ?? "").replace(/\s+/g, " ").trim();
      ok(w, "L22 source set ids and cc0-1.0 are human labels", /Ultrevote v3 dataset/.test(allen) && /CC0 1\.0/.test(allen) && !/v3 source_set [0-9a-f]{8}/i.test(allen) && !/\bcc0-1\.0\b/.test(allen), allen.slice(0, 220));
      ok(w, "L23 Allen County is United States › Indiana", /(United States|US)\s*›\s*Indiana/.test(crumbs), crumbs);

      await page.locator("#saveBtn").click();
      await page.locator("#navSaved").click();
      await page.waitForSelector("#savedView:not([hidden])");
      const saved = (await page.textContent("#savedView")) ?? "";
      ok(w, "L15 Saved keeps the profile in local storage", /Allen County/.test(saved), saved.slice(0, 80));

      for (const [id, re, name] of [
        ["school:4222790", /(United States|US)\s*›\s*Pennsylvania/, "school district"],
        ["wikidata:Q13371", /(United States|US)\s*›\s*Massachusetts/, "Harvard"],
        ["municipality:fr-46017", /World\s*›\s*France/, "French municipality"],
        ["parish:gb-e04007188", /World\s*›\s*United Kingdom/, "UK parish"],
        ["county:de-120620000000", /World\s*›\s*Germany/, "German county"],
        ["subdivision:in-mp", /India\s*›\s*Madhya Pradesh/, "Madhya Pradesh"],
        ["bioguide:F000479", /(United States|US)\s*›\s*Pennsylvania/, "Fetterman"],
      ]) {
        await go({ open: id });
        await page.waitForTimeout(200);
        const c = ((await page.textContent("#crumbs")) ?? "").replace(/\s+/g, " ").trim();
        ok(w, `L23 ${name} crumbs`, re.test(c) && !/^United States$/.test(c), c);
      }
    }

    if (w === 320) {
      for (const [office, label] of [["cand", "Candidates"], ["member", "Members"]]) {
        await go({ view: "people", office, q: "Harvard" });
        await page.waitForSelector("#dexBtn .lbl");
        const chip = await page.evaluate(() => {
          const l = document.querySelector("#dexBtn .lbl");
          const bar = document.getElementById("barSearch").getBoundingClientRect();
          const btn = document.getElementById("bSearch").getBoundingClientRect();
          return { text: l.textContent, cut: l.scrollWidth > l.clientWidth + 0.5, off: btn.right > bar.right + 1 };
        });
        ok(w, `L15 ${label} is whole beside a query`, chip.text === label && !chip.cut && !chip.off, chip);
      }
    }
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
  rmSync(root, { recursive: true, force: true });
}
const fails = results.filter((r) => !r.pass);
console.log(`\n${results.length - fails.length}/${results.length} passed`);
process.exit(fails.length ? 1 : 0);
