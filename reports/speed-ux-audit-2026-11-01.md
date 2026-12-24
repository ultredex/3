# Ultredex speed and UX audit — Nov 1, 2026 (ET)

Local only. App on 8890 (`/workspace/ultredex/app`, build udx.041, data version udx032). Previews 8911 (udx.052) and 8913 (udx.054, dv udx045) were measured for comparison. Neon was not touched, nothing was pushed or deployed, nothing was deleted, and the running app and shipped DBs were not changed. Fixes were tried only in a scratch copy at `work/speed-ux-audit-20261101/app-scratch/`, served on port 8930. Raw data and scripts are in `work/speed-ux-audit-20261101/`. Every number below was measured. Medians are of 3 runs unless stated otherwise.

## 1. What the app is
- Hono static SPA (`src/server.ts`, `src/app.ts`). **There is no runtime API or SQL.** The only route is `GET /api/health` (83 B, static, `db:null`), and any other `/api/*` returns 404 `static_only`. Dex search, Geo filters, Topic, the results list, the People directory and profiles all run in the browser over static snapshot files in `public/snap/udx032/` (256 MB total: tiles 170 MB, geo shapes 43 MB, person shards `p/` 256 files, brand points `pts/`).
- So nothing could be checked for N+1 queries or slow SQL, and EXPLAIN ANALYZE does not apply. The costs that matter are bytes on the wire and client CPU.

## 2. Server timings (curl, loopback, median of 3)
All files had a TTFB of 0.3–0.9 ms. The slowest totals were:

| file | identity B / ms | br B / ms | gz B |
|---|---|---|---|
| dex.json | 3,222,370 / 7.92 | 132,979 / 1.73 | 192,512 |
| geo us-place-2024/48 .json.gz | 834,782 / 4.37 | (no br variant; served application/gzip) | |
| geo us-cousub-2024/48 .json.gz | 1,312,764 / 2.84 | — | |
| geo us-cousub-2024/42 .json.gz | 732,446 / 2.79 | — | |
| people.json | 473,852 / 2.71 | 51,657 | |
| pts 7-Eleven | 575,682 / 1.47 | 220,701 | |
| pts McDonald's | 423,635 / 2.71 | 167,575 | |
| manifest | 165,943 | 48,368 | 62,505 |
| geo-index | 277,079 | 61,546 | |
| app.js | 79,014 | 20,726 | 23,342 |
| leaflet.js | 147,552 | 36,938 | |

Compression works for everything except the `.json.gz` shapes, which are already gzip and decoded with DecompressionStream. `app.js.map` (163,582 B) is publicly served.

## 3. Cache headers
- `/snap/*`: `public, max-age=31536000, immutable`. Good.
- App shell (html, app.js, app.css, leaflet, current.json): `no-cache` with Last-Modified, but no ETag, and the server **never answers 304** (If-Modified-Since still returns a full 200). On a measured warm repeat visit, 8890 re-downloads about 66 KB (leaflet.js 37,226 + app.js 21,014 + css 6,482 + html 992 + current 324) and makes 42 PMTiles range requests (county 21 requests / 28,671 B, states 21 / 27,751 B). 8913 behaves the same, minus the county ranges.

## 4. Browser measurements
### qa/perf.mjs on 8890 (phone, Slow 4G, CPU 4×)
FAIL boot_gzip 493.4 KB (limit 457); boot wire 363.1 KB; home county tiles 421.9 KB; FCP 1,276 ms; LCP 1,620 ms; **interactive 5,228 ms** (target 2,500); **search keystroke 138.1 ms** (FAIL, limit 125, p95 171.2); geo keystroke 52.3 ms; profile first open 1,342.3 ms, warm 133.3 ms; panzoom 52.8 fps, frame p95 33.3 ms (FAIL), max long task 102 ms; home 829.9 KB / 41 requests, settled 10,677 ms; TBT 107 ms.

### Scenarios (desktop 1280×800, cache off; ms)
| scenario | 8890 cpu1 | 8890 cpu4 | 8930 fix A+B cpu1 | 8913 cpu1 |
|---|---|---|---|---|
| boot ready | 166.8 | 656.3 | 177.5 | 160.9 |
| boot KB | 363.1 | | | 82.4 |
| Dex keystroke "philadelphia" median / max | 35.6 / 71.8 | 117.2 / 224.4 | 31.9 | 31.8 |
| paste "starbucks" | 27.2 | 111 | | |
| "university of" | 35 | 129.6 | | |
| Topic pick | 44.9 | 92.7 | | |
| Geo keystroke (max) | 15.3 | 26 (87.7) | | |
| Geo pick PA (ms / KB / requests) | 152.3 / 675.5 / 48 | 414.4 | 109.7 / 268 | 106.7 |
| pick Philadelphia County | 59.4 / 91.3 KB | 156.6 | | |
| People national | 50.1 | 101.6 | | |

