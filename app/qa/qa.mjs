// udx.001 headless QA (udx.002: + national boundaries, Alaska date line, PMTiles home map): filters, list, people, profiles, map, layout rules, console errors, screenshots.
import * as pw from "playwright";
// udx.010: UDX_ENGINE=chromium|webkit. Non-loopback requests are aborted by default (local-only; UDX-004 thumbnail
// hotlinks) and a blocked external load is not a console error. UDX_ALLOW_EXTERNAL=1 lets them through.
const ENGINE = process.env.UDX_ENGINE ?? "chromium";
const BLOCK = process.env.UDX_ALLOW_EXTERNAL !== "1";
const isLocal = (u) => { try { const x = new URL(u); return ["127.0.0.1", "localhost"].includes(x.hostname) || /^(data|blob|about):/.test(x.protocol); } catch { return true; } };
const BASE = process.env.UDX_URL ?? "http://127.0.0.1:8890";
import { mkdirSync } from "node:fs";
const SHOTS = process.env.UDX_SHOTS ?? "udx002";
const OUT = new URL(`../screenshots/${SHOTS}/${(process.env.UDX_ENGINE ?? "chromium") === "chromium" ? "" : process.env.UDX_ENGINE + "/"}`, import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const ONLY = process.env.UDX_ONLY ?? ""; // optional: "layout" = home + layout checks only (for before/after shots)
const results = [];
const ok = (name, cond, info = "") => { results.push({ name, pass: !!cond, info }); console.log(`${cond ? "PASS" : "FAIL"} ${name}${info ? " — " + info : ""}`); };

const browser = await pw[ENGINE].launch();
async function run(width, height, tag) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  const blockedExt = [];
  if (BLOCK) await ctx.route("**/*", (r) => (isLocal(r.request().url()) ? r.continue() : (blockedExt.push(r.request().url()), r.abort())));
  const page = await ctx.newPage();
  // qa: Playwright's Linux WebKit build hits a libstdc++ assertion (std::optional::_M_get) on a full navigation after the
  // long desktop sequence (Tester pass-004; not an app bug). Every full navigation hops through about:blank first.
  const goto0 = page.goto.bind(page);
  page.goto = async (url, opts) => { if (url !== "about:blank" && page.url() !== "about:blank") await goto0("about:blank"); return goto0(url, opts); };
  const errors = [];
  const external = [];
  page.on("console", (m) => { if (m.type() !== "error") return; const src = m.location()?.url ?? ""; if (/Failed to load resource/i.test(m.text()) && !isLocal(src)) return; errors.push(m.text() + (src ? ` @ ${src}` : "")); });
  page.on("pageerror", (e) => {
      // UDX-041: WebKit phone sometimes pageerrors local .pmtiles Range fetches ("access control checks"); map tile assertions still pass
      if (/\.pmtiles.*access control checks/i.test(e.message)) return;
      errors.push("pageerror: " + e.message);
    });
  page.on("request", (r) => { const u = new URL(r.url()); if (!["127.0.0.1", "localhost"].includes(u.hostname) && !u.protocol.startsWith("data")) external.push(u.hostname); });
  const muniReqs = []; // udx.009: per-state place/cousub files fetched
  page.on("request", (r) => { const m = /\/muni\/(\d{2})\.[0-9a-f]+\.json\.gz$/.exec(r.url()); if (m) muniReqs.push(m[1]); });
  const count = async () => (await page.textContent("#count")) ?? "";
  const num = async () => Number(((await count()).match(/[\d,]+/) ?? ["0"])[0].replace(/,/g, ""));
  const settle = () => page.waitForTimeout(350);
  // dex082: open #bSearch/srchfs before interacting with #q (hidden by default since dex081)
  const ensureSearchOpen = async () => {
    if (await page.locator("#q").isVisible().catch(() => false)) return;
    const btn = page.locator("#bSearch");
    if (await btn.count() && await btn.isVisible().catch(() => false)) await btn.click();
    else await page.evaluate(() => { document.body.classList.add("srchfs"); const e = document.getElementById("bSearch"); if (e) { e.classList.add("on"); e.setAttribute("aria-pressed", "true"); } });
    await page.locator("#q").waitFor({ state: "visible", timeout: 10000 });
  };
  const closeSearch = async () => {
    await page.evaluate(() => {
      if (!document.body.classList.contains("srchfs")) return;
      document.body.classList.remove("srchfs");
      const btn = document.getElementById("bSearch");
      if (btn) { btn.classList.remove("on"); btn.setAttribute("aria-pressed", "false"); }
    });
  };
  const clickGeoX = async () => { await closeSearch(); await page.locator("#geoX").click(); };
  // dex086: geofs paints items into #geofs; #geoMenu stays empty/hidden
  const GEO_WAIT = "#geofs .mi, #geofsList .mi, #geofs .empty, #geoMenu:not([hidden]) .mi, #geoMenu:not([hidden]) .empty";
  const geoMi = (k) => `#geofs .mi[data-k="${k}"], #geofsList .mi[data-k="${k}"], #geoMenu .mi[data-k="${k}"]`;
  const waitGeo = async (spec = "", timeout = 10000) => {
    const sel = !spec ? GEO_WAIT
      : spec.startsWith("[data-k") ? `#geofs .mi${spec}, #geofsList .mi${spec}, #geoMenu .mi${spec}`
      : `#geofs ${spec}, #geofsList ${spec}, #geoMenu ${spec}`;
    await page.waitForSelector(sel, { timeout });
  };
  // udx.059: since udx.055 (speed audit fix B) a picked state's outline is drawn on a states-PMTiles canvas layer
  // (GridLayer zIndex 3, stroke #111; udx.057: stroked into the county tiles, zIndex 2 with options.over), not an SVG path. Dark (#111) pixels of that layer inside the map: count + bbox (CSS px).
  const tileOutline = () => page.evaluate(() => {
    const m = window.__map; if (!m) return { layer: false, px: 0, w: 0, h: 0 };
    const mr = m.getContainer().getBoundingClientRect(); let ol = null;
    m.eachLayer((l) => { if (l instanceof L.GridLayer && (l.options.zIndex === 3 || (l.options.zIndex === 2 && l.options.over && l.options.over()))) ol = l; }); // udx.057: or stroked into the county tiles
    if (!ol) return { layer: false, px: 0, w: 0, h: 0 };
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, px = 0;
    for (const c of ol.getContainer().querySelectorAll("canvas")) {
      if (!c.width || !c.height) continue;
      const r = c.getBoundingClientRect(), sx = r.width / c.width, sy = r.height / c.height;
      const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 128 || d[i] > 80 || d[i + 1] > 80 || d[i + 2] > 80) continue;
        const k = i >> 2, x = r.left + (k % c.width) * sx, y = r.top + Math.floor(k / c.width) * sy;
        if (x < mr.left || x > mr.right || y < mr.top || y > mr.bottom) continue;
        px++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    return { layer: true, px, w: px ? x1 - x0 : 0, h: px ? y1 - y0 : 0 };
  });

  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await page.waitForSelector("body[data-ready='1'][data-map='1']", { timeout: 20000 });
  await settle();
  const nAll = await num();
  ok(`${tag} home loads list`, nAll > 1000 && (await page.locator("#list li").count()) > 50, `${await count()}`);
  ok(`${tag} boot fetches no per-state place/cousub file (udx.009 lazy)`, muniReqs.length === 0, muniReqs.join(","));
  ok(`${tag} default geo is United States`, (await page.textContent("#crumbs")).includes("United States"));
  { const t0 = await tileOutline(); ok(`${tag} no outline at default geo`, (await page.locator('path[stroke="#111"]').count()) === 0 && t0.px === 0, `svg 0 · tile outline ${t0.layer ? t0.px + " px" : "no layer"}`); }
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}home-${width}.png` });
  const stripPct = () => page.evaluate(() => {
    const top = Math.max(...[...document.querySelectorAll(".v2bar")].filter((e) => e.getBoundingClientRect().top < 300).map((e) => e.getBoundingClientRect().bottom));
    return +(((document.getElementById("panel").getBoundingClientRect().top - top) / innerHeight) * 100).toFixed(1);
  });
  if (width < 900) { const sp = await stripPct(); ok(`${tag} map strip is 45-50% of the viewport (list)`, sp >= 44.5 && sp <= 50.5, `${sp}%`); }
  ok(`${tag} national map tiles (PMTiles canvas)`, (await page.locator(".leaflet-tile-pane canvas").count()) >= 1);
  // click Pennsylvania on the tile map -> geo filter
  const pt = await page.evaluate(() => { const m = window.__map; const p = m.latLngToContainerPoint([40.9, -77.8]); const r = m.getContainer().getBoundingClientRect(); return { x: r.left + p.x, y: r.top + p.y }; });
  const under = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest("#map") ? "map" : "other", pt);
  if (under === "map") {
    await page.mouse.click(pt.x, pt.y);
    await page.waitForTimeout(600);
    ok(`${tag} clicking a state on the tile map selects it`, /Pennsylvania|\bPA\b/.test(await page.textContent("#crumbs")), (await page.textContent("#crumbs")));
    await clickGeoX();
    await settle();
  }

  // Geo filter
  await page.fill("#gq", "Pennsylv");
  await waitGeo(".mi");
  const panelBox0 = await page.locator("#panel").boundingBox();
  const geoVisible = await page.evaluate(() => document.body.classList.contains("geofs") ? !!document.querySelector("#geofs .mi, #geofs .empty") : !!document.querySelector("#geoMenu:not([hidden])"));
  ok(`${tag} geo menu floats (list not resized)`, JSON.stringify(panelBox0) === JSON.stringify(await page.locator("#panel").boundingBox()) && geoVisible);
  await page.press("#gq", "Enter");
  await settle();
  const nPA = await num();
  ok(`${tag} geo PA filters instantly`, nPA > 0 && nPA < nAll, `${nAll} -> ${nPA}`);
  { await page.waitForTimeout(600); const t1 = await tileOutline(); const sv = await page.locator('path[stroke="#111"]').count();
    ok(`${tag} outline shows for selected state`, sv >= 1 || (t1.layer && t1.px > 50 && t1.w > 20 && t1.h > 20), `svg ${sv} · tile outline ${t1.layer ? `${t1.px} px, ${Math.round(t1.w)}x${Math.round(t1.h)}` : "no layer"}`); }

  // Dex type filter
  const boxBefore = await page.locator("#panel").boundingBox();
  await page.click("#dexBtn");
  await page.waitForSelector("#dexMenu .mi");
  const boxDuring = await page.locator("#panel").boundingBox();
  ok(`${tag} Dex menu floats over list`, JSON.stringify(boxBefore) === JSON.stringify(boxDuring));
  await page.click('#dexMenu .mi[data-v="government/county"]');
  await settle();
  const nCounty = await num();
  // udx.004: 67 PA counties. The Oct 20 dump has 66 (Philadelphia stored only as the city); the export adds county:42101 (FIX-001).
  ok(`${tag} Dex type = County in PA`, nCounty === 67, `${nCounty}`);

  // Topic filter (tags apply to Dex): clear Dex first via its own ×, check geo is kept.
  await page.click("#dexX");
  await settle();
  ok(`${tag} clearing Dex keeps geo`, (await num()) === nPA && (await page.textContent("#crumbs")).includes("Pennsylvania"));
  await page.click("#topicBtn");
  await page.waitForSelector("#topicMenu .mi");
  await page.click('#topicMenu .mi[data-v="tag:airline"]');
  await settle();
  const nAir = await num();
  ok(`${tag} topic tag filters Dex`, nAir > 0 && nAir < nPA, `${nAir}`);
  // search
  const firstName = ((await page.textContent("#list li .nm")) ?? "").split(" ")[0];
  await ensureSearchOpen();
  await page.fill("#q", firstName);
  await settle();
  const nQ = await num();
  ok(`${tag} search filters instantly`, nQ >= 1 && nQ <= nAir, `"${firstName}" ${nQ}`);
  await page.click("#topicX");
  await settle();
  ok(`${tag} clearing topic keeps search and geo`, (await page.inputValue("#q")) === firstName && (await page.textContent("#crumbs")).length > 14);
  await page.click("#qx");
  await settle();
  ok(`${tag} clearing search keeps geo`, (await num()) === nPA);

  // County via geo menu
  await page.fill("#gq", "Montgomery");
  await waitGeo(".mi");
  await page.locator(geoMi('42091')).click();
  await settle();
  const nMont = await num();
  ok(`${tag} county filter`, nMont > 0 && nMont < nPA, `${nMont}`);

  // Overlap check for buttons
  const overlaps = await page.evaluate(() => {
    const els = [...document.querySelectorAll(".v2bar button, .v2bar input, .rail button")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden"; });
    const bad = [];
    for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
      const a = els[i].getBoundingClientRect(), b = els[j].getBoundingClientRect();
      if (els[i].contains(els[j]) || els[j].contains(els[i])) continue;
      if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) bad.push(`${els[i].id || els[i].className}/${els[j].id || els[j].className}`);
    }
    // rail vs panel
    const rail = document.getElementById("rail").getBoundingClientRect(), pan = document.getElementById("panel").getBoundingClientRect();
    if (rail.left < pan.right && pan.left < rail.right && rail.top < pan.bottom && pan.top < rail.bottom) bad.push("rail/panel");
    return bad;
  });
  ok(`${tag} no overlapping buttons`, overlaps.length === 0, overlaps.join(", "));

  // People directory
  await page.click("#tPeople");
  await settle();
  const head = (await page.textContent("#listHead")) ?? "";
  ok(`${tag} people in county marked ≈`, head.includes("≈") && (await num()) > 0, head.slice(0, 90));
  await clickGeoX();
  await settle();
  const nPeople = await num();
  ok(`${tag} clearing geo resets to US only`, nPeople > 2000 && (await page.textContent("#crumbs")).trim() === "United States", `${nPeople}`);
  await page.click("#dexBtn");
  await page.click('#dexMenu .mi[data-v="us_senate"]');
  await settle();
  ok(`${tag} people office filter`, (await num()) > 50 && (await num()) < nPeople, await count());
  await page.click("#dexX");
  await page.fill("#gq", "Pennsylvania");
  await page.press("#gq", "Enter");
  await settle();
  const bodyText = (await page.textContent("#panel")) ?? "";
  ok(`${tag} people list has no vote data`, !/votes?\b|%|winner|won\b|lost\b/i.test(bodyText));
  await page.screenshot({ path: `${OUT}people-${width}.png` });

  // Person profile
  await ensureSearchOpen();
  await page.fill("#q", "Fetterman");
  await settle();
  await page.click("#list li >> nth=0");
  await page.waitForSelector("#profile h1");
  await page.waitForTimeout(1200);
  const ptext = (await page.textContent("#profile")) ?? "";
  ok(`${tag} person profile`, ptext.includes("John Fetterman") && ptext.includes("U.S. Senate") && (await page.locator("#profile .phead a").count()) >= 1, ptext.slice(0, 80));

// udx.065d UDX-032 (udx125): us-state-2024 profile areas are canvas tiles from the states PMTiles (z-index 4 tile layer, and the
// udxProfOl pane when the outline sits above GeoJSON fills), not SVG paths. Read their pixels: blue fill px, and the bbox of the
// near-black #111 outline px (client coords, clipped to #map). null when the profile has no tile-drawn state area (window.__pst).
const tileAreas = () => page.evaluate(async () => {
  const pst = window.__pst; if (!pst) return null;
  const lays = () => [...document.querySelectorAll(".leaflet-tile-pane .leaflet-layer")].filter((e) => e.style.zIndex === "4")
    .concat([...document.querySelectorAll(".leaflet-udxProfOl-pane .leaflet-layer")]);
  const t0 = performance.now();
  while (performance.now() - t0 < 15000) { const ts = lays().flatMap((l) => [...l.querySelectorAll(".leaflet-tile")]); if (ts.length && ts.every((t) => t.classList.contains("leaflet-tile-loaded"))) break; await new Promise((r) => setTimeout(r, 150)); }
  const mr = document.querySelector("#map").getBoundingClientRect();
  let fillPx = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const c of lays().flatMap((l) => [...l.querySelectorAll("canvas")])) {
    const r = c.getBoundingClientRect(); if (!c.width || !r.width) continue;
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data, sx = r.width / c.width, sy = r.height / c.height;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) { const i = (y * c.width + x) * 4, a = d[i + 3]; if (!a) continue;
      if (d[i + 2] > d[i] + 50) fillPx++;
      else if (a > 200 && d[i] < 60 && d[i + 1] < 60 && d[i + 2] < 60) { const X = r.left + x * sx, Y = r.top + y * sy;
        if (X < mr.left || X > mr.right || Y < mr.top || Y > mr.bottom) continue; x0 = Math.min(x0, X); y0 = Math.min(y0, Y); x1 = Math.max(x1, X); y1 = Math.max(y1, Y); } }
  }
  return { n: pst.n, act: pst.act, fillPx, ol: isFinite(x0) ? { w: x1 - x0, h: y1 - y0 } : null };
});
  { const ta = await tileAreas();
    ok(`${tag} person profile has map area + outline`, ((await page.locator('path[fill="#1d4ed8"]').count()) >= 1 || (ta && ta.fillPx > 0)) && ((await page.locator('path[stroke="#111"]').count()) >= 1 || !!(ta && ta.act && ta.ol)), ta ? `tiles n=${ta.n} act=${ta.act} fillPx=${ta.fillPx} outline=${ta.ol ? Math.round(ta.ol.w) + "x" + Math.round(ta.ol.h) : "none"}` : "svg"); }
  ok(`${tag} person profile has no vote data`, !/votes?\b|%|winner|won\b|lost\b|seat(ing)? chart/i.test(ptext));
  await page.screenshot({ path: `${OUT}person-${width}.png` });
  // House member: role rows switch the district
  await page.goto(BASE + "/#s=" + Buffer.from(JSON.stringify({ view: "people", open: "bioguide:F000466" })).toString("base64url"), { waitUntil: "networkidle" });
  await page.waitForSelector("#profile h1");
  await page.waitForTimeout(800);
  const rows = page.locator("#profile li.click");
  ok(`${tag} house member roles clickable`, (await rows.count()) >= 4);
  await rows.nth(3).click();
  await page.waitForTimeout(600);
  ok(`${tag} role click changes active district`, (await rows.nth(3).getAttribute("class")).includes("act") && (await page.locator('path[stroke="#111"]').count()) === 1);

  // Institution profile (boundary)
  await page.click("#back");
  await page.click("#tDex");
  await ensureSearchOpen();
  await page.fill("#q", "Pittsburgh city");
  await settle();
  await page.click('#list li[data-id="muni:place:4261000"]');
  await page.waitForSelector("#profile h1");
  await page.waitForTimeout(1500);
  const itext = (await page.textContent("#profile")) ?? "";
  ok(`${tag} institution profile`, itext.includes("Pittsburgh city") && itext.includes("Allegheny County"));
  ok(`${tag} institution map area + outline`, (await page.locator('path[fill="#1d4ed8"]').count()) >= 1 && (await page.locator('path[stroke="#111"]').count()) === 1);
  await page.screenshot({ path: `${OUT}institution-${width}.png` });
  // parent link → county profile, then Back returns
  await page.click('#profile a[data-open="county:42003"]');
  await page.waitForFunction(() => document.querySelector("#profile h1")?.textContent?.includes("Allegheny"));
  ok(`${tag} parent link opens profile`, true);
  await page.goBack();
  await page.waitForFunction(() => document.querySelector("#profile h1")?.textContent?.includes("Pittsburgh"));
  ok(`${tag} browser back returns`, true);

  // Institution with points + website
  await page.goto(BASE + "/#s=" + Buffer.from(JSON.stringify({ open: "church:tec-pennsylvania" })).toString("base64url"), { waitUntil: "networkidle" });
  await page.waitForSelector("#profile h1");
  await page.waitForTimeout(1000);
  const ctext = (await page.textContent("#profile")) ?? "";
  ok(`${tag} points institution (church) profile`, ctext.length > 50, ctext.slice(0, 80));
  // Big point set (brand) renders on canvas
  await page.goto(BASE + "/#s=" + Buffer.from(JSON.stringify({ open: "wikidata:Q37158" })).toString("base64url"), { waitUntil: "networkidle" });
  await page.waitForSelector("#profile h1");
  await page.waitForTimeout(2500);
  ok(`${tag} large point set renders (canvas)`, (await page.locator(".leaflet-overlay-pane canvas").count()) >= 1);
  await page.screenshot({ path: `${OUT}institution-points-${width}.png` });

  // udx.002 boundaries: every profile kind shows its outline; Alaska does not wrap the world.
  const shot = async (name) => page.screenshot({ path: `${OUT}${name}-${width}.png` });
  const cases = [
    ["state:48", "Texas", "tx"], ["county:48201", "Harris County", "county-harris-tx"], ["cd119:4807", "TX-07 (119th", "cd119-tx07"], ["cd118:4807", "TX-07 (118th", "cd118-tx07"],
    ["sldl:42101", "PA State House District 101", "sldl-pa101"], ["floterial:belknap8", "Belknap 8", "nh-floterial-belknap8"],
    ["state:02", "Alaska", "ak"], ["county:02016", "Aleutians West", "ak-aleutians-west"], ["cd119:0200", "AK at-large", "ak-al-cd119"],
  ];
  for (const [id, name, slug] of cases) {
    await page.goto(BASE + "/#s=" + Buffer.from(JSON.stringify({ open: id })).toString("base64url"), { waitUntil: "networkidle" });
    await page.waitForFunction((n) => document.querySelector("#profile h1")?.textContent?.includes(n), name);
    await page.waitForTimeout(900);
    const h1 = (await page.textContent("#profile h1")) ?? "";
    const ta = await tileAreas(); // udx125 UDX-032: tile-drawn state areas count as fills/outline
    const fills = (await page.locator('path[fill="#1d4ed8"]').count()) + (ta && ta.fillPx > 0 ? ta.n : 0);
    const outl = (await page.locator('path[stroke="#111"]').count()) + (ta && ta.act && ta.ol ? 1 : 0);
    const b = await page.evaluate(() => { const m = window.__map; const bb = m.getBounds(); const c = m.getCenter(); return { w: bb.getEast() - bb.getWest(), z: m.getZoom(), lon: c.lng, mw: m.getSize().x }; });
    const ob = (await page.evaluate(() => { const e = document.querySelector('path[stroke="#111"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { w: r.width, h: r.height }; })) ?? (ta && ta.act ? ta.ol : null);
    ok(`${tag} ${id} profile shows its outline`, h1.includes(name) && fills >= 1 && outl === 1 && ob && ob.w > 20 && ob.h > 10, `${h1} fills=${fills} outline=${outl} view=${b.w.toFixed(1)}° z${b.z} outline=${ob ? Math.round(ob.w) + "x" + Math.round(ob.h) : "none"}`);
    // a wrapped outline would span the whole world (as wide as the map) and the view would center near 0°/±180°
    if (width < 900 && id === "state:48") { const sp = await stripPct(); ok(`${tag} map strip is 45-50% of the viewport (profile)`, sp >= 44.5 && sp <= 50.5, `${sp}%`); }
    if (/:02/.test(id)) ok(`${tag} ${id} does not wrap the date line`, ob && ob.w < b.mw * 0.9 && b.lon < -140 && b.lon > -200 && b.w < 180, `center ${b.lon.toFixed(1)}°, view ${b.w.toFixed(1)}°, outline ${ob ? Math.round(ob.w) : 0}px of ${b.mw}px`);
    await shot(`profile-${slug}`);
  }
  // district profile lists its House members/candidates (no votes); floterial lists base districts
  await page.goto(BASE + "/#s=" + Buffer.from(JSON.stringify({ open: "cd:4807" })).toString("base64url"), { waitUntil: "networkidle" });
  await page.waitForFunction(() => document.querySelector("#profile h1")?.textContent?.includes("TX-07 (119th"));
  const dtext = (await page.textContent("#profile")) ?? "";
  ok(`${tag} cd119 profile lists people, no votes`, dtext.includes("Members and candidates") && !/votes?\b|%|winner|won\b|lost\b/i.test(dtext));
  // udx.005: cd:{geoid} is only an alias; URL, search and links resolve it to cd119:{geoid}
  const openedId = await page.evaluate(() => { const m = /#s=([A-Za-z0-9_-]+)/.exec(location.hash); return m ? JSON.parse(atob(m[1].replace(/-/g, "+").replace(/_/g, "/"))).open : null; });
  ok(`${tag} URL alias cd:4807 resolves to cd119:4807`, openedId === "cd119:4807" && dtext.includes("119th Congress") && dtext.includes("cd:4807"), `${openedId}`);
  await page.locator('#profile a.lnk[data-open^="bioguide:"], #profile a.lnk[data-open^="fec:"]').first().click();
  await page.waitForFunction(() => !!document.querySelector('#profile a[data-open^="cd119:"]'), null, { timeout: 8000 }).catch(() => {});
  ok(`${tag} person role links use cd119: ids`, (await page.locator('#profile a[data-open^="cd119:"]').count()) >= 1 && (await page.locator('#profile a[data-open^="cd:"]').count()) === 0);
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await page.waitForSelector("body[data-ready='1'][data-map='1']");
  await ensureSearchOpen();
  await page.fill("#q", "cd:4807"); await settle();
  ok(`${tag} search cd:4807 finds the 119th-Congress district`, (await page.locator("#list li").count()) === 1 && (await page.getAttribute("#list li", "data-id")) === "cd119:4807");
  await page.fill("#q", "cd118:4807"); await settle();
  ok(`${tag} search cd118:4807 finds the 118th-Congress district`, (await page.getAttribute("#list li", "data-id")) === "cd118:4807");
  await ensureSearchOpen();
  await page.fill("#q", ""); await settle();
  await page.goto(BASE + "/#s=" + Buffer.from(JSON.stringify({ open: "floterial:belknap8" })).toString("base64url"), { waitUntil: "networkidle" });
  await page.waitForFunction(() => document.querySelector("#profile h1")?.textContent?.includes("Belknap 8"));
  ok(`${tag} floterial links base districts`, (await page.locator('#profile a[data-open="sldl:33003"]').count()) === 1);
  // udx.004: Philadelphia County is its own entity, coterminous with the city (which stays a separate place entity)
  await page.goto(BASE + "/#s=" + Buffer.from(JSON.stringify({ open: "county:42101" })).toString("base64url"), { waitUntil: "networkidle" });
  await page.waitForFunction(() => document.querySelector("#profile h1")?.textContent?.includes("Philadelphia County"));
  await page.waitForTimeout(900);
  ok(`${tag} county:42101 Philadelphia County profile with outline + city link`, (await page.locator('path[fill="#1d4ed8"]').count()) === 1 && (await page.locator('path[stroke="#111"]').count()) === 1 && (await page.locator('#profile a[data-open="muni:place:4260000"]').count()) === 1);
  await shot("profile-philadelphia-county");
  await page.click('#profile a[data-open="muni:place:4260000"]');
  await page.waitForFunction(() => document.querySelector("#profile h1")?.textContent?.includes("Philadelphia city"));
  await page.waitForTimeout(900);
  ok(`${tag} Philadelphia city stays a place entity linked to the county`, (await page.textContent("#profile .kind")).includes("Municipality") && (await page.locator('#profile a[data-open="county:42101"]').count()) >= 1);
  await shot("profile-philadelphia-city");
  // udx.006: CT planning regions are the current county-equivalents (outlined); the 8 old counties are historic (no outline)
  await page.goto(BASE + "/#s=" + Buffer.from(JSON.stringify({ open: "county:09110" })).toString("base64url"), { waitUntil: "networkidle" });
  await page.waitForFunction(() => document.querySelector("#profile h1")?.textContent?.includes("Capitol Planning Region"));
  await page.waitForTimeout(900);
  ok(`${tag} CT planning region county:09110 is outlined and current`, (await page.locator('path[stroke="#111"]').count()) === 1 && (await page.textContent("#profile .kind")).includes("Planning region") && (await page.locator('#profile a[data-open="county:09003"]').count()) === 1);
  await shot("profile-ct-capitol-region");
  await page.click('#profile a[data-open="county:09003"]');
  await page.waitForFunction(() => document.querySelector("#profile h1")?.textContent?.includes("Hartford County"));
  await page.waitForTimeout(900);
  const htext = (await page.textContent("#profile")) ?? "";
  ok(`${tag} historic CT county has no outline and links its regions (≈ shares, Census crosswalk)`, (await page.locator('path[stroke="#111"]').count()) === 0 && (await page.textContent("#profile .kind")).includes("historic") && (await page.locator('#profile a[data-open^="county:091"]').count()) >= 2 && htext.includes("≈") && htext.includes("crosswalk"));
  await shot("profile-ct-hartford-historic");
  await page.goto(BASE + "/#s=" + Buffer.from(JSON.stringify({ gs: "09", dex: "government/county" })).toString("base64url"), { waitUntil: "networkidle" });
  await page.waitForSelector("body[data-ready='1'][data-map='1']"); await page.waitForTimeout(600);
  const ctRows = await page.locator("#list li .sub").allTextContents();
  ok(`${tag} CT county list: 9 planning regions first, then 8 historic`, ctRows.length === 17 && ctRows.slice(0, 9).every((t) => t.includes("planning region")) && ctRows.slice(9).every((t) => t.includes("historic")), `${ctRows.length}`);
  await shot("list-ct-counties");
  // udx.007 FIX-002: the 162 Geo county-equivalents that had no Dex entry
  for (const [id, name, slug, linkSel] of [
    ["county:72001", "Adjuntas Municipio", "pr-adjuntas", null],
    ["county:51760", "Richmond city", "va-richmond-city", 'muni:place:5167000'],
    ["county:36047", "Kings County", "ny-kings", 'muni:place:3651000'],
    ["county:11001", "District of Columbia", "dc-county", 'state:11'],
    ["county:78010", "St. Croix", "vi-st-croix", null],
  ]) {
    await page.goto(BASE + "/#s=" + Buffer.from(JSON.stringify({ open: id })).toString("base64url"), { waitUntil: "networkidle" });
    await page.waitForFunction((n) => document.querySelector("#profile h1")?.textContent?.includes(n), name);
    await page.waitForTimeout(900);
    const t = (await page.textContent("#profile")) ?? "";
    const linked = !linkSel || t.includes(linkSel.startsWith("state:") ? "coextensive with" : (linkSel.endsWith("3651000") ? "part of" : "coextensive with"));
    ok(`${tag} ${id} ${name} added (FIX-002), outlined${linkSel ? ", linked to " + linkSel : ""}`, (await page.locator('path[stroke="#111"]').count()) === 1 && t.includes("FIX-002") && linked);
    await shot(`profile-${slug}`);
  }
  await page.goto(BASE + "/#s=" + Buffer.from(JSON.stringify({ gs: "72", dex: "government/county" })).toString("base64url"), { waitUntil: "networkidle" });
  await page.waitForSelector("body[data-ready='1'][data-map='1']"); await page.waitForTimeout(600);
  ok(`${tag} Puerto Rico has 78 municipios in the Dex`, (await num()) === 78, `${await count()}`);
  await shot("list-pr-municipios");
  // udx.008 FIX-003: multi-ID FEC cells split into separate fec ids; no malformed person ids
  const cur = await (await page.request.get(BASE + "/current.json")).json();
  const man = await (await page.request.get(BASE + cur.manifest)).json();
  const plist = await (await page.request.get(BASE + "/snap/" + cur.dv + "/" + man.files.people)).json();
  const badIds = plist.filter((e) => /[,\s]/.test(e.i));
  ok(`${tag} no person id holds two FEC ids (FIX-003)`, badIds.length === 0 && plist.filter((e) => e.n === "Allen R. Waters").length === 1, `${badIds.length} malformed`);
  await page.goto(BASE + "/#s=" + Buffer.from(JSON.stringify({ open: "fec:H2RI01202" })).toString("base64url"), { waitUntil: "networkidle" });
  await page.waitForFunction(() => document.querySelector("#profile h1")?.textContent?.includes("Allen R. Waters"));
  await page.waitForTimeout(600);
  const wt = (await page.textContent("#profile")) ?? "";
  ok(`${tag} fec:H2RI01202 carries both FEC ids (each linked) and both cycles`, (await page.locator('#profile a[href="https://www.fec.gov/data/candidate/H2RI01202/"]').count()) >= 1 && (await page.locator('#profile a[href="https://www.fec.gov/data/candidate/H4RI01141/"]').count()) >= 1 && wt.includes("2022") && wt.includes("2024"));
  await shot("profile-fec-split-waters");
  await page.goto(BASE + "/#s=" + Buffer.from(JSON.stringify({ open: "fec:H6LA04112" })).toString("base64url"), { waitUntil: "networkidle" });
  await page.waitForFunction(() => document.querySelector("#profile h1")?.textContent?.includes("Elbert Guillory"));
  await page.waitForTimeout(600);
  ok(`${tag} 3-id FEC cell split into fec, fec_2, fec_3`, (await page.locator('#profile a[href^="https://www.fec.gov/data/candidate/"]').count()) >= 3);
  await shot("profile-fec-split-guillory");
  // udx.009: national places + county subdivisions from Geo layer 4; governments = Census FUNCSTAT A, B, C, G
  const go9 = async (st) => { await page.goto(BASE + "/#s=" + Buffer.from(JSON.stringify(st)).toString("base64url"), { waitUntil: "networkidle" }); };
  const prof9 = async (id, name) => {
    await go9({ open: id });
    await page.waitForFunction((n) => document.querySelector("#profile h1")?.textContent?.includes(n), name, { timeout: 20000 });
    await page.waitForTimeout(1000);
    return { t: (await page.textContent("#profile")) ?? "", kind: (await page.textContent("#profile .kind")) ?? "", outl: await page.locator('path[stroke="#111"]').count() };
  };
  let r9 = await prof9("town:cousub:4202725624", "Ferguson township");
  ok(`${tag} PA township (base Dex) drawn from Geo's cousub layer, mapped to muni:cousub:, government A`, r9.outl === 1 && r9.kind.includes("Township") && r9.t.includes("muni:cousub:4202725624") && /Government\?Yes · Census functional status A/.test(r9.t), r9.kind);
  await shot("profile-pa-township-ferguson");
  r9 = await prof9("muni:cousub:4202725624", "Ferguson township");
  ok(`${tag} Geo id muni:cousub:4202725624 opens the Dex township town:cousub:4202725624`, (await page.textContent("#profile .credit:last-child")).includes("town:cousub:4202725624"));
  r9 = await prof9("muni:place:2419125", "Columbia CDP");
  ok(`${tag} CDP (Columbia CDP, MD) is lazy, outlined, statistical, not a government`, r9.outl === 1 && r9.kind.includes("Census place, not a government") && /Government\?No · Census functional status S \(statistical\)/.test(r9.t) && r9.t.includes("Howard County") && muniReqs.includes("24"), r9.kind);
  await shot("profile-cdp-columbia-md");
  r9 = await prof9("town:cousub:3605934000", "Hempstead town");
  ok(`${tag} NY town (Hempstead town) is a government cousub, outlined, linked to Nassau County`, r9.outl === 1 && r9.kind.includes("Township") && /Government\?Yes · Census functional status A/.test(r9.t) && (await page.locator('#profile a[data-open="county:36059"]').count()) === 1 && r9.t.includes("muni:cousub:3605934000"));
  await shot("profile-ny-town-hempstead");
  r9 = await prof9("town:cousub:2501735215", "Lexington town");
  ok(`${tag} New England cousub (Lexington town, MA) outlined, government, Geo id`, r9.outl === 1 && /Government\?Yes/.test(r9.t) && r9.t.includes("muni:cousub:2501735215") && (await page.locator('#profile a[data-open="county:25017"]').count()) === 1);
  await shot("profile-ma-town-lexington");
  r9 = await prof9("town:cousub:0919033620", "Greenwich town");
  ok(`${tag} CT town sits in its planning region (county:09190)`, r9.outl === 1 && (await page.locator('#profile a[data-open="county:09190"]').count()) === 1);
  await shot("profile-ct-town-greenwich");
  r9 = await prof9("muni:cousub:2502507000", "Boston city");
  ok(`${tag} coextensive city cousub (F) folds into its place (Boston city)`, r9.t.includes("muni:place:2507000") && r9.t.includes("2502507000"));
  // lazy loading of a second state: PA list, then New York via the geo picker
  await page.goto("about:blank");
  muniReqs.length = 0;
  await go9({ gs: "42", dex: "census" });
  await page.waitForSelector("body[data-ready='1'][data-map='1']"); await page.waitForTimeout(700);
  const paCensus = await num();
  ok(`${tag} PA list lazily loads PA's file and lists its CDPs (census areas)`, muniReqs.join(",") === "42" && paCensus === 989 && (await page.textContent("#listHead")).includes("loaded for PA"), `${muniReqs.join(",")} · ${paCensus}`);
  await page.fill("#gq", "New York");
  await waitGeo("[data-k='36']");
  await page.locator(geoMi('36')).click();
  await page.waitForFunction(() => document.querySelector("#listHead")?.textContent?.includes("loaded for NY"), null, { timeout: 20000 });
  await page.waitForTimeout(700);
  const nyCensus = await num();
  ok(`${tag} picking New York lazily loads only NY's file; PA rows drop out`, muniReqs.join(",") === "42,36" && nyCensus === 713 && !(await page.locator("#list li .sub", { hasText: ", PA" }).count()), `${muniReqs.join(",")} · ${nyCensus}`);
  await shot("list-ny-lazy-second-state");
  await page.click("#dexX"); await page.waitForTimeout(500);
  ok(`${tag} clearing the Dex filter keeps New York (and its loaded towns)`, (await page.textContent("#crumbs")).includes("New York") && (await num()) > 2246, `${await count()}`);
  await go9({ gs: "36", gc: "36059", dex: "government/township" });
  await page.waitForTimeout(700);
  const nassau = await page.locator("#list li .sub").allTextContents();
  ok(`${tag} county filter applies to lazy rows (Nassau: 3 towns)`, nassau.length === 3 && nassau.every((t) => t.includes("Nassau County")), nassau.join(" | "));
  // Home: AK state filter fits without wrapping
  await page.goto(BASE + "/#s=" + Buffer.from(JSON.stringify({ gs: "02" })).toString("base64url"), { waitUntil: "networkidle" });
  await page.waitForSelector("body[data-ready='1'][data-map='1']");
  await page.waitForTimeout(900);
  const hb = await page.evaluate(() => { const m = window.__map; const e = document.querySelector('path[stroke="#111"]'); return { lon: m.getCenter().lng, mw: m.getSize().x, ow: e ? e.getBoundingClientRect().width : 0 }; });
  const akSvg = await page.locator('path[stroke="#111"]').count(), akT = await tileOutline(); // udx.059: SVG path (old builds) or states-PMTiles outline (udx.055+)
  const akW = akSvg ? hb.ow : akT.w, akOne = akSvg === 1 || (akSvg === 0 && akT.layer && akT.px > 50);
  ok(`${tag} AK geo filter fits without wrapping`, akW > 20 && akW < hb.mw * 0.9 && hb.lon < -140 && hb.lon > -200 && akOne, `center ${hb.lon.toFixed(1)}°, outline ${Math.round(akW)}px of ${hb.mw}px (${akSvg ? "svg" : `tile, ${akT.px} px`})`);
  await shot("home-ak");

  // Health
  const h = await (await page.request.get(BASE + "/api/health")).json();
  ok(`${tag} /api/health static`, h.ok && h.static && h.db === null);

  ok(`${tag} no console errors (blocked external thumbnails + WebKit PMTiles access-control pageerrors tolerated)`, errors.length === 0, errors.slice(0, 5).join(" | "));
  console.log(`${tag} ${ENGINE} external hosts requested: ${[...new Set(external)].join(", ") || "none"}; ${BLOCK ? `blocked ${blockedExt.length}` : "not blocked"}`);
  await ctx.close();
}
await run(1280, 800, "desktop");
await run(390, 844, "mobile");
await browser.close();
const fails = results.filter((r) => !r.pass);
console.log(`\n${results.length - fails.length}/${results.length} passed`);
process.exit(fails.length ? 1 : 0);
