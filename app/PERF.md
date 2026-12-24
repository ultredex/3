# Ultredex performance budgets

Set in udx.027. Baseline: build udx.026 (snapshot `udx026`) served by `app-fix7` on 127.0.0.1:8898, measured 2026-10-29 (America/New_York).
Raw results: `/workspace/ultredex/logs/udx027/perf-baseline-udx026.{log,json}` and `perf-baseline-udx026-lighthouse-run1.json`.
Every number below is measured unless it is marked ≈. KB = 1,000 bytes.

The budgets are enforced by `qa/perf.mjs`, which `qa/run-all.sh` runs after `bugs.mjs` and `qa.mjs`. The limits live in `qa/perf-budgets.json`.

## 1. How it is measured

- **Engine.** Playwright 1.56.1 Chromium (headless shell 1194). Perf is Chromium-only because CDP throttling isn't available in WebKit.
- **Device and throttling.** This is Lighthouse's mobile profile:
  - Moto G Power viewport, 412×823 @1.75, touch.
  - CPU slowed 4× (`Emulation.setCPUThrottlingRate`).
  - "Slow 4G" through `Network.emulateNetworkConditions`: 562.5 ms RTT, 1,474.56 Kbps down, 607.5 Kbps up. A 4 MB localhost transfer took about 24.5 s, which confirms it applies to localhost.
- **No external requests.** Every request that isn't to 127.0.0.1 is aborted. Wikimedia thumbnails are therefore blocked and not counted.
- **Runs.** Each metric takes 5 runs by default (`UDX_PERF_RUNS`) and the median is used. Each cold run uses a fresh browser context with the cache disabled.
- **Steps.** `UDX_PERF_ONLY=boot,cold,search,profile,panzoom,lh` picks which steps run.

| Step | What it measures |
|---|---|
| `boot` | Fetches every file the home page needs before it is usable: `/`, leaflet.css, app.css, leaflet.js, app.js, current.json, the manifest, and the manifest's boot files (dex search, people search, topics, geo-index). It compresses each one in node (gzip level 6, brotli q11) and records the `Content-Encoding` the server actually sent. |
| `cold` | Loads the home page cold under throttling. Probes injected at page init record:<br>• FCP and LCP (PerformanceObserver)<br>• long tasks<br>• **ready**: the moment `body[data-ready="1"]` is set, which happens after all boot data is parsed and the list is rendered<br>**interactive** is the later of ready and the end of the last long task that starts before ready + 3 s. **TBT** counts long tasks before ready. Wire bytes come from CDP `Network.loadingFinished`. After that the run waits for 2 s of network quiet (cap 120 s) and records the tiles fetched for the home map, from resource timing, split by layer. |
| `search` | Uses a warm page. For each keystroke it measures from the keydown event's `timeStamp` to the next paint after the results DOM changes. Paint is taken as MutationObserver → rAF → setTimeout 0. Keys are 450 ms apart.<br>• Dex search (`#q` → `#list`): phila, starb, washi, montg, hartf<br>• Geo menu (`#gq` → `#geoMenu`): penn, montg, dona, harr, ontar<br>That gives 47 keystrokes per run once the dedup of identical results is applied. |
| `profile` | Measures from `pointerdown` on a list row until `#profile h1` is visible and the map fit (`window.__fit`) is set. It covers rows 0–4 in the Dex view and rows 0–4 in People. Each row is opened once (the first open, which includes the profile and shape fetch), then closed with Back, then opened again (the warm open, where files are cached in memory). |
| `panzoom` | Opens the PA map (`#s=` state 42) with counties and records the idle frame interval. During the interaction it samples rAF frames and long tasks. The interaction is 6 mouse drags (20 steps, 16 ms apart) followed by 6 wheel zooms (±240, 700 ms apart). fps = frames ÷ duration. Slow frames are those over 2× the idle frame. |
| `lh` | Runs Lighthouse 13.6.0 (`/workspace/qa-tools/lighthouse`) through its node API with chrome-launcher, on the same Chromium. It uses the default mobile preset with simulated throttling. Chrome runs with `--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1`, so the run is fully offline. 5 runs, median. Run 1's full LHR is saved next to the JSON. Set `UDX_PERF_LH=0` to skip. **Lighthouse ran offline with no runtime errors.** |

**Pass, warn and fail.** Each budget has a **target** and a **limit**.

- The target is G's budget, or a tighter number where the baseline already beats G.
- The limit is the regression line: a median worse than the limit **fails the build**, and `run-all.sh` exits 1.
- A median between the limit and the target is a **WARN**, meaning a known gap that a follow-up build has to close. `UDX_PERF_STRICT=1` turns those warnings into failures.
- A budgeted metric that is not measured while its step ran also fails.

