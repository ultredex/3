/* dex094: Insights Web Worker (served as /insights.js, started on first use by nav094.js).
   Every number is counted from the snapshot files the app already ships (manifest, search/dex, search/people, topics,
   geo-index boot); nothing is estimated and no server or database is asked. Counting mirrors the app's own filters
   (matchDex / matchPerson: Dex type, topic, state; People office/party, state). County and district filters need the
   per-state member packs, so under a county or district the counts are the state's, and the block says so. */
"use strict";
let BASE = "", M = null, DEX = null, PPL = null, FAM = new Map(), KIND = new Map(), TAG = new Map(), ST = new Map(), READY = null, MAN = "";
const j = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(r.status + " " + u); return r.json(); });
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const fmt = (n) => Number(n || 0).toLocaleString("en-US");
function load() {
  return (READY ??= (async () => {
    let man = MAN;
    if (!man) man = (await j("/current.json")).manifest;
    BASE = man.replace(/[^/]+$/, "");
    M = await j(man);
    const f = M.files || {};
    const [dex, ppl, top, geo] = await Promise.all([
      j(BASE + ((M.files_lazy && M.files_lazy.dex) || f.dex)),
      f.people ? j(BASE + f.people).catch(() => []) : [],
      j(BASE + f.topics),
      j(BASE + f.geo_index.replace(/\.json$/, ".boot.json")).catch(() => j(BASE + f.geo_index)),
    ]);
    DEX = dex.map((r) => ({ i: r.i, n: r.n, f: r.f, k: r.k, c: r.c || "", s: r.s || [], t: r.t || [], np: r.np | 0 }));
    PPL = (ppl || []).map((p) => ({ pa: p.pa || "", s: p.s || [], o: p.o || [], m: p.m ? 1 : 0 }));
    for (const t of top) { if (t.level === 1) FAM.set(t.slug, t.label); else if (t.level === 2) KIND.set(t.slug, t.label); else if (t.level === 3) TAG.set(t.slug, t.label); }
    for (const s of (geo && geo.states) || []) ST.set(s.k, s);
  })());
}
const stName = (k) => (ST.get(k) || {}).n || k;
const famLabel = (f) => FAM.get(f) || f;
const tagLabel = (t) => TAG.get(t) || ((x) => x.charAt(0).toUpperCase() + x.slice(1))(String(t).replace(/^tag:/, ""));
const kindLabel = (fk) => KIND.get(fk) || fk.split("/").pop().replace(/_/g, " ");
const inState = (r, gs) => r.s.includes(gs) || (r.s[0] === "*" && !gs.startsWith("ca-"));
// PR #6 (UDX-L14) topicHit: a Topic slug is a tag:* value, a family, or family/kind
const topicHit = (r, slug) => r.t.includes(slug) || (slug.includes("/") ? r.f + "/" + r.k === slug : r.f === slug);
function matchDex(r, s, skip) {
  if (skip !== "gs" && s.gs && !inState(r, s.gs)) return false;
  if (skip !== "dex" && s.dex) { if (s.dex.includes("/")) { if (r.f + "/" + r.k !== s.dex) return false; } else if (r.f !== s.dex) return false; }
  if (skip !== "topic" && s.topic && !topicHit(r, s.topic)) return false;
  return true;
}
function matchPerson(p, s, skip) {
  if (skip !== "gs" && s.gs && !p.s.includes(s.gs)) return false;
  if (skip !== "office" && s.office) {
    const o = s.office;
    if (o === "member" && !p.m) return false;
    if (o === "cand" && p.m) return false;
    if (o.startsWith("us_") && !p.o.includes(o)) return false;
    if (o === "pa_D" && p.pa !== "D") return false;
    if (o === "pa_R" && p.pa !== "R") return false;
    if (o === "pa_other" && (p.pa === "D" || p.pa === "R")) return false;
  }
  return true;
}
const count = (arr, keyf) => { const m = new Map(); for (const x of arr) for (const k of keyf(x)) if (k != null) m.set(k, (m.get(k) || 0) + 1); return m; };
const sorted = (m) => [...m.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
// one bar chart; rows with a `go` patch are buttons that set that Directory filter
function bars(title, rows, opt = {}) {
  if (!rows.length) return "";
  const max = Math.max(...rows.map((r) => r.n), 1), lim = opt.lim || 8, more = rows.length > lim;
  const li = (r, i) => {
    const w = Math.max(1.5, (r.n / max) * 100).toFixed(1);
    const inner = `<span class="bl">${esc(r.l)}</span><span class="bn">${fmt(r.n)}</span><span class="bb" aria-hidden="true"><i style="width:${w}%"></i></span>`;
    const cls = (r.on ? " on" : "") + (i >= lim ? " extra" : "");
    return r.go ? `<li class="${cls.trim()}"><button type="button" class="brow" data-go='${esc(JSON.stringify(r.go))}' aria-label="${esc(r.l)}: ${fmt(r.n)}. Show in Directory">${inner}</button></li>` : `<li class="${cls.trim()}"><div class="brow">${inner}</div></li>`;
  };
  return `<div class="ich"><h3>${esc(title)}</h3><ol class="bars${more ? " clip" : ""}">${rows.map(li).join("")}</ol>${more ? `<button type="button" class="chip imore" onclick="this.previousElementSibling.classList.toggle('clip');this.textContent=this.previousElementSibling.classList.contains('clip')?'Show all ${rows.length}':'Show fewer'">Show all ${rows.length}</button>` : ""}</div>`;
}
const tot = (items) => `<div class="itot">${items.filter(Boolean).map(([n, l]) => `<div><b>${fmt(n)}</b><span>${esc(l)}</span></div>`).join("")}</div>`;
function scopeLine(s) {
  const bits = [];
  bits.push(s.gs ? stName(s.gs) : "United States and beyond");
  if (s.view === "people") bits.push("People");
  else if (s.dex) bits.push(s.dex.includes("/") ? kindLabel(s.dex) : famLabel(s.dex));
  if (s.topic) bits.push(TAG.get(s.topic) || KIND.get(s.topic) || FAM.get(s.topic) || tagLabel(s.topic));
  let note = "";
  if (s.gc || s.gd) note = ` <span class="muted">· counts are for all of ${esc(stName(s.gs))}; county and district totals are in the list header</span>`;
  if (s.gs && !s.gc && !s.gd && M.lazy_muni && M.lazy_muni[s.gs] && s.view !== "people") note += ` <span class="muted">· counts cover the Dex index; the list header also counts Census places and county subdivisions it loads for ${esc(stName(s.gs))}</span>`;
  if (s.q) note += ` <span class="muted">· search text is not applied here</span>`;
  return `<p class="iscope">${esc(bits.join(" · "))}${note}</p>`;
}
function dirDex(s) {
  const all = DEX.filter((r) => matchDex(r, s));
  const np = all.reduce((a, r) => a + r.np, 0);
  let h = scopeLine(s) + tot([[all.length, "Dex entries"], [np, "map locations they list"], !s.gs && !s.dex && !s.topic && M.counts ? [M.counts.profiles, "profiles"] : null]);
  // by type: families (ignoring the type filter, like the All Dex menu), then the kinds inside the chosen family
  const noDex = DEX.filter((r) => matchDex(r, s, "dex"));
  const fam = count(noDex, (r) => [r.f]);
  h += bars("By type", sorted(fam).map(([f, n]) => ({ l: famLabel(f), n, go: { view: "dex", dex: s.dex === f ? "" : f }, on: s.dex === f || s.dex.startsWith(f + "/") })), { lim: 6 });
  const famNow = s.dex ? s.dex.split("/")[0] : "";
  const kinds = count(noDex.filter((r) => !famNow || r.f === famNow), (r) => [r.f + "/" + r.k]);
  h += bars(famNow ? `${famLabel(famNow)} by kind` : "By kind", sorted(kinds).map(([fk, n]) => ({ l: kindLabel(fk), n, go: { view: "dex", dex: s.dex === fk ? famNow : fk }, on: s.dex === fk })), { lim: 8 });
  // by state (ignoring the state filter)
  const noGs = DEX.filter((r) => matchDex(r, s, "gs"));
  const bySt = count(noGs, (r) => r.s.filter((x) => x !== "*"));
  const none = noGs.filter((r) => !r.s.length).length;
  const stRows = sorted(bySt).map(([k, n]) => ({ l: stName(k), n, go: { view: "dex", gs: s.gs === k ? "" : k, gc: "", gd: "" }, on: s.gs === k }));
  if (none) stRows.push({ l: "No US state on file", n: none });
  h += bars("By state or territory", stRows, { lim: 10 });
  // by category (topic tags, ignoring the topic filter)
  const noTp = DEX.filter((r) => matchDex(r, s, "topic"));
  const tags = count(noTp, (r) => r.t);
  h += bars("By category", sorted(tags).map(([t, n]) => ({ l: tagLabel(t), n, go: { view: "dex", topic: s.topic === t ? "" : t }, on: s.topic === t })), { lim: 8 });
  // by country of record
  const cc = count(noGs, (r) => [r.c ? r.c.toUpperCase() : "—"]);
  if (cc.size > 1) h += bars("By country on record", sorted(cc).map(([c, n]) => ({ l: c === "—" ? "No country on file" : c === "US" ? "United States" : c, n })), { lim: 6 });
  // the global name index behind Search (manifest gx: rows outside the Dex list, by kind)
  if (!s.gs && !s.dex && !s.topic && M.gx && M.gx.by) {
    const lab = M.gx.labels || {};
    const byg = Object.entries(M.gx.by).map(([k, n]) => { const kk = k.replace(/^us\//, ""); const l = lab["government/" + kk] || lab["institution/" + kk] || lab["company/" + kk] || kk.replace(/_/g, " "); return { l: (k.startsWith("us/") ? "US " : "") + l, n }; }).sort((a, b) => b.n - a.n);
    h += bars(`Global search index (${fmt(M.gx.rows)} more names)`, byg, { lim: 6 });
  }
  return h;
}
function dirPeople(s) {
  const all = PPL.filter((p) => matchPerson(p, s));
  let h = scopeLine(s) + tot([[all.length, "people"]]);
  const noOff = PPL.filter((p) => matchPerson(p, s, "office"));
  const o = (k, l, f) => ({ l, n: noOff.filter(f).length, go: { view: "people", office: s.office === k ? "" : k }, on: s.office === k });
  h += bars("By office", [o("us_house", "U.S. House", (p) => p.o.includes("us_house")), o("us_senate", "U.S. Senate", (p) => p.o.includes("us_senate"))].filter((r) => r.n));
  h += bars("By status", [o("member", "Members of Congress", (p) => p.m), o("cand", "Candidates (not members)", (p) => !p.m)].filter((r) => r.n));
  h += bars("By party", [o("pa_D", "Democrats (D)", (p) => p.pa === "D"), o("pa_R", "Republicans (R)", (p) => p.pa === "R"), o("pa_other", "Other / Independent", (p) => p.pa !== "D" && p.pa !== "R")].filter((r) => r.n));
  const noGs = PPL.filter((p) => matchPerson(p, s, "gs"));
  h += bars("By state or territory", sorted(count(noGs, (p) => p.s)).map(([k, n]) => ({ l: stName(k), n, go: { view: "people", gs: s.gs === k ? "" : k, gc: "", gd: "" }, on: s.gs === k })), { lim: 10 });
  return h;
}
function prof(id) {
  const H = (t) => `<h2>Insights</h2>${t}`;
  const keep0 = (p) => ({ ...p });
  const st = /^state:(\d{2})$/.exec(id);
  if (st || id === "country:us") {
    const gs = st ? st[1] : "";
    const rows = gs ? DEX.filter((r) => inState(r, gs)) : DEX.filter((r) => r.c === "us");
    const ppl = gs ? PPL.filter((p) => p.s.includes(gs)) : PPL;
    let h = tot([[rows.length, "Dex entries"], [ppl.length, "federal people"]]);
    h += bars("Dex entries by type", sorted(count(rows, (r) => [r.f])).map(([f, n]) => ({ l: famLabel(f), n, go: keep0({ view: "dex", gs, dex: f }) })), { lim: 6 });
    h += bars("By kind", sorted(count(rows, (r) => [r.f + "/" + r.k])).map(([fk, n]) => ({ l: kindLabel(fk), n, go: keep0({ view: "dex", gs, dex: fk }) })), { lim: 6 });
    if (!gs) h += bars("By state or territory", sorted(count(rows, (r) => r.s)).map(([k, n]) => ({ l: stName(k), n, go: keep0({ view: "dex", gs: k }) })), { lim: 8 });
    const tg = sorted(count(rows, (r) => r.t));
    if (tg.length) h += bars("By category", tg.map(([t, n]) => ({ l: tagLabel(t), n, go: keep0({ view: "dex", gs, topic: t }) })), { lim: 6 });
    if (ppl.length) h += bars("Federal people", [["us_house", "U.S. House"], ["us_senate", "U.S. Senate"]].map(([k, l]) => ({ l, n: ppl.filter((p) => p.o.includes(k)).length, go: keep0({ view: "people", gs, office: k }) })).filter((r) => r.n));
    return H(h);
  }
  const r = DEX.find((x) => x.i === id);
  if (!r) return "";
  const fk = r.f + "/" + r.k, same = DEX.filter((x) => x.f + "/" + x.k === fk);
  const sts = r.s.filter((x) => x !== "*");
  let h = tot([r.np ? [r.np, r.np === 1 ? "map location" : "map locations"] : null, sts.length > 1 ? [sts.length, "states listed"] : null, [same.length, `${kindLabel(fk)} entries in the Dex`]]);
  if (sts.length > 1) h += bars("States listed", sts.map((k) => ({ l: stName(k), n: DEX.filter((x) => x.f + "/" + x.k === fk && inState(x, k)).length, go: keep0({ view: "dex", gs: k, dex: fk }) })).sort((a, b) => b.n - a.n), { lim: 8 }).replace("<h3>States listed</h3>", `<h3>States listed · ${esc(kindLabel(fk))} entries in each</h3>`);
  else if (sts.length === 1) {
    const k = sts[0], inSt = DEX.filter((x) => inState(x, k));
    h += bars(`${stName(k)} in the Dex`, sorted(count(inSt, (x) => [x.f + "/" + x.k])).map(([q, n]) => ({ l: kindLabel(q), n, go: keep0({ view: "dex", gs: k, dex: q }), on: q === fk })), { lim: 6 });
  }
  if (r.t.length) h += bars("Categories on this entry", r.t.map((t) => ({ l: tagLabel(t), n: DEX.filter((x) => x.t.includes(t)).length, go: keep0({ view: "dex", topic: t }) })), { lim: 6 }).replace("<h3>Categories on this entry</h3>", "<h3>Categories on this entry · Dex entries in each</h3>");
  return H(h);
}
self.onmessage = async (e) => {
  const m = e.data || {};
  if (m.type === "init") { MAN = m.manifest || ""; return; }
  try {
    await load();
    const html = m.type === "dir" ? (m.s.view === "people" ? dirPeople(m.s) : dirDex(m.s)) : m.type === "prof" ? prof(m.id) : "";
    self.postMessage({ rid: m.rid, html });
  } catch (err) { self.postMessage({ rid: m.rid, err: String((err && err.message) || err) }); }
};