Deep-link profiles (cpu1, settled KB 8890 → 8930 fix A+B): state:42 1,276 → 853 KB (still loads us.json.gz 416,898 B); county:42101 738 → 465; cd119:4203 716 → 448; Philadelphia city fits at 284 ms (969 at 4×), 1,839 → 1,567 KB (pulls cousub/42 732,703 + place/42 363,149 for one outline); senator A000360 1,473 → 865 (us.json.gz); France 1,127 → 880; Ontario 1,653 → 1,126 (135 requests); TX people 1,379 → 962. 8913 still loads us.json.gz on a PA filter (1,292 KB).

### Big brand profiles (time to fit / max long task, ms)
| | 8890 cpu1 | 8890 cpu4 | fix C v1 cpu1 | fix C v1 cpu4 | fix C v2 (grid index + draw after fit) cpu1 | v2 cpu4 |
|---|---|---|---|---|---|---|
| 7-Eleven (54,073 pts) | 726 / 346 | 2,826 / 1,293 | 1,234 / 92 | 5,364 / 418 | 1,261 / 81 | 4,982 / 320 |
| McDonald's | 540 / 230 | 2,102 / 858 | 355 / 63 | 1,423 / 534 | 336 / 56 | 1,250 / 417 |

One `L.circleMarker` per point causes 0.9–1.3 s long tasks at 4×. A single canvas grid layer cuts long tasks by 3–4× and makes McDonald's about 40% faster to fit, but 7-Eleven gets **slower** to fit (726 → 1,261 ms) with both prototypes. The cause was not isolated in this pass (long tasks are small, so the time goes to many medium tasks or arc drawing at the fitted view). Don't adopt it as-is. Profile it, or ship points as PMTiles or a pre-binned per-tile index.

## 5. Static analysis
- Manifest: the sha256 table is 104,300 B raw, about 48.5 KB of the manifest's ~66 KB gz. Without sha256 and bbox_fixes, br drops from 48,409 to 10,447 (−38 KB) and gz from 62,461 to 14,842.
- dex.json, columnar with a dictionary: raw 3,222,370 → 1,544,710; br 132,979 → 105,274; gz 192,512 → 165,662; node JSON.parse 26.7 → 5.6 ms. 8913 already defers the full dex until after boot.
- PMTiles tile cache (`Map`) is unbounded. Thumbnails are hotlinked from Wikimedia.

## 6. UX findings (from code, 8890)
- `#q` runs commit() and a full scan of 18,642 rows on every keystroke, with no debounce and no incremental narrowing. render() re-renders open menus, which rescans DEX for counts.
- **Map/list are not in sync:** the home map draws no institution points for list results (only profiles do). There are no CD or postal Geo filters on 8890 (8913 has postal search and profiles but no CD filter and no list points). Both are G requirements.
- A "Loading…" state exists only in the profile. Lists page at 120 via IntersectionObserver (fine). People and related sections stop at 100 with no "show more". Geo menu is capped at 40/80/120.
- The state outline always comes from `us-state-2024/us.json.gz` (416,641 B), even though the states PMTiles already contains the shape.

## 7. Fixes tried in scratch (8930)
- **A, lazy county tiles** (add the county layer only when a US state is filtered and no profile is open): home county tiles 421.9 → 0 KB; home wire 829.9 → 407.4 KB; requests 41 → 26; settled 10,677 → 8,316 ms (perf.mjs throttled). Already present in fix21 (8913).
- **B, state outline from states PMTiles**: Geo pick PA 675.5 → 268 KB and 152.3 → 109.7 ms; PA filter 1,328 → 911 KB, ready 211.5 → 171.5 ms. Same visual (shot-PA-8890.png vs shot-PA-8930.png). Not yet in 8913.
- **C, canvas points**: mixed, see §4.

## 8. Database note (read-only)
The app reads no DB at runtime. `ultredex_main` (94 MB) still has POINT geometry columns: `dex.geo_unit.label_pt` (3,631 non-null, 103 kB), `dex.org_location.geom` (6,120 rows, 173 kB, plus a 248 kB GiST index) and `dex.person_location.geom` (0 rows). This conflicts with the "Postgres never stores geometry" rule. Left for G. Nothing was changed.

## 9. For G
1. Fold fix21's lazy counties and boot slimming into main, and adopt fix B (state outline from PMTiles).
2. Map/list sync (list results as points) plus CD and postal Geo filters: required, but missing on 8890 and 8913.
3. Big-brand points approach (points PMTiles vs a binned canvas layer); this needs a build.
4. POINT columns in ultredex_main: keep them, or convert to lat/lon numerics or drop them (a deletion or schema change, so G's call).
5. Whether `app.js.map` should be public.
6. Hashed app shell plus immutable (or ETag/304); a server change.
