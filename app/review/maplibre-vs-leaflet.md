# Leaflet vs MapLibre GL with PMTiles: prototype comparison (udx.027, step 2)

**Status.** This is a review only. The app is not switched, and no prototype code is in the app.

- **Prototype:** `/workspace/ultredex/proto/maplibre/`, served on 127.0.0.1:8899 by `server.mjs` (node http with Range support; it does **not** compress, same as the app today).
- **Harness:** `measure.mjs`.
- **Raw results:** `results/measure.json`, `results-measure.log`, screenshots `results/*.png`.
- **Date:** 2026-10-29 (America/New_York).
- **Numbers:** all measured, except those marked ≈. KB = 1,000 B.

## Setup

**Same data on both pages.** Both use Geo's PMTiles:

- `states/tiger2024/states_2024.pmtiles`
- `counties/tiger2024/county_2024.pmtiles`
- `cd/cd119/ushouse_cd119.pmtiles`

Both open on the same view: PA, 40.9 −77.8, Leaflet z6, which is MapLibre z5 because MapLibre uses 512 px tiles.

**Same style, following G's rules:**

- Grey fill with white 1 px seams.
- A dark outline drawn **only** for the selected feature (`sel=county:42101` Philadelphia, `sel=cd119:4203` PA-03).
- A floating layer menu (`#menu`) over the map.

**The two stacks:**

- **Leaflet page:** Leaflet 1.9.4 with the app's own PMTiles/MVT canvas `GridLayer` reader (a copy of `src/web/pmtiles.ts`).
- **MapLibre page:** MapLibre GL 6.16.0 (ESM build) with `pmtiles` 4.5.0 (`pmtiles://` protocol). The style has one fill layer and one line layer per source, plus a `-sel` line layer filtered by id.

**Throttling and runs:**

- Same throttled profile as `qa/perf.mjs`: Chromium headless, 412×823 @1.75, CPU 4×, Lighthouse "Slow 4G" (562.5 ms RTT, 1,474.56 Kbps down).
- 5 runs per library, each in a fresh browser, median reported.
- Pan/zoom: 6 drags + 6 wheel zooms, sampling rAF and long tasks.

**WebGL caveat, which matters for the fps numbers:** headless Chromium on the box has no GPU, so WebGL ran on **SwiftShader** (CPU-emulated, `ANGLE … SwiftShader driver`), with the CPU also throttled 4×. Leaflet's 2D canvas is also software-rendered here, but it doesn't depend on a GPU the way WebGL does. **The MapLibre fps and frame-time numbers are a worst case, not what a phone GPU would give.**

## Results (median of 5)

| | Leaflet + app PMTiles reader | MapLibre GL + pmtiles |
|---|---|---|
| Library size, gzip -9 | **49.9 KB** (leaflet.js+css 46.0, reader+glue 3.9) | **462.7 KB** (main thread mjs+css 305.7, worker 148.0, pmtiles+glue 9.0) |
| Library size, brotli q11 | **43.5 KB** | **379.1 KB** |
| Library size, raw | 171.0 KB | 1,721.4 KB |
| Library evaluated (tLib) | 2,137.8 ms | 7,816.7 ms |
| FCP | 2,260 ms | 8,008 ms |
| First map frame with data | **4,651.2 ms** | **10,188.6 ms** |
| Map ready (all visible tiles drawn / `idle`) | **6,084.1 ms** | **11,593.7 ms** |
| Load long tasks: count, max, TBT | 1, 72 ms, 22 ms | 2, 128 ms, 83 ms |
| Bytes on the wire at ready (uncompressed server) | 334.5 KB | 1,485.8 KB |
| Bytes on the wire after pan/zoom | 498.8 KB | 1,485.8 KB (no new tiles needed; 512 px tiles at one zoom lower) |
| Pan/zoom fps | **59.7** | **21.7** (SwiftShader) |
| Pan/zoom frame p50 / p95 / max | 16.7 / 16.8 / 33.4 ms | 16.8 / 100 / 199.9 ms (SwiftShader) |
| Long tasks during pan/zoom | 0 (one run had 1 of 65 ms) | 0 (one run had 1). GL work runs off the measured main-thread tasks, which is why the frames are slow while long tasks stay at 0. |
| JS heap after GC, main thread, at ready → after pan/zoom | 3.5 → 4.6 MB | 5.3 → 5.9 MB (worker heaps not included) |
| Browser process-tree PSS over about:blank, at ready → after pan/zoom | +99.2 → +173.3 MB | +130.5 → +149.1 MB |

**Interpreting load time.** Both proto servers send files uncompressed, so load is dominated by bytes. MapLibre's 1.72 MB raw library costs about 5.7 s more before the first frame (tLib 7.8 s vs 2.1 s).

With brotli, the library gap would be 379.1 − 43.5 = 335.6 KB. That is ≈1.8 s more transfer on this 4G profile (≈, transfer only), plus parse and compile of ≈1.7 MB of JS at 4× CPU.

Either way, MapLibre alone (379 KB br) would use most of G's 400 KB boot budget. That holds unless it is loaded lazily, after the list is interactive.

## Rendering checks against G's rules

Pixel shares are measured on screenshots of the map area:

- **white** = seam pixels
- **dark** = selected-outline pixels

The `menu` checks confirm three things: `#menu` is on top (`elementFromPoint`), it sits over the map, and opening it doesn't change the map canvas.

