// udx.001: Local interface mockup. Ultrevote v3 look and filter rules, no votes.
// udx.002: national boundaries from Geo's layers (PMTiles home map, gzip GeoJSON per state for profiles).
// Data: static snapshot files only (public/snap/<dv>). No API, no database.
// udx.009: places and county subdivisions nationally (Geo layer 4), one lazily fetched file per state (manifest lazy_muni).
// udx.018: Canada (Geo canada/): provinces/territories, census divisions/subdivisions, 2023 federal districts. Names and
// bboxes load on demand (ca/geo-index.json, one lazy row file per PT); every Canadian outline is drawn from PMTiles.
import { realScore, scoreMatches, scoreMatchesIncremental, warmLabels, warmFirst, normQuery, type Scored } from "./core/search";
import { sha1hex } from "./sha1";
import { PMTiles, vectorLayer } from "./pmtiles";
import type { Bubble } from "./listpts";
// udx.055: the canvas points layer is its own script (public/listpts.js, window.UdxPts), loaded with Leaflet, not at boot
const mercX = (lon: number) => (lon + 180) / 360;
const mercY = (lat: number) => { const s = Math.sin((Math.max(-85.0511, Math.min(85.0511, lat)) * Math.PI) / 180); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
import type { PostalIdx, PostalRow } from "./postal";
// udx.051: the postal code itself is a separate script (public/postal.js, built from ./postal.ts) loaded with the index,
// so boot carries none of it. Only this test of the query stays in app.js.
let PM: typeof import("./postal") | null = null;
const codeLike = (q: string) => /\d/.test(q) && /^[A-Za-z0-9][A-Za-z0-9 -]{0,11}$/.test(q.trim());

declare const L: any;
const UI_BUILD = "dex094";

type Dex = { i: string; n: string; k: string; f: string; c: string; s: string[]; t: string[]; th: string | null; p: string; np: number; na: number; al: string[]; x?: string;
  // udx.009 lazy rows: lz state, cty counties, g GEOID, pl plan, fs FUNCSTAT, cf CLASSFP, b bbox, dx Dex entity, co coextensive place, cs folded cousubs
  lz?: string; cty?: string[]; g?: string; pl?: string; fs?: string; cf?: string; b?: number[]; fb?: number[]; dx?: number; co?: string; cs?: string[];
  // udx.019 world rows: w {a3, num, g2, g3, st status, rec DoS recognition, sv sovereign iso2, of official, sh DoS short, am, dp disputed}
  w?: any;
  // udx.030 US territory: ter {iso ISO 3166-2, sd subdiv id (Geo also_id), par country:us, st TIGER fips or null}
  ter?: { iso: string; sd: string; par: string; st: string | null };
  // udx.018 Canada rows: ar land area km2, dg DGUID, ty StatCan type code, ab postal abbreviation, par parent CD
  ar?: number; dg?: string; ty?: string; ab?: string; par?: string;
  // dex089 global-search rows (M.gx): gx 1, big 1 = place of 100,000+ people (ranks above Dex rows with the same match score)
  gx?: number; big?: number };
type Person = { i: string; n: string; pa: string | null; s: string[]; th: string | null; r: string; m: number; cd: number; o: string[]; g?: string };
type Topic = { slug: string; label: string; level: number; parent?: string; n: number; derived?: boolean };
type GState = { k: string; n: string; a: string; b: number[]; t?: string; ter?: { iso: string; sd: string; par: string; w?: string } }; // udx.030 ter: US territory
type GCounty = { k: string; n: string; s: string; b: number[] };
type St = { view: "dex" | "people"; q: string; dex: string; office: string; topic: string; gs: string; gc: string; gd: string; open: string; area: number }; // udx.055 gd: 119th-Congress district geoid (e.g. 4203)

const $ = (id: string) => document.getElementById(id) as HTMLElement;
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const fmt = (n: number) => n.toLocaleString("en-US");
const isDesktop = () => window.matchMedia("(min-width: 900px)").matches;

const DEFAULT: St = { view: "dex", q: "", dex: "", office: "", topic: "", gs: "", gc: "", gd: "", open: "", area: -1 };
let S: St = { ...DEFAULT };
// dex094: bottom nav (Profile, Directory, reserved, Saved, News). Not in the URL, so a shared list link stays the same.
type Tab = "dir" | "prof" | "saved" | "news";
let TAB: Tab = "dir";

let M: any; // manifest
let BASE = "";
let DEX: Dex[] = [];
// udx.034: lazy Dex search index. Boot loads only search/dex-head (every row that can reach the default list's first
// page, plus the total); the full index (M.files_lazy.dex) loads right after the first render, or before it when the URL
// asks for anything but the default list. Menus, search, filters, profiles and lazy rows all wait for the full index.
let FULL_DONE = false;
let FULL: Promise<void> | null = null;
let HEAD_TOTAL = 0;
const homeDefault = () => S.view === "dex" && !S.q && !S.dex && !S.topic && !S.gs && !S.gc && !S.gd && !S.open;
function loadFullDex(): Promise<void> {
  return (FULL ??= getJSON(M.files_lazy.dex).then((d: Dex[]) => { DEX = d; dexGen++; FULL_DONE = true; document.body.dataset.full = "1"; onFullDex(); kickFirst(); warmSearch(d.flatMap((r) => (r.al?.length ? [r.n, ...r.al] : [r.n]))); }));
}
// udx.056 (speed audit: first Dex keystroke): the search's label memos (normalized name + word split) are filled in idle
// slices of <= 6 ms right after an index loads, so the first keystroke no longer normalizes all 18,642 names (264 ms at
// CPU 4x before). Typing first is fine: a keystroke fills the same memos itself, and results are identical either way.
const WARM_Q: string[][] = []; let warmBusy = false;
// udx.064f: once a search box has focus the user is about to type, so the remaining memo/index slices run back to back
// (setTimeout 0, <= 8 ms each, input still handled between them) instead of waiting for idle time, which is scarce
// while the rest of the app loads. Same work, same results; only the scheduling changes.
let warmUrgent = false;
type IdleCb = (d: { timeRemaining(): number }) => void;
const ricOrNow = (cb: IdleCb) => { if (warmUrgent) { setTimeout(() => cb({ timeRemaining: () => 9 }), 0); return; }
  const ric: (cb: IdleCb, o?: { timeout: number }) => void = (window as any).requestIdleCallback ?? ((cb) => setTimeout(() => cb({ timeRemaining: () => 6 }), 16));
  ric(cb, { timeout: 1000 }); };
function warmSearch(labels: string[]) {
  WARM_Q.push(labels); if (warmBusy) return; warmBusy = true;
  let i = 0;
  const ric: (cb: (d: { timeRemaining(): number }) => void, o?: { timeout: number }) => void = (window as any).requestIdleCallback ?? ((cb) => setTimeout(() => cb({ timeRemaining: () => 6 }), 16));
  const step = (d: { timeRemaining(): number }) => {
    const cur = WARM_Q[0];
    if (!cur) { warmBusy = false; document.body.dataset.warm = "1"; kickFirst(); return; }
    i = warmLabels(cur, i, Math.min(warmUrgent ? 8 : 6, Math.max(1, d.timeRemaining() - 1)));
    if (i >= cur.length) { WARM_Q.shift(); i = 0; }
    ricOrNow(step);
  };
  ricOrNow(step);
}
// udx.064c: after the label memos, build the first-letter candidate index for the Dex base the next keystroke scans
// (idle slices <= 6 ms; re-run when a filter gives a new base). Results are identical with or without it.
let firstBusy = false;
function kickFirst() {
  if (firstBusy || !FULL_DONE) return; firstBusy = true; // udx.064e: no longer waits for the label memos (warmFirst fills the same memos)
  const ric: (cb: (d: { timeRemaining(): number }) => void, o?: { timeout: number }) => void = (window as any).requestIdleCallback ?? ((cb) => setTimeout(() => cb({ timeRemaining: () => 6 }), 16));
  const step = (d: { timeRemaining(): number }) => {
    const base = dexBaseNow();
    if (warmFirst(base, (r: Dex) => r.n, (r: Dex) => r.al ?? [], Math.min(warmUrgent ? 8 : 6, Math.max(1, d.timeRemaining() - 1)))) { firstBusy = false; document.body.dataset.first = "1"; return; }
    ricOrNow(step);
  };
  ricOrNow(step);
}
let PEOPLE: Person[] = [];
// udx.049: the people index is not a boot file. It is fetched right after the list is ready (or at boot for a deep link
// into People); until it arrives the People tab shows "Loading people…" instead of a list, a count or office counts.
let PEOPLE_DONE = false, PEOPLE_ERR = false;
let PEOPLE_LOAD: Promise<void> | null = null;
// udx.050: the geo index boots slim (default, nation, states: <geo-index>.boot.json); its counties part loads right after
// ready (ahead of people and the idle full Dex index), or at boot for a county/profile deep link. Until it arrives a Geo
// search shows a plain "Loading places…" line (never a false "no match"); whatever was typed applies when it lands.
// One retry, then a plain error line. Snapshots without the split files fall back to the full geo-index.json.
let GEO_FULL = false, GEO_ERR = false;
let GEO_LOAD: Promise<void> | null = null;
function loadGeoRest(): Promise<void> {
  if (!M || !GI) return Promise.resolve(); // before boot: boot itself starts it
  const rel = M.files.geo_index.replace(/\.json$/, ".counties.json");
  const url = () => (rel.startsWith("/") ? rel : BASE + rel);
  const once = () => getJSON(rel).catch((e) => { cache.delete(url()); throw e; });
  return (GEO_LOAD ??= once().catch(() => once()).then((cs: GCounty[]) => {
    GI.counties = cs; for (const c of cs) if (!COUNTY_BY_K.has(c.k)) COUNTY_BY_K.set(c.k, c); GEO_FULL = true;
  }, (e) => { console.warn("geo index:", e?.message ?? e); GEO_ERR = true; })
    .then(() => { document.body.dataset.geo = GEO_FULL ? "1" : "err"; if (openMenu === "geoMenu") renderGeoMenu(); }));
}
function loadPeople(): Promise<void> {
  const url = () => (M.files.people.startsWith("/") ? M.files.people : BASE + M.files.people);
  const once = () => getJSON(M.files.people).catch((e) => { cache.delete(url()); throw e; });
  return (PEOPLE_LOAD ??= once().catch(() => once()).then((p: Person[]) => { PEOPLE = p; PEOPLE_DONE = true; warmSearch(p.map((x) => x.n)); }, (e) => { console.warn("people index:", e?.message ?? e); PEOPLE_ERR = true; })
    .then(() => { document.body.dataset.people = PEOPLE_DONE ? "1" : "err"; if (booted && (S.view === "people" || S.q.trim())) schedule(); }));
}
let TOPICS: Topic[] = [];
let GI: { default: any; nation: any; states: GState[]; counties: GCounty[] };
const STATE_BY_K = new Map<string, GState>();
const COUNTY_BY_K = new Map<string, GCounty>();
const TOPIC_BY_SLUG = new Map<string, Topic>();
const MEMBERS = new Map<string, { dex: Record<string, number[]>; people: Record<string, number[]> }>();
const cache = new Map<string, Promise<any>>();
const LAZY = new Map<string, Promise<void>>(); // state -> load of muni/<st>.json.gz
const LAZY_DONE = new Set<string>();
const LAZY_ROW = new Map<string, Dex>();
const LAZY_ALIAS = new Map<string, string>();
const LAZY_N = new Map<string, number>();
const LAZY_ID = /^(?:muni:place:|muni:cousub:|town:cousub:)(\d{2})\d+$/;
function loadLazy(st: string): Promise<void> {
  if (!M?.lazy_muni?.[st]) return Promise.resolve();
  if (!LAZY.has(st)) LAZY.set(st, loadFullDex().then(() => getJSON(M.lazy_muni[st])).then((j: any) => {
    for (const r of j.rows as Dex[]) if (!LAZY_ROW.has(r.i)) { LAZY_ROW.set(r.i, r); DEX.push(r); }
    for (const [a, b] of Object.entries(j.alias as Record<string, string>)) LAZY_ALIAS.set(a, b);
    LAZY_N.set(st, j.rows.length);
    LAZY_DONE.add(st);
  }));
  return LAZY.get(st)!;
}

// dex089: global name search. M.gx.b = name-only bucket files; a query loads the one bucket of its first 3 normalized
// characters (longer while that prefix is in M.gx.split) and matches only rows listed under that key. Rows are places and
// county subdivisions outside the picked state, Canada, countries, US school districts outside PA and non-US entries.
// Profiles open through the lazy files (places, Canada, world) or px/ shards (M.gx.px). Used only with no Geo or Topic filter.
type GxFile = { k: [string, string, string][]; p: string[]; r: any[][]; x: Record<string, number[]> };
const GX = new Map<number, GxFile>(); const GX_LOAD = new Map<number, Promise<void>>(); const GX_ROW = new Map<string, Dex>();
let gxGen = 0, GX_SPLIT: Set<string> | null = null;
// bucket and px file names (gx/index, ~40 KB raw): fetched on search focus or the first lookup, never at boot
let GXI: { b: string[]; px: Record<string, string> } | null = null, GXI_LOAD: Promise<void> | null = null;
function loadGxIndex(): Promise<void> {
  if (!M?.gx?.index) return Promise.resolve();
  return (GXI_LOAD ??= getJSON(M.gx.index).then((j: any) => { GXI = j; gxGen++; lastListKey = ""; schedule(); },
    (e) => { console.warn("gx index:", e?.message ?? e); cache.delete(BASE + M.gx.index); GXI_LOAD = null; }));
}
function gxKey(nq: string): string | null {
  if (!M?.gx || nq.length < 3) return null; // gx answers from the 3rd character on
  GX_SPLIT ??= new Set(M.gx.split ?? []);
  let k = nq.slice(0, 3);
  while (GX_SPLIT.has(k) && nq.length > k.length) k = nq.slice(0, k.length + 1);
  return GX_SPLIT.has(k) && nq.length <= k.length && nq.length >= 3 ? null : k; // a split prefix needs one more character
}
function loadGx(b: number): Promise<void> {
  if (!GX_LOAD.has(b)) {
    const once = () => getJSON(GXI!.b[b]!);
    GX_LOAD.set(b, once().catch(() => { cache.delete(BASE + GXI!.b[b]); return once(); }).then((f: GxFile) => { GX.set(b, f); }, (e) => { console.warn("gx:", e?.message ?? e); })
      .then(() => { gxGen++; lastListKey = ""; schedule(); }));
  }
  return GX_LOAD.get(b)!;
}
function gxRow(f: GxFile, i: number): Dex {
  const r = f.r[i]!; let d = GX_ROW.get(r[0]);
  if (!d) { const [k, fam, x] = f.k[r[2]]!; d = { i: r[0], n: r[1], k, f: fam, c: "", s: [], t: [], th: null, p: f.p[r[3]] ?? "", np: 0, na: 0, al: r[5] ?? [], x: x || undefined, gx: 1, big: r[4] }; GX_ROW.set(d.i, d); }
  return d;
}
const gxOn = () => !!M?.gx && S.view === "dex" && !S.gs && !S.gc && !S.gd && !S.topic && FULL_DONE;
/** Rows of the query's bucket (unscored); null while that bucket loads. */
function gxCandidates(): Dex[] | null {
  const nq = normQuery(S.q); const k = gxKey(nq); if (!k) return [];
  if (!GXI) { loadGxIndex(); return null; }
  const b = parseInt(sha1hex(k).slice(0, 8), 16) % M.gx.nb;
  const f = GX.get(b); if (!f) { if (!GX_LOAD.has(b)) loadGx(b); return GX_LOAD.has(b) && !GX.has(b) ? null : []; }
  return (f.x[k] ?? []).map((i) => gxRow(f, i));
}
const gxBase = (n: string) => normQuery(n).replace(/ (city|town|village|borough|township|cdp|municipality|plantation)$/, "");
const kindLabel = (f: string, k: string) => TOPIC_BY_SLUG.get(`${f}/${k}`)?.label ?? M?.gx?.labels?.[`${f}/${k}`] ?? k;
/** UDX-L08: real global-search matches for the current query, keyed by family and family/kind. null while the bucket loads. */
function gxMenuCounts(): Map<string, number> | null {
  if (!gxOn() || normQuery(S.q).length < 3) return new Map();
  const cand = gxCandidates();
  if (!cand) return null;
  const m = new Map<string, number>();
  for (const x of scoreMatches(cand, S.q, (r) => r.n, (r) => r.al)) {
    if (x.score >= 10) continue; // same real-match cut dexResults uses before it merges the bucket
    const r = x.item;
    m.set(r.f, (m.get(r.f) ?? 0) + 1);
    m.set(`${r.f}/${r.k}`, (m.get(`${r.f}/${r.k}`) ?? 0) + 1);
  }
  return m;
}

// udx.018: Canada. Keys: PT "ca-on" (filter) / subdiv:ca-on (entity), CD ca-cd:3520, CSD ca-csd:3520005, FED ca-fed2023:35001.
const CA_ID = /^(?:subdiv:(ca-[a-z]{2})|ca-cd:(\d{2})\d{2}|ca-csd:(\d{2})\d{5}|ca-fed2023:(\d{2})\d{3})$/;
const isCaPt = (k: string) => /^ca-[a-z]{2}$/.test(k);
function caPtOf(id: string): string {
  const m = CA_ID.exec(id); if (!m) return "";
  return m[1] ?? M?.ca?.pruid?.[m[2] ?? m[3] ?? m[4]] ?? "";
}
const needCa = () => !!M?.ca && (S.gs.startsWith("ca-") || CA_ID.test(S.open));
type CaIdx = { pt: { k: string; n: string; a: string; fr: string; t: string; u: string; b: number[] }[]; cd: { k: string; n: string; s: string; t: string; b: number[] }[]; fed: { k: string; n: string; fr: string; s: string; b: number[] }[] };
let CA: CaIdx | null = null;
let CA_LOAD: Promise<void> | null = null;
function loadCa(): Promise<void> {
  if (!M?.ca) return Promise.resolve();
  return (CA_LOAD ??= getJSON(M.ca.files.geo_index).then((j: CaIdx) => {
    for (const s of j.pt) STATE_BY_K.set(s.k, { k: s.k, n: s.n, a: s.a, b: s.b, t: s.t });
    for (const c of j.cd) COUNTY_BY_K.set(c.k, { k: c.k, n: c.n, s: c.s, b: c.b });
    CA = j;
  }));
}
/** State/PT whose lazy row file holds this id (US places/cousubs, any Canadian unit), or "". */
function lazyKeyOf(id: string): string { return LAZY_ID.exec(id)?.[1] ?? (WORLD_ID.test(id) && id !== "country:us" && M?.lazy_muni?.world ? "world" : caPtOf(id)); }
// udx.019: world countries (DoS LSIB / World Polygons 11.4 via Geo): one lazy file of rows, country:{iso2}; the US is the Dex row
const WORLD_ID = /^country:[a-z]{2}$/;
const needWorld = () => WORLD_ID.test(S.open) && S.open !== "country:us";

function getJSON(rel: string): Promise<any> {
  const url = rel.startsWith("/") ? rel : BASE + rel;
  // dex072 (udx164): index.html carries current.json inline (window.__udxCur, tools/preload_hints.mjs); use it once, no request
  if (url === "/current.json" && (window as any).__udxCur && !cache.has(url)) { cache.set(url, Promise.resolve((window as any).__udxCur)); delete (window as any).__udxCur; }
  // udx.047: boot files were already requested by the inline script in index.html (tools/preload_hints.mjs); use each once
  const pre: Promise<Response> | undefined = (window as any).__udxPre?.[url];
  if (pre) delete (window as any).__udxPre[url];
  if (!cache.has(url)) cache.set(url, (pre ? pre.catch(() => fetch(url)) : fetch(url)).then(async (r) => {
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    if (!url.endsWith(".gz")) return r.json();
    // shapes are stored gzip-compressed; gunzip in the browser
    const ds = new (window as any).DecompressionStream("gzip");
    return new Response(r.body!.pipeThrough(ds)).json();
  }));
  return cache.get(url)!;
}

// ------------------------------------------------------------------ URL state (#s=base64url JSON, as in v3)
function encodeState(s: St): string {
  const o: any = {};
  for (const k of Object.keys(s) as (keyof St)[]) if (s[k] !== DEFAULT[k]) o[k] = s[k];
  if (!Object.keys(o).length) return "";
  const b = btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return "#s=" + b;
}
// udx.005: id aliases (manifest id_aliases, e.g. cd: -> cd119:) resolve to the canonical, plan-versioned id.
function canonId(id: string): string {
  const ex = (M?.id_alias_exact ?? { "nation:us": "country:us" })[id]; // udx.019: whole-id aliases (nation:us -> country:us)
  if (ex) return ex;
  const al: Record<string, string> = M?.id_aliases ?? { "cd:": "cd119:" };
  for (const [from, to] of Object.entries(al)) if (id.startsWith(from) && /^\d+$/.test(id.slice(from.length))) return to + id.slice(from.length);
  return id;
}
function decodeState(h: string): St {
  const m = /#s=([A-Za-z0-9_-]+)/.exec(h);
  if (!m) return { ...DEFAULT };
  try {
    const j = JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/-/g, "+").replace(/_/g, "/")))));
    const st = { ...DEFAULT, ...j };
    if (st.open) st.open = canonId(st.open);
    return st;
  } catch { return { ...DEFAULT }; }
}
// udx.054: postal profiles live at /p/postal:{us|ca|au}:{code} (path deep link); any other state stays in #s=
const POSTAL_ID = /^postal:(us|ca|au):([0-9A-Z]+)$/;
function normPostalId(id: string): string {
  const m = /^postal:(us|ca|au):([0-9a-z ]+)$/i.exec(id.trim()); if (!m) return id;
  const cc = m[1].toLowerCase(), c = m[2].toUpperCase().replace(/\s+/g, "");
  return `postal:${cc}:${cc === "ca" ? c.slice(0, 3) : c}`; // a full Canadian code opens its FSA
}
const isPostal = (id: string) => POSTAL_ID.test(id);
function urlOf(s: St): string {
  if (!isPostal(s.open)) return encodeState(s) || "/";
  return `/p/${s.open}` + encodeState({ ...s, open: DEFAULT.open, area: DEFAULT.area });
}
function stateFromUrl(): St {
  const st = decodeState(location.hash);
  const m = /^\/p\/([^/]+)$/.exec(decodeURIComponent(location.pathname));
  if (m && /^postal:/i.test(m[1])) { st.open = normPostalId(m[1]); st.area = -1; }
  return st;
}
const urlSame = () => new URL(urlOf(S), location.href).href === location.href;
// udx.056 (speed audit: Dex keystroke): the list renders on the next frame as before and URL writes can never stop it.
// Browsers cap history writes per 10 s: WebKit (Safari, every iOS browser) throws after 100, which used to freeze the
// list mid-typing (commit() threw before schedule()); Chromium and Firefox drop writes after 200. Replaces (typing,
// filters) write at once while the last 10 s had fewer than 90 (WebKit) / 190 (others) writes, so in normal use the URL
// follows every keystroke exactly as before. Past that the newest URL waits until the window has room again (at most
// one write per 250 ms), so the cap is never hit; a write that still throws lowers the cap to 90 and is retried. A push
// (profile open) first writes any pending replace, so Back returns to exactly the list that was showing.
const URL_GAP = 250, URL_WIN = 10000;
const UA = navigator.userAgent;
let URL_MAX = /iP(hone|ad|od)/.test(UA) || (/AppleWebKit/.test(UA) && !/Chrom(e|ium)\/|Edg\/|OPR\//.test(UA)) ? 90 : 190;
let urlLast = -1e9, urlPend: string | null = null, urlTimer: any = 0;
const urlTimes: number[] = [];
function urlWait(now: number): number {
  while (urlTimes.length && urlTimes[0] <= now - URL_WIN) urlTimes.shift();
  return urlTimes.length < URL_MAX ? 0 : Math.max(urlLast + URL_GAP, urlTimes[urlTimes.length - URL_MAX] + URL_WIN) - now;
}
function histWrite(push: boolean, h: string): boolean {
  let done = true;
  try { if (push) history.pushState(null, "", h); else history.replaceState(null, "", h); } catch (e) { done = false; URL_MAX = 90; console.warn("history:", (e as Error)?.message ?? e); }
  urlLast = performance.now(); urlTimes.push(urlLast);
  return done;
}
function laterUrl(h: string, wait: number) { urlPend = h; if (!urlTimer) urlTimer = setTimeout(flushUrl, Math.max(URL_GAP, wait)); }
function flushUrl() {
  clearTimeout(urlTimer); urlTimer = 0;
  if (urlPend != null) { const h = urlPend; urlPend = null; if (new URL(h, location.href).href !== location.href && !histWrite(false, h)) laterUrl(h, URL_GAP); }
}
function commit(push = false) {
  schedule();
  const h = urlOf(S);
  if (push) { flushUrl(); histWrite(true, h); return; }
  if (urlPend == null && new URL(h, location.href).href === location.href) return; // same URL: nothing to write
  const wait = urlWait(performance.now());
  if (wait <= 0 && urlPend == null) { if (!histWrite(false, h)) laterUrl(h, URL_GAP); return; }
  urlPend = h;
  if (!urlTimer) urlTimer = setTimeout(flushUrl, Math.max(0, wait));
}
addEventListener("pagehide", flushUrl);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flushUrl(); });
function dropUrl() { clearTimeout(urlTimer); urlTimer = 0; urlPend = null; }
(window as any).__flushUrl = flushUrl; // QA hook: write a pending URL now

// ------------------------------------------------------------------ thumbnails (generic placeholders only)
const ICON_PERSON = '<svg viewBox="0 0 24 24" width="60%" height="60%" fill="#a8a29e"><circle cx="12" cy="8" r="4.2"/><path d="M3.5 21c.8-4.6 4.2-7 8.5-7s7.7 2.4 8.5 7z"/></svg>';
const ICON_ORG = '<svg viewBox="0 0 24 24" width="58%" height="58%" fill="#a8a29e"><path d="M12 2 2 7v2h20V7zM4 10h3v8H4zm6.5 0h3v8h-3zM17 10h3v8h-3zM2 19h20v3H2z"/></svg>';
function thumbUrl(u: string | null | undefined, w = 120): string | null {
  if (!u) return null;
  if (u.includes("commons.wikimedia.org/wiki/Special:FilePath/")) return u + (u.includes("?") ? "&" : "?") + "width=" + w;
  return u;
}
function thumbHtml(url: string | null | undefined, person: boolean, cls = "", row = false): string {
  const u = thumbUrl(url);
  const ph = person ? ICON_PERSON : ICON_ORG;
  const k = `th ${person ? "per" : "org"} ${cls}`;
  if (!u) return `<span class="${k}">${ph}</span>`;
  // dex074: list-row thumbnails (external hotlinks, UDX-004) carry data-src only; armThumbs() sets src once the full Dex index,
  // people and Geo parts are in, and only for rows near the visible list, so ~25 images (~450 KB on a phone) no longer share
  // the first seconds' bandwidth with the search indexes and map tiles. Profile header images load at once as before.
  if (row) return `<span class="${k}"><img alt="" referrerpolicy="no-referrer" decoding="async" data-src="${esc(u)}" data-ph="${person ? "p" : "o"}"></span>`;
  return `<span class="${k}"><img loading="lazy" alt="" referrerpolicy="no-referrer" src="${esc(u)}" data-ph="${person ? "p" : "o"}"></span>`;
}
let THUMB_IO: IntersectionObserver | null = null;
function thumbsOpen() { // dex074: start loading list thumbnails (rows within 300 px of the visible list) from now on
  if (THUMB_IO) return;
  const io = (THUMB_IO = new IntersectionObserver((ents) => { for (const e of ents) if (e.isIntersecting) { const im = e.target as HTMLImageElement; io.unobserve(im); if (im.dataset.src) { im.src = im.dataset.src; delete im.dataset.src; } } }, { root: $("panel"), rootMargin: "300px 0px" }));
  const arm = () => { for (const im of Array.from($("list").querySelectorAll<HTMLImageElement>("img[data-src]"))) io.observe(im); };
  arm(); new MutationObserver(arm).observe($("list"), { childList: true });
}
function armThumbs() { // dex074: open the thumbnail gate when the full Dex index, people and Geo parts have settled (or 6 s after ready)
  const d = document.body.dataset; const done = () => (FULL_DONE || !!d.full) && !!d.people && !!d.geo;
  if (done()) { setTimeout(thumbsOpen, 0); return; }
  const t = setTimeout(() => { mo.disconnect(); thumbsOpen(); }, 6000);
  const mo = new MutationObserver(() => { if (done()) { mo.disconnect(); clearTimeout(t); requestAnimationFrame(() => setTimeout(thumbsOpen, 0)); } });
  mo.observe(document.body, { attributes: true, attributeFilter: ["data-full", "data-people", "data-geo"] });
}
document.addEventListener("error", (e) => {
  const t = e.target as HTMLElement;
  if (!(t && t.tagName === "IMG" && t.dataset.ph && t.parentElement)) return;
  // UDX-L03: a failed profile image is the placeholder glyph, so the SOURCES "Image:" line must go with it
  const inProfile = !!t.closest("#profile");
  t.parentElement.innerHTML = t.dataset.ph === "p" ? ICON_PERSON : ICON_ORG;
  if (inProfile) $("profile").querySelectorAll(".imgcred").forEach((n) => n.remove());
}, true);

