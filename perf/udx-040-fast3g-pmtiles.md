# UDX-040 Fast-3G PMTiles residual — dex291

Measurements are against dex290 at `origin/main` `be9e484cac408217d3a2bb1637866fafc648900c`. Main had already shipped dex290 for the Canadian postal-code search fix, so this change ships as dex291. Nothing was merged, deployed, or written to Neon.

The shipped sidecar `states_2024.7fe16384.pmtiles.r.json` is `{"v":1,"size":2000783,"chunk":65536}` (37 bytes). Home boot fetched it only after the basemap `load`, and the state outlines waited for that response. The preload now seeds those two numbers, and a range that spans more than one 64 KiB chunk fetches the chunks together.

## Measurement

Playwright Chromium, cache disabled, local server on port 8862 serving `app/public` and proxying `/snap/`. Mobile is 390×844, deviceScaleFactor 3. Fast 3G is 150 ms latency, 1.6 Mbps down, 750 Kbps up. Slow 3G is 400 ms latency, 400 kbps down, 400 kbps up. Desktop is 1280×800 with no throttle. Times are milliseconds from the navigation request. Outline time is the first sample where a state canvas has painted pixels. Last tile is the last ArcGIS street-tile `loadingFinished`.

Mobile home zoom settles at 3.15 and asks for 28 street tiles. The state bytes for that view sit inside chunk `000000`, so `.r/000001` is not requested on either build. Desktop home zoom is 4, asks for 24 tiles, and does fetch `.r/000001`.

| Profile | Build | `.r.json` | `.r.json` start–end | `.r/000001` start–end | Outlines | Last tile | PMTiles requests |
|---|---|---|---|---|---:|---:|---:|
| Fast 3G | dex290 | yes | 7096–11493 (4397) | not requested | 11645 | 7080 | 2 |
| Fast 3G | dex291 | no | — | not requested | 7098 | 6978 | 1 |
| Slow 3G | dex290 | yes | 27613–45116 (17504) | not requested | 45159 | 27597 | 2 |
| Slow 3G | dex291 | no | — | not requested | 27759 | 27714 | 1 |
| Desktop | dex290 | yes | 146–210 (64) | 233–282 | 385 | 131 | 3 |
| Desktop | dex291 | no | — | 165–207 | 398 | 120 | 2 |

On dex290 the `.r.json` request started 16 ms after the last Fast 3G tile and 16 ms after the last Slow 3G tile. Outlines painted 152 ms after that response finished on Fast 3G and 43 ms after it finished on Slow 3G. On dex291 the outlines paint 120 ms after the last Fast 3G tile and 45 ms after the last Slow 3G tile. Fast 3G outline time drops by 4547 ms. Slow 3G drops by 17400 ms.

Desktop `.r/000001` started 23 ms after `.r.json` finished on dex290. On dex291 it starts 45 ms after the last tile, with no sidecar request. Both builds painted 48 state canvases, 26 of them with ink, at 1280×800. Mobile painted 16 canvases, 8 with ink, on both builds.

A zoom-7 view at `[30.751, -85.781]` reads a state tile that crosses the boundary between chunks `000003` and `000004`. With each chunk delayed 300 ms, those two requests overlap, and each chunk matches the same byte range of the 2,000,783-byte archive.

## Boot budget

`gzip -9 -n -c` and `brotli -q 11 -c`. Limits 212,800 and 170,400.

| File | Raw | gzip -9 -n | brotli -q 11 |
|---|---:|---:|---:|
| index.html | 7,041 | 2,558 | 2,118 |
| app.css | 91,533 | 20,126 | 17,586 |
| app.js | 437,560 | 146,994 | 119,709 |
| wadm.js | 13,248 | 5,103 | 4,463 |
| manifest | 70,095 | 20,674 | 14,767 |
| dex-head | 28,509 | 2,804 | 2,111 |
| topics | 5,788 | 1,186 | 958 |
| geo-index | 4,871 | 2,070 | 1,613 |
| **Total** | **658,645** | **201,515** | **163,325** |

dex290 on the same command was gzip 201,334 and brotli 163,164. dex291 is +181 B gzip and +161 B brotli.

## Checks

- `node app/tools/check_dex145.mjs` — pass, dex291 hash lock
- `node app/tools/test_boundaries_viewport.mjs` — pass
- `node app/tools/test_filter_plot.mjs` — pass (home non-tile count 103; the states `.r.json` is no longer fetched)
- `node app/tools/test_wadm_kansas_z6.mjs` — pass
- `node app/tools/test_pmtiles_fast3g.mjs` — pass
- `node --test wr/health.test.mjs` — 6 pass, 0 fail
- `node app/tools/test_hold_send.mjs` — fails on this branch and on `be9e484`: after the Pennsylvania dots step, `__pts._d` stays null and the 25 s wait times out. The failure is already on main.