**How the limits are set.**

- Where the baseline already meets the target, the limit is the target: a little headroom over the measurement, and never looser than G.
- Where the baseline misses the target, the limit is the baseline plus a small noise margin, so the build still fails if anything gets worse.
- Limits are only ever lowered as gaps are closed. Raising one needs a note here.

## 2. Budgets

| Metric (`perf-budgets.json`) | G's budget | Baseline udx.026 (median of 5) | Target | Limit (fails if worse) | Status |
|---|---|---|---|---|---|
| `boot_gzip_kb`: JS+CSS+data+HTML at boot, gzip -6 | ≤ 400 KB | **452.4 KB** (JS 65.7, CSS 7.0, data 378.8, HTML 0.9) | 400 | 457 | ✗ gap |
| `boot_wire_kb`: bytes actually sent at boot | (≤ 400 KB) | **4,002.3 KB**, 11 requests, 0 of 11 compressed | 400 | 4,045 | ✗ gap |
| `home_county_tiles_kb`: county tiles fetched on the home map with no state picked | — | **421.9 KB** (of 465.6 KB of tiles in 30 requests) | 0 | 430 | ✗ gap |
| `fcp_ms` | < 1,500 ms | **1,504 ms** (runs 1,492–1,540) | 1,500 | 1,650 | ✗ just over |
| `interactive_ms`: ready, data loaded and list usable | < 2,500 ms | **24,470.5 ms** | 2,500 | 25,500 | ✗ gap |
| `lh_score`: Lighthouse mobile performance | ≥ 90 | **96** (runs 98, 96, 96, 96, 96) | ≥ 94 | ≥ 94 | ✓ |
| `search_keystroke_ms`: Dex search | < 100 ms | **111.9 ms** | 100 | 125 | ✗ gap |
| `search_keystroke_p95_ms` | < 100 ms | **148.1 ms** | 100 | 180 | ✗ gap |
| `geo_keystroke_ms`: Geo menu | < 100 ms | **45.1 ms** (p95 51.2) | 60 | 60 | ✓ |
| `profile_warm_ms` | < 300 ms | **126.5 ms** | 160 | 160 | ✓ |
| `profile_warm_max_ms`: worst warm open per run | < 300 ms | **222.1 ms** (one open of 50 took 455 ms, in run 1) | 300 | 300 | ✓ at the median; one outlier |
| `panzoom_frame_p95_ms` | 60 fps | **16.8 ms** (idle frame 16.7) | 17.5 | 17.5 | ✓ |
| `panzoom_fps` | 60 fps | **54.4** (4.2% slow frames, max frame 150 ms) | 58 | 51 | ✗ gap |
| `panzoom_longtask_max_ms` | no long task > 50 ms | **103 ms** (runs 87–116) | 50 | 130 | ✗ gap |
| `panzoom_longtasks`: count | 0 | **8** (runs 6–8) | 0 | 11 | ✗ gap |
| `load_page_errors` | — | 0 | 0 | 0 | ✓ |

