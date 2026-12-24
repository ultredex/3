// udx.047: boot preload hints. Writes a tiny inline script into public/index.html (between the UDX-PRELOAD markers, before
// app.css so it never waits on a stylesheet) that starts fetch() for /current.json, the current manifest and its boot files (3 since udx.049: dex head, topics, geo index; udx.050: its slim .boot.json part)
// while app.css/app.js are still downloading; getJSON() in src/web/main.ts takes each response from window.__udxPre (once)
// instead of fetching again. URLs are exactly what boot() fetches ("/current.json", cur.manifest, BASE + M.files.*).
// Why a script and not <link rel="preload" as="fetch" crossorigin>: Chromium reuses such a preload for fetch(), but WebKit
// (Playwright build) fetched every file twice and warned "preloaded ... but not used" with any crossorigin value
// (review/udx047-notes.md); the script path is the same plain fetch() in every engine, so each file is requested once.
// Run by tools/build_web.mjs and tools/precompress.mjs (data build) before index.html is precompressed. Local only.
// Usage: node tools/preload_hints.mjs [--only-pointers]   (UDX_PRELOAD=pointers: current.json + manifest only)
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const APP = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const MAP_ASSETS = ["/lib/leaflet.css", "/lib/leaflet.js", "/listpts.js"]; // dex070: same set and order as ensureMap() in main.ts
const START = "<!-- UDX-PRELOAD -->", END = "<!-- /UDX-PRELOAD -->";

// dex072 (udx164): current.json is inlined into index.html (window.__udxCur) instead of being early-fetched. Both files are
// no-cache and written together by this build step (check_preload.mjs guards that they match), and dropping one request from
// the boot burst keeps it within the browser's 6 HTTP/1.1 connections per host: with 7 (app.css, app.js + 5 hints) the 5th hint
// (slim geo boot part) queued behind a whole round trip and answered ~550 ms after the others, holding data-ready (udx151 side
// finding). UDX_CUR_INLINE=0 restores the dex071 behaviour (current.json early-fetched like the other boot files).
export const CUR_INLINE = process.env.UDX_CUR_INLINE !== "0";
export function readCurrent() { return JSON.parse(readFileSync(join(APP, "public/current.json"), "utf8")); }
export function bootUrls(onlyPointers = process.env.UDX_PRELOAD === "pointers") {
  const cur = readCurrent();
  const urls = CUR_INLINE ? [cur.manifest] : ["/current.json", cur.manifest];
  if (onlyPointers) return urls;
  const M = JSON.parse(readFileSync(join(APP, "public", cur.manifest), "utf8"));
  const base = cur.manifest.replace(/[^/]+$/, "");
  const abs = (rel) => (rel.startsWith("/") ? rel : base + rel);
  for (const rel of [M.files.dex_head ?? M.files.dex, M.files.topics, M.files.geo_index && M.files.geo_index.replace(/\.json$/, ".boot.json")]) // udx.049: people.json is not a boot file; udx.050: slim geo boot part only
    if (rel) urls.push(abs(rel));
  return urls;
}

// dex075 (udx176): the home map's states PMTiles directories. Its header, root and leaf directories sit in the first bytes of the
// archive (states_2024: header 127 B + root 44 B + metadata 1.4 KB + leaves 22.4 KB = 24,537 B before the first tile). The app
// read them in 3 serial range requests (header, root, one leaf) that started only after Leaflet loaded (~2.1 s on the phone
// profile), so the first home tiles waited until ~3.9 s. dex075 asked for [0, firstLeafEnd) (~10 KB) with the map assets;
// PMTiles.header() in src/web/pmtiles.ts takes it from window.__udxDir (once) and slices header, root and leaves from it.
// dex077 (udx189): that ~10 KB range competed with LCP (+60 ms over the +50 budget on dex075). Early fetch is now header+root
// only (through root, or up to DIR_EARLY_MAX); the FIRST leaf is fetched after first paint (double rAF) and merged into the
// same __udxDir response so header() still sees one contiguous 206 block. Skipped when directories end past DIR_MAX.
// UDX_DIR_EARLY=0 turns it off.
export const DIR_MAX = 65536;
export const DIR_EARLY_MAX = 4096; // header+root only; never pull a leaf onto the LCP path
export function statesDir() {
  if (process.env.UDX_DIR_EARLY === "0") return null;
  const cur = readCurrent();
  const M = JSON.parse(readFileSync(join(APP, "public", cur.manifest), "utf8"));
  if (!M.tiles?.states) return null;
  const url = cur.manifest.replace(/[^/]+$/, "") + M.tiles.states;
  const h = readFileSync(join(APP, "public", url)).subarray(0, 127);
  if (h[0] !== 0x50 || h[1] !== 0x4d || h[7] !== 3) return null;
  const u = (o) => Number(h.readBigUInt64LE(o));
  // early = header + root only (states_2024: 171 B); leafEnd = header+root+meta+FIRST leaf (zooms 0-8): 10,281 B
  let earlyEnd = Math.max(127, u(8) + u(16));
  let leafEnd = earlyEnd;
  const all = readFileSync(join(APP, "public", url)), rootAt = u(8), rootLen = u(16), leafAt = u(40), leafLen = u(48);
  if (leafLen > 0) {
    let r = all.subarray(rootAt, rootAt + rootLen); if (all[97] === 2) r = gunzipSync(r);
    const vi = (b, p) => { let v = 0, m = 1, x; do { x = b[p++]; v += (x & 0x7f) * m; m *= 128; } while (x & 0x80); return [v, p]; };
    let [n, p] = vi(r, 0); const rl = [], ln = [], of = [];
    for (let i = 0; i < n; i++) [, p] = vi(r, p);
    for (let i = 0; i < n; i++) { let v; [v, p] = vi(r, p); rl.push(v); }
    for (let i = 0; i < n; i++) { let v; [v, p] = vi(r, p); ln.push(v); }
    for (let i = 0; i < n; i++) { let v; [v, p] = vi(r, p); of.push(v === 0 && i > 0 ? of[i - 1] + ln[i - 1] : v - 1); }
    leafEnd = n && rl[0] === 0 ? Math.max(leafEnd, leafAt + of[0] + ln[0]) : Math.max(leafEnd, leafAt + leafLen);
  }
  earlyEnd = Math.min(Math.max(earlyEnd, Math.min(DIR_EARLY_MAX, leafAt || earlyEnd)), leafEnd);
  return leafEnd <= DIR_MAX ? { url, end: earlyEnd, leafEnd } : null;
}