| Check | Leaflet, Chromium 412 / 1280 | MapLibre, Chromium 412 / 1280 | Leaflet, WebKit 412 | MapLibre, WebKit 412 |
|---|---|---|---|---|
| County white seams (share of pixels) | 2.5% / 2.1% ✓ | 5.2% / 4.6% ✓ (seams look heavier: 1 CSS px antialiased at DPR 1.75) | 3.3% ✓ | **0.9%** ✗ in the timed run: county tiles not yet drawn (see below) |
| CD white seams | 1.4% / 1.1% ✓ | 2.5% / 2.1% ✓ | 1.6% ✓ | 1.9% ✓ |
| Outline only when selected, county (dark: none → Philadelphia) | 0 → 0.032% / 0 → 0.011% ✓ | 0 → 0.034% / 0 → 0.011% ✓ | 0 → 0.032% ✓ | 0 → 0.034% ✓ |
| Outline only when selected, CD (dark: none → PA-03) | 0 → 0.020% / 0 → 0.007% ✓ | 0 → 0.020% / 0 → 0.007% ✓ | 0 → 0.020% ✓ | 0 → **0** ✗ in the timed run |
| Menu floats over the map, map unchanged | ✓ / ✓ | ✓ / ✓ | ✓ | ✓ |
| Page errors | 0 | 0 | 0 | 0 |
| WebGL | n/a | WebGL2, SwiftShader | n/a | WebGL2, renderer "Apple GPU" (WebKit's masked string) |

Selected-outline sizes match between the two libraries, so both draw the same features. MapLibre's seams cover about 2× the pixels of Leaflet's at the same nominal 1 px width. G may want 0.5–0.75 px in MapLibre to match the current look.

**WebKit anomaly.** I re-ran MapLibre in WebKit with a 4 s wait after `idle`, and `areTilesLoaded()` returned true (`results/webkit-maplibre-412-*-recheck-4s.png`).

- **What improved:** counties and the PA-03 outline now render.
- **What is still wrong:** one tile area at the lower left (x < 163 px, y > 372 px at 412 px wide) shows only the state fill, with no county or CD seams.
- **In the timed run:** the captures came before county tiles were drawn.

Leaflet in the same WebKit build renders completely. This is Playwright's Linux WebKit with software GL, not iOS Safari, so it is **not evidence of an iOS bug**. It does mean MapLibre needs a real-device check before any switch.

## WebKit / iOS (WebGL) considerations

- **WebGL context.** MapLibre needs a WebGL context. MapLibre 5+ requires WebGL2 (Safari 15+ has it). iOS Safari limits the number of live WebGL contexts and drops them under memory pressure, so the app must handle `webglcontextlost` and restore. Leaflet's canvas/SVG has no such failure mode.
- **Memory.** iOS caps the memory of a single tab. Measured on desktop, MapLibre used +130.5 MB PSS at ready, against +99.2 MB for Leaflet. After pan/zoom, Leaflet grew to +173.3 MB, while MapLibre was at +149.1 MB. No iOS device measurement was possible here.
- **Workers and CSP.** MapLibre runs a separate worker (`maplibre-gl-worker.mjs`, 148 KB gz). That needs the worker URL served same-origin, and a CSP that allows `worker-src 'self'` (or blob URLs). Safari supports module workers from 15.
- **Real-device testing needed.** The WebKit tile gap above, the pan/zoom fps, and memory all need checking on a real iPhone (Safari + WKWebView). Headless Linux WebKit and SwiftShader can't stand in for that.
- **Mobile Safari gestures.** MapLibre handles pinch and rotate itself. Rotation and pitch should be disabled (`dragRotate: false`, `touchPitch: false`) to keep the current flat map.

## Migration effort (≈)

Leaflet use in the app is narrow:

- `src/web/main.ts`: 12 references in 1,058 lines. It uses `L.map`, `L.geoJSON` ×3, `L.featureGroup` ×2, `L.circleMarker`, `L.canvas`.
- `src/web/pmtiles.ts`: one `L.GridLayer`.

A switch would need these changes:

1. Replace `pmtiles.ts` with the `pmtiles` protocol and a style (≈ removes 252 lines, adds ≈60 style lines).
2. Port profile shapes (`L.geoJSON`) to GeoJSON sources and layers, store points (`L.circleMarker`) to a circle layer, and fit and selection to `fitBounds` / `setFilter`.
3. Re-check Alaska's date-line unwrap and the RFC 7946 bbox handling (udx.020/024), `window.__fit`, the floating-menu layout, and the phone sheet.
4. Update `bugs.mjs` and `qa.mjs` checks that read Leaflet DOM (`.leaflet-*`).

**Estimate:** ≈2–3 builds of work (renderer swap, shapes and points, QA port), plus a real-device pass. The risk is mainly WebKit/iOS and the boot-size budget.

## Recommendation

**Stay on Leaflet for now. Don't switch.**

1. **Library cost.** On the measured profile, MapLibre costs 8.8× the library bytes (379 vs 43.5 KB brotli). That alone nearly fills G's 400 KB boot budget, and it delays the first map frame (10.2 s vs 4.7 s uncompressed; ≈+1.8 s with brotli).
2. **Leaflet already meets the frame budget here.** In this prototype Leaflet + PMTiles hits ~60 fps (59.7) with no long tasks during pan/zoom. That is in this prototype (3 layers, no app UI). The app's 54.4 fps and 103 ms tasks come from its own extra work, which build 12 in `PERF.md` targets.
3. **Rendering parity.** MapLibre rendered all of G's rules correctly in Chromium. It showed an unexplained missing-tile area in WebKit, and it can't be judged on fps without a GPU.

**When to revisit:** MapLibre would make sense if the map needs things Leaflet does badly, such as many more layers, data-driven styling of thousands of features, labels, rotation, or 3D. Even then, load it lazily (after the list is interactive) and take a real-iPhone measurement first.

**Cheaper next steps for the current gaps:**

- PERF.md build 2: no county tiles before a state is picked.
- PERF.md build 3: state outline from PMTiles.
- PERF.md build 12: tile decode and draw in a worker or OffscreenCanvas.