**Confirmation run (2026-10-29, `qa/run-all.sh udx027 8898`, `logs/udx027/`).** bugs.mjs 0 fail in both engines at all 5 widths, qa.mjs 160/160 in each engine, perf exit 0: 7 PASS, 9 WARN (the known gaps above), 0 FAIL, `DONE rc=0`. Medians: boot 452.4 KB gz, FCP 1,496 ms (baseline 1,504 ms: FCP sits on G's 1,500 ms line and flips between pass and warn with noise), interactive 24,500.5 ms, Lighthouse 96, Dex search 114.3 ms (p95 153.6), Geo 47.3 ms, warm profile 122.1 ms (worst 214.4), pan/zoom 54.3 fps, frame p95 16.8 ms, 6 long tasks up to 101 ms. **Gate check:** with `boot_gzip_kb.limit` set to 440 temporarily, `UDX_PERF_ONLY=boot node perf.mjs` printed `FAIL … regression` and exited 1; the file was then restored.

Other measured values, logged but not budgeted:

- **Cold load:**
  - LCP 2,600 ms
  - load TBT 95 ms
  - longest load task 145 ms
  - home map settled 29,931.5 ms, 4,469.1 KB, 41 requests
- **Profiles:** first open 1,762.3 ms (this includes fetching the per-state shape file over throttled 4G).
- **Boot size:** brotli would cut boot to **328.5 KB**, which is under G's 400 KB; raw it is 3,999.5 KB.
- **Lighthouse medians:**
  - FCP, LCP and Speed Index 2,250.8 ms
  - TBT 12.5 ms
  - TTI 4,268.3 ms
  - CLS 0.007
  - total bytes 4,469.1 KB

**Lighthouse's 96 hides the real problem.** Lighthouse scores first paint and the main thread. The page shell paints at about 1.5 s and its scripts are small, so the score is high. But the list is not usable until the 4.0 MB of uncompressed boot data has arrived, about 24.5 s on throttled 4G. That is why `interactive_ms` (which uses our `data-ready` signal) is budgeted next to the Lighthouse score.

At 1,474.56 Kbps, 4,002 KB takes ≈21.7 s of pure transfer. Serving the same files with brotli (328.5 KB) would take ≈1.8 s, before RTTs.

## 3. Architecture goals: audit

| Goal | Verdict | Evidence |
|---|---|---|
| Boundaries from Geo's PMTiles, visible tiles only | **Partly met** | **Met:**<br>• The home map draws states, counties and CDs from Geo's PMTiles (`src/web/pmtiles.ts`, an `L.GridLayer` that requests only the visible z/x/y).<br>• Canada outlines come from PMTiles by id.<br>**Not met:**<br>• The county layer is fetched on the home map even before a state is picked: 421.9 KB of 465.6 KB of tiles, none of them drawn as counties.<br>• Picking a state outlines it from the national `geo/us-state-2024/us.json.gz` (416,641 B for one outline) instead of from the states PMTiles by id. |
| Profile shapes as small simplified GeoJSON | **Not met** | Profiles load **whole per-state** s002 files, not a file per feature. Examples: county/42 is 45 KB; place/42 is 363 KB; cousub/42 is 732 KB; place/06 is 724 KB; the largest cousub file is 1.31 MB. One profile can pull ~0.4–1.3 MB for one outline, which shows in the 1,762 ms first open. |
| Store points in per-state or per-brand chunks, on demand | **Partly met** | **Met:** points are split per brand (`pts/`, 69 files) and loaded only when a brand profile opens.<br>**Not met:** the files are raw JSON (largest 575,682 B) served uncompressed, and there is no per-state split for large brands. |
| No geometry in Postgres | **Met by the app, not yet by the DB** | The exporter and app read no geometry from Postgres. Shapes come from Geo files and static packs (`geo/geo_geom-v3-20261020.tsv.gz`, `points/…tsv.gz`, see udx.026).<br>The local DB `ultredex_t3s` still holds geometry. A read-only check found:<br>• `dex.geo_unit.label_pt`: 3,631 points<br>• `dex.org_location.geom`: 6,009 points<br>• `v3import.unit_geom`: 7,262 MULTIPOLYGONs, 6.4 MB<br>• `v3import.entity_location.geom`: 222,788 points, 80 MB<br>PostGIS is installed. This is flagged to the DB owner and not changed here. |
| Lazy-load Leaflet and images | **Partly met** | **Not lazy:** Leaflet is a blocking `<script>` loaded at boot, 42.7 KB gz (plus 3.5 KB gz CSS), although the list is usable without it.<br>**Lazy:** images use `loading="lazy"`. But they are hotlinked to Wikimedia (an external dependency, so blocked in QA and not measurable offline) rather than self-hosted. |
| Brotli for static files | **Not met** | The Hono static server sends `Content-Encoding: identity` for all 11 boot files (`boot_served_compressed_files = 0`), and the same goes for tiles, shapes and points. Brotli q11 would cut the boot set from 3,999.5 KB to 328.5 KB. |

Other gaps the measurements show:

- **dex search index:** `dex.65a01b9e.json` is 2.83 MB raw (166.3 KB gz) and is loaded at boot. It is 70% of the raw boot bytes.
- **Manifest:** 163.6 KB raw (62.1 KB gz), of which ≈104 KB is the `sha256` table, which the client doesn't need at boot.
- **app.js:** built with `minify: false`, so 77.5 KB raw and 22.9 KB gz.
- **Caching:** app.js and leaflet.js have unhashed names with `Cache-Control: no-cache`, so every visit revalidates them.
- **Pan/zoom:** long tasks of 87–116 ms come from drawing vector tiles on the main thread (canvas GridLayer).
- **Dex search:** keystrokes cost 111.9 ms at 4× CPU. The split between filtering and list rendering has not been profiled yet.

## 4. Proposed follow-up builds

One change each; none of these is built in udx.027.

| # | Proposed build | Closes | Expected effect |
|---|---|---|---|
| 1 | Precompressed static files: build `.br` and `.gz` next to each asset and data file, and serve them by `Accept-Encoding` with `Vary` | Brotli; `boot_wire_kb`; `interactive_ms` | Boot wire 4,002 KB → ≈330 KB (brotli as measured); ready ≈24.5 s → a few seconds (≈) |
| 2 | Fetch no county tiles until a state is picked | Visible tiles only; `home_county_tiles_kb` | −421.9 KB on the home map |
| 3 | Outline the picked state from the states PMTiles by id, not from `us-state-2024/us.json.gz` | PMTiles boundaries | −416.6 KB per state pick |
| 4 | Small per-feature (or ≤ ~50 KB chunk) simplified profile shapes, or PMTiles id outlines | Small simplified GeoJSON | First profile open: −0.05–1.3 MB of fetch |
| 5 | Minify app.js (esbuild `minify: true`) | Boot JS | Gzip saving to be measured |
| 6 | Load Leaflet lazily, after first paint or when the map first shows | Lazy Leaflet | −46.2 KB gz from the critical path |
| 7 | Slim the boot manifest: move `sha256`, `bbox_fixes` and the review tables to a lazy file | `boot_gzip_kb` | Manifest 62.1 KB gz → smaller (to be measured) |
| 8 | Split or lazy-load the dex search index (load by prefix or kind, or a compact columnar index) | `boot_gzip_kb`, `interactive_ms`, `search_keystroke_ms` | Biggest single boot file, 166.3 KB gz |
| 9 | Compress the pts chunks and split large brands per state | Per-state store points | Largest pts file is 575.7 KB raw |
| 10 | Self-host (or proxy and cache) thumbnails | Lazy images, offline | Removes the external dependency on Wikimedia |
| 11 | Hashed asset names with `Cache-Control: immutable` for app.js, app.css and leaflet | Repeat visits | Removes revalidation round-trips |
| 12 | Cut pan/zoom long tasks: decode and draw tiles off the main thread (worker or OffscreenCanvas), or switch renderer (see `review/maplibre-vs-leaflet.md`) | `panzoom_longtask_max_ms`, `panzoom_fps` | Goal: no task > 50 ms |
| 13 | Make Dex search incremental: filter the previous result set while the query grows, and diff the list instead of rebuilding it | `search_keystroke_ms` | 111.9 ms → < 100 ms (to be measured) |

Builds 1, 2, 7 and 8 together should bring `boot_gzip_kb` under 400 and `interactive_ms` toward 2.5 s. Lower each limit in `perf-budgets.json` to the new measurement as each build lands.

## 5. Running it

```
qa/run-all.sh <tag> [port]                    # bugs + qa in both engines, then perf; exit 1 on any failure
cd qa && UDX_URL=http://127.0.0.1:8898 node perf.mjs   # perf only (≈7 min with Lighthouse)
UDX_PERF_ONLY=boot,search UDX_PERF_RUNS=5 node perf.mjs
UDX_PERF_STRICT=1 node perf.mjs              # also fail on gaps (over target)
```

## 6. udx.033: Precompressed static (2026-10-29, 8901, `/workspace/ultredex/logs/udx033/perf.log`, one perf run, 5 cold boots)

`tools/precompress.mjs` writes `.br` (q11) and `.gz` (-9) next to every compressible app/snapshot file (originals kept); `src/precompressed.ts` serves them by `Accept-Encoding` with the original Content-Type and `Vary: Accept-Encoding`, and falls back to the original for identity and Range requests.

| Metric | udx.027 baseline (udx.026) | udx.033 | Limit change |
|---|---|---|---|
| Usable list (`interactive_ms`, throttled phone) | 24,470 ms | 5,226 ms (median; runs 5,195–5,334) | 25,500 → 5,800 |
| Boot bytes over the wire (`boot_wire_kb`) | 4,002.3 KB | 362.9 KB (brotli) | 4,045 → 400 |
| FCP | 1,504 ms | 1,268 ms | unchanged |
| Lighthouse mobile | 96 | 100 | unchanged |
| `boot_gzip_kb` (computed gzip size, not wire) | 452.4 KB | 493.3 KB — **FAIL** vs limit 457 | **not raised** |

`boot_gzip_kb` already measured 493.3 KB on the fix9 base (udx.032 data, before any udx.033 change): the growth comes from the data builds udx.028–032, not from this build (udx.033 does not change the snapshot or app.js contents). The limit stays at 457 per the "never loosen" rule; udx.034–040 (manifest slim, search index split, minify, lazy Leaflet) must bring it back under. Raw boot is 4,400 KB; brotli boot 359.7 KB.