export function writePreloadHints(onlyPointers, log = console.log) {
  const f = join(APP, "public/index.html");
  const html = readFileSync(f, "utf8");
  const a = html.indexOf(START), b = html.indexOf(END);
  if (a < 0 || b < a) throw new Error("preload_hints: UDX-PRELOAD markers missing in public/index.html");
  const urls = bootUrls(onlyPointers);
  // dex070 (udx151): once every boot fetch has answered (response headers in, not ready), start the map assets (Leaflet CSS/JS
  // + the points layer, the udx.037 set) here instead of on the first frame after app.js runs. Each element's load promise
  // goes to window.__udxLib, which loadAsset() in main.ts takes instead of adding a second tag; an asset the app already
  // added (selector check) is skipped, so every map file is requested once in every order. Kept out of the hint array
  // (check_preload.mjs and bugs udx.047 read that array; __udxPre must still end up empty).
  // udx151 probe (logs/udx151.txt): under the perf profile the slim geo boot part answers last (~1.74 s, after app.js at ~1.41 s,
  // whose first frame already starts Leaflet at ~1.43 s), so waiting for ALL boot fetches changed nothing. Default "race": start
  // when the first boot fetch answers (~1.17 s; the server is up and the hints are valid). UDX_MAP_EARLY=all keeps the all-answered gate.
  const gate = process.env.UDX_MAP_EARLY === "all" ? "all" : "race";
  const lib = JSON.stringify(MAP_ASSETS);
  const dir = onlyPointers ? null : statesDir();
  // dex077: start a tiny header+root Range with the map assets (does not compete with LCP); after first paint (double rAF)
  // fetch the remainder through the first leaf and merge into one 206 body so PMTiles.header() is unchanged.
  const dirJs = dir ? `;var D=window.__udxDir={};D[${JSON.stringify(dir.url)}]=(function(){var u=${JSON.stringify(dir.url)};(window.__udxSide=window.__udxSide||{})[u]={size:2000783,chunk:65536};var e=${dir.end},L=${dir.leafEnd};var p=fetch(u,{headers:{Range:"bytes=0-"+(e-1)}}).then(function(r){if(!r||r.status!==206)return r;return r.arrayBuffer().then(function(a0){return new Promise(function(done){requestAnimationFrame(function(){requestAnimationFrame(function(){done(a0)})})}).then(function(a){if(L<=e)return new Response(a,{status:206});return fetch(u,{headers:{Range:"bytes="+e+"-"+(L-1)}}).then(function(r2){if(!r2||r2.status!==206)return new Response(a,{status:206});return r2.arrayBuffer().then(function(b){var o=new Uint8Array(L);o.set(new Uint8Array(a),0);o.set(new Uint8Array(b),e);return new Response(o,{status:206})})},function(){return new Response(a,{status:206})})})})});p.catch(function(){});return p})()` : "";
  const early = onlyPointers ? "" : `;Promise.${gate}(Object.keys(window.__udxPre).map(function(k){return window.__udxPre[k]})).then(function(){var d=document,L=window.__udxLib={};${lib}.forEach(function(u){if(d.querySelector('[src="'+u+'"],[href="'+u+'"]'))return;var c=/\\.css$/.test(u),e=d.createElement(c?"link":"script");L[u]=new Promise(function(y,n){e.onload=function(){y()};e.onerror=function(){n(new Error("could not load "+u))}});L[u].catch(function(){});if(c){e.rel="stylesheet";e.href=u;d.head.insertBefore(e,d.querySelector('link[href="/app.css"]'))}else{e.src=u;d.head.appendChild(e)}})${dirJs}},function(){})`;
  // dex072: the inline current.json goes after the hint array (bugs udx.047 and check_preload read the first [...] in the script)
  const curJs = CUR_INLINE ? `;window.__udxCur=${JSON.stringify(readCurrent()).replace(/</g, "\\u003c")}` : "";
  const tags = `<script>window.__udxPre={};${JSON.stringify(urls)}.forEach(function(u){var p=fetch(u);p.catch(function(){});window.__udxPre[u]=p})${curJs}${early}</script>`;
  const out = html.slice(0, a + START.length) + "\n" + tags + "\n" + html.slice(b);
  if (out !== html) writeFileSync(f, out);
  log(`preload_hints: ${urls.length} hints${out === html ? " (unchanged)" : ""}`);
  return urls;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) writePreloadHints(process.argv.includes("--only-pointers") || undefined);