const PARTY_LABEL: Record<string, string> = { D: "Democratic", R: "Republican", I: "Independent", L: "Libertarian", G: "Green" };
const partyHtml = (pa: string | null | undefined) => (pa ? ` <span class="pty ${esc(pa)}">(${esc(pa)})</span>` : "");

// ------------------------------------------------------------------ filtering
const KIND_RANK: Record<string, number> = { nation: 0, state: 1, chamber: 2, court: 3, dc_council: 3, county: 4, brand: 5, company: 5, club: 5, league: 5, institution: 6, church: 6, nonprofit: 6, municipality: 7, township: 8, school_unified: 9, special_district: 10, census_place: 15, census_cousub: 16, us_house_district: 11, state_senate_district: 12, state_house_district: 13, floterial_district: 14, country: 0, province_territory: 1, census_division: 4, census_subdivision: 7, federal_electoral_district: 11 };
const DEX_ORDER = DEX_SORT();
function DEX_SORT() { return (a: Dex, b: Dex) => (KIND_RANK[a.k] ?? 20) - (KIND_RANK[b.k] ?? 20) || +(a.x === "historic") - +(b.x === "historic") || b.np - a.np || a.n.localeCompare(b.n); }

// udx.063 (UDX-026): a county's name when the geo counties part failed to load (two failures): fall back to the county's own
// Dex row (county:<GEOID>, same name for all 3,235 US counties in udx045), so the list head, count and crumb never read "undefined".
const CTY_NAME = new Map<string, string | null>();
function countyName(k: string): string | null {
  const c = COUNTY_BY_K.get(k); if (c) return c.n;
  if (!GEO_ERR) return null;
  let n = CTY_NAME.get(k);
  if (n === undefined) { const id = /^\d{5}$/.test(k) ? "county:" + k : k; n = DEX.find((x) => x.i === id)?.n ?? null; if (n != null || DEX.length > 1000) CTY_NAME.set(k, n); }
  return n;
}
function geoName(): string {
  if (S.gd) return CD_BY_K.has(S.gd) ? cdLabel(CD_BY_K.get(S.gd)!) : S.gd;
  if (S.gc) { const n = countyName(S.gc); const st = STATE_BY_K.get(S.gs); return n ? n + ", " + (st?.a ?? "") : st?.n ?? S.gs; } // udx.063: no "undefined"
  if (S.gs) return STATE_BY_K.get(S.gs)?.n ?? S.gs;
  return GI?.nation?.name ?? "United States";
}

function matchDex(r: Dex, idx: number, skip: "dex" | "topic" | "" = ""): boolean {
  if (S.gd) { const set = cdSet(S.gd); if (!set || !set.has(r.i)) return false; } // udx.055: rows with a location in the district
  else if (r.lz) { // udx.009: lazy place/cousub rows list only inside their own state (and county)
    if (r.lz !== S.gs) return false;
    if (S.gc && !r.cty?.includes(S.gc.slice(2)) && !r.cty?.includes(S.gc)) return false;
  } else if (S.gc) { const m = MEMBERS.get(S.gs); if (!m) return false; const set = countySet("dex", S.gc); if (!set.has(idx) && !lpCounty(S.gc).has(r.i)) return false; } // udx.055: + rows with a location in the county (lp/)
  else if (S.gs) { if (!(r.s.includes(S.gs) || (r.s[0] === "*" && !S.gs.startsWith("ca-")))) return false; } // "*" = all US states
  if (skip !== "dex" && S.dex) { if (S.dex.includes("/")) { if (`${r.f}/${r.k}` !== S.dex) return false; } else if (r.f !== S.dex) return false; }
  if (skip !== "topic" && S.topic && !topicHit(r, S.topic)) return false;
  return true;
}
// dex094 (UDX-L14): topics.json slugs are family and family/kind (government, government/county).
// Row t holds tag:* values only, so a slug never matched and every count was 0.
function topicHit(r: Dex, slug: string): boolean {
  if (!slug) return true;
  if (r.t?.includes(slug)) return true;
  if (slug.includes("/")) return `${r.f}/${r.k}` === slug;
  return r.f === slug;
}
function scopeOn(): boolean {
  return !!(S.gs || S.gc || S.gd || S.dex || S.topic);
}
const countySets = new Map<string, Set<number>>();
function countySet(kind: "dex" | "people", c: string): Set<number> {
  const key = kind + c;
  if (!countySets.has(key)) countySets.set(key, new Set(MEMBERS.get(c.slice(0, 2))?.[kind]?.[c] ?? []));
  return countySets.get(key)!;
}
function matchPerson(p: Person, idx: number, skipOffice = false): boolean {
  if (S.gd) { // udx.055: people with a role on these 119th-Congress lines, plus the state's Senate members and candidates
    const cd = CD_BY_K.get(S.gd); const inCd = !!cd && cdPeople(cd).has(idx);
    if (!inCd && !(p.o.includes("us_senate") && p.s.includes(S.gs))) return false;
  } else if (S.gc) {
    const inCounty = countySet("people", S.gc).has(idx);
    const senateState = p.o.includes("us_senate") && p.s.includes(S.gs);
    if (!inCounty && !senateState) return false;
  } else if (S.gs && !p.s.includes(S.gs)) return false;
  if (!skipOffice && S.office) {
    if (S.office === "member" && !p.m) return false;
    if (S.office === "cand" && p.m) return false;
    if (S.office.startsWith("us_") && !p.o.includes(S.office)) return false;
    // dex079: party filter on People (D / R / other)
    if (S.office === "pa_D" && p.pa !== "D") return false;
    if (S.office === "pa_R" && p.pa !== "R") return false;
    if (S.office === "pa_other" && (p.pa === "D" || p.pa === "R")) return false;
  }
  return true;
}

// udx.040: the filtered Dex base is kept per filter state (same array while only the query changes), so the incremental
// search can reuse the previous keystroke's candidates. Any filter, lazy file, members file or index change = new array.
let dexBaseKey = "", dexBase: Dex[] = [], dexGen = 0;
function dexBaseNow(): Dex[] {
  const key = JSON.stringify([S.dex, S.topic, S.gs, S.gc, S.gd, S.gd && cdSet(S.gd) ? 1 : 0, LP.has(S.gs), LAZY_DONE.size, FULL_DONE, DEX.length, MEMBERS.size, dexGen]);
  if (key !== dexBaseKey) { dexBaseKey = key; dexBase = DEX.filter((r, i) => matchDex(r, i)); }
  return dexBase;
}
// dex094 (UDX-L25): "Philadelphia city" and "Philadelphia County" are the place, ahead of a school or college
// whose name only starts with Philadelphia. A trailing Census type word does not make a different place.
const PLACE_TAIL = / (city|town|village|borough|township|cdp|municipality|plantation|county|parish|municipio)$/;
function placeBaseName(n: string): string { return normQuery(n).replace(PLACE_TAIL, ""); }
const GEO_PRI: Record<string, number> = {
  municipality: 0, city: 0, census_place: 1, county: 2, parish: 2, township: 3,
  state: 0, nation: 0, country: 0, province_territory: 1,
};
function adjustedScore(r: Dex, score: number): number {
  if (score >= 10 || !S.q.trim()) return score;
  const nq = normQuery(S.q);
  // dex094 (combined build): a bare place name ("Harvard" for "Harvard city") is lifted to a prefix match (2), not to an
  // exact one (0). At 0, Harvard city NE, Stanford village IL, Yale city IA, Toronto IA and Montreal WI ranked ahead of
  // Harvard/Stanford/Yale University, Toronto and Montréal (search088 / search089, dex088). geoPri still orders the city
  // before its county and a school district of that name (UDX-L25).
  if (normQuery(r.n) !== nq && placeBaseName(r.n) === nq) return Math.min(score, 2);
  return score;
}
function geoPri(r: Dex): number {
  const nq = normQuery(S.q);
  if (!nq) return 9;
  const name = normQuery(r.n);
  if (name !== nq && placeBaseName(r.n) !== nq) return 9;
  // The city (name ends in "city", or a municipality) before the county of the same name (UDX-L25).
  if (/ city$/.test(name) || r.k === "municipality" || r.k === "city") return 0;
  if (r.k === "census_place") return 1;
  if (/ county$/.test(name) || / parish$/.test(name) || r.k === "county" || r.k === "parish") return 2;
  return GEO_PRI[r.k] ?? 4;
}
function rankDex(rows: Scored<Dex>[]): Dex[] {
  return rows.slice().sort((a, b) => a.score - b.score || geoPri(a.item) - geoPri(b.item)).map((x) => x.item);
}
let realAnyQ = "", realAny = false; // dex094: memo of "the query is a real name somewhere in the Dex"
function dexResults(full = false): Dex[] {
  const base = full ? DEX.filter((r, i) => matchDex(r, i)) : dexBaseNow();
  const q = S.q.trim();
  if (/^[a-z0-9_]+:\S+$/i.test(q)) {
    let id = canonId(q.toLowerCase());
    const hit = base.filter((r) => r.i.toLowerCase() === id); if (hit.length) return hit;
    const lk = lazyKeyOf(id); // udx.009/018: an exact place/cousub/Canadian id finds its row anywhere (loads that file)
    if (lk) {
      if (!LAZY_DONE.has(lk)) { loadLazy(lk).then(() => { lastListKey = ""; schedule(); }); return []; }
      id = LAZY_ALIAS.get(id) ?? id;
      const r = LAZY_ROW.get(id) ?? DEX.find((x) => x.i === id && !x.lz);
      if (r) return [r];
    }
  }
  if (!S.q.trim()) return base.slice().sort(DEX_ORDER);
  const raw = full ? scoreMatches(base, S.q, (r) => r.n, (r) => r.al) : scoreMatchesIncremental(base, S.q, (r) => r.n, (r) => r.al);
  // dex094 (UDX-L19): a state or type filter must not fill the list with loose typos (Harvard → Harmar).
  // Real matches (exact, prefix, word start) stay. Fuzzy still runs when nothing is scoped.
  let scored = raw.map((x) => ({ item: x.item, score: adjustedScore(x.item, x.score) }));
  // dex094 (combined build): drop the in-scope typos only when the query is a real name somewhere else (Harvard: Harvard
  // University is listed under Elsewhere). When it matches nothing for real anywhere ('montral' in Quebec), the in-scope
  // typo matches stay, so Montréal is still first (udx.031 / udx.040). Only scans when the scoped list is typos only.
  if (scopeOn() && scored.length && scored[0]!.score >= 10) {
    const nq = normQuery(S.q);
    if (realAnyQ !== nq + "|" + dexGen + "|" + DEX.length) { realAnyQ = nq + "|" + dexGen + "|" + DEX.length; realAny = DEX.some((r) => realScore(r.n, r.al ?? [], nq) != null); }
    if (realAny) scored = [];
  }
  if (!gxOn()) return rankDex(scored);
  // dex089: merge the global-search bucket. Order: match score, then big places (100,000+ people), Dex rows, other global
  // rows (bucket order = importance). Typo (fuzzy) hits only when neither side has a real match.
  const cand = gxCandidates();
  if (!cand?.length) return rankDex(scored);
  // UDX-L08: disabling a 0-count Dex item must not drop these rows. Kinds absent from the national
  // index (places, school districts, non-US) still list their global-search matches.
  const pool = S.dex ? cand.filter((r) => (S.dex.includes("/") ? `${r.f}/${r.k}` === S.dex : r.f === S.dex)) : cand;
  // An exact name is worth an exact score only for a big row (City of Boston: its name without the Census type word);
  // a small row's exact name (a Lincolnshire district called Boston) ranks like a prefix match.
  const nq = normQuery(S.q);
  const g = scoreMatches(pool, S.q, (r) => r.n, (r) => r.al).filter((x) => x.score < 10)
    .map((x) => ({ item: x.item, score: adjustedScore(x.item, x.item.big ? (x.score > 0 && gxBase(x.item.n) === nq ? 0 : x.score) : Math.max(2, x.score)) }));
  if (!g.length) return rankDex(scored);
  const tier = (r: Dex) => (r.gx ? (r.big ? 0 : 2) : r.k === "state" || r.k === "nation" ? 0 : 1);
  const all: Scored<Dex>[] = [...scored.filter((x) => x.score < 10), ...g];
  return all.map((x, j) => ({ x, j, t: tier(x.item) })).sort((a, b) => a.x.score - b.x.score || a.t - b.t || geoPri(a.x.item) - geoPri(b.x.item) || a.j - b.j).map((y) => y.x.item);
}
// udx.040: read-only QA hook. bugs.mjs '040' compares the rows the list holds (incremental path) with a fresh full scan.
(window as any).__dexCheck = () => ({ q: S.q, view: S.view, full: FULL_DONE, list: listRows.map((r) => r.i), scan: S.view === "dex" ? dexResults(true).map((r) => r.i) : null });
function peopleResults(): Person[] {
  const base = PEOPLE.filter((p, i) => matchPerson(p, i));
  if (!S.q.trim()) return base;
  let scored = scoreMatches(base, S.q, (p) => p.n);
  // Same cut as the Dex list: a filter must not surface a loose typo as the result.
  if (scopeOn() || S.office) scored = scored.filter((x) => x.score < 10);
  return scored.map((x) => x.item);
}

// ------------------------------------------------------------------ menus
let openMenu: string | null = null;
let menuKey = ""; // udx.056: what the open Dex/Topic menu was last rendered for (see render())
let menuWant: string | null = null;
function toggleMenu(id: string | null) {
  if (id && !FULL_DONE) { menuWant = id; loadFullDex().then(() => { if (menuWant === id) toggleMenu(id); }); return; } // udx.034
  menuWant = null;
  for (const m of ["dexMenu", "topicMenu", "geoMenu"]) {
    const el = $(m); const on = m === id;
    el.hidden = !on;
  }
  $("dexBtn").setAttribute("aria-expanded", String(id === "dexMenu"));
  $("topicBtn").setAttribute("aria-expanded", String(id === "topicMenu"));
  openMenu = id;
  if (id === "dexMenu") renderDexMenu();
  if (id === "topicMenu") renderTopicMenu();
  if (id === "geoMenu") renderGeoMenu();
  if (id) placeMenu($(id));
  menuKey = menuKeyNow();
}
// what an open Dex/Topic menu's rows and counts depend on; "" = always refresh (the Geo menu follows the Geo query)
const menuKeyNow = () => !openMenu || openMenu === "geoMenu" ? "" : JSON.stringify([openMenu, S.view, S.dex, S.office, S.topic, S.gs, S.gc, S.gd, dexGen, DEX.length, FULL_DONE, PEOPLE_DONE, MEMBERS.size, LP.size, !!CDS, LAZY_DONE.size]);
// udx.011 (UDX-002): a menu is anchored to its control but shifted (never resized below its floor) so it stays inside
// the viewport with an 8 px margin. It still floats (position: absolute, z-index above the list), so the list never shrinks.
function placeMenu(el: HTMLElement) {
  const vw = document.documentElement.clientWidth, pad = 8;
  el.style.transform = "";
  el.style.maxWidth = `${vw - 2 * pad}px`;
  const r = el.getBoundingClientRect();
  let dx = 0;
  if (r.right > vw - pad) dx = vw - pad - r.right;
  if (r.left + dx < pad) dx = pad - r.left;
  if (Math.abs(dx) >= 0.5) el.style.transform = `translateX(${Math.round(dx)}px)`;
}
window.addEventListener("resize", () => { placeRail(); if (openMenu) placeMenu($(openMenu)); });
document.addEventListener("pointerdown", (e) => {
  const t = e.target as HTMLElement;
  if (document.body.classList.contains("geofs")) {
    if (!t.closest("#geofs") && !t.closest("#barBottom") && !t.closest("#bSearch") && !t.closest("#gq")) {
      closeGeoField();
    }
    return;
  }
  if (openMenu && !t.closest(".menuwrap") && !t.closest("#barGeo .fieldwrap") && !t.closest("#barBottom .fieldwrap") && !t.closest("#geoMenu")) toggleMenu(null);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (document.body.classList.contains("geofs")) closeGeoField();
    else toggleMenu(null);
  }
});

// UDX-L08: census and Canada rows are not in the national index; they load with a state or province.
const dexNeedsPlace = (slug: string) => slug === "census" || slug.startsWith("census/") ? !/^\d{2}$/.test(S.gs) : slug === "canada" || slug.startsWith("canada/") ? !isCaPt(S.gs) : false;
const CENSUS_HINT = "Pick a state or province to load census areas.";
function renderDexMenu() {
  const el = $("dexMenu");
  if (S.view === "people") {
    const opts: [string, string][] = [["", "All federal people"], ["us_house", "U.S. House"], ["us_senate", "U.S. Senate"], ["member", "Members of Congress"], ["cand", "Candidates (not members)"], ["pa_D", "Democrats (D)"], ["pa_R", "Republicans (R)"], ["pa_other", "Other / Independent"]];
    el.innerHTML = opts.map(([v, l]) => {
      const n = PEOPLE_DONE ? fmt(PEOPLE.filter((p, i) => matchPerson(p, i, true) && (v === "" || (v === "member" ? p.m : v === "cand" ? !p.m : v === "pa_D" ? p.pa === "D" : v === "pa_R" ? p.pa === "R" : v === "pa_other" ? (p.pa !== "D" && p.pa !== "R") : p.o.includes(v)))).length) : ""; // udx.049: no count until people load; dex079 party counts
      return `<button class="mi ${S.office === v ? "on" : ""}" data-v="${v}"><span>${esc(l)}</span><span class="n">${n}</span></button>`;
    }).join("");
    return;
  }
  const counts = new Map<string, number>();
  DEX.forEach((r, i) => { if (matchDex(r, i, "dex")) { counts.set(r.f, (counts.get(r.f) ?? 0) + 1); const k = `${r.f}/${r.k}`; counts.set(k, (counts.get(k) ?? 0) + 1); } });
  // National counts only. A kind global search lists (and the national index does not) stays enabled;
  // the list itself never consults this flag, so those rows are not hidden or disabled.
  const gxCounts = gxMenuCounts();
  const fam = TOPICS.filter((t) => t.level === 1);
  const mi = (slug: string, label: string, lvl2: boolean) => {
    const n = slug ? (counts.get(slug) ?? 0) : DEX.filter((r, i) => matchDex(r, i, "dex")).length;
    const gxN = slug && gxCounts ? (gxCounts.get(slug) ?? 0) : 0;
    const off = !!slug && gxCounts != null && n === 0 && gxN === 0;
    return `<button class="mi ${lvl2 ? "lvl2 " : ""}${S.dex === slug ? "on" : ""}" data-v="${esc(slug)}"${off ? " disabled" : ""}><span>${esc(label)}</span><span class="n">${fmt(n)}</span></button>`;
  };
  let h = mi("", "All Dex", false);
  for (const f of fam) {
    const gxN = gxCounts?.get(f.slug) ?? 0;
    if ((counts.get(f.slug) ?? 0) === 0 && gxN === 0 && gxCounts != null && dexNeedsPlace(f.slug)) h += `<div class="empty" data-needgeo="1">${esc(CENSUS_HINT)}</div>`;
    h += mi(f.slug, f.label, false);
    for (const k of TOPICS.filter((t) => t.level === 2 && t.parent === f.slug)) h += mi(k.slug, k.label, true);
  }
  el.innerHTML = h;
}
$("dexMenu").addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest(".mi") as HTMLButtonElement; if (!b || b.disabled) return;
  if (S.view === "people") S.office = b.dataset.v!; else S.dex = b.dataset.v!;
  toggleMenu(null); commit();
});

function renderTopicMenu() {
  // dex080: hierarchical Topic menu (level-1 headers, children indented) — Ultredex Topic feature; mirrors v3 filter-menu grouping
  // dex094 (UDX-L14): counts follow the same match as the list (family, family/kind, or a tag:* value).
  // A zero count is hidden, except a lazy family that still needs a state, which stays disabled.
  const el = $("topicMenu");
  const counts = new Map<string, number>();
  DEX.forEach((r, i) => {
    if (!matchDex(r, i, "topic")) return;
    counts.set(r.f, (counts.get(r.f) ?? 0) + 1);
    const fk = `${r.f}/${r.k}`;
    counts.set(fk, (counts.get(fk) ?? 0) + 1);
    for (const t of r.t) if (t) counts.set(t, (counts.get(t) ?? 0) + 1);
  });
  const nOf = (slug: string) => counts.get(slug) ?? 0;
  const roots = TOPICS.filter((t) => t.level === 1);
  const kids = (parent: string) => TOPICS.filter((t) => t.parent === parent);
  let hinted = false;
  const row = (t: Topic, child: boolean) => {
    const n = nOf(t.slug);
    const wait = n === 0 && dexNeedsPlace(t.slug);
    if (n === 0 && !wait) return "";
    const hint = wait && !hinted ? (hinted = true, `<div class="empty" data-needgeo="1">${esc(CENSUS_HINT)}</div>`) : "";
    return hint + `<button class="mi ${child ? "child " : ""}${S.topic === t.slug ? "on" : ""}" data-v="${esc(t.slug)}"${wait ? " disabled" : ""}><span class="lbl">${esc(t.label)}</span><span class="n">${fmt(n)}</span></button>`;
  };
  let html = `<div class="mh">Topic</div>`;
  html += `<button class="mi ${!S.topic ? "on" : ""}" data-v=""><span class="lbl">All topics</span><span class="n"></span></button>`;
  const shown = new Set<string>();
  for (const r of roots) {
    const body = row(r, false) + kids(r.slug).map((c) => row(c, true) + kids(c.slug).map((g) => row(g, true)).join("")).join("");
    if (!body) continue;
    shown.add(r.slug);
    for (const c of kids(r.slug)) { shown.add(c.slug); for (const g of kids(c.slug)) shown.add(g.slug); }
    html += `<div class="mh top">${esc(r.label)}</div>` + body;
  }
  for (const t of TOPICS) if (!shown.has(t.slug) && t.level !== 1) html += row(t, false);
  el.innerHTML = html;
}
$("topicMenu").addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest(".mi") as HTMLButtonElement; if (!b || b.disabled) return;
  S.topic = b.dataset.v!; toggleMenu(null); commit();
});

