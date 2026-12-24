/* dex094 layer on PR #6 (ultredex/ultredex#6, cursor/dex094-qa-fixes-3af5), appended to the built app.js.
   1. v3 look for PR #6's five-slot bar (#navTabs): Ultrevote v3 #tabBar from ge0r9b/v3 PR #59 (proto/bottom-nav @ e01514dd):
      filled 24px glyphs above 10px labels, byte-identical icon paths; colours and sizes are in ins094.css. The centre slot
      (where v3 has Votes) stays PR #6's empty, untappable .ntslot. Tab logic stays PR #6's (main.ts showTab / renderBars).
   2. Analytics inside the tabs (G, Nov 9 7:15 AM ET): an inline Insights block in Directory under the list header and an
      Insights section on profiles. Counted in a Web Worker (/insights.js) from the shipped snapshot files, on first use only. */
(() => {
  "use strict";
  if (window.__udxIns) return;
  window.__udxIns = 1;
  const d = document, $ = (id) => d.getElementById(id);
  const ICON = {
    prof: '<path d="M12 11.7a3.7 3.7 0 1 0 0-7.4 3.7 3.7 0 0 0 0 7.4zM5.6 19.5c.2-3.4 2.8-5.3 6.4-5.3s6.2 1.9 6.4 5.3c.05.55-.4.95-.95.95H6.55c-.55 0-1-.4-.95-.95z"/>',
    dir: '<path d="M16.3 10a2.25 2.25 0 1 0 0-4.5 2.25 2.25 0 0 0 0 4.5zM14.7 11.2c1.9.1 3.5 1.2 3.9 3.5.1.55-.3 1-.85 1h-4.3c.25-.85.15-1.8-.35-2.55.55-.85 1.15-1.4 1.6-1.95z"/><path d="M8.5 11.8a3.1 3.1 0 1 0 0-6.2 3.1 3.1 0 0 0 0 6.2zM3.2 18.8c.2-3.15 2.3-4.9 5.3-4.9s5.1 1.75 5.3 4.9c.05.5-.35.95-.85.95H4.05c-.5 0-.9-.45-.85-.95z"/>',
    saved: '<path d="M12 3.1 14.55 8.3l5.75.75-4.2 3.95 1.1 5.65L12 16.15 6.8 18.65l1.1-5.65-4.2-3.95 5.75-.75L12 3.1z"/>',
    news: '<path fill-rule="evenodd" d="M6 4.2h11.6c.9 0 1.6.7 1.6 1.6v10.4c0 1.45-1.15 2.6-2.6 2.6H7.2C5.35 18.8 4 17.4 4 15.55V5.7c0-.83.67-1.5 1.5-1.5H6zm1.35 2.5h8.5v2.15h-8.5V6.7zm0 3.35h3.55v1.2H7.35v-1.2zm4.55 0h3.95v1.2h-3.95v-1.2zm-4.55 2.3h3.55v1.2H7.35v-1.2zm4.55 0h3.95v1.2h-3.95v-1.2z"/>',
  };
  const nav = $("navTabs");
  if (nav) {
    nav.classList.add("v3");
    nav.setAttribute("aria-label", "Main");
    for (const b of nav.querySelectorAll("button.nt")) {
      const ic = ICON[b.dataset.tab]; if (!ic || b.querySelector("svg")) continue;
      const label = b.textContent.trim();
      b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ic}</svg><span>${label}</span>`;
    }
  }
  const standalone = navigator.standalone === true || (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches);
  d.documentElement.classList.toggle("standalone", !!standalone);

  // ---- app state in the URL (#s=, as in main.ts encodeState/decodeState)
  const DEFAULT = { view: "dex", q: "", dex: "", office: "", topic: "", gs: "", gc: "", gd: "", open: "", area: -1 };
  const decode = (h) => {
    const m = /#s=([A-Za-z0-9_-]+)/.exec(h || "");
    if (!m) return { ...DEFAULT };
    try { return { ...DEFAULT, ...JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/-/g, "+").replace(/_/g, "/"))))) }; } catch (e) { return { ...DEFAULT }; }
  };
  const encode = (s) => {
    const o = {}; for (const k of Object.keys(DEFAULT)) if (s[k] !== undefined && s[k] !== DEFAULT[k]) o[k] = s[k];
    if (!Object.keys(o).length) return "";
    return "#s=" + btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };
  const stateNow = () => {
    const s = decode(location.hash);
    const m = /^\/p\/([^/]+)$/.exec(decodeURIComponent(location.pathname));
    if (m && /^postal:/i.test(m[1])) { s.open = m[1]; s.area = -1; }
    return s;
  };
  // a cross-link: one history entry (native push, so main.ts's profile Back counter is untouched), the app re-reads it on popstate,
  // then PR #6's Directory tab is selected
  const go = (s) => {
    const st = { ...DEFAULT, ...s };
    try { History.prototype.pushState.call(history, null, "", "/" + (new URLSearchParams(location.search).get("embed") === "1" ? "?embed=1" : "") + encode(st)); } catch (e) { return; }
    try { window.dispatchEvent(new PopStateEvent("popstate", { state: null })); } catch (e) {}
    const nd = $("navDir"); if (nd && !nd.classList.contains("on")) nd.click();
    const pn = $("panel"); if (pn) pn.scrollTop = 0;
  };
  d.addEventListener("click", (e) => {
    const g = e.target && e.target.closest ? e.target.closest("[data-go]") : null;
    if (!g) return;
    e.preventDefault();
    try { const p = JSON.parse(g.dataset.go); const base = g.closest("#pIns") ? {} : stateNow(); go({ ...base, area: -1, open: "", ...p }); } catch (er) {}
  });

  // ---- Insights worker (lazy)
  let W = null, seq = 0; const waits = new Map();
  const MAN0 = (window.__udxCur && window.__udxCur.manifest) || "";
  function ask(msg) {
    if (!W) {
      try { W = new Worker("/insights.js"); } catch (e) { return Promise.reject(e); }
      W.onmessage = (e) => { const r = waits.get(e.data.rid); if (r) { waits.delete(e.data.rid); e.data.err ? r[1](new Error(e.data.err)) : r[0](e.data.html); } };
      W.onerror = () => { for (const r of waits.values()) r[1](new Error("insights")); waits.clear(); };
      W.postMessage({ type: "init", manifest: MAN0 });
    }
    const id = ++seq;
    return new Promise((y, n) => { waits.set(id, [y, n]); W.postMessage({ ...msg, rid: id }); });
  }
  // Directory: inline block under the list header (collapsed; nothing is fetched until it is opened)
  const lh = $("listHead");
  let insOpen = false, insT = 0, insKey = "";
  if (lh) {
    const box = d.createElement("div");
    box.id = "dxIns"; box.className = "dxins";
    box.innerHTML = '<button id="dxInsBtn" class="insbtn" type="button" aria-expanded="false" aria-controls="dxInsBody"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg><span class="lbl">Insights</span><span class="muted">counts by type, place and category</span><span class="car" aria-hidden="true">▾</span></button><div id="dxInsBody" class="insbody" hidden></div>';
    lh.after(box);
    $("dxInsBtn").addEventListener("click", () => { insOpen = !insOpen; $("dxInsBtn").setAttribute("aria-expanded", String(insOpen)); $("dxInsBody").hidden = !insOpen; box.classList.toggle("open", insOpen); if (insOpen) renderIns(true); });
  }
  function renderIns(now) {
    if (!insOpen) return;
    const s = stateNow(); if (s.open) return;
    const key = JSON.stringify([s.view, s.dex, s.office, s.topic, s.gs, s.gc, s.gd, s.q]);
    if (!now && key === insKey) return;
    insKey = key;
    const body = $("dxInsBody"); if (!body.innerHTML) body.innerHTML = '<p class="muted insload">Counting the Dex…</p>';
    ask({ type: "dir", s }).then((html) => { if (insKey === key) body.innerHTML = html; }).catch(() => { body.innerHTML = '<p class="muted">Insights could not load. Try again.</p>'; insKey = ""; });
  }
  function urlChanged() { clearTimeout(insT); insT = setTimeout(() => renderIns(false), 120); }
  const H = history, aRep = H.replaceState, aPush = H.pushState;
  H.replaceState = function () { const r = aRep.apply(H, arguments); urlChanged(); return r; };
  H.pushState = function () { const r = aPush.apply(H, arguments); urlChanged(); return r; };
  window.addEventListener("popstate", urlChanged);
  window.addEventListener("hashchange", urlChanged);

  // Profiles: Insights section after the header, where the data supports it (the worker returns "" otherwise)
  function onProfile() {
    const pr = $("profile"); if (!pr || pr.hidden) return;
    const s = stateNow(); if (!s.open || /^postal:/i.test(s.open)) return;
    const head = pr.querySelector(".phead"); if (!head) return;
    const old = $("pIns"); if (old && old.dataset.id === s.open) return;
    if (old) old.remove();
    const sec = d.createElement("section"); sec.className = "psec ins"; sec.id = "pIns"; sec.dataset.id = s.open; sec.hidden = true;
    head.after(sec);
    // collapsed like the Directory block: the totals line shows, the breakdowns are added to the page only when opened
    // (so the profile text, e.g. country:us's six territories under Related, appears once; udx.030)
    ask({ type: "prof", id: s.open }).then((html) => {
      if (!sec.isConnected || !html) return;
      const tmp = d.createElement("div"); tmp.innerHTML = html;
      const h2 = tmp.querySelector("h2"); if (h2) h2.remove();
      const t = tmp.querySelector(".itot"); const totH = t ? t.outerHTML : ""; if (t) t.remove();
      const rest = tmp.innerHTML;
      sec.innerHTML = '<button id="pInsBtn" class="insbtn" type="button" aria-expanded="false" aria-controls="pInsBody"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg><span class="lbl">Insights</span><span class="muted">breakdowns from the Dex</span><span class="car" aria-hidden="true">▾</span></button>' + totH + '<div id="pInsBody" class="insbody" hidden></div>';
      const btn = sec.querySelector("#pInsBtn"), body = sec.querySelector("#pInsBody");
      btn.addEventListener("click", () => {
        const open = btn.getAttribute("aria-expanded") !== "true";
        btn.setAttribute("aria-expanded", String(open)); sec.classList.toggle("open", open);
        if (open && !body.innerHTML) body.innerHTML = rest;
        if (!open) body.innerHTML = "";
        body.hidden = !open;
      });
      sec.hidden = false;
    }).catch(() => {});
  }
  let profT = 0;
  const pr0 = $("profile");
  if (pr0 && window.MutationObserver) new MutationObserver(() => { clearTimeout(profT); profT = setTimeout(onProfile, 60); }).observe(pr0, { childList: true, attributes: true, attributeFilter: ["hidden"] });
})();
