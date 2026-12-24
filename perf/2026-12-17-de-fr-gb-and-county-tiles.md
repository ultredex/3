# DE/FR/GB geo check and US county tiles outside the US — 2026-12-17

Lane: one change in the shipped bundle (`app/public/app.js`). The county PMTiles layer stays off the map unless the viewport meets a US state or territory box. Rebased onto `origin/main` `de21c495` (`#238` dex272, `#278` dex273) and shipped as **dex274**, symlink `app.dex274.4f94638e235e72538f744aadb31a392c.js`. `v1` and `/test` were not edited. Nothing was merged, deployed, or written to Neon.

## Part 1 — Live DE/FR/GB geo overlap and tile load

Live: `https://ultredex.ultredex.workers.dev/` (`v1` identical 6,553 B HTML), build `app.dex271.a6abfad5`, `wadm.dex197.1f274c5b`, CSS `dex256`, snapshot `udx046`, wadm index `index.c0dfb7aa.json` (79 countries), tested 6:02–6:09 AM ET with Playwright Chrome (desktop 1280×800 unthrottled; mobile 390×844 DPR3, 4× CPU, 150 ms RTT / 1.6 Mbps).

Geometry (shapely 2.2 on live packs):

- `de adm1 23fa6cb2`: 16 features, 0 dup IDs, 0 identical shapes, 0 invalid, 0 overlapping pairs, bbox `5.866, 47.27, 15.038, 55.057`
- `de adm2 186417fb`: 401 features, 0 dup IDs, 0 identical, 0 invalid, 0 overlapping pairs (22 repeated names are distinct Stadt/Landkreis pairs)
- `fr adm1 4a6da683`: 13 features, 0 dup IDs, 0 identical, 0 invalid, 0 overlapping pairs, bbox `-5.141, 41.366, 9.56, 51.089` (metropolitan + Corsica only)
- `fr adm2 0ec1e33b`: 96 features, 0 dup IDs, 0 identical, 0 invalid, 0 overlapping pairs, bbox `-5.141, 41.337, 9.56, 51.089`
- `gb adm1 bb039eb1`: 4 features, 0 dup IDs, 0 identical, 0 invalid, 0 overlapping pairs, bbox `-8.615, 49.91, 1.764, 60.846`
- `gb adm2 557b351d`: 218 features, 0 dup IDs, 0 identical, 0 invalid, 0 overlapping pairs, bbox `-8.65, 49.882, 1.764, 60.846`

Cross-country adm1 overlaps are edge slivers only (fr–mc 4.5% of Monaco / 4e-6 deg², fr–be 0.76%, fr–ad 0.74%, de–lu 0.37%, de–fr 0.008%, all others <0.2%). Coastline mismatches: 2 English districts poke past England outline (E06000044 by 13%, E06000053 by 36%); picking a country draws LSIB 11.4 PMTiles underneath wadm outlines causing a subtle double coastline at high zoom (e.g. Cornwall z10) — data-source mismatch, not code bug.

Caching & timings: all geo assets 200 `public, max-age=31536000, immutable` (`current.json` `no-cache`), edge HIT 50–64 ms (cold MISS 164–254 ms), 0 failures, 0 duplicate pack fetches. Desktop z4 adm1: DE 33.9 KB/22 ms (drawn 154 ms), FR 48.9 KB/24 ms (155 ms), GB 33.6 KB/23 ms (156 ms); z6 adm2: DE 179 KB/50 ms (190 ms), FR 260 KB/40 ms (184 ms), GB 129 KB/55 ms (194 ms). Mobile slow-4G: z4 drawn in 2.67–3.26 s; z6 adm2 3.27–5.71 s (drawn 3.50–5.92 s); place-bar pick LSIB PMTiles 528–726 KB (11–12 chunks, 2.03–3.68 s mobile); US county tiles first chunk (`county_2024…pmtiles.r/000000`, 66 KB) fetched over Europe at z5 mobile (1.3–2.0 s) / z6 desktop.

## Part 2 — `main.ts` vs dex271