let geoAct = 0;
type GeoCand = { k: string; label: string; sub: string; open?: string; sec?: "other" | "similar" | "here" | "postal" | "cd" };
// udx.016 (UDX-007): Connecticut has no county governments; its 9 planning regions are the county-equivalents. Its 8
// historic counties (base Dex rows, x "historic") and its 169 towns (lazy muni/09 rows, kind township) join the Geo pool,
// so "Hartford" finds Hartford County (historic) and Hartford town. Picking one opens its profile; a town also sets its
// planning region as the county filter. Only data already in the snapshot is used.
const GEO_EXTRA_ST = new Set(["09"]);
function geoExtras(): { k: string; n: string; al: string[]; sub: string; open: string; s: string; gc: string }[] {
  const out: { k: string; n: string; al: string[]; sub: string; open: string; s: string; gc: string }[] = [];
  for (const r of DEX) {
    const st = r.s?.[0] ?? "";
    if (!GEO_EXTRA_ST.has(st) || r.s.length !== 1) continue;
    const ab = STATE_BY_K.get(st)?.a ?? st;
    if (r.k === "county" && r.x === "historic") out.push({ k: "x:" + r.i, n: `${r.n} (historic)`, al: [r.n], sub: `County (historic) · ${ab}`, open: r.i, s: st, gc: "" });
    else if (r.lz === st && r.k === "township" && r.f === "government") {
      const rg = r.cty?.[0] ?? "";
      out.push({ k: "x:" + r.i, n: r.n, al: [], sub: `Town · ${COUNTY_BY_K.get(rg)?.n ?? ab}`, open: r.i, s: st, gc: COUNTY_BY_K.has(rg) ? rg : "" });
    }
  }
  return out;
}
let GEO_EXTRA: ReturnType<typeof geoExtras> | null = null;
let GEO_EXTRA_N = -1;
const GEO_EXTRA_BY_K = new Map<string, { open: string; s: string; gc: string }>();
function geoExtraPool() {
  if (!GEO_EXTRA || GEO_EXTRA_N !== DEX.length) {
    GEO_EXTRA = geoExtras(); GEO_EXTRA_N = DEX.length; GEO_EXTRA_BY_K.clear();
    for (const x of GEO_EXTRA) GEO_EXTRA_BY_K.set(x.k, x);
  }
  return GEO_EXTRA;
}
// udx.018: Canada joins the pool once ca/geo-index.json is loaded (on the first Geo focus): PTs (like states), CDs (like
// counties), 2023 FEDs (open their profile, set the PT) and, for the picked PT only, its CSDs (from the lazy PT file).
const CA_X = new Map<string, { open: string; s: string; gc: string }>();
let CA_POOL: { k: string; n: string; al: string[]; sub: string; s: string; open?: string; gc?: string }[] = [];
let CA_POOL_N = -1;
function caPool() {
  if (!CA) return [];
  if (CA_POOL_N !== DEX.length) {
    CA_POOL_N = DEX.length;
    const ab = (s: string) => STATE_BY_K.get(s)?.a ?? s;
    CA_POOL = [
      ...CA.pt.map((s) => ({ k: s.k, n: s.n, al: [s.a, s.fr].filter((x) => x && x !== s.n), sub: `${s.t} · Canada`, s: s.k })),
      ...CA.cd.map((c) => ({ k: c.k, n: c.n, al: [] as string[], sub: `${c.t} · ${ab(c.s)}`, s: c.s })),
      ...CA.fed.map((f) => ({ k: "x:" + f.k, n: f.n, al: f.fr ? [f.fr] : [], sub: `Federal electoral district · ${ab(f.s)}`, s: f.s, open: f.k, gc: "" })),
      ...DEX.filter((r) => r.pl === "ca-csd-2021").map((r) => ({ k: "x:" + r.i, n: r.n, al: r.al, sub: `${r.x} · ${COUNTY_BY_K.get(r.cty?.[0] ?? "")?.n ?? ab(r.lz!)}`, s: r.lz!, open: r.i, gc: r.cty?.[0] ?? "" })),
    ];
    CA_X.clear();
    for (const x of CA_POOL) if (x.open) CA_X.set(x.k, { open: x.open, s: x.s, gc: x.gc ?? "" });
  }
  // CSDs only for the picked PT (thousands nationally; the US pool has no places either)
  return CA_POOL.filter((x) => !x.k.startsWith("x:ca-csd:") || x.s === S.gs);
}
// udx.019: countries join the Geo pool once the lazy world file is loaded (first Geo focus). Picking one opens its profile
// and resets the Geo filter (there is no world-level filter); they rank after the US and Canadian matches.
const WORLD_X = new Map<string, { open: string; s: string; gc: string }>();
let WORLD_POOL: { k: string; n: string; al: string[]; sub: string; s: string; open: string; sd?: string }[] = [];
const WORLD_STATUS: Record<string, string> = { sovereign: "Country", dependency: "Dependency", other: "Other area" };
function worldPool() {
  if (!LAZY_DONE.has("world")) return [];
  if (!WORLD_POOL.length) {
    const us = M.world?.us?.row;
    const rows = [...(us ? [{ ...us, i: "country:us", n: GI.nation.name }] : []), ...DEX.filter((r) => r.lz === "world")];
    WORLD_POOL = rows.map((r) => {
      if (r.ter) return { k: "x:" + r.i, n: r.n, al: [...r.al, r.g!, r.ter.iso, r.ter.sd], sub: `US territory · ${GI.nation.name}`, s: "*world", open: r.i, sd: r.ter.sd };
      const sv = r.w?.sv ? LAZY_ROW.get(`country:${r.w.sv}`)?.n ?? (r.w.sv === "us" ? GI.nation.name : r.w.sv.toUpperCase()) : "";
      return { k: "x:" + r.i, n: r.n, al: [...r.al, r.g!], sub: (WORLD_STATUS[r.w?.st] ?? "Country") + (sv ? ` · ${sv}` : ""), s: "*world", open: r.i };
    });
    for (const x of WORLD_POOL) WORLD_X.set(x.k, { open: x.open, s: "", gc: "" });
    // udx.030: a territory with a TIGER state row (PR, GU, VI, AS, MP) is listed once, as that state filter (same also_id)
    const tigerSd = new Set(GI.states.map((s) => s.ter?.sd).filter(Boolean));
    WORLD_POOL = WORLD_POOL.filter((x) => !x.sd || !tigerSd.has(x.sd));
  }
  return WORLD_POOL;
}
// udx.051: postal codes (src/web/postal.ts). 0 bytes at boot; the index loads on the first code-like Geo query, then
// one chunk. While either loads the group shows "Loading postal codes…" (never a false "No match"); one retry, then a
// plain error line. Whatever is typed when a file lands is what is looked up (the menu redraws from the input).
let PIDX: PostalIdx | null = null, PIDX_ERR = false;
let PIDX_LOAD: Promise<void> | null = null;
const PCH = new Map<string, { rows: PostalRow[]; keys: string[] }>();
const PCH_LOAD = new Map<string, Promise<void>>();
const PCH_ERR = new Set<string>();
const PROW = new Map<string, PostalRow>();
let PC: PostalRow | null = null, pcLayer: any = null;
const postalUrl = (rel: string) => BASE + "postal/" + rel;
const redrawGeo = () => { if (openMenu === "geoMenu") renderGeoMenu(); };
function retry<T>(f: () => Promise<T>): Promise<T> { return f().catch(() => f()); }
function loadPostalIdx(): Promise<void> {
  const mod = () => (window as any).UdxPostal ? Promise.resolve() : new Promise<void>((ok, no) => { const sc = document.createElement("script"); sc.src = "/postal.js"; sc.onload = () => ok(); sc.onerror = () => { sc.remove(); no(new Error("postal.js")); }; document.head.appendChild(sc); });
  return (PIDX_LOAD ??= Promise.all([retry(mod), retry(() => fetch(postalUrl("points/index.json")).then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.json(); }))])
    .then(([, j]: [void, PostalIdx]) => { PM = (window as any).UdxPostal; PIDX = j; }, (e) => { console.warn("postal index:", e?.message ?? e); PIDX_ERR = true; })
    .then(() => { document.body.dataset.postal = PIDX ? "1" : "err"; redrawGeo(); }));
}
function loadPostalChunk(id: string): Promise<void> {
  if (!PCH_LOAD.has(id)) PCH_LOAD.set(id, retry(() => fetch(postalUrl(`points/${id}.tsv.gz`)).then((r) => {
    if (!r.ok) throw new Error(`${r.status}`);
    return new Response(r.body!.pipeThrough(new (window as any).DecompressionStream("gzip"))).text();
  })).then((t) => { PCH.set(id, PM!.parseChunk(id.split("/")[0], t)); }, (e) => { console.warn("postal chunk:", e?.message ?? e); PCH_ERR.add(id); })
    .then(redrawGeo));
  return PCH_LOAD.get(id)!;
}
// udx.053 (UDX-028): a chunk is fetched only once typing pauses (PDEB ms after the last keystroke), on Enter, or on paste,
// so '0213' on the way to '02139' no longer pulls the AU chunk. "Loading postal codes…" shows meanwhile (no false no-match).
// udx.065e (UDX-028 slow typists): the 4-digit AU hold (and the bare 3-digit hold) scales with this user's own last keystroke gap (2.2x, 400-1200 ms),
// so typing 02139 at 500 ms/key no longer pulls au/0800 (~89 KB) at '0213'; fast typists keep the 400 ms hold.
const PDEB = 150, PDEB_AU4 = 400, PDEB_AU4_MAX = 1200; let PKEY_AT = 0, PGAP = 0, PFLUSH = false, PTIMER: any = 0;
function wantChunk(id: string, q: string) {
  if (PCH_LOAD.has(id)) return;
  // a bare 4-digit query routed to AU could still become a 5-digit US ZIP: hold AU until typing clearly pauses
  // udx.065e: a bare 3-digit query (US prefix) can still become a 4-digit AU or 5-digit US code: same speed-scaled hold, 150 ms floor
  const q3 = /^\d{3}$/.test(q.trim()), slow = Math.round(PGAP * 2.2);
  const hold = id.startsWith("au/") && /^\d{4}$/.test(q.trim()) ? Math.min(PDEB_AU4_MAX, Math.max(PDEB_AU4, slow)) : q3 ? Math.min(PDEB_AU4_MAX, Math.max(PDEB, slow)) : PDEB;
  const wait = PKEY_AT + hold - performance.now();
  if (PFLUSH || wait <= 0) { loadPostalChunk(id); return; }
  clearTimeout(PTIMER); PTIMER = setTimeout(redrawGeo, wait + 1);
}
function postalSel(): string {
  if (/^\d{2}$/.test(S.gs)) return "us";
  if (S.gs.startsWith("ca-")) return "ca";
  const w = /^country:([a-z]{2})$/.exec(S.open); return w && w[1] !== "us" ? w[1] : "";
}
type PostalState = { st: "none" | "loading" | "error" | "rows"; rows: PostalRow[] };
function postalState(q: string): PostalState {
  if (!codeLike(q)) return { st: "none", rows: [] };
  if (!PIDX) { if (PIDX_ERR) return { st: "error", rows: [] }; loadPostalIdx(); return { st: "loading", rows: [] }; }
  const P = PM!; const cc = P.inferCountry(q, PIDX, postalSel()); if (!cc) return { st: "none", rows: [] };
  const key = P.postalKey(cc, q); if (key.length < 3) return { st: "none", rows: [] };
  const id = P.chunkFor(PIDX, cc, key); if (!id) return { st: "none", rows: [] };
  const ch = PCH.get(id);
  if (!ch) { if (PCH_ERR.has(id)) return { st: "error", rows: [] }; wantChunk(id, q); return { st: "loading", rows: [] }; }
  return { st: "rows", rows: P.lookup(ch, key) };
}
function postalCands(rows: PostalRow[]): GeoCand[] {
  return rows.map((r) => { const k = `postal:${r.cc}:${r.code.replace(/\s+/g, "")}|${r.place}`; PROW.set(k, r);
    return { k, label: r.code, sub: `${r.place} · ${r.cc.toUpperCase()}`, sec: "postal" as const }; });
}
function postalCredit(rows: PostalRow[]): string {
  const cc = new Set(rows.map((r) => r.cc));
  const parts = ["Postal data: GeoNames (CC BY 4.0)"];
  if (cc.has("gb")) parts.push("Contains Royal Mail data © Royal Mail copyright and database right 2022");
  if ([...cc].some((c) => PM!.GISCO.has(c))) parts.push("© European Union – GISCO, CC BY-SA 4.0");
  return `<div class="pcred" id="postalCredit">${parts.map(esc).join(" · ")} · <a href="${esc(postalUrl("NOTICE"))}" target="_blank" rel="noopener">Notice</a></div>`;
}
function pickPostal(r: PostalRow) {
  PC = r; ($("gq") as HTMLInputElement).value = ""; geoArrowed = false; toggleMenu(null);
  drawPostal(); renderPostalChip();
}
// udx.052: postal boundaries (US ZCTA5, CA FSA, AU POA) from the split PMTiles in snap/<dv>/postal/tiles, read with range
// requests for visible tiles only (header + directories + tiles; never a whole file). Nothing loads until a US/CA/AU code
// is picked. The outline uses the existing outline style (no fill, so the white seams stay); the credit line is in the map
// attribution only while the outline is shown. A code with no polygon in the tiles keeps the udx.051 pin-only behaviour.
let pcOutline: any = null, pcAttr = "", pcSeq = 0;
(window as any).__pcShape = null; // read-only QA hook: { id, file, bbox } of the drawn postal boundary
function clearPostalShape() {
  if (pcOutline) { pcOutline.remove(); pcOutline = null; }
  if (pcAttr && map) { map.attributionControl.removeAttribution(pcAttr); pcAttr = ""; }
  (window as any).__pcShape = null; document.body.dataset.pcshape = "";
}
function drawPostal() {
  if (pcLayer) { pcLayer.remove(); pcLayer = null; }
  clearPostalShape();
  const seq = ++pcSeq;
  if (!PC || !map) { renderPostalChip(); return; }
  const L = (window as any).L, r = PC;
  pcLayer = L.circleMarker([r.lat, r.lon], { radius: 7, color: "#fff", weight: 2, fillColor: "#dc2626", fillOpacity: 1 })
    .bindTooltip(`${r.code} · ${r.place}`, { permanent: true, direction: "top", offset: [0, -8] }).addTo(map);
  map.setView([r.lat, r.lon], Math.max(map.getZoom(), 11), { animate: false });
  const sh = PM?.postalShape(r);
  if (!sh) return;
  const rel = `postal/tiles/${sh.file}.pmtiles`;
  if (!TILE_SRC.has(rel)) TILE_SRC.set(rel, new PMTiles(BASE + rel));
  const src = TILE_SRC.get(rel)!;
  document.body.dataset.pcshape = "loading";
  PM!.postalBounds((z, x, y) => src.tile(z, x, y), L, sh.id, r.lat, r.lon).then((shp) => {
    if (seq !== pcSeq || PC !== r) return; // a newer pick or a clear won
    const bb = shp?.bb;
    if (!shp || !bb) { document.body.dataset.pcshape = "none"; return; } // no polygon in the tiles: pin only, nothing invented
    fitBbox(bb, 13);
    // one SVG path from the single source tile (a tiled outline layer cost 4-9 long tasks per pan with a ZIP selected)
    pcOutline = L.polygon(shp.rings, { interactive: false, color: "#111", weight: 2.5, fill: false }).addTo(map);
    pcAttr = PM!.PC_ATTR[r.cc]; map.attributionControl.addAttribution(pcAttr);
    (window as any).__pcShape = { id: sh.id, file: sh.file, bbox: bb, pt: [r.lat, r.lon] };
    document.body.dataset.pcshape = sh.id;
    renderPostalChip();
  }, () => { if (seq === pcSeq) document.body.dataset.pcshape = "none"; });
}
function renderPostalChip() {
  const el = $("pcPick"); el.hidden = !PC;
  if (PC) { const zcta = PC.cc === "us" && (window as any).__pcShape ? " · ZIP area (≈ ZCTA)" : ""; // udx.052
    const t = `${PC.code} · ${PC.place}, ${PC.cc.toUpperCase()}${zcta}`; const lb = el.querySelector(".lbl") as HTMLElement; lb.textContent = t; el.title = t;
    const pid = postalIdOf(PC); lb.classList.toggle("lnk", !!pid); lb.setAttribute("role", pid ? "link" : ""); if (pid) el.title = `${t} · open profile`; }
}
// udx.054: postal profile, built only from the GeoNames point rows (code, place, lat, lon) and, on the map, the
// boundary tile outline when the tiles hold one. No population, area or other field is shown that the data lacks.
const PC_KIND: Record<string, [string, string]> = { us: ["ZIP", "ZIP code (U.S.)"], ca: ["FSA", "Forward sortation area (Canada)"], au: ["Postcode", "Postcode (Australia)"] };
const PC_LIC: Record<string, { attribution: string; licence: string; url?: string }> = {
  us: { attribution: "U.S. Census Bureau TIGER/Line 2024 ZCTA5.", licence: "Public domain (U.S. Government work)" },
  ca: { attribution: "Source: Statistics Canada, 2021 Census FSA boundary file.", licence: "Statistics Canada Open Licence", url: "https://www.statcan.gc.ca/en/reference/licence" },
  au: { attribution: "Source: Australian Bureau of Statistics, ASGS Ed.3 Postal Areas 2021.", licence: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/" },
};
async function postalProfile(id: string): Promise<any> {
  id = normPostalId(id);
  const m = POSTAL_ID.exec(id); if (!m) return null;
  const [, cc, code] = m;
  await loadPostalIdx(); if (!PIDX || !PM) return null;
  const key = PM.postalKey(cc, code), cid = PM.chunkFor(PIDX, cc, key); if (!cid) return null;
  await loadPostalChunk(cid);
  const ch = PCH.get(cid); if (!ch) return null;
  const rows = PM.lookup(ch, key, 5000).filter((r) => cc === "ca" || PM!.postalKey(cc, r.code) === key);
  if (!rows.length) return null;
  const places = [...new Set(rows.map((r) => r.place).filter(Boolean))];
  const [short, kind] = PC_KIND[cc];
  const details: [string, string][] = [];
  details.push([places.length === 1 ? "Place" : `Places (${fmt(places.length)})`, places.slice(0, 40).join(", ") + (places.length > 40 ? ` +${fmt(places.length - 40)} more` : "") + " (GeoNames)"]);
  if (cc === "ca") details.push(["Postal codes in data", `${fmt(rows.length)} full codes starting ${code} (GeoNames)`]);
  if (rows.length === 1) details.push(["Point", `${rows[0].lat}, ${rows[0].lon} (GeoNames, source precision)`]);
  const b = rows.reduce((a, r) => [Math.min(a[0], r.lon), Math.min(a[1], r.lat), Math.max(a[2], r.lon), Math.max(a[3], r.lat)], [Infinity, Infinity, -Infinity, -Infinity]);
  const sh = PM.postalShape({ ...rows[0], code: cc === "ca" ? rows[0].code.replace(/\s+/g, "").slice(0, 3) : rows[0].code });
  return {
    id, type: "org", kind: "postal", kind_label: kind, name: `${short} ${code}`, place: places.slice(0, 3).join(", ") + (places.length > 3 ? " …" : ""),
    website: null, description: null, parent: null, relations: [], aliases: [], topics: [], geo_id: id,
    ids: { postal_code: code, country: cc.toUpperCase() }, details,
    sources: [{ name: "GeoNames postal codes (CC BY 4.0)", url: "https://download.geonames.org/export/zip/" }, { name: PM.PC_ATTR[cc] }],
    licence: [{ attribution: "GeoNames (www.geonames.org).", licence: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/" }, PC_LIC[cc]],
    map: { bbox: b, n_points: cc === "ca" ? 0 : rows.length, areas: [] },
    postal: { cc, code, rows, shape: sh },
  };
}
function postalIdOf(r: PostalRow): string { return PM?.postalShape(r)?.id ?? ""; }
async function drawPostalProfile(p: any) {
  const L = (window as any).L, pp = p.postal, group = L.featureGroup();
  if (pp.cc !== "ca") for (const r of pp.rows.slice(0, 200)) L.circleMarker([r.lat, r.lon], { radius: 6, color: "#fff", weight: 2, fillColor: "#dc2626", fillOpacity: 1 }).bindTooltip(`${r.code} · ${r.place}`, { direction: "top", offset: [0, -6] }).addTo(group);
  lProfile = group.addTo(map);
  profileBbox = p.map.bbox; fitProfile();
  const bel = () => document.getElementById("pcBound");
  const sh = pp.shape; document.body.dataset.pcshape = "loading";
  const done = (shp: any) => {
    if (S.open !== p.id || lProfile !== group) return;
    if (!shp) { document.body.dataset.pcshape = "none"; const e = bel(); if (e) e.textContent = "No boundary in this snapshot."; return; }
    L.polygon(shp.rings, { interactive: false, color: "#111", weight: 2.5, fill: false, attribution: PM!.PC_ATTR[pp.cc] }).addTo(group);
    profileBbox = shp.bb; (window as any).__fit = shp.bb; fitBbox(shp.bb, 13);
    (window as any).__pcShape = { id: sh.id, file: sh.file, bbox: shp.bb, profile: true }; document.body.dataset.pcshape = sh.id;
    const e = bel(); if (e) e.textContent = pp.cc === "us" ? `ZCTA5 ${pp.code} outline (≈ ZIP area)` : `${pp.cc === "ca" ? "FSA" : "Postal area"} ${pp.code} outline`;
  };
  if (!sh) { done(null); return; }
  const rel = `postal/tiles/${sh.file}.pmtiles`;
  if (!TILE_SRC.has(rel)) TILE_SRC.set(rel, new PMTiles(BASE + rel));
  const src = TILE_SRC.get(rel)!, r0 = pp.rows[0];
  PM!.postalBounds((z, x, y) => src.tile(z, x, y), L, sh.id, r0.lat, r0.lon).then(done, () => done(null));
}
function geoCandidates(): GeoCand[] {
  const places = geoPlaceCandidates();
  const q = ($("gq") as HTMLInputElement).value;
  if (!codeLike(q)) return places;
  const ps = postalState(q); POSTAL_ST = ps;
  return ps.st === "rows" ? [...places, ...postalCands(ps.rows)] : places;
}
let POSTAL_ST: PostalState = { st: "none", rows: [] };
function geoPlaceCandidates(): GeoCand[] {
  if (!GEO_FULL && (($("gq") as HTMLInputElement).value.trim() || S.gs)) return []; // udx.050: Enter waits for the counties part
  const q = ($("gq") as HTMLInputElement).value;
  // udx.030: territories stay state filters, labelled as US territories; ISO 3166-2, subdiv id and the world name match too
  // udx.041 (UDX-018): the world row's name and aliases are also full names (nx) of the territory, matched like a label,
  // so "Virgin Islands" (a prefix of "Virgin Islands, U.S.") still offers USVI after the udx.030 de-dupe hid that row
  const states = GI.states.map((s) => { const w = s.ter?.w ? LAZY_ROW.get(s.ter.w) : undefined; const wn = [...(w ? [w.n, ...w.al] : []), ...(TER_ALIAS[s.k] ?? [])]; return { k: s.k, n: s.n, al: s.ter ? [s.a, s.ter.iso, s.ter.sd, ...wn] : [s.a, ...(ST_ALIAS[s.k] ?? [])], nx: wn, sub: s.ter ? `US territory · ${GI.nation.name}` : "State", s: s.k }; });
  const counties = GI.counties.map((c) => ({ k: c.k, n: c.n, al: [] as string[], sub: STATE_BY_K.get(c.s)?.n ?? "", s: c.s }));
  if (!q.trim()) {
    if (isCaPt(S.gs)) return (CA?.cd ?? []).filter((c) => c.s === S.gs).sort((a, b) => a.n.localeCompare(b.n)).slice(0, 120).map((c) => ({ k: c.k, label: c.n, sub: c.t }));
    const list = S.gs ? counties.filter((c) => c.s === S.gs) : states;
    const out: GeoCand[] = list.slice(0, 80).map((x) => ({ k: x.k, label: x.n, sub: x.sub }));
    if (S.gs) { if (!CDS) { if (M?.lp) loadCd().then(() => { if (openMenu === "geoMenu") renderGeoMenu(); }); } else out.push(...cdPool().filter((x) => x.s === S.gs).map((x) => ({ k: x.k, label: x.n, sub: x.sub, sec: "cd" as const }))); }
    return out;
  }
  // A snapshot with no list-point pack has nothing to load. Scheduling on an already-resolved
  // promise redraws the menu forever and freezes the page (fixture and any build without lp).
  if (!CDS && M?.lp) loadCd().then(() => { if (openMenu === "geoMenu") renderGeoMenu(); });
  // CT towns live in the lazy CT file: fetch it when CT is picked, then redraw the open menu.
  for (const st of GEO_EXTRA_ST) if (S.gs === st && M.lazy_muni?.[st] && !LAZY_DONE.has(st)) loadLazy(st).then(() => { if (openMenu === "geoMenu") renderGeoMenu(); });
  if (isCaPt(S.gs) && M.lazy_muni?.[S.gs] && !LAZY_DONE.has(S.gs)) loadLazy(S.gs).then(() => { if (openMenu === "geoMenu") renderGeoMenu(); });
  const pool = [...states, ...counties, ...cdPool(), ...geoExtraPool(), ...caPool(), ...worldPool()];
  // udx.010 (UDX-001): matches in the picked state come first, then the default geo's, and only then the rest of the
  // country (score order kept inside each tier). "Montgomery County" with PA picked -> county:42091, not Alabama's.
  const defSt = /^state:(\d{2})$/.exec(GI.default?.entity_id ?? "")?.[1] ?? "";
  // udx.018: then the rest of the current country (US unless a Canadian PT is picked), then the other country
  const ctry = (st: string) => (st === "*world" ? "world" : st.startsWith("ca-") ? "ca" : "us");
  const cur = S.gs ? ctry(S.gs) : "us";
  const tier = (st: string) => (S.gs && st === S.gs ? 0 : defSt && st === defSt ? 1 : ctry(st) === cur ? 2 : ctry(st) === "world" ? 4 : 3);
  const scored = scoreMatches(pool, q, (x) => x.n, (x) => x.al, (x) => (x as any).nx).map((x, i) => ({ ...x, t: tier(x.item.s), i }));
  scored.sort((a, b) => a.t - b.t || a.i - b.i);
  // udx.016 (UDX-007): with a state picked, Enter never jumps to a fuzzy (typo) match outside it.
  // udx.021 (UDX-011): with a state picked and no real match in it, in-state typo matches are looked for separately
  // (the global pass only runs fuzzy when nothing matches anywhere), listed first and pre-selected. One exception:
  // a query that is exactly a state, province or country name (PA + "New York") is a deliberate switch, so that place
  // is first and Enter goes there. "No match in <state>" only when the state has no exact, prefix or fuzzy match.
  const row = (x: (typeof scored)[number], sec: GeoCand["sec"]): GeoCand => ({ k: x.item.k, label: x.item.n, sub: x.item.sub, open: (x.item as any).open, sec });
  GEO_NONE = false;
  if (!S.gs) return scored.slice(0, 40).map((x) => row(x, x.score >= 10 ? "similar" : undefined));
  if (scored.some((x) => x.t === 0 && x.score < 10)) return scored.slice(0, 40).map((x) => row(x, x.score >= 10 ? "similar" : undefined));
  const isRegion = (k: string) => /^\d{2}$/.test(k) || isCaPt(k) || k.startsWith("x:country:") || k.startsWith("cd:"); // udx.055: an exact district code (PA + "WY-AL") is a deliberate switch too
  const ex = scored.find((x) => x.score === 0 && isRegion(x.item.k) && x.item.s !== S.gs);
  const here = scoreMatches(pool.filter((x) => x.s === S.gs), q, (x) => x.n, (x) => x.al, (x) => (x as any).nx).filter((x) => x.score >= 10).map((x, i) => ({ ...x, t: 0, i }));
  const seen = new Set<string>([...(ex ? [ex.item.k] : []), ...here.map((x) => x.item.k)]);
  const out: GeoCand[] = [...(ex ? [row(ex, undefined)] : []), ...here.map((x) => row(x, "here"))];
  for (const x of scored) if (!seen.has(x.item.k)) out.push(row(x, x.score >= 10 ? "similar" : "other"));
  GEO_NONE = !ex && !here.length;
  return out.slice(0, 40);
}
// udx.042 (UDX-019): territory name variants that the dot-stripping normaliser can't reach from the official name
// ("U.S. Virgin Islands" -> "us virgin islands" is neither a prefix nor a word start of "United States Virgin Islands").
// Wikidata Q11703 English label/aliases, plus the USVI abbreviation required by UDX-019. Keyed by state code.
const TER_ALIAS: Record<string, string[]> = { "78": ["United States Virgin Islands", "U.S. Virgin Islands", "US Virgin Islands", "USVI", "Virgin Islands of the United States", "American Virgin Islands"] };
// udx.059 (same as v3 PR #684 / QA-334): "Washington, DC" and "Washington DC" name the District of Columbia. Whole-query
// aliases only (dots are already stripped, so "Washington, D.C." and "Washington D.C." match too); plain "Washington",
// "Washington County" and Washington state are unchanged.
const ST_ALIAS: Record<string, string[]> = { "11": ["Washington, DC", "Washington DC"] };
let GEO_NONE = false; // udx.021: set by geoCandidates(): a state is picked and nothing in it (or no exact region name) matches

function geoFsEl(): HTMLElement {
  let el = document.getElementById("geofs");
  if (!el) { el = document.createElement("div"); el.id = "geofs"; document.body.append(el); }
  return el as HTMLElement;
}
function closeGeoFs() {
  document.body.classList.remove("geofs");
  const gfs = document.getElementById("geofs");
  if (gfs) { gfs.hidden = true; gfs.innerHTML = ""; }
}
function openGeoFs() {
  const gfs = geoFsEl();
  gfs.hidden = false;
  document.body.classList.add("geofs");
}
function renderGeoMenu() {
  if (!GEO_FULL && (($("gq") as HTMLInputElement).value.trim() || S.gs)) { // udx.050: counties part still loading (or failed)
    loadGeoRest(); geoAct = -1;
    const waitHtml = `<div class="empty muted" id="geoWait">${GEO_ERR ? "Could not load places." : "Loading places…"}</div>`;
    if (document.body.classList.contains("geofs")) {
      $("geoMenu").innerHTML = ""; $("geoMenu").hidden = true;
      const gfs = geoFsEl(); gfs.hidden = false;
      gfs.innerHTML = `<ol id="geofsList">${waitHtml}</ol>`;
    } else {
      $("geoMenu").innerHTML = waitHtml;
    }
    return;
  }
  POSTAL_ST = { st: "none", rows: [] };
  const c = geoCandidates();
  const pst = POSTAL_ST; // udx.051
  const st = S.gs ? STATE_BY_K.get(S.gs)?.n ?? S.gs : "";
  const none = !!S.gs && !!($("gq") as HTMLInputElement).value.trim() && GEO_NONE && pst.st === "none";
  // no in-state match: nothing is pre-selected, so Enter does not leave the state (arrow keys or a click still can)
  // (udx.021: a later redraw, e.g. after the Canada/world files load, can turn "none" into a match: select it again)
  geoAct = !geoArrowed ? (none ? -1 : Math.min(Math.max(geoAct, 0), Math.max(0, c.length - 1))) : Math.min(geoAct, Math.max(0, c.length - 1));
  let h = none ? `<div class="empty" data-none="${esc(S.gs)}">No match in ${esc(st)}</div>` : "";
  let sec: string | undefined = "";
  c.forEach((x, i) => {
    if (x.sec !== sec && x.sec) h += `<div class="mh">${x.sec === "postal" ? "Postal codes" : x.sec === "cd" ? "Congressional districts (119th Congress)" : x.sec === "here" ? `Similar names in ${esc(st)}` : x.sec === "similar" ? "Similar names" + (S.gs ? " elsewhere" : "") : "Elsewhere"}</div>`;
    sec = x.sec;
    h += `<button class="mi ${i === geoAct ? "act" : ""}" data-k="${esc(x.k)}"><span>${esc(x.label)}</span><span class="n">${esc(x.sub)}</span></button>`;
  });
  if (pst.st === "rows" && pst.rows.length) h += postalCredit(pst.rows);
  else if (pst.st === "loading" || pst.st === "error") h += `<div class="mh">Postal codes</div><div class="empty muted" id="postalWait">${pst.st === "error" ? "Could not load postal codes." : "Loading postal codes…"}</div>`;
  if (!c.length && !none && (pst.st === "none" || pst.st === "rows")) h = `<div class="empty">No match</div>`;
  // dex084: while geofs is open, paint the v3-style fullscreen list; keep #geoMenu empty/hidden
  if (document.body.classList.contains("geofs")) {
    $("geoMenu").innerHTML = "";
    $("geoMenu").hidden = true;
    const gfs = geoFsEl();
    const sel = geoSelectionLabel();
    let ol = "";
    let sec2: string | undefined = "";
    c.forEach((x, i) => {
      if (x.sec !== sec2 && x.sec) ol += `<div class="mh">${x.sec === "postal" ? "Postal codes" : x.sec === "cd" ? "Congressional districts (119th Congress)" : x.sec === "here" ? `Similar names in ${esc(st)}` : x.sec === "similar" ? "Similar names" + (S.gs ? " elsewhere" : "") : "Elsewhere"}</div>`;
      sec2 = x.sec;
      // v3: drillable rows get ›; never show the generic "State" sub label
      const isDrill = !x.sec && (x.k.length === 2 || isCaPt(x.k) || /^cd:/.test(x.k) === false && !x.sub);
      const right = (!x.sec && (x.k.length === 2 || isCaPt(x.k)))
        ? `<span class="dr">›</span>`
        : (x.sub && x.sub !== "State" ? `<span class="n">${esc(x.sub)}</span>` : "");
      ol += `<li class="mi ${i === geoAct ? "act" : ""}" data-k="${esc(x.k)}">${geoOicHtml(x.k, x.label)}<span class="nm">${esc(x.label)}</span>${right}</li>`;
    });
    if (none) ol = `<div class="empty" data-none="${esc(S.gs)}">No match in ${esc(st)}</div>` + ol;
    if (!c.length && !none && (pst.st === "none" || pst.st === "rows")) ol = `<div class="empty">No match</div>`;
    // dex086: postal wait/credit in geofs (same as #geoMenu path)
    if (pst.st === "rows" && pst.rows.length) ol += postalCredit(pst.rows);
    else if (pst.st === "loading" || pst.st === "error") ol += `<div class="mh">Postal codes</div><div class="empty muted" id="postalWait">${pst.st === "error" ? "Could not load postal codes." : "Loading postal codes…"}</div>`;
    // column-reverse: put selection (.gsel) after ol in DOM so it sits at the visual bottom above the input
    const gselOic = (!S.gs || isCaPt(S.gs))
      ? `<span class="oic" aria-hidden="true"><img alt="" class="usflag" src="/img/flags/US.png"></span>`
      : geoOicHtml(S.gs, sel);
    gfs.innerHTML = `<ol id="geofsList">${ol}</ol><button type="button" class="gsel" id="geofsSel">${gselOic}<span class="nm">${esc(sel)}</span></button>`;
  } else {
    $("geoMenu").innerHTML = h;
  }
}
let geoArrowed = false;
function pickGeo(k: string) {
  if (k.startsWith("postal:")) { const r = PROW.get(k); if (r) pickPostal(r); return; } // udx.051
  const x = k.startsWith("x:") ? (geoExtraPool(), GEO_EXTRA_BY_K.get(k) ?? CA_X.get(k) ?? WORLD_X.get(k)) : null;
  S.gd = "";
  if (/^cd:\d{4}$/.test(k)) { S.gs = k.slice(3, 5); S.gc = ""; S.gd = k.slice(3); } // udx.055: 119th-Congress district
  else if (x) { S.gs = x.s; S.gc = x.gc; S.open = canonId(x.open); S.area = -1; } // town: its planning region; historic county: all of CT
  else if (isCaPt(k)) { S.gs = k; S.gc = ""; } // udx.018: Canadian PT / CD
  else if (k.startsWith("ca-cd:")) { S.gs = COUNTY_BY_K.get(k)?.s ?? caPtOf(k); S.gc = k; }
  else if (k.length === 2) { S.gs = k; S.gc = ""; } else { S.gs = k.slice(0, 2); S.gc = k; }
  const gqEl = $("gq") as HTMLInputElement;
  gqEl.value = "";
  geoArrowed = false;
  toggleMenu(null);
  closeGeoFs();
  gqEl.blur();
  commit(!!x); if (!x) fitGeo();
  syncGeoPlaceholder(false);
}
$("geoMenu").addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest(".mi") as HTMLElement; if (b) pickGeo(b.dataset.k!); });
document.addEventListener("click", (e) => {
  const t = e.target as HTMLElement;
  if (!document.body.classList.contains("geofs")) return;
  const mi = t.closest("#geofs .mi, #geofsList .mi, #geofs button.mi") as HTMLElement | null;
  if (mi?.dataset?.k) { pickGeo(mi.dataset.k); return; }
  if (t.closest("#geofsSel")) {
    // tap current selection: pop one level if drilled, else close
    if (S.gc || S.gd) { S.gc = ""; S.gd = ""; commit(); fitGeo(); openGeoField(); }
    else if (S.gs) { S.gs = ""; commit(); fitGeo(); openGeoField(); }
    else closeGeoField();
  }
});
// dex083: v3 geo field — selection lives in placeholder only; opening clears value so caret starts left
const GEO_TYPE_HINT = "ZIP, place, county or address";
function usStateOfId(id: string): string {
  return /^county:(\d{2})\d{3}$/.exec(id)?.[1]
    ?? /^state:(\d{2})$/.exec(id)?.[1]
    ?? /^cd(?:119|118):(\d{2})\d+$/.exec(id)?.[1]
    ?? /^(?:muni:place:|muni:cousub:|town:cousub:)(\d{2})\d+$/.exec(id)?.[1]
    ?? /^school:(\d{2})\d+$/.exec(id)?.[1] // NCES LEAID: first two digits are the state FIPS (UDX-L23)
    ?? "";
}
// dex094 (UDX-L23): ids like municipality:fr-… and subdivision:in-mp carry a country, not a US state.
function ccOfId(id: string): string {
  const m = /^(?:municipality|parish|county|city|town|commune|district|subdivision|ward):([a-z]{2})-/.exec(id);
  return m && m[1] !== "us" ? m[1] : "";
}
const CC_NAME: Record<string, string> = {
  fr: "France", de: "Germany", gb: "United Kingdom", in: "India", ca: "Canada", mx: "Mexico",
  au: "Australia", jp: "Japan", cn: "China", br: "Brazil", it: "Italy", es: "Spain", nl: "Netherlands",
  be: "Belgium", ch: "Switzerland", at: "Austria", se: "Sweden", no: "Norway", dk: "Denmark", fi: "Finland",
  ie: "Ireland", pt: "Portugal", pl: "Poland", gr: "Greece", nz: "New Zealand", za: "South Africa",
  ar: "Argentina", cl: "Chile", pe: "Peru", co: "Colombia", kr: "South Korea",
};
let rowCacheGen = -1;
const ROW_BY_ID = new Map<string, Dex | null>();
function rowById(id: string): Dex | undefined {
  if (rowCacheGen !== dexGen) { rowCacheGen = dexGen; ROW_BY_ID.clear(); }
  const hit = GX_ROW.get(id) ?? LAZY_ROW.get(id);
  if (hit) return hit;
  if (ROW_BY_ID.has(id)) return ROW_BY_ID.get(id) ?? undefined;
  const r = DEX.find((x) => x.i === id) ?? null;
  ROW_BY_ID.set(id, r);
  return r ?? undefined;
}
function countryLabel(cc: string): string {
  const c = cc.toLowerCase();
  if (P && String(P.country || "").toLowerCase() === c && P.country_name) return String(P.country_name);
  const w = LAZY_ROW.get("country:" + c);
  if (w?.n) return w.n;
  return CC_NAME[c] || c.toUpperCase();
}
function profileState(): string {
  if (!P) return "";
  const pid = String(P.parent?.id || "");
  const fromParent = /^state:(\d{2})$/.exec(pid)?.[1] || usStateOfId(pid);
  if (fromParent && STATE_BY_K.has(fromParent)) return fromParent;
  const a1 = String(P.admin1 || "");
  const ab = /^(?:US-)?([A-Za-z]{2})$/.exec(a1)?.[1]?.toUpperCase();
  if (ab) { for (const s of STATE_BY_K.values()) if (s.a === ab) return s.k; }
  if (/^\d{2}$/.test(a1) && STATE_BY_K.has(a1)) return a1;
  const place = String(P.place || "");
  for (const s of STATE_BY_K.values()) if (place === s.n || place.endsWith(", " + s.n) || P.parent?.name === s.n) return s.k;
  for (const a of (P.map?.areas ?? []) as { plan?: string; key?: string }[]) {
    if (a.plan === "us-state-2024" && STATE_BY_K.has(String(a.key))) return String(a.key);
  }
  const roles = (P.roles ?? []) as { state?: string }[];
  const fromRoles = new Set<string>();
  for (const r of roles) {
    const st = String(r.state || "");
    if (STATE_BY_K.has(st)) fromRoles.add(st);
    else for (const s of STATE_BY_K.values()) if (s.a === st) fromRoles.add(s.k);
  }
  return fromRoles.size === 1 ? [...fromRoles][0]! : "";
}
// State for an open id that is not encoded as a FIPS prefix: a Dex/people row, then the loaded profile.
function openState(id: string): string {
  const direct = usStateOfId(id);
  if (direct && STATE_BY_K.has(direct)) return direct;
  const row = rowById(id);
  const sts = (row?.s ?? []).filter((s) => /^\d{2}$/.test(s) && STATE_BY_K.has(s));
  if (sts.length === 1) return sts[0]!;
  const person = personRow(id);
  const ps = (person?.s ?? []).filter((s) => STATE_BY_K.has(s));
  if (ps.length === 1) return ps[0]!;
  if (P && (P.id === id || P.id === S.open)) return profileState();
  return "";
}
// UDX-L09: a deep-linked place keeps the list filter, but the crumbs and place box show that place's own context
// (World › Germany, Canada › Ontario, United States › Indiana) when the filter does not already.
function openPlaceLabel(): string | null {
  if (!S.open) return null;
  const id = canonId(S.open);
  const wm = /^country:([a-z]{2})$/.exec(id);
  if (wm && wm[1] !== "us") return LAZY_ROW.get(id)?.n ?? (P && P.id === id ? P.name : null) ?? wm[1].toUpperCase();
  const pt = caPtOf(id) || (isCaPt(id) ? id : "");
  if (pt && S.gs !== pt) return STATE_BY_K.get(pt)?.n ?? pt;
  const st = usStateOfId(id);
  if (st && STATE_BY_K.has(st) && S.gs !== st) return STATE_BY_K.get(st)!.n;
  if (id.startsWith("subdivision:")) {
    const name = (P && (P.id === id || P.id === S.open) ? P.name : "") || rowById(id)?.n || "";
    if (name) return name;
  }
  const cc = ccOfId(id) || (P && (P.id === id || P.id === S.open) && P.country && P.country !== "us" ? String(P.country).toLowerCase() : "");
  if (cc) return countryLabel(cc);
  const more = openState(id);
  if (more && STATE_BY_K.has(more) && S.gs !== more) return STATE_BY_K.get(more)!.n;
  return null;
}
function geoSelectionLabel(): string {
  const place = openPlaceLabel();
  if (place) return place;
  if (isCaPt(S.gs)) return STATE_BY_K.get(S.gs)?.n ?? S.gs;
  if (S.gd) return geoName();
  if (S.gc) return countyName(S.gc) ?? S.gc;
  if (S.gs) return STATE_BY_K.get(S.gs)?.n ?? S.gs;
  return "United States";
}

// dex085: v3 crumb .cic + geofs .oic icons (stateflags / US flag; stateflags filtered to silhouette in CSS)
function stateFlagName(k: string): string | null {
  if (!k || k.length !== 2 || isCaPt(k)) return null;
  const n = STATE_BY_K.get(k)?.n;
  return n ? n.replace(/ /g, "_") : null;
}
function crumbCicHtml(gs = S.gs, world = false): string {
  if (world) return "";
  const st = stateFlagName(gs);
  if (st) return `<span class="cic flag shape" aria-hidden="true"><img alt="" src="/img/stateflags/${st}.png" onerror="this.onerror=null;this.src='/img/flags/US.png'"></span>`;
  return `<span class="cic flag shape" aria-hidden="true"><img alt="" class="usflag" src="/img/flags/US.png"></span>`;
}
function openCrumbHtml(wide: boolean): string | null {
  if (!S.open) return null;
  const id = canonId(S.open);
  const wm = /^country:([a-z]{2})$/.exec(id);
  if (wm && wm[1] !== "us") {
    const name = LAZY_ROW.get(id)?.n ?? (P && P.id === id ? P.name : null) ?? wm[1].toUpperCase();
    return `<button class="crumb" data-k="world">World</button><span class="sep">›</span><button class="crumb cur" data-k="${esc(id)}" title="${esc(name)}">${esc(name)}</button>`;
  }
  const pt = caPtOf(id) || (isCaPt(id) ? id : "");
  if (pt && S.gs !== pt) {
    const g = STATE_BY_K.get(pt);
    const name = g?.n ?? pt;
    // Phone state crumbs use the full name when it is the current crumb (same as a state with no county).
    return crumbCicHtml(pt) + `<button class="crumb" data-k="us">Canada</button><span class="sep">›</span><button class="crumb cur" data-k="${esc(pt)}" title="${esc(name)}">${esc(name)}</button>`;
  }
  const st = usStateOfId(id);
  if (st && STATE_BY_K.has(st) && S.gs !== st) {
    const g = STATE_BY_K.get(st)!;
    const root = wide ? "United States" : "US";
    return crumbCicHtml(st) + `<button class="crumb" data-k="us">${root}</button><span class="sep">›</span><button class="crumb cur" data-k="${esc(st)}" title="${esc(g.n)}">${esc(g.n)}</button>`;
  }
  // UDX-L23: a global profile is not the United States. An ADM1 (subdivision:) is Country › region;
  // a place inside a country is World › that country. A US profile with one state is United States › state.
  const cc = ccOfId(id) || (P && (P.id === id || P.id === S.open) && P.country && P.country !== "us" ? String(P.country).toLowerCase() : "");
  if (id.startsWith("subdivision:") && cc) {
    const cname = countryLabel(cc);
    const name = (P && (P.id === id || P.id === S.open) ? P.name : "") || rowById(id)?.n || "";
    if (cname && name) return `<button class="crumb" data-k="cc:${esc(cc)}">${esc(cname)}</button><span class="sep">›</span><button class="crumb cur" data-k="${esc(id)}" title="${esc(name)}">${esc(name)}</button>`;
  }
  if (cc) {
    const cname = countryLabel(cc);
    return `<button class="crumb" data-k="world">World</button><span class="sep">›</span><button class="crumb cur" data-k="cc:${esc(cc)}" title="${esc(cname)}">${esc(cname)}</button>`;
  }
  const more = openState(id);
  if (more && STATE_BY_K.has(more) && S.gs !== more) {
    const g = STATE_BY_K.get(more)!;
    const root = wide ? "United States" : "US";
    return crumbCicHtml(more) + `<button class="crumb" data-k="us">${root}</button><span class="sep">›</span><button class="crumb cur" data-k="${esc(more)}" title="${esc(g.n)}">${esc(g.n)}</button>`;
  }
  return null;
}
function geoOicHtml(k: string, label: string): string {
  // US state rows → state silhouette; Canada/elsewhere → empty oic slot kept for alignment when drillable state-like
  const st = (k.length === 2 && !isCaPt(k)) ? stateFlagName(k) : null;
  if (st) return `<span class="oic" aria-hidden="true"><img alt="" src="/img/stateflags/${st}.png" onerror="if(this.parentElement)this.parentElement.textContent=''"></span>`;
  if (!S.gs && (label === "United States" || k === "us")) return `<span class="oic" aria-hidden="true"><img alt="" class="usflag" src="/img/flags/US.png"></span>`;
  // when drilled into a state, county/place rows show that state's silhouette (v3 __stSil)
  if (S.gs && !isCaPt(S.gs)) {
    const sn = stateFlagName(S.gs);
    if (sn) return `<span class="oic" aria-hidden="true"><img alt="" src="/img/stateflags/${sn}.png" onerror="if(this.parentElement)this.parentElement.textContent=''"></span>`;
  }
  return `<span class="oic" aria-hidden="true"></span>`;
}
function placeRail() {
  const rail = $("rail");
  const topic = $("barTopic");
  const topicOn = !!topic && getComputedStyle(topic).display !== "none" && topic.getBoundingClientRect().height > 1;
  const g = (topicOn ? topic : $("barGeo")).getBoundingClientRect();
  const gap = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--gap")) || 8;
  rail.style.top = (g.bottom + gap) + "px";
}

function syncGeoPlaceholder(typing: boolean) {
  const gq = $("gq") as HTMLInputElement;
  if (typing) {
    if (!gq.dataset.ph || gq.dataset.ph === GEO_TYPE_HINT) gq.dataset.ph = geoSelectionLabel();
    gq.placeholder = GEO_TYPE_HINT;
  } else if (!gq.value.trim()) {
    gq.placeholder = isCaPt(S.gs) ? "Division, subdivision or riding" : geoSelectionLabel();
    gq.dataset.ph = gq.placeholder;
  }
}
function closeGeoField() {
  closeGeoFs();
  toggleMenu(null);
  const gq = $("gq") as HTMLInputElement;
  gq.value = "";
  syncGeoPlaceholder(false);
  try { gq.blur(); } catch { /* ignore */ }
}
function openGeoField() {
  const gq = $("gq") as HTMLInputElement;
  // Clear any selection text that landed in value (mobile select-fail) so typing starts empty at far left
  gq.value = "";
  syncGeoPlaceholder(true);
  try { gq.setSelectionRange(0, 0); } catch { /* ignore */ }
  openGeoFs();
  for (const m of ["dexMenu", "topicMenu", "geoMenu"]) $(m).hidden = true;
  openMenu = "geoMenu"; // logical open for candidates/redraw; #geoMenu stays hidden under geofs CSS
  renderGeoMenu();
  const redraw = () => { if (document.body.classList.contains("geofs") || openMenu === "geoMenu") renderGeoMenu(); };
  if (!CA) loadCa().then(redraw);
  if (M.lazy_muni?.world && !LAZY_DONE.has("world")) loadLazy("world").then(redraw); // udx.019
  requestAnimationFrame(() => { try { gq.setSelectionRange(0, 0); } catch { /* ignore */ } });
}
$("gq").addEventListener("focus", () => { openGeoField(); });
$("gq").addEventListener("pointerdown", (e) => {
  // Match v3: open/clear inside the gesture so the first keystroke never appends to a selection
  if ((e as PointerEvent).pointerType === "mouse" && openMenu !== "geoMenu") {
    openGeoField();
  }
});
$("gq").addEventListener("input", (e) => {
  const gq = $("gq") as HTMLInputElement;
  // If a selection label somehow prefixed the typed text, strip it once
  const sel = gq.dataset.ph || geoSelectionLabel();
  if (sel && gq.value.startsWith(sel) && gq.value.length > sel.length) {
    gq.value = gq.value.slice(sel.length);
    try { gq.setSelectionRange(gq.value.length, gq.value.length); } catch { /* ignore */ }
  }
  syncGeoPlaceholder(true);
  const paste = (e as InputEvent).inputType === "insertFromPaste";
  { const now = performance.now(), g = now - PKEY_AT; PGAP = !paste && PKEY_AT && g < 1500 ? g : 0; PKEY_AT = paste ? 0 : now; }
  PFLUSH = paste; geoAct = 0; geoArrowed = false;
  if (!document.body.classList.contains("geofs")) openGeoFs();
  openMenu = "geoMenu";
  renderGeoMenu();
});
$("gq").addEventListener("keydown", (e) => {
  const c = geoCandidates();
  if (e.key === "ArrowDown") { geoArrowed = true; geoAct = Math.min(c.length - 1, geoAct + 1); renderGeoMenu(); e.preventDefault(); }
  if (e.key === "ArrowUp") { geoArrowed = true; geoAct = Math.max(0, geoAct - 1); renderGeoMenu(); e.preventDefault(); }
  if (e.key === "Enter" && !c[geoAct] && POSTAL_ST.st === "loading") { PFLUSH = true; PKEY_AT = 0; renderGeoMenu(); } // udx.053: Enter fetches now
  if (e.key === "Enter" && geoAct >= 0 && c[geoAct]) pickGeo(c[geoAct].k);
});
$("gq").addEventListener("blur", () => {
  // After menu closes / field leaves, restore selection placeholder (v3 closeG)
  setTimeout(() => {
    const gq = $("gq") as HTMLInputElement;
    if (document.activeElement === gq) return;
    if (document.body.classList.contains("geofs")) return; // keep type-hint while geofs open
    if (openMenu === "geoMenu") return;
    if (!gq.value.trim()) syncGeoPlaceholder(false);
  }, 120);
});

// ------------------------------------------------------------------ bars
for (const q of ["q", "gq"]) $(q).addEventListener("focus", () => { warmUrgent = true; if (!FULL_DONE && M) loadFullDex(); if (q === "q" && M) loadGxIndex(); }); // dex089: gx index too // udx.034: warm the full index on focus
// udx.064c: a query-only keystroke with the full index loaded and no profile open renders in the input task itself, so the
// list is in the DOM before the keystroke's frame paints (schedule() waited for the next rAF: one extra frame per key).
// Any later scheduled render is a no-op (lastListKey / lastDrawn / ptsSig unchanged).
$("q").addEventListener("input", () => {
  S.q = ($("q") as HTMLInputElement).value;
  // dex086: the full index arrives after the keystroke. Say so in the (now visible) list instead of leaving it blank.
  if (!FULL_DONE && S.q.trim() && !S.open) showSearchWait();
  if (FULL_DONE && !S.open && !pending) { void render(); }
  commit();
});
$("qx").addEventListener("click", () => { S.q = ""; ($("q") as HTMLInputElement).value = ""; commit(); });
// dex081: v3-style round #bSearch toggles srchfs (assets-v3027); keeps Dex chip
// dex086: searchHold sticks a manual close (Escape / result pick). renderBars must not reopen over the profile.
let searchHold = false;
function showSearchWait() {
  $("list").replaceChildren();
  $("listHead").innerHTML = `<span class="muted" id="dexWait">Loading results…</span>`;
  $("listMore").textContent = "";
  $("count").textContent = "Loading results…";
}
function setSearchOpen(on: boolean) {
  document.body.classList.toggle("srchfs", on);
  const btn = $("bSearch") as HTMLButtonElement;
  btn.classList.toggle("on", on);
  btn.setAttribute("aria-pressed", on ? "true" : "false");
  searchHold = !on;
  if (on) { const qi = $("q") as HTMLInputElement; requestAnimationFrame(() => qi.focus()); }
}
$("bSearch").addEventListener("click", () => {
  const open = !document.body.classList.contains("srchfs");
  setSearchOpen(open);
});
$("q").addEventListener("keydown", (ev) => {
  if (ev.key === "Escape") { setSearchOpen(false); ($("q") as HTMLInputElement).blur(); ev.preventDefault(); return; }
  if (ev.key === "Enter") {
    ev.preventDefault();
    const li = ($("list").querySelector("li[data-id]") ?? document.querySelector("#listExtra li[data-id]")) as HTMLElement | null;
    if (li?.dataset.id) openProfile(li.dataset.id);
  }
});

$("dexBtn").addEventListener("click", () => toggleMenu(openMenu === "dexMenu" ? null : "dexMenu"));
$("dexX").addEventListener("click", () => { if (S.view === "people") S.office = ""; else S.dex = ""; commit(); });
$("topicBtn").addEventListener("click", () => toggleMenu(openMenu === "topicMenu" ? null : "topicMenu"));
$("topicX").addEventListener("click", () => { S.topic = ""; commit(); });
$("pcPick").querySelector(".lbl")!.addEventListener("click", () => { const id = PC ? postalIdOf(PC) : ""; if (id) openProfile(id); }); // udx.054
$("pcX").addEventListener("click", () => { PC = null; drawPostal(); renderPostalChip(); }); // udx.051: clears only the postal pick
$("geoX").addEventListener("click", () => { S.gs = ""; S.gc = ""; S.gd = ""; commit(); fitGeo(); });
$("crumbs").addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest(".crumb") as HTMLElement; if (!b) return;
  const k = b.dataset.k!;
  if (k === "us" || k === "world" || k.startsWith("cc:")) { S.gs = ""; S.gc = ""; S.gd = ""; } else if (k.length === 2 || isCaPt(k)) { S.gs = k; S.gc = ""; S.gd = ""; }
  commit(); fitGeo();
});
$("tDex").addEventListener("click", () => { if (S.view !== "dex") { TAB = "dir"; S.view = "dex"; S.open = ""; commit(); } });
$("tPeople").addEventListener("click", () => { if (S.view !== "people") { TAB = "dir"; S.view = "people"; S.open = ""; commit(); } });
// dex082: v3 bottom #bGlobe = map/list (was Ultredex-only #bList); #bFit removed (fit on geo pick like v3)
$("bGlobe").addEventListener("click", (e) => {
  if (document.body.classList.contains("geofs")) {
    e.preventDefault();
    e.stopImmediatePropagation();
    const gq = $("gq") as HTMLInputElement;
    if (gq.value.trim()) {
      const c = geoCandidates();
      if (geoAct >= 0 && c[geoAct]) pickGeo(c[geoAct].k);
    } else {
      closeGeoField();
    }
    return;
  }
  $("panel").classList.toggle("closed");
  const listOn = !$("panel").classList.contains("closed");
  $("bGlobe").classList.toggle("on", listOn);
  $("bGlobe").setAttribute("aria-pressed", listOn ? "true" : "false");
  setTimeout(() => map?.invalidateSize(), 0);
});
$("bGeo").addEventListener("click", () => {
  const open = document.body.classList.contains("geofs") || openMenu === "geoMenu";
  if (open) {
    closeGeoField();
    $("bGeo").classList.remove("on"); $("bGeo").setAttribute("aria-pressed", "false");
  } else {
    openGeoField();
    $("bGeo").classList.add("on"); $("bGeo").setAttribute("aria-pressed", "true");
    try { ($("gq") as HTMLInputElement).focus({ preventScroll: true } as FocusOptions); } catch { ($("gq") as HTMLInputElement).focus(); }
  }
});

