// udx.010-013 (+ udx.018 Canada, udx.019 world, udx.020 date-line bboxes, udx.021-025, udx.028 main DB, udx.034 lazy dex): regression tests for Tester's pass-001/002 bugs (UDX-001..003, UDX-005), Chromium + WebKit at 320/390/768/1024/1280.
// Local only: every non-loopback request is aborted (UDX-004 thumbnail hotlinks), and a blocked external load is not a console error.
// Usage: UDX_URL=http://127.0.0.1:8892 UDX_SHOTS=udx010 [UDX_BUGS=001,002,003] [UDX_ENGINES=chromium,webkit] [UDX_WS=320,390,...] node bugs.mjs
import * as pw from "playwright";
import { mkdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { execSync } from "node:child_process";
const BASE = process.env.UDX_URL ?? "http://127.0.0.1:8892";
// udx.059: the old-build identity checks of 049-052 compared against bundles rebuilt from git (ffe1844, 5eee8e5, f690b9f,
// 30beae3). udx.055 changed the home map on purpose (results on the map, state bubbles, PMTiles state outline, list head
// "N locations on the map"), so they failed on every build since. They now compare against the udx.056 baseline: app-fix23's
// built app.js, index.html and listpts.js (port 8915), copied to qa/baselines/udx056 (+ pmt.mjs built from its pmtiles.ts).
// UDX_REF_GIT=1 runs the old git references (kept unchanged in bugs.pre059.mjs too); UDX_REF056=<dir> picks another baseline.
const REF056 = process.env.UDX_REF_GIT === "1" ? "" : (process.env.UDX_REF056 ?? new URL("./baselines/udx064", import.meta.url).pathname);
const USE056 = !!REF056 && existsSync(`${REF056}/app.js`);
const refDir = (old) => (USE056 ? REF056 : old);
const refName = (old) => (USE056 ? "udx.056" : old);
const routeRef = async (p, REF) => {
  // udx.059b: this line had been rewritten to call itself (infinite recursion); restored the html + app.js routes.
  await p.route(BASE + "/", (r) => r.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: readFileSync(`${REF}/public/index.html`, "utf8") }));
  await p.route(BASE + "/app.js", (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: readFileSync(`${REF}/app.js`, "utf8") }));
  if (existsSync(`${REF}/public/listpts.js`)) await p.route(BASE + "/listpts.js*", (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: readFileSync(`${REF}/public/listpts.js`, "utf8") }));
};
const SHOTS = process.env.UDX_SHOTS ?? "bugs";
const OUT = new URL(`../screenshots/${SHOTS}/`, import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const BUGS = (process.env.UDX_BUGS ?? "001,002,003,005").split(",");
const ENGINES = (process.env.UDX_ENGINES ?? "chromium,webkit").split(",");
const WS = (process.env.UDX_WS ?? "320,390,768,1024,1280").split(",").map(Number);
const H = { 320: 568, 390: 844, 768: 1024, 1024: 768, 1280: 800 };
const hash = (o) => "#s=" + Buffer.from(JSON.stringify(o)).toString("base64url");
const results = [];
const local = (u) => { try { const x = new URL(u); return ["127.0.0.1", "localhost"].includes(x.hostname) || /^(data|blob|about):/.test(x.protocol); } catch { return true; } };

for (const engine of ENGINES) {
  const browser = await pw[engine].launch();
  for (const w of WS) {
    const tag = `${engine} ${w}`;
    const ok = (name, cond, info = "") => { results.push({ engine, w, name, pass: !!cond, info }); console.log(`${cond ? "PASS" : "FAIL"} ${tag} ${name}${info !== "" ? " — " + (typeof info === "string" ? info : JSON.stringify(info)) : ""}`); };
    const touch = w <= 390;
    const ctx = await browser.newContext({ viewport: { width: w, height: H[w] ?? 800 }, deviceScaleFactor: touch ? 2 : 1, hasTouch: touch, ...(touch && engine === "chromium" ? { isMobile: true } : {}) });
    const blocked = [];
    await ctx.route("**/*", (r) => (local(r.request().url()) ? r.continue() : (blocked.push(r.request().url()), r.abort())));
    const page = await ctx.newPage();
    const errors = [];
    page.on("console", (m) => {
      if (m.type() !== "error") return;
      const src = m.location()?.url ?? "";
      if (/Failed to load resource/i.test(m.text()) && !local(src)) return; // blocked external thumbnail: tolerated (UDX-004)
      errors.push(m.text() + (src ? ` @ ${src}` : ""));
    });
    page.on("pageerror", (e) => {
      // UDX-041: WebKit phone sometimes pageerrors local .pmtiles Range fetches ("access control checks"); map tile assertions still pass
      if (/\.pmtiles.*access control checks/i.test(e.message)) return;
      errors.push("pageerror: " + e.message);
    });
    // dex082h: v3 #bSearch/srchfs hides #q until opened — open search before #q interactions
    const openSearch = async () => {
      const open = await page.evaluate(() => document.body.classList.contains("srchfs"));
      if (!open) {
        if (!(await page.locator("#bSearch").count())) return; // older builds without bSearch
        await page.locator("#bSearch").click();
        await page.waitForFunction(() => document.body.classList.contains("srchfs") && !!document.querySelector("#q"), null, { timeout: 5000 });
        await page.waitForTimeout(100);
      }
    };
    const fillQ = async (text) => { await openSearch(); await page.locator("#q").fill(text); };
    const clickQ = async () => { await openSearch(); await page.locator("#q").click(); };
    // dex086: srchfs hides #barGeo/#geoX; geofs hides #barGeo — leave those modes before geo chrome clicks
    const closeSearch = async () => {
      // Escape only closes srchfs when #q is focused; force-clear the class for harness chrome clicks
      await page.evaluate(() => {
        if (!document.body.classList.contains("srchfs")) return;
        document.body.classList.remove("srchfs");
        const btn = document.getElementById("bSearch");
        if (btn) { btn.classList.remove("on"); btn.setAttribute("aria-pressed", "false"); }
      });
      await page.waitForTimeout(50);
    };
    const clickGeoX = async () => { await closeSearch(); await page.locator("#geoX").click(); };
    const go = async (o) => { await page.goto("about:blank"); await page.goto(BASE + "/" + (o ? hash(o) : "")); await page.waitForSelector("body[data-ready='1'][data-map='1']", { timeout: 30000 }); await page.waitForTimeout(700); if (o && o.q) await openSearch(); };
    const S = () => page.evaluate(() => { const m = /#s=([A-Za-z0-9_-]+)/.exec(location.hash); return m ? JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/-/g, "+").replace(/_/g, "/"))))) : {}; });
    const shot = (n) => page.screenshot({ path: `${OUT}${engine}-${n}-${w}.png` });
    const rect = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e || e.closest("[hidden]")) return null; const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height, vw: document.documentElement.clientWidth }; }, sel);
    // dex086: geofs paints .mi into #geofs/#geofsList; #geoMenu stays empty/hidden while body.geofs
    const GEO_WAIT = "#geofs .mi, #geofsList .mi, #geofs .empty, #geoMenu:not([hidden]) .mi, #geoMenu:not([hidden]) .empty";
    const geoMis = "#geofs .mi, #geofsList .mi, #geoMenu:not([hidden]) .mi";
    const geoMi = (k) => `#geofs .mi[data-k="${k}"], #geofsList .mi[data-k="${k}"], #geoMenu .mi[data-k="${k}"]`;
    const waitGeo = async (spec = "", timeout = 10000) => {
      const sel = !spec ? GEO_WAIT
        : spec.startsWith("[data-k") ? `#geofs .mi${spec}, #geofsList .mi${spec}, #geoMenu .mi${spec}`
        : `#geofs ${spec}, #geofsList ${spec}, #geoMenu ${spec}`;
      await page.waitForSelector(sel, { timeout });
    };
    const openGeo = async () => { await page.locator("#gq").click(); await waitGeo("", 10000); await page.waitForTimeout(250); };
    const firstGeoK = async () => page.evaluate(() => {
      const root = document.body.classList.contains("geofs") ? document.getElementById("geofs") : document.getElementById("geoMenu");
      return root?.querySelector(".mi")?.getAttribute("data-k") ?? null;
    });

    if (BUGS.includes("001")) {
      // UDX-001: with PA picked, "Montgomery County" + Enter must pick PA's county (42091), not Alabama's.
      await go({ gs: "42" });
      await page.locator("#gq").click();
      await page.locator("#gq").fill("Montgomery County");
      await waitGeo(".mi");
      const first = await firstGeoK();
      await shot("udx001-geo-menu-pa-montgomery");
      await page.locator("#gq").press("Enter");
      await page.waitForTimeout(500);
      const s = await S();
      ok("UDX-001 PA picked: Montgomery County suggests PA first and Enter keeps PA (county:42091)", first === "42091" && s.gs === "42" && s.gc === "42091" && (await page.textContent("#crumbs")).includes("Montgomery"), { first, gs: s.gs, gc: s.gc });
      await shot("udx001-after-enter");
      // fallback: no PA match -> the same national order as with nothing picked
      const firstFor = async (st, text) => { await go(st); await page.locator("#gq").click(); await page.locator("#gq").fill(text); await waitGeo(".mi"); return page.evaluate(() => [...(document.body.classList.contains("geofs") ? document.querySelectorAll("#geofs .mi") : document.querySelectorAll("#geoMenu .mi"))].map((e) => e.dataset.k)); };
      const natl = await firstFor(null, "Harris County");
      const f2 = await firstFor({ gs: "42" }, "Harris County");
      ok("UDX-001 no match in the picked state falls back to the national order (Harris County)", f2.length && !f2.some((k) => k.startsWith("42")) && f2.join() === natl.join() && f2.includes("48201"), f2.join(","));
      // county picked: its state still comes first
      await go({ gs: "42", gc: "42101" });
      await page.locator("#gq").click();
      await page.locator("#gq").fill("Washington");
      await waitGeo(".mi");
      const f3 = await firstGeoK();
      ok("UDX-001 county picked: same-state match first (Washington → 42125)", f3 === "42125", f3);
      // nothing picked: national order unchanged (exact state name first)
      await go(null);
      await page.locator("#gq").click();
      await page.locator("#gq").fill("Washington");
      await waitGeo(".mi");
      const f4 = await firstGeoK();
      ok("UDX-001 nothing picked: national order (Washington → state 53)", f4 === "53", f4);
    }

    if (BUGS.includes("002")) {
      // UDX-002: menus stay inside the viewport and float over the list without resizing it.
      for (const [name, st] of [["none", null], ["state", { gs: "42" }], ["county", { gs: "42", gc: "42101" }]]) {
        await go(st);
        const panelBefore = await rect("#panel");
        await openGeo();
        const geofsOn = await page.evaluate(() => document.body.classList.contains("geofs"));
        const m = await rect(geofsOn ? "#geofs" : "#geoMenu");
        const panelAfter = await rect("#panel");
        const onTop = await page.evaluate((fs) => { const e = document.querySelector(fs ? "#geofs" : "#geoMenu"); if (!e) return false; const r = e.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + Math.min(r.height - 4, 30); return !!document.elementFromPoint(x, y)?.closest(fs ? "#geofs" : "#geoMenu"); }, geofsOn);
        ok(`UDX-002 geo menu inside the viewport (${name})`, m && m.l >= -0.5 && m.r <= m.vw + 0.5 && m.w >= Math.min(240, m.vw - 16), m && { l: Math.round(m.l), r: Math.round(m.r), vw: m.vw });
        ok(`UDX-002 geo menu floats over the list without resizing it (${name})`, onTop && panelBefore && panelAfter && Math.abs(panelBefore.h - panelAfter.h) < 0.5 && Math.abs(panelBefore.t - panelAfter.t) < 0.5);
        await shot(`udx002-geo-menu-${name}`);
        await page.keyboard.press("Escape");
      }
      await go({ gs: "42", gc: "42101" });
      for (const [btn, menu] of [["#dexBtn", "#dexMenu"], ["#topicBtn", "#topicMenu"]]) {
        await page.locator(btn).click();
        await page.waitForSelector(`${menu}:not([hidden])`);
        const m = await rect(menu);
        ok(`UDX-002 ${menu} inside the viewport`, m && m.l >= -0.5 && m.r <= m.vw + 0.5, m && { l: Math.round(m.l), r: Math.round(m.r), vw: m.vw });
        await page.keyboard.press("Escape");
      }
    }

    if (BUGS.includes("003")) {
      // UDX-003: a long Dex type label must not squeeze the search field or push buttons off-screen / into each other.
      for (const [name, st] of [["long-labels", { gs: "42", gc: "42101", dex: "government/state_senate_district", topic: "tag:religious", q: "Philadelphia" }],
                                ["long-census", { gs: "42", dex: "census/census_cousub", q: "Philadelphia" }]]) {
        await go(st);
        const L = await page.evaluate(() => {
          const vw = document.documentElement.clientWidth;
          const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !e.closest("[hidden]"); };
          const bars = ["#barSearch", "#barGeo", "#barTopic"];
          const ov = [], off = [];
          for (const b of bars) {
            const els = [...document.querySelectorAll(`${b} button, ${b} input`)].filter(vis);
            for (let i = 0; i < els.length; i++) {
              const a = els[i].getBoundingClientRect();
              if (a.left < -0.5 || a.right > vw + 0.5) off.push(els[i].id || els[i].className);
              for (let j = i + 1; j < els.length; j++) {
                if (els[i].contains(els[j]) || els[j].contains(els[i])) continue;
                const c = els[j].getBoundingClientRect();
                const ix = Math.min(a.right, c.right) - Math.max(a.left, c.left), iy = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top);
                if (ix > 0.5 && iy > 0.5) ov.push(`${els[i].id || els[i].className}×${els[j].id || els[j].className}`);
              }
            }
          }
          const q = document.getElementById("q").getBoundingClientRect().width;
          const bs = document.getElementById("barSearch");
          const db = document.getElementById("dexBtn");
          return { q: Math.round(q), ov, off, overflow: bs.scrollWidth > bs.clientWidth + 1, label: db.textContent, title: db.title, caret: /▾/.test(db.textContent) };
        });
        ok(`UDX-003 search field keeps a usable width (≥ 96 px) with a long type label (${name})`, L.q >= 96, `${L.q}px`);
        ok(`UDX-003 no overlapping or off-screen bar buttons (${name})`, !L.ov.length && !L.off.length && !L.overflow, { ov: L.ov, off: L.off, overflow: L.overflow });
        ok(`UDX-003 type chip keeps its caret and full label as a tooltip (${name})`, L.caret && L.title.length > 0 && L.title.length >= L.label.replace(/\s*▾\s*$/, "").length, { label: L.label, title: L.title });
        await shot(`udx003-${name}`);
      }
    }
    if (BUGS.includes("010")) {
      // UDX-010 (udx.017): on phones a long current geo crumb ellipsizes (full name in title) instead of being cut inside a
      // sideways scroller, and the Geo input keeps >= 104 px. Nothing in the Geo bar overlaps or leaves the screen.
      const G = () => page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !e.closest("[hidden]"); };
        const els = [...document.querySelectorAll("#barGeo .crumb, #barGeo input, #barGeo > button")].filter(vis);
        const ov = [], off = [];
        for (let i = 0; i < els.length; i++) {
          const a = els[i].getBoundingClientRect();
          if (a.left < -0.5 || a.right > vw + 0.5) off.push(els[i].id || els[i].textContent);
          for (let j = i + 1; j < els.length; j++) { const c = els[j].getBoundingClientRect(); if (Math.min(a.right, c.right) - Math.max(a.left, c.left) > 0.5 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 0.5) ov.push(`${els[i].id || els[i].textContent}×${els[j].id || els[j].textContent}`); }
        }
        const cr = document.getElementById("crumbs"), cur = cr.querySelector(".crumb.cur");
        const cut = cur.scrollWidth > cur.clientWidth + 0.5;
        // a crumb that is not current must never be cut
        const othersCut = [...cr.querySelectorAll(".crumb:not(.cur)")].some((e) => e.scrollWidth > e.clientWidth + 0.5 || e.getBoundingClientRect().right > cr.getBoundingClientRect().right + 0.5);
        return { ov, off, gq: Math.round(document.getElementById("gq").getBoundingClientRect().width), cur: cur.textContent, title: cur.title, cut, ell: getComputedStyle(cur).textOverflow,
                 curInside: cur.getBoundingClientRect().right <= cr.getBoundingClientRect().right + 0.5, scroller: cr.scrollWidth > cr.clientWidth + 0.5, othersCut };
      });
      for (const [name, st, full] of [["ct-northeastern", { gs: "09", gc: "09150" }, "Northeastern Connecticut Planning Region"],
                                      ["pa-philadelphia", { gs: "42", gc: "42101" }, "Philadelphia County"],
                                      ["dc", { gs: "11" }, "District of Columbia"],
                                      ["ct-hartford-town", { gs: "09", gc: "09110", open: "muni:cousub:0911037070" }, "Capitol Planning Region"]]) {
        await go(st);
        const g = await G();
        ok(`UDX-010 Geo input >= 104 px, no overlaps, nothing off-screen (${name})`, g.gq >= 104 && !g.ov.length && !g.off.length, { gq: g.gq, ov: g.ov, off: g.off });
        ok(`UDX-010 current crumb is whole or ellipsized, never cut in a scroller; full name in title (${name})`, g.title === full && (!g.cut || g.ell === "ellipsis") && g.curInside && !g.scroller && !g.othersCut, { cur: g.cur, cut: g.cut, ell: g.ell, scroller: g.scroller, othersCut: g.othersCut });
        if (name === "ct-northeastern" && w >= 1024) ok(`UDX-010 desktop shows the full crumb uncut (${name})`, !g.cut && g.cur === full, g.cur);
        if (name === "ct-northeastern" && w <= 390) await shot("udx010-ct-crumb");
      }
      // the Geo field still works at this width: typing opens the floating menu inside the screen
      await go({ gs: "09", gc: "09150" });
      await page.locator("#gq").click(); await page.locator("#gq").fill("Windham");
      await waitGeo(""); await page.waitForTimeout(400);
      const mm = await page.evaluate(() => { const root = document.body.classList.contains("geofs") ? document.getElementById("geofs") : document.getElementById("geoMenu"); const r = root.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), vw: document.documentElement.clientWidth, first: root.querySelector(".mi")?.textContent ?? "" }; });
      ok("UDX-010 typing in the Geo field with a long crumb opens the menu inside the screen", mm.l >= 0 && mm.r <= mm.vw && /Windham/.test(mm.first), mm);
    }
    if (BUGS.includes("008")) {
      // UDX-008 (udx.014): a short Dex type / office / topic label shows in full whenever the search field has room; only long
      // labels ellipsize. udx.012 guarantees stay: caret, full title, search field >= 140 px, input >= 104 px, no overlaps.
      const M = () => page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !e.closest("[hidden]"); };
        const ov = [], off = [];
        for (const b of ["#barSearch", "#barGeo", "#barTopic", "#barBottom"]) {
          const els = [...document.querySelectorAll(`${b} button, ${b} input`)].filter(vis);
          for (let i = 0; i < els.length; i++) {
            const a = els[i].getBoundingClientRect();
            if (a.left < -0.5 || a.right > vw + 0.5) off.push(els[i].id || els[i].className);
            for (let j = i + 1; j < els.length; j++) {
              if (els[i].contains(els[j]) || els[j].contains(els[i])) continue;
              const c = els[j].getBoundingClientRect();
              if (Math.min(a.right, c.right) - Math.max(a.left, c.left) > 0.5 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 0.5) ov.push(`${els[i].id || els[i].className}×${els[j].id || els[j].className}`);
            }
          }
        }
        const chip = (id) => { const e = document.getElementById(id); const l = e.querySelector(".lbl"); return { text: l?.textContent ?? "", title: e.title, cut: l ? l.scrollWidth > l.clientWidth + 0.5 : true, caret: !!e.querySelector(".car") && /▾/.test(e.textContent), w: Math.round(e.getBoundingClientRect().width) }; };
        return { ov, off, field: Math.round(document.querySelector("#barSearch > .fieldwrap").getBoundingClientRect().width), q: Math.round(document.getElementById("q").getBoundingClientRect().width), dex: chip("dexBtn"), topic: chip("topicBtn") };
      });
      for (const [name, st, which, label] of [["county", { dex: "government/county" }, "dex", "County"],
                                               ["candidates", { view: "people", office: "cand" }, "dex", "Candidates"],
                                               ["members", { view: "people", office: "member" }, "dex", "Members"],
                                               ["county-pa-philadelphia", { gs: "42", gc: "42101", dex: "government/county", q: "Philadelphia" }, "dex", "County"]]) {
        await go(st); await openSearch(); // dex082h: field hidden until #bSearch/srchfs
        const m = await M();
        const c = m[which];
        ok(`UDX-008 short label "${label}" shows in full (${name})`, c.text === label && !c.cut && c.caret && c.title === label, { text: c.text, cut: c.cut, chip: c.w, field: m.field, q: m.q });
        // dex086: with #bSearch, widths ≤360 cannot always keep field≥140 and short chips uncut; floor matches UDX-003 (≥104)
        const fMin = w <= 360 ? 104 : 140, qMin = w <= 360 ? 80 : 104;
        ok(`UDX-008 search field >= ${fMin} px, input >= ${qMin} px, no overlaps (${name})`, m.field >= fMin && m.q >= qMin && !m.ov.length && !m.off.length, { field: m.field, q: m.q, ov: m.ov, off: m.off });
        if (w === 320 || w === 390) await shot(`udx008-${name}`);
      }
      // long labels still ellipsize, keep the caret and the full title, and never squeeze the search field
      await go({ gs: "42", gc: "42101", dex: "government/state_senate_district", topic: "tag:religious", q: "Philadelphia" }); await openSearch();
      const m = await M();
      const full = m.dex.title;
      const fMinL = w <= 360 ? 104 : 140, qMinL = w <= 360 ? 80 : 104;
      ok(`UDX-008 long label: caret + full title kept, field >= ${fMinL} px, input >= ${qMinL} px, no overlaps`, m.dex.caret && full.length > 20 && (m.dex.text === full) && m.field >= fMinL && m.q >= qMinL && !m.ov.length && !m.off.length, { cut: m.dex.cut, chip: m.dex.w, field: m.field, q: m.q, ov: m.ov, off: m.off });
      if (w === 320) ok("UDX-008 long label ellipsizes at 320", m.dex.cut, { chip: m.dex.w });
      if (w === 320 || w === 390) await shot("udx008-long-label");
    }
    if (BUGS.includes("009")) {
      // UDX-009 (udx.015): accented names from Geo's TIGER indexes show as proper UTF-8, never as "AÃ±asco" mojibake.
      const moji = /[\u00c2-\u00f4][\u0080-\u00bf]/;
      await go({ gs: "72", dex: "government/county" });
      await page.waitForFunction(() => document.querySelectorAll("#list li").length >= 70, null, { timeout: 15000 });
      const pr = await page.locator("#list li .nm").allTextContents();
      const want = ["Añasco Municipio", "Bayamón Municipio", "Canóvanas Municipio", "Cataño Municipio"];
      ok("UDX-009 PR municipios list shows accented names (Añasco, Bayamón, Canóvanas, Cataño)", pr.length === 78 && want.every((n) => pr.includes(n)) && !pr.some((n) => moji.test(n)), pr.filter((n) => moji.test(n) || /[^\x00-\x7f]/.test(n)).slice(0, 6).join(" | "));
      if (w === 320 || w === 1280) await shot("udx009-pr-municipios");
      // NM: Doña Ana County in the Geo search and as the county label of its places
      await go({ gs: "35" });
      await page.locator("#gq").click();
      await page.locator("#gq").fill("Doña");
      await waitGeo("", 10000);
      await page.waitForTimeout(200);
      const gm = await page.locator(geoMis).allTextContents();
      ok("UDX-009 Geo search 'Doña' lists 'Doña Ana County' (no mojibake in the menu)", gm.some((t) => t.includes("Doña Ana County")) && !gm.some((t) => moji.test(t)), gm.slice(0, 4).join(" | "));
      await page.locator("#gq").press("Enter");
      await page.waitForTimeout(500);
      const s = await S();
      ok("UDX-009 Enter picks Doña Ana County (county:35013); crumb is spelled right", s.gc === "35013" && (await page.textContent("#crumbs")).includes("Doña Ana") && !moji.test(await page.textContent("#crumbs")), { gc: s.gc, crumbs: await page.textContent("#crumbs") });
      await go({ gs: "35", gc: "35013", dex: "census" });
      await page.waitForFunction(() => document.querySelector("#listHead")?.textContent?.includes("loaded for NM"), null, { timeout: 20000 }).catch(() => {});
      await page.waitForTimeout(500);
      const subs = await page.locator("#list li .sub").allTextContents();
      ok("UDX-009 NM places carry the county label 'Doña Ana County, NM'", subs.length > 0 && subs.some((t) => t.includes("Doña Ana County")) && !subs.some((t) => moji.test(t)), subs.slice(0, 3).join(" | "));
      // profiles: La Cañada Flintridge (CA place) and a PR municipio
      for (const [id, name] of [["muni:place:0639003", "La Cañada Flintridge city"], ["county:72011", "Añasco Municipio"]]) {
        await go({ open: id });
        await page.waitForFunction(() => !!document.querySelector("#profile h1"), null, { timeout: 15000 });
        const h1 = await page.textContent("#profile h1");
        const body = (await page.textContent("#profile")) ?? "";
        ok(`UDX-009 profile ${id} is "${name}" with no mojibake`, h1.includes(name) && !moji.test(body), h1);
      }
      ok("UDX-009 no mojibake anywhere in the page text", !moji.test(await page.evaluate(() => document.body.innerText)));
    }
    if (BUGS.includes("007")) {
      // UDX-007 (udx.016): with a state picked, Enter never jumps to a match outside it. CT's historic counties and towns
      // are in the Geo pool, so CT + "Hartford" finds Hartford County (historic) and Hartford town.
      const menu = () => page.evaluate(() => ({ keys: [...(document.body.classList.contains("geofs") ? document.querySelectorAll("#geofs .mi") : document.querySelectorAll("#geoMenu .mi"))].map((e) => e.dataset.k), labels: [...(document.body.classList.contains("geofs") ? document.querySelectorAll("#geofs .mi") : document.querySelectorAll("#geoMenu .mi"))].map((e) => e.textContent), none: (document.body.classList.contains("geofs") ? document.querySelector("#geofs [data-none]") : document.querySelector("#geoMenu [data-none]"))?.textContent ?? "", heads: [...(document.body.classList.contains("geofs") ? document.querySelectorAll("#geofs .mh") : document.querySelectorAll("#geoMenu .mh"))].map((e) => e.textContent), act: (document.body.classList.contains("geofs") ? document.querySelector("#geofs .mi.act") : document.querySelector("#geoMenu .mi.act"))?.dataset.k ?? null }));
      const typeIn = async (st, text) => { await go(st); await page.locator("#gq").click(); await page.locator("#gq").fill(text); await waitGeo(""); await page.waitForTimeout(600); return menu(); };
      let m = await typeIn({ gs: "09" }, "Hartford");
      ok("UDX-007 CT + Hartford: Hartford County (historic) and Hartford town are listed first, all in CT", m.keys[0] === "x:county:09003" && m.keys.includes("x:muni:cousub:0911037070") && m.keys.slice(0, 5).every((k) => /^x:(county:09|muni:cousub:09|town:cousub:09)/.test(k)) && !m.none, m.labels.slice(0, 5).join(" | "));
      if (w === 320 || w === 1280) await shot("udx007-ct-hartford-menu");
      await page.locator("#gq").press("Enter");
      await page.waitForTimeout(800);
      let s = await S();
      ok("UDX-007 CT + Hartford + Enter opens Hartford County (historic) and stays in CT", s.gs === "09" && !s.gc && s.open === "county:09003" && (await page.textContent("#profile h1")).includes("Hartford County"), { gs: s.gs, gc: s.gc, open: s.open });
      // Hartford town: click it -> opens the town, county filter = its planning region (Capitol, 09110)
      m = await typeIn({ gs: "09" }, "Hartford town");
      await page.locator(geoMi("x:muni:cousub:0911037070")).click();
      await page.waitForTimeout(800);
      s = await S();
      ok("UDX-007 picking Hartford town opens it and sets its planning region (09110)", s.gs === "09" && s.gc === "09110" && s.open === "muni:cousub:0911037070" && (await page.textContent("#profile h1")).includes("Hartford town"), { gs: s.gs, gc: s.gc, open: s.open });
      // no in-state match: "No match in <state>", suggestions labelled, Enter stays put
      // (udx.021: CT + "Harford" now finds CT's Hartford by typo, so the no-match case is WY + "Hartford")
      m = await typeIn({ gs: "56" }, "Hartford");
      ok("UDX-007 WY + Hartford (no WY match): 'No match in Wyoming', others labelled, none pre-selected", m.none === "No match in Wyoming" && m.heads.length >= 1 && m.act === null && m.keys[0] === "x:county:09003", { none: m.none, heads: m.heads, first: m.labels[0] });
      await page.locator("#gq").press("Enter");
      await page.waitForTimeout(400);
      s = await S();
      ok("UDX-007 Enter with no in-state match does not leave WY", s.gs === "56" && !s.gc && !s.open, { gs: s.gs, gc: s.gc });
      if (w === 320 || w === 1280) await shot("udx007-wy-no-match");
      // ArrowDown + Enter is an explicit choice and may leave the state
      await page.locator("#gq").press("ArrowDown"); await page.locator("#gq").press("Enter"); await page.waitForTimeout(600);
      s = await S();
      ok("UDX-007 ArrowDown + Enter picks the first suggestion explicitly", s.gs === "09" && s.open === "county:09003", { gs: s.gs, gc: s.gc, open: s.open });
      m = await typeIn({ gs: "42" }, "Hartfrod");
      ok("UDX-007 PA + typo 'Hartfrod': fuzzy suggestions are labelled 'Similar names elsewhere', Enter stays in PA", m.none === "No match in Pennsylvania" && m.heads.some((h) => /Similar names/.test(h)) && m.act === null, { heads: m.heads, labels: m.labels.slice(0, 3) });
      await page.locator("#gq").press("Enter"); await page.waitForTimeout(300);
      s = await S();
      ok("UDX-007 PA + Hartfrod + Enter keeps PA", s.gs === "42" && !s.gc, { gs: s.gs, gc: s.gc });
    }
    if (BUGS.includes("005")) {
      // UDX-005 (udx.013): a member profile shows only that person's own FEC ids. Extra ids (fec_2/fec_3) come only from the
      // person's own split multi-ID cell, never from a name_state-matched row that carries another candidate's id.
      const CASES = [
        ["bioguide:D000600", "Diaz-Balart", ["H2FL25018"], "H4FL20023"],
        ["bioguide:C001072", "Carson", ["H8IN07184"], "H2IN04168"],
        ["bioguide:P000615", "Pence", ["H8IN06129"], "H2IN04168"],
        ["bioguide:S000168", "Salazar", ["H8FL27185"], "H0FL23090"],
        ["bioguide:L000598", "LaLota (own split cell keeps fec_2)", ["H2NY01190", "H0NY02200"], null],
      ];
      for (const [id, who, want, foreign] of CASES) {
        await go({ view: "people", open: id });
        await page.waitForFunction(() => [...document.querySelectorAll("#profile h2")].some((h) => h.textContent === "Identifiers"), null, { timeout: 15000 });
        const kv = await page.evaluate(() => { const h = [...document.querySelectorAll("#profile h2")].find((x) => x.textContent === "Identifiers"); const dl = h.parentElement.querySelector("dl"); return [...dl.querySelectorAll("dt")].map((dt) => [dt.textContent, dt.nextElementSibling.textContent, dt.nextElementSibling.querySelector("a")?.getAttribute("href") ?? ""]); });
        const fec = kv.filter(([k]) => /^fec(_\d+)?$/.test(k));
        const vals = fec.map(([, v]) => v);
        const links = fec.every(([, v, href]) => href === `https://www.fec.gov/data/candidate/${v}/`);
        const ptext = (await page.textContent("#profile")) ?? "";
        ok(`UDX-005 ${who}: FEC ids are only the person's own (${want.join(", ")})`, vals.join() === want.join() && links && (!foreign || !ptext.includes(foreign)), fec.map(([k, v]) => `${k}=${v}`).join(" "));
        if (w === 390 || w === 1280) {
          await page.evaluate(() => [...document.querySelectorAll("#profile h2")].find((x) => x.textContent === "Identifiers")?.scrollIntoView({ block: "center" }));
          await page.waitForTimeout(200);
          await shot(`udx005-${id.replace(":", "-")}`);
        }
      }
    }
    if (BUGS.includes("018")) {
      // udx.018: Canada layers (Geo canada/: StatCan 2021 PT/CD/CSD, Elections Canada 2023 FED). Expected counts are Geo's
      // index rows (ON: 1 PT, 49 CDs, 577 CSDs, 122 FEDs = 749). Nothing Canadian loads on the US home view.
      const reqs = [];
      page.on("request", (r) => reqs.push(r.url()));
      const caReq = () => reqs.filter((u) => /\/ca\/|\/tiles\/ca\//.test(u));
      reqs.length = 0;
      await go(null);
      ok("udx.018 US home view requests nothing Canadian", caReq().length === 0, caReq().slice(0, 3).join(" "));
      const attr = () => page.evaluate(() => document.querySelector(".leaflet-control-attribution")?.textContent ?? "");
      ok("udx.018 US home view has no Canadian attribution", !/Statistics Canada/.test(await attr()));
      // nothing picked: "Ontario" keeps the US-first order (Ontario County, NY) and lists the province too
      await page.locator("#gq").click(); await page.locator("#gq").fill("Ontario");
      await waitGeo("[data-k='ca-on']", 15000);
      const keys = await page.evaluate(() => [...(document.body.classList.contains("geofs") ? document.querySelectorAll("#geofs .mi") : document.querySelectorAll("#geoMenu .mi"))].map((e) => e.dataset.k));
      const subMeta = await page.evaluate(() => {
        const root = document.body.classList.contains("geofs") ? document.getElementById("geofs") : document.getElementById("geoMenu");
        const e = root?.querySelector('.mi[data-k="ca-on"]');
        return { n: e?.querySelector(".n")?.textContent ?? "", dr: !!e?.querySelector(".dr"), geofs: document.body.classList.contains("geofs") };
      });
      // geofs (v3): drillable PT rows show › instead of the "Province · Canada" sub label
      ok("udx.018 Geo 'Ontario': US county first (36069), then the province (ca-on, 'Province · Canada')", keys[0] === "36069" && keys.includes("ca-on") && (subMeta.n === "Province · Canada" || (subMeta.geofs && subMeta.dr)), keys.slice(0, 4).join(",") + " " + JSON.stringify(subMeta));
      reqs.length = 0;
      await page.locator(geoMi("ca-on")).click();
      await page.waitForFunction(() => /loaded for ON/.test(document.querySelector("#listHead")?.textContent ?? ""), null, { timeout: 20000 });
      await page.waitForTimeout(1200);
      let s = await S();
      const crumbs = (await page.textContent("#crumbs")).replace(/\s+/g, " ");
      ok("udx.018 pick Ontario: gs ca-on, crumbs 'Canada › Ontario', 749 Dex entries", s.gs === "ca-on" && !s.gc && /^Canada ?› ?Ontario$/.test(crumbs.trim()) && /^749 entries/.test(await page.textContent("#count")), { gs: s.gs, crumbs, count: await page.textContent("#count") });
      ok("udx.018 Ontario view draws from PT/CD PMTiles (Range) and downloads no shape file", reqs.some((u) => /tiles\/ca\/ca_pt_2021cbf/.test(u)) && reqs.some((u) => /tiles\/ca\/ca_cd_2021cbf/.test(u)) && !reqs.some((u) => /\/geo\//.test(u)), [...new Set(reqs.map((u) => u.replace(/^.*\/snap\/[^/]+\//, "").replace(/\.[0-9a-f]{8}\./, ".")))].join(" "));
      ok("udx.018 Canadian attribution shown in Canada", /Statistics Canada/.test(await attr()) && /Elections Canada/.test(await attr()));
      await page.locator("#dexBtn").click(); await page.waitForSelector("#dexMenu:not([hidden])");
      const dm = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#dexMenu .mi")].map((e) => [e.dataset.v, e.querySelector(".n").textContent])));
      ok("udx.018 Dex menu counts in Ontario: 49 CDs, 577 CSDs, 122 FEDs, 1 PT", dm["canada"] === "749" && dm["canada/census_division"] === "49" && dm["canada/census_subdivision"] === "577" && dm["canada/federal_electoral_district"] === "122" && dm["canada/province_territory"] === "1", dm);
      await page.keyboard.press("Escape");
      const first = await page.getAttribute("#list li:first-child", "data-id");
      ok("udx.018 Ontario list starts with the province itself", first === "subdiv:ca-on", first);
      // empty Geo query lists Ontario's 49 CDs; "Toronto" + Enter picks the Toronto CD
      await page.locator("#gq").click();
      await waitGeo(".mi");
      const cds = await page.evaluate(() => [...(document.body.classList.contains("geofs") ? document.querySelectorAll("#geofs .mi") : document.querySelectorAll("#geoMenu .mi"))].map((e) => e.dataset.k));
      ok("udx.018 Ontario picked, empty Geo query lists its 49 census divisions", cds.length === 49 && cds.every((k) => /^ca-cd:35\d\d$/.test(k)), cds.length);
      await page.locator("#gq").fill("Toronto"); await page.waitForTimeout(500);
      const tk = await page.evaluate(() => [...(document.body.classList.contains("geofs") ? document.querySelectorAll("#geofs .mi") : document.querySelectorAll("#geoMenu .mi"))].map((e) => e.dataset.k));
      ok("udx.018 ON + 'Toronto': CD 3520 first, then the City (CSD) and Toronto ridings", tk[0] === "ca-cd:3520" && tk.includes("x:ca-csd:3520005") && tk.includes("x:ca-fed2023:35109"), tk.slice(0, 4).join(","));
      await page.locator("#gq").press("Enter"); await page.waitForTimeout(800);
      s = await S();
      const ids = await page.evaluate(() => [...document.querySelectorAll("#list li")].map((e) => e.dataset.id));
      ok("udx.018 Enter picks Toronto CD; list = the CD and its CSD", s.gs === "ca-on" && s.gc === "ca-cd:3520" && ids.join() === "ca-cd:3520,ca-csd:3520005" && /Toronto/.test(await page.textContent("#crumbs")), { gc: s.gc, ids });
      if (w === 320 || w === 1280) await shot("udx018-toronto-cd");
      // bars stay clean with Canadian crumbs
      const g = await page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const els = [...document.querySelectorAll("#barGeo .crumb, #barGeo input, #barGeo > button")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && !e.closest("[hidden]"); });
        let bad = 0;
        for (let i = 0; i < els.length; i++) { const a = els[i].getBoundingClientRect(); if (a.left < -0.5 || a.right > vw + 0.5) bad++; for (let j = i + 1; j < els.length; j++) { const c = els[j].getBoundingClientRect(); if (Math.min(a.right, c.right) - Math.max(a.left, c.left) > 0.5 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 0.5) bad++; } }
        return { bad, gq: Math.round(document.getElementById("gq").getBoundingClientRect().width), ph: document.getElementById("gq").placeholder };
      });
      ok("udx.018 Geo bar with Canada › Ontario › Toronto: input >= 104 px, no overlaps, Canadian placeholder", g.bad === 0 && g.gq >= 104 && g.ph === "Division, subdivision or riding", g);
      // map click (desktop/tablet, where the map point is not under the panel): a CD of the picked PT
      if (w >= 768) {
        await go({ gs: "ca-on" });
        const pt = await page.evaluate(() => { const m = window.__map; m.setView([45.42, -75.69], 8, { animate: false }); const p = m.latLngToContainerPoint([45.42, -75.69]); const r = m.getContainer().getBoundingClientRect(); return { x: r.left + p.x, y: r.top + p.y, hit: !!document.elementFromPoint(r.left + p.x, r.top + p.y)?.closest("#map") }; });
        await page.waitForTimeout(1200);
        await page.mouse.click(pt.x, pt.y); await page.waitForTimeout(900);
        s = await S();
        ok("udx.018 map click in Ottawa picks the Ottawa CD (ca-cd:3506)", pt.hit && s.gs === "ca-on" && s.gc === "ca-cd:3506", { hit: pt.hit, gc: s.gc });
      }
      // profiles: CSD (StatCan licence), FED (Elections Canada), PT (fit), exact-id search
      const r0 = reqs.length;
      await go({ open: "ca-csd:3520005" });
      await page.waitForFunction(() => !!document.querySelector("#profile h1"), null, { timeout: 15000 }); await page.waitForTimeout(1200);
      let body = (await page.textContent("#profile")) ?? "";
      const inView = (b) => page.evaluate((b) => { const v = window.__map.getBounds(), x = (b[0] + b[2]) / 2, y = (b[1] + b[3]) / 2; return v.contains([y, x]) && v.getEast() - v.getWest() < (b[2] - b[0]) * 8 + 2; }, b); // bbox centre in view, not zoomed out to the world
      ok("udx.018 profile ca-csd:3520005: Toronto, City / Cité (C), csduid, StatCan licence text, Part of Toronto CD", (await page.textContent("#profile h1")) === "Toronto" && body.includes("City / Cité (C)") && body.includes("3520005") && body.includes("This does not constitute an endorsement by Statistics Canada") && !!(await page.$("#profile [data-open='ca-cd:3520']")), body.slice(0, 160));
      ok("udx.018 CSD profile map is fitted on Toronto and highlighted from the CSD tiles", (await inView([-79.6393, 43.5792, -79.11533, 43.85547])) && reqs.some((u) => /ca_csd_2021cbf_on/.test(u)));
      ok("udx.018 Canadian profile fetches no Dex profile shard (p/)", !reqs.slice(r0).some((u) => /\/snap\/[^/]+\/p\//.test(u)), reqs.slice(r0).filter((u) => /\/p\//.test(u)).join(" "));
      if (w === 390 || w === 1280) await shot("udx018-profile-toronto");
      await go({ gs: "ca-on" });
      await page.locator("#gq").click(); await page.locator("#gq").fill("Toronto Centre");
      await waitGeo("[data-k='x:ca-fed2023:35109']", 10000);
      await page.locator(geoMi("x:ca-fed2023:35109")).click();
      await page.waitForFunction(() => document.querySelector("#profile h1")?.textContent === "Toronto Centre", null, { timeout: 15000 });
      body = (await page.textContent("#profile")) ?? "";
      s = await S();
      ok("udx.018 Geo pick of a riding opens ca-fed2023:35109 with the Elections Canada licence, fednum 35109", s.open === "ca-fed2023:35109" && s.gs === "ca-on" && body.includes("Source: Elections Canada, Federal Electoral Districts - Canada 2023") && body.includes("35109") && body.includes("Toronto-Centre") && body.includes("Representation order"), { open: s.open });
      await go({ open: "subdiv:ca-nu" });
      await page.waitForFunction(() => !!document.querySelector("#profile h1"), null, { timeout: 15000 }); await page.waitForTimeout(800);
      body = (await page.textContent("#profile")) ?? "";
      ok("udx.018 profile subdiv:ca-nu: Territory, Part of Canada (udx.019: a link to country:ca), fitted on Nunavut", body.includes("Nunavut") && !!(await page.$("#profile [data-open='country:ca']")) && body.includes("Province or territory (Canada)") && (await inView([-120.72477, 51.25308, -61.09131, 83.13709])), body.slice(0, 200));
      await go({ q: "subdiv:ca-qc" });
      await page.waitForFunction(() => document.querySelectorAll("#list li").length === 1, null, { timeout: 15000 }).catch(() => {});
      const one = await page.evaluate(() => [...document.querySelectorAll("#list li")].map((e) => e.dataset.id + "|" + e.querySelector(".nm").textContent));
      ok("udx.018 exact id 'subdiv:ca-qc' in the Dex search finds Quebec", one.join() === "subdiv:ca-qc|Quebec", one);
      // clearing the geo filter returns to the US view without Canadian layers
      await go({ gs: "ca-qc" });
      await page.waitForTimeout(600);
      await clickGeoX(); await page.waitForTimeout(600);
      s = await S();
      ok("udx.018 clearing the geo filter in Canada clears only the geo filter and removes the Canadian layers", !s.gs && !s.gc && /United States|US/.test(await page.textContent("#crumbs")) && !/Statistics Canada/.test(await attr()), { gs: s.gs, attr: (await attr()).slice(0, 80) });
    }
    if (BUGS.includes("019")) {
      // udx.019: world countries (Geo world/countries/lsib11_4: DoS World Polygons 11.4, 247 entities, country:{iso2};
      // nation:us is an exact alias of country:us). One lazy row file + PMTiles; nothing loads on the US home view.
      const reqs = [];
      page.on("request", (r) => reqs.push(r.url()));
      const wReq = () => reqs.filter((u) => /\/world\//.test(u));
      const attr = () => page.evaluate(() => document.querySelector(".leaflet-control-attribution")?.textContent ?? "");
      const inView = (b) => page.evaluate((b) => { const v = window.__map.getBounds(), x = (b[0] + b[2]) / 2, y = (b[1] + b[3]) / 2; return v.contains([y, x]) && v.getEast() - v.getWest() < (b[2] - b[0]) * 8 + 2; }, b);
      const geoKeys = () => page.evaluate(() => [...(document.body.classList.contains("geofs") ? document.querySelectorAll("#geofs .mi") : document.querySelectorAll("#geoMenu .mi"))].map((e) => e.dataset.k));
      reqs.length = 0;
      await go(null);
      ok("udx.019 US home view requests nothing from the world layer, no DoS attribution", wReq().length === 0 && !/LSIB/.test(await attr()), wReq().slice(0, 3).join(" "));
      await page.locator("#gq").click(); await page.locator("#gq").fill("Japan");
      await waitGeo("[data-k='x:country:jp']", 15000);
      ok("udx.019 Geo focus loads the world file once; 'Japan' lists country:jp as 'Country'", wReq().filter((u) => /world\/countries\./.test(u)).length === 1 && (await page.locator(geoMi("x:country:jp")).locator(".n").textContent()) === "Country", wReq().join(" "));
      reqs.length = 0;
      await page.locator(geoMi("x:country:jp")).click();
      await page.waitForFunction(() => document.querySelector("#profile h1")?.textContent === "Japan", null, { timeout: 15000 }); await page.waitForTimeout(1500);
      let s = await S(); let body = (await page.textContent("#profile")) ?? "";
      ok("udx.019 pick Japan: opens country:jp, Geo filter reset, ISO ids JPN/392, DoS source and public-domain licence", s.open === "country:jp" && !s.gs && !s.gc && body.includes("JPN") && body.includes("392") && body.includes("Independent") && body.includes("377,216.7 km²") && body.includes("World Polygons 11.4") && body.includes("Public domain") && !!(await page.$("#plicence")), body.slice(0, 200));
      ok("udx.019 Japan is drawn from the world PMTiles (no GeoJSON), fitted on Japan, DoS attribution shown", reqs.some((u) => /tiles\/world\/world_countries_lsib11_4\.[0-9a-f]{8}\.pmtiles/.test(u)) && !reqs.some((u) => /\.geojson/.test(u)) && (await inView([122.93421, 24.0455, 153.98656, 45.55637])) && /LSIB/.test(await attr()));
      ok("udx.019 country profile fetches no Dex profile shard (p/)", !reqs.some((u) => /\/snap\/[^/]+\/p\//.test(u)), reqs.filter((u) => /\/p\//.test(u)).join(" "));
      if (w === 390 || w === 1280) await shot("udx019-japan");
      // dependency: Part of its sovereign
      await go({ open: "country:pf" });
      await page.waitForFunction(() => !!document.querySelector("#profile h1"), null, { timeout: 15000 }); await page.waitForTimeout(800);
      body = (await page.textContent("#profile")) ?? "";
      ok("udx.019 French Polynesia: dependency, Part of France (country:fr link)", body.includes("French Polynesia") && body.includes("Dependency or area of special sovereignty") && !!(await page.$("#profile [data-open='country:fr']")), body.slice(0, 200));
      // US-first ordering kept: Georgia the state before Georgia the country
      await go(null);
      await page.locator("#gq").click(); await page.locator("#gq").fill("Georgia");
      await waitGeo("[data-k='x:country:ge']", 15000);
      const gk = await geoKeys();
      ok("udx.019 Geo 'Georgia': the US state (13) first, the country (country:ge) after the US matches", gk[0] === "13" && gk.indexOf("x:country:ge") > gk.indexOf("13"), gk.slice(0, 6).join(","));
      // nation:us is an alias of country:us: old URLs and exact-id search both land on country:us
      await go({ open: "nation:us" });
      await page.waitForFunction(() => !!document.querySelector("#profile h1"), null, { timeout: 15000 }); await page.waitForTimeout(800);
      s = await S(); body = (await page.textContent("#profile")) ?? "";
      ok("udx.019 #open nation:us resolves to country:us (United States, dex nation:us, iso3 USA, wikidata Q30)", s.open === "country:us" && (await page.textContent("#profile h1")) === "United States" && body.includes("nation:us") && body.includes("USA") && body.includes("Q30"), { open: s.open });
      await go({ q: "nation:us" });
      const one = await page.evaluate(() => [...document.querySelectorAll("#list [data-id]")].map((e) => e.dataset.id));
      ok("udx.019 exact Dex id 'nation:us' finds the country:us row", one.join() === "country:us", one);
      await go({ q: "country:jp" });
      await page.waitForFunction(() => document.querySelectorAll("#list [data-id]").length > 0, null, { timeout: 15000 }).catch(() => {});
      const jp = await page.evaluate(() => [...document.querySelectorAll("#list [data-id]")].map((e) => e.dataset.id));
      ok("udx.019 exact Dex id 'country:jp' loads the world file and finds Japan", jp.join() === "country:jp", jp);
      // Canada: a province's "Part of Canada" is now a working link to country:ca
      await go({ open: "subdiv:ca-on" });
      await page.waitForFunction(() => !!document.querySelector("#profile [data-open='country:ca']"), null, { timeout: 15000 }).catch(() => {});
      const caLink = await page.$("#profile [data-open='country:ca']");
      if (caLink) { await caLink.click(); await page.waitForFunction(() => document.querySelector("#profile h1")?.textContent === "Canada", null, { timeout: 15000 }).catch(() => {}); }
      s = await S(); body = (await page.textContent("#profile")) ?? "";
      ok("udx.019 Ontario 'Part of Canada' opens country:ca (CAN, DoS source)", !!caLink && s.open === "country:ca" && body.includes("CAN") && !/not in this snapshot/.test(body), { open: s.open });
      // closing a country profile removes the world layer and its attribution
      await page.locator("#back").click(); await page.waitForTimeout(800);
      s = await S();
      ok("udx.019 Back from the country profile (to Ontario) removes the world layer and the DoS attribution", s.open === "subdiv:ca-on" && !/LSIB/.test(await attr()), { open: s.open, attr: (await attr()).slice(0, 80) });
    }
    if (BUGS.includes("020")) {
      // udx.020: bboxes that cross 180 are continuous (west <= east, centre in [-180, 180]); Geo's naive TIGER rows
      // (Alaska: -179.2..179.9) and RFC 7946 world rows (west > east) are listed in manifest.bbox_fixes with rule + source.
      const view = () => page.evaluate(() => { const v = window.__map.getBounds(); return [v.getWest(), v.getSouth(), v.getEast(), v.getNorth()].map((x) => +x.toFixed(3)); });
      // fitted: the whole continuous longitude span is in view (a west>east box would centre on the wrong side of the world),
      // the latitude centre is in view, and the view is not zoomed out far beyond the area (desktop panel padding allowed)
      // (on phones minZoom 2 shows ~112-137 deg, narrower than Russia or UM: then the view must sit inside the span, centred within a quarter of it)
      const fitted = async (b) => { const v = await view(), y = (b[1] + b[3]) / 2, bw = b[2] - b[0], vw = v[2] - v[0];
        const lon = vw < bw ? Math.abs((v[0] + v[2]) / 2 - (b[0] + b[2]) / 2) < bw / 4 : v[0] <= b[0] + 0.5 && v[2] >= b[2] - 0.5;
        return lon && v[1] <= y && y <= v[3] && vw < Math.max(bw * 10, 60); };
      await go(null);
      const man = await page.evaluate(async () => { const c = await (await fetch("/current.json", { cache: "no-store" })).json(); return await (await fetch(c.manifest.startsWith("/") ? c.manifest : `/snap/${c.dv}/${c.manifest}`)).json().then(async (m) => m.meta ? { ...(await (await fetch((c.manifest.startsWith("/") ? c.manifest : `/snap/${c.dv}/${c.manifest}`).replace(/[^/]+$/, "") + m.meta)).json()), ...m } : m); }).catch(() => null);
      const fx = new Map((man?.bbox_fixes ?? []).filter((f) => !f.field).map((f) => [f.id, f])); // udx.024 fit boxes (field "fb") are checked under 024
      const ak = fx.get("state:02"), ru = fx.get("country:ru");
      ok("udx.020 manifest.bbox_fixes: 7 Alaska TIGER rows + 6 world rows, each with Geo's bbox, ours, rule and source", fx.size === 13 && ["state:02", "county:02016", "muni:cousub:0201601615", "cd118:0200", "cd119:0200", "sldl:02037", "sldu:0200S", "country:fj", "country:ki", "country:nz", "country:ru", "country:um", "country:us"].every((k) => fx.has(k) && fx.get(k).rule && fx.get(k).source) && !!ak && ((ak.geo[0] === -179.23109 && ak.geo[2] === 179.85968) || (ak.geo[0] === 172.34785 && ak.geo[2] === -129.97417)) /* Geo naive (to udx.024) or RFC 7946 (Geo 2026-10-29) */ && ak.ours[0] === -187.6522 && ak.ours[2] === -129.9742 && ak.ours[0] < -187 && ak.ours[2] < -129 && !!ru && ru.ours[0] === 19.63866 && ru.ours[2] === 191.00303, [...fx.keys()].join(","));
      ok("udx.020 manifest: every world/US bbox has west <= east (US row -187.56..-66.95)", !!man && man.world.us.row.b[0] === -187.56354 && man.world.us.row.b[2] === -66.94923 && (man.bbox_fixes ?? []).every((f) => f.ours[0] <= f.ours[2] && Math.abs((f.ours[0] + f.ours[2]) / 2) <= 180), man?.world?.us?.row?.b);
      const C = [["country:ru", "Russian Federation", [19.63866, 41.18578, 191.00303, 81.85732]], ["country:fj", "Fiji", [176.87902, -21.04206, 181.77037, -15.70969]], ["country:ki", "Kiribati", [-190.47936, -11.44638, -150.19551, 4.69918]], ["country:nz", "New Zealand", [166.4255, -48.06409, 178.57831, -34.1298]], ["country:um", "United States Minor Outlying Islands", [-193.40096, -0.38084, -75.00171, 28.26791]], ["state:02", "Alaska", [-187.6522, 51.1751, -129.9742, 71.4398]], ["county:02016", null, [-187.6522, 51.1751, -165.9227, 57.3053]]];
      for (const [id, nm, b] of C) {
        await go({ open: id });
        await page.waitForFunction(() => !!document.querySelector("#profile h1"), null, { timeout: 15000 }); await page.waitForTimeout(1200);
        const h = (await page.textContent("#profile h1")) ?? "";
        ok(`udx.020 ${id}${nm ? ` (${nm})` : ""} fits on the area across 180, not the whole world`, (!nm || h === nm) && (await fitted(b)), { h, view: await view() });
        if ((w === 390 || w === 1280) && (id === "country:ru" || id === "country:fj" || id === "state:02")) await shot(`udx020-${id.replace(":", "-")}`);
      }
    }
    if (BUGS.includes("021")) {
      // udx.021 (UDX-011): with a state picked, an in-state typo match is first, pre-selected and picked by Enter;
      // "No match in <state>" only when nothing in the state matches (exact, prefix or typo). Exact state/province/
      // country names are a deliberate switch (PA + "New York" + Enter -> NY). Fuzzy matches outside are never pre-selected.
      const menu = () => page.evaluate(() => ({ keys: [...(document.body.classList.contains("geofs") ? document.querySelectorAll("#geofs .mi") : document.querySelectorAll("#geoMenu .mi"))].map((e) => e.dataset.k), labels: [...(document.body.classList.contains("geofs") ? document.querySelectorAll("#geofs .mi") : document.querySelectorAll("#geoMenu .mi"))].map((e) => e.textContent), none: (document.body.classList.contains("geofs") ? document.querySelector("#geofs [data-none]") : document.querySelector("#geoMenu [data-none]"))?.textContent ?? "", heads: [...(document.body.classList.contains("geofs") ? document.querySelectorAll("#geofs .mh") : document.querySelectorAll("#geoMenu .mh"))].map((e) => e.textContent), act: (document.body.classList.contains("geofs") ? document.querySelector("#geofs .mi.act") : document.querySelector("#geoMenu .mi.act"))?.dataset.k ?? null }));
      // udx.060: this menu wait timed out once (gate udx059, Chromium 1280 on 8916: locator resolved, never "visible" in 30 s) and did
      // not reproduce in 2 reruns or on 8915; the Geo menu code is the same in udx.056 and udx.057. On a timeout it now logs the
      // menu state (RETRY line), then types again once; a second timeout still throws.
      const typeIn = async (st, text) => {
        const once = async (ms) => { await go(st); await page.locator("#gq").click(); await page.locator("#gq").fill(text); await waitGeo("", ms); };
        try { await once(15000); } catch (e) {
          const d = await page.evaluate(() => { const fs = document.body.classList.contains("geofs"); const m = fs ? document.getElementById("geofs") : document.querySelector("#geoMenu"); const r = m?.getBoundingClientRect(); const f = m?.querySelector(".mi, .empty")?.getBoundingClientRect(); return { geofs: fs, hidden: m?.hidden, menu: r && [r.x, r.y, r.width, r.height].map(Math.round), first: f && [f.x, f.y, f.width, f.height].map(Math.round), disp: m && getComputedStyle(m).display, vis: m && getComputedStyle(m).visibility, focus: document.activeElement?.id }; }).catch((x) => String(x));
          console.log(`RETRY ${tag} udx.021 typeIn ${JSON.stringify(st)} "${text}": ${String(e.message).split("\n")[0]} ${JSON.stringify(d)}`);
          await once(30000);
        }
        await page.waitForTimeout(600); return menu(); };
      const TYPO = [[{ gs: "42" }, "Montgomry County", "42091", { gs: "42", gc: "42091" }], [{ gs: "42" }, "Philadelfia", "42101", { gs: "42", gc: "42101" }],
        [{ gs: "48" }, "Harris Conty", "48201", { gs: "48", gc: "48201" }], [{ gs: "09" }, "Hartfrod", "x:county:09003", { gs: "09", gc: "", open: "county:09003" }],
        [{ gs: "24" }, "Hartford", "24025", { gs: "24", gc: "24025" }], [{ gs: "09" }, "Harford", "x:county:09003", { gs: "09", gc: "", open: "county:09003" }]];
      for (const [st, text, first, after] of TYPO) {
        const m = await typeIn(st, text);
        ok(`udx.021 ${st.gs} + "${text}": in-state typo match ${first} first and pre-selected, no 'No match' note, no 'elsewhere' over it`, m.keys[0] === first && m.act === first && !m.none && !/elsewhere/i.test(m.heads[0] ?? ""), { first: m.labels[0], act: m.act, none: m.none, heads: m.heads });
        if ((w === 390 || w === 1280) && text === "Hartfrod") await shot("udx021-ct-hartfrod");
        await page.locator("#gq").press("Enter"); await page.waitForTimeout(700);
        const s = await S();
        ok(`udx.021 ${st.gs} + "${text}" + Enter picks it`, (s.gs ?? "") === after.gs && (s.gc ?? "") === after.gc && (!after.open || s.open === after.open), { gs: s.gs, gc: s.gc, open: s.open });
      }
      // still no match: PA + typo with no PA candidate, and nonsense
      for (const [st, text, nm] of [[{ gs: "42" }, "Hartfrod", "Pennsylvania"], [{ gs: "06" }, "Zzqx", "California"], [{ gs: "42" }, "Harris County", "Pennsylvania"]]) {
        const m = await typeIn(st, text);
        await page.locator("#gq").press("Enter"); await page.waitForTimeout(400);
        const s = await S();
        ok(`udx.021 ${st.gs} + "${text}": 'No match in ${nm}', nothing pre-selected, Enter stays`, m.none === `No match in ${nm}` && m.act === null && s.gs === st.gs && !s.gc && !s.open, { none: m.none, act: m.act, gs: s.gs, gc: s.gc });
      }
      // exact region names: a deliberate switch
      for (const [st, text, first, after] of [[{ gs: "42" }, "New York", "36", { gs: "36", gc: "" }], [{ gs: "42" }, "Ontario", "ca-on", { gs: "ca-on", gc: "" }], [{ gs: "06" }, "Texas", "48", { gs: "48", gc: "" }]]) {
        const m = await typeIn(st, text);
        ok(`udx.021 ${st.gs} + "${text}" (exact region name): ${first} first and pre-selected, no 'No match' note`, m.keys[0] === first && m.act === first && !m.none, { first: m.labels[0], act: m.act, none: m.none });
        await page.locator("#gq").press("Enter"); await page.waitForTimeout(600);
        const s = await S();
        ok(`udx.021 ${st.gs} + "${text}" + Enter switches to ${after.gs}`, s.gs === after.gs && (s.gc ?? "") === after.gc, { gs: s.gs, gc: s.gc });
      }
      { const m = await typeIn({ gs: "42" }, "France");
        await page.locator("#gq").press("Enter"); await page.waitForTimeout(800);
        const s = await S();
        ok('udx.021 42 + "France" (exact country name) + Enter opens country:fr', m.keys[0] === "x:country:fr" && s.open === "country:fr", { first: m.keys[0], open: s.open }); }
      // pass3 RANK table (Tester pass-003..006), with the udx.021 expectation for PA + "New York"
      const RANK = [[{ gs: "42" }, "Montgomery County", "42091", { gs: "42", gc: "42091" }], [{ gs: "42", gc: "42101" }, "Montgomery County", "42091", { gs: "42", gc: "42091" }],
        [{ gs: "09" }, "Hartford", "x:county:09003", { gs: "09", gc: "" }], [{ gs: "48" }, "Washington County", "48477", { gs: "48", gc: "48477" }],
        [{ gs: "36" }, "Washington County", "36115", { gs: "36", gc: "36115" }], [{ gs: "01" }, "Washington County", "01129", { gs: "01", gc: "01129" }],
        [{ gs: "21" }, "Jefferson", "21111", { gs: "21", gc: "21111" }], [{ gs: "48" }, "Jefferson", "48245", { gs: "48", gc: "48245" }],
        [null, "Washington", "53", { gs: "53", gc: "" }], [{ gs: "42" }, "Washington", "42125", { gs: "42", gc: "42125" }], [{ gs: "42" }, "New York", "36", { gs: "36", gc: "" }]];
      for (const [st, text, first, after] of RANK) {
        const m = await typeIn(st, text);
        await page.locator("#gq").press("Enter"); await page.waitForTimeout(600);
        const s = await S();
        ok(`udx.021 RANK ${st ? st.gs + (st.gc ? "+" + st.gc : "") : "none"} "${text}" -> first ${first}, Enter ${JSON.stringify(after)}`, m.keys[0] === first && (s.gs ?? "") === after.gs && (s.gc ?? "") === after.gc, { first: m.keys[0], gs: s.gs, gc: s.gc });
      }
    }
    if (BUGS.includes("022")) {
      // udx.022 (UDX-014): StatCan's "Division No.  1" (double space) is published as "Division No. 1"; the published
      // string stays in nr. An exact name outranks prefixes, so "Division No. 1" + Enter picks No. 1, not No. 10.
      await go({ gs: "ca-nl" });
      const d = await page.evaluate(async () => { const c = await (await fetch("/current.json")).json(); const m = await (await fetch(c.manifest)).json().then(async (m) => m.meta ? { ...(await (await fetch(c.manifest.replace(/[^/]+$/, "") + m.meta)).json()), ...m } : m);
        const base = c.manifest.replace(/manifest\.[^/]+$/, ""); const gi = await (await fetch(base + m.ca.files.geo_index)).json();
        const all = [...gi.pt, ...gi.cd, ...gi.fed]; const one = gi.cd.find((x) => x.k === "ca-cd:1001");
        return { bad: all.filter((x) => /\s{2,}|^\s|\s$/.test(x.n)).length, n: one?.n, nr: one?.nr, ws: m.name_ws ?? null }; });
      ok("udx.022 CA geo index: no name with doubled/edge whitespace; ca-cd:1001 is 'Division No. 1' and keeps StatCan's 'Division No.  1' in nr", d.bad === 0 && d.n === "Division No. 1" && d.nr === "Division No.  1" && !!d.ws && d.ws.ids > 0, d);
      const menu = () => page.evaluate(() => ({ keys: [...(document.body.classList.contains("geofs") ? document.querySelectorAll("#geofs .mi") : document.querySelectorAll("#geoMenu .mi"))].map((e) => e.dataset.k), labels: [...(document.body.classList.contains("geofs") ? document.querySelectorAll("#geofs .mi") : document.querySelectorAll("#geoMenu .mi"))].map((e) => e.textContent), act: (document.body.classList.contains("geofs") ? document.querySelector("#geofs .mi.act") : document.querySelector("#geoMenu .mi.act"))?.dataset.k ?? null }));
      for (const [pt, cd, text] of [["ca-nl", "ca-cd:1001", "Division No. 1"], ["ca-nl", "ca-cd:1001", "division no  1"], ["ca-sk", "ca-cd:4701", "Division No. 1"], ["ca-mb", "ca-cd:4601", "Division No. 1"], ["ca-ab", "ca-cd:4801", "Division No 1"], ["ca-nl", "ca-cd:1010", "Division No. 10"]]) {
        await go({ gs: pt }); await page.locator("#gq").click(); await page.locator("#gq").fill(text);
        await waitGeo(".mi", 15000).catch(() => {}); await page.waitForTimeout(700);
        const m = await menu();
        ok(`udx.022 ${pt} + "${text}": ${cd} first and pre-selected, labelled with one space`, m.keys[0] === cd && m.act === cd && !/\s{2}/.test(m.labels[0] ?? ""), { first: m.labels[0], key: m.keys[0], act: m.act, next: m.keys[1] });
        if ((w === 390 || w === 1280) && pt === "ca-nl" && text === "Division No. 1") await shot("udx022-nl-division-1");
        await page.locator("#gq").press("Enter"); await page.waitForTimeout(900);
        const s = await S();
        ok(`udx.022 ${pt} + "${text}" + Enter picks ${cd}`, s.gs === pt && s.gc === cd, { gs: s.gs, gc: s.gc });
      }
      // Dex search: the exact name is the first card
      await go({ gs: "ca-nl", q: "Division No. 1" });
      await page.waitForFunction(() => document.querySelectorAll("#list [data-id]").length > 0, null, { timeout: 20000 }).catch(() => {});
      const ids = await page.evaluate(() => [...document.querySelectorAll("#list [data-id]")].map((e) => e.dataset.id + "|" + (e.querySelector(".nm")?.textContent ?? "")));
      ok('udx.022 Dex NL + "Division No. 1": first card is ca-cd:1001 "Division No. 1"; no card shows a double space', (ids[0] ?? "").startsWith("ca-cd:1001|Division No. 1") && !ids.some((x) => /\s{2}/.test(x)), ids.slice(0, 4));
      await go({ open: "ca-cd:1001" }); await page.waitForTimeout(1200);
      await page.waitForSelector("#profile h1", { timeout: 20000 }).catch(() => {}); const pt = await page.evaluate(() => document.querySelector("#profile")?.textContent ?? "");
      ok("udx.022 profile ca-cd:1001: titled 'Division No. 1' and shows the published 'Division No.␣␣1'", /Division No\. 1(?!\d)/.test(pt) && pt.includes("Division No.␣␣1"), pt.includes("␣") ? "" : "no published-name row");
    }
    if (BUGS.includes("023")) {
      // udx.023 (UDX-012): accent-insensitive search (query and names folded: NFD, combining marks dropped). Displayed
      // names keep their accents. Geo menu + Enter, and Dex search.
      const menu = () => page.evaluate(() => ({ keys: [...(document.body.classList.contains("geofs") ? document.querySelectorAll("#geofs .mi") : document.querySelectorAll("#geoMenu .mi"))].map((e) => e.dataset.k), labels: [...(document.body.classList.contains("geofs") ? document.querySelectorAll("#geofs .mi .nm") : document.querySelectorAll("#geoMenu .mi span:first-child"))].map((e) => e.textContent), none: (document.body.classList.contains("geofs") ? document.querySelector("#geofs [data-none]") : document.querySelector("#geoMenu [data-none]"))?.textContent ?? "", act: (document.body.classList.contains("geofs") ? document.querySelector("#geofs .mi.act") : document.querySelector("#geoMenu .mi.act"))?.dataset.k ?? null }));
      const GEO = [[{ gs: "35" }, "Dona Ana", ["35013"], "Doña Ana County", (s) => s.gs === "35" && s.gc === "35013"],
        [{ gs: "72" }, "Anasco", ["72011"], "Añasco Municipio", (s) => s.gs === "72" && s.gc === "72011"],
        [null, "Anasco", ["72011"], "Añasco Municipio", (s) => s.gs === "72" && s.gc === "72011"],
        [{ gs: "35" }, "DONA ANA COUNTY", ["35013"], "Doña Ana County", (s) => s.gs === "35" && s.gc === "35013"],
        [{ gs: "ca-qc" }, "Montreal", ["ca-cd:2466", "x:ca-csd:2466023"], "Montréal", (s) => s.gs === "ca-qc" && (s.gc === "ca-cd:2466" || s.open === "ca-csd:2466023")],
        [{ gs: "ca-qc" }, "Trois-Rivieres", ["x:ca-csd:2437067", "x:ca-fed2023:24075"], "Trois-Rivières", (s) => s.gs === "ca-qc" && ["ca-csd:2437067", "ca-fed2023:24075"].includes(s.open)],
        [{ gs: "ca-qc" }, "Levis", ["ca-cd:2425", "x:ca-csd:2425213"], "Lévis", (s) => s.gs === "ca-qc" && (s.gc === "ca-cd:2425" || s.open === "ca-csd:2425213")],
        [{ gs: "ca-qc" }, "Montréal", ["ca-cd:2466", "x:ca-csd:2466023"], "Montréal", (s) => s.gs === "ca-qc" && (s.gc === "ca-cd:2466" || s.open === "ca-csd:2466023")]];
      for (const [st, text, keys, label, after] of GEO) {
        await go(st); await page.locator("#gq").click(); await page.locator("#gq").fill(text);
        await waitGeo("", 15000).catch(() => {}); await page.waitForTimeout(1200);
        const m = await menu();
        ok(`udx.023 ${st?.gs ?? "none"} + "${text}": ${keys.join("/")} first and pre-selected, shown as "${label}", no 'No match'`, keys.includes(m.keys[0]) && m.act === m.keys[0] && m.labels[0] === label && !m.none, { first: m.keys[0], label: m.labels[0], act: m.act, none: m.none });
        if ((w === 390 || w === 1280) && text === "Montreal") await shot("udx023-qc-montreal");
        await page.locator("#gq").press("Enter"); await page.waitForTimeout(900);
        const s = await S();
        ok(`udx.023 ${st?.gs ?? "none"} + "${text}" + Enter picks it`, after(s), { gs: s.gs, gc: s.gc, open: s.open });
      }
      const DEXQ = [["35", "Espanola", "muni:place:3525170", "Española", 1], ["08", "Canon City", "muni:place:0811810", "Cañon City", 3], ["35", "Dona Ana", "county:35013", "Doña Ana County", 3],
        ["02", "Utqiagvik", "muni:place:0281920", "Utqiaġvik", 1], ["ca-qc", "Montreal", "", "Montréal", 1], ["72", "Anasco", "", "Añasco", 1]];
      for (const [gs, q, id, label, top] of DEXQ) {
        await go({ gs, q });
        await page.waitForFunction(() => document.querySelectorAll("#list [data-id]").length > 0, null, { timeout: 20000 }).catch(() => {}); await page.waitForTimeout(500);
        const cards = await page.evaluate(() => [...document.querySelectorAll("#list [data-id]")].slice(0, 6).map((e) => ({ id: e.dataset.id, n: e.querySelector(".nm")?.textContent ?? "" })));
        const hit = id ? cards.slice(0, top).find((c) => c.id === id) : cards[0];
        ok(`udx.023 Dex ${gs} + "${q}": ${id || "first card"} in the top ${top}, name keeps its accents ("${label}")`, !!hit && hit.n.normalize("NFC").startsWith(label.normalize("NFC")), cards.slice(0, 3));
        if ((w === 390 || w === 1280) && q === "Espanola") await shot("udx023-dex-espanola");
      }
    }
    if (BUGS.includes("024")) {
      // udx.024 (UDX-015): world rows with far-flung territories fit to the main landmass ("fb"); "b" stays Geo's full
      // box. Each fit box is in manifest.bbox_fixes with field "fb", rule and source. US/Alaska/RU unchanged (in 020).
      const view = () => page.evaluate(() => { const v = window.__map.getBounds(); return [v.getWest(), v.getSouth(), v.getEast(), v.getNorth()].map((x) => +x.toFixed(3)); });
      await go(null);
      const man = await page.evaluate(async () => { const c = await (await fetch("/current.json", { cache: "no-store" })).json(); return await (await fetch(c.manifest.startsWith("/") ? c.manifest : `/snap/${c.dv}/${c.manifest}`)).json().then(async (m) => m.meta ? { ...(await (await fetch((c.manifest.startsWith("/") ? c.manifest : `/snap/${c.dv}/${c.manifest}`).replace(/[^/]+$/, "") + m.meta)).json()), ...m } : m); }).catch(() => null);
      const fb = (man?.bbox_fixes ?? []).filter((f) => f.field === "fb");
      const fx = new Map(fb.map((f) => [f.id, f]));
      const FIT = ["as", "cl", "co", "cr", "ec", "es", "fj", "fr", "gq", "gs", "jp", "mh", "mu", "nc", "nz", "pn", "pt", "pw", "sb", "sj", "tf", "tw", "za"].map((c) => "country:" + c);
      ok("udx.024 manifest: 23 fit boxes (field fb), each with Geo's full box, ours inside it, rule and source; none for US/RU/NO/NL/GB/DK", fb.length === 23 && FIT.every((k) => fx.has(k)) && fb.every((f) => f.rule && f.source && f.ours[0] >= f.geo[0] - 1e-4 && f.ours[2] <= f.geo[2] + 1e-4 && f.ours[1] >= f.geo[1] - 1e-4 && f.ours[3] <= f.geo[3] + 1e-4) && !["us", "ru", "no", "nl", "gb", "dk"].some((c) => fx.has("country:" + c)), fb.map((f) => f.id).join(","));
      ok("udx.024 manifest: France fit box is metropolitan France [-5.14419, 41.33346, 9.56043, 51.08938]; full box kept (-109.23 Clipperton)", JSON.stringify(fx.get("country:fr")?.ours) === JSON.stringify([-5.14419, 41.33346, 9.56043, 51.08938]) && fx.get("country:fr")?.geo[0] === -109.23407, fx.get("country:fr"));
      // fitted to the fit box: its centre is in view and the view does not reach the dropped territory
      // (the box the profile fits to is read from the window.__fit hook; on wide desktop screens a tall country like Chile
      // still shows a wide band of ocean, so the view itself is only checked for France: Clipperton -109 is out of view)
      const C = [["country:fr", "France", [-5.14419, 41.33346, 9.56043, 51.08938], (v) => v[0] > -60], ["country:cl", "Chile", [-75.7454, -56.53791, -66.41623, -17.49834], () => true],
        ["country:ec", "Ecuador", [-81.08348, -5.01615, -75.18715, 1.45458], () => true], ["country:es", "Spain", [-9.29947, 35.1708, 4.32765, 43.79021], () => true],
        ["country:pt", "Portugal", [-9.5489, 36.95945, -6.18918, 42.15375], () => true], ["country:nz", "New Zealand", [166.4255, -48.06409, 178.57831, -34.1298], (v) => v[0] < 166.5 && v[2] > 178.5]];
      for (const [id, nm, b, far] of C) {
        await go({ open: id });
        await page.waitForFunction(() => !!document.querySelector("#profile h1"), null, { timeout: 15000 }); await page.waitForTimeout(1200);
        const h = (await page.textContent("#profile h1")) ?? "", v = await view(), cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
        const txt = (await page.evaluate(() => document.querySelector("#profile")?.textContent ?? "")) || "";
        const fit = await page.evaluate(() => window.__fit ?? null);
        ok(`udx.024 ${id} (${nm}) fits the main-landmass box ${JSON.stringify(b)} (centre in view), full extent noted in the profile`, h === nm && JSON.stringify(fit) === JSON.stringify(b) && v[0] <= cx && cx <= v[2] && v[1] <= cy && cy <= v[3] && far(v) && /full extent \(all territory\)/i.test(txt), { h, fit, view: v });
        if ((w === 390 || w === 1280) && (id === "country:fr" || id === "country:cl")) await shot(`udx024-${id.replace(":", "-")}`);
      }
      // unchanged: a country with no far-flung parts keeps b only (no fb, no Map view note)
      await go({ open: "country:de" });
      await page.waitForFunction(() => !!document.querySelector("#profile h1"), null, { timeout: 15000 }); await page.waitForTimeout(800);
      const de = (await page.evaluate(() => document.querySelector("#profile")?.textContent ?? "")) || "";
      const defit = await page.evaluate(() => window.__fit ?? null);
      ok("udx.024 country:de (no far-flung parts): fits its full box b, no fit box, no 'full extent' note", !/full extent \(all territory\)/i.test(de) && !fx.has("country:de") && Array.isArray(defit) && defit[0] > 5 && defit[2] < 16, { defit, t: de.slice(0, 80) });
    }
    if (BUGS.includes("025")) {
      // udx.025 (UDX-013): brand country = own hq_in location, else a parent company's hq_in, else none. dex.org.country
      // for brands without an hq_in is the first store's country (Starbucks = ae). Changes in manifest.brand_country + review CSV.
      await go(null);
      const man = await page.evaluate(async () => { const c = await (await fetch("/current.json", { cache: "no-store" })).json(); return await (await fetch(c.manifest.startsWith("/") ? c.manifest : `/snap/${c.dv}/${c.manifest}`)).json().then(async (m) => m.meta ? { ...(await (await fetch((c.manifest.startsWith("/") ? c.manifest : `/snap/${c.dv}/${c.manifest}`).replace(/[^/]+$/, "") + m.meta)).json()), ...m } : m); }).catch(() => null);
      const bc = man?.brand_country;
      // udx.028: the counts depend on the DB (udx.025/026 on ultredex_t3s: 221 brands, 158 changed, all to none); udx.028+ pin them in 028/029
      ok("udx.025 manifest.brand_country: rule, brands changed only to an hq_in-sourced country or to none, review CSV named", !!bc && bc.changed > 0 && bc.to_none <= bc.changed && /hq_in/.test(bc.rule) && /brand-country\.csv$/.test(bc.review), bc);
      await go({ gs: "09", gc: "09150", q: "Starbucks" });
      await page.waitForFunction(() => document.querySelectorAll("#list [data-id]").length > 0, null, { timeout: 20000 }).catch(() => {}); await page.waitForTimeout(500);
      const card = await page.evaluate(() => { const e = document.querySelector('#list [data-id="wikidata:Q37158"]'); return e ? e.textContent : null; });
      ok("udx.025 09/09150 + Starbucks: card listed, no 'United Arab Emirates'", card !== null && !/Arab Emirates|UAE/i.test(card), card);
      for (const [id, nm, bad] of [["wikidata:Q37158", "Starbucks", /Arab Emirates/], ["wikidata:Q1591889", "Walgreens", /Puerto Rico/], ["wikidata:Q2717882", "Holiday Inn", /Saudi Arabia/]]) {
        await go({ gs: "09", open: id });
        await page.waitForFunction(() => !!document.querySelector("#profile h1"), null, { timeout: 15000 }); await page.waitForTimeout(800);
        const t = (await page.evaluate(() => document.querySelector("#profile")?.textContent ?? "")) || "";
        const h = (await page.textContent("#profile h1")) ?? "";
        ok(`udx.025 ${id} (${nm}) profile: no first-store country, no Country row`, h === nm && !bad.test(t) && !/Country\s*(United Arab|Puerto|Saudi)/.test(t), t.slice(0, 160));
        if ((w === 390 || w === 1280) && nm === "Starbucks") await shot("udx025-starbucks");
      }
      // a brand with its own hq_in keeps its country
      await go({ open: "wikidata:Q4545749" });
      await page.waitForFunction(() => !!document.querySelector("#profile h1"), null, { timeout: 15000 }); await page.waitForTimeout(800);
      const t2 = (await page.evaluate(() => document.querySelector("#profile")?.textContent ?? "")) || "";
      ok("udx.025 wikidata:Q4545749 (1-800-FREE-411, hq_in us) keeps 'United States'", /United States/.test(t2), t2.slice(0, 160));
    }
    if (BUGS.includes("028")) {
      // udx.028: export from the local master DB ultredex_main (0002 + 0003, G-approved corrections, US territories as us/us-xx)
      await go(null);
      const man = await page.evaluate(async () => { const c = await (await fetch("/current.json", { cache: "no-store" })).json(); return await (await fetch(c.manifest.startsWith("/") ? c.manifest : `/snap/${c.dv}/${c.manifest}`)).json().then(async (m) => m.meta ? { ...(await (await fetch((c.manifest.startsWith("/") ? c.manifest : `/snap/${c.dv}/${c.manifest}`).replace(/[^/]+$/, "") + m.meta)).json()), ...m } : m); }).catch(() => null);
      const db = man?.db_schema ?? {}, sp = db.static_packs?.org_location_establishment ?? {};
      ok("udx.028 manifest.db_schema: ultredex_main, 0002+0003, main points pack checked (dex.static_pack + recode of the SHA256SUMS v3 pack, 388 rows)", db.db === "ultredex_main" && db.migration === "0002_slim+0003_drop_planned" && sp.path === "static/points/org_location-establishment-main-20261029.tsv.gz" && sp.rows === 216779 && sp.derived_from?.rows_recoded === 388 && db.dex_change_batches?.["fixes-20261029"] === 13640 && db.dex_change_batches?.["territory-us-20261029"] === 61, { db: db.db, m: db.migration, sp });
      const bc = man?.brand_country ?? {};
      // (udx.029 adds 30 via a parent brand: with_country 171 -> 201, none 95 -> 65; pinned in 029)
      // udx.045: sourced corrections become "own", so the 13 parent-company brands move to that reason on udx045+ snapshots
      const orgsDb = man?.counts?.orgs_db;
      // dex089: the org count grows with each Dex addition (10,362 at udx.028, 13,752 at dex089), so it is read from the manifest instead of pinned
      ok(`udx.028 manifest: ${Number(orgsDb).toLocaleString("en-US")} DB orgs (manifest counts.orgs_db), 266 brands, 158 own hq_in, 13 parent company (udx045+: 0, now own sourced corrections)`, Number.isInteger(orgsDb) && orgsDb >= 10362 && bc.brands === 266 && bc.by_reason?.["own hq_in location"] === 158 && (Array.isArray(bc.own_corrections) ? !bc.by_reason?.["parent company hq_in location"] : bc.by_reason?.["parent company hq_in location"] === 13) && bc.with_country >= 171, { counts: man?.counts, bc });
      const health = await page.evaluate(async () => await (await fetch("/api/health", { cache: "no-store" })).json());
      ok("udx.028 /api/health is static with db null", health.static === true && health.db === null && (/^dex\d+$/.test(health.build ?? "") || Number((/^udx\.(\d{3,})[a-z]?\b/.exec(health.build ?? "") ?? [])[1]) >= 28) && /^udx\d+$/.test(health.dv ?? ""), health);
      const P = async (id) => { await go({ open: id }); await page.waitForFunction(() => !!document.querySelector("#profile h1"), null, { timeout: 15000 }); await page.waitForTimeout(700); return { h: (await page.textContent("#profile h1")) ?? "", t: (await page.evaluate(() => document.querySelector("#profile")?.textContent ?? "")) || "" }; };
      // a brand that gained its country from a new Wikidata HQ point; a brand new to the subset (zz -> us correction)
      let r = await P("wikidata:Q37158");
      ok("udx.028 Starbucks: country United States from its new hq_in point (udx.025/026: none)", r.h === "Starbucks" && /United States/.test(r.t) && !/Arab Emirates/.test(r.t), r.t.slice(0, 160));
      r = await P("wikidata:Q5310380");
      ok("udx.028 Duane Reade (new in the subset: country zz -> us correction) opens with United States", r.h === "Duane Reade" && /United States/.test(r.t), r.t.slice(0, 160));
      r = await P("ipeds:488916");
      ok("udx.028 IPEDS institution added by the IPEDS country/admin1 correction (ipeds:488916) opens in Alabama", /Alabama School of Nail Technology/.test(r.h) && /Alabama/.test(r.t), r.t.slice(0, 160));
      r = await P("ipeds:430935");
      ok("udx.028 DB mojibake repaired at export: 'Colegio de Cinematografía Artes y Television' (Puerto Rico)", r.h === "Colegio de Cinematografía Artes y Television" && /Puerto Rico/.test(r.t), r.h);
      r = await P("wikidata:Q35476");
      ok("udx.028 AT&T: 16 relations (7 transitive parent edges retracted), no relation dates", r.h === "AT&T" && !/NaN|Invalid Date|undefined/.test(r.t), r.t.slice(0, 120));
      await go({ gs: "01", q: "Alabama School of Nail" });
      await page.waitForFunction(() => document.querySelectorAll("#list [data-id]").length > 0, null, { timeout: 20000 }).catch(() => {}); await page.waitForTimeout(500);
      const hit = await page.evaluate(() => !!document.querySelector('#list [data-id="ipeds:488916"]'));
      ok("udx.028 Dex search in AL finds the added IPEDS institution", hit, hit);
    }
    if (BUGS.includes("029")) {
      // udx.029: a brand with no hq_in of its own or of a parent company takes a parent brand's country (same rule, recursive)
      await go(null);
      const man = await page.evaluate(async () => { const c = await (await fetch("/current.json", { cache: "no-store" })).json(); return await (await fetch(c.manifest.startsWith("/") ? c.manifest : `/snap/${c.dv}/${c.manifest}`)).json().then(async (m) => m.meta ? { ...(await (await fetch((c.manifest.startsWith("/") ? c.manifest : `/snap/${c.dv}/${c.manifest}`).replace(/[^/]+$/, "") + m.meta)).json()), ...m } : m); }).catch(() => null);
      const bc = man?.brand_country ?? {};
      // udx.045 (snapshot udx045+): 12 brands take their own sourced correction -> 10 via a parent brand, 209 with a country, 57 none
      const v45 = Array.isArray(bc.own_corrections);
      ok("udx.029 manifest.brand_country: 30 via a parent brand, 201 with a country, 65 none (udx045+: 10/209/57), rule names parent brands", (v45 ? bc.by_reason?.["parent brand's country"] === 10 && bc.with_country === 209 && bc.to_none === 57 : bc.by_reason?.["parent brand's country"] === 30 && bc.with_country === 201 && bc.to_none === 65) && /parent brand/.test(bc.rule), bc);
      const P = async (id) => { await go({ open: id }); await page.waitForFunction(() => !!document.querySelector("#profile h1"), null, { timeout: 15000 }); await page.waitForTimeout(700); return { h: (await page.textContent("#profile h1")) ?? "", t: (await page.evaluate(() => document.querySelector("#profile")?.textContent ?? "")) || "" }; };
      for (const [id, nm, cn] of [["wikidata:Q5123299", "City Market", "United States"], ["wikidata:Q7014759", "New York Telephone Company", "United States"], ["wikidata:Q6327703", "KDDI Mobile", v45 ? "United States" : "Japan"]]) {
        const r = await P(id);
        ok(`udx.029 ${nm} (${id}) shows ${cn} from its parent brand`, r.h === nm && r.t.includes(cn), r.t.slice(0, 140));
      }
      const r = await P("wikidata:Q113715159");
      ok("udx.029 Ting Mobile (parent company without hq_in) still shows no country (udx045+: United States from its own sourced correction, change 8499)", r.h === "Ting Mobile" && (v45 ? /United States/.test(r.t.slice(0, 120)) : !/United States|Australia/.test(r.t.slice(0, 120))), r.t.slice(0, 140));
      await go({ gs: "08", q: "City Market" });
      await page.waitForFunction(() => !!document.querySelector('#list [data-id="wikidata:Q5123299"]'), null, { timeout: 20000 }).catch(() => {});
      const card = await page.evaluate(() => document.querySelector('#list [data-id="wikidata:Q5123299"]')?.textContent ?? null);
      ok("udx.029 CO + City Market: card reads United States", !!card && /United States/.test(card), card);
    }
    if (BUGS.includes("030")) {
      // udx.030: US territories under country:us (Geo also_id/iso3166_2); one Geo menu entry per territory; US outline without them
      await go(null);
      const man = await page.evaluate(async () => { const c = await (await fetch("/current.json", { cache: "no-store" })).json(); return await (await fetch(c.manifest.startsWith("/") ? c.manifest : `/snap/${c.dv}/${c.manifest}`)).json().then(async (m) => m.meta ? { ...(await (await fetch((c.manifest.startsWith("/") ? c.manifest : `/snap/${c.dv}/${c.manifest}`).replace(/[^/]+$/, "") + m.meta)).json()), ...m } : m); }).catch(() => null);
      const ut = man?.us_territories?.rows ?? [];
      ok("udx.030 manifest.us_territories: 6 rows (PR GU VI AS MP UM), 5 with a TIGER state, UM world-only, Dex territory:* aliased", ut.length === 6 && ut.filter((r) => r.tiger).length === 5 && ut.find((r) => r.subdiv === "subdiv:us-um")?.tiger === null && man?.id_alias_exact?.["subdiv:us-pr"] === "country:pr" && man?.id_alias_exact?.["territory:74"] === "country:um", ut.map((r) => `${r.subdiv}=${r.world}/${r.tiger}`).join(" "));
      const menu = () => page.evaluate(() => ({ keys: [...(document.body.classList.contains("geofs") ? document.querySelectorAll("#geofs .mi") : document.querySelectorAll("#geoMenu .mi"))].map((e) => e.dataset.k), labels: [...(document.body.classList.contains("geofs") ? document.querySelectorAll("#geofs .mi") : document.querySelectorAll("#geoMenu .mi"))].map((e) => e.textContent) }));
      const typeIn = async (text) => { await go(null); await page.locator("#gq").click(); await page.waitForTimeout(900); await page.locator("#gq").fill(text); await waitGeo(""); await page.waitForTimeout(700); return menu(); };
      for (const [text, k] of [["Puerto Rico", "72"], ["Guam", "66"], ["US-VI", "78"], ["American Samoa", "60"]]) {
        const m = await typeIn(text);
        const terr = m.keys.filter((x) => x === k || x === `x:country:${{ "72": "pr", "66": "gu", "78": "vi", "60": "as" }[k]}`);
        // dex086 geofs: drillable territory state rows show › instead of the "US territory · …" sub label
        ok(`udx.030 Geo "${text}": one entry (state filter ${k}, 'US territory'), no duplicate world row`, m.keys[0] === k && terr.length === 1 && (/US territory/.test(m.labels[0] ?? "") || /›/.test(m.labels[0] ?? "")), m.labels.slice(0, 4));
      }
      const mu = await typeIn("Minor Outlying");
      ok("udx.030 Geo 'Minor Outlying': UM is the world row (no TIGER state), labelled US territory", mu.keys[0] === "x:country:um" && /US territory/.test(mu.labels[0] ?? ""), mu.labels.slice(0, 3));
      const P = async (id) => { await go({ open: id }); await page.waitForFunction(() => !!document.querySelector("#profile h1"), null, { timeout: 15000 }); await page.waitForTimeout(900); return { h: (await page.textContent("#profile h1")) ?? "", t: (await page.evaluate(() => document.querySelector("#profile")?.textContent ?? "")) || "" }; };
      const pr = await P("subdiv:us-pr");
      ok("udx.030 subdiv:us-pr opens Puerto Rico: US territory, parent United States, US-PR, TIGER state:72", pr.h === "Puerto Rico" && /US territory/.test(pr.t) && /United States/.test(pr.t) && /US-PR/.test(pr.t) && /state:72/.test(pr.t), pr.t.slice(0, 200));
      const um = await P("territory:74");
      ok("udx.030 Dex territory:74 opens the world row United States Minor Outlying Islands (US-UM, not in TIGER)", um.h === "United States Minor Outlying Islands" && /US-UM/.test(um.t) && /not in Census TIGER/.test(um.t), um.t.slice(0, 200));
      const us = await P("country:us");
      const terN = ["Puerto Rico", "Guam", "American Samoa", "Northern Mariana Islands", "Virgin Islands, U.S.", "United States Minor Outlying Islands"].map((n) => (us.t.split(n).length - 1));
      ok("udx.030 country:us lists the 6 territories once each under Related", terN.every((n) => n === 1), terN);
      const keys = await page.evaluate(async (sh) => { const c = await (await fetch("/current.json", { cache: "no-store" })).json(); const m = await (await fetch(c.manifest)).json().then(async (m) => m.meta ? { ...(await (await fetch(c.manifest.replace(/[^/]+$/, "") + m.meta)).json()), ...m } : m); const rel = m.shards[sh]; const p = (await (await fetch(rel.startsWith("/") ? rel : `/snap/${c.dv}/${rel}`)).json())["country:us"]; return p.map.areas.map((a) => a.key); }, "ee").catch((e) => String(e));
      ok("udx.030 country:us outline: 51 state areas (50 states + DC), none of 60/66/69/72/78", Array.isArray(keys) && keys.length === 51 && !keys.some((k) => ["60", "66", "69", "72", "78"].includes(k)), Array.isArray(keys) ? keys.length : keys);
    }
    if (BUGS.includes("031")) {
      // udx.031 (UDX-016): typo matches rank by whole-word edit distance; a prefix-slice match costs half a point more
      const menu = () => page.evaluate(() => ({ keys: [...(document.body.classList.contains("geofs") ? document.querySelectorAll("#geofs .mi") : document.querySelectorAll("#geoMenu .mi"))].map((e) => e.dataset.k), labels: [...(document.body.classList.contains("geofs") ? document.querySelectorAll("#geofs .mi") : document.querySelectorAll("#geoMenu .mi"))].map((e) => e.textContent), act: (document.body.classList.contains("geofs") ? document.querySelector("#geofs .mi.act") : document.querySelector("#geoMenu .mi.act"))?.dataset.k ?? null, none: (document.body.classList.contains("geofs") ? document.querySelector("#geofs [data-none]") : document.querySelector("#geoMenu [data-none]"))?.textContent ?? "" }));
      const typeIn = async (st, text) => { await go(st); await page.locator("#gq").click(); await page.waitForTimeout(900); await page.locator("#gq").fill(text); await waitGeo(""); await page.waitForTimeout(700); return menu(); };
      for (const text of ["Montral", "Montrael", "Montréal"]) {
        const m = await typeIn({ gs: "ca-qc" }, text);
        const iM = m.keys.indexOf("ca-cd:2466"), iC = m.keys.indexOf("ca-cd:2463");
        ok(`udx.031 QC + "${text}": Montréal (ca-cd:2466) first and pre-selected, above Montcalm`, m.keys[0] === "ca-cd:2466" && m.act === "ca-cd:2466" && !m.none && (iC === -1 || iC > iM), m.labels.slice(0, 4));
        await page.locator("#gq").press("Enter"); await page.waitForTimeout(700);
        const s = await S();
        ok(`udx.031 QC + "${text}" + Enter picks Montréal`, s.gs === "ca-qc" && s.gc === "ca-cd:2466", { gs: s.gs, gc: s.gc });
      }
      const mc = await typeIn({ gs: "ca-qc" }, "Montcalm");
      ok('udx.031 QC + "Montcalm" (exact) still picks Montcalm first', mc.keys[0] === "ca-cd:2463" || mc.keys[0] === "ca-fed2023:24050", mc.labels.slice(0, 3));
    }
    if (BUGS.includes("032")) {
      // udx.032 (UDX-017): point labels follow the udx.022 whitespace rule; the published label is kept in map.points_raw
      await go(null);
      const CASES = [["wikidata:Q112144357", "Tempo by Hilton Nashville Midtown", "Tempo by Hilton  Nashville Midtown"], ["wikidata:Q5254663", "Delta Hotels by Marriott Xi’an", "Delta Hotels by Marriott  Xi’an"], ["wikidata:Q19903424", "ST. LOUIS PARK (+Wines & Spirits)", "ST. LOUIS PARK  (+Wines & Spirits)"]];
      const got = await page.evaluate(async (cases) => {
        const c = await (await fetch("/current.json", { cache: "no-store" })).json(); const m = await (await fetch(c.manifest)).json().then(async (m) => m.meta ? { ...(await (await fetch(c.manifest.replace(/[^/]+$/, "") + m.meta)).json()), ...m } : m);
        const sh = async (id) => [...new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(id)))].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 2);
        const out = [];
        for (const [id, name, raw] of cases) {
          const rel = m.shards[await sh(id)]; const p = (await (await fetch(rel.startsWith("/") ? rel : `/snap/${c.dv}/${rel}`)).json())[id];
          const pts = p?.map?.points ?? []; const i = pts.findIndex((x) => x[2] === name);
          out.push({ id, i, dbl: pts.filter((x) => /\s{2,}|^\s|\s$/.test(x[2] ?? "")).length, raw: i >= 0 ? p.map.points_raw?.[String(i)] ?? null : null, rawOk: i >= 0 && p.map.points_raw?.[String(i)] === raw });
        }
        return { out, ws: m.name_ws?.point_labels ?? null };
      }, CASES).catch((e) => ({ err: String(e) }));
      for (const r of got.out ?? []) ok(`udx.032 ${r.id}: point label collapsed, no double/edge spaces left, raw kept in map.points_raw`, r.i >= 0 && r.dbl === 0 && r.rawOk, r);
      ok("udx.032 manifest name_ws.point_labels: 3 inline labels, raw key map.points_raw", got.ws?.inline === 3 && got.ws?.raw_key === "map.points_raw", got.ws ?? got.err);
    }
    if (BUGS.includes("041")) {
      // udx.041 (UDX-018): "Virgin Islands" offers both USVI (one entry: the de-duplicated TIGER state 78, 'US territory') and
      // British VG; territories still have exactly one Geo entry each (no world-row duplicates for PR/GU/VI/AS/MP)
      const menu = () => page.evaluate(() => ({ keys: [...(document.body.classList.contains("geofs") ? document.querySelectorAll("#geofs .mi") : document.querySelectorAll("#geoMenu .mi"))].map((e) => e.dataset.k), labels: [...(document.body.classList.contains("geofs") ? document.querySelectorAll("#geofs .mi") : document.querySelectorAll("#geoMenu .mi"))].map((e) => e.textContent) }));
      const typeIn = async (text) => { await go(null); await page.locator("#gq").click(); await page.waitForTimeout(900); await page.locator("#gq").fill(text); await waitGeo(""); await page.waitForTimeout(700); return menu(); };
      for (const text of ["Virgin Islands", "virgin isl", "Virgin Islands, U.S."]) {
        const m = await typeIn(text);
        const vi = m.keys.filter((x) => x === "78" || x === "x:country:vi");
        const okVg = text === "Virgin Islands, U.S." || m.keys.includes("x:country:vg");
        ok(`udx.041 Geo "${text}": USVI once (state 78, US territory)${text === "Virgin Islands, U.S." ? " first" : " and British VG"}`, vi.length === 1 && vi[0] === "78" && okVg && (/US territory/.test(m.labels[m.keys.indexOf("78")] ?? "") || /›/.test(m.labels[m.keys.indexOf("78")] ?? "")) && (text !== "Virgin Islands, U.S." || m.keys[0] === "78"), m.labels.slice(0, 5));
      }
      for (const [text, k, w] of [["Puerto Rico", "72", "pr"], ["Guam", "66", "gu"], ["American Samoa", "60", "as"], ["Northern Mariana", "69", "mp"]]) {
        const m = await typeIn(text);
        ok(`udx.041 Geo "${text}": one entry (state ${k}), no world duplicate`, m.keys.filter((x) => x === k || x === `x:country:${w}`).length === 1 && m.keys.includes(k), m.labels.slice(0, 4));
      }
    }
    if (BUGS.includes("034")) {
      // udx.034: lazy Dex search index. Boot loads search/dex-head (rows that can reach the default first page + total n);
      // the full index (files_lazy.dex) loads on focus/typing/menus or when idle after the first paint. The head's first page must equal the full index's.
      await page.addInitScript(() => { new MutationObserver((_m, o) => { if (document.body?.dataset.ready === "1") { window.__readyAt = performance.now(); o.disconnect(); } }).observe(document, { attributes: true, subtree: true, attributeFilter: ["data-ready"] }); });
      const FULL_RE = /\/search\/dex\.[0-9a-f]{8}\.json$/; // hold the full index 1.5 s so the head-only state is observable
      const hold = async (rt) => { await new Promise((s) => setTimeout(s, 1500)); await rt.continue(); };
      await page.route(FULL_RE, hold);
      await page.goto("about:blank"); await page.goto(BASE + "/");
      await page.waitForSelector("body[data-ready='1'][data-map='1']", { timeout: 30000 });
      const atReady = await page.evaluate(() => ({ ids: [...document.querySelectorAll("#list li")].map((l) => l.dataset.id), count: document.querySelector("#count")?.textContent, full: document.body.dataset.full ?? null }));
      await page.waitForSelector("body[data-full='1']", { timeout: 30000 }); await page.waitForTimeout(400); await page.unroute(FULL_RE, hold);
      const r = await page.evaluate(async () => {
        const c = await (await fetch("/current.json", { cache: "no-store" })).json(); const m = await (await fetch(c.manifest)).json().then(async (m) => m.meta ? { ...(await (await fetch(c.manifest.replace(/[^/]+$/, "") + m.meta)).json()), ...m } : m); const b = c.manifest.replace(/[^/]+$/, "");
        const head = await (await fetch(b + m.files.dex_head)).json(); const full = await (await fetch(b + m.files_lazy.dex)).json();
        const KR = { nation: 0, state: 1, chamber: 2, court: 3, dc_council: 3, county: 4, brand: 5, company: 5, institution: 6, nonprofit: 6, municipality: 7, township: 8, school_unified: 9, special_district: 10, census_place: 15, census_cousub: 16, us_house_district: 11, state_senate_district: 12, state_house_district: 13, floterial_district: 14, country: 0, province_territory: 1, census_division: 4, census_subdivision: 7, federal_electoral_district: 11 };
        const ord = (a, x) => (KR[a.k] ?? 20) - (KR[x.k] ?? 20) || +(a.x === "historic") - +(x.x === "historic") || x.np - a.np || a.n.localeCompare(x.n);
        const base = full.filter((x) => !x.lz);
        const fp = base.slice().sort(ord).slice(0, head.page).map((x) => x.i), hp = head.rows.slice().sort(ord).slice(0, head.page).map((x) => x.i);
        const res = performance.getEntriesByType("resource"); const fullAt = res.find((e) => e.name.includes(m.files_lazy.dex))?.startTime ?? null;
        return { n: head.n, base: base.length, same: fp.join() === hp.join(), headRows: head.rows.length, noDexAtBoot: !Object.values(m.files).includes(m.files_lazy.dex), fullAt, readyAt: window.__readyAt ?? null,
          ids: [...document.querySelectorAll("#list li")].map((l) => l.dataset.id), count: document.querySelector("#count")?.textContent, fp };
      });
      ok("udx.034 dex-head: first page equals the full index's default first page, n = default list size", r.same && r.n === r.base && r.headRows < r.base, { n: r.n, base: r.base, headRows: r.headRows });
      ok("udx.034 boot manifest files has no full dex; full index fetched only after data-ready", r.noDexAtBoot && r.fullAt !== null && r.readyAt !== null && r.fullAt >= r.readyAt - 1, { fullAt: r.fullAt, readyAt: r.readyAt });
      ok("udx.034 list at ready (full index held back) shows the full first page and the full count; unchanged when the full index arrives", atReady.full === null && atReady.ids.length > 0 && atReady.ids.join() === r.fp.slice(0, atReady.ids.length).join() && atReady.count === r.count && r.ids.slice(0, atReady.ids.length).join() === atReady.ids.join(), { atReady: atReady.ids.length, count: [atReady.count, r.count], fullAtReady: atReady.full });
      // a query typed straight after boot, and a menu opened straight after boot, both work
      await page.goto("about:blank"); await page.goto(BASE + "/"); await page.waitForSelector("body[data-ready='1'][data-map='1']", { timeout: 30000 });
      await fillQ("starbucks"); await page.waitForTimeout(900);
      const q1 = await page.evaluate(() => [...document.querySelectorAll("#list li .nm")].slice(0, 3).map((e) => e.textContent));
      ok("udx.034 search straight after boot uses the full index", q1.some((t) => /starbucks/i.test(t ?? "")), q1);
      await page.goto("about:blank"); await page.goto(BASE + "/"); await page.waitForSelector("body[data-ready='1'][data-map='1']", { timeout: 30000 });
      await page.locator("#dexBtn").click(); await page.waitForSelector("#dexMenu:not([hidden]) .mi", { timeout: 10000 });
      const mn = await page.evaluate(() => document.querySelector("#dexMenu .mi .n")?.textContent);
      ok("udx.034 Dex menu opened straight after boot shows the full count", !!mn && mn.replace(/\D/g, "") === r.count?.split(" ")[0].replace(/\D/g, ""), { menu: mn, count: r.count });
      // a deep link with a filter waits for the full index
      await go({ q: "pennsylvania" });
      const dl = await page.evaluate(() => ({ full: document.body.dataset.full ?? null, n: document.querySelectorAll("#list li").length }));
      ok("udx.034 deep link (#s= q) renders from the full index", dl.full === "1" && dl.n > 0, dl);
    }
    if (BUGS.includes("035")) {
      // udx.035: slim boot manifest. sha256 + review/provenance blocks live in meta.<h>.json, which the app never fetches.
      const seen = []; const onReq = (rq) => seen.push(rq.url()); page.on("request", onReq);
      await page.goto("about:blank"); await page.goto(BASE + "/"); await page.waitForSelector("body[data-ready='1'][data-map='1']", { timeout: 30000 });
      await fillQ("starbucks"); await page.waitForTimeout(1500); page.off("request", onReq);
      const r = await page.evaluate(async () => {
        const c = await (await fetch("/current.json", { cache: "no-store" })).json(); const raw = await (await fetch(c.manifest)).text(); const m = JSON.parse(raw);
        const meta = await (await fetch(c.manifest.replace(/[^/]+$/, "") + m.meta)).json();
        const moved = ["sha256", "bbox_fixes", "bbox_rules", "bbox_rule", "us_territories", "brand_country", "name_ws", "db_schema", "gov_funcstat", "geo_issues", "dex_head_rule"];
        const paths = [...Object.values(m.files), ...Object.values(m.files_lazy ?? {})];
        return { bytes: raw.length, inManifest: moved.filter((k) => k in m), inMeta: moved.filter((k) => k in meta), meta: m.meta,
          shaCovers: paths.every((p) => /^[0-9a-f]{64}$/.test(meta.sha256?.[p] ?? "")), shaN: Object.keys(meta.sha256 ?? {}).length };
      });
      ok("udx.035 manifest has none of the moved blocks; meta.<h>.json has all of them", r.inManifest.length === 0 && r.inMeta.length === 11 && /^meta\.[0-9a-f]{8}\.json$/.test(r.meta ?? ""), r);
      ok("udx.035 meta sha256 table covers the boot and lazy index files (64-hex)", r.shaCovers && r.shaN > 1000, { shaN: r.shaN });
      ok("udx.035 manifest under 60 KB raw (was ≈166 KB)", r.bytes < 60000, { bytes: r.bytes });
      ok("udx.035 the app never fetches meta.<h>.json (boot + a search)", !seen.some((u) => /\/meta\.[0-9a-f]{8}\.json$/.test(u)), seen.filter((u) => /meta\./.test(u)));
    }
    if (BUGS.includes("042")) {
      // udx.042 (UDX-019): every common spelling of the US Virgin Islands finds the one USVI entry (state 78, opens subdiv:us-vi)
      const menu = () => page.evaluate(() => ({ keys: [...(document.body.classList.contains("geofs") ? document.querySelectorAll("#geofs .mi") : document.querySelectorAll("#geoMenu .mi"))].map((e) => e.dataset.k), labels: [...(document.body.classList.contains("geofs") ? document.querySelectorAll("#geofs .mi") : document.querySelectorAll("#geoMenu .mi"))].map((e) => e.textContent) }));
      const typeIn = async (text) => { await go(null); await page.locator("#gq").click(); await page.waitForTimeout(900); await page.locator("#gq").fill(text); await waitGeo(""); await page.waitForTimeout(700); return menu(); };
      for (const text of ["US Virgin Islands", "U.S. Virgin Islands", "USVI", "United States Virgin Islands", "usvi", "u.s. virgin"]) {
        const m = await typeIn(text);
        const vi = m.keys.filter((x) => x === "78" || x === "x:country:vi");
        ok(`udx.042 Geo "${text}": USVI (state 78, US territory) first, one entry only`, m.keys[0] === "78" && vi.length === 1 && (/US territory/.test(m.labels[0] ?? "") || /›/.test(m.labels[0] ?? "")), m.labels.slice(0, 3));
      }
      const m = await typeIn("USVI"); await page.keyboard.press("Enter"); await page.waitForTimeout(1200);
      const st = await page.evaluate(() => ({ gs: new URLSearchParams(location.hash.slice(1)).toString(), chip: document.querySelector("#gq")?.value ?? "", h: location.hash }));
      ok("udx.042 Geo 'USVI' + Enter picks the Virgin Islands filter", m.keys[0] === "78" && (/Virgin Islands/.test(st.chip + decodeURIComponent(st.h)) || /"gs":"78"/.test(Buffer.from(st.h.replace(/^#s=/, ""), "base64url").toString())), st);
      const bvi = await typeIn("British Virgin Islands");
      ok("udx.042 'British Virgin Islands' still finds VG first (aliases don't steal it)", bvi.keys[0] === "x:country:vg", bvi.labels.slice(0, 2));
    }
    if (BUGS.includes("043")) {
      // udx.043 (UDX-021): subdiv:us-um fits its fit box at every width. The free area (map minus the fit padding, i.e. the
      // strip not under the panel/sheet) must hold the box and be at most 1.25x the box on its tighter side; before the fix,
      // 1024 snapped to z2 and the free strip was ≈1.53x (map view [-379,-71,-19,84]). Phones at minZoom 2 only need the centre.
      const UM = [-193.40096, -0.38084, -75.00171, 28.26791];
      await go({ open: "subdiv:us-um" });
      await page.waitForFunction(() => !!document.querySelector("#profile h1"), null, { timeout: 15000 }); await page.waitForTimeout(1500);
      const r = await page.evaluate(() => { const m = window.__map, p = window.__fitPad, sz = m.getSize(); const tl = p.paddingTopLeft, br = p.paddingBottomRight;
        const a = m.containerPointToLatLng([tl[0], tl[1]]), b = m.containerPointToLatLng([sz.x - br[0], sz.y - br[1]]);
        return { fit: window.__fit, zoom: m.getZoom(), min: m.getMinZoom(), free: [a.lng, b.lat, b.lng, a.lat].map((x) => +x.toFixed(2)) }; });
      const [W0, S0, E0, N0] = UM, f = r.free, tol = 0.5;
      const inside = f[0] <= W0 + tol && f[1] <= S0 + tol && f[2] >= E0 - tol && f[3] >= N0 - tol;
      const ratio = Math.min((f[2] - f[0]) / (E0 - W0), (f[3] - f[1]) / (N0 - S0));
      const cx = (W0 + E0) / 2, cy = (S0 + N0) / 2, centre = f[0] <= cx && cx <= f[2] && f[1] <= cy && cy <= f[3];
      ok(`udx.043 subdiv:us-um fits its box ${JSON.stringify(UM)} (box in the free area, free area ≤ 1.25x on its tighter side; at minZoom only the centre)`,
        JSON.stringify(r.fit?.map((x) => +x.toFixed(5))) === JSON.stringify(UM) && (r.zoom <= r.min ? centre : inside && ratio <= 1.25), { ...r, ratio: +ratio.toFixed(2) });
      await page.evaluate(() => window.__map.zoomIn(1, { animate: false })); await page.waitForTimeout(300);
      const z2 = await page.evaluate(() => window.__map.getZoom());
      ok("udx.043 after the profile fit, a zoom-in lands on a whole zoom level (the quarter snap is for the fit only)", Number.isInteger(z2), z2);
      if (w === 1024) await shot("udx043-subdiv-us-um");
    }
    if (BUGS.includes("044")) {
      // udx.044 (UDX-020): an org's own sourced hq_in country always wins; a parent's country only fills a blank
      await go(null);
      const man = await page.evaluate(async () => { const c = await (await fetch("/current.json", { cache: "no-store" })).json(); return await (await fetch(c.manifest.startsWith("/") ? c.manifest : `/snap/${c.dv}/${c.manifest}`)).json().then(async (m) => m.meta ? { ...(await (await fetch((c.manifest.startsWith("/") ? c.manifest : `/snap/${c.dv}/${c.manifest}`).replace(/[^/]+$/, "") + m.meta)).json()), ...m } : m); }).catch(() => null);
      const bc = man?.brand_country ?? {};
      ok("udx.044 manifest.brand_country: rule says own hq_in always wins; no brand with own hq_in took a parent's country", /udx\.044: always wins/.test(bc.rule ?? "") && !bc.by_reason?.["own hq_in countries disagree"], bc.by_reason);
      const P = async (id) => { await go({ open: id }); await page.waitForFunction(() => !!document.querySelector("#profile h1"), null, { timeout: 15000 }); await page.waitForTimeout(700); return { h: (await page.textContent("#profile h1")) ?? "", t: (await page.evaluate(() => document.querySelector("#profile")?.textContent ?? "")) || "" }; };
      // NTT Docomo USA has no hq_in row in ultredex_main (its dex.org.country us is a zz -> us Wikidata correction, not an HQ), so it still inherits jp
      // udx.045: from snapshot udx045 on, a sourced high/medium dex.change country correction is the org's own country, so the
      // NTT Docomo USA / Claro PR parent checks below only apply to older snapshots (the 045 block checks the new result)
      const v45 = Array.isArray(bc.own_corrections);
      let r = await P("wikidata:Q11236082");
      ok("udx.044 NTT Docomo USA (no own hq_in in the DB) still shows Japan from its parent brand (pre-udx045 snapshot)", v45 || (r.h === "NTT Docomo USA" && r.t.includes("Japan")), r.t.slice(0, 140));
      r = await P("wikidata:Q37158");
      ok("udx.044 Starbucks (own hq_in us) still shows United States", r.h === "Starbucks" && /United States/.test(r.t) && !/Arab Emirates/.test(r.t), r.t.slice(0, 140));
      r = await P("wikidata:Q5123299");
      ok("udx.044 City Market (no own hq_in, parent brand Kroger) unchanged: United States", r.h === "City Market" && r.t.includes("United States"), r.t.slice(0, 140));
      r = await P("wikidata:Q5127725");
      ok("udx.044 Claro Puerto Rico (no own hq_in) keeps Mexico from América Móvil (pre-udx045 snapshot)", v45 || (r.h === "Claro Puerto Rico" && r.t.includes("Mexico")), r.t.slice(0, 140));
    }
    if (BUGS.includes("038")) {
      // udx.038: the county PMTiles layer is on the map only while a US state is picked (no profile open); the home view
      // requests no county tiles at any zoom (counties are only drawn inside the picked state). udx.027 audit: 421.9 KB.
      const reqs = [];
      const onReq = (r) => reqs.push(r.url());
      page.on("request", onReq);
      const cty = () => reqs.filter((u) => /tiles\/county_2024\.[0-9a-f]{8}\.pmtiles/.test(u));
      const sts = () => reqs.filter((u) => /tiles\/states_2024\.[0-9a-f]{8}\.pmtiles/.test(u));
      const hasCty = () => page.evaluate(() => { let n = 0; window.__map.eachLayer((l) => { if (l.options?.zIndex === 2 && l.getContainer) n++; }); return n; });
      await go(null); await page.waitForTimeout(1500);
      ok("udx.038 cold home load: states tiles requested, 0 county tile requests, no county layer on the map", sts().length > 0 && cty().length === 0 && (await hasCty()) === 0, { states: sts().length, county: cty().length });
      await page.evaluate(() => window.__map.setView([40.0, -77.5], 9, { animate: false })); await page.waitForTimeout(1500);
      ok("udx.038 home zoomed in to z9 with no state picked: still 0 county tile requests", cty().length === 0, cty().length);
      reqs.length = 0;
      await go({ gs: "42", q: "school" }); await page.waitForTimeout(1500);
      ok("udx.038 PA picked: county tiles requested and the county layer is on the map", cty().length > 0 && (await hasCty()) === 1, { county: cty().length });
      await clickGeoX(); await page.waitForTimeout(600);
      const s = await S();
      ok("udx.038 clearing the geo filter clears only it (Dex query kept) and removes the county layer", !s.gs && !s.gc && s.q === "school" && (await hasCty()) === 0, { gs: s.gs, q: s.q });
      reqs.length = 0;
      await go({ gs: "42", gc: "42101" }); await page.waitForTimeout(1500);
      ok("udx.038 county picked (Philadelphia): county tiles requested, county layer on the map", cty().length > 0 && (await hasCty()) === 1, cty().length);
      if (w === 390 || w === 1280) await shot("udx038-pa-county");
      page.off("request", onReq);
    }
    if (BUGS.includes("040")) {
      // udx.040: incremental Dex search. After every keystroke (typing, backspacing, filter changes mid-typing) the rows the
      // list holds must equal a fresh full scan (same ids, same order). window.__dexCheck is a read-only QA hook.
      const settle = async (q) => { await page.waitForFunction((q) => window.__dexCheck?.().q === q, q, { timeout: 10000 }); await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30))))); };
      const cmp = async () => page.evaluate(() => { const c = window.__dexCheck(); const li = [...document.querySelectorAll("#list li")].map((e) => e.dataset.id); const same = c.list.length === c.scan.length && c.list.every((x, i) => x === c.scan[i]); const dom = li.length === Math.min(120, c.list.length) && li.every((x, i) => x === c.list[i]); return { q: c.q, n: c.list.length, same, dom }; });
      const typeSeq = async (label, keys, opts = {}) => {
        const bad = []; let steps = 0, last = null;
        const box = page.locator("#q");
        for (const k of keys) {
          if (k === "<filter-dex>") { await page.locator("#dexBtn").click(); await page.waitForSelector("#dexMenu:not([hidden]) .mi"); await page.locator("#dexMenu .mi").nth(1).click(); await page.waitForTimeout(300); if (await page.locator("#dexMenu:not([hidden])").count()) await page.keyboard.press("Escape"); await box.click(); await box.press("End"); }
          else if (k === "<clear-dex>") { await page.locator("#dexX").click(); await box.click(); await box.press("End"); }
          else if (k === "<geo-pa>") { await closeSearch(); await page.locator("#gq").click(); await page.locator("#gq").fill("Pennsylvania"); await waitGeo(".mi"); await page.locator("#gq").press("Enter"); await page.waitForTimeout(300); await openSearch(); await box.click(); await box.press("End"); }
          else if (k === "<clear-geo>") { await clickGeoX(); await box.click(); await box.press("End"); }
          else if (/[^\x00-\x7f]/.test(k)) await page.keyboard.insertText(k); // accented letter: typed as text (no key code)
          else await page.keyboard.press(k);
          const v = await box.inputValue(); await settle(v);
          last = await cmp(); steps++;
          if (!last.same || !last.dom) bad.push(last);
        }
        ok(`udx.040 incremental = full search after every step: ${label}`, bad.length === 0 && (opts.min == null || last.n >= opts.min) && (opts.check ? await opts.check() : true), { steps, last, bad: bad.slice(0, 3) });
      };
      const chars = (t) => [...t].map((c) => (c === " " ? "Space" : c));
      await go(null); await clickQ(); await page.waitForSelector("body[data-full='1']", { timeout: 30000 });
      await typeSeq("type 'philadelphia'", chars("philadelphia"), { min: 1 });
      await page.keyboard.press("Control+A"); await page.keyboard.press("Backspace");
      await typeSeq("type 'starbucks', backspace 5, type 'x', backspace to empty", [...chars("starbucks"), ...Array(5).fill("Backspace"), "x", ...Array(5).fill("Backspace")]);
      await typeSeq("accent fold: 'dona ana' (udx.023)", chars("dona ana"), { min: 1, check: async () => (await page.textContent("#list")).includes("Doña Ana") });
      await page.keyboard.press("Control+A"); await page.keyboard.press("Backspace");
      await typeSeq("accented input 'Lévis' and 'levis'", [...chars("Lévis"), ...Array(5).fill("Backspace"), ...chars("levis")], { min: 1 });
      await page.keyboard.press("Control+A"); await page.keyboard.press("Backspace");
      await typeSeq("typo fallback 'montral' then backspace (udx.021/031)", [...chars("montral"), "Backspace", "Backspace", ...chars("al")]);
      await page.keyboard.press("Control+A"); await page.keyboard.press("Backspace");
      await typeSeq("alias 'usa', backspace, 'u.s.' (whole-query aliases)", [...chars("usa"), ...Array(3).fill("Backspace"), ...chars("u.s.")], { min: 1 });
      await page.keyboard.press("Control+A"); await page.keyboard.press("Backspace");
      await typeSeq("filter changes mid-typing: 'mont' + PA geo + 'go' + Dex chip + 'm' + clear Dex + clear geo + 'ery'", [...chars("mont"), "<geo-pa>", ...chars("go"), "<filter-dex>", "m", "<clear-dex>", "<clear-geo>", ...chars("ery")], { check: async () => {
        // udx.056: the URL follows typing at once until the browser's history-write budget is nearly used (WebKit: 90 per
        // 10 s), then the newest URL is written as soon as the window has room. So the URL is checked once it settles
        // (<= 11 s), not in the same tick; the list itself is checked after every step above.
        const t0 = Date.now();
        for (;;) { const s = await S(); if (s.q === "montgomery" && !s.gs && !s.dex) { if (Date.now() - t0 > 300) console.log(`  note: URL settled after ${Date.now() - t0} ms`); return true; } if (Date.now() - t0 > 11000) return false; await page.waitForTimeout(100); }
      } });
      await go({ gs: "ca-qc" }); await clickQ(); await page.waitForSelector("body[data-full='1']", { timeout: 30000 });
      await typeSeq("QC + 'montral' typo ranks Montréal first (udx.031)", chars("montral"), { check: async () => /Montréal/.test((await page.textContent("#list li:first-child")) ?? "") });
      if (w === 390 || w === 1280) await shot("udx040-qc-montral");
    }
    if (BUGS.includes("045")) {
      // udx.045 (UDX-020 ruling): a sourced high/medium dex.change country correction is the org's own country (beats a parent);
      // change 73 (Holiday Inn Express) and 80 (Park Plaza) are on the exporter's hold list (needs-source) and stay blank
      await go(null);
      const man = await page.evaluate(async () => { const c = await (await fetch("/current.json", { cache: "no-store" })).json(); const mu = c.manifest; const m = await (await fetch(mu)).json(); return m.meta ? { ...(await (await fetch(mu.replace(/[^/]+$/, "") + m.meta)).json()), ...m } : m; }).catch(() => null);
      const bc = man?.brand_country ?? {};
      const held = (bc.held_corrections ?? []).map((x) => x.change_id).sort((a, b) => a - b).join(",");
      ok("udx.045 manifest: rule names sourced corrections; hold list is exactly changes 73,80 (needs-source)", /udx\.045/.test(bc.rule ?? "") && held === "73,80" && (bc.held_corrections ?? []).every((x) => x.status === "needs-source"), { held, n_own: (bc.own_corrections ?? []).length });
      const P = async (id) => { await go({ open: id }); await page.waitForFunction(() => !!document.querySelector("#profile h1"), null, { timeout: 15000 }); await page.waitForTimeout(700); return { h: (await page.textContent("#profile h1")) ?? "", k: (await page.evaluate(() => document.querySelector("#profile .kind")?.textContent ?? "")) || "" }; };
      for (const [id, n, was] of [["wikidata:Q11236082", "NTT Docomo USA", "Japan"], ["wikidata:Q6327703", "KDDI Mobile", "Japan"], ["wikidata:Q136655357", "Lycamobile USA", "United Kingdom"]]) {
        const r = await P(id);
        ok(`udx.045 ${n} shows United States (own sourced correction beats parent ${was})`, r.h === n && /United States/.test(r.k) && !r.k.includes(was), r.k);
      }
      {
        // US territories show their own name as the place label and keep country `us` in data and filters.
        const id = "wikidata:Q5127725", n = "Claro Puerto Rico", was = "Mexico";
        const r = await P(id);
        const row = await page.evaluate(async (id) => {
          const c = await (await fetch("/current.json", { cache: "no-store" })).json();
          const base = c.manifest.replace(/[^/]+$/, "");
          const m = await (await fetch(c.manifest)).json();
          const sh = [...new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(id)))].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 2);
          const abs = (rel) => (rel.startsWith("/") ? rel : base + rel);
          const prof = (await (await fetch(abs(m.shards[sh]))).json())[id] ?? {};
          const dex = (await (await fetch(abs(m.files_lazy.dex))).json()).find((x) => x.i === id) ?? {};
          return { place: prof.place ?? "", country: prof.country ?? "", dc: dex.c ?? "", dp: dex.p ?? "" };
        }, id).catch((e) => ({ err: String(e), place: "", country: "", dc: "", dp: "" }));
        const shown = r.k.split(" · ").at(-1);
        ok(`udx.045 ${n} place label Puerto Rico, country us (own sourced correction beats parent ${was})`, r.h === n && shown === "Puerto Rico" && row.place === "Puerto Rico" && row.dp === "Puerto Rico" && row.country === "us" && row.dc === "us" && !r.k.includes(was), { k: r.k, ...row });
      }
      for (const [id, n] of [["wikidata:Q5880423", "Holiday Inn Express"], ["wikidata:Q2052550", "Park Plaza Hotels & Resorts"]]) {
        const r = await P(id);
        ok(`udx.045 ${n} (held, needs-source) has no country`, r.h === n && r.k.trim() === "Brand", r.k);
      }
      for (const [id, n] of [["wikidata:Q37158", "Starbucks"], ["wikidata:Q5123299", "City Market"]]) {
        const r = await P(id);
        ok(`udx.045 ${n} still United States`, r.h === n && /United States/.test(r.k), r.k);
      }
    }
    if (BUGS.includes("047")) {
      // udx.047: an inline script in index.html fetches /current.json, the manifest and the 4 boot files early (window.__udxPre,
      // consumed by getJSON). Each must be requested exactly once on a cold load, with no preload console warning, and the list must render the same as a load with the hints stripped out.
      const p2 = await ctx.newPage();
      const warns = [];
      p2.on("console", (m) => { if (/preload/i.test(m.text())) warns.push(m.type() + ": " + m.text()); });
      const reqs = [];
      p2.on("request", (r) => reqs.push(r.url()));
      // udx.059: since udx.055 the list head also shows "N locations on the map", filled in when the points layer has drawn
      // (after data-map=1), so read the list once the head is stable (same text 400 ms apart, max 6 s) on both loads.
      // udx.063 UDX-031: a 400 ms stable pair alone could be read before the full Dex index arrived (WebKit 390 under memory
      // pressure: no-hints head without "· N locations on the map", logs/udx073). The note is empty while the points are partial
      // (udx.058) and fills about 0.1 s after body[data-full=1] (logs/udx074/probe047-*.log), so wait for that end state first:
      // full index in, points built from it (__mapPts not partial, mode not "none"), then the stable read. Mirrors UDX-029 (051).
      const end047 = () => p2.waitForFunction(() => document.body.dataset.full === "1" && window.__mapPts && window.__mapPts.mode !== "none" && !window.__mapPts.partial, null, { timeout: 30000 }).catch(() => {});
      const listOf = async () => { await end047(); let prev = null; for (let i = 0; i < 15; i++) { const cur = await listOf0(); if (prev && JSON.stringify(prev) === JSON.stringify(cur)) return cur; prev = cur; await p2.waitForTimeout(400); } return prev; };
      const listOf0 = () => p2.evaluate(() => ({ head: document.querySelector("#listHead")?.textContent ?? "", count: document.querySelector("#count")?.textContent ?? "", rows: [...document.querySelectorAll("#list > li")].slice(0, 40).map((li) => li.textContent.trim()) }));
      await p2.goto(BASE + "/"); await p2.waitForSelector("body[data-ready='1'][data-map='1']", { timeout: 30000 });
      const hints = await p2.evaluate(() => { const sc = [...document.querySelectorAll("head script")].find((e) => e.textContent.includes("__udxPre")); const m = sc && /\[[^\]]*\]/.exec(sc.textContent); const ci = sc && /;window\.__udxCur=(\{[^<]*?\})(?=;Promise\.|$)/.exec(sc.textContent); return { urls: m ? JSON.parse(m[0]) : [], left: Object.keys(window.__udxPre ?? { missing: 1 }).length, cur: ci ? JSON.parse(ci[1]) : null, curLeft: window.__udxCur ? 1 : 0 }; });
      const boot = await p2.evaluate(async () => { const c = await (await fetch("/current.json", { cache: "no-store" })).json(); const m = await (await fetch(c.manifest)).json(); const b = c.manifest.replace(/[^/]+$/, ""); const f = m.files; return ["/current.json", c.manifest, ...[f.dex_head ?? f.dex, f.topics, f.geo_index.replace(/\.json$/, ".boot.json")].map((r) => (r.startsWith("/") ? r : b + r))]; });
      const withHints = await listOf();
      await p2.waitForTimeout(4500); // Chromium warns about unused preloads ≈3 s after load
      const n = (u) => reqs.filter((x) => new URL(x).pathname === u).length;
      // the 2 extra fetches above (current.json no-store + manifest) happen after ready; count only what boot requested
      const counts = Object.fromEntries(boot.map((u, i) => [u, n(u) - (i < 2 ? 1 : 0)]));
      // dex072 (udx164): index.html may carry current.json inline (window.__udxCur) instead of early-fetching it; then the hint
      // list is the other 4 boot files, the inline copy must equal the served current.json, boot must consume it, and boot must
      // not request /current.json at all (0 requests besides the test's own no-store fetch).
      const curRaw = await p2.evaluate(async () => (await fetch("/current.json", { cache: "no-store" })).json()); /* udx168: no -= 1 here: counts was taken before this fetch (it gave -1 = boot made 0 current.json requests) */
      const inl = !!hints.cur, wantHints = inl ? boot.slice(1) : boot;
      ok("udx.047 index.html early-fetches exactly current.json (or carries it inline, dex072), the manifest and the boot files (udx.049: 3, people is not one), and boot consumed all", hints.urls.length === wantHints.length && hints.urls.join() === wantHints.join() && hints.left === 0 && (!inl || (JSON.stringify(hints.cur) === JSON.stringify(curRaw) && hints.curLeft === 0)), { urls: hints.urls.join(","), left: hints.left, inline: inl, curLeft: hints.curLeft });
      ok("udx.047 cold load: each boot file requested exactly once (early fetch reused by boot; inline current.json: 0)", Object.entries(counts).every(([u, c]) => c === (inl && u === "/current.json" ? 0 : 1)), counts);
      // dex070 (udx151): index.html may also start the map assets (/lib/leaflet.*, /listpts.js) once the boot fetches answered.
      // They are the only other early fetches allowed: each requested exactly once and none before all 5 boot files were requested.
      { const fi = (u) => reqs.findIndex((x) => new URL(x).pathname === u), MAPA = ["/lib/leaflet.css", "/lib/leaflet.js", "/listpts.js"];
        const bootReq = hints.cur ? boot.slice(1) : boot, lastBoot = Math.max(...bootReq.map(fi)), mi = Object.fromEntries(MAPA.map((u) => [u, [fi(u), n(u)]]));
        ok("udx.047 map assets (/lib/leaflet.*, /listpts.js) after the boot files, each requested exactly once", bootReq.every((u) => fi(u) >= 0) && MAPA.every((u) => mi[u][0] > lastBoot && mi[u][1] === 1), { lastBoot, map: JSON.stringify(mi) }); }
      ok("udx.047 no preload console warning (not used / credentials mismatch)", warns.length === 0, warns.slice(0, 2).join(" | "));
      // same page without hints: strip the UDX-PRELOAD block from the served HTML
      await p2.route(BASE + "/", async (r) => { const res = await r.fetch(); const html = (await res.text()).replace(/<!-- UDX-PRELOAD -->[\s\S]*?<!-- \/UDX-PRELOAD -->/, ""); await r.fulfill({ response: res, body: html, headers: { ...res.headers(), "content-encoding": "", "content-length": String(Buffer.byteLength(html)) } }); });
      await p2.goto("about:blank"); await p2.goto(BASE + "/"); await p2.waitForSelector("body[data-ready='1'][data-map='1']", { timeout: 30000 });
      const noHints = await listOf();
      const hintsNow = await p2.evaluate(() => (window.__udxPre ? 1 : 0) + document.querySelectorAll('link[rel="preload"]').length);
      ok("udx.047 list renders the same with and without the hints (head, count, first rows)", hintsNow === 0 && withHints.rows.length > 0 && JSON.stringify(withHints) === JSON.stringify(noHints), { rows: withHints.rows.length, head: withHints.head.slice(0, 90), headNoHints: noHints.head.slice(0, 90), countSame: withHints.count === noHints.count, rowsSame: JSON.stringify(withHints.rows) === JSON.stringify(noHints.rows) });
      if (w === 390 || w === 1280) await p2.screenshot({ path: `${OUT}${engine}-udx047-home-${w}.png` });
      await p2.close();
    }
    if (BUGS.includes("048")) {
      // udx.048: map start after the list is ready runs in slices under 50 ms (no long task from Leaflet's arrival to
      // data-map), and the map then looks exactly like the udx.047 order (map drawn inside boot, then fitted).
      // Mode "boot": dex-head is held 1.5 s so Leaflet is there before the first render (boot() draws: the udx.047 path, unchanged).
      // Mode "late": leaflet.js is held 1.5 s so it arrives after ready (startMap() draws: the sliced udx.048 path).
      // Chromium: CPU 4x (perf.mjs phone) + PerformanceObserver longtask. WebKit (no longtask API): largest gap between
      // animation frames that starts between Leaflet's load event and data-map, at 1x CPU (the first tile paints after
      // data-map are tile decode/draw, unchanged by udx.048 and not part of this check).
      const PROBE048 = () => {
        const P = (window.__p48 = { lt: [], raf: [], ready: null, map: null, mapAtReady: null, load: null });
        // Leaflet's load event, seen in the capture phase (before the app's own onload, so before any map code runs)
        document.addEventListener("load", (e) => { if (P.load == null && /\/lib\/leaflet\.js$/.test(e.target?.src ?? "")) P.load = performance.now(); }, true);
        try { new PerformanceObserver((l) => { for (const e of l.getEntries()) P.lt.push([e.startTime, e.duration]); }).observe({ type: "longtask", buffered: true }); } catch {}
        const f = (t) => { P.raf.push(t); if (P.map == null || t < P.map + 300) requestAnimationFrame(f); }; requestAnimationFrame(f);
        new MutationObserver(() => { const b = document.body; if (!b) return; if (P.ready == null && b.dataset.ready === "1") { P.ready = performance.now(); P.mapAtReady = !!window.__map; } if (P.map == null && b.dataset.map === "1") P.map = performance.now(); })
          .observe(document, { attributes: true, subtree: true, attributeFilter: ["data-ready", "data-map"] });
      };
      const load48 = async (o, mode) => {
        const p3 = await ctx.newPage(); await p3.addInitScript(PROBE048);
        const hold = mode === "boot" ? /\/search\/dex-head\.[0-9a-f]+\.json$/ : /\/lib\/leaflet\.js$/;
        await p3.route(hold, async (r) => { await new Promise((z) => setTimeout(z, 1500)); await r.continue(); });
        let cdp = null;
        if (mode === "late" && engine === "chromium") { cdp = await ctx.newCDPSession(p3); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 }); }
        await p3.goto(BASE + "/" + (o ? hash(o) : "")); await p3.waitForSelector("body[data-ready='1'][data-map='1']", { timeout: 40000 });
        const pr = await p3.evaluate(() => { const P = window.__p48; const lf = performance.getEntriesByType("resource").find((e) => /\/lib\/leaflet\.js$/.test(e.name)); const a = lf ? lf.responseEnd : 0;
          const L0 = P.load ?? a; const lt = P.lt.filter(([s, d]) => s + d > L0 && s <= P.map + 50).map(([s, d]) => (s < L0 ? [s, d, s + d - L0] : [s, d, d])); let gap = 0; for (let i = 1; i < P.raf.length; i++) if (P.raf[i] > L0 && P.raf[i - 1] < P.map) gap = Math.max(gap, P.raf[i] - Math.max(P.raf[i - 1], L0));
          return { a: Math.round(a), load: Math.round(P.load ?? -1), ready: Math.round(P.ready), map: Math.round(P.map), mapAtReady: P.mapAtReady, lt: lt.map(([s, d, m]) => [Math.round(s), Math.round(d), Math.round(m)]), gap: Math.round(gap) }; });
        if (cdp) await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
        await p3.waitForTimeout(1800); // tiles settle
        const st = await p3.evaluate(() => { const m = window.__map; const c = m.getCenter(); let n = 0, gj = 0; m.eachLayer((l) => { n++; if ((l instanceof L.GeoJSON && !l.options.fm1) || (l instanceof L.GridLayer && (l.options.zIndex === 3 || (l.options.zIndex === 2 && l.options.over && l.options.over())))) gj++; }); /* udx.059: + the udx.055 states-PMTiles outline layer (zIndex 3), or (udx.057) the county layer that strokes it */
          return { z: m.getZoom(), c: [c.lat.toFixed(6), c.lng.toFixed(6)], layers: n, outlines: gj, tiles: [...document.querySelectorAll("#map canvas")].filter((e) => e.width > 0).length }; });
        const png = (await p3.screenshot()).toString("base64");
        return { p3, pr, st, png };
      };
      const diffPx = (a, b) => page.evaluate(async ([a, b]) => { const im = async (s) => { const i = new Image(); i.src = "data:image/png;base64," + s; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const x = c.getContext("2d"); x.drawImage(i, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; };
        const [x, y] = [await im(a), await im(b)]; if (x.length !== y.length) return -1; let n = 0; for (let i = 0; i < x.length; i += 4) if (x[i] !== y[i] || x[i + 1] !== y[i + 1] || x[i + 2] !== y[i + 2]) n++; return n; }, [a, b]);
      for (const [name, o] of [["home", null], ["state PA", { gs: "42" }], ["county Philadelphia", { gs: "42", gc: "42101" }]]) {
        const A = await load48(o, "boot"), B = await load48(o, "late");
        ok(`udx.048 ${name}: late Leaflet takes the post-ready path, the 047-order load draws inside boot`, A.pr.mapAtReady === true && B.pr.mapAtReady === false && B.pr.a > B.pr.ready, { boot: A.pr.mapAtReady, late: B.pr.mapAtReady, leaflet: B.pr.a, ready: B.pr.ready });
        // [start, duration, ms of it after Leaflet's load event]: Leaflet's own script evaluation shares a task with its load
        // event (info only, the library itself); map code must not run in that task (≤ 5 ms after load) or in any task over 50 ms.
        if (engine === "chromium") ok(`udx.048 ${name}: map start has no long task over 50 ms after Leaflet's load event, none of it in Leaflet's evaluation task (CPU 4x)`, B.pr.load > 0 && B.pr.lt.every(([s, d, m]) => (s < B.pr.load ? m <= 5 : d <= 50)), { lt: B.pr.lt, load: B.pr.load, map: B.pr.map });
        else ok(`udx.048 ${name}: no frame gap over 50 ms from Leaflet's load event to data-map (WebKit, no longtask API; Leaflet's own evaluation before its load event not counted)`, B.pr.load > 0 && B.pr.gap <= 50, { gap: B.pr.gap, load: B.pr.load, map: B.pr.map });
        let d = await diffPx(A.png, B.png), d0 = d;
        // UDX-037 (udx174): WebKit only, a few px can differ at a tile seam when tiles finish in another order. Re-shoot both
        // pages once after another settle; still >0 passes only if ≤ 4 px (WebKit) and is logged. Chromium stays exact (0 px).
        if (d > 0 && engine === "webkit") { await A.p3.waitForTimeout(800); await B.p3.waitForTimeout(100);
          d = await diffPx((await A.p3.screenshot()).toString("base64"), (await B.p3.screenshot()).toString("base64"));
          console.log(`NOTE udx.048 ${name} webkit diffPx ${d0} -> ${d} after re-shoot (UDX-037 tolerance 4 px)`); }
        const dOk = d === 0 || (engine === "webkit" && d > 0 && d <= 4);
        // tiles: the late path fits before adding tile layers, so it may hold fewer (off-screen, start-view) tile canvases, never more
        const same = (x) => JSON.stringify({ ...x, tiles: 0 });
        ok(`udx.048 ${name}: map identical to the udx.047 order (view, layers, outline count, pixels; tile canvases ≤)`, same(A.st) === same(B.st) && B.st.tiles > 0 && B.st.tiles <= A.st.tiles && dOk && (o ? A.st.outlines === 1 : A.st.outlines === 0), { boot: A.st, late: B.st, diffPx: d, diffPx0: d0 });
        if (w === 390 || w === 1280) { writeFileSync(`${OUT}${engine}-udx048-${name.split(" ")[0]}-late-${w}.png`, Buffer.from(B.png, "base64")); }
        await A.p3.close(); await B.p3.close();
      }
    }
    if (BUGS.includes("049")) {
      // udx.049: people.json is not a boot file. It is requested only after data-ready (or at boot for a deep link into
      // People); while it loads the People tab shows "Loading people…" (no list, no "0 people", no "Nothing matches", no
      // office counts); search text and an office choice made meanwhile apply when it arrives; after load the People tab,
      // its count and the office menu counts are identical to udx.048 (ffe1844 app.js + index.html served on this port).
      const REF = refDir("/tmp/udx049-ref048"); // udx.048 bundle built from git (local only)
      if (!existsSync(`${REF}/app.js`)) {
        execSync(`rm -rf ${REF} && mkdir -p ${REF}/src && git -C .. archive ffe1844 src/web public/index.html | tar -x -C ${REF}`);
        execSync(`../node_modules/.bin/esbuild ${REF}/src/web/main.ts --bundle --format=iife --target=es2020 --minify --outfile=${REF}/app.js --log-level=error`);
      }
      const PROBE049 = () => {
        const P = (window.__p49 = { ready: null, people: null, bad: [] });
        new MutationObserver(() => {
          const b = document.body; if (!b) return;
          if (P.ready == null && b.dataset.ready === "1") P.ready = performance.now();
          if (P.people == null && b.dataset.people === "1") P.people = performance.now();
          if (b.dataset.people !== "1" && b.dataset.ready === "1") for (const id of ["count", "listHead", "listMore", "dexMenu"]) {
            const t = document.getElementById(id)?.textContent ?? "";
            if (/(^|\D)0 people|Nothing matches/.test(t)) P.bad.push(id + ": " + t.slice(0, 60));
          }
          if (b.dataset.people !== "1") { const n = [...document.querySelectorAll("#dexMenu .mi .n")].map((e) => e.textContent).join(""); if (n) P.bad.push("office counts before load: " + n); }
        }).observe(document, { attributes: true, childList: true, characterData: true, subtree: true });
      };
      const PEOPLE_RE = /\/search\/people\.[0-9a-f]+\.json$/;
      const snap49 = (p) => p.evaluate(() => ({ view: document.querySelector("#tPeople")?.classList.contains("on"), head: document.querySelector("#listHead")?.textContent ?? "", count: document.querySelector("#count")?.textContent ?? "",
        more: document.querySelector("#listMore")?.textContent ?? "", rows: [...document.querySelectorAll("#list > li")].slice(0, 40).map((li) => li.dataset.id + "|" + li.textContent.trim()), n: document.querySelectorAll("#list > li").length }));
      // udx.061: shared stable read + diff summary for the udx.049 compares.
      const stable49x = async (p) => { let prev = null; for (let i = 0; i < 15; i++) { const cur = await snap49(p); if (prev && JSON.stringify(prev) === JSON.stringify(cur)) return cur; prev = cur; await p.waitForTimeout(400); } return prev; };
      const diff49 = (a, b, am = [], bm = []) => { if (JSON.stringify(a) === JSON.stringify(b) && am.join() === bm.join()) return {}; const d = {}; for (const k of ["view", "head", "count", "more", "n"]) if (a[k] !== b[k]) d[k] = [a[k], b[k]]; const i = a.rows.findIndex((r, j) => r !== b.rows[j]); if (i >= 0 || a.rows.length !== b.rows.length) d.row = [i, a.rows[i], b.rows[i], a.rows.length, b.rows.length]; if (am.join() !== bm.join()) d.menus = [am.join(" | "), bm.join(" | ")]; return { diff: d }; };
      // udx.061: page-independent view of a snapshot. The list can render its 2nd page of 120 by itself during a load (an
      // IntersectionObserver entry queued while the list was still empty is delivered after the first page is in; seen in the
      // udx.056 reference itself, logs/udx061), so rendered row count and the 'Showing N of M' number are not compared;
      // view, head, count, total M and the first 40 rows are. diff49 still reports n/more when they differ.
      const pg49 = (x) => ({ ...x, n: x.n > 0, more: x.more.replace(/^Showing [\d,]+ of/, "Showing # of") });
      const menu49 = async (p) => { await p.click("#dexBtn"); await p.waitForSelector("#dexMenu:not([hidden]) .mi", { timeout: 15000 }); await p.waitForTimeout(200); const m = await p.evaluate(() => [...document.querySelectorAll("#dexMenu .mi")].map((e) => e.textContent.trim())); await p.keyboard.press("Escape"); return m; };
      const open49 = async ({ o = null, hold = 0, ref = false, fail = 0 } = {}) => {
        const p = await ctx.newPage(); await p.addInitScript(PROBE049);
        const reqs = []; p.on("request", (r) => reqs.push(new URL(r.url()).pathname));
        if (ref) {
          await routeRef(p, REF);
        }
        let fails = fail, held = 0;
        if (hold || fail) await p.route(PEOPLE_RE, async (r) => { held++; if (fails > 0) { fails--; return r.fulfill({ status: 503, body: "held" }); } await new Promise((z) => setTimeout(z, hold)); await r.continue(); });
        await p.goto(BASE + "/" + (o ? hash(o) : ""));
        return { p, reqs, held: () => held };
      };
      const ready49 = (p) => p.waitForSelector("body[data-ready='1'][data-map='1']", { timeout: 40000 });
      const people49 = (p) => p.waitForSelector("body[data-people='1']", { timeout: 40000 });
      // 1. cold home: people.json not in the early-fetch list and requested only after ready; then loads by itself
      {
        const { p } = await open49(); await ready49(p); await people49(p);
        const r = await p.evaluate(() => { const e = performance.getEntriesByType("resource").filter((x) => /\/search\/people\./.test(x.name)); const sc = [...document.querySelectorAll("head script")].find((x) => x.textContent.includes("__udxPre")); return { n: e.length, start: e[0]?.startTime ?? -1, ready: window.__p49.ready, people: window.__p49.people, hinted: !!sc && /people\./.test(sc.textContent) }; });
        ok("udx.049 people.json is not early-fetched and is requested once, only after data-ready, then loads by itself", !r.hinted && r.n === 1 && r.start >= r.ready, { hinted: r.hinted, n: r.n, start: Math.round(r.start), ready: Math.round(r.ready), people_after_ready: Math.round(r.people - r.ready) });
        await p.close();
      }
      // 2. slow people (3 s): People opened early shows the loading line; search + office chosen meanwhile apply on arrival
      {
        const { p } = await open49({ hold: 6000 }); await ready49(p);
        await p.click("#tPeople"); await p.waitForTimeout(150);
        const w1 = await snap49(p);
        const line = await p.evaluate(() => { const e = document.querySelector("#peopleWait"); return e ? { t: e.textContent, cls: e.className, spin: !!document.querySelector("#listView .spinner, #listView [class*=spin]") } : null; });
        ok("udx.049 People opened early: 'Loading people…' line (muted text, no spinner), no list, count shows the loading line", w1.view && line?.t === "Loading people…" && /muted/.test(line.cls) && !line.spin && w1.n === 0 && w1.count === "Loading people…" && w1.more === "", { line, count: w1.count, n: w1.n });
        if (w === 390 || w === 1280) await p.screenshot({ path: `${OUT}${engine}-udx049-loading-${w}.png` });
        const m = await menu49(p);
        ok("udx.049 office menu while loading: the 8 choices (incl. party), no counts", m.length === 8 && m.every((t) => !/\d/.test(t)), m.join(" | "));
        await p.click("#dexBtn"); await p.waitForSelector("#dexMenu:not([hidden]) .mi"); await p.click('#dexMenu .mi[data-v="us_house"]');
        await (async () => { if (!(await p.evaluate(() => document.body.classList.contains("srchfs")))) { await p.locator("#bSearch").click(); await p.waitForFunction(() => document.body.classList.contains("srchfs")); } })(); await p.locator("#q").fill("john");
        await p.waitForTimeout(150);
        const w2 = await snap49(p);
        const S49 = (pg) => pg.evaluate(() => { const m = /#s=([A-Za-z0-9_-]+)/.exec(location.hash); return m ? JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/-/g, "+").replace(/_/g, "/"))))) : {}; });
        const st = await S49(p);
        await people49(p); await p.waitForTimeout(400);
        const after = await snap49(p); const bad = await p.evaluate(() => window.__p49.bad);
        const stAfter = await S49(p);
        await p.close();
        const R = await open49({ o: { view: "people", office: "us_house", q: "john" } }); await ready49(R.p); await people49(R.p); await R.p.waitForTimeout(400);
        const ref = await snap49(R.p); await R.p.close();
        ok("udx.049 search 'john' + U.S. House chosen while loading: still the loading line, then applied on arrival with no retyping (same as a fresh load of that state)", w2.count === "Loading people…" && st.q === "john" && st.office === "us_house" && stAfter.q === "john" && after.n > 0 && JSON.stringify(after) === JSON.stringify(ref), { during: w2.count, after: after.count, ref: ref.count, q: [st.q, st.office, stAfter.q], diff: Object.keys(after).filter((k) => JSON.stringify(after[k]) !== JSON.stringify(ref[k])).map((k) => k + "=" + JSON.stringify(after[k]).slice(0, 80) + " vs " + JSON.stringify(ref[k]).slice(0, 80)) });
        ok("udx.049 no '0 people', 'Nothing matches' or office counts before the people file arrives", bad.length === 0, bad.slice(0, 3).join(" | "));
      }
      // 3. deep link straight to People (people held 1.5 s): waits for the file, then shows the list
      {
        const o = { view: "people", gs: "42" };
        const D = await open49({ o, hold: 1500 }); await ready49(D.p);
        const atReady = await snap49(D.p); const bad = await D.p.evaluate(() => window.__p49.bad); await D.p.close();
        const R = await open49({ o, ref: true }); await ready49(R.p); await R.p.waitForTimeout(300); const ref = await snap49(R.p); await R.p.close();
        ok(`udx.049 deep link to People (PA): ready only after people arrives, list identical to ${refName("udx.048")}, no early flash`, atReady.n > 0 && JSON.stringify(atReady) === JSON.stringify(ref) && bad.length === 0, { count: atReady.count, ref: ref.count, bad: bad.slice(0, 2) });
      }
      // 4. people fails once: retried and shown; fails twice: plain error line, nothing fabricated
      {
        const A = await open49({ fail: 1 }); await ready49(A.p); await people49(A.p); await A.p.click("#tPeople"); await A.p.waitForTimeout(300);
        const a = await snap49(A.p); ok("udx.049 one failed people request: retried once, People list shows", a.n > 0 && A.held() === 2, { n: a.n, requests: A.held() }); await A.p.close();
        const B = await open49({ fail: 2 }); await ready49(B.p); await B.p.waitForSelector("body[data-people='err']", { timeout: 20000 }); await B.p.click("#tPeople"); await B.p.waitForTimeout(300);
        const b = await snap49(B.p); const m = await menu49(B.p);
        ok("udx.049 two failed people requests: plain error line, no list, no count, no office counts, no third request", b.n === 0 && b.count === "Could not load the people list." && /Could not load the people list\./.test(b.head) && m.every((t) => !/\d/.test(t)) && B.held() === 2, { count: b.count, n: b.n, requests: B.held() });
        await B.p.close();
        errors.splice(0, errors.length, ...errors.filter((e) => !/503|people index/.test(e))); // the 2 simulated 503s
      }
      // 5. after load (lazy path: home, people arrives, then People via the UI): list, count and office menu counts identical
      // to udx.048 opened on the same state; plus a county deep link
      for (const [o, ui] of [[{ view: "people" }, {}], [{ view: "people", office: "us_senate" }, { office: "us_senate" }], [{ view: "people", q: "smith", office: "cand" }, { office: "cand", q: "smith" }], [{ view: "people", gs: "06", gc: "06037" }, null]]) {
        const N = await open49({ o: ui ? null : o }); await ready49(N.p); await people49(N.p);
        if (ui) {
          await N.p.click("#tPeople"); await N.p.waitForTimeout(200);
          if (ui.office) { await N.p.click("#dexBtn"); await N.p.waitForSelector("#dexMenu:not([hidden]) .mi"); await N.p.click(`#dexMenu .mi[data-v="${ui.office}"]`); }
          if (ui.q) { await (async () => { if (!(await N.p.evaluate(() => document.body.classList.contains("srchfs")))) { await N.p.locator("#bSearch").click(); await N.p.waitForFunction(() => document.body.classList.contains("srchfs")); } })(); await N.p.locator("#q").fill(ui.q); }
        }
        // udx.061: read once stable (same snapshot 400 ms apart, max 6 s) instead of one read after a fixed 400 ms; a single
        // read failed on 8915 vs its own udx.056 bundle (logs/udx061). On a fail the info now shows where the two reads differ.
        await N.p.waitForTimeout(400);
        const a = await stable49x(N.p); const am = await menu49(N.p); await N.p.close();
        const R = await open49({ o, ref: true }); await ready49(R.p); await R.p.waitForTimeout(400);
        const b = await stable49x(R.p); const bm = await menu49(R.p); await R.p.close();
        // dex079: party filter rows (Democrats/Republicans/Other) are additive; compare legacy 5 office choices only
        const legacy = (ms) => ms.filter((x) => !/Democrats|Republicans|Other \/ Independent/.test(x));
        ok(`udx.049 after load ${JSON.stringify(o)}${ui ? " (via UI)" : " (deep link)"}: People list, count and office menu counts identical to ${refName("udx.048")}`, a.n > 0 && JSON.stringify(pg49(a)) === JSON.stringify(pg49(b)) && legacy(am).join() === legacy(bm).join(), { count: a.count, ref: b.count, ...diff49(a, b, legacy(am), legacy(bm)), menu: am.join(" | ") });
      }
      // 6. Dex home untouched: list/count identical to udx.048
      {
        // udx.060: the home list head's "N locations on the map" (udx.055) is written when the points layer draws, after
        // data-map=1, so both loads are read once stable (same snapshot 400 ms apart, max 6 s), as udx.047 does since udx.059.
        // It failed once on 8915 itself against its own udx.056 bundle (gate udx060 Chromium 1280): a timing read, not a diff.
        const stable49 = async (p) => { let prev = null; for (let i = 0; i < 15; i++) { const cur = await snap49(p); if (prev && JSON.stringify(prev) === JSON.stringify(cur)) return cur; prev = cur; await p.waitForTimeout(400); } return prev; };
        const N = await open49(); await ready49(N.p); const a = await stable49(N.p); await N.p.close();
        const R = await open49({ ref: true }); await ready49(R.p); const b = await stable49(R.p); await R.p.close();
        const same = JSON.stringify(a) === JSON.stringify(b);
        ok(`udx.049 Dex home list and count identical to ${refName("udx.048")}`, a.n > 0 && same, same ? { count: a.count } : { count: a.count, ref: b.count, head: a.head, refHead: b.head, n: a.n, refN: b.n, more: a.more, refMore: b.more });
      }
    }
    if (BUGS.includes("050")) {
      // udx.050: the geo index boots slim (<geo-index>.boot.json: default, nation, states); the counties part
      // (<geo-index>.counties.json) is requested only after data-ready. Until it lands a Geo search shows a plain grey
      // "Loading places…" line (never "No match" or a list); typed text applies on arrival; county deep links wait and work;
      // one retry, then "Could not load places.". Boot screen, map and Geo results after load are identical to udx.049
      // (5eee8e5 app.js + index.html served on this port).
      const REF = refDir("/tmp/udx050-ref049");
      if (!existsSync(`${REF}/app.js`)) {
        execSync(`rm -rf ${REF} && mkdir -p ${REF}/src && git -C .. archive 5eee8e5 src/web public/index.html | tar -x -C ${REF}`);
        // udx.049's index.html early-fetched the full geo-index; regenerate nothing: its hint block is used as built at 5eee8e5
        execSync(`../node_modules/.bin/esbuild ${REF}/src/web/main.ts --bundle --format=iife --target=es2020 --minify --outfile=${REF}/app.js --log-level=error`);
      }
      const CTY_RE = /\/geo-index\.[0-9a-f]+\.counties\.json$/;
      const PROBE050 = () => {
        const P = (window.__p50 = { ready: null, geo: null, bad: [] });
        new MutationObserver(() => {
          const b = document.body; if (!b) return;
          if (P.ready == null && b.dataset.ready === "1") P.ready = performance.now();
          if (P.geo == null && b.dataset.geo === "1") P.geo = performance.now();
          if (b.dataset.geo !== "1") { const t = document.getElementById("geoMenu")?.textContent ?? ""; if (/No match|0 places/.test(t)) P.bad.push(t.slice(0, 60)); }
        }).observe(document, { attributes: true, childList: true, characterData: true, subtree: true });
      };
      const open50 = async ({ o = null, hold = 0, ref = false, fail = 0 } = {}) => {
        const p = await ctx.newPage(); await p.addInitScript(PROBE050);
        const reqs = []; p.on("request", (r) => reqs.push(new URL(r.url()).pathname));
        if (ref) {
          await routeRef(p, REF);
        }
        let fails = fail, held = 0;
        if (hold || fail) await p.route(CTY_RE, async (r) => { held++; if (fails > 0) { fails--; return r.fulfill({ status: 503, body: "held" }); } await new Promise((z) => setTimeout(z, hold)); await r.continue(); });
        await p.goto(BASE + "/" + (o ? hash(o) : ""));
        return { p, reqs, held: () => held };
      };
      const ready50 = (p) => p.waitForSelector("body[data-ready='1'][data-map='1']", { timeout: 40000 });
      const geo50 = (p) => p.waitForSelector("body[data-geo='1']", { timeout: 40000 });
      const menu50 = (p) => p.evaluate(() => ({ wait: (document.querySelector("#geofs #geoWait") || document.querySelector("#geoWait"))?.textContent ?? null, none: (document.body.classList.contains("geofs") ? document.querySelector("#geofs [data-none]") : document.querySelector("#geoMenu [data-none]"))?.textContent ?? null, items: [...(document.body.classList.contains("geofs") ? document.querySelectorAll("#geofs .mi, #geofs .mh") : document.querySelectorAll("#geoMenu .mi, #geoMenu .mh"))].map((e) => (e.dataset.k ?? "h") + "|" + e.textContent.trim()) }));
      const typeGeo = async (p, q) => { await p.locator("#gq").click(); await p.locator("#gq").fill(q); await p.waitForTimeout(250); return menu50(p); };
      const QS = ["montgomery", "wash", "cook", "alaska", "york", "san", "orange co", "puerto"];
      const shot = async (p) => { await p.waitForLoadState("networkidle").catch(() => {}); await p.waitForTimeout(1200); await p.evaluate(() => { const b = document.getElementById("build"); if (b) { b.textContent = "udx.000"; b.style.visibility = "hidden"; } }); /* the build label differs by design (udx.049 vs udx.050); udx.064: same placeholder text in both, since a hidden label still takes width and a longer one (udx.058b) narrowed #count and moved its ellipsis */ return (await p.screenshot()).toString("base64"); };
      // pixel comparison in the browser (no PNG lib): number of differing pixels between two screenshots
      const pxDiff = (p, a, b) => p.evaluate(async ([a, b]) => { const im = async (s) => { const i = new Image(); i.src = "data:image/png;base64," + s; await i.decode(); const c = new OffscreenCanvas(i.width, i.height); const x = c.getContext("2d"); x.drawImage(i, 0, 0); return x.getImageData(0, 0, i.width, i.height); }; const A = await im(a), B = await im(b); if (A.width !== B.width || A.height !== B.height) return -1; let n = 0; for (let k = 0; k < A.data.length; k += 4) if (A.data[k] !== B.data[k] || A.data[k + 1] !== B.data[k + 1] || A.data[k + 2] !== B.data[k + 2]) n++; return n; }, [a, b]);
      // 1. cold home: only the slim part before ready, the full file never, the counties part once after ready
      let homeShot, homeShotAfter;
      {
        const { p, reqs } = await open50(); await ready50(p);
        homeShot = await shot(p);
        await geo50(p);
        const r = await p.evaluate(() => { const e = performance.getEntriesByType("resource").filter((x) => /\/geo-index\./.test(x.name)); return { files: e.map((x) => [x.name.replace(/^.*\//, ""), Math.round(x.startTime)]), ready: window.__p50.ready, geo: window.__p50.geo }; });
        const before = r.files.filter(([, s]) => s < r.ready).map(([n]) => n), after = r.files.filter(([, s]) => s >= r.ready).map(([n]) => n);
        ok("udx.050 before ready only geo-index.*.boot.json is fetched; counties part once after ready; full geo-index.json never", before.length === 1 && /\.boot\.json$/.test(before[0]) && after.length === 1 && /\.counties\.json$/.test(after[0]) && !reqs.some((u) => /geo-index\.[0-9a-f]+\.json$/.test(u)), { before, after, geo_after_ready: Math.round(r.geo - r.ready) });
        homeShotAfter = await shot(p);
        await p.close();
      }
      // 2. same boot screen + map as udx.049, at boot and after the counties part loads
      {
        const R = await open50({ ref: true }); await ready50(R.p); const refShot = await shot(R.p); await R.p.close();
        const P = await ctx.newPage();
        const d1 = await pxDiff(P, homeShot, refShot), d2 = await pxDiff(P, homeShotAfter, refShot); await P.close();
        ok(`udx.050 boot screen and map pixel-identical to ${refName("udx.049")} (at ready and after the counties part loads)`, d1 === 0 && d2 === 0, { at_ready: d1, after_load: d2 });
      }
      // 3. slow counties (3 s): early county search shows the loading line, no false no-match, applies on arrival
      {
        const { p } = await open50({ hold: 3000 }); await ready50(p);
        const m1 = await typeGeo(p, "montgomery");
        const cls = await p.evaluate(() => (document.querySelector("#geofs #geoWait") || document.querySelector("#geoWait"))?.className ?? "");
        ok("udx.050 early county search: plain 'Loading places…' line (muted), no list, no 'No match'", m1.wait === "Loading places…" && /muted/.test(cls) && !m1.items.length && m1.none == null, m1);
        await p.keyboard.press("Enter"); await p.waitForTimeout(100);
        const stillQ = await p.locator("#gq").inputValue();
        if (w === 390 || w === 1280) await p.screenshot({ path: `${OUT}${engine}-udx050-loading-${w}.png` });
        await geo50(p); await p.waitForTimeout(300);
        const m2 = await menu50(p); const bad = await p.evaluate(() => window.__p50.bad);
        await p.close();
        const R = await open50({ ref: true }); await ready50(R.p); const mr = await typeGeo(R.p, "montgomery"); await R.p.close();
        ok(`udx.050 typed text applies on arrival with no retyping (same menu as ${refName("udx.049")}); Enter while loading does nothing`, stillQ === "montgomery" && m2.wait == null && m2.items.length > 0 && JSON.stringify(m2) === JSON.stringify(mr), { n: m2.items.length, first: m2.items[0] });
        ok("udx.050 no 'No match' in the Geo menu before the counties part arrives", bad.length === 0, bad.slice(0, 2).join(" | "));
      }
      // 4. county deep link with counties held 1.5 s: waits, then the same screen as udx.049
      {
        const o = { gs: "42", gc: "42091" };
        const { p } = await open50({ o, hold: 1500 }); await ready50(p); await p.waitForTimeout(400);
        const snap = () => p.evaluate(() => ({ crumbs: document.querySelector("#crumbs")?.textContent ?? document.querySelector(".crumb.cur")?.textContent ?? "", head: document.querySelector("#listHead")?.textContent ?? "", count: document.querySelector("#count")?.textContent ?? "", rows: [...document.querySelectorAll("#list > li")].slice(0, 30).map((li) => li.textContent.trim()) }));
        const a = await snap(); const ga = await p.evaluate(() => document.body.dataset.geo); const sa = await shot(p); await p.close();
        const R = await open50({ o, ref: true }); await ready50(R.p); await R.p.waitForTimeout(400);
        const b = await R.p.evaluate(() => ({ crumbs: document.querySelector("#crumbs")?.textContent ?? document.querySelector(".crumb.cur")?.textContent ?? "", head: document.querySelector("#listHead")?.textContent ?? "", count: document.querySelector("#count")?.textContent ?? "", rows: [...document.querySelectorAll("#list > li")].slice(0, 30).map((li) => li.textContent.trim()) }));
        const sb = await shot(R.p); await R.p.close();
        const P = await ctx.newPage(); const d = await pxDiff(P, sa, sb); await P.close();
        if (d !== 0) { writeFileSync(`${OUT}${engine}-udx050-deeplink-${w}.png`, Buffer.from(sa, "base64")); writeFileSync(`${OUT}${engine}-udx050-deeplink-ref049-${w}.png`, Buffer.from(sb, "base64")); }
        ok(`udx.050 county deep link (Montgomery County, PA; counties held 1.5 s) waits and matches ${refName("udx.049")} (text + pixels)`, ga === "1" && /Montgomery/.test(a.crumbs + a.head) && JSON.stringify(a) === JSON.stringify(b) && d === 0, { crumbs: a.crumbs.slice(0, 60), px: d });
      }
      // 5. failure: one 503 is retried and works; two 503s show the error line
      {
        const { p, held } = await open50({ fail: 1 }); await ready50(p); await geo50(p);
        const m = await typeGeo(p, "cook");
        ok("udx.050 counties part: one failure is retried and the search works", held() === 2 && m.items.length > 0 && m.wait == null, { tries: held(), n: m.items.length });
        await p.close();
        const F = await open50({ fail: 2 }); await ready50(F.p); await F.p.waitForSelector("body[data-geo='err']", { timeout: 20000 });
        const mf = await typeGeo(F.p, "cook");
        ok("udx.050 counties part fails twice: plain 'Could not load places.' line, no list, no 'No match'", F.held() === 2 && mf.wait === "Could not load places." && !mf.items.length && mf.none == null, { tries: F.held(), mf });
        await F.p.close();
      }
      // 5b. udx.063 (UDX-026): county deep link while the counties part fails twice: the county name still shows (crumb, list head,
      // count read "Montgomery County, PA", never "undefined"), still exactly 2 requests (no third), same text as a normal load
      {
        const o = { gs: "42", gc: "42091" };
        const tx = (p) => p.evaluate(() => ({ crumbs: document.querySelector("#crumbs")?.textContent ?? "", head: (document.querySelector("#listHead")?.textContent ?? "").replace(/\s*·?\s*[\d,]+ locations? on the map.*$/, ""), count: document.querySelector("#count")?.textContent ?? "" }));
        const F = await open50({ o, fail: 2 }); await ready50(F.p); await F.p.waitForSelector("body[data-geo='err']", { timeout: 20000 }); await F.p.waitForTimeout(400);
        const a = await tx(F.p); const ha = F.held(); await F.p.close();
        const G = await open50({ o }); await ready50(G.p); await geo50(G.p); await G.p.waitForTimeout(400); const b = await tx(G.p); await G.p.close();
        ok("udx.063 county deep link with the counties part failing twice: county name in crumb, list head and count (no 'undefined'), 2 requests, same text as a normal load", ha === 2 && !/undefined/.test(a.crumbs + a.head + a.count) && /Montgomery Co/.test(a.crumbs) && /Montgomery County, PA/.test(a.count) && JSON.stringify(a) === JSON.stringify(b), { tries: ha, a, b });
      }
      // 6. Geo search results after load identical to udx.049 (plus PA picked, empty query: its county list)
      {
        const { p } = await open50(); await ready50(p); await geo50(p);
        const ours = []; for (const q of QS) ours.push(await typeGeo(p, q)); await p.close();
        const R = await open50({ ref: true }); await ready50(R.p);
        const refs = []; for (const q of QS) refs.push(await typeGeo(R.p, q)); await R.p.close();
        const diff = QS.filter((q, i) => JSON.stringify(ours[i]) !== JSON.stringify(refs[i]));
        const A = await open50({ o: { gs: "42" } }); await ready50(A.p); await geo50(A.p); const pa = await typeGeo(A.p, ""); await A.p.close();
        const B = await open50({ o: { gs: "42" }, ref: true }); await ready50(B.p); const pb = await typeGeo(B.p, ""); await B.p.close();
        ok(`udx.050 Geo results after load identical to ${refName("udx.049")} (${QS.length} queries + PA county list)`, diff.length === 0 && JSON.stringify(pa) === JSON.stringify(pb) && pa.items.length > 50, { diff, pa: pa.items.length });
      }
    }
    if (BUGS.includes("051")) {
      // udx.051: postal code search (points only). 0 postal bytes at boot; on the first code-like Geo query the postal index,
      // then exactly one chunk; "Loading postal codes…" while loading (never a false "No match"); typed text applies on
      // arrival; one retry, then a plain error line; known codes resolve exactly as in the source chunk; credit lines;
      // non-postal Geo + Dex results identical to udx.050 (f690b9f app.js + index.html served on this port).
      const { gunzipSync } = await import("node:zlib");
      const REF = refDir("/tmp/udx051-ref050");
      if (!existsSync(`${REF}/app.js`)) {
        execSync(`rm -rf ${REF} && mkdir -p ${REF}/src && git -C .. archive f690b9f src/web public/index.html | tar -x -C ${REF}`);
        execSync(`../node_modules/.bin/esbuild ${REF}/src/web/main.ts --bundle --format=iife --target=es2020 --minify --outfile=${REF}/app.js --log-level=error`);
      }
      const PSRC = process.env.UDX_POSTAL ?? "/workspace/ultredex/static/postal";
      const PIDXJ = JSON.parse(readFileSync(`${PSRC}/points/index.json`, "utf8"));
      const keyOf = (cc, q) => { let s = q.toUpperCase().trim(); if (cc === "lu") s = s.replace(/^L-(?=\d)/, ""); s = s.replace(new RegExp(`^${cc.toUpperCase()}[- ]?(?=\\d)`), ""); return s.replace(/[^0-9A-Z]/g, ""); };
      const srcRows = (cc, q) => { const k = keyOf(cc, q); const ch = PIDXJ.countries[cc].chunks; let f = ch[0][0]; for (const [fk] of ch) if (fk <= k) f = fk;
        return gunzipSync(readFileSync(`${PSRC}/points/${cc}/${f}.tsv.gz`)).toString("utf8").split("\n").filter(Boolean).map((l) => l.split("\t")).filter((r) => keyOf(cc, r[0]).startsWith(k)).slice(0, 12).map((r) => `${r[0]}|${r[1]} · ${cc.toUpperCase()}`); };
      const PRE = /\/postal\//;
      const open51 = async ({ hold = 0, fail = 0, ref = false } = {}) => {
        const p = await ctx.newPage(); const reqs = []; p.on("request", (r) => reqs.push({ u: new URL(r.url()).pathname, t: Date.now() }));
        if (ref) {
          await routeRef(p, REF);
        }
        let fails = fail, held = 0;
        if (hold || fail) await p.route(/\/postal\/points\//, async (r) => { held++; if (fails > 0) { fails--; return r.fulfill({ status: 503, body: "held" }); } await new Promise((z) => setTimeout(z, hold)); await r.continue(); });
        await p.goto(BASE + "/"); await p.waitForSelector("body[data-ready='1'][data-map='1']", { timeout: 40000 }); await p.waitForSelector("body[data-geo='1']", { timeout: 40000 });
        return { p, reqs, held: () => held };
      };
      const menu51 = (p) => p.evaluate(() => ({ wait: (document.querySelector("#geofs #postalWait") || document.querySelector("#postalWait"))?.textContent ?? null, gwait: (document.querySelector("#geofs #geoWait") || document.querySelector("#geoWait"))?.textContent ?? null, none: [...(document.body.classList.contains("geofs") ? document.querySelectorAll("#geofs .empty") : document.querySelectorAll("#geoMenu .empty"))].map((e) => e.textContent).join("|"), credit: (document.querySelector("#geofs #postalCredit") || document.querySelector("#postalCredit"))?.textContent ?? null, items: [...(document.body.classList.contains("geofs") ? document.querySelectorAll("#geofs .mi, #geofs .mh") : document.querySelectorAll("#geoMenu .mi, #geoMenu .mh"))].map((e) => (e.dataset.k ? (e.querySelector(".nm")?.textContent ?? e.querySelector("span:not(.n):not(.oic):not(.dr)")?.textContent ?? "") + "|" + (e.querySelector(".n")?.textContent ?? "") : "h|" + e.textContent.trim())) }));
      const type51 = async (p, q, ms = 0) => { await p.locator("#gq").click(); await p.locator("#gq").fill(q); if (ms) await p.waitForTimeout(ms); return menu51(p); };
      const until51 = async (p, f, t = 15000) => { const e = performance.now() + t; let m; while (performance.now() < e) { /* udx.065: monotonic deadline (a VM pause stepped Date.now() past the 15 s wait) */ m = await menu51(p); if (f(m)) return m; await p.waitForTimeout(100); } return m; };
      const postalOnly = (m) => m.items.filter((x) => !x.startsWith("h|")).filter((x) => / · [A-Z]{2}$/.test(x));
      // 1. boot: no postal request at all, even after the idle loads settle
      {
        const { p, reqs } = await open51(); await p.waitForLoadState("networkidle").catch(() => {}); await p.waitForTimeout(1500);
        ok("udx.051 boot and idle make 0 postal requests (no postal.js, no index, no chunk)", !reqs.some((r) => PRE.test(r.u) || r.u === "/postal.js"), reqs.filter((r) => PRE.test(r.u) || r.u === "/postal.js").map((r) => r.u));
        // 2. first code query: index + one chunk, nothing else
        const m = await type51(p, "02139"); const done = await until51(p, (x) => x.wait == null && postalOnly(x).length > 0);
        const pr = reqs.filter((r) => PRE.test(r.u)).map((r) => r.u.replace(/^.*\/postal\//, ""));
        const js = reqs.filter((r) => r.u === "/postal.js").length;
        ok("udx.051 first code query fetches postal.js + index.json, then exactly one chunk", js === 1 && pr.length === 2 && pr[0] === "points/index.json" && /^points\/us\/[0-9]+\.tsv\.gz$/.test(pr[1]), { js, pr });
        // 3. known codes resolve exactly as in the source chunk
        const KNOWN = [["02139", "us"], ["M5V", "ca"], ["SW1A 1AA", "gb"], ["2000", "au"], ["DE 10115", "de"], ["L-1010", "lu"], ["LV-1050", "lv"], ["AD100", "ad"]];
        const bad = [];
        for (const [q, cc] of KNOWN) { if (!PIDXJ.countries[cc]) continue; await type51(p, q); const mm = await until51(p, (x) => x.wait == null); const got = postalOnly(mm), exp = srcRows(cc, q); if (!exp.length || JSON.stringify(got) !== JSON.stringify(exp)) bad.push({ q, got: got.slice(0, 2), exp: exp.slice(0, 2) }); else console.log(`  ${tag} postal ${q} -> ${got[0]}${got.length > 1 ? ` (+${got.length - 1})` : ""}`); }
        ok(`udx.051 known codes resolve exactly as in the source chunk (${KNOWN.length})`, bad.length === 0, bad);
        // 4. credits: GeoNames always, Royal Mail for GB, GISCO for GISCO countries; NOTICE link served
        const c1 = (await type51(p, "02139", 300)).credit, c2 = (await type51(p, "SW1A", 300)).credit, c3 = (await type51(p, "DE 10115", 300)).credit;
        const nh = await p.evaluate(() => fetch(document.querySelector("#postalCredit a")?.getAttribute("href") ?? "").then((r) => r.ok ? r.text() : ""));
        ok("udx.051 credit lines (GeoNames; Royal Mail for GB; GISCO CC BY-SA for DE) and NOTICE ships in the snapshot", /GeoNames/.test(c1) && !/Royal Mail|GISCO/.test(c1) && /Royal Mail/.test(c2) && /GISCO, CC BY-SA 4\.0/.test(c3) && /Excluded: AE/.test(nh), { c1, c2, c3, notice: nh.length });
        // 5. AE excluded
        const ae = await type51(p, "AE 12345", 600);
        ok("udx.051 AE stays excluded (no AE rows)", !postalOnly(ae).some((x) => / · AE$/.test(x)), ae.items.slice(0, 3));
        // 6. pick a code: pin + label, own chip; clearing it clears only the postal pick (geo untouched)
        await type51(p, "02139"); await until51(p, (x) => postalOnly(x).length > 0);
        await p.locator("#geofs .mi[data-k^='postal:us:02139'], #geoMenu .mi[data-k^='postal:us:02139']").first().click(); await p.waitForTimeout(400);
        const pk = await p.evaluate(() => ({ chip: document.getElementById("pcPick")?.hidden === false ? document.querySelector("#pcPick .lbl")?.textContent : null, tip: document.querySelector(".leaflet-tooltip")?.textContent ?? null, menu: document.getElementById("geoMenu").hidden, hash: location.hash }));
        await p.locator("#pcX").click(); await p.waitForTimeout(200);
        const pk2 = await p.evaluate(() => ({ chip: document.getElementById("pcPick").hidden, tip: !!document.querySelector(".leaflet-tooltip"), hash: location.hash }));
        ok("udx.051 picking 02139 shows a pin + label and its own chip; × clears only the postal pick", /^02139 · Cambridge/.test(pk.chip ?? "") && /02139/.test(pk.tip ?? "") && pk.menu && pk2.chip && !pk2.tip && pk2.hash === pk.hash, { pk, pk2 });
        await p.close();
      }
      // 7. slow response: loading line, never a false no-match; typed text applies on arrival
      {
        const { p } = await open51({ hold: 1500 });
        const bad = []; await p.exposeFunction("__bad51", (t) => bad.push(t));
        await p.evaluate(() => new MutationObserver(() => { const t = document.getElementById("geoMenu")?.textContent ?? ""; if (/No match/.test(t)) window.__bad51(t.slice(0, 60)); }).observe(document.getElementById("geoMenu"), { childList: true, subtree: true, characterData: true }));
        const m1 = await type51(p, "0", 100); await p.locator("#gq").pressSequentially("2139", { delay: 60 });
        const m2 = await menu51(p);
        const t3 = performance.now(); const m3 = await until51(p, (x) => x.wait == null); const dt3 = Math.round(performance.now() - t3);
        const gq3 = await p.locator("#gq").inputValue().catch(() => null); // udx.065: a fail now shows the end state (m3 wait/items, input, wait time)
        ok("udx.051 slow postal files: grey 'Loading postal codes…' line, no 'No match' at any point; typed '02139' applies on arrival", m2.wait === "Loading postal codes…" && bad.length === 0 && postalOnly(m3)[0]?.startsWith("02139|"), { m2: m2.wait, bad: bad.slice(0, 2), first: postalOnly(m3)[0] ?? null, m3wait: m3?.wait ?? null, m3items: (m3?.items ?? []).slice(0, 3), gq: gq3, dt3 });
        const cls = await p.evaluate(() => 1); void cls; void m1;
        await p.close();
      }
      // 8. retry once, then a plain error line
      {
        const A = await open51({ fail: 1 }); await type51(A.p, "02139"); const a = await until51(A.p, (x) => postalOnly(x).length > 0 || x.wait === "Could not load postal codes.");
        ok("udx.051 one failed postal request is retried and the search works", postalOnly(a).length > 0 && A.held() === 3, { tries: A.held(), n: postalOnly(a).length });
        await A.p.close();
        const B = await open51({ fail: 2 }); await type51(B.p, "02139"); const b = await until51(B.p, (x) => x.wait === "Could not load postal codes." || postalOnly(x).length > 0 || /No match/.test(x.none)); // udx.062: wait for an end state (the old "not loading" test was true before the first request)
        ok("udx.051 two failures: plain 'Could not load postal codes.' line, no 'No match', no third request", b.wait === "Could not load postal codes." && !/No match/.test(b.none) && B.held() === 2, { tries: B.held(), b });
        await B.p.close();
      }
      // 9. non-postal Geo + Dex search identical to udx.050
      {
        const QS = ["montgomery", "wash", "cook", "alaska", "york", "san", "orange co", "puerto", "virgin"], DQ = ["acme", "pennsylvania", "starbucks", "school", "john"];
        const run = async (ref) => { const { p } = await open51({ ref }); const g = []; for (const q of QS) g.push(await type51(p, q, 250));
          const d = []; for (const q of DQ) { await (async () => { if (!(await p.evaluate(() => document.body.classList.contains("srchfs")))) { await p.locator("#bSearch").click(); await p.waitForFunction(() => document.body.classList.contains("srchfs")); } })(); await p.locator("#q").fill(q); await p.waitForTimeout(400); d.push(await p.evaluate(() => [...document.querySelectorAll("#list li")].slice(0, 30).map((e) => e.textContent.trim().slice(0, 40)).join(","))); }
          await p.close(); return { g, d }; };
        const a = await run(false), b = await run(true);
        const gd = QS.filter((q, i) => JSON.stringify(a.g[i]) !== JSON.stringify(b.g[i])), dd = DQ.filter((q, i) => a.d[i] !== b.d[i]);
        ok(`udx.051 non-postal Geo (${QS.length}) and Dex (${DQ.length}) search results identical to ${refName("udx.050")}`, !gd.length && !dd.length && a.g.every((m) => m.items.length) && a.d.every((x) => x.length), { gd, dd });
      }
    }
    if (BUGS.includes("052")) {
      // udx.052: postal boundaries. 0 PMTiles requests at boot; picking 02139 / M5V / 2000 draws the outline from the split
      // PMTiles with range requests only (each response far smaller than the file); the drawn shape's bounds match the
      // source tiles (decoded here in Node from static/postal/tiles); × removes only the outline (and its credit line);
      // the ≈ ZCTA label for ZIPs; non-postal views pixel-identical to udx.051 (30beae3 app.js + index.html).
      const { gunzipSync } = await import("node:zlib");
      const REF = refDir("/tmp/udx052-ref051");
      if (!existsSync(`${REF}/app.js`)) {
        execSync(`rm -rf ${REF} && mkdir -p ${REF}/src && git -C .. archive 30beae3 src/web public/index.html | tar -x -C ${REF}`);
        execSync(`../node_modules/.bin/esbuild ${REF}/src/web/main.ts --bundle --format=iife --target=es2020 --minify --outfile=${REF}/app.js --log-level=error`);
        execSync(`../node_modules/.bin/esbuild ../src/web/pmtiles.ts --bundle --format=esm --platform=node --outfile=${REF}/pmt.mjs --log-level=error`);
      }
      const { decodeTile, zxyToTileId } = await import(`${REF}/pmt.mjs`);
      const TS = (process.env.UDX_POSTAL ?? "/workspace/ultredex/static/postal") + "/tiles";
      // independent Node reader of the source archive (whole-file read is fine here, in the test only)
      const srcTile = (file, z, x, y) => { const b = readFileSync(`${TS}/${file}.pmtiles`); const u = (o) => Number(b.readBigUInt64LE(o));
        const vr = (d, p) => { let r = 0, s = 0; for (;;) { const c = d[p++]; r += (c & 127) * 2 ** s; s += 7; if (c < 128) return [r, p]; } };
        const rd = (d) => { let [n, p] = vr(d, 0); const e = []; let l = 0, v; for (let i = 0; i < n; i++) { [v, p] = vr(d, p); l += v; e.push({ id: l }); }
          for (const k of ["rl", "len"]) for (let i = 0; i < n; i++) { [v, p] = vr(d, p); e[i][k] = v; }
          for (let i = 0; i < n; i++) { [v, p] = vr(d, p); e[i].off = v === 0 && i > 0 ? e[i - 1].off + e[i - 1].len : v - 1; } return e; };
        const id = zxyToTileId(z, x, y); let dir = rd(gunzipSync(b.subarray(u(8), u(8) + u(16))));
        for (let k = 0; k < 4; k++) { let e = null; for (const q of dir) if (q.id <= id) e = q; if (!e) return null;
          if (e.rl > 0) return id - e.id < e.rl ? decodeTile(gunzipSync(b.subarray(u(56) + e.off, u(56) + e.off + e.len))) : null;
          dir = rd(gunzipSync(b.subarray(u(40) + e.off, u(40) + e.off + e.len))); } return null; };
      const lat2y = (lat, n) => (1 - Math.log(Math.tan(lat * Math.PI / 180) + 1 / Math.cos(lat * Math.PI / 180)) / Math.PI) / 2 * n;
      const expBox = (file, id, lat, lon) => { for (const z of [10, 8, 6, 4, 2]) { const n = 2 ** z, fx = (lon + 180) / 360 * n, fy = lat2y(lat, n), tx = Math.floor(fx), ty = Math.floor(fy);
          const t = srcTile(file, z, tx, ty), f = t?.feats.find((q) => q.props.id === id); if (!f) continue; const [x0, y0, x1, y1] = f.bb, e = t.extent;
          if ((x0 <= 0 || y0 <= 0 || x1 >= e || y1 >= e) && z > 2) continue;
          const lon_ = (x) => (tx + x / e) / n * 360 - 180, lat_ = (y) => { const m = Math.PI * (1 - 2 * (ty + y / e) / n); return 180 / Math.PI * Math.atan(Math.sinh(m)); };
          return [lon_(x0), lat_(y1), lon_(x1), lat_(y0)]; } return null; };
      const open52 = async (ref = false) => { const p = await ctx.newPage(); const reqs = [];
        p.on("response", async (r) => { const u = new URL(r.url()).pathname; if (!/\.pmtiles$/.test(u) || !/\/postal\//.test(u)) return; const q = r.request().headers().range ?? null; let n = -1; try { n = (await r.body()).length; } catch {} reqs.push({ u: u.replace(/^.*\/tiles\//, ""), range: q, status: r.status(), n }); });
        if (ref) { await routeRef(p, REF); }
        await p.goto(BASE + "/"); await p.waitForSelector("body[data-ready='1'][data-map='1']", { timeout: 40000 }); await p.waitForSelector("body[data-geo='1']", { timeout: 40000 }); return { p, reqs }; };
      const shot52 = async (p) => { await p.waitForLoadState("networkidle").catch(() => {}); await p.waitForTimeout(1200); await p.evaluate(() => { const b = document.getElementById("build"); if (b) { b.textContent = "udx.000"; b.style.visibility = "hidden"; } }); return (await p.screenshot()).toString("base64"); };
      const pxDiff52 = (p, a, b) => p.evaluate(async ([a, b]) => { const im = async (s) => { const i = new Image(); i.src = "data:image/png;base64," + s; await i.decode(); const c = new OffscreenCanvas(i.width, i.height); const x = c.getContext("2d"); x.drawImage(i, 0, 0); return x.getImageData(0, 0, i.width, i.height); }; const A = await im(a), B = await im(b); if (A.width !== B.width || A.height !== B.height) return -1; let n = 0; for (let k = 0; k < A.data.length; k += 4) if (A.data[k] !== B.data[k] || A.data[k + 1] !== B.data[k + 1] || A.data[k + 2] !== B.data[k + 2]) n++; return n; }, [a, b]);
      const pick52 = async (p, q, cc) => { await p.locator("#gq").click(); await p.locator("#gq").fill(q);
        // udx072: wait for an end state (the postal item, or an error / no-match line) on a monotonic deadline instead of throwing,
        // so a missing item becomes a FAIL with the menu state rather than aborting the whole run
        const sel = `#geofs .mi[data-k^='postal:${cc}:'], #geoMenu .mi[data-k^='postal:${cc}:']`; const t0 = performance.now(); let st = null;
        while (performance.now() - t0 < 20000) { st = await p.evaluate((sel) => ({ item: sel.split(",").some((s) => !!document.querySelector(s.trim())), wait: (document.querySelector("#geofs #postalWait") || document.querySelector("#postalWait"))?.textContent ?? null, none: [...(document.body.classList.contains("geofs") ? document.querySelectorAll("#geofs .empty") : document.querySelectorAll("#geoMenu .empty"))].map((e) => e.textContent).join("|"), hidden: document.body.classList.contains("geofs") ? false : (document.getElementById("geoMenu")?.hidden ?? null), geofs: document.body.classList.contains("geofs"), gq: document.getElementById("gq")?.value ?? null, items: [...(document.body.classList.contains("geofs") ? document.querySelectorAll("#geofs .mi") : document.querySelectorAll("#geoMenu .mi"))].slice(0, 4).map((e) => e.dataset.k) }), sel);
          if ((st.item && st.hidden === false) || st.wait === "Could not load postal codes.") break; await p.waitForTimeout(100); }
        if (!st?.item || st.hidden !== false) { console.log(`  ${tag} udx.052 pick ${q}: no ${sel} after ${Math.round(performance.now() - t0)} ms — ${JSON.stringify(st)}`); return { err: "no postal menu item", menu: st, ms: Math.round(performance.now() - t0) }; }
        await p.locator(sel).first().click();
        await p.waitForFunction(() => { const s = document.body.dataset.pcshape; return s && s !== "loading"; }, null, { timeout: 30000 }).catch(() => {}); await p.waitForTimeout(800);
        return p.evaluate(() => ({ shape: window.__pcShape, ds: document.body.dataset.pcshape, attr: document.querySelector(".leaflet-control-attribution")?.textContent ?? "", chip: document.querySelector("#pcPick .lbl")?.textContent ?? "", tip: !!document.querySelector(".leaflet-tooltip"), hash: location.hash })); };
      // 1. boot: no PMTiles request from the postal pack
      let homeShot;
      {
        const { p, reqs } = await open52(); await p.waitForLoadState("networkidle").catch(() => {}); await p.waitForTimeout(1500);
        ok("udx.052 boot and idle make 0 postal PMTiles requests", reqs.length === 0, reqs.map((r) => r.u));
        homeShot = await shot52(p); await p.close();
      }
      // 2. non-postal views pixel-identical to udx.051
      {
        const R = await open52(true); const ref = await shot52(R.p); const d = await pxDiff52(R.p, homeShot, ref); await R.p.close();
        ok(`udx.052 non-postal home view pixel-identical to ${refName("udx.051")}`, d === 0, { diffPx: d });
      }
      // 3. outlines for 02139, M5V, 2000: range requests only, each far below the file size; bounds match the source tiles;
      //    attribution + ≈ ZCTA label with the outline; × removes only the outline and its credit
      {
        const { p, reqs } = await open52();
        const CASES = [["02139", "us", "postal:us:02139", "us-zcta5-2024-0-3"], ["M5V", "ca", "postal:ca:M5V", "ca-fsa-2021-a-v"], ["2000", "au", "postal:au:2000", "au-poa-2021"]];
        const ATTR = { us: /U\.S\. Census Bureau TIGER\/Line 2024 ZCTA5/, ca: /Statistics Canada, 2021 FSA/, au: /Australian Bureau of Statistics, ASGS Ed\.3 POA 2021/ };
        const res = [];
        for (const [q, cc, id, file] of CASES) {
          const n0 = reqs.length; const r = await pick52(p, q, cc); await p.waitForTimeout(500); const mine = reqs.slice(n0);
          if (r.err) { res.push({ q, id, file, ds: r.err, bbOk: false, got: r.menu, exp: null, attrOn: false, attrOff: false, zcta: false, cleared: false, reqs: mine.length, bytes: 0, allRange: false, maxResp: 0, size: 0, rightFile: false });
            await p.locator("#gq").fill("").catch(() => {}); await p.keyboard.press("Escape").catch(() => {}); continue; }
          const size = readFileSync(`${TS}/${file}.pmtiles`).length;
          const exp = r.shape ? expBox(file, id, r.shape.pt[0], r.shape.pt[1]) : null;
          const bbOk = !!(exp && r.shape && r.shape.bbox.every((v, k) => Math.abs(v - exp[k]) < 1e-6));
          const geoBefore = await p.evaluate(() => [location.hash, document.querySelector("#gsPick .lbl, .gpick .lbl")?.textContent ?? ""]);
          await p.locator("#pcX").click(); await p.waitForTimeout(300);
          const after = await p.evaluate(() => ({ shape: window.__pcShape, attr: document.querySelector(".leaflet-control-attribution")?.textContent ?? "", chipHidden: document.getElementById("pcPick").hidden, paths: document.querySelectorAll(".leaflet-tile-container canvas").length, hash: location.hash, gs: document.querySelector("#gsPick .lbl, .gpick .lbl")?.textContent ?? "" }));
          res.push({ q, id, file, ds: r.ds, bbOk, got: r.shape?.bbox, exp, attrOn: ATTR[cc].test(r.attr), attrOff: !Object.values(ATTR).some((re) => re.test(after.attr)), zcta: cc === "us" ? /≈ ZCTA/.test(r.chip) : !/ZCTA/.test(r.chip), cleared: after.shape === null && after.chipHidden && after.hash === geoBefore[0] && after.gs === geoBefore[1],
            reqs: mine.length, bytes: mine.reduce((s, x) => s + Math.max(0, x.n), 0), allRange: mine.every((x) => x.status === 206 && /^bytes=\d+-\d+$/.test(x.range ?? "")), maxResp: Math.max(0, ...mine.map((x) => x.n)), size, rightFile: mine.every((x) => x.u === `${file}.pmtiles`) });
        }
        console.log(`  ${tag} postal shapes ${res.map((r) => `${r.q}: ${r.reqs} range reqs, ${(r.bytes / 1024).toFixed(1)} KB`).join("; ")}`);
        ok("udx.052 postal outlines load with range requests only, from the right split file, each response < 2% of the file", res.every((r) => r.reqs > 0 && r.allRange && r.rightFile && r.maxResp > 0 && r.maxResp < r.size * 0.02), res.map(({ q, reqs, bytes, allRange, rightFile, maxResp, size }) => ({ q, reqs, bytes, allRange, rightFile, maxResp, size })));
        ok("udx.052 02139 / M5V / 2000 outlines: expected id, bounds match the source tiles (decoded in Node)", res.every((r) => r.ds === r.id && r.bbOk), res.map(({ q, ds, bbOk, got, exp }) => ({ q, ds, bbOk, got, exp })));
        ok("udx.052 credit line in the map attribution only while the outline shows (Census / StatCan / ABS)", res.every((r) => r.attrOn && r.attrOff), res.map(({ q, attrOn, attrOff }) => ({ q, attrOn, attrOff })));
        ok("udx.052 ZIP chip says 'ZIP area (≈ ZCTA)' (US only)", res.every((r) => r.zcta), res.map(({ q, zcta }) => ({ q, zcta })));
        ok("udx.052 × removes only the postal outline and pick (Geo selection and hash unchanged)", res.every((r) => r.cleared), res.map(({ q, cleared }) => ({ q, cleared })));
        await p.close();
      }
    }
    if (BUGS.includes("053")) {
      // udx.053 (UDX-028): postal chunk fetch waits until typing pauses (debounce), Enter or paste. Typing 02139 at ~80 ms/key
      // fetches only the US chunk (no AU 0800 for '0213'); '2000' + pause fetches AU; paste fetches US only; the sample
      // results equal udx.052 (bd7c53b app.js + index.html served on this port).
      const REF = "/tmp/udx053-ref052";
      if (!existsSync(`${REF}/app.js`)) {
        execSync(`rm -rf ${REF} && mkdir -p ${REF}/src && git -C .. archive bd7c53b src/web public/index.html | tar -x -C ${REF}`);
        execSync(`../node_modules/.bin/esbuild ${REF}/src/web/main.ts --bundle --format=iife --target=es2020 --minify --outfile=${REF}/app.js --log-level=error`);
      }
      const open53 = async (ref = false) => {
        const p = await ctx.newPage(); const reqs = [];
        p.on("requestfinished", async (r) => { const u = new URL(r.url()).pathname; let b = 0; try { b = (await r.sizes()).responseBodySize; } catch {} reqs.push({ u, b }); });
        if (ref) {
          await p.route(BASE + "/", (r) => r.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: readFileSync(`${REF}/public/index.html`, "utf8") }));
          await p.route(BASE + "/app.js", (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: readFileSync(`${REF}/app.js`, "utf8") }));
        }
        await p.goto(BASE + "/"); await p.waitForSelector("body[data-ready='1'][data-map='1']", { timeout: 40000 }); await p.waitForSelector("body[data-geo='1']", { timeout: 40000 });
        return { p, reqs };
      };
      const menu53 = (p) => p.evaluate(() => ({ wait: (document.querySelector("#geofs #postalWait") || document.querySelector("#postalWait"))?.textContent ?? null, none: [...(document.body.classList.contains("geofs") ? document.querySelectorAll("#geofs .empty") : document.querySelectorAll("#geoMenu .empty"))].map((e) => e.textContent).join("|"), items: [...(document.body.classList.contains("geofs") ? document.querySelectorAll("#geofs .mi") : document.querySelectorAll("#geoMenu .mi"))].map((e) => (e.querySelector(".nm")?.textContent ?? e.querySelector("span:not(.n):not(.oic):not(.dr)")?.textContent ?? "") + "|" + (e.querySelector(".n")?.textContent ?? "")) }));
      const settle = async (p, t = 15000) => { const e = performance.now() + t; let m; while (performance.now() < e) { /* udx.065: monotonic deadline */ m = await menu53(p); if (m.wait == null && m.items.some((x) => / · [A-Z]{2}$/.test(x))) return m; await p.waitForTimeout(100); } return m; };
      const chunks = (reqs) => reqs.filter((r) => /\/postal\/points\/[a-z]{2}\//.test(r.u)).map((r) => r.u.replace(/^.*\/points\//, ""));
      const kb = (reqs) => Math.round(reqs.filter((r) => /\/postal\/|\/postal\.js$/.test(r.u)).reduce((a, r) => a + r.b, 0) / 102.4) / 10;
      {
        const { p, reqs } = await open53(process.env.UDX053_REF === "1"); await p.locator("#gq").click();
        const t0 = Date.now(); const bad = [];
        for (const [i, ch] of [..."02139"].entries()) { await p.keyboard.type(ch); const m = await menu53(p); if (i >= 2 && /No match/i.test(m.none)) bad.push("02139".slice(0, i + 1) + ":" + m.none); await p.waitForTimeout(80); }
        const m = await settle(p); const ms = Date.now() - t0; const c = chunks(reqs);
        ok("udx.053 typing 02139 at ~80 ms/key fetches only the US chunk (no AU), no false no-match, result applies on arrival", c.length === 1 && /^us\//.test(c[0]) && bad.length === 0 && m.items.some((x) => x.startsWith("02139|")), { c, bad, kb: kb(reqs), ms });
        console.log(`udx.053 first postal search (typed): ${kb(reqs)} KB, ${ms} ms from first key`);
        await p.close();
      }
      {
        const { p, reqs } = await open53(); await p.locator("#gq").click(); await p.keyboard.type("2000", { delay: 80 });
        const m = await settle(p); const c = chunks(reqs);
        ok("udx.053 typing 2000 and pausing fetches the AU chunk and shows AU rows", c.some((x) => /^au\//.test(x)) && m.items.some((x) => / · AU$/.test(x)), { c, first: m.items.find((x) => / · AU$/.test(x)) });
        await p.close();
      }
      {
        const { p, reqs } = await open53(); await p.locator("#gq").click(); await p.locator("#gq").fill("02139");
        const m = await settle(p); const c = chunks(reqs);
        ok("udx.053 pasting 02139 fetches the US chunk only", c.length === 1 && /^us\//.test(c[0]) && m.items.some((x) => x.startsWith("02139|")), c);
        await p.close();
      }
      {
        const S53 = ["02139", "M5V", "SW1A 1AA", "2000", "DE 10115", "L-1010", "LV-1050", "AD100"]; const diff = [];
        const a = await open53(false), b = await open53(true);
        for (const q of S53) { const r = []; for (const x of [a, b]) { await x.p.locator("#gq").click(); await x.p.locator("#gq").fill(q); r.push((await settle(x.p)).items.join("\n")); }
          if (r[0] !== r[1] || !r[0]) diff.push(q); }
        ok(`udx.053 sample results identical to udx.052 (${S53.length})`, diff.length === 0, diff);
        await a.p.close(); await b.p.close();
      }
    }
    if (BUGS.includes("054")) {
      // udx.054: postal profiles at /p/postal:{us|ca|au}:{code}. Deep link renders the profile from the GeoNames rows and the
      // boundary outline (no invented fields); the URL keeps the path; chip label opens the profile; warm open < 300 ms.
      const prof = (p) => p.evaluate(() => ({ h1: document.querySelector("#profile h1")?.textContent ?? "", dts: [...document.querySelectorAll("#profile dt")].map((e) => e.textContent), text: document.querySelector("#profile")?.innerText ?? "", path: location.pathname, shape: document.body.dataset.pcshape ?? "", hidden: document.querySelector("#profile").hidden }));
      const ALLOWED = new Set(["Place", "Postal codes in data", "Point", "Boundary", "Geo id", "postal_code", "country"]); // Details + Identifiers
      const res = [];
      for (const [id, h1, place] of [["postal:us:02139", "ZIP 02139", "Cambridge"], ["postal:ca:M5V", "FSA M5V", "Toronto"], ["postal:au:2000", "Postcode 2000", "Sydney"]]) {
        const p = await ctx.newPage(); await p.goto(BASE + "/p/" + id);
        await p.waitForSelector("body[data-ready='1'][data-map='1']", { timeout: 40000 });
        await p.waitForFunction((i) => document.body.dataset.pcshape === i || document.body.dataset.pcshape === "none", id, { timeout: 20000 }).catch(() => {});
        const r = await prof(p);
        res.push({ id, h1: r.h1 === h1, place: r.text.includes(place), path: r.path === "/p/" + id, shape: r.shape === id, dtsOk: r.dts.every((d) => ALLOWED.has(d.replace(/ \(\d+\)$/, "").replace(/^Places$/, "Place"))), noFab: !/population|households|land area|median/i.test(r.text), bound: /outline/.test(r.text) });
        await p.close();
      }
      ok("udx.054 deep links /p/postal:us:02139, ca:M5V, au:2000 open the profile (title, GeoNames place, path kept)", res.every((r) => r.h1 && r.place && r.path), res);
      ok("udx.054 profile outline drawn from the boundary tiles (expected id) and named in Boundary", res.every((r) => r.shape && r.bound), res.map(({ id, shape, bound }) => ({ id, shape, bound })));
      ok("udx.054 profile shows only fields the data has (no population/area/etc.)", res.every((r) => r.dtsOk && r.noFab), res.map(({ id, dtsOk, noFab }) => ({ id, dtsOk, noFab })));
      {
        const p = await ctx.newPage(); await p.goto(BASE + "/p/postal:us:00000"); await p.waitForSelector("body[data-ready='1']", { timeout: 40000 });
        const r = await prof(p); ok("udx.054 unknown code says 'Not in this snapshot' (nothing invented)", /Not in this snapshot/.test(r.text) && !r.h1, r.text.slice(0, 80)); await p.close();
      }
      {
        const p = await ctx.newPage(); await p.goto(BASE + "/"); await p.waitForSelector("body[data-ready='1'][data-map='1']", { timeout: 40000 }); await p.waitForSelector("body[data-geo='1']", { timeout: 40000 });
        await p.locator("#gq").click(); await p.locator("#gq").fill("02139"); await p.keyboard.press("Enter").catch(() => {});
        await p.waitForSelector("#geofs .mi, #geoMenu .mi", { timeout: 15000 }); await p.locator("#geofs .mi, #geoMenu .mi", { hasText: "02139" }).first().click();
        await p.waitForFunction(() => document.body.dataset.pcshape === "postal:us:02139", null, { timeout: 15000 }).catch(() => {});
        const times = [];
        for (let k = 0; k < 3; k++) {
          const t = await p.evaluate(() => new Promise((ok) => { const t0 = performance.now(); document.querySelector("#pcPick .lbl").click(); const tick = () => document.querySelector("#profile h1")?.textContent === "ZIP 02139" && !document.querySelector("#profile").hidden ? ok(performance.now() - t0) : requestAnimationFrame(tick); tick(); }));
          times.push(Math.round(t)); const r = await prof(p); if (k === 0) ok("udx.054 chip label opens the profile at /p/postal:us:02139", r.path === "/p/postal:us:02139", r.path);
          await p.locator("#back").click(); await p.waitForFunction(() => document.querySelector("#profile").hidden, null, { timeout: 5000 });
        }
        const r = await p.evaluate(() => ({ path: location.pathname, chip: !document.querySelector("#pcPick").hidden }));
        ok("udx.054 Back returns to the list with the postal pick kept", r.path === "/" && r.chip, r);
        ok("udx.054 warm profile open < 300 ms (median of 3 after the first)", times.slice(1).sort((a, b) => a - b)[0] < 300 && Math.max(...times.slice(1)) < 300, times);
        console.log(`udx.054 warm postal profile open ms: ${times.join(", ")}`);
        const h = await p.evaluate(() => fetch("/api/health").then((r) => r.json())); ok("udx.054 /api/health static, db null", h.static === true && h.db === null, h);
        await p.close();
      }
    }
    if (BUGS.includes("055")) {
      // udx.055: map/list sync + 119th-Congress district filter. Points on the map = sum of the rows' in-area counts.
      const rowsSum = () => page.evaluate(() => [...document.querySelectorAll("#list li .sub")].reduce((a, e) => { const m = /· ([\d,]+) in /.exec(e.textContent); return a + (m ? +m[1].replace(/,/g, "") : 0); }, 0));
      const ptsNow = async () => { await page.waitForFunction(() => window.__mapPts && window.__mapPts.mode !== "none", null, { timeout: 15000 }).catch(() => {}); await page.waitForTimeout(300); return page.evaluate(() => ({ ...window.__mapPts, crumbs: document.getElementById("crumbs").innerText.replace(/\s+/g, " "), n: document.querySelectorAll("#list li").length, ds: document.body.dataset.pts })); };
      await go({ q: "starbucks", gs: "42", gd: "4203" });
      let r = await ptsNow(), sum = await rowsSum();
      ok("udx.055 PA-03 deep link: crumbs end in PA-03, points drawn = sum of row counts (> 0)", /PA-03/.test(r.crumbs) && r.total > 0 && r.total === sum && String(r.total) === r.ds, { crumbs: r.crumbs, total: r.total, sum, ds: r.ds });
      await go({ q: "starbucks", gs: "42" });
      r = await ptsNow(); sum = await rowsSum();
      ok("udx.055 PA: points drawn = sum of row counts", r.mode === "points" && r.total > 0 && r.total === sum, { total: r.total, sum });
      await go({ q: "starbucks" });
      r = await ptsNow();
      ok("udx.055 national: state bubbles with the listed rows' US locations", r.mode === "bubbles" && r.total > 0 && r.states > 10, { total: r.total, states: r.states, outside: r.outside });
      await go({ gs: "42" });
      await page.locator("#gq").click(); await page.locator("#gq").fill("PA-03"); await waitGeo(".mi", 15000);
      const first = await page.locator("#geofs .mi, #geoMenu:not([hidden]) .mi").first().innerText();
      await page.keyboard.press("Enter"); await page.waitForTimeout(600);
      const st = await S();
      ok("udx.055 Geo search 'PA-03' picks the district (gd 4203)", /PA-03/.test(first) && st.gd === "4203" && st.gs === "42", { first: first.replace(/\s+/g, " "), st });
      await shot("055-pa03");
    }
    if (BUGS.includes("056")) {
      // udx.056: speed-audit leftovers. Shell ETag/304, no public source map, URL writes off the keystroke path (WebKit's
      // 100 history writes per 10 s limit froze the list), idle search warm-up, Dex/Topic menus not rescanned on typing.
      if (w === WS[0]) { // server checks: once per engine
        const hdr = async (u, h = {}) => { const r = await fetch(BASE + u, { headers: h }); const b = await r.arrayBuffer(); return { st: r.status, et: r.headers.get("etag"), cc: r.headers.get("cache-control"), len: b.byteLength }; };
        const sh = [];
        for (const u of ["/", "/app.js", "/app.css", "/lib/leaflet.js", "/listpts.js", "/current.json", "/p/postal:us:02139"]) {
          const a = await hdr(u, { "Accept-Encoding": "br, gzip" }), id = await hdr(u, { "Accept-Encoding": "identity" });
          const n1 = await hdr(u, { "Accept-Encoding": "br, gzip", "If-None-Match": a.et ?? "x" }), n2 = await hdr(u, { "Accept-Encoding": "br, gzip", "If-None-Match": '"nope"' });
          const n3 = await hdr(u, { "Accept-Encoding": "identity", "If-None-Match": a.et ?? "x" });
          sh.push({ u, ok: a.st === 200 && !!a.et && a.cc === "no-cache" && n1.st === 304 && n1.len === 0 && n2.st === 200 && n2.len === a.len && (u === "/current.json" || (id.et !== a.et && n3.st === 200)) });
        }
        ok("udx.056 app shell: ETag per representation, matching If-None-Match -> 304 (no body), other -> 200", sh.every((x) => x.ok), sh.filter((x) => !x.ok));
        const rg = await hdr("/app.js", { Range: "bytes=0-9", "If-None-Match": (await hdr("/app.js")).et });
        const sn = await hdr("/snap/" + (await (await fetch(BASE + "/current.json")).json()).manifest.split("/snap/")[1]);
        ok("udx.056 Range reads and /snap/* unchanged (206, immutable)", rg.st === 206 && rg.len === 10 && /immutable/.test(sn.cc ?? ""), { rg, sn });
        const maps = await Promise.all(["/app.js.map", "/app.js.map.br", "/app.js.map.gz", "/postal.js.map"].map((u) => hdr(u).then((x) => x.st)));
        const js = await (await fetch(BASE + "/app.js")).text();
        ok("udx.056 source map not public (*.map 404, no sourceMappingURL in app.js)", maps.every((x) => x === 404) && !/sourceMappingURL/.test(js), maps);
      }
      // fast typing: 150 keystrokes 40 ms apart, then a real query; the list and the URL must follow (WebKit limit)
      const hw = []; const onWarn = (m) => { if (/history|replaceState|pushState/i.test(m.text())) hw.push(m.text()); }; page.on("console", onWarn);
      await go(null);
      await page.waitForSelector("body[data-full='1']", { timeout: 30000 });
      await clickQ();
      for (let i = 0; i < 150; i++) { if (i % 2 === 0) await page.keyboard.type("x"); else await page.keyboard.press("Backspace"); await page.waitForTimeout(40); }
      await page.keyboard.type("philadelphia", { delay: 50 }); await page.waitForTimeout(150);
      let d = await page.evaluate(() => window.__dexCheck());
      const t0 = Date.now(); await page.waitForFunction(() => /#s=/.test(location.hash) && JSON.parse(atob(location.hash.split("#s=")[1].replace(/-/g, "+").replace(/_/g, "/"))).q === "philadelphia", null, { timeout: 12000 }).catch(() => {});
      const lag = Date.now() - t0; let st = await S();
      ok("udx.056 162 fast keystrokes: list = full scan for the typed text at once, URL q follows (<= 10 s at this rate), no history errors", d.q === "philadelphia" && d.list.length > 0 && d.list.join() === d.scan.join() && st.q === "philadelphia" && hw.length === 0, { q: d.q, n: d.list.length, same: d.list.join() === d.scan.join(), urlq: st.q, urlLagMs: lag, hw: hw.slice(0, 2) });
      // rapid typing with no waits (several chars per frame) + backspaces: same rows as a full scan after every burst
      const bursts = []; for (const q of ["univ", "university of p", "university of", "starbucks", "st", "wash"]) {
        await fillQ(""); await page.keyboard.type(q, { delay: 0 }); await page.waitForTimeout(120);
        d = await page.evaluate(() => window.__dexCheck()); bursts.push({ q, ok: d.q === q && d.list.join() === d.scan.join(), n: d.list.length }); }
      ok("udx.056 burst typing: list = full scan after each burst", bursts.every((b) => b.ok), bursts);
      // open a row within the URL gap: Back returns to the list for the full typed text
      await fillQ(""); await page.waitForTimeout(300);
      await clickQ(); await page.keyboard.type("starbucks", { delay: 30 });
      await page.waitForFunction(() => document.querySelector("#list li .nm")?.textContent?.toLowerCase().includes("starbucks"), null, { timeout: 5000 }).catch(() => {});
      await page.locator("#list li").first().click();
      await page.waitForSelector("#profile:not([hidden]) h1", { timeout: 15000 });
      await page.goBack(); await page.waitForSelector("#listView:not([hidden])", { timeout: 10000 }); await page.waitForTimeout(400);
      st = await S(); const qv = await page.inputValue("#q");
      ok("udx.056 type then open a row at once: Back returns to the list for the whole query", st.q === "starbucks" && qv === "starbucks" && !st.open, { st, qv });
      page.off("console", onWarn);
      // Dex menu open while the query changes: same nodes (no rescan); a filter change still refreshes the counts
      // (starts inside PA with its lazy rows loaded: a menu left open while a state's lazy rows arrive keeps its old
      // counts until reopened, same as udx.055 -- noted in reports/speed-fixes-2026-11-02.md)
      await go({ gs: "42" }); await page.waitForSelector("body[data-full='1']", { timeout: 30000 }); await page.waitForTimeout(1500);
      await page.locator("#dexBtn").click(); await page.waitForSelector("#dexMenu:not([hidden]) .mi", { timeout: 10000 });
      const m0 = await page.evaluate(() => { const el = document.querySelector("#dexMenu .mi"); window.__m0 = el; return document.getElementById("dexMenu").innerHTML; });
      await page.evaluate(() => { const q = document.getElementById("q"); q.value = "hosp"; q.dispatchEvent(new Event("input", { bubbles: true })); });
      await page.waitForTimeout(300);
      const m1 = await page.evaluate(() => ({ same: document.querySelector("#dexMenu .mi") === window.__m0, html: document.getElementById("dexMenu").innerHTML, open: !document.getElementById("dexMenu").hidden }));
      await page.evaluate((h) => { location.hash = h; }, hash({ q: "hosp", gs: "42", gc: "42101" }));
      await page.waitForTimeout(1500);
      const m2 = await page.evaluate(() => document.getElementById("dexMenu").innerHTML);
      await page.keyboard.press("Escape"); await page.locator("#dexBtn").click(); await page.waitForSelector("#dexMenu:not([hidden]) .mi", { timeout: 10000 });
      const m3 = await page.evaluate(() => document.getElementById("dexMenu").innerHTML);
      ok("udx.056 open Dex menu: typing keeps it as is, a Geo change refreshes counts (= a fresh open)", m1.open && m1.same && m1.html === m0 && m2 !== m0 && m2 === m3, { open: m1.open, same: m1.same, changed: m2 !== m0, fresh: m2 === m3 });
      await page.keyboard.press("Escape");
      // idle warm-up finishes and leaves results identical
      const wm = await page.waitForSelector("body[data-warm='1']", { timeout: 20000 }).then(() => true, () => false);
      ok("udx.056 search warm-up done in idle time (body[data-warm=1])", wm);
    }
    if (BUGS.includes("059")) {
      // udx.059 (v3 PR #684 / QA-334): "Washington, DC", "Washington DC", "Washington D.C.", "Washington, D.C." in Geo search
      // list District of Columbia (state 11) first and Enter picks it; "DC" / "D.C." / "District of Columbia" still do.
      // Plain "Washington" and "Washington County" give the same menu and Enter result as the udx.056 baseline.
      const open59 = async (ref = false) => {
        const p = await ctx.newPage(); if (ref) await routeRef(p, REF056);
        await p.goto(BASE + "/"); await p.waitForSelector("body[data-ready='1'][data-map='1']", { timeout: 40000 }); await p.waitForSelector("body[data-geo='1']", { timeout: 40000 });
        return p;
      };
      const try59 = async (ref, q) => {
        const p = await open59(ref);
        await p.locator("#gq").click(); await p.locator("#gq").fill(q); await p.waitForTimeout(500);
        const items = await p.evaluate(() => [...(document.body.classList.contains("geofs") ? document.querySelectorAll("#geofs .mi") : document.querySelectorAll("#geoMenu .mi"))].map((e) => (e.dataset.k ?? "") + "|" + e.textContent.trim()));
        await p.keyboard.press("Enter"); await p.waitForTimeout(600);
        const crumbs = await p.evaluate(() => document.querySelector("#crumbs")?.textContent ?? "");
        await p.close(); return { items, crumbs };
      };
      for (const q of ["Washington, DC", "Washington DC", "Washington D.C.", "Washington, D.C.", "DC", "D.C.", "District of Columbia"]) {
        const r = await try59(false, q);
        ok(`udx.059 Geo "${q}": District of Columbia first, Enter picks it`, /^11\|District of Columbia/.test(r.items[0] ?? "") && /District of Columbia$/.test(r.crumbs), { first: r.items[0], crumbs: r.crumbs });
      }
      for (const q of ["Washington", "Washington County"]) {
        const a = await try59(false, q), b = USE056 ? await try59(true, q) : null;
        ok(`udx.059 Geo "${q}": no District of Columbia, same menu + Enter as ${USE056 ? "udx.056" : "before"}`, !a.items.some((x) => x.startsWith("11|")) && (!b || JSON.stringify(a) === JSON.stringify(b)), { first: a.items.slice(0, 2), crumbs: a.crumbs, same: b ? JSON.stringify(a) === JSON.stringify(b) : null });
      }
    }
    if (BUGS.some((id) => ["L03", "L06", "L07", "L08", "L09", "L11", "L12"].includes(id))) {
      const crumbsOf = async () => ((await page.textContent("#crumbs")) ?? "").replace(/\s+/g, " ").trim();
      // Global search re-renders when its bucket arrives. Wait until the merged list and the head stop changing.
      const settleDex = async () => {
        let last = "", same = 0;
        for (let i = 0; i < 50 && same < 3; i++) {
          await page.waitForTimeout(100);
          const now = await page.evaluate(() => {
            const d = window.__dexCheck?.();
            return JSON.stringify({ ids: d?.list ?? [], head: document.querySelector("#listHead")?.textContent ?? "", full: !!d?.full });
          });
          same = now === last && /"full":true/.test(now) && !/Loading/.test(now) ? same + 1 : 0;
          last = now;
        }
      };
      const countGrammar = (head, count, n) => {
        const word = n === 1 ? "Dex entry" : "Dex entries";
        const num = n.toLocaleString("en-US");
        const tail = n === 1 ? "entry" : "entries";
        return head.trim().startsWith(`${num} ${word}`) && !/\b1 Dex entries\b/.test(head) && count.trim().startsWith(`${num} ${tail}`);
      };
      const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
      if (BUGS.includes("L03")) {
        // UDX-L03: a loaded image keeps its credit; a failed image (placeholder glyph) does not.
        await page.route("https://commons.wikimedia.org/**", (r) => r.fulfill({ status: 200, contentType: "image/png", body: PNG }));
        await go({ open: "county:18003" });
        await page.waitForSelector("#profile h1");
        const loaded = await page.waitForFunction(() => {
          const img = document.querySelector("#profile .phead img");
          return img && img.complete && img.naturalWidth > 0 ? img.naturalWidth : 0;
        }, null, { timeout: 8000 }).then(() => true, () => false);
        const cred = await page.textContent("#profile .imgcred").catch(() => "");
        ok("UDX-L03 a profile image that loads keeps its Image credit", loaded && /Image:/.test(cred ?? "") && /Public domain/.test(cred ?? ""), cred);
        await page.unroute("https://commons.wikimedia.org/**");
        await go({ open: "county:18003" });
        await page.waitForSelector("#profile h1");
        await page.waitForFunction(() => !!document.querySelector("#profile .phead svg") && !document.querySelector("#profile .imgcred"), null, { timeout: 8000 }).catch(() => {});
        const failed = await page.evaluate(() => ({
          svg: !!document.querySelector("#profile .phead svg"),
          cred: document.querySelector("#profile .imgcred")?.textContent ?? "",
          snap: [...document.querySelectorAll("#profile .credit")].map((e) => e.textContent).join(" | "),
        }));
        ok("UDX-L03 a failed image shows the placeholder and no Image credit", failed.svg && !/Image:/.test(failed.cred) && /Snapshot/.test(failed.snap), failed);
      }
      if (BUGS.includes("L06")) {
        // UDX-L06: a point just under the top bars must auto-pan so the popup clears the bars (and the phone sheet).
        await go({ gs: "42", gc: "42101" });
        await page.waitForFunction(() => window.__mapPts && window.__mapPts.mode === "points" && window.__mapPts.total > 0, null, { timeout: 20000 });
        const spot = await page.evaluate(() => {
          const map = window.__map, d = window.__pts && window.__pts._d;
          if (!d || !d.n) return null;
          const unX = (x) => x * 360 - 180;
          const unY = (y) => { const e = Math.exp((0.5 - y) * 4 * Math.PI); const s = (e - 1) / (e + 1); return Math.asin(Math.max(-1, Math.min(1, s))) * 180 / Math.PI; };
          const i = Math.min(d.n - 1, (d.n / 3) | 0);
          const ll = L.latLng(unY(d.wy[i]), unX(d.wx[i]));
          map.setView(ll, Math.max(map.getZoom(), 12), { animate: false });
          const bars = document.getElementById("barTopic").getBoundingClientRect().bottom;
          const desk = window.matchMedia("(min-width: 900px)").matches;
          const panelR = document.getElementById("panel").getBoundingClientRect().right;
          const targetX = desk ? Math.min(map.getSize().x - 80, panelR + 140) : map.getSize().x / 2;
          const p = map.latLngToContainerPoint(ll);
          map.panBy([p.x - targetX, p.y - (bars + 36)], { animate: false });
          const q = map.latLngToContainerPoint(ll);
          return { x: q.x, y: q.y, bars };
        });
        ok("UDX-L06 a point sits just under the top bars before the click", !!spot && spot.y > spot.bars && spot.y < spot.bars + 80, spot);
        if (spot) await page.mouse.click(spot.x, spot.y);
        const popped = await page.waitForFunction(() => {
          const pop = document.querySelector(".leaflet-popup");
          if (!pop) return null;
          const r = pop.getBoundingClientRect();
          const bar = document.getElementById("barTopic").getBoundingClientRect().bottom;
          const sheet = document.getElementById("panel").getBoundingClientRect();
          const desk = window.matchMedia("(min-width: 900px)").matches;
          const bot = desk ? document.getElementById("barBottom").getBoundingClientRect().top : sheet.top;
          const pad = window.__popupPad;
          if (!(r.height > 16 && r.top >= bar - 1 && r.bottom <= bot + 1)) return null;
          return { top: Math.round(r.top), bottom: Math.round(r.bottom), bar: Math.round(bar), bot: Math.round(bot), padTop: pad && pad.tl[1] };
        }, null, { timeout: 4000 }).catch(() => null);
        const info = popped ? await popped.jsonValue() : null;
        ok("UDX-L06 popup is fully inside the visible map (below the bars, above the sheet or bottom bar)", !!info && info.padTop >= info.bar - 2, info);
      }
      if (BUGS.includes("L07")) {
        // UDX-L07: list scroll survives in-app Back and browser Back.
        const scrollRound = async (how) => {
          await go({ gs: "42" });
          await page.waitForFunction(() => document.getElementById("panel").scrollHeight > 2400, null, { timeout: 15000 });
          const before = await page.evaluate(() => { const p = document.getElementById("panel"); p.scrollTop = 1200; return p.scrollTop; });
          const id = await page.evaluate(() => {
            const panel = document.getElementById("panel");
            const pr = panel.getBoundingClientRect();
            const li = [...document.querySelectorAll("#list li")].find((el) => { const r = el.getBoundingClientRect(); return r.top >= pr.top + 30 && r.bottom <= pr.bottom - 4; });
            return li ? li.dataset.id : "";
          });
          if (id) await page.locator(`#list li[data-id="${id}"]`).click();
          await page.waitForSelector("#profile:not([hidden]) h1", { timeout: 15000 });
          if (how === "back") await page.locator("#back").click();
          else await page.goBack();
          await page.waitForSelector("#listView:not([hidden])", { timeout: 10000 });
          await page.waitForTimeout(250);
          const after = await page.evaluate(() => document.getElementById("panel").scrollTop);
          return { before, after, id };
        };
        const appBack = await scrollRound("back");
        ok("UDX-L07 in-app Back restores the list scroll offset", appBack.before > 800 && Math.abs(appBack.after - appBack.before) <= 2, appBack);
        const hist = await scrollRound("history");
        ok("UDX-L07 browser Back restores the list scroll offset", hist.before > 800 && Math.abs(hist.after - hist.before) <= 2, hist);
      }
      if (BUGS.includes("L08")) {
        await go(null);
        await page.waitForSelector("body[data-full='1']", { timeout: 20000 });
        await page.locator("#dexBtn").click();
        await page.waitForSelector("#dexMenu:not([hidden]) .mi");
        const menu = await page.evaluate(() => ({
          rows: [...document.querySelectorAll("#dexMenu button.mi")].map((b) => ({ v: b.dataset.v, n: b.querySelector(".n")?.textContent ?? "", dis: b.disabled })),
          note: [...document.querySelectorAll("#dexMenu [data-needgeo]")].map((e) => e.textContent),
        }));
        const ccd = menu.rows.find((r) => r.v === "census/census_cousub");
        const county = menu.rows.find((r) => r.v === "government/county");
        ok("UDX-L08 zero-count census items are disabled and say to pick a state or province", !!ccd && ccd.dis && ccd.n === "0" && menu.rows.filter((r) => r.v.startsWith("canada")).every((r) => r.dis) && menu.note.some((t) => /Pick a state or province to load census areas/.test(t ?? "")) && !!county && !county.dis && county.n !== "0", { ccd, note: menu.note, county });
        await page.evaluate(() => document.querySelector('#dexMenu button.mi[data-v="census/census_cousub"]')?.click());
        const stayed = await S();
        ok("UDX-L08 a disabled zero-count item does not apply", !stayed.dex, stayed);
        await go({ dex: "census/census_cousub" });
        await page.waitForSelector("body[data-full='1']", { timeout: 20000 });
        const empty = await page.textContent("#listMore");
        ok("UDX-L08 a deep-linked empty census filter explains itself", /Pick a state or province to load census areas/.test(empty ?? "") && !/Nothing matches these filters/.test(empty ?? ""), empty);
        // A zero-count Dex item stays disabled, and a global-search list is left alone by that.
        await go(null);
        await page.waitForSelector("body[data-full='1']", { timeout: 20000 });
        await fillQ("Paris");
        await settleDex();
        await page.locator("#dexBtn").click();
        await page.waitForSelector("#dexMenu:not([hidden]) .mi");
        const gxList = await page.evaluate(() => {
          const rows = [...document.querySelectorAll("#list li[data-id]")].map((li) => {
            const s = getComputedStyle(li);
            return { id: li.dataset.id, t: li.innerText.slice(0, 80), hidden: li.hidden || s.display === "none" || s.visibility === "hidden", dis: li.hasAttribute("disabled") || li.getAttribute("aria-disabled") === "true" };
          });
          const zero = [...document.querySelectorAll("#dexMenu button.mi")].filter((b) => (b.querySelector(".n")?.textContent ?? "") === "0");
          return { rows, total: window.__dexCheck().list.length, zeroOff: zero.filter((b) => b.disabled).map((b) => b.dataset.v), zeroOn: zero.filter((b) => !b.disabled).map((b) => b.dataset.v) };
        });
        ok("UDX-L08 global search rows stay visible and enabled while zero-count Dex items are disabled", gxList.total > 1 && gxList.rows.length > 0 && gxList.rows.every((r) => !r.hidden && !r.dis) && gxList.rows.some((r) => /France/.test(r.t)) && gxList.zeroOff.length > 0, { total: gxList.total, shown: gxList.rows.length, zeroOff: gxList.zeroOff.slice(0, 6), zeroOn: gxList.zeroOn.slice(0, 6) });
        await page.evaluate(() => document.querySelector("#dexMenu button.mi:disabled")?.click());
        const kept = await page.evaluate(() => ({ n: window.__dexCheck().list.length, rows: document.querySelectorAll("#list li[data-id]").length }));
        const st = await S();
        ok("UDX-L08 clicking a disabled zero-count item does not clear global search results", !st.dex && kept.n === gxList.total && kept.rows > 0, { dex: st.dex, n: kept.n, rows: kept.rows });
      }
      if (BUGS.includes("L09")) {
        await go({ open: "country:de" });
        await page.waitForSelector("#profile h1");
        let crumbs = await crumbsOf();
        let ph = await page.getAttribute("#gq", "placeholder");
        ok("UDX-L09 Germany crumbs are World › Germany and the place box matches", /World\s*›\s*Germany/.test(crumbs) && ph === "Germany", { crumbs, ph });
        await go({ open: "subdiv:ca-on" });
        await page.waitForSelector("#profile h1");
        crumbs = await crumbsOf(); ph = await page.getAttribute("#gq", "placeholder");
        ok("UDX-L09 Ontario crumbs are Canada › Ontario and the place box matches", /Canada\s*›\s*Ontario/.test(crumbs) && ph === "Ontario", { crumbs, ph });
        await go({ open: "county:18003" });
        await page.waitForSelector("#profile h1");
        crumbs = await crumbsOf(); ph = await page.getAttribute("#gq", "placeholder");
        ok("UDX-L09 Allen County crumbs are United States › Indiana and the place box matches", /(United States|US)\s*›\s*Indiana/.test(crumbs) && ph === "Indiana", { crumbs, ph });
        await go({ gs: "42", open: "county:42003" });
        await page.waitForSelector("#profile h1");
        crumbs = await crumbsOf();
        ok("UDX-L09 a profile inside the selected state keeps that state's crumbs", /Pennsylvania/.test(crumbs) && !/Indiana/.test(crumbs), crumbs);
      }
      if (BUGS.includes("L11")) {
        await go(null);
        const title = await page.title();
        const build = await page.getAttribute("#build", "title");
        ok("UDX-L11 production title is Ultredex, not a local mockup", title === "Ultredex" && /Ultredex · app dex094 · snapshot /.test(build ?? "") && !/mockup/i.test(title + " " + build) && !/dex086/.test(build ?? ""), { title, build });
      }
      if (BUGS.includes("L12")) {
        await go({ gs: "56", q: "Starbucks" });
        await page.waitForFunction(() => /Dex entr/.test(document.querySelector("#listHead")?.textContent || ""), null, { timeout: 20000 });
        const head = (await page.textContent("#listHead")) ?? "";
        const count = (await page.textContent("#count")) ?? "";
        ok("UDX-L12 one Dex row is singular in the list head and the count", /^1 Dex entry\b/.test(head.trim()) && !/1 Dex entries/.test(head) && /^1 entry\b/.test(count.trim()), { head: head.slice(0, 80), count });
        await go({ dex: "government/nation" });
        await page.waitForFunction(() => /Dex entr/.test(document.querySelector("#listHead")?.textContent || ""), null, { timeout: 20000 });
        const nation = (await page.textContent("#listHead")) ?? "";
        ok("UDX-L12 the country filter is singular when it is one row", /^1 Dex entry\b/.test(nation.trim()), nation.slice(0, 80));
        await go(null);
        await page.waitForSelector("body[data-full='1']", { timeout: 20000 });
        const many = (await page.textContent("#listHead")) ?? "";
        ok("UDX-L12 more than one row stays plural", /[\d,]{2,} Dex entries\b/.test(many), many.slice(0, 80));
        // The same head counts the merged global-search list, not the national rows alone.
        const globalCount = async (q) => {
          await fillQ("");
          await fillQ(q);
          await settleDex();
          return page.evaluate(() => {
            const d = window.__dexCheck();
            return { n: d.list.length, head: document.querySelector("#listHead")?.textContent ?? "", count: document.querySelector("#count")?.textContent ?? "", sample: [...document.querySelectorAll("#list li")].slice(0, 3).map((li) => li.innerText.replace(/\s+/g, " ").slice(0, 90)) };
          });
        };
        const paris = await globalCount("Paris");
        ok("UDX-L12 global search with more than one row is plural and matches the merged list", paris.n > 1 && countGrammar(paris.head, paris.count, paris.n) && paris.sample.some((t) => /France/.test(t)), { n: paris.n, head: paris.head.slice(0, 80), sample: paris.sample });
        const oneGx = await globalCount("Chicago Public School District 299");
        ok("UDX-L12 one global-search row is singular in the list head and the count", oneGx.n === 1 && countGrammar(oneGx.head, oneGx.count, 1) && /^1 Dex entry\b/.test(oneGx.head.trim()) && !/1 Dex entries/.test(oneGx.head), { n: oneGx.n, head: oneGx.head.slice(0, 80), sample: oneGx.sample });
      }
    }
    if (BUGS.some((id) => ["L14", "L15", "L17", "L18", "L19", "L20", "L21", "L22", "L23", "L25"].includes(id))) {
      const topicRows = async () => page.evaluate(() => [...document.querySelectorAll("#topicMenu button.mi")].map((b) => ({ v: b.dataset.v, label: b.querySelector(".lbl")?.textContent ?? "", n: b.querySelector(".n")?.textContent ?? "", dis: b.disabled })));
      if (BUGS.includes("L14")) {
        await go(null);
        await page.waitForSelector("body[data-full='1']", { timeout: 20000 });
        await page.locator("#topicBtn").click();
        await page.waitForSelector("#topicMenu:not([hidden]) .mi");
        const menu = await topicRows();
        const gov = menu.find((r) => r.label === "Government");
        const county = menu.find((r) => r.label === "County");
        const zeros = menu.filter((r) => r.v && r.n === "0");
        ok("UDX-L14 Government and County counts are not zero", !!gov && !gov.dis && gov.n !== "0" && Number(gov.n.replace(/,/g, "")) > 1000 && !!county && !county.dis && county.n !== "0", { gov, county });
        ok("UDX-L14 a zero-count topic is disabled", zeros.length === 0 || zeros.every((r) => r.dis), zeros.slice(0, 4));
        await page.locator('#topicMenu button.mi[data-v="government"]').click();
        await page.waitForFunction(() => /Dex entr/.test(document.querySelector("#listHead")?.textContent || "") && !/Nothing matches/.test(document.querySelector("#listMore")?.textContent || ""), null, { timeout: 20000 });
        const head = (await page.textContent("#listHead")) ?? "";
        const st = await S();
        ok("UDX-L14 choosing Government filters the list", st.topic === "government" && /^[\d,]+ Dex entries/.test(head.trim()) && !/^0 Dex entries/.test(head.trim()), head.slice(0, 80));
        if (zeros.length) {
          await page.locator("#topicBtn").click();
          await page.evaluate(() => document.querySelector("#topicMenu button.mi:disabled")?.click());
          const stayed = await S();
          ok("UDX-L14 a disabled zero-count topic does not apply", stayed.topic === "government", stayed.topic);
        } else ok("UDX-L14 a disabled zero-count topic does not apply", true, "no zero rows");
      }
      if (BUGS.includes("L17")) {
        await go(null);
        await page.waitForSelector("#bLyr");
        const hit = await page.evaluate(() => {
          const b = document.getElementById("bLyr").getBoundingClientRect();
          const t = document.getElementById("barTopic").getBoundingClientRect();
          const el = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
          return { top: Math.round(b.top), topicBottom: Math.round(t.bottom), id: el && (el.id || el.closest("button")?.id || el.tagName), below: b.top >= t.bottom - 1 };
        });
        ok("UDX-L17 Boundaries sits below the Topic bar and receives the click", hit.below && hit.id === "bLyr", hit);
      }
      if (BUGS.includes("L20")) {
        await go(null);
        await page.locator("#bSearch").click();
        await page.waitForFunction(() => document.body.classList.contains("srchfs"));
        const icon = await page.evaluate(() => {
          const b = document.getElementById("bSearch");
          const svg = b.querySelector("svg");
          const cs = getComputedStyle(b), ss = getComputedStyle(svg);
          return { bg: cs.backgroundColor, stroke: ss.stroke };
        });
        ok("UDX-L20 the open search icon is light on the dark button", icon.bg === "rgb(0, 0, 0)" && icon.stroke === "rgb(255, 255, 255)", icon);
      }
      if (BUGS.includes("L15")) {
        await go(null);
        const nav = await page.evaluate(() => {
          const n = document.getElementById("navTabs");
          const kids = [...n.children].map((el) => ({ tag: el.tagName, t: el.textContent.trim(), w: Math.round(el.getBoundingClientRect().width), btn: el.tagName === "BUTTON" }));
          const widths = kids.map((k) => k.w);
          return { labels: kids.map((k) => k.t), buttons: kids.filter((k) => k.btn).map((k) => k.t), centerBtn: kids[2].btn, equal: Math.max(...widths) - Math.min(...widths) <= 1 };
        });
        ok("UDX-L15 five equal tabs, empty center, no Analytics tab", nav.labels.join(",") === "Profile,Directory,,Saved,News" && nav.buttons.join(",") === "Profile,Directory,Saved,News" && !nav.centerBtn && nav.equal && !nav.labels.includes("Analytics"), nav);
        await page.locator("#navNews").click();
        const news = ((await page.textContent("#newsView")) ?? "").replace(/\s+/g, " ").trim();
        ok("UDX-L15 News is an empty state with no fabricated stories", /No news in this snapshot/.test(news) && !/breaking/i.test(news), news.slice(0, 80));
        await page.locator("#navProf").click();
        const emptyP = ((await page.textContent("#profile")) ?? "").replace(/\s+/g, " ");
        ok("UDX-L15 Profile with nothing open is an empty state", /No profile is open/.test(emptyP), emptyP.slice(0, 80));
      }
      if ((w === 1280 || w === 390 || w === 320) && BUGS.includes("L18")) {
        await go(null);
        await page.waitForSelector("body[data-people='1']", { timeout: 20000 });
        await fillQ("John Fetterman");
        await page.waitForFunction(() => /Fetterman/.test(document.querySelector("#secPeople")?.parentElement?.innerText || document.body.innerText), null, { timeout: 15000 }).catch(() => {});
        const found = await page.evaluate(() => ({
          people: document.querySelector("#secPeople")?.textContent ?? "",
          row: [...document.querySelectorAll("#listExtra li, #list li")].some((li) => /Fetterman/.test(li.textContent || "")),
          empty: document.querySelector("#listMore")?.textContent ?? "",
        }));
        ok("UDX-L18 UniSearch lists John Fetterman under People", found.row && /People/.test(found.people) && !/Nothing matches these filters/.test(found.empty), found);
      }
      if ((w === 1280 || w === 390) && BUGS.includes("L19")) {
        await go({ gs: "42", q: "Harvard" });
        await page.waitForFunction(() => document.body.dataset.full === "1" && !/Loading/.test(document.querySelector("#listHead")?.textContent || ""), null, { timeout: 20000 });
        await page.waitForTimeout(400);
        const scoped = await page.evaluate(() => ({
          main: [...document.querySelectorAll("#list .nm")].map((e) => e.textContent),
          elseNames: [...document.querySelectorAll("#listExtra .nm")].map((e) => e.textContent),
          elseHead: document.querySelector("#secElse")?.textContent ?? "",
        }));
        ok("UDX-L19 Pennsylvania + Harvard hides loose typos and shows Harvard elsewhere", !scoped.main.some((n) => /Harmar|Harford/.test(n || "")) && /Elsewhere/.test(scoped.elseHead) && scoped.elseNames.some((n) => /Harvard University/.test(n || "")), scoped);
      }
      if ((w === 1280 || w === 390) && BUGS.includes("L21")) {
        await go({ view: "people", q: "Fetterman" });
        await page.waitForFunction(() => /federal person/.test(document.querySelector("#listHead")?.textContent || ""), null, { timeout: 20000 }).catch(() => {});
        const head = (await page.textContent("#listHead")) ?? "";
        ok("UDX-L21 one federal match is singular", /^1 federal person\b/.test(head.trim()) && !/1 federal people/.test(head), head.slice(0, 100));
      }
      if (w === 1280 && BUGS.includes("L22")) {
        await go({ open: "county:18003" });
        await page.waitForSelector("#profile h1", { timeout: 20000 });
        const body = (await page.textContent("#profile")) ?? "";
        ok("UDX-L22 sources and licences are not internal ids or raw license slugs", !/v3 source_set [0-9a-f]{8}/i.test(body) && !/\bcc0-1\.0\b/.test(body) && !/\bcc-by-sa-\d/.test(body), body.slice(0, 240));
      }
      if (w === 1280 && BUGS.includes("L23")) {
        const crumb = async (open) => {
          await go({ open });
          await page.waitForSelector("#profile h1, #profile .psec", { timeout: 20000 });
          await page.waitForTimeout(300);
          return ((await page.textContent("#crumbs")) ?? "").replace(/\s+/g, " ").trim();
        };
        const fr = await crumb("municipality:fr-46017");
        ok("UDX-L23 a French municipality is World › France", /World\s*›\s*France/.test(fr) && !/^United States$/.test(fr), fr);
        const gb = await crumb("parish:gb-e04007188");
        ok("UDX-L23 a UK parish is World › United Kingdom", /World\s*›\s*United Kingdom/.test(gb), gb);
        const de = await crumb("county:de-120620000000");
        ok("UDX-L23 a German county is World › Germany", /World\s*›\s*Germany/.test(de), de);
        const ind = await crumb("subdivision:in-mp");
        ok("UDX-L23 Madhya Pradesh is India › Madhya Pradesh", /India\s*›\s*Madhya Pradesh/.test(ind), ind);
        const sch = await crumb("school:4222790");
        ok("UDX-L23 a Pennsylvania school district is United States › Pennsylvania", /(United States|US)\s*›\s*Pennsylvania/.test(sch), sch);
        const hv = await crumb("wikidata:Q13371");
        ok("UDX-L23 Harvard is United States › Massachusetts", /(United States|US)\s*›\s*Massachusetts/.test(hv), hv);
      }
      if ((w === 1280 || w === 390) && BUGS.includes("L25")) {
        await go({ q: "Philadelphia" });
        await page.waitForFunction(() => document.body.dataset.full === "1" && document.querySelectorAll("#list li").length > 3, null, { timeout: 20000 });
        await page.waitForTimeout(300);
        const names = await page.evaluate(() => [...document.querySelectorAll("#list .nm")].slice(0, 8).map((e) => e.textContent));
        const city = names.findIndex((n) => n === "Philadelphia city");
        const county = names.findIndex((n) => n === "Philadelphia County");
        const school = names.findIndex((n) => /School District/.test(n || ""));
        ok("UDX-L25 Philadelphia city then Philadelphia County come before a school of that name", city === 0 && county > city && (school < 0 || county < school), names);
      }
      if (w === 320 && BUGS.includes("L15")) {
        for (const [office, label] of [["cand", "Candidates"], ["member", "Members"]]) {
          await go({ view: "people", office, q: "Harvard" });
          await page.waitForSelector("#dexBtn .lbl");
          const chip = await page.evaluate(() => {
            const l = document.querySelector("#dexBtn .lbl");
            return { text: l.textContent, cut: l.scrollWidth > l.clientWidth + 0.5 };
          });
          ok(`UDX-L15 ${label} chip is whole at 320 with a query`, chip.text === label && !chip.cut, chip);
        }
      }
    }
    ok("no console errors (blocked external thumbnails + WebKit PMTiles access-control pageerrors tolerated)", errors.length === 0, errors.slice(0, 3).join(" | "));
    console.log(`${tag} blocked external requests: ${blocked.length} (${[...new Set(blocked.map((u) => new URL(u).hostname))].join(", ") || "none"})`);
    await ctx.close();
  }
  await browser.close();
}
const fails = results.filter((r) => !r.pass);
writeFileSync(`${OUT}bugs-results.json`, JSON.stringify(results, null, 1));
console.log(`\n${results.length - fails.length}/${results.length} passed`);
process.exit(fails.length ? 1 : 0);
