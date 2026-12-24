# Usable list profile (udx.039 on fix14/8906): why ≈3.83 s, and what gets it to 2.5 s

Profile only; no app code changed. 2026-10-30, Chromium (qa/node_modules Playwright), same conditions as `qa/perf.mjs` cold step:
Moto G Power viewport (412x823 @1.75), Slow 4G (562.5 ms latency, 1,474.56 Kbps down = ≈184 KB/s), CPU 4x, cache off, non-loopback aborted.

## What "usable list" measures
`qa/perf.mjs` `coldOnce()`: `interactive_ms = max(ready, end of the last long task that starts before ready + 3 s)`, where
`ready` = the moment `body[data-ready="1"]` is set at the end of `boot()` (src/web/main.ts:1189), after: current.json → manifest →
`Promise.all(dex-head, people, topics, geo-index)` → index maps → `render()` (list) → `fitGeo()` → `drawMap()` if Leaflet is already
there. In all 3 baseline runs no long task ran after ready, so **usable list = ready**. (That changes once data arrives sooner; see build 2.)

## Raw data
`/workspace/ultredex/logs/usable-profile/` (outside the repo):
- `profile-usable.mjs`: the capture script (3 cold runs, devtools.timeline + v8 trace, 200 µs CPU profile, CDP network + Resource Timing, `Response.json` timing hook, list/ready/map marks).
- `run{1,2,3}-trace.json`, `run{1,2,3}-cpu.cpuprofile`, `run{1,2,3}.json` (waterfall, marks, long tasks).
- `analyze.mjs` → `analyze-run{1,2,3}.txt` (main-thread tasks ≥15 ms); `symbolize.mjs` → `symbolize-run{1,2,3}.txt` (CPU profile mapped to src via app.js.map).
- `experiment-preload.mjs` + `experiment-preload.log` (in-flight index.html rewrite experiment, see build 1).

Runs: ready 3,882 / 3,833 / 3,820 ms; interactive = ready in all 3; FCP 1,280 / 1,232 / 1,256 ms. (perf.mjs median at udx.039: 3,836 / 3,838 ms.)

## Waterfall (median of 3 runs, ms after navigationStart; source run{1,2,3}.json Resource Timing)

| Request | Starts | Ends | Wire | Raw | Waits on |
|---|---:|---:|---:|---:|---|
| `/` (HTML) | 0 | 572 | 1.0 KB | — | — |
| `/app.css` | 582 | 1,200 | 3.3 KB | 11.0 KB | HTML |
| `/app.js` | 583 | 1,286 | 18.7 KB | 53.3 KB | HTML |
| `/current.json` | 1,294 | 1,867 | 0.4 KB | 75 B | app.js run |
| `/lib/leaflet.css` + `leaflet.js` | 1,298 | 1,907 / 2,090 | 3.3 + 37.2 KB | 14.8 + 147.6 KB | first paint (udx.037) |
| manifest | 1,873 | 2,493 | 9.4 KB | 49.4 KB | current.json |
| dex-head | 2,499 | 3,106 | 2.4 KB | 28.5 KB | manifest |
| topics | 2,500 | 3,090 | 1.3 KB | 5.8 KB | manifest |
| **people** | 2,499 | 3,638 | **52.0 KB** | 473.9 KB | manifest |
| **geo-index** | 2,500 | **3,702** | **61.8 KB** | 277.1 KB | manifest |
| first list row in DOM | | 3,796 | | | |
| **data-ready (= usable list)** | | **3,833** | | | |
| states PMTiles (after ready) | 3,815 | 4,402 | 0.4 KB | | |
| full Dex index (idle, after ready) | 3,912 | 5,188 | 133.2 KB | 3,222.5 KB | `requestIdleCallback` |

## Phases (critical path, median run 2 timings; ms)