// udx.012 (UDX-003): chip labels truncate with an ellipsis (CSS .lbl) and keep their caret; the full label is the tooltip.
function chipLabel(el: HTMLElement, label: string) {
  if (el.title === label && el.querySelector(".lbl")) return;
  el.innerHTML = `<span class="lbl">${esc(label)}</span><span class="car" aria-hidden="true">▾</span>`;
  el.title = label;
}
function renderBars() {
  if (FM.cur === "districts") fmPaint(); // udx.064: "(pick a state)" hint follows Geo
  const people = S.view === "people";
  const qi = $("q") as HTMLInputElement;
  if (qi.value !== S.q) qi.value = S.q;
  qi.placeholder = people ? "Search people" : "Search the Dex";
  $("qx").hidden = !S.q;
  // dex081: stay in srchfs while a query is active; reopen if URL/deep-link brought a q
  // dex082: also open search chrome when a Dex/office filter is on so the type chip has a field (UDX-008)
  if (!searchHold && !S.open && (S.q || S.dex || (S.view === "people" && S.office)) && !document.body.classList.contains("srchfs")) setSearchOpen(true);
  // A profile (including a deep link) is not the search sheet. Leave srchfs so the nav and map chrome return.
  if (S.open && document.body.classList.contains("srchfs")) {
    document.body.classList.remove("srchfs");
    const btn = $("bSearch"); btn.classList.remove("on"); btn.setAttribute("aria-pressed", "false");
  }

  const offLabel: Record<string, string> = { "": "All federal", us_house: "U.S. House", us_senate: "U.S. Senate", member: "Members", cand: "Candidates", pa_D: "Democrats", pa_R: "Republicans", pa_other: "Other / Ind." };
  chipLabel($("dexBtn"), people ? offLabel[S.office] ?? "All federal" : S.dex ? TOPIC_BY_SLUG.get(S.dex)?.label ?? S.dex : "All Dex");
  $("dexBtn").classList.toggle("on", people ? !!S.office : !!S.dex);
  $("dexX").hidden = people ? !S.office : !S.dex;
  // geo crumbs — dex085: leading .cic flag/shape like v3
  const wide = isDesktop();
  const opened = openCrumbHtml(wide);
  // udx.018: in Canada the root crumb reads Canada (clicking it clears the geo filter, like the US root)
  const root = S.gs.startsWith("ca-") ? "Canada" : S.gs && !wide ? "US" : "United States";
  let c = opened ?? (crumbCicHtml() + `<button class="crumb ${!S.gs ? "cur" : ""}" data-k="us">${root}</button>`);
  // udx.017 (UDX-010): every crumb carries its full name in title; on phones the current crumb ellipsizes (app.css)
  if (!opened && S.gs) c += `<span class="sep">›</span><button class="crumb ${!S.gc && !S.gd ? "cur" : ""}" data-k="${S.gs}" title="${esc(STATE_BY_K.get(S.gs)?.n ?? "")}">${esc(wide || (!S.gc && !S.gd) ? STATE_BY_K.get(S.gs)?.n : STATE_BY_K.get(S.gs)?.a)}</button>`;
  if (!opened && S.gd) c += `<span class="sep">›</span><button class="crumb cur" data-k="cd:${S.gd}" title="${esc(CD_BY_K.get(S.gd)?.n ?? "")} (119th Congress)">${esc(geoName())}</button>`;
  if (!opened && S.gc) { const cn = countyName(S.gc) ?? ""; c += `<span class="sep">›</span><button class="crumb cur" data-k="${S.gc}" title="${esc(cn)}">${esc(wide ? cn : cn.replace(/ County$/, " Co."))}</button>`; } // udx.063: countyName fallback
  $("crumbs").innerHTML = c;
  placeRail();
  const gq = $("gq") as HTMLInputElement; // dex083: idle shows selection; type-hint only while actively typing/open with focus
  if (gq.value.trim() || document.body.classList.contains("geofs") || (document.activeElement === gq && openMenu === "geoMenu")) syncGeoPlaceholder(true);
  else syncGeoPlaceholder(false);
  $("geoX").hidden = !S.gs;
  // topic
  const tb = $("topicBtn") as HTMLButtonElement;
  tb.disabled = people;
  tb.classList.toggle("on", !people && !!S.topic);
  chipLabel(tb, S.topic && !people ? TOPIC_BY_SLUG.get(S.topic)?.label ?? S.topic : "Topic");
  $("topicCur").textContent = people ? "Topic tags apply to the Dex" : S.topic ? "Tag filter on" : "";
  $("topicCur").classList.toggle("muted", people);
  $("topicX").hidden = people || !S.topic;
  $("tDex").classList.toggle("on", !people);
  $("tPeople").classList.toggle("on", people);
  $("tDex").setAttribute("aria-selected", people ? "false" : "true");
  $("tPeople").setAttribute("aria-selected", people ? "true" : "false");
  // dex082: bGlobe.on when list panel open (v3 map/list)
  { const listOn = !$("panel").classList.contains("closed"); $("bGlobe").classList.toggle("on", listOn); $("bGlobe").setAttribute("aria-pressed", listOn ? "true" : "false"); }
  const geoOpen = document.body.classList.contains("geofs") || openMenu === "geoMenu";
  $("bGeo").classList.toggle("on", geoOpen);
  $("bGeo").setAttribute("aria-pressed", geoOpen ? "true" : "false");
  const navOn = TAB === "saved" || TAB === "news" ? TAB : (TAB === "prof" || S.open ? "prof" : "dir");
  for (const b of document.querySelectorAll<HTMLButtonElement>("#navTabs .nt")) {
    const on = b.dataset.tab === navOn;
    b.classList.toggle("on", on);
    b.setAttribute("aria-current", on ? "page" : "false");
  }
}