The bytes that ship are `app/public/app.js`. The page loads the md5 symlink `app.dex271.<hash>.js`, which points at that file. Build id in the file is `Qo="dex271"`. `app/tools/build_web.mjs` keeps those bytes unless `UDX_REBUILD_WEB=1`, and its header says `src/web` still describes dex094. `app/BUILDS.md` records the same decision at dex145 (commit `b7cb8f3`, PR #16, 2026-11-18): the committed frontend is the live bundle, and esbuild from `src/web/main.ts` is the older path. `natCty` and `klSolid` entered `app.js` in that commit. `git log -S natCty -- app/src/web/main.ts` is empty.

`main.ts` was last edited in dex264 (`e2d3306`, one census-profile line). Its county rule is still udx.038. `ensureTiles` (around line 2096) styles a county only when a US state is picked (`if (S.open || !S.gs || !String(p.id).startsWith(...)) return null`), and `needCounties()` (line 2143) is `!S.open && !!S.gs && !S.gs.startsWith("ca-") && STATE_BY_K.has(S.gs) && FM.cur !== "districts"`. `restyleTiles` adds `lCounties` only while that is true. A national view with no state requests no county tiles.

dex271 does the opposite once the view is tight. `natCty()` is `!i.open && !i.gs && !C.cur && !wa() && !klSolid()`. `C.cur` starts as `""`. `wa()` is a non-US country profile. `klSolid()` turns on when the shorter view span first exceeds 17° and stays on until the span falls to 15.5° (`vspan`: portrait uses the longitude span times cos(lat); landscape uses the smaller of that and the latitude span). While `natCty()` is on, the county style fills every feature in the tile (`#a8a29e` at 0.72, white stroke 0.5). `vl()` adds the layer when `wl() || natCty()`. `wl()` is the picked-US-state case. The PMTiles reader fetches on the first tile, which is `county_2024.<hash>.pmtiles.r.json` plus `.r/000000` (the first 64 KiB chunk), even when the tile contains no US counties. That is the Europe request in Part 1.

Rebuilding with `UDX_REBUILD_WEB=1` would replace this file with an esbuild of `main.ts` and drop every dex145–dex271 behavior, including national county fills. This change edits `app/public/app.js` in place, the same way dex271 itself was produced (`9f5e3f5` changed four sites in that file and moved the md5 symlink). The build id stays `dex271`. CSS (`app.dex256.5ba6bc53677bc24c476a0574358c11c4.css`) and wadm (`wadm.dex197.1f274c5b18d56503dd4d9a3772539a5f.js`) are untouched.

Filename hash for JS is md5 of the raw bytes. dex270's symlink `983bbe29…` is the md5 of that file, and dex271's `a6abfad5…` is the md5 of the file this branch started from. `check_dex145.mjs` also records `blake3(base64(bytes) + extension)[:32]`, which is a different value from the JS filename (it matches the CSS filename). The lock now has both for the new bytes.

## Part 3 — Before `d12c605f` vs after

Headless Chrome (`/opt/google/chrome/chrome`, `--headless=new`), cache disabled (`Network.setCacheDisabled`). A local static server served `app/public` and proxied `/snap/` and `/valid-to.json` to `https://ultredex.ultredex.workers.dev`. Ports: before on 8860, the territory/state-pick before pass on 8863, after on 8864. Desktop 1280×800 deviceScaleFactor 1. Mobile 390×844 deviceScaleFactor 3. Each case was a fresh browser context. The page waited for `dataset.ready` and `window.__map`, then `setView([lat, lng], z, {animate:false})`. County counts are requests whose URL contains `county_2024` after that call. Encoded bytes are CDP `Network.loadingFinished.encodedDataLength`. The home view itself made 0 county requests in every case.

Picking Iowa: a navigation that already carries `#s=` is rewritten to `/` before `xa()` reads the hash (`history.replaceState` from the empty boot state). The measurement sets `#s=eyJncyI6IjE5In0` (`{"gs":"19"}`) after ready and dispatches `popstate`, which is the listener that calls `xa()`. The crumb becomes `us` / `19`, and the fit lands at z7.

`usHit()` walks `T`, the geo-index state map (56 FIPS units, including AK, HI, PR, VI, GU, AS, MP). `nation.bbox` is continental only (`[-125, 24.4, -66.9, 49.4]`) and is not the gate. Alaska's stored box is the unwrapped `[-187.6522, 51.1751, -129.9742, 71.4398]`; longitude ranges are split across the antimeridian, so a view at 173°E still meets the Aleutians. Canadian keys in `T` fail the two-digit FIPS test and are ignored. The layer is added only for `(wl() || natCty()) && usHit()`. The county style function is unchanged.

### Europe

Centers: DE `[51.2, 10.4]`, FR `[46.6, 2.2]`, GB `[54.5, -2.5]`.

| View | Before requests | Before encoded | After requests | After encoded |
|---|---:|---:|---:|---:|
| DE z5 desktop | 0 | 0 | 0 | 0 |
| DE z5 mobile | 2 | 66,008 | 0 | 0 |
| DE z6 desktop | 2 | 66,008 | 0 | 0 |
| DE z6 mobile | 2 | 66,008 | 0 | 0 |
| FR z5 desktop | 0 | 0 | 0 | 0 |
| FR z5 mobile | 2 | 66,008 | 0 | 0 |
| FR z6 desktop | 2 | 66,008 | 0 | 0 |
| FR z6 mobile | 2 | 66,008 | 0 | 0 |
| GB z5 desktop | 0 | 0 | 0 | 0 |
| GB z5 mobile | 2 | 66,008 | 0 | 0 |
| GB z6 desktop | 2 | 66,008 | 0 | 0 |
| GB z6 mobile | 2 | 66,008 | 0 | 0 |

z5 desktop was already 0. The fitted span stays above the 15.5° `klSolid` release, so dex271 never adds the county layer there. The other nine views each requested exactly:

- `/snap/udx046/tiles/county_2024.a2e4ef01.pmtiles.r.json` — 200, content-length 37, encoded 249
- `/snap/udx046/tiles/county_2024.a2e4ef01.pmtiles.r/000000` — 200, content-length 65,536, encoded 65,759

After the gate those nine views request 0 county URLs. Savings per view: 2 requests, 65,573 content-length bytes (65,536 + 37), 66,008 encoded bytes. Across the nine views: 18 requests, 590,157 content-length bytes, 594,072 encoded bytes. State-tile requests on the same views stayed in the same 2–3 range, so the map was up.

### United States

Same chunk names and the same encoded totals before and after. A center pixel on a tile-pane canvas within 25 levels of `#a8a29e` (the national county fill) is `gray=1`.

| View | Requests | Encoded bytes | Chunks besides `.r.json` and `000000` | gray |
|---|---:|---:|---|---|
| Iowa z6 desktop `[41.9, -93.6]` | 9 | 526,321 | 000018, 000019, 000020, 000021, 000022, 000023, 000024 | 1 |
| Texas z6 desktop `[31.0, -99.0]` | 7 | 394,803 | 000020–000024 | 1 |
| California z6 desktop `[37.0, -120.0]` | 6 | 329,044 | 000021, 000022, 000024, 000025 | 1 |
| Alaska z6 desktop `[61.2, -149.9]` | 3 | 131,767 | 000025 | 1 |
| Aleutians z6 desktop `[52.9, 173]` | 4 | 197,526 | 000025, 000026 | 1 |
| Iowa z6 mobile | 7 | 394,803 | 000018, 000020, 000021, 000023, 000024 | 1 |
| Iowa picked (crumb `19`, z7) | 7 | 394,803 | same shape as the z6 mobile set | 1 |
| Hawaii z8 `[21.3, -157.8]` | 3 | 131,767 | one data chunk | 1 |
| Puerto Rico z8 `[18.22, -66.43]` | 4 | 197,526 | two data chunks | 1 |
| USVI z8 `[18.34, -64.9]` | 4 | 197,526 | two data chunks | 1 |
| Guam z8 `[13.44, 144.79]` | 3 | 131,767 | one data chunk | 1 |
| American Samoa z8 `[-14.3, -170.7]` | 3 | 131,767 | one data chunk | 1 |
| Northern Mariana z8 `[15.2, 145.75]` | 3 | 131,767 | one data chunk | 1 |
| Alaska z8 `[61.2, -149.9]` | 3 | 131,767 | one data chunk | 1 |
| Aleutians z8 `[52.9, 173]` | 3 | 131,767 | one data chunk | 1 |

z6 desktop over Hawaii, Puerto Rico, USVI, Guam, American Samoa, and the Northern Marianas was 0 county requests both before and after. Coming from the US home fit, `klSolid` is already on, and those z6 spans stay above 15.5°, so dex271 does not add the county layer yet. z8 drops the span under that release. Those views then load and paint the same chunks as before.

## Bundle (dex274 on `de21c495`)

The first cut of this branch hashed the gate as `app.dex271.feef3dd8….js` (390,881 B) on `d12c605f`. After rebase the same gate sits on dex273's `app.js` (Nebraska LD aliases and the `#238` wadm symlink `wadm.dex197.e4800bc5da0144f611fadb664ce17fde.js` kept) and is build **dex274**.

| File | dex273 (`de21c495`) | dex274 |
|---|---|---|
| `app.js` | 390,403 B, md5 `fc56f19049ca3e073095b2e599e8d9ab` | 391,177 B, md5 `4f94638e235e72538f744aadb31a392c`, sha256 `e08a83727c82a2b38f1cc7ff30a298d0185fe1682c75d6a53479e9c11ce48ff4`, blake3 `c02bd2acc95808220be07e18bdb795e0` |
| `index.html` | 6,553 B | 6,553 B, sha256 `2bbbff2e6be2a521c9780c855d98498364785671eea9a4125071d098a287d957` |
| symlink | `app.dex273.fc56f19049ca3e073095b2e599e8d9ab.js` | `app.dex274.4f94638e235e72538f744aadb31a392c.js` → `app.js` |

Sizes are Node `zlib` gzip level 9 and brotli quality 11. The boot shell is `index.html` + `app.css` + `app.js` + `wadm.js` (the page's own HTML, CSS, app script, and wadm script).

| | raw | gzip-9 | brotli-11 |
|---|---:|---:|---:|
| `app.js` | 391,177 | 134,741 | 108,235 |
| `index.html` | 6,553 | 2,364 | 1,950 |
| `app.css` | 81,996 | 18,495 | 16,141 |
| `wadm.js` | 11,959 | 4,714 | 4,104 |
| boot shell | 491,685 | 160,314 | 130,430 |

## dex274 recheck (port 8865)

Same headless Chrome harness, cache disabled, `/snap/` proxied to the live worker. Desktop 1280×800, `setView` after ready, animate false.

| View | County requests | Encoded | gray |
|---|---:|---:|---|
| DE z6 `[51.2, 10.4]` | 0 | 0 | 0 |
| FR z6 `[46.6, 2.2]` | 0 | 0 | 0 |
| GB z6 `[54.5, -2.5]` | 0 | 0 | 0 |
| Iowa z6 `[41.9, -93.6]` | 9 | 526,321 | 1 |

Iowa's nine chunks and 526,321 encoded bytes match the pre-rebase measurement. The center tile is the county fill `#a8a29e`.

## Checks (dex274)

- `node app/tools/check_dex145.mjs` — pass
- `node --test wr/health.test.mjs` — 6 pass, build id `dex274`, script `/app.dex274.4f94638e235e72538f744aadb31a392c.js`
- `node app/tools/test_filter_plot.mjs` — pass (home 129 requests)
- `node app/tools/test_wadm_zoom.mjs` — pass (22 home loads; zoom 4+ made 0 wadm requests, the `#238` desktop-home rule)
- `node app/tools/test_parish_layer.mjs` — pass
- `node app/tools/test_ne_ld_aliases.mjs` — pass (desktop and mobile: LD-1, NE LD-49, and the rest resolve `sldu:31001`–`31049`, labels stay NE SD-N)
- `node app/tools/test_wadm.mjs` — still needs `geo-worker/public/wadm-2026`, which is not in this checkout
- `node app/tools/test_wadm_z45.mjs` — needs that tree and Playwright resolved from `app/qa`