| # | Phase | From → to | ms | Share | Bound by | Source |
|---|---|---|---:|---:|---|---|
| 1 | HTML (1 RTT) | 0 → 572 | 572 | 15% | latency | run*.json nav |
| 2 | app.css/app.js download (1 RTT + 22 KB) | 572 → 1,286 | 714 | 19% | latency | run*.json |
| 3 | app.js parse/eval + first paint | 1,286 → 1,294 (FCP 1,256 is CSS-gated) | ≈10 | <1% | CPU | analyze-run2.txt (EvaluateScript 23 ms at 599 is the parser; app.js eval ≈5 ms) |
| 4 | current.json (1 RTT, 75 B) | 1,294 → 1,867 | 573 | 15% | **latency only** | run*.json |
| 5 | manifest (1 RTT + 9.4 KB) + JSON.parse 50 ms | 1,873 → 2,493 (+parse to ≈2,498) | 625 | 16% | **latency** | run*.json `json` hook |
| 6 | boot data: 4 files in parallel, 117.5 KB wire (1 RTT + ≈640 ms at 184 KB/s); people + geo-index are 97% of the bytes | 2,499 → 3,702 | 1,203 | 31% | **bandwidth** (+1 RTT) | run*.json |
| 7 | JSON parse of the 4 files | inside 6 (body streaming); people/geo `json()` resolve 31–36 ms after their last byte | ≈30 | 1% | CPU | run*.json `json` hook, 3,641 MinorGC task 28 ms |
| 8 | index build (STATE/COUNTY/TOPIC maps) + `render()` → first list | 3,713 → 3,796 | ≈80 | 2% | CPU | symbolize-run2.txt: `renderList` 76 ms incl (35 self), `dexResults` 21, `DEX_ORDER` sort (localeCompare) 20, `fmt` toLocaleString 17.5 (first-call ICU) |
| 9 | `fitGeo` + `drawMap` (Leaflet already loaded at 2,090) → data-ready | 3,796 → 3,833 | ≈37 | 1% | CPU | symbolize-run2.txt: `drawMap` 21.6 incl, `fitGeo` 8.9 |
| | **Total** | | **3,833** | | | |

Main thread total busy 0 → ready: **436 ms** of 3,833 ms (analyze-run2.txt); one long task (3,713–3,833, 119 ms: list render + map draw).
**≈89% of usable list is network: 4 serial round trips before the data starts (HTML → app.js → current.json → manifest ≈ 2,500 ms) plus a 1,200 ms bandwidth-bound data phase.** JSON parse, index build and list render together are ≈150 ms; Leaflet/map init is off the critical path today (it lands at 2,090–2,130, a 36 ms task, during the manifest wait).

**Critical path:** HTML (572) → app.js (714) → current.json (573) → manifest (625) → geo-index (1,203, slowest of 4, shares the pipe with people) → render + map (≈130) = 3,833 ms.

## Experiment: preload hints (no app change)
`experiment-preload.mjs` rewrites the served index.html in flight with `<link rel="preload" as="fetch" crossorigin>` tags.
A fulfilled HTML response skips DevTools throttling (saves ≈560 ms on its own), so compare against the control `ctl` (same fulfil path, no hints), not against the baseline. Medians of 3 runs (`experiment-preload.log`):

| Variant | FCP | ready | usable list (interactive) | Δ usable vs ctl |
|---|---:|---:|---:|---:|
| ctl (no hints) | 668 | 3,275 | 3,275 | — |
| ptr (current.json + manifest) | 688 (+20) | 2,348 | 2,348 | **−927** |
| all (current.json + manifest + 4 boot files) | 724 (+56; 776 in a 2-run rerun) | **1,708 (−1,567)** | 2,294 | **−981** |

With `all`, ready drops 1.57 s, but usable list only drops 0.98 s: Leaflet now arrives *after* ready, and the map's start + first draw runs as one 79–91 ms long task at ≈2,230–2,330, which perf.mjs counts (ready + 3 s window). So after build 1 the critical path is **Leaflet download → map init long task**, not data.
In the real (throttled-HTML) clock that is ≈ ready 2.27 s and usable ≈2.85 s with build 1 alone, ≈2.3 s once build 2 removes the map long task.

## Candidate builds (ranked; one change each)