// ------------------------------------------------------------------ list
let listRows: (Dex | Person)[] = [];
let shown = 0;
const PAGE = 120;
function rowHtml(r: Dex | Person): string {
  if (S.view === "people") {
    const p = r as Person;
    return `<li data-id="${esc(p.i)}">${thumbHtml(p.th, true, "", true)}<div class="meta"><div class="nm">${esc(p.n)}${partyHtml(p.pa)}</div><div class="sub">${esc(p.r)}</div></div></li>`;
  }
  const d = r as Dex;
  const kind = kindLabel(d.f, d.k);
  const here = d.np ? inAreaN(d.i) : null; // udx.055: locations inside the Geo filter (point-in-polygon, lp/)
  const sub = [kind, d.x, d.p].filter(Boolean).join(" · ") + (d.np ? (here === null ? ` · ${fmt(d.np)} location${d.np === 1 ? "" : "s"}` : ` · ${fmt(here)} in ${areaShort()} · ${fmt(d.np)} total`) : "");
  return `<li data-id="${esc(d.i)}">${thumbHtml(d.th, false, "", true)}<div class="meta"><div class="nm">${esc(d.n)}</div><div class="sub">${esc(sub)}</div></div></li>`;
}
const nRows = () => (FULL_DONE || S.view === "people" ? listRows.length : HEAD_TOTAL); // udx.034: head mode shows the full count
const LIST_HEAD = 16; let tailTok = 0, tailFlush: (() => void) | null = null; // udx.064b
function renderMore() {
  if (tailFlush) { tailFlush(); return; } // udx.064b: finish page 1 first
  if (!FULL_DONE && S.view === "dex" && shown >= listRows.length) { loadFullDex(); return; } // udx.034: next page needs the full index
  const next = listRows.slice(shown, shown + PAGE);
  const tpl = document.createElement("template");
  tpl.innerHTML = next.map(rowHtml).join("");
  Array.from(tpl.content.children).forEach((li, j) => LI_ROW.set(li, next[j]!));
  $("list").append(tpl.content);
  shown += next.length;
  moreText();
}
function moreText() {
  const extra = document.querySelectorAll("#listExtra li[data-id]").length;
  const empty = S.view === "dex" && S.dex && dexNeedsPlace(S.dex) ? CENSUS_HINT : (S.q.trim() && !scopeOn() && !(S.view === "people" && S.office) ? "Nothing matches." : "Nothing matches these filters.");
  $("listMore").textContent = shown < nRows() ? `Showing ${fmt(shown)} of ${fmt(nRows())} · scroll for more` : listRows.length || extra ? "" : empty;
}
let lastListKey = "";
const LI_ROW = new WeakMap<Element, object>(); // udx.040: keyed list reuse
async function renderList() {
  await Promise.all([S.gc && !MEMBERS.has(S.gs) ? loadMembers(S.gs) : null, S.gs && hasLp(S.gs) && !LP.has(S.gs) ? loadLp(S.gs) : null, S.gd && !CDS ? loadCd() : null]);
  if (S.gs && S.view === "dex" && M.lazy_muni?.[S.gs] && !LAZY_DONE.has(S.gs)) await loadLazy(S.gs);
  const people = S.view === "people";
  const key = JSON.stringify([S.view, S.q, S.dex, S.office, S.topic, S.gs, S.gc, S.gd, LP.has(S.gs), !!CDS, LAZY_DONE.size, FULL_DONE, people && PEOPLE_DONE, people && PEOPLE_ERR, gxGen, !people && !!S.q.trim() && PEOPLE_DONE]);
  if (key === lastListKey) return;
  lastListKey = key;
  if (people && !PEOPLE_DONE) { // udx.049: people index still loading (or failed): one plain line, no list, no count
    loadPeople();
    const line = PEOPLE_ERR ? "Could not load the people list." : "Loading people…";
    listRows = []; shown = 0; $("list").replaceChildren(); $("list").dataset.view = S.view; resetPanelScroll();
    const extra = document.getElementById("listExtra"); if (extra) extra.innerHTML = "";
    $("listHead").innerHTML = `<span class="muted" id="peopleWait">${line}</span>`; $("count").textContent = line; $("listMore").textContent = "";
    return;
  }
  listRows = people ? peopleResults() : FULL_DONE ? dexResults() : dexResults().slice(0, PAGE);
  // udx.040: keyed reuse. Rows already on screen (same view, same id) keep their <li> (and loaded thumbnail); only new
  // rows are parsed, and the first page is swapped in with one replaceChildren() instead of clearing and rebuilding.
  const list = $("list");
  const old = new Map<object, Element>(); // row object -> its <li>; a reused <li> was built from this very row in this view
  const ak = areaKey(); // udx.055: a row's <li> shows its in-area location count, so reuse only inside the same area
  if (list.dataset.view === S.view && list.dataset.area === ak) for (const li of Array.from(list.children)) { const r = LI_ROW.get(li); if (r && !old.has(r)) old.set(r, li); }
  list.dataset.view = S.view; list.dataset.area = ak; HL_ROW = -1;
  const first = listRows.slice(0, PAGE);
  const nodes: (Element | null)[] = first.map((r) => { const li = old.get(r) ?? null; if (li) old.delete(r); return li; });
  // udx.064b: the keystroke frame builds only the rows a screen can show (LIST_HEAD); the rest of page 1 is parsed in the
  // next task, after that frame paints (tailFlush). renderMore() and the list scroll flush a pending tail first.
  const headN = Math.min(first.length, LIST_HEAD);
  const build = (from: number, to: number) => {
    const need: number[] = []; for (let j = from; j < to; j++) if (!nodes[j]) need.push(j);
    if (!need.length) return;
    const tpl = document.createElement("template");
    tpl.innerHTML = need.map((j) => rowHtml(first[j]!)).join("");
    const made = Array.from(tpl.content.children);
    need.forEach((j, m) => { nodes[j] = made[m]!; LI_ROW.set(made[m]!, first[j]!); });
  };
  build(0, headN);
  list.replaceChildren(...(nodes.slice(0, headN) as Element[]));
  shown = headN;
  const tok = ++tailTok;
  tailFlush = headN < first.length ? () => { if (tok !== tailTok) return; tailTok++; tailFlush = null; build(headN, first.length); list.append(...(nodes.slice(headN) as Element[])); shown = first.length; moreText(); } : null;
  if (tailFlush) { const f = tailFlush; requestAnimationFrame(() => setTimeout(f, 0)); }
  resetPanelScroll(); // UDX-L07: a profile keeps the list offset; this reset is muted so it cannot overwrite it
  const approx = people && (S.gc || S.gd);
  // UDX-L12: n is listRows, which already includes global-search matches (one row is singular).
  const n = nRows();
  // UDX-L21: one federal person, not "1 federal people" (L12 covered the Dex wording only).
  const what = people ? `${n === 1 ? "federal person" : "federal people"} (U.S. House and Senate members and candidates)` : (n === 1 ? "Dex entry" : "Dex entries");
  const pHere = !people && S.q.trim() ? peopleSplit().here.length : 0;
  const pNote = pHere ? ` · ${fmt(pHere)} ${pHere === 1 ? "person" : "people"}` : "";
  $("listHead").innerHTML = approx
    ? (S.gd ? `${fmt(n)} ${what} with a role on the 119th-Congress lines of ${esc(geoName())}, plus the state's Senate members and candidates`
      : `<span class="approx">≈</span> ${fmt(n)} ${what} whose districts overlap ${esc(geoName())} (≈ more than 1% of the county's area), plus the state's Senate members and candidates`)
    : `${fmt(n)} ${what} · ${esc(geoName())}${pNote}` + (!people && S.gs && LAZY_N.get(S.gs) ? (isCaPt(S.gs)
      ? ` <span class="muted">· Statistics Canada census divisions and subdivisions and Elections Canada federal districts loaded for ${esc(STATE_BY_K.get(S.gs)?.a ?? S.gs)} (${fmt(LAZY_N.get(S.gs)!)} in the ${esc((STATE_BY_K.get(S.gs)?.t ?? "province").toLowerCase())} file)</span>`
      : ` <span class="muted">· incl. Census places and county subdivisions loaded for ${esc(STATE_BY_K.get(S.gs)?.a ?? S.gs)} (${fmt(LAZY_N.get(S.gs)!)} in the state file)</span>`) : "")
    + (!people && S.gd ? ` <span class="muted">· 119th Congress district; institutions with a location inside it (point-in-district on Census TIGER 2024 lines), its counties and the district itself</span>` : "")
    + (!people ? ` <span class="muted" id="ptsNote">${esc(ptsNoteText())}</span>` : "");
  $("count").textContent = `${fmt(n)} ${people ? (n === 1 ? "person" : "people") : n === 1 ? "entry" : "entries"} · ${geoName()}`;
  if (approx && !S.gd) $("count").textContent = "≈ " + $("count").textContent;
  if (!FULL_DONE && S.view === "dex" && listRows.length === 0) {
    loadFullDex();
    const extra = document.getElementById("listExtra"); if (extra) extra.innerHTML = "";
    if (S.q.trim()) showSearchWait(); // dex086: empty head is not "nothing matches" until the full index answers
    return;
  }
  renderExtras();
  moreText();  warmTopRows(); // dex073
}
function personLi(p: Person): string {
  return `<li data-id="${esc(p.i)}">${thumbHtml(p.th, true, "", true)}<div class="meta"><div class="nm">${esc(p.n)}${partyHtml(p.pa)}</div><div class="sub">${esc(p.r)}</div></div></li>`;
}
// dex094 (UDX-L18): UniSearch on the Dex also lists people. In-scope names stay under People;
// names the state or type filter hid go under Elsewhere with the other global matches.
function peopleSplit(): { here: Person[]; away: Person[] } {
  if (S.view !== "dex" || !S.q.trim() || !PEOPLE_DONE) return { here: [], away: [] };
  const hits = scoreMatches(PEOPLE, S.q, (p) => p.n).filter((x) => x.score < 10);
  const here: Person[] = [], away: Person[] = [];
  for (const x of hits) {
    const i = PEOPLE.indexOf(x.item);
    if (i >= 0 && matchPerson(x.item, i)) here.push(x.item); else away.push(x.item);
  }
  return { here, away };
}
function elsewhereRows(): { rows: Dex[]; wait: boolean } {
  if (S.view !== "dex" || !S.q.trim() || !scopeOn() || !FULL_DONE || normQuery(S.q).length < 3) return { rows: [], wait: false };
  const shown = new Set(listRows.map((r) => r.i));
  const base = new Set(dexBaseNow().map((r) => r.i));
  const seen = new Set<string>();
  const rows: Dex[] = [];
  const add = (r: Dex) => { if (!r.i || seen.has(r.i) || shown.has(r.i) || base.has(r.i)) return; seen.add(r.i); rows.push(r); };
  for (const x of scoreMatches(DEX, S.q, (r) => r.n, (r) => r.al)) if (adjustedScore(x.item, x.score) < 10) add(x.item);
  let wait = false;
  if (M?.gx) {
    const cand = gxCandidates();
    if (cand == null) wait = true;
    else for (const x of scoreMatches(cand, S.q, (r) => r.n, (r) => r.al)) if (x.score < 10) add(x.item);
  }
  rows.sort((a, b) => geoPri(a) - geoPri(b) || a.n.localeCompare(b.n));
  return { rows: rows.slice(0, 40), wait };
}
function renderExtras() {
  const host = document.getElementById("listExtra");
  if (!host) return;
  if (S.view !== "dex" || !S.q.trim()) { host.innerHTML = ""; return; }
  if (!PEOPLE_DONE && !PEOPLE_ERR) loadPeople();
  const split = peopleSplit();
  const awayDex = elsewhereRows();
  let html = "";
  if (split.here.length) html += `<div class="mh" id="secPeople">People</div><ol>${split.here.slice(0, 20).map(personLi).join("")}</ol>`;
  if (split.away.length || awayDex.rows.length || awayDex.wait) {
    const hint = !listRows.length ? `No matches in ${esc(geoName())}. ` : "";
    html += `<div class="mh" id="secElse">Elsewhere</div><p class="muted">${hint}Matches outside this filter.</p>`;
    if (awayDex.wait && !awayDex.rows.length && !split.away.length) html += `<p class="muted" id="elseWait">Loading matches elsewhere…</p>`;
    html += `<ol>${split.away.slice(0, 20).map(personLi).join("")}${awayDex.rows.map((r) => rowHtml(r)).join("")}</ol>`;
  }
  host.innerHTML = html;
}
// udx.058: an entry can be stale. On a deep link the observer measures #listMore while the list is still empty (People
// "Loading people…"), and the callback may only run after renderList() has put page 1 in, so it loaded page 2 by itself
// (1 in 5-8 loads). Re-check where #listMore really is now, as onFullDex() does.
function moreNear(): boolean {
  const lm = $("listMore").getBoundingClientRect(), pn = $("panel").getBoundingClientRect();
  return pn.height > 0 && lm.top < pn.bottom + 400 && lm.bottom > pn.top - 400;
}
new IntersectionObserver((ents) => { if (ents.some((e) => e.isIntersecting) && shown < nRows() && moreNear()) renderMore(); }, { root: $("panel"), rootMargin: "400px" }).observe($("listMore"));
$("list").addEventListener("click", (e) => {
  const li = (e.target as HTMLElement).closest("li") as HTMLElement; if (!li) return;
  openProfile(li.dataset.id!);
});
// dex073: start a row's profile files before the click lands. pointerdown (touch or mouse) warms the shard and the shapes the
// profile will draw (the click follows ~50-150 ms later on phones); a mouse resting 90 ms on a row warms only its Dex shard
// (~10 KB). After a list render, the shards of the first rows a screen shows are warmed at idle (first 5 rows, ~10 KB each,
// none on Save-Data). All requests go through getJSON's URL cache, so the real open reuses them; nothing is drawn here.
$("list").addEventListener("pointerdown", (e) => {
  const li = (e.target as HTMLElement).closest("li[data-id]") as HTMLElement | null; if (li && !S.open) prefetchProfile(canonId(li.dataset.id!), true);
}, { passive: true });
let warmTimer = 0, warmLi: Element | null = null;
$("list").addEventListener("mouseover", (e) => {
  const li = (e.target as HTMLElement).closest("li[data-id]") as HTMLElement | null; if (!li || li === warmLi) return;
  warmLi = li; clearTimeout(warmTimer);
  warmTimer = window.setTimeout(() => { if (warmLi === li && !S.open) prefetchProfile(canonId(li.dataset.id!)); }, 90);
});
$("list").addEventListener("mouseleave", () => { clearTimeout(warmTimer); warmLi = null; });
let idleWarmTok = 0;
function warmTopRows() {
  if (!M?.shards || (navigator as any).connection?.saveData) return;
  const tok = ++idleWarmTok;
  const ric = (window as any).requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 300));
  setTimeout(() => ric(() => {
    // dex087: the geo sheet covers the list. An idle warm that starts while it is open
    // (or in the click that closes it onto a country profile) is the p/ shard fetch
    // udx.019 was counting. Country profiles themselves never request a Dex shard.
    if (tok !== idleWarmTok || S.open || document.body.classList.contains("geofs") || !(S.view === "people" ? PEOPLE_DONE : FULL_DONE)) return;
    const seen = new Set<string>();
    for (const li of Array.from($("list").children).slice(0, 5)) {
      const id = (li as HTMLElement).dataset.id; if (!id || /^postal:/.test(id) || CA_ID.test(id) || lazyKeyOf(id) === "world") continue;
      const rel = M.shards[sha1hex(canonId(id)).slice(0, 2)]; if (!rel || seen.has(rel)) continue;
      seen.add(rel); warmJSON(rel); if (seen.size >= 5) break;
    }
  }, { timeout: 3000 }), 400);
}
// udx.055: row hover -> its locations on the map are drawn on top in blue (map point click -> row, see ptsClick)
let hoverRaf = 0;
$("list").addEventListener("mouseover", (e) => {
  const li = (e.target as HTMLElement).closest("li") as HTMLElement | null; if (!li || !lPts) return;
  cancelAnimationFrame(hoverRaf);
  hoverRaf = requestAnimationFrame(() => { const i = Array.prototype.indexOf.call($("list").children, li); if (i >= 0 && !S.open) lPts.highlight(i); });
});
$("list").addEventListener("mouseleave", () => { cancelAnimationFrame(hoverRaf); if (lPts && !S.open) lPts.highlight(HL_ROW); });
// udx.034: the full index replaces the head. If the default list is still showing and its rendered rows are the same, keep
// the DOM (no flash); anything else re-renders.
function onFullDex() {
  const key = JSON.stringify([S.view, S.q, S.dex, S.office, S.topic, S.gs, S.gc, LAZY_DONE.size, true]);
  if (homeDefault() && lastListKey) {
    const rows = dexResults();
    if (rows.length === HEAD_TOTAL && rows.slice(0, shown).every((r, i) => r.i === (listRows[i] as Dex)?.i)) {
      listRows = rows; lastListKey = key;
      const lm = $("listMore").getBoundingClientRect(), pn = $("panel").getBoundingClientRect();
      if (shown < listRows.length && lm.top < pn.bottom + 400) renderMore();
      // udx.056 (pre-existing udx.055 race): the map's points/bubbles were built from the head rows when the map started
      // before the full index arrived, and nothing rebuilt them, so the home map often showed "no locations on the map".
      syncPts(); warmTopRows(); // dex073
    } else { lastListKey = ""; schedule(); }
  } else { lastListKey = ""; schedule(); }
  if (openMenu) toggleMenu(openMenu);
}
function openProfile(id: string) {
  if (document.body.classList.contains("srchfs")) setSearchOpen(false); // dex086: the profile sits in #panel; srchfs would cover it
  saveListScroll(); // UDX-L07: Back returns the list to this offset
  wantScrollBack = true;
  S.open = isPostal(normPostalId(id)) ? normPostalId(id) : canonId(id); S.area = -1;
  prefetchProfile(S.open); // udx.065f: start the profile's fetches now, not after render() has waited for the full index
  commit(true);
}
/** udx.065f: best-effort warm-up of the files a profile open needs (its Dex shard, then its shape files and points), started
 *  at the click. render() first awaits the full Dex index / Geo counties part when they are still loading, and only then
 *  calls loadProfile -> drawProfile, so on an early click the shard request waited a full round trip for dex.json. Every
 *  request goes through getJSON's URL cache, so loadProfile/drawProfile reuse these promises; nothing is drawn here. */
let PEOPLE_BY: Map<string, Person> | null = null, PEOPLE_BY_OF: Person[] | null = null;
function personRow(id: string): Person | undefined {
  if (PEOPLE_BY_OF !== PEOPLE) { PEOPLE_BY = new Map(PEOPLE.map((p) => [p.i, p])); PEOPLE_BY_OF = PEOPLE; }
  return PEOPLE_BY!.get(id);
}
/** dex073: a prefetch that fails must not poison getJSON's URL cache (a later real open retries the file). */
function warmJSON(rel: string): void {
  const url = rel.startsWith("/") ? rel : BASE + rel;
  getJSON(rel).catch(() => { cache.delete(url); });
}
function prefetchProfile(id: string, deep = false) {
  if (!M || !id || /^postal:/.test(id)) return;
  try {
    if (!CA_ID.test(id) && lazyKeyOf(id) !== "world") {
      // udx.065g: a person's district file (people row g, tools/people_shape.mjs) starts with the shard, not after it
      const pr = PEOPLE_DONE ? personRow(id) : undefined;
      if (pr?.g && S.area < 0) { const f = pr.g.includes("/") ? pr.g : `us-cd-${pr.g}/${pr.s[0]}`; if (M.geo?.[f]) getJSON(M.geo[f]).catch(() => null); }
      const rel = M.shards?.[sha1hex(id).slice(0, 2)];
      if (!rel) return;
      getJSON(rel).then((j: any) => {
        const p = j?.[id]; if (!p || (S.open !== id && !deep) || !p.map) return;
        const areas: any[] = p.map.areas ?? [];
        const act = activeAreaIdx(p);
        const show = p.type === "person" ? (act >= 0 ? [act] : []) : areas.map((_: any, i: number) => i);
        for (const i of show) { const a = areas[i]; if (a?.shape && a.plan !== "us-state-2024") shapeFor(a).catch(() => null); }
        if (p.map.points_ref && !p.map.points?.length) getJSON(p.map.points_ref).catch(() => null);
      }, () => { cache.delete(rel.startsWith("/") ? rel : BASE + rel); }); // dex073: a failed prefetch is retried by the real open
    }
  } catch { /* prefetch only */ }
}
async function loadMembers(st: string) {
  const rel = M.members[st];
  const m = rel ? await getJSON(rel) : { dex: {}, people: {} };
  MEMBERS.set(st, m);
}

// ------------------------------------------------------------------ udx.055 list points (lp/) and 119th-Congress districts
// Derived static pack (tools/build_list_points.py): the snapshot's own locations, per state, each with its county and
// 119th-Congress district from point-in-polygon on the Census TIGER 2024 files. Loaded per state on demand; nat.json
// (per-row counts per state, for the national bubbles) after the map is up; cd119.json (names, bboxes, counties, people)
// with the Geo menu or a district filter. Never at boot.
type LpSt = { o: string[]; n: number[]; off: Int32Array; wx: Float64Array; wy: Float64Array; c: Int32Array; cl: string[]; d: Int32Array; by: Map<string, number> };
type CdRow = { k: string; n: string; a: string; b: number[]; c: string[]; p: number[] };
const LP = new Map<string, LpSt>();
const LP_LOAD = new Map<string, Promise<void>>();
let LP_ST: Set<string> | null = null; // udx.055: manifest lp = { b: "lp/<pack hash>/", st: "01 02 …" (states with a file) }
const hasLp = (st: string) => !!M?.lp && (LP_ST ??= new Set(String(M.lp.st).split(" "))).has(st);
function loadLp(st: string): Promise<void> {
  if (!hasLp(st)) return Promise.resolve();
  if (!LP_LOAD.has(st)) LP_LOAD.set(st, getJSON(`${M.lp.b}s${st}.json`).then((j: any) => {
    const N = j.dx.length, wx = new Float64Array(N), wy = new Float64Array(N);
    let x = 0, y = 0;
    for (let i = 0; i < N; i++) { x += j.dx[i]; y += j.dy[i]; wx[i] = mercX(x / j.sc); wy[i] = mercY(y / j.sc); }
    const off = new Int32Array(j.o.length); let a = 0;
    j.n.forEach((n: number, i: number) => { off[i] = a; a += n; });
    LP.set(st, { o: j.o, n: j.n, off, wx, wy, c: Int32Array.from(j.c), cl: j.cl, d: Int32Array.from(j.d), by: new Map(j.o.map((id: string, i: number) => [id, i])) });
  }, (e) => { console.warn("lp:", e?.message ?? e); LP_LOAD.delete(st); }));
  return LP_LOAD.get(st)!;
}
let NAT: { st: string[]; lp: (number[] | null)[]; by: Map<string, number[]>; out: Record<string, number> } | null = null;
let NAT_LOAD: Promise<void> | null = null;
function loadNat(): Promise<void> {
  if (!M?.lp) return Promise.resolve();
  return (NAT_LOAD ??= getJSON(`${M.lp.b}nat.json`).then((j: any) => { NAT = { st: j.st, lp: j.lp, by: new Map(j.o.map((id: string, i: number) => [id, j.c[i]])), out: j.out }; }, (e) => { console.warn("lp nat:", e?.message ?? e); NAT_LOAD = null; }));
}
let CDS: CdRow[] | null = null;
const CD_BY_K = new Map<string, CdRow>();
let CD_LOAD: Promise<void> | null = null;
function loadCd(): Promise<void> {
  if (!M?.lp) return Promise.resolve();
  return (CD_LOAD ??= getJSON(`${M.lp.b}cd119.json`).then((j: CdRow[]) => { for (const r of j) CD_BY_K.set(r.k, r); CDS = j; CD_POOL = null; }, (e) => { console.warn("cd119:", e?.message ?? e); CD_LOAD = null; }));
}
const cdLabel = (r: CdRow) => `${r.a}-${/at Large/i.test(r.n) ? "AL" : r.k.slice(2)}`;
let CD_POOL: { k: string; n: string; al: string[]; sub: string; s: string }[] | null = null;
function cdPool() {
  if (!CDS) return [];
  return (CD_POOL ??= CDS.map((r) => {
    const dd = r.k.slice(2), num = String(+dd), lab = cdLabel(r), stn = STATE_BY_K.get(r.k.slice(0, 2))?.n ?? r.a;
    return { k: "cd:" + r.k, n: lab, s: r.k.slice(0, 2), sub: `${r.n} (119th Congress) · ${stn}`,
      // udx.055: short code forms only (aliases match the whole query); the generic "Congressional District N" name is not an
      // alias (it would match every state's district N), and ids are not typed. Fewer aliases = cheaper Geo keystrokes.
      al: [...new Set([`${r.a} ${dd}`, `${r.a}-${num}`, `${r.a} ${num}`, `${r.a}${dd}`, `${stn} ${num}`, ...(/at Large/i.test(r.n) ? [`${r.a} at large`, `${r.a}-AL`, `${stn} at large`] : [])].map((x) => x.toLowerCase()))] };
  }));
}
const cdSets = new Map<string, Set<string>>();
/** Dex ids in a district: rows with >= 1 location in it, the district row itself, counties overlapping it (> 1% of the county). */
function cdSet(gd: string): Set<string> | null {
  const lp = LP.get(gd.slice(0, 2)), cd = CD_BY_K.get(gd);
  if (!cd || (hasLp(gd.slice(0, 2)) && !lp)) return null;
  let s = cdSets.get(gd); if (s) return s;
  s = new Set([`cd119:${gd}`, ...cd.c.map((c) => `county:${c}`)]);
  const dn = +gd.slice(2);
  if (lp) for (let i = 0; i < lp.o.length; i++) { for (let j = lp.off[i], e = j + lp.n[i]; j < e; j++) if (lp.d[j] === dn) { s.add(lp.o[i]); break; } }
  cdSets.set(gd, s); return s;
}
/** udx.055: Dex ids with >= 1 location in a county by point-in-polygon (lp/). The export's county members miss rows whose
 *  source has a point but no county code (e.g. 396 row-county pairs, mostly church HQs); the list adds them so it matches the map. */
const lpCountySets = new Map<string, Set<string>>();
function lpCounty(gc: string): Set<string> {
  const lp = LP.get(gc.slice(0, 2)); if (!lp) return EMPTY_SET;
  let s = lpCountySets.get(gc); if (s) return s;
  s = new Set(); const ci = lp.cl.indexOf(gc);
  if (ci >= 0) for (let i = 0; i < lp.o.length; i++) { for (let j = lp.off[i], e = j + lp.n[i]; j < e; j++) if (lp.c[j] === ci) { s.add(lp.o[i]); break; } }
  lpCountySets.set(gc, s); return s;
}
const EMPTY_SET: Set<string> = new Set();
const cdPeopleSets = new Map<string, Set<number>>();
function cdPeople(cd: CdRow): Set<number> { let s = cdPeopleSets.get(cd.k); if (!s) cdPeopleSets.set(cd.k, (s = new Set(cd.p))); return s; }
const areaKey = () => (S.gs ? `${S.gs}|${S.gc}|${S.gd}|${LP.has(S.gs) ? 1 : 0}` : "");
function areaShort(): string {
  if (S.gd) return geoName();
  if (S.gc) return (countyName(S.gc) ?? S.gc).replace(/ County$/, " Co.");
  return STATE_BY_K.get(S.gs)?.a ?? S.gs;
}
let AREA_CI: [string, number] = ["", -1];
/** locations of a Dex row inside the current US Geo filter; null = no filter / no lp data (then the row shows its total) */
function inAreaN(id: string): number | null {
  if (!S.gs || S.gs.startsWith("ca-")) return null;
  const lp = LP.get(S.gs); if (!lp) return null;
  const i = lp.by.get(id); if (i === undefined) return 0;
  if (!S.gc && !S.gd) return lp.n[i];
  let n = 0;
  const a = lp.off[i], e = a + lp.n[i];
  if (S.gd) { const dn = +S.gd.slice(2); for (let j = a; j < e; j++) if (lp.d[j] === dn) n++; }
  else { if (AREA_CI[0] !== S.gc) AREA_CI = [S.gc, lp.cl.indexOf(S.gc)]; const ci = AREA_CI[1]; for (let j = a; j < e; j++) if (lp.c[j] === ci) n++; }
  return n;
}

