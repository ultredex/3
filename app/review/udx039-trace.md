# udx.039 trace: what the pan/zoom long tasks were

Setup: app-fix13 on 127.0.0.1:8905 at 3992f2e (udx.040). This is perf.mjs's pan/zoom measure, reproduced in `qa/trace-panzoom.mjs`: a 412 px phone at 1.75x on Slow 4G with 4x CPU, PA picked, 6 drags and 6 wheel zooms. The trace was a Chromium devtools.timeline trace plus a V8 CPU profile sampled every 200 µs. Raw files are in `logs/udx039/trace-base.*`. Analysis scripts: `qa/trace-analyze.mjs` and `qa/trace-commits.mjs`.

## Baseline (udx.040 code)
- Trace run: 53.2 fps, 8 long tasks, max 95 ms. There were 11 RunTasks over 50 ms on CrRendererMain.
- **Where the time went: compositor `Commit`.** Commit was 2,217 ms of main-thread time across 595 commits. The long ones ran 60-95 ms and had no JS under them. The CPU profile shows `(program)` / native, 228 ms of the 379 ms sampled inside long tasks.
- Canvas `fill` on tile draws was 45 ms. Leaflet zoom-end and tile bookkeeping (`_onZoomTransitionEnd`, `_pruneTiles`, `_tileReady`) were under 10 ms in total.
- PMTiles decode/gunzip barely registered: `DecompressionStream Inflate` was 7 ms in total, and MVT decode didn't appear in the long-task samples.
- App code (list, labels, markers, search) was under 5 ms inside long tasks.
- Cause: every new tile canvas is 448x448 (256 px × devicePixelRatio 1.75, 3.06x the pixels of 1x), and each committed frame has to hand those bitmaps to the compositor. A zoom adds a full screen of new tiles on 2 layers at once, which makes the 60-95 ms Commits. The udx.027 prototype (59.7 fps) ran the same reader at 1x.

## Experiments (one trace run each, noisy, ±1-2 fps)
| Change | fps | long tasks (max ms) |
|---|---|---|
| none | 52.2 / 53.2 | 6 (84) / 8 (153) |
| no backdrop-filter on bars | 53.7 / 54.5 | 7 (112) / 5 (89) |
| list panel hidden | 55.1 / 52.7 | 4 (74) / 7 (99) |
| `will-change:auto` on tiles | 52.2 / 53.6 | 4 (116) / 8 (83) |
| no tile fade | 55.0 / 55.5 | 7 (217) / 8 (216) |
| points layer removed | 54.0 / 53.9 | 4 (80) / 5 (104) |
| lazy getContext (empty tiles get no canvas backing) | 53.2 (perf.mjs, 3 runs) | 7 (79-104) |
| tile canvas dpr 1.5 | 54.2 / 55.7 | 4 (74) / 6 (85) |
| tile canvas dpr 1.25 | 56.9 / 57.3 | 4 (104) / 2 (76) |
| **tile canvas dpr 1** | **59.3 / 58.9 / 58.8** | **0 / 1 (53) / 0** |

Only canvas pixel size moved the numbers. A Worker + OffscreenCanvas would move drawing (about 45 ms) off the main thread, but each tile would still be a hi-DPI bitmap to commit, so it wouldn't fix the Commits. It wasn't built.

## Fix (udx.039: 1x map tile canvases)
`src/web/pmtiles.ts`: tile canvases use `TILE_DPR = 1`, and a tile gets a 2D context only once it draws its first styled feature. No Worker or OffscreenCanvas is needed, so the WebKit fallback question doesn't come up. The same code runs in both engines.

Tradeoff: on hi-DPI screens, the flat fills and 1 CSS-px white seams are drawn at 1x and upscaled, so seams look slightly softer. They stay white, with the same CSS width. Outlines, points and labels are unchanged: they're Leaflet SVG/canvas renderers outside this layer. If G wants crisp hi-DPI seams back, a follow-up could re-draw settled tiles at full DPR one per idle callback after `moveend` (≈ a few ms of commit each).

## Result (perf.mjs, 5 runs each, medians)
| Metric | udx.040 trace baseline | udx.039 run 1 | udx.039 run 2 |
|---|---|---|---|
| pan/zoom fps | 53.2 (trace); budget baseline 54.4 | 59.1 | 58.6 |
| p95 frame | 16.8 ms | 16.8 ms | 16.8 ms |
| long tasks (max) | 6-8 (up to ≈100-150 ms) | 0 (0 ms) | 0 (0 ms) |