| Rank | Build | Change | Est. saved (usable list) | Users see | Risk to other budgets |
|---|---|---|---:|---|---|
| 1 | **udx.047: Boot preload hints** | index.html gets `<link rel="preload" as="fetch" crossorigin>` for current.json, the manifest and the 4 manifest boot files (dex_head, people, topics, geo_index), written by the snapshot build step (or injected by `src/server.ts` from current.json; /api/health untouched). The app's `fetch()` reuses them (same URL, cors mode). Fallback if FCP suffers: hints for current.json + manifest only (≈−930 ms). | **≈−980 ms** (ready ≈−1,570 ms); ≈3.83 → ≈2.85 s | Nothing (list appears sooner) | FCP: +≈20–110 ms (measured, still ≈1.3 s < 1.5 s target); boot gz +≈0.3 KB; Lighthouse: likely same/up (earlier LCP); fps/search: none. index.html becomes snapshot-specific; stale hints only cost a wasted fetch; bugs test must check no double fetch. |
| 2 | **udx.048: Map start without a long task** | After build 1, split `startMap()`/`drawMap()` into ≤50 ms slices (yield between Leaflet eval, `L.map()`, `ensureTiles`/layer add, `fitGeo`), or preload `/lib/leaflet.js` so map init lands before ready. | **≈−550 ms** on top of 1 (usable → ready ≈2.3 s) | Nothing (map may appear a frame or two later) | fps/long tasks: neutral to better; FCP: none if split (preloading Leaflet instead costs ≈37 KB of shared bandwidth ≈+200 ms on ready). Only worth it after build 1; today it would save ≈0. |
| 3 | **udx.049: Lazy people index** | Drop `people` (52.0 KB wire, 473.9 KB raw) from the boot `Promise.all`; load it on People tab, office menu or idle (like the udx.034 lazy Dex). `PEOPLE` is used only by `peopleResults()` and the office menu counts (main.ts:241, 287). | **≈−280 ms** (bandwidth share of the 1,200 ms data phase; ≈−300 ms on ready after build 1) | People tab clicked in the first ≈1 s waits for its file (spinner/empty list for that moment) | boot gz −52 KB, boot wire −52 KB (good); profile warm (People): first open after load unaffected once loaded; tests that assume people at ready need a wait. |
| 4 | **udx.050: Slim geo-index at boot** | Split geo-index (61.8 KB wire, 277 KB raw) into a boot part (nation + states, used by the home list header and crumbs) and a lazy counties part (loaded on Geo focus, state pick, deep link, idle). 11 `GI.counties`/`COUNTY_BY_K` sites need the same "wait if needed" guard as udx.034. Snapshot (exporter) change, read-only against local 5544. | **≈−250 ms** | Nothing if guarded; Geo menu typed in the first ≈1 s waits for counties | boot gz down; Geo search 60 ms: none once loaded; medium risk (many call sites, deep links). |
| 5 | **udx.051: Cheaper first list render** | Cache one `Intl.NumberFormat` for `fmt` (first `toLocaleString` ≈17 ms), skip re-sorting the already-ordered dex-head rows (`DEX_ORDER` localeCompare ≈20 ms), and trim `renderList` work (76 ms incl). | **≈−40 ms** | Nothing | Dex search: must keep udx.040 results identical; low risk, small win. |

Recommended order: 1 → 2 → 3 (→ 4 only if still over 2.5 s). Estimated: ≈3.83 → ≈2.85 (1) → ≈2.3 (2) → ≈2.0 s (3). All ≈ estimates from the measurements above; each build re-measures with perf.mjs and a Tester pass.

Notes
- The full Dex index (133 KB wire, 3.2 MB raw) loads at idle after ready and is not on the path today. With build 1 it starts earlier; in the experiment its parse did not create a long task inside the window (long tasks seen: map init only).
- The 45 Wikimedia flag/seal requests at ≈3,840 ms (run 2) (seal thumbnails in the list) are aborted in QA and do not affect the metric; on a real phone they would compete for bandwidth after the list shows (not on the path to ready).