// ------------------------------------------------------------------ map
// udx.037: Leaflet (JS + CSS) is not in index.html any more. It loads on the first frame after the first list render,
// so the usable list never waits for it; the map then draws the current state (home, geo filter or a deep-linked
// profile) and body[data-map="1"] marks the map as ready. Before that, map work is skipped and replayed on load.
let map: any = null, ptsRenderer: any = null, lPts: any = null;
let MAP_P: Promise<any> | null = null;
function loadAsset(tag: "script" | "link", url: string): Promise<void> {
  // dex070 (udx151): index.html may have started this asset already, once the boot fetches answered (window.__udxLib)
  const pre = (window as any).__udxLib?.[url]; if (pre) return pre;
  return new Promise((res, rej) => {
    const el: any = document.createElement(tag);
    el.onload = () => res(); el.onerror = () => rej(new Error("could not load " + url));
    if (tag === "link") { el.rel = "stylesheet"; el.href = url; document.head.insertBefore(el, document.head.querySelector('link[href="/app.css"]')); } // keep app.css after leaflet.css
    else { el.src = url; document.head.appendChild(el); }
  });
}
// udx.048: map start is split into tasks under 50 ms. Leaflet's script evaluation and its load event share one task, so
// the map is created in the next task, then (after boot) the home fit, the first draw and data-map each get their own.
// scheduler.yield() where the engine has it (Chromium), else a 0 ms timeout (WebKit).
const yieldTask = (): Promise<void> => { const sc = (globalThis as any).scheduler; return sc?.yield ? sc.yield() : new Promise((r) => setTimeout(r, 0)); };
function ensureMap(): Promise<any> {
  return (MAP_P ??= Promise.all([loadAsset("link", "/lib/leaflet.css"), loadAsset("script", "/lib/leaflet.js"), loadAsset("script", "/listpts.js")]).then(yieldTask).then(() => {
    const m = L.map("map", { zoomControl: false, preferCanvas: false, worldCopyJump: false, attributionControl: true, minZoom: 2 }).setView([39.5, -97], 4);
    // udx.062: Leaflet 1.9.4 getCenter() returns the cached _lastCenter whenever the map pane sits at exactly (0,0).
    // _move() sets that cache at the end of an animated zoom while the pane can be offset (after a pan), so panning
    // back to pane (0,0) made getCenter() return a stale centre: the tile layers' moveend update then picked the
    // wrong tile range and a column at the map edge never loaded (blank strip). Keep the cache only when it was set
    // at pane (0,0), where it is exact; otherwise getCenter() uses the live pixel view as Leaflet does after a pan.
    const move0 = m._move;
    m._move = function (this: any, ...a: any[]) { const r = move0.apply(this, a); const pp = this._getMapPanePos(); if (pp.x || pp.y) this._lastCenter = null; return r; };
    m.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
    m.attributionControl.addAttribution("Boundaries: U.S. Census Bureau TIGER/Line");
    ptsRenderer = L.canvas({ padding: 0.3 });
    map = m; (window as any).__map = map; // read-only hook for QA (bounds checks)
    return map;
  }));
}
let mapStarted = false, booted = false;
/** udx.037: called on the first frame after first paint (boot), so the Leaflet fetch overlaps the snapshot fetch but never
 * blocks first paint. If the map is ready before the first render, render() draws it; otherwise the draw (and the home
 * fit) is replayed here once boot is done. */
function startMap() {
  if (mapStarted) return;
  mapStarted = true;
  ensureMap().then(async () => {
    if (!booted) return; // boot() draws and fits once its first render is done
    // udx.048: one step per task. The home fit runs before the first draw (same final view and the same layers as
    // draw-then-fit), so the tile layers are added at the view they keep (no tile grid for the z4 start view).
    await yieldTask();
    if (!S.open) fitGeo();
    await yieldTask();
    lastDrawn = ""; await drawMap();
    document.body.dataset.map = "1";
  }).catch((e) => { console.error(e); mapStarted = false; MAP_P = null; });
}
const SEAM = { color: "#fff", weight: 1, opacity: 1 };
let lStates: any = null, lCounties: any = null, lOutline: any = null, lProfile: any = null, lPoints: any = null;
let tStates: PMTiles, tCounties: PMTiles;
// udx.018: Canadian tile layers (PT base, CDs of the picked PT) are on the map only in a Canadian context, so the US home
// view fetches no extra tiles. Highlights and outlines filter Geo's PMTiles by the unit's id (no GeoJSON download).
let lCaPt: any = null, lCaCd: any = null, lProfileTiles: any[] = [];
let lWorld: any = null; // udx.019: all countries (light), only while a non-US country profile is open
const WORLD_ATTR = 'World: U.S. Department of State LSIB / World Polygons 11.4 (public domain)';
const TILE_SRC = new Map<string, PMTiles>();
const CA_ATTR = 'Canada: adapted from <a href="https://www.statcan.gc.ca/en/reference/licence" target="_blank" rel="noopener">Statistics Canada</a> 2021 Census Boundary Files; Elections Canada 2023 (<a href="https://open.canada.ca/en/open-government-licence-canada" target="_blank" rel="noopener">OGL-Canada</a>)';
/** "ca/pt", "ca/cd", "ca/fed", "ca/csd/ca-on" -> [PMTiles, native max zoom] */
function tileSrc(key: string): [PMTiles, number] {
  const [ns, ...path] = key.split("/");
  let rel: any = M[ns]?.tiles, mz: any = M[ns]?.maxzoom;
  for (const p of path) { rel = rel?.[p]; mz = typeof mz === "object" ? mz?.[p] : mz; }
  if (!TILE_SRC.has(rel)) TILE_SRC.set(rel, new PMTiles(BASE + rel));
  return [TILE_SRC.get(rel)!, Number(mz) || 10];
}
function idLayer(key: string, id: string, st: (p: Record<string, string>) => any, z: number) {
  const [src, mz] = tileSrc(key);
  return vectorLayer(src, mz, (p) => (p.id === id ? st(p) : null), { zIndex: z });
}
let styleKey = "";
// udx.064: map filter menu modelled on v3 PR #664 (FM1). Boundaries is the default and sits darkened in the right slot
// (#bLyr); the other filters (Districts, Locations) open in a row to its left (#lyrRow). Clicking the main button while
// the row is open with Boundaries selected turns boundaries off (fills stay, seams/outlines/towns are not drawn).
// Not in the URL (as in v3): a filter is a view choice, not a place. Ultredex has no vote layers.
type FmK = "boundaries" | "districts" | "locations";
const FM: { cur: FmK; on: boolean } = { cur: "boundaries", on: true };
const fmLines = () => FM.cur === "boundaries" && FM.on; // outlines, county seams, towns
const fmSeams = () => fmLines() || FM.cur === "districts"; // state seams stay as context under districts
const fmSig = () => `${FM.cur}:${FM.on ? 1 : 0}`;
let lFm: any = null, fmTok = 0, FM_FC: any = null;
const TOWNS = new Map<string, any>();
let CC_SKIP: Set<string> | undefined; // udx.065b: manifest cc.x
async function drawFmExtras() {
  const tok = ++fmTok;
  if (lFm) { map.removeLayer(lFm); lFm = null; FM_FC = null; }
  if (S.open || !S.gs || S.gs.startsWith("ca-") || !STATE_BY_K.has(S.gs)) return;
  if (FM.cur === "districts") {
    const rel = M.geo[`us-cd-119/${S.gs}`]; if (!rel) return;
    const fc = await getJSON(rel).catch(() => null);
    await yieldTask();
    if (tok !== fmTok || !fc) return;
    FM_FC = fc;
    lFm = L.geoJSON(fc, { fm1: true, interactive: false, style: (f: any) => ({ color: "#111", weight: f.properties.k === S.gd ? 3 : 1.25, opacity: 1, fill: false }) }).addTo(map);
  } else if (fmLines() && /^\d{5}$/.test(S.gc)) { // towns and townships (Census county subdivisions) of the picked county
    // udx.065b (UDX-027): the export layer writes one small file per county (tools/split_cousub_county.mjs, manifest cc), so the
    // overlay no longer fetches and parses the whole state file (PA: 732 KB gz, 3.4 MB JSON) before data-map. Counties in
    // cc.x (one subdivision with the county's own outline, e.g. Philadelphia) draw no towns layer: the outline is already there.
    // Without a cc block (older snapshot) the old state-file path runs. Same features, same order either way.
    const cc = M.cc as { b: string; x: string } | undefined;
    if (cc && (CC_SKIP ??= new Set(cc.x.split(" "))).has(S.gc)) return;
    const rel = cc ? `${cc.b}${S.gc}.json.gz` : M.geo[`us-cousub-2024/${S.gs}`]; if (!rel) return;
    let fc = TOWNS.get(S.gc);
    if (!fc) {
      if (cc) { fc = await getJSON(rel).catch(() => null); if (!fc) return; }
      else { const all = await getJSON(rel).catch(() => null); if (!all) return; await yieldTask(); fc = { type: "FeatureCollection", features: all.features.filter((f: any) => String(f.properties.k).startsWith(S.gc)) }; }
      TOWNS.set(S.gc, fc);
    }
    await yieldTask(); // udx.064c: L.geoJSON build + SVG draw apart from the JSON parse/filter
    if (tok !== fmTok) return;
    FM_FC = fc;
    lFm = L.geoJSON(fc, { fm1: true, interactive: false, style: { color: "#57534e", weight: 0.8, opacity: 0.9, fill: false } }).addTo(map);
  }
}
/** udx.064: point in a GeoJSON (Multi)Polygon, even-odd over all rings */
function inGeom(g: any, x: number, y: number): boolean {
  const polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
  let inside = false;
  for (const poly of polys) for (const ring of poly) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const FM_GLYPH: Record<FmK, string> = {
  boundaries: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h7v6h9v10H9v-6H4z"/><circle cx="14" cy="15" r="1.6"/></svg>',
  districts: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v14H4z"/><path d="M11 5v6l-7 3M11 11l5 8M11 11h9"/></svg>',
  locations: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6-5.6-6-10.5a6 6 0 0 1 12 0C18 15.4 12 21 12 21z"/><circle cx="12" cy="10.5" r="2"/></svg>',
};
const FM_LABEL: Record<FmK, string> = { boundaries: "Boundaries", districts: "Districts", locations: "Locations" };
function fmPaint() {
  const host = $("bLyr"), row = $("lyrRow");
  if (host.dataset.fm !== FM.cur) { host.innerHTML = FM_GLYPH[FM.cur]; host.dataset.fm = FM.cur; }
  const lab = FM_LABEL[FM.cur] + (FM.cur === "boundaries" && !FM.on ? " (off)" : FM.cur === "districts" && !S.gs ? " (pick a state)" : "");
  host.setAttribute("aria-label", FM_LABEL[FM.cur]); host.title = lab;
  host.classList.toggle("on", FM.cur !== "boundaries" || FM.on);
  host.setAttribute("aria-expanded", String(!row.hidden));
  row.querySelectorAll<HTMLElement>(".lbtn").forEach((b) => { b.hidden = b.dataset.k === FM.cur; });
  document.body.dataset.fm = fmSig();
}
function fmApply() {
  fmPaint();
  if (!map) return;
  lastDrawn = ""; styleKey = ""; drawMap();
}
function fmInit() {
  const row = $("lyrRow");
  row.innerHTML = (Object.keys(FM_GLYPH) as FmK[]).map((k) => `<button type="button" class="rbtn lbtn" data-k="${k}" aria-label="${FM_LABEL[k]}" title="${FM_LABEL[k]}">${FM_GLYPH[k]}</button>`).join("");
  $("bLyr").addEventListener("click", () => {
    if (!row.hidden && FM.cur === "boundaries") FM.on = !FM.on; // v3 FM1: main button with the row open toggles Boundaries
    const toggled = !row.hidden;
    row.hidden = !row.hidden;
    if (toggled) fmApply(); else fmPaint();
  });
  row.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest(".lbtn") as HTMLElement | null; if (!b) return;
    FM.cur = b.dataset.k as FmK; FM.on = true; row.hidden = true; fmApply();
  });
  (window as any).__fm1 = { get current() { return FM.cur; }, get boundariesOn() { return FM.cur === "boundaries" && FM.on; }, get mode() { return FM.cur === "boundaries" ? (FM.on ? "boundaries" : "off") : FM.cur; },
    report: () => ({ current: FM.cur, mode: FM.cur === "boundaries" ? (FM.on ? "boundaries" : "off") : FM.cur, main: $("bLyr").getAttribute("aria-label"), mainOn: $("bLyr").classList.contains("on"), open: !row.hidden,
      expanded: [...row.querySelectorAll<HTMLElement>(".lbtn")].filter((b) => !b.hidden).map((b) => b.getAttribute("aria-label")), extras: FM_FC ? FM_FC.features.length : 0, outline: !!lOutline }) };
  fmPaint();
}

function padOpts() {
  if ($("panel").classList.contains("closed")) return { paddingTopLeft: [16, 180], paddingBottomRight: [70, 70] };
  if (isDesktop()) return { paddingTopLeft: [Math.min(440, window.innerWidth * 0.4) + 28, 180], paddingBottomRight: [70, 70] };
  return { paddingTopLeft: [16, 176], paddingBottomRight: [64, sheetPx() + 70] };
}
function sheetPx() { return $("panel").getBoundingClientRect().height || window.innerHeight * 0.52; }
function fitBbox(b: number[] | null | undefined, maxZoom = 11, snap = 1) {
  if (!b || !map) return; // udx.037: before Leaflet loads; startMap() fits once the map exists
  // udx.020: the exporter writes bboxes that cross 180 continuously (Alaska -187.7..-130, Russia 19.6..191.0; see
  // manifest bbox_fixes). Safety net for any RFC 7946 west>east box: carry the east edge past 180, keep the centre in range.
  let [w, s, e, n] = b;
  if (w > e) { e += 360; if ((w + e) / 2 > 180) { w -= 360; e -= 360; } }
  // udx.043 (UDX-021): profiles fit at a quarter-zoom snap. With whole zooms a wide, short box (US Minor Outlying Islands,
  // 118 x 29 degrees) at 1024 px lost almost a full zoom step (z2: the free strip right of the panel shows ~181 degrees,
  // the map ~360); the snap only applies to this one fit, so later wheel/button zooms still land on whole levels.
  const prev = map.options.zoomSnap;
  map.options.zoomSnap = snap;
  const pad = padOpts();
  (window as any).__fitPad = pad; // read-only hook for QA: the padding of the last fit (udx.043)
  try { map.fitBounds([[s, w], [n, e]], { ...pad, maxZoom, animate: false }); } finally { map.options.zoomSnap = prev; }
}
function fitGeo() {
  if (S.gd) fitBbox(CD_BY_K.get(S.gd)?.b);
  else if (S.gc) fitBbox(COUNTY_BY_K.get(S.gc)?.b ?? STATE_BY_K.get(S.gs)?.b); // udx.063: state box if the counties part failed
  else if (S.gs) fitBbox(STATE_BY_K.get(S.gs)?.b);
  else fitBbox(GI.nation.bbox, 5);
}
// National map: Geo's PMTiles (states always; counties of the selected state). Thin white seams.
function ensureTiles() {
  if (lStates) return;
  tStates ??= new PMTiles(BASE + M.tiles.states); // dex075: boot() may have made (and warmed) them already
  tCounties ??= new PMTiles(BASE + M.tiles.counties);
  lStates = vectorLayer(tStates, 10, (p) => ({ fill: S.open ? "#d6d3d1" : p.id === `state:${S.gs}` ? "#e7e5e4" : "#c4bfb9", stroke: S.open || fmSeams() ? "#fff" : undefined, weight: 1 }), { zIndex: 1 }).addTo(map); // udx.064: no seams with Boundaries off
  lCounties = vectorLayer(tCounties, 10, (p) => {
    if (S.open || !S.gs || !String(p.id).startsWith(`county:${S.gs}`)) return null;
    return { fill: p.id === `county:${S.gc}` ? "#d6d3d1" : "#b5b0aa", stroke: fmLines() ? "#fff" : undefined, weight: 1 };
  }, { zIndex: 2, over: () => (stateOutlineInCounties() && fmLines() ? { src: tStates, maxNative: 10, style: (p: any) => (p.id === `state:${S.gs}` ? { stroke: "#111", weight: 2.5 } : null) } : null) });
  // udx.038: added by restyleTiles() only while a US state is picked (see needCounties).
  // udx.057 (pan/zoom long tasks): the picked state's outline (udx.055: from the states PMTiles) is stroked into these
  // county tiles after the county fills, not drawn as a third tile layer (12+ more tile canvases per zoom to commit).
  map.on("mousemove", (e: any) => { // udx.065d: sticky tooltip over a tile-drawn state area
    if (!PST) return;
    const tok = ++pstTok, ll = e.latlng;
    pstAt(ll).then((i) => {
      if (tok !== pstTok || !PST) return;
      if (i < 0) { if (pstTip) map.closeTooltip(pstTip); return; }
      pstTip ??= L.tooltip({ sticky: true, direction: "auto" });
      pstTip.setContent(areaName(PST.areas[i])).setLatLng(ll);
      if (!map.hasLayer(pstTip)) map.openTooltip(pstTip);
    });
  });
  map.on("mouseout", () => { pstTok++; if (pstTip) map.closeTooltip(pstTip); });
  map.on("click", async (e: any) => {
    if (ptsClick(e)) return; // udx.055: a drawn location or state bubble first
    if (S.open) { // udx.065d: click on a tile-drawn state area selects it (as the GeoJSON layer's click did)
      if (PST) { const i = await pstAt(e.latlng); if (i >= 0 && S.open) { S.area = i; commit(); } }
      return;
    }
    if (lCaPt && map.hasLayer(lCaPt)) { // udx.018: Canadian CD of the picked PT, else a PT
      if (isCaPt(S.gs)) {
        const c = await lCaCd.featureAt(map, e.latlng, (p: any) => p.parent_id === `subdiv:${S.gs}`);
        if (c) { pickGeo(String(c.id)); return; }
      }
      const pt = await lCaPt.featureAt(map, e.latlng, () => true);
      if (pt) { pickGeo(String(pt.id).slice(7)); return; }
    }
    if (FM.cur === "districts" && FM_FC && !S.gs.startsWith("ca-")) { // udx.064: a click in a drawn district picks it
      const f = FM_FC.features.find((f: any) => inGeom(f.geometry, e.latlng.lng, e.latlng.lat));
      if (f) { pickGeo(`cd:${f.properties.k}`); return; }
    }
    if (S.gs && !S.gs.startsWith("ca-") && !S.gd && map.hasLayer(lCounties)) {
      const c = await lCounties.featureAt(map, e.latlng, (p: any) => String(p.id).startsWith(`county:${S.gs}`));
      if (c) { pickGeo(String(c.id).slice(7)); return; }
    }
    const st = await lStates.featureAt(map, e.latlng, () => true);
    if (st && STATE_BY_K.has(String(st.id).slice(6)) && !(S.gd && String(st.id).slice(6) === S.gs)) pickGeo(String(st.id).slice(6)); // udx.055: a click inside the district's state keeps the district
  });
}
// udx.038: the county layer only draws counties of the picked US state with no profile open (its style returns null
// otherwise, at every zoom), so it is on the map only then. The home/national view requests no county tiles (udx.027
// audit: 421.9 KB). Tiles stay cached in the PMTiles reader, so removing/re-adding the layer refetches nothing.
function needCounties() { return !S.open && !!S.gs && !S.gs.startsWith("ca-") && STATE_BY_K.has(S.gs) && FM.cur !== "districts"; } // udx.064: districts replace county fills
/** udx.057: the county layer also strokes the picked state's outline (a US state, no county/district picked). */
function stateOutlineInCounties() { return needCounties() && !S.gc && !S.gd; }
function restyleTiles() {
  ensureTiles();
  const cn = needCounties(), cOn = map.hasLayer(lCounties);
  if (cn && !cOn) lCounties.addTo(map); else if (!cn && cOn) map.removeLayer(lCounties);
  const ca = needCa() && !!CA;
  const wo = needWorld();
  if (wo && !lWorld) lWorld = vectorLayer(tileSrc("world/countries")[0], tileSrc("world/countries")[1], () => ({ fill: "#e7e5e4", stroke: "#fff", weight: 1 }), { zIndex: 0 });
  if (lWorld) {
    const on = map.hasLayer(lWorld);
    if (wo && !on) { lWorld.addTo(map); map.attributionControl.addAttribution(WORLD_ATTR); }
    else if (!wo && on) { map.removeLayer(lWorld); map.attributionControl.removeAttribution(WORLD_ATTR); }
  }
  const k = `${!!S.open}|${S.gs}|${S.gc}|${ca}|${stateOutlineInCounties()}|${fmSig()}`; // udx.057: + the outline drawn in county tiles
  if (k === styleKey) return;
  const old = styleKey.split("|");
  styleKey = k;
  if (old[0] !== String(!!S.open) || old[1] !== S.gs || old[5] !== fmSig()) lStates.redraw();
  if (cn && cOn) lCounties.redraw();
  if (ca && !lCaPt) {
    lCaPt = vectorLayer(tileSrc("ca/pt")[0], tileSrc("ca/pt")[1], (p) => ({ fill: S.open ? "#d6d3d1" : p.id === `subdiv:${S.gs}` ? "#e7e5e4" : "#c4bfb9", stroke: "#fff", weight: 1 }), { zIndex: 1 });
    lCaCd = vectorLayer(tileSrc("ca/cd")[0], tileSrc("ca/cd")[1], (p) => {
      if (S.open || !isCaPt(S.gs) || p.parent_id !== `subdiv:${S.gs}`) return null;
      return { fill: p.id === S.gc ? "#d6d3d1" : "#b5b0aa", stroke: "#fff", weight: 1 };
    }, { zIndex: 2 });
  }
  if (lCaPt) {
    const on = map.hasLayer(lCaPt);
    if (ca && !on) { lCaPt.addTo(map); lCaCd.addTo(map); map.attributionControl.addAttribution(CA_ATTR); }
    else if (!ca && on) { map.removeLayer(lCaPt); map.removeLayer(lCaCd); map.attributionControl.removeAttribution(CA_ATTR); }
    else if (ca) { if (old[0] !== String(!!S.open) || old[1] !== S.gs) lCaPt.redraw(); lCaCd.redraw(); }
  }
}
function clearProfileTiles() { for (const l of lProfileTiles) map.removeLayer(l); lProfileTiles = []; PST = null; if (pstTip) { map.closeTooltip(pstTip); } }
// udx.065d (app-fix38 plan P1): us-state-2024 profile areas are drawn from the states PMTiles home already uses (tStates),
// like the Canadian areas, so country:us, state and DC profiles no longer fetch the 417 KB national state GeoJSON.
// PST maps "state:KK" -> area index for the tooltip and click hit test (the vector layer's featureAt).
let PST: { layer: any; idx: Map<string, number>; areas: any[] } | null = null, pstTip: any = null, pstTok = 0;
async function pstAt(latlng: any): Promise<number> {
  const P = PST; if (!P) return -1;
  const f = await P.layer.featureAt(map, latlng, (q: any) => P.idx.has(String(q.id)));
  return f && PST === P ? P.idx.get(String(f.id))! : -1;
}
async function featureFor(file: string | undefined, key: string): Promise<any | null> {
  if (!file || !M.geo[file]) return null;
  const fc = await getJSON(M.geo[file]);
  return fc.features.find((f: any) => f.properties.k === key) ?? null;
}

async function drawHome() {
  await drawHomeBase();
  if (lOutline && !fmLines() && !(FM.cur === "districts" && S.gd)) { map.removeLayer(lOutline); lOutline = null; } // udx.064: Boundaries off / Locations
  await yieldTask(); // udx.064c: county towns/districts overlay in its own task (WebKit udx.048 frame gap)
  await drawFmExtras();
}
async function drawHomeBase() {
  if (lProfile) { map.removeLayer(lProfile); lProfile = null; }
  if (lPoints) { map.removeLayer(lPoints); lPoints = null; }
  if (ptsMode === "profile") { ensurePts().setPoints(null); ptsMode = ""; ptsSig = ""; }
  clearProfileTiles();
  restyleTiles();
  if (S.gs.startsWith("ca-")) { // udx.018: outline from the PT / CD tiles
    if (lOutline) { map.removeLayer(lOutline); lOutline = null; }
    lOutline = idLayer(S.gc ? "ca/cd" : "ca/pt", S.gc || `subdiv:${S.gs}`, () => ({ stroke: "#111", weight: 2.5 }), 3).addTo(map);
    return;
  }
  // udx.055 (speed audit fix B): a state outline comes from the states PMTiles already on screen (no us.json.gz download)
  if (S.gs && !S.gc && !S.gd) {
    if (lOutline) { map.removeLayer(lOutline); lOutline = null; }
    const id = `state:${S.gs}`;
    if (!stateOutlineInCounties()) lOutline = vectorLayer(tStates, 10, (p) => (p.id === id ? { stroke: "#111", weight: 2.5 } : null), { zIndex: 3 }).addTo(map); // udx.057: else in the county tiles
    return;
  }
  // Outline only when something with a boundary is selected (udx.055: a district's from its state's small cd119 file).
  const want = S.gd ? `d:${S.gd}` : S.gc ? `c:${S.gc}` : "";
  const f = S.gd ? await featureFor(`us-cd-119/${S.gs}`, S.gd) : S.gc ? await featureFor(`us-county-2024/${S.gs}`, S.gc) : null;
  const now = S.gd ? `d:${S.gd}` : S.gc ? `c:${S.gc}` : "";
  if (want !== now || S.open) return;
  if (lOutline) { map.removeLayer(lOutline); lOutline = null; }
  if (f) lOutline = L.geoJSON(f, { interactive: false, style: { color: "#111", weight: 2.5, fill: false } }).addTo(map);
}

// ------------------------------------------------------------------ udx.055 results on the map (list <-> map sync)
// The map draws the locations of the rows the list holds (all pages, not only the rendered ones), inside the Geo filter:
// a US state, county or district -> every location there (lp/ per-state file); the nation -> one bubble per state with
// the listed rows' location count (click = pick that state). Each row's sub-line shows the same in-area count, so the
// points on the map always add up to the list (body[data-pts], window.__mapPts). Hovering a row draws its locations in
// blue; clicking a location highlights and scrolls to its row and opens a popup (name -> profile).
let ptsMode: "" | "points" | "bubbles" | "profile" = "", ptsSig = "", ptsQ = "", ptsTok = 0, HL_ROW = -1;
let PTS_INFO: any = { mode: "none", total: 0, rows: 0, outside: 0 };
let PROF_LAB: { id: string; name: string; lab: string[] } | null = null;
let PTS_G: number[] = []; // home points mode: g (row index in listRows) per drawn location, for popups
function ensurePts() {
  if (!lPts) {
    lPts = (window as any).UdxPts.makePtsLayer(); (window as any).__pts = lPts;
    lPts.onDraw = () => { const el = document.getElementById("ptsNote"); if (el) el.textContent = ptsNoteText(); };
    lPts.addTo(map);
    let mmRaf = 0;
    map.on("mousemove", (e: any) => { cancelAnimationFrame(mmRaf); mmRaf = requestAnimationFrame(() => { const h = lPts.hit(e.containerPoint.x, e.containerPoint.y); map.getContainer().style.cursor = h ? "pointer" : ""; }); });
    map.getContainer().addEventListener("click", (e: MouseEvent) => { const a = (e.target as HTMLElement).closest?.(".leaflet-popup [data-open]") as HTMLElement | null; if (a) { e.preventDefault(); map.closePopup(); openProfile(a.dataset.open!); } });
  }
  return lPts;
}
/** udx.058: the points were built from the head page only (the full Dex index is still loading), so their count is not the list's */
const ptsPartial = () => S.view === "dex" && !FULL_DONE && listRows.length < nRows();
function ptsNoteText(): string {
  const i = PTS_INFO; if (S.view !== "dex" || i.mode === "none") return "";
  if (i.partial) return ""; // udx.058: was "· no locations on the map" (or a head-page count) until the full index arrived
  if (!i.total) return "· no locations on the map";
  const v = lPts?.stat()?.inView ?? i.total; // udx.055: panning/zooming updates the in-view count (the list itself follows the Geo filter)
  return `· ${fmt(i.total)} location${i.total === 1 ? "" : "s"} on the map${i.mode === "bubbles" ? " (by state)" : ""}` + (i.mode === "points" && v < i.total ? `, ${fmt(v)} in view` : "") + (i.outside ? ` · ${fmt(i.outside)} outside the US states not drawn` : "");
}
function publishPts() {
  (window as any).__mapPts = { ...PTS_INFO, key: lastListKey, stat: lPts?.stat() ?? null };
  document.body.dataset.pts = String(PTS_INFO.total);
  document.body.dataset.ptsMode = PTS_INFO.mode;
  const el = document.getElementById("ptsNote"); if (el) el.textContent = ptsNoteText();
}
function syncPts() {
  if (!map || S.open) return;
  const sig = JSON.stringify([lastListKey, S.gs, S.gc, S.gd, LP.has(S.gs), !!NAT, !!CDS]);
  if (sig === ptsSig) return;
  ptsSig = sig;
  const tok = ++ptsTok, typing = S.q !== ptsQ; ptsQ = S.q;
  // after the list's frame is painted, in its own task (never on the keystroke's frame); while typing, 120 ms after the last key
  requestAnimationFrame(() => setTimeout(() => { if (tok === ptsTok && !S.open) buildPts(); }, typing ? 120 : 0));
}
function buildPts() {
  const lay = ensurePts(); ptsMode = "points"; HL_ROW = -1; PTS_G = [];
  const rows = listRows as Dex[];
  const none = () => { lay.setPoints(null); PTS_INFO = { mode: "none", total: 0, rows: 0, outside: 0 }; publishPts(); };
  if (S.view !== "dex" || S.gs.startsWith("ca-")) return none();
  if (S.gs) {
    if (!hasLp(S.gs)) { lay.setPoints(null); PTS_INFO = { mode: "points", total: 0, rows: 0, outside: 0 }; return publishPts(); }
    const lp = LP.get(S.gs);
    if (!lp) { loadLp(S.gs).then(() => { ptsSig = ""; syncPts(); }); return none(); }
    const dn = S.gd ? +S.gd.slice(2) : -9, ci = S.gc ? lp.cl.indexOf(S.gc) : -9;
    const pick: number[] = []; let nr = 0;
    for (let k = 0; k < rows.length; k++) {
      const r = rows[k]; if (!r.np) continue;
      const i = lp.by.get(r.i); if (i === undefined) continue;
      const before = pick.length;
      for (let j = lp.off[i], e = j + lp.n[i]; j < e; j++) {
        if (S.gd ? lp.d[j] !== dn : S.gc ? lp.c[j] !== ci : false) continue;
        pick.push(j); PTS_G.push(k);
      }
      if (pick.length > before) nr++;
    }
    const n = pick.length, wx = new Float64Array(n), wy = new Float64Array(n), g = Int32Array.from(PTS_G);
    for (let t = 0; t < n; t++) { wx[t] = lp.wx[pick[t]]; wy[t] = lp.wy[pick[t]]; }
    lay.setPoints({ wx, wy, g, n });
    PTS_INFO = { mode: "points", total: n, rows: nr, outside: 0, partial: ptsPartial() };
    return publishPts();
  }
  if (!NAT) { loadNat().then(() => { ptsSig = ""; syncPts(); }); return none(); }
  const per = new Float64Array(NAT.st.length); let out = 0, nr = 0;
  for (const r of rows) {
    if (!r.np) continue;
    const c = NAT.by.get(r.i); out += NAT.out[r.i] ?? 0;
    if (!c) continue; nr++;
    for (let t = 0; t < c.length; t += 2) per[c[t]] += c[t + 1];
  }
  const bub: Bubble[] = []; let tot = 0;
  NAT.st.forEach((st, i) => { const lpnt = NAT!.lp[i]; if (!per[i] || !lpnt) return; tot += per[i]; bub.push({ k: st, wx: mercX(lpnt[0]), wy: mercY(lpnt[1]), n: per[i] }); });
  ptsMode = "bubbles"; lay.setBubbles(bub);
  PTS_INFO = { mode: "bubbles", total: tot, rows: nr, outside: out, states: bub.length, partial: ptsPartial() };
  publishPts();
}
/** highlight row g (index in listRows) in the list and on the map; renders more pages when the row is not on screen yet */
function highlightRow(g: number, scroll: boolean) {
  HL_ROW = g; lPts?.highlight(g);
  const list = $("list");
  list.querySelector("li.hl")?.classList.remove("hl");
  if (g < 0) return;
  while (shown <= g && shown < listRows.length && g < 2400) renderMore();
  const li = list.children[g] as HTMLElement | undefined;
  if (li) { li.classList.add("hl"); if (scroll) li.scrollIntoView({ block: "nearest" }); }
}
// UDX-L06: the map is full-bleed under the fixed bars (and the phone sheet). Popup autoPan only
// sees the map div, so pad by the measured chrome or a point near the top opens behind the bars.
function popupPad(): { tl: [number, number]; br: [number, number] } {
  const mr = map.getContainer().getBoundingClientRect();
  const vis = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return null;
    const s = getComputedStyle(el);
    if (s.display === "none" || s.visibility === "hidden") return null;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1 ? r : null;
  };
  let top = 0, bottom = 0, left = 0, right = 0;
  for (const id of ["barSearch", "barGeo", "barTopic"]) { const r = vis(id); if (r) top = Math.max(top, r.bottom - mr.top); }
  const bot = vis("barBottom");
  if (bot) bottom = Math.max(bottom, mr.bottom - bot.top);
  if (!$("panel").classList.contains("closed")) {
    const pr = vis("panel");
    if (pr) { if (isDesktop()) left = Math.max(left, pr.right - mr.left); else bottom = Math.max(bottom, mr.bottom - pr.top); }
  }
  const rail = vis("rail");
  if (rail) right = Math.max(right, mr.right - rail.left);
  // 4px past the measured chrome so a 1px Leaflet round-off cannot tuck the popup under a bar.
  const gap = 4;
  return { tl: [Math.max(0, Math.round(left) + gap), Math.max(0, Math.round(top) + gap)], br: [Math.max(0, Math.round(right) + gap), Math.max(0, Math.round(bottom) + gap)] };
}
function openPopup(latlng: any, html: string) {
  const pad = popupPad();
  (window as any).__popupPad = pad;
  L.popup({ closeButton: false, offset: [0, -4], autoPan: true, autoPanPaddingTopLeft: pad.tl, autoPanPaddingBottomRight: pad.br }).setLatLng(latlng).setContent(html).openOn(map);
}
function ptsClick(e: any): boolean {
  if (!lPts) return false;
  const h = lPts.hit(e.containerPoint.x, e.containerPoint.y); if (!h) return false;
  if (h.k) { if (!S.open) pickGeo(h.k); return true; }
  const i = h.i as number;
  if (S.open) {
    if (!PROF_LAB || PROF_LAB.id !== S.open) return true;
    const lab = PROF_LAB.lab[i];
    openPopup(e.latlng, `<b>${esc(PROF_LAB.name)}</b>${lab ? `<br>${esc(lab)}` : ""}`);
    return true;
  }
  const g = PTS_G[i]; const r = listRows[g] as Dex | undefined; if (!r) return true;
  highlightRow(g, true);
  const here = inAreaN(r.i);
  openPopup(e.latlng, `<a class="lnk" data-open="${esc(r.i)}"><b>${esc(r.n)}</b></a><br><span class="muted">${here === null ? "" : `${fmt(here)} in ${esc(areaShort())} · `}${fmt(r.np)} location${r.np === 1 ? "" : "s"} in total</span>`);
  return true;
}

// ------------------------------------------------------------------ profiles
let P: any = null;
/** dex089: profiles of entries that only the global search lists (US school districts outside PA, non-US): px/ shards.
 *  A failed px/ or gx/index fetch returns null. getJSON throws on a 404, and an uncaught rejection leaves the profile on Loading. */
async function fromPx(i: string): Promise<any> {
  if (!M?.gx) return null;
  try { await loadGxIndex(); } catch { return null; }
  const px = GXI?.px; if (!px) return null;
  const key = (parseInt(sha1hex(i).slice(0, 3), 16) >> (12 - (M.gx.pxb ?? 10))).toString(16).padStart(3, "0");
  const rel = px[key]; if (!rel) return null;
  let raw: any;
  try { raw = await getJSON(rel); } catch { return null; }
  const p = raw?.[i] ?? null;
  if (p) { p.type ??= "org"; p.relations ??= []; p.aliases ??= []; p.map.areas ??= []; p.map.points ??= []; }
  return p;
}
async function loadProfile(id: string): Promise<any> {
  if (/^postal:/.test(id)) return postalProfile(id); // udx.054
  id = canonId(id);
  const fromShard = async (i: string) => { const rel = M.shards[sha1hex(i).slice(0, 2)]; return rel ? (await getJSON(rel))[i] ?? null : null; };
  // udx.018: Canadian ids are never in the Dex shards (the snapshot subset is U.S.), so skip the shard fetch
  const p = CA_ID.test(id) || lazyKeyOf(id) === "world" ? null : await fromShard(id);
  if (p) return p;
  // udx.009: places / county subdivisions outside the base snapshot come from the state's lazy file (udx.018: Canada's PT file)
  const lk = lazyKeyOf(id);
  if (!lk) return fromPx(id);
  await loadLazy(lk);
  const to = LAZY_ALIAS.get(id) ?? id;
  const r = LAZY_ROW.get(to);
  if (r) return synthProfile(r, id);
  return to !== id ? fromShard(to) : null;
}
const GOV_FS = new Set(["A", "B", "C", "G"]);
const FS_TEXT: Record<string, string> = { A: "active government", B: "partially consolidated government", C: "consolidated government", G: "subordinate government", E: "special-purpose government", F: "fictitious entity", I: "inactive", N: "nonfunctioning", S: "statistical" };
function govText(fs: string, plan: string): string {
  const what = plan === "us-place-2024" ? "place" : "county subdivision";
  return GOV_FS.has(fs)
    ? `Census functional status ${fs} (${FS_TEXT[fs] ?? fs}): counts as a government (A, B, C or G).`
    : `Census functional status ${fs} (${FS_TEXT[fs] ?? fs}): not a government; a ${fs === "S" ? "statistical" : "non-governmental"} ${what} (governments are A, B, C or G).`;
}
const CA_UID: Record<string, string> = { "ca-pt-2021": "pruid", "ca-cd-2021": "cduid", "ca-csd-2021": "csduid", "ca-fed-2023": "fednum" };
const CA_TILE: Record<string, string> = { "ca-pt-2021": "ca/pt", "ca-cd-2021": "ca/cd", "ca-fed-2023": "ca/fed" };
/** udx.018: profile of a Canadian unit, built only from its Geo index row and Geo's MANIFEST (sources, licence). */
function caProfile(r: Dex, asked: string): any {
  const pl = r.pl!, pt = r.lz!;
  const parent = pl === "ca-pt-2021" ? { id: "country:ca", name: "Canada", in_snapshot: !!M.lazy_muni?.world }
    : pl === "ca-csd-2021" ? { id: r.par!, name: LAZY_ROW.get(r.par!)?.n ?? r.par!, in_snapshot: LAZY_ROW.has(r.par!) }
    : { id: `subdiv:${pt}`, name: LAZY_ROW.get(`subdiv:${pt}`)?.n ?? pt, in_snapshot: true };
  const details: [string, string][] = [];
  if (pl === "ca-fed-2023") details.push(["Representation order", r.x!.replace(/ Representation Order$/, "")]);
  else if (r.x) details.push(["Type", r.ty ? `${r.x} (${r.ty})` : r.x]);
  if (r.ar != null) details.push(["Land area", `${r.ar.toLocaleString("en-US")} km² (Statistics Canada boundary file)`]);
  // udx.022 (UDX-014): the published StatCan string when it differs only in spacing (each extra space shown as ␣)
  if ((r as any).nr) details.push(["Name as published", `${(r as any).nr.replace(/\s{2,}|[\u00a0\t]/g, (m: string) => "␣".repeat(m.length))} (Statistics Canada spacing; shown here as one space)`]);
  const ids: Record<string, string> = { [CA_UID[pl] ?? "uid"]: r.g! };
  if (r.dg) ids.dguid = r.dg;
  return {
    id: r.i, type: "org", kind: r.k, kind_label: TOPIC_BY_SLUG.get(`${r.f}/${r.k}`)?.label ?? r.k, name: r.n, place: r.p,
    website: null, description: asked !== r.i ? `Opened from ${asked}.` : null, parent, relations: [], aliases: r.al,
    topics: [r.f, `${r.f}/${r.k}`], geo_id: r.i, ids, details, sources: M.ca.sources[pl] ?? [], licence: M.ca.licence[pl] ?? [],
    map: { bbox: r.b, n_points: 0, areas: [{ plan: pl, key: r.i, role: "primary", name: r.n, tile: CA_TILE[pl] ?? `ca/csd/${pt}`, bbox: r.b }] },
    lazy: true,
  };
}
/** udx.019: profile of a country/area, built only from its Geo world index row and Geo's MANIFEST (source, licence). */
const WORLD_KIND: Record<string, string> = { sovereign: "Country", dependency: "Dependency or area of special sovereignty", other: "Other area (ISO 3166-1)" };
function worldProfile(r: Dex, asked: string): any {
  const w = r.w ?? {};
  const ter = r.ter; // udx.030: US territory: parent country:us, ISO 3166-2 code and subdivision id from Geo
  const sv = ter ? { id: ter.par, name: GI.nation.name, in_snapshot: true } : w.sv ? { id: `country:${w.sv}`, name: w.sv === "us" ? GI.nation.name : LAZY_ROW.get(`country:${w.sv}`)?.n ?? w.sv.toUpperCase(), in_snapshot: true } : null;
  const details: [string, string][] = [];
  if (w.of) details.push(["Official name", w.of]);
  if (w.sh && w.sh !== r.n) details.push(["U.S. DoS short name", w.sh]);
  if (ter) details.push(["US territory", `ISO 3166-2 ${ter.iso} (outlying area of the United States), subdivision ${ter.sd}${ter.st ? `; Census TIGER state:${ter.st}` : "; not in Census TIGER/Line"}. Not part of the United States outline (50 states + DC).`]);
  details.push(["ISO 3166-1 status", WORLD_KIND[w.st] ?? w.st]);
  if (w.rec) details.push(["U.S. recognition (DoS)", w.rec]);
  if (r.ar != null) details.push(["Area", `${r.ar.toLocaleString("en-US")} km² (DoS World Polygons 11.4)`]);
  if (w.dp?.length) details.push(["Disputed areas drawn with it (DoS)", w.dp.join("; ")]);
  if (r.fb && r.b) details.push(["Map view", `Fitted to the main landmass; full extent (all territory) ${r.b.map((x) => x.toFixed(2)).join(", ")} (W, S, E, N)`]);
  const ids: Record<string, string> = { iso2: r.g!, iso3: w.a3, numeric: w.num };
  if (w.g2) ids.genc_2 = w.g2;
  if (w.g3) ids.genc_3 = w.g3;
  if (ter) { ids.iso3166_2 = ter.iso; ids.subdiv = ter.sd; if (ter.st) ids.tiger = `state:${ter.st}`; }
  const L = M.world.licence;
  return {
    id: r.i, type: "org", kind: "country", kind_label: ter ? "US territory" : WORLD_KIND[w.st] ?? "Country", name: r.n, place: "",
    website: null, description: asked !== r.i ? `Opened from ${asked}.` : null, parent: sv, relations: [], aliases: r.al.filter((a) => a !== w.a3),
    topics: [], geo_id: r.i, ids, details,
    sources: [{ name: M.world.row_source, url: M.world.source.url }],
    licence: [{ attribution: L.attribution, licence: L.licence, url: null }, { attribution: L.disclaimer, licence: "", url: null }],
    // udx.024: fit to the main landmass (fb) when the exporter set one; b is the full box with every territory
    map: { bbox: r.fb ?? r.b, full_bbox: r.b, n_points: 0, areas: [{ plan: M.world.plan, key: r.i, role: "primary", name: r.n, tile: "world/countries", bbox: r.fb ?? r.b }] },
    lazy: true,
  };
}
function synthProfile(r: Dex, asked: string): any {
  if (r.lz === "world") return worldProfile(r, asked);
  if (r.c === "ca") return caProfile(r, asked);
  const cty = (r.cty ?? []).map((c) => ({ id: "county:" + c, name: COUNTY_BY_K.get(c)?.n ?? c, in_snapshot: COUNTY_BY_K.has(c) }));
  const rels: any[] = cty.slice(1).map((c) => ({ ...c, rel: "partly_in" }));
  if (r.co) rels.push({ id: r.co, name: LAZY_ROW.get(r.co)?.n ?? r.co, rel: "coextensive_with", in_snapshot: true });
  const desc: string[] = []; // the government status itself is shown from census (Details: Government?)
  if (r.cs?.length) desc.push(`Also a county subdivision with the same extent: ${r.cs.join("; ")}.`);
  // dx means the national Dex has this id. The profile is still this census record.
  if (asked !== r.i) desc.push(`Opened from ${asked}.`);
  const st = r.lz!;
  const geoId = (r.pl === "us-place-2024" ? "muni:place:" : "muni:cousub:") + r.g;
  const tiger = r.pl === "us-place-2024" ? "PLACE" : "COUSUB";
  return {
    id: r.i, type: "org", kind: r.k, kind_label: TOPIC_BY_SLUG.get(`${r.f}/${r.k}`)?.label ?? r.k, name: r.n, place: r.p,
    website: null, description: desc.join(" ") || null, parent: cty[0] ?? null, relations: rels, aliases: r.al,
    topics: [r.f, `${r.f}/${r.k}`], geo_id: geoId, census: { funcstat: r.fs, government: GOV_FS.has(r.fs!), classfp: r.cf },
    ids: { geoid: r.g!, funcstat: r.fs!, classfp: r.cf!, ...(r.dx ? { dex: r.i } : {}) },
    sources: [{ name: `Geo layer 4: ${r.pl === "us-place-2024" ? "places" : "county subdivisions"} (Census TIGER/Line 2024)`, url: `https://www2.census.gov/geo/tiger/TIGER2024/${tiger}/tl_2024_${st}_${tiger.toLowerCase()}.zip` }],
    map: { bbox: r.b, n_points: 0, areas: [{ plan: r.pl, key: r.g, role: "primary", name: r.n, shape: `${r.pl}/${st}`, bbox: r.b }] },
    lazy: true,
  };
}
async function shapeFor(a: any): Promise<any | null> {
  if (!a.shape) return null;
  // udx.065c: a county subdivision's shape comes from its county's small town file (manifest cc, udx.065b; features
  // byte-identical to the state file's, tools/check_cousub_county.mjs) instead of the whole state file (PA: 732 KB gz).
  // Falls back to the state file when there is no cc block, the file fails, or the key is not in it.
  // dex243: cc.x counties have one coextensive subdivision and no county pack. Do not request that pack.
  const cc = M.cc as { b: string; x?: string } | undefined;
  if (cc && /^us-cousub-2024\//.test(a.shape) && /^\d{10}$/.test(String(a.key))) {
    const county = String(a.key).slice(0, 5);
    if (!(CC_SKIP ??= new Set((cc.x ?? "").split(" "))).has(county)) {
      const fc = await getJSON(`${cc.b}${county}.json.gz`).catch(() => null);
      const f = fc?.features?.find((x: any) => x.properties.k === a.key);
      if (f) return f;
    }
  }
  return featureFor(a.shape, a.key);
}
function featBbox(f: any): number[] | null {
  let b = [Infinity, Infinity, -Infinity, -Infinity];
  const walk = (c: any) => { if (typeof c[0] === "number") { b = [Math.min(b[0], c[0]), Math.min(b[1], c[1]), Math.max(b[2], c[0]), Math.max(b[3], c[1])]; } else c.forEach(walk); };
  walk(f.geometry.coordinates);
  return isFinite(b[0]) ? b : null;
}
async function profilePoints(p: any): Promise<[number, number, string][]> {
  if (p.map.points?.length) return p.map.points;
  if (!p.map.points_ref) return [];
  const j = await getJSON(p.map.points_ref);
  const out: [number, number, string][] = [];
  let x = 0, y = 0;
  for (let i = 0; i < j.n; i++) { x += j.dx[i]; y += j.dy[i]; out.push([x / j.scale, y / j.scale, ""]); }
  return out;
}
let profileBbox: number[] | null = null;
function activeAreaIdx(p: any): number {
  const areas = p.map.areas ?? [];
  if (S.area >= 0 && S.area < areas.length) return S.area;
  if (p.type === "person") return areas.findIndex((a: any) => a.shape || a.tile);
  const prim = areas.findIndex((a: any) => a.role === "primary" && (a.shape || a.tile));
  if (prim >= 0) return prim;
  return areas.length === 1 && (areas[0].shape || areas[0].tile) ? 0 : -1;
}
const PLAN_LABEL: Record<string, string> = { "us-state-2024": "State", "us-county-2024": "County", "us-place-2024": "Census place", "us-cousub-2024": "County subdivision", "us-school-unified-2024": "School district", "us-cd-119": "Congressional district (119th)", "us-cd-118": "Congressional district (118th)", "us-sldl-2024": "State house district", "us-sldu-2024": "State senate district", "nh-floterial-2024": "NH floterial district", "ca-pt-2021": "Province/territory (Canada)", "ca-cd-2021": "Census division (Canada)", "ca-csd-2021": "Census subdivision (Canada)", "ca-fed-2023": "Federal electoral district (Canada, 2023)", "world-lsib-11.4": "Country (DoS World Polygons 11.4)" };
const areaName = (a: any) => a.name ?? `${PLAN_LABEL[a.plan] ?? a.plan} ${a.key}`;
async function drawProfile(p: any) {
  restyleTiles();
  if (lOutline) { map.removeLayer(lOutline); lOutline = null; }
  if (lProfile) { map.removeLayer(lProfile); lProfile = null; }
  if (lPoints) { map.removeLayer(lPoints); lPoints = null; }
  ensurePts().setPoints(null); ptsMode = "profile"; ptsSig = ""; PROF_LAB = null;
  clearProfileTiles();
  if (p.postal) { await drawPostalProfile(p); return; } // udx.054
  const areas: any[] = p.map.areas ?? [];
  const act = activeAreaIdx(p);
  // People: show the active role's district only. Orgs: all areas filled, active one outlined.
  const show = p.type === "person" ? (act >= 0 ? [act] : []) : areas.map((_: any, i: number) => i);
  const feats: any[] = [];
  // udx.065d: us-state-2024 areas from the states PMTiles (header already read at home); GeoJSON only if the tiles fail
  const stTiles = show.some((i: number) => areas[i].plan === "us-state-2024" && STATE_BY_K.has(String(areas[i].key)))
    && (await tStates.header().then(() => true, () => false));
  if (S.open !== p.id) return;
  const stIdx = new Map<string, number>();
  if (stTiles) for (const i of show) { const a = areas[i]; if (a.plan === "us-state-2024" && STATE_BY_K.has(String(a.key)) && !stIdx.has(`state:${a.key}`)) stIdx.set(`state:${a.key}`, i); }
  const viaTiles = (i: number) => stIdx.get(`state:${areas[i].key}`) === i && areas[i].plan === "us-state-2024";
  // udx.065c: all shape files and the points file are requested at once (was one round trip after another per area)
  const ptsP = profilePoints(p).catch((e) => { console.warn("profile points:", e?.message ?? e); return [] as [number, number, string][]; });
  const got = await Promise.all(show.map((i: number) => (viaTiles(i) ? null : shapeFor(areas[i]))));
  show.forEach((i: number, j: number) => { const f = got[j]; if (f) feats.push({ ...f, properties: { ...f.properties, _i: i } }); });
  if (S.open !== p.id) return;
  const group = L.featureGroup();
  if (feats.length) {
    L.geoJSON(feats, { style: () => ({ ...SEAM, fillColor: "#1d4ed8", fillOpacity: 0.38 }),
      onEachFeature: (f: any, layer: any) => { layer.bindTooltip(f.properties.n ?? (areas[f.properties._i] ? areaName(areas[f.properties._i]) : ""), { sticky: true }); layer.on("click", () => { S.area = f.properties._i; commit(); }); } }).addTo(group);
    const sel = feats.filter((f) => f.properties._i === act);
    if (sel.length) L.geoJSON(sel, { interactive: false, style: { color: "#111", weight: 2.5, fill: false } }).addTo(group);
  }
  lProfile = group.addTo(map);
  // udx.018: tile-backed areas (Canada): fill the unit's polygons from Geo's PMTiles, active one outlined
  for (const i of show) {
    const a = areas[i]; if (!a.tile) continue;
    const on = i === act;
    lProfileTiles.push(idLayer(a.tile, a.key, () => ({ fill: "rgba(29,78,216,0.38)", stroke: on ? "#111" : "#fff", weight: on ? 2.5 : 1 }), 4).addTo(map));
  }
  if (stIdx.size) { // udx.065d: one layer for all state areas: fill + white seam, the active one stroked on top (opts.over)
    const actId = act >= 0 && viaTiles(act) ? `state:${areas[act].key}` : "";
    // With GeoJSON areas on top (e.g. DC: county, place, cousub fills in the overlay pane), the active outline goes in its own
    // tile layer in a pane just above the overlay pane, as the SVG outline was drawn above every fill; else it is stroked
    // into the fill tiles (opts.over, no extra tile canvases).
    const olSt = (q: any) => (q.id === actId ? { stroke: "#111", weight: 2.5 } : null), olOwn = !!actId && feats.length > 0;
    const lay = vectorLayer(tStates, 10, (q) => (stIdx.has(String(q.id)) ? { fill: "rgba(29,78,216,0.38)", stroke: "#fff", weight: 1 } : null),
      { zIndex: 4, over: () => (actId && !olOwn ? { src: tStates, maxNative: 10, style: olSt } : null) });
    lProfileTiles.push(lay.addTo(map));
    if (olOwn) {
      if (!map.getPane("udxProfOl")) { const pn = map.createPane("udxProfOl"); pn.style.zIndex = "401"; pn.style.pointerEvents = "none"; }
      lProfileTiles.push(vectorLayer(tStates, 10, olSt, { pane: "udxProfOl", zIndex: 1 }).addTo(map));
    }
    PST = { layer: lay, idx: stIdx, areas };
    (window as any).__pst = { n: stIdx.size, act: actId };
  } else (window as any).__pst = null;
  const pts = await ptsP;
  if (S.open !== p.id) return;
  if (pts.length) { // udx.055: one canvas layer (was one L.circleMarker per point: 7-Eleven froze the page for ~1.3 s)
    const n = pts.length, wx = new Float64Array(n), wy = new Float64Array(n);
    for (let i = 0; i < n; i++) { wx[i] = mercX(pts[i][0]); wy[i] = mercY(pts[i][1]); }
    PROF_LAB = { id: p.id, name: p.name, lab: pts.map((q) => q[2]) };
    ensurePts().setPoints({ wx, wy, g: new Int32Array(n), n });
  }
  // fit
  let b: number[] | null = null;
  const sel = feats.find((f) => f.properties._i === act);
  if (sel) b = featBbox(sel);
  else if (feats.length) { b = feats.map(featBbox).filter(Boolean).reduce((a: any, c: any) => [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[2], c[2]), Math.max(a[3], c[3])]); }
  if (!b && act >= 0 && areas[act].tile) b = areas[act].bbox;
  const stB = (i: number) => areas[i].bbox ?? STATE_BY_K.get(String(areas[i].key))?.b ?? null; // udx.065d: tile-drawn state areas
  if (!b && act >= 0 && viaTiles(act)) b = stB(act);
  if (!b && act < 0 && stIdx.size) { b = [...stIdx.values()].map(stB).filter(Boolean).concat(feats.map(featBbox).filter(Boolean)).reduce((a: any, c: any) => (a ? [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[2], c[2]), Math.max(a[3], c[3])] : c), null); }
  if (!b && pts.length) {
    const xs = pts.map((q) => q[0]).sort((a, c) => a - c), ys = pts.map((q) => q[1]).sort((a, c) => a - c);
    // Points bbox from the 2nd..98th percentile so a single far point doesn't zoom out to the world.
    const lo = Math.floor(pts.length * 0.02), hi = Math.max(lo, Math.ceil(pts.length * 0.98) - 1);
    b = pts.length > 50 ? [xs[lo], ys[lo], xs[hi], ys[hi]] : [xs[0], ys[0], xs[xs.length - 1], ys[ys.length - 1]];
  }
  if (p.id === "country:us") b = GI.nation.bbox; // udx.019: was nation:us (now an alias)
  // No boundary and no locations: fit the parent ("Part of") when that geometry is already known, otherwise leave the map.
  const bare = !(p.map.areas?.length) && !p.map.n_points && !b && p.map.bbox == null;
  if (bare) {
    const pb = await parentFitBbox(p);
    if (S.open !== p.id) return;
    if (pb) { profileBbox = pb; fitProfile(); }
  } else {
    profileBbox = b ?? p.map.bbox ?? GI.nation.bbox;
    fitProfile();
  }
}
/** Box for a profile's parent ("Part of"). Null means the parent has no geometry here, so the map stays put. */
async function parentFitBbox(p: any): Promise<number[] | null> {
  const par = p.parent;
  if (!par?.id || par.in_snapshot === false) return null;
  const id = String(par.id);
  let box: number[] | null = null;
  const st = /^state:(\d{2})$/.exec(id);
  const cty = /^county:(\d{5})$/.exec(id);
  const pt = /^subdiv:(ca-[a-z]{2})$/.exec(id);
  if (st) box = STATE_BY_K.get(st[1])?.b ?? null;
  else if (cty) box = COUNTY_BY_K.get(cty[1])?.b ?? null;
  else if (pt) box = STATE_BY_K.get(pt[1])?.b ?? null;
  else if (id === "country:us") box = GI?.nation?.bbox ?? null;
  else if (STATE_BY_K.has(id)) box = STATE_BY_K.get(id)?.b ?? null;
  else if (COUNTY_BY_K.has(id)) box = COUNTY_BY_K.get(id)?.b ?? null;
  else {
    const row = LAZY_ROW.get(id);
    if (row?.fb || row?.b) box = row.fb ?? row.b ?? null;
  }
  if (box) return box;
  try {
    const q = await loadProfile(id);
    if (!q || q.id === p.id) return null;
    if (q.map?.bbox) return q.map.bbox;
    const a = (q.map?.areas ?? []).find((x: any) => x?.bbox);
    return a?.bbox ?? null;
  } catch { return null; }
}
function fitProfile() {
  const b = profileBbox!;
  if (!b || !map) return;
  (window as any).__fit = b; // read-only hook for QA: the box the profile fits to (udx.024)
  if (b[0] === b[2] && b[1] === b[3]) map.setView([b[1], b[0]], 12, { animate: false });
  else fitBbox(b, 12, 0.25);
}

function link(id: string, name: string, inSnap: boolean): string {
  return inSnap ? `<a class="lnk" data-open="${esc(id)}">${esc(name)}</a>` : `${esc(name)} <span class="muted">(not in this snapshot)</span>`;
}
// Scheme ids the profile used to print raw. cog_pid6 is the US Census of Governments PID6
// (tools/load_v3.sql); the others are the remaining snake_case keys the same renderer shows.
const ID_LABEL: Record<string, string> = {
  cog_pid6: "Census of Governments ID",
  sec_ticker: "SEC ticker",
  fec_2: "FEC",
  fec_3: "FEC",
  genc_2: "GENC 2-letter code",
  genc_3: "GENC 3-letter code",
  iso3166_2: "ISO 3166-2",
};
function idLabel(k: string): string {
  return ID_LABEL[k] ?? k;
}
function idLink(k: string, v: string): string {
  const u: Record<string, string> = {
    wikidata: `https://www.wikidata.org/wiki/${v}`, bioguide: `https://bioguide.congress.gov/search/bio/${v}`,
    fec: `https://www.fec.gov/data/candidate/${v}/`, lei: `https://search.gleif.org/#/record/${v}`,
  };
  const kk = k.replace(/_\d+$/, ""); // udx.008: fec_2, fec_3 (split FEC cells) link like fec
  return u[k] ?? u[kk] ? `<a href="${esc(u[k] ?? u[kk])}" target="_blank" rel="noopener">${esc(v)}</a>` : esc(v);
}
function websiteHtml(p: any): string {
  if (p.website) return `<a href="${esc(p.website)}" target="_blank" rel="noopener">${esc(p.website.replace(/^https?:\/\//, "").replace(/\/$/, ""))}</a>`;
  if (p.website_unverified) return `<a href="${esc(p.website_unverified)}" target="_blank" rel="noopener">${esc(p.website_unverified.replace(/^https?:\/\//, ""))}</a> <span class="muted">(unverified)</span>`;
  return `<span class="muted">No website on file</span>`;
}
const LIC_LABEL: Record<string, string> = {
  pd: "Public domain", "public domain": "Public domain", "public-domain": "Public domain",
  "cc0-1.0": "CC0 1.0", cc0: "CC0 1.0",
  "cc-by-1.0": "CC BY 1.0", "cc-by-2.0": "CC BY 2.0", "cc-by-2.5": "CC BY 2.5", "cc-by-3.0": "CC BY 3.0", "cc-by-4.0": "CC BY 4.0",
  "cc-by-sa-1.0": "CC BY-SA 1.0", "cc-by-sa-2.0": "CC BY-SA 2.0", "cc-by-sa-2.5": "CC BY-SA 2.5",
  "cc-by-sa-3.0": "CC BY-SA 3.0", "cc-by-sa-4.0": "CC BY-SA 4.0",
  gfdl: "GFDL", "ogl-canada": "Open Government Licence — Canada",
};
function licenseLabel(raw: unknown): string {
  const s = String(raw ?? "").trim();
  if (!s) return "";
  const k = s.toLowerCase().replace(/_/g, "-");
  if (LIC_LABEL[k]) return LIC_LABEL[k];
  const m = /^cc-by(?:-sa)?-(\d+(?:\.\d+)?)$/.exec(k);
  if (m) return `CC BY${k.includes("-sa-") ? "-SA" : ""} ${m[1]}`;
  if (k.startsWith("cc0")) return "CC0 1.0";
  return s;
}
// Snapshot titles for an unexpanded v3 source_set are the internal id. The member list is not in the
// static files, so the visible label is the catalog they came from, never the hash.
function sourceLabel(s: { name?: string; id?: string }): string {
  const name = String(s?.name || s?.id || "").trim();
  if (/^v3 source_set [0-9a-f]{8}$/i.test(name) || /^v3set:[0-9a-f]{8}$/i.test(name)) return "Ultrevote v3 dataset";
  return name;
}
function creditHtml(th: any): string {
  // UDX-L03: no image credit unless an image URL is actually shown (a failed load removes .imgcred)
  if (!th || typeof th !== "object" || !thumbUrl(th.url)) return "";
  const lic = licenseLabel(th.license);
  const src = th.source_url ? ` · <a href="${esc(th.source_url)}" target="_blank" rel="noopener">source</a>` : "";
  return `<p class="credit imgcred">Image: ${esc([th.attribution, lic].filter(Boolean).join(", "))}${src}</p>`;
}
const OFFICE: Record<string, string> = { us_house: "U.S. House", us_senate: "U.S. Senate" };
function roleText(r: any): string {
  const seat = r.office === "us_house" ? `${r.state}-${r.district === "00" || r.district === "AL" ? "AL" : r.district}` : r.state;
  if (r.role === "office_term") {
    const yrs = `${(r.from ?? "").slice(0, 4)}–${r.current ? "present" : (r.to ?? "").slice(0, 4)}`;
    return `${OFFICE[r.office] ?? r.office} ${seat} · Member ${yrs}`;
  }
  return `${OFFICE[r.office] ?? r.office} ${seat} · Candidate ${r.cycle ?? ""}`;
}

const SAVED_KEY = "udx.saved.v1";
type SavedRow = { id: string; name: string; kind: string };
function readSaved(): SavedRow[] {
  try {
    const j = JSON.parse(localStorage.getItem(SAVED_KEY) || "[]");
    if (!Array.isArray(j)) return [];
    return j.filter((x) => x && typeof x.id === "string" && typeof x.name === "string").map((x) => ({ id: x.id, name: x.name, kind: String(x.kind || "") }));
  } catch { return []; }
}
function savedHas(id: string): boolean { return readSaved().some((x) => x.id === id); }
function toggleSaved(p: any) {
  const rows = readSaved().filter((x) => x.id !== p.id);
  if (!savedHas(p.id)) rows.unshift({ id: p.id, name: p.name || p.id, kind: p.kind_label || p.kind || (p.type === "person" ? "Person" : "") });
  localStorage.setItem(SAVED_KEY, JSON.stringify(rows.slice(0, 200)));
  const btn = document.getElementById("saveBtn");
  if (btn) { const on = savedHas(p.id); btn.textContent = on ? "Saved" : "Save"; btn.setAttribute("aria-pressed", on ? "true" : "false"); }
  if (TAB === "saved") renderSaved();
}
function renderSaved() {
  const el = document.getElementById("savedView"); if (!el) return;
  const rows = readSaved();
  el.innerHTML = rows.length
    ? `<div class="listhead">${fmt(rows.length)} saved</div><ol class="rows">${rows.map((r) => `<li class="click" data-id="${esc(r.id)}"><span>${esc(r.name)}</span><span class="r">${esc(r.kind)}</span></li>`).join("")}</ol>`
    : `<div class="psec"><h2>Saved</h2><p>No saved profiles yet. Open a profile and choose Save.</p></div>`;
}
function renderNews() {
  const el = document.getElementById("newsView"); if (!el) return;
  const items = Array.isArray(M?.news) ? M.news as { title?: string; url?: string; date?: string }[] : [];
  el.innerHTML = items.length
    ? `<div class="listhead">${fmt(items.length)} ${items.length === 1 ? "story" : "stories"}</div><ul class="rows">${items.map((n) => `<li>${n.url ? `<a href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.title || n.url)}</a>` : esc(n.title || "")}${n.date ? ` <span class="r">${esc(n.date)}</span>` : ""}</li>`).join("")}</ul>`
    : `<div class="psec"><h2>News</h2><p>No news in this snapshot.</p></div>`;
}
function showTab(tab: Tab) {
  TAB = tab;
  if (tab === "dir") {
    if (S.open) closeProfile();
    else schedule();
    return;
  }
  // dex094 (combined build): show Saved, News and the empty Profile in the click itself. render() runs a frame later and
  // first re-renders the 22,032-row list, so on the live data these panels read empty right after the tap (UDX-L15).
  const panel = tab === "saved" ? "saved" : tab === "news" ? "news" : !S.open ? "empty" : "";
  if (panel) {
    $("listView").hidden = true;
    $("profile").hidden = panel !== "empty";
    const savedEl = document.getElementById("savedView"); if (savedEl) savedEl.hidden = panel !== "saved";
    const newsEl = document.getElementById("newsView"); if (newsEl) newsEl.hidden = panel !== "news";
    if (panel === "saved") renderSaved();
    if (panel === "news") renderNews();
    if (panel === "empty") $("profile").innerHTML = `<div class="psec"><h2>Profile</h2><p>No profile is open. Choose a place or person from the Directory.</p></div>`;
  }
  schedule();
}
async function renderProfile() {
  const el = $("profile");
  let id = S.open;
  if (!P || P.id !== id) {
    el.innerHTML = `<div class="backrow"><button class="chip" id="back">‹ Back</button></div><div class="psec muted">Loading…</div>`;
    P = await loadProfile(id);
    if (S.open !== id) return;
    if (P && P.id !== id) { S.open = P.id; dropUrl(); histWrite(false, urlOf(S)); } // alias (e.g. muni:cousub: -> town:cousub:)
  }
  const p = P;
  if (!p) {
    el.innerHTML = `<div class="backrow"><button class="chip" id="back">‹ Back</button></div><div class="psec">Not in this snapshot: ${esc(id)}</div>`;
    return;
  }
  const person = p.type === "person";
  const act = activeAreaIdx(p);
  const areas: any[] = p.map.areas ?? [];
  const savedOn = savedHas(p.id);
  let h = `<div class="backrow"><button class="chip" id="back">‹ Back</button><button class="chip" id="saveBtn" aria-pressed="${savedOn ? "true" : "false"}">${savedOn ? "Saved" : "Save"}</button></div>`;
  h += `<div class="phead">${thumbHtml(typeof p.thumb === "object" ? p.thumb?.url : p.thumb, person)}<div><h1>${esc(p.name)}${person ? partyHtml(p.party) : ""}</h1>`;
  h += `<div class="kind">${person ? esc([p.party_label, "Federal (U.S. Congress)"].filter(Boolean).join(" · ")) : esc([p.kind_label, p.place].filter(Boolean).join(" · "))}</div>`;
  h += `<div>${websiteHtml(p)}</div></div></div>`;
  if (person) {
    const roles: any[] = p.roles ?? [];
    h += `<section class="psec"><h2>Offices and candidacies</h2><ul class="rows">`;
    h += roles.map((r) => {
      const ai = areas.findIndex((a) => a.plan === r.plan && a.key === r.key);
      const ap = r.approx_plan ? ` <span class="approx" title="Term predates the earliest district map in this snapshot; drawn on the 2016 lines">≈ lines</span>` : "";
      return `<li class="${ai >= 0 ? "click" : ""} ${ai >= 0 && ai === act ? "act" : ""}" data-area="${ai}"><span>${esc(roleText(r))}${ap}</span><span class="r">${r.dist_id ? `<a class="lnk" data-open="${esc(r.dist_id)}">district</a> ` : ""}${r.current ? "current" : ""}</span></li>`;
    }).join("") || `<li class="muted">None on file</li>`;
    h += `</ul></section>`;
    if (p.orgs?.length) h += `<section class="psec"><h2>Institutions</h2><ul class="rows">${p.orgs.map((o: any) => `<li>${link(o.id, o.name, o.in_snapshot)}</li>`).join("")}</ul></section>`;
  } else {
    if (areas.length) {
      h += `<section class="psec"><h2>Map areas (${fmt(areas.length)})</h2><ul class="rows">`;
      h += areas.slice(0, 200).map((a, i) => { const g = a.shape || a.tile; return `<li class="${g ? "click" : ""} ${i === act ? "act" : ""}" data-area="${g ? i : -1}"><span>${esc(areaName(a))}</span><span class="r">${esc(a.role.replace(/_/g, " "))}${g ? "" : " · no boundary in snapshot"}</span></li>`; }).join("");
      if (areas.length > 200) h += `<li class="muted">+${fmt(areas.length - 200)} more</li>`;
      h += `</ul></section>`;
    }
    if (p.map.n_points) h += `<section class="psec"><h2>Locations</h2><p>${fmt(p.map.n_points)} point${p.map.n_points === 1 ? "" : "s"} on the map</p></section>`;
    if (!areas.length && !p.map.n_points) h += `<section class="psec"><h2>Map</h2><p class="muted">No boundary or location in this snapshot.</p></section>`;
    const kv: string[] = [];
    if (p.parent) kv.push(`<dt>Part of</dt><dd>${link(p.parent.id, p.parent.name, p.parent.in_snapshot)}</dd>`);
    if (p.country_name && p.country !== "us") kv.push(`<dt>Country</dt><dd>${esc(p.country_name)}</dd>`);
    if (p.name_local) kv.push(`<dt>Local name</dt><dd>${esc(p.name_local)}</dd>`);
    if (p.aliases?.length) kv.push(`<dt>Also</dt><dd>${esc(p.aliases.join(", "))}</dd>`);
    if (p.topics?.length) kv.push(`<dt>Topics</dt><dd>${esc(p.topics.map((t: string) => TOPIC_BY_SLUG.get(t)?.label ?? M?.gx?.labels?.[t] ?? t).join(" · "))}</dd>`);
    for (const [dk, dv] of (p.details ?? []) as [string, string][]) kv.push(`<dt>${esc(dk)}</dt><dd>${esc(dv)}</dd>`);
    if (p.description) kv.push(`<dt>About</dt><dd>${esc(p.description)}</dd>`);
    if (p.postal) kv.push(`<dt>Boundary</dt><dd id="pcBound">${document.body.dataset.pcshape === p.postal.shape?.id ? esc(p.postal.cc === "us" ? `ZCTA5 ${p.postal.code} outline (≈ ZIP area)` : `${p.postal.cc === "ca" ? "FSA" : "Postal area"} ${p.postal.code} outline`) : p.postal.shape ? "Loading…" : "No boundary in this snapshot."}</dd>`);
    if (p.geo_id) kv.push(`<dt>Geo id</dt><dd>${esc(p.geo_id)}</dd>`);
    if (p.census) kv.push(`<dt>Government?</dt><dd class="gov">${p.census.government ? "Yes" : "No"} · ${esc(govText(p.census.funcstat, p.geo_id?.startsWith("muni:place:") ? "us-place-2024" : "us-cousub-2024"))}</dd>`);
    if (p.census_cousubs?.length) kv.push(`<dt>Same extent</dt><dd>${esc(p.census_cousubs.join("; "))} (county subdivision)</dd>`);
    if (kv.length) h += `<section class="psec"><h2>Details</h2><dl class="kv">${kv.join("")}</dl></section>`;
    const ppl: any[] = p.people ?? [];
    if (ppl.length) h += `<section class="psec"><h2>Members and candidates on this map (${fmt(ppl.length)})</h2><ul class="rows">${ppl.slice(0, 100).map((r) => `<li><span>${link(r.id, r.name, r.in_snapshot)}${partyHtml(r.party)}</span><span class="r">${esc(r.rel)}</span></li>`).join("")}</ul></section>`;
    const rels: any[] = p.relations ?? [];
    if (rels.length) h += `<section class="psec"><h2>Related (${fmt(rels.length)})</h2><ul class="rows">${rels.slice(0, 100).map((r) => `<li><span>${link(r.id, r.name, r.in_snapshot)}</span><span class="r">${esc(r.dir === "down" && r.rel !== "base_district" ? "includes" : r.rel.replace(/_/g, " "))}</span></li>`).join("")}</ul></section>`;
  }
  const ids = Object.entries(p.ids ?? {});
  if (ids.length) h += `<section class="psec"><h2>Identifiers</h2><dl class="kv">${ids.map(([k, v]) => `<dt>${esc(idLabel(k))}</dt><dd>${idLink(k, String(v))}</dd>`).join("")}</dl></section>`;
  const srcs: any[] = p.sources ?? [];
  if (srcs.length) {
    const seen = new Set<string>();
    const items = srcs.map((s) => ({ name: sourceLabel(s), url: s.url as string | undefined })).filter((s) => {
      if (!s.name) return false;
      const k = s.name + "|" + (s.url || "");
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    if (items.length) h += `<section class="psec"><h2>Sources</h2><ul class="rows">${items.map((s) => `<li>${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>` : esc(s.name)}</li>`).join("")}</ul></section>`;
  }
  const lic: any[] = p.licence ?? []; // udx.018: attribution required by the boundary licence (verbatim from Geo's MANIFEST)
  if (lic.length) h += `<section class="psec" id="plicence"><h2>Licence</h2>${lic.map((l) => { const lab = licenseLabel(l.licence); return `<p class="credit">${esc(l.attribution)} ${l.url ? `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(lab)}</a>` : esc(lab)}</p>`; }).join("")}</section>`;
  h += `<section class="psec">${creditHtml(p.thumb)}<p class="credit">Snapshot ${esc(M.dataset_version)} · ${esc(p.id)}</p></section>`;
  el.innerHTML = h;
}
$("profile").addEventListener("click", (e) => {
  const t = e.target as HTMLElement;
  if (t.closest("#back")) { TAB = "dir"; closeProfile(); return; }
  if (t.closest("#saveBtn")) { if (P) toggleSaved(P); return; }
  const a = t.closest("[data-open]") as HTMLElement;
  if (a) { openProfile(a.dataset.open!); return; }
  const li = t.closest("li.click") as HTMLElement;
  if (li && Number(li.dataset.area) >= 0) { S.area = Number(li.dataset.area); commit(); }
});
let pushedProfiles = 0;
function closeProfile() {
  if (pushedProfiles > 0) { flushUrl(); history.back(); return; } // udx.056: a pending replace belongs to this entry
  S.open = ""; S.area = -1; commit();
}

// UDX-L07: #panel is the scroller. Hiding the list for a profile clamps scrollTop to 0; Back restores the list's offset.
let scrollMute = 0, wantScrollBack = false;
const listScroll = new Map<string, number>();
const listStateKey = () => JSON.stringify([S.view, S.q, S.dex, S.office, S.topic, S.gs, S.gc, S.gd]);
function resetPanelScroll() {
  if (S.open) return;
  scrollMute++;
  $("panel").scrollTop = 0;
  requestAnimationFrame(() => { scrollMute = Math.max(0, scrollMute - 1); });
}
function saveListScroll() {
  if (scrollMute || S.open || $("listView").hidden) return;
  listScroll.set(listStateKey(), $("panel").scrollTop);
}
function restoreListScroll() {
  const y = listScroll.get(listStateKey());
  if (y == null || y <= 0 || S.open) return;
  const panel = $("panel");
  scrollMute++;
  const apply = () => { if (!S.open && !$("listView").hidden) panel.scrollTop = y; };
  apply();
  requestAnimationFrame(() => { apply(); requestAnimationFrame(() => { apply(); scrollMute = Math.max(0, scrollMute - 1); }); });
  setTimeout(apply, 120); // WebKit can clamp #panel again after the list is shown
}
$("panel").addEventListener("scroll", saveListScroll, { passive: true });
if ("scrollRestoration" in history) history.scrollRestoration = "manual";

// ------------------------------------------------------------------ render loop
let pending = false;
function schedule() { if (!pending) { pending = true; requestAnimationFrame(() => { pending = false; render(); }); } }
let lastDrawn = "";
async function render() {
  if (!FULL_DONE && !homeDefault()) await loadFullDex(); // udx.034
  if (needCa() && !CA) await loadCa(); // udx.018: Canadian filter or profile in the URL
  if (needWorld() && !LAZY_DONE.has("world")) await loadLazy("world"); // UDX-L09: country name is in the lazy world file
  if (!GEO_FULL && (S.gc || (S.open && !isPostal(S.open)))) await loadGeoRest(); // udx.050: county/profile view waits for the counties part
  if (S.gd && (!CDS || (hasLp(S.gs) && !LP.has(S.gs)))) await Promise.all([loadCd(), loadLp(S.gs)]); // udx.055
  else if (S.gc && hasLp(S.gs) && !LP.has(S.gs)) await loadLp(S.gs); // udx.055: county list includes rows located there (lpCounty)
  renderBars();
  // refresh counts. udx.056: the Dex/Topic menu counts never depend on the search text, so a query-only render (typing)
  // keeps the open menu as is instead of rescanning all rows; any filter, view or data change still re-renders it.
  if (openMenu) { const mk = menuKeyNow(); if (!mk || mk !== menuKey) toggleMenu(openMenu); }
  const panel = TAB === "saved" ? "saved" : TAB === "news" ? "news" : TAB === "prof" && !S.open ? "empty" : S.open ? "prof" : "list";
  $("listView").hidden = panel !== "list";
  $("profile").hidden = panel !== "prof" && panel !== "empty";
  const savedEl = document.getElementById("savedView"); if (savedEl) savedEl.hidden = panel !== "saved";
  const newsEl = document.getElementById("newsView"); if (newsEl) newsEl.hidden = panel !== "news";
  await renderList(); // keeps the count/list current even while a profile is open
  if (S.view === "dex") kickFirst(); // udx.064c
  if (panel === "saved") renderSaved();
  if (panel === "news") renderNews();
  if (panel === "empty") {
    $("profile").innerHTML = `<div class="psec"><h2>Profile</h2><p>No profile is open. Choose a place or person from the Directory.</p></div>`;
    if (!S.open) P = null;
  } else if (panel === "prof") {
    const placeBefore = openPlaceLabel();
    await renderProfile();
    if (S.open && openPlaceLabel() !== placeBefore) renderBars(); // UDX-L09: alias or a late place name
    wantScrollBack = true;
  } else if (!S.open) {
    P = null;
    if (wantScrollBack) { wantScrollBack = false; restoreListScroll(); }
  }
  if (map) await drawMap(); // udx.037: before Leaflet loads, startMap() replays the draw
}
async function drawMap() {
  if (S.open) {
    const k = `p:${S.open}:${S.area}`;
    if (P && P.id === S.open && k !== lastDrawn) { lastDrawn = k; await drawProfile(P); }
  } else {
    const k = `h:${S.gs}:${S.gc}:${S.gd}:${fmSig()}`;
    if (k !== lastDrawn) { lastDrawn = k; await drawHome(); }
    syncPts();
  }
}
window.addEventListener("popstate", () => {
  searchHold = false; // a URL change may carry a query; let renderBars open search again
  dropUrl(); // udx.056: a pending replace was for the entry we just left
  const was = S.open;
  S = stateFromUrl();
  if (S.open && !urlSame()) history.replaceState(null, "", urlOf(S));
  if (was && !S.open) { pushedProfiles = Math.max(0, pushedProfiles - 1); wantScrollBack = true; } // UDX-L07: browser Back too
  schedule();
  if (!S.open) setTimeout(fitGeo, 0);
});
const _push = history.pushState.bind(history);
history.pushState = (...a: any[]) => { pushedProfiles++; return (_push as any)(...a); };

function ensureChrome() {
  if (!document.getElementById("listExtra")) {
    const extra = document.createElement("div");
    extra.id = "listExtra";
    const more = document.getElementById("listMore");
    if (more?.parentElement) more.parentElement.append(extra);
  }
  const panel = document.getElementById("panel");
  if (panel && !document.getElementById("savedView")) { const s = document.createElement("div"); s.id = "savedView"; s.hidden = true; panel.append(s); }
  if (panel && !document.getElementById("newsView")) { const n = document.createElement("div"); n.id = "newsView"; n.hidden = true; panel.append(n); }
  if (!document.getElementById("navTabs")) {
    const nav = document.createElement("nav");
    nav.id = "navTabs";
    nav.setAttribute("aria-label", "Sections");
    nav.innerHTML = `<button type="button" class="nt" data-tab="prof" id="navProf">Profile</button><button type="button" class="nt" data-tab="dir" id="navDir">Directory</button><div class="ntslot" aria-hidden="true"></div><button type="button" class="nt" data-tab="saved" id="navSaved">Saved</button><button type="button" class="nt" data-tab="news" id="navNews">News</button>`;
    document.body.append(nav);
  }
}
ensureChrome();
document.getElementById("navTabs")!.addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest("button.nt") as HTMLElement | null;
  const tab = b?.dataset.tab as Tab | undefined;
  if (tab === "prof" || tab === "dir" || tab === "saved" || tab === "news") showTab(tab);
});
document.getElementById("listExtra")!.addEventListener("click", (e) => {
  const li = (e.target as HTMLElement).closest("li[data-id]") as HTMLElement | null;
  if (li?.dataset.id) openProfile(li.dataset.id);
});
document.getElementById("savedView")!.addEventListener("click", (e) => {
  const li = (e.target as HTMLElement).closest("li[data-id]") as HTMLElement | null;
  if (!li?.dataset.id) return;
  TAB = "prof";
  openProfile(li.dataset.id);
});

// ------------------------------------------------------------------ boot
async function boot() {
  fmInit(); // udx.064
  requestAnimationFrame(() => setTimeout(startMap, 0)); // udx.037: Leaflet after first paint, in parallel with the data
  const cur = await getJSON("/current.json");
  M = await getJSON(cur.manifest);
  BASE = cur.manifest.replace(/[^/]+$/, "");
  // dex075: the states PMTiles directories start now instead of after Leaflet loads (3 serial round trips from ~2.1 s held the
  // first home tiles until ~3.9 s on a phone). Normally index.html already asked for header + root + first leaf in one range
  // request (window.__udxDir); without it this reads header + root in one request.
  if (M.tiles?.states) { tStates ??= new PMTiles(BASE + M.tiles.states); tStates.warm(); }
  // udx.010+: UI-only builds reuse the udx009 snapshot, so the label names the app build and the tooltip the snapshot
  document.title = "Ultredex"; // UDX-L11
  $("build").textContent = UI_BUILD; $("build").title = `Ultredex · app ${UI_BUILD} · snapshot ${M.dataset_version}`;
  const [head, topics, gi] = await Promise.all([getJSON(M.files.dex_head ?? M.files.dex), getJSON(M.files.topics), getJSON(M.files.geo_index.replace(/\.json$/, ".boot.json")).catch(() => getJSON(M.files.geo_index))]);
  if (Array.isArray(head)) { DEX = head; dexGen++; FULL_DONE = true; FULL = Promise.resolve(); } // pre-udx.034 snapshot: full index at boot
  else { HEAD_TOTAL = head.n; if (!FULL_DONE) { DEX = head.rows; dexGen++; } } // a focus during boot may already have loaded the full index
  TOPICS = topics; GI = gi; if (Array.isArray(gi.counties)) { GEO_FULL = true; document.body.dataset.geo = "1"; GEO_LOAD = Promise.resolve(); } else GI.counties = [];
  for (const s of GI.states) STATE_BY_K.set(s.k, s);
  for (const c of GI.counties) COUNTY_BY_K.set(c.k, c);
  for (const t of TOPICS) TOPIC_BY_SLUG.set(t.slug, t);
  S = stateFromUrl();
  if (S.open && !urlSame()) history.replaceState(null, "", urlOf(S));
  if (S.gc || (S.open && !isPostal(S.open))) await loadGeoRest(); // udx.050: county/profile deep links wait for the counties part
  if (S.view === "people") loadPeople(); // udx.049: a deep link into People starts the people index now (render waits below)
  if (S.gs) await Promise.all([loadMembers(S.gs), S.gd ? loadCd() : null, S.gd || S.gc ? loadLp(S.gs) : null]); // udx.055: district / county deep link
  if (!FULL_DONE && !homeDefault()) await loadFullDex(); // udx.034: a deep link waits for the full index
  if (S.view === "people") await loadPeople();
  await render();
  if (!S.open) fitGeo();
  booted = true;
  // udx.037: if Leaflet arrived during the first render, draw now (no-op when render already drew); else startMap() does it
  if (map) { await drawMap(); if (!S.open) fitGeo(); document.body.dataset.map = "1"; }
  document.body.dataset.ready = "1";
  placeRail();
  armThumbs(); // dex074
  // udx.049: people index right after ready, in its own task, ahead of the idle-time full Dex index
  setTimeout(() => { loadGeoRest(); loadPeople(); }, 0); // udx.050: geo counties first
  // udx.034: the full index loads when first needed: focus or typing in a search box, a menu, a filter, or the next
  // page; otherwise once the browser is idle after the first paint
  if (!FULL_DONE) requestAnimationFrame(() => { const ric = (window as any).requestIdleCallback; if (ric) ric(() => loadFullDex(), { timeout: 2000 }); else setTimeout(() => loadFullDex(), 200); });
}
boot().catch((e) => { console.error(e); $("listHead").textContent = "Could not load the snapshot: " + e.message; });
