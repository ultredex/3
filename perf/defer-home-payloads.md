# Defer heavy home payloads (dex298)

Branch `perf/defer-home-payloads`, from `origin/main` `27e96017` (dex296). Build label `dex298`.

Cold home load was profiled with Playwright Chromium on port 8865, cache disabled, before any click or key. Desktop is 1280×800 with no throttle. Mobile is 390×844. Fast-3G is 1.6 Mbps down, 750 Kbps up, 150 ms RTT. Slow-3G is 500 kbps down, 500 kbps up, 400 ms RTT.

## What home fetched on dex296

Boot still needs the page, CSS, minified app, wadm, Leaflet, the manifest, dex-head, topics, the geo boot index, and `states_2024` PMTiles chunks.

These payloads started as soon as the basemap `load` event released `udxAfterTiles`, and they are not required to paint the US state outlines:

| Payload | Raw bytes | Wire bytes |
|---|---:|---:|
| `search/dex.cd72a872.json` | 4,130,738 | 4,130,941 |
| `search/people.0b756bf2.json` | 499,460 | 499,662 |
| `geo-index.501575c8.counties.json` | 272,196 | 272,398 |
| `lp/35e4df14/nat.json` | 202,617 | 202,819 |
| `valid-to.json` | 187,813 | 188,015 |
| `uv-usstates.js` | 121,551 | 121,760 |
| four `p/*.json` profile shards | 405,619 | 406,427 |
| `gcities.json` | 15,530 | 15,739 |

On desktop those files started at 190–195 ms, while the second states chunk finished at 270 ms. On Fast-3G and Slow-3G the only states chunk finished before the app bundle, so the heavy files already started after that chunk. They still started in the same turn as the outline layer.

## Change

`udxAfterOutlines` waits until the states outline layer fires `load`, with a 45 s fallback. The full dex index, people index, county index, `valid-to.json`, `gcities.json`, `nat.json`, and `uv-usstates.js` start after that. Focusing `#q` still starts the dex index immediately, and a non-empty query still starts the people index, so the first keystroke does not wait on the outline layer. No UI change. Derived minified bundles stay out of git.

## Cold home, before and after

Times are milliseconds. Wire bytes are Chrome `encodedDataLength` after the load settled, including the deferred files. “Before outlines” is wire bytes for requests that started at or before the last `states_2024` PMTiles response.

| | Requests | Wire bytes | Bytes started before outlines | FCP | DCL | Outlines | dex.json start |
|---|---:|---:|---:|---:|---:|---:|---:|
| Desktop dex296 | 128 | 7,368,859 | 6,823,765 | 52 | 61 | 270 | 195 |
| Desktop dex298 | 128 | 7,369,035 | 1,392,607 | 44 | 49 | 246 | 257 |
| Fast-3G dex296 | 111 | 7,093,468 | 823,883 | 2,252 | 4,482 | 2,346 | 5,418 |
| Fast-3G dex298 | 111 | 7,093,644 | 824,059 | 2,260 | 4,483 | 2,347 | 5,427 |
| Slow-3G dex296 | 111 | 7,093,468 | 823,883 | 7,032 | 14,043 | 7,296 | 16,899 |
| Slow-3G dex298 | 111 | 7,093,644 | 824,059 | 7,024 | 14,044 | 7,295 | 16,915 |

Desktop outlines finished 24 ms sooner, and 5.43 MB of search and sidecar bytes moved to after the outline chunks. Fast-3G and Slow-3G FCP, DCL, and outline times stayed within 10 ms. Settled request counts and settled bytes are unchanged because the deferred files still load on a cold home with no click.

## Staged 8-file boot

`node app/tools/minify_boot.mjs --stage`. Snap bodies are the live udx046 files. `gzip -9 -n -c` and `brotli -q 11 -c`.

| | Raw | gzip -9 | brotli -q 11 |
|---|---:|---:|---:|
| dex296 `origin/main` | 582,023 | 175,555 | 139,890 |
| dex298 | 582,199 | 175,592 | 139,864 |

dex298 staged app is `app.dex298.6f0bfcbb45e73e17a6d5c51ef664dffe.js` (387,908 bytes). CSS and wadm hashes are unchanged.

Git tree versus `origin/main`, before this note: 132 lines added, 132 lines deleted. No derived minified bundle or `.br` file is committed.

## Tests

- `node app/tools/check_dex145.mjs`: pass, including `deploy/stage`
- `node --test wr/health.test.mjs`: 6/6
- `PORT=8865 node app/tools/test_first_keystroke_latency.mjs`: desktop s 59.5, m 25.8, c 47.1, h 29.6, w 41.6, t 30.4, a 43.3, b 17.5, n 27.5, p 33.8, k 33.2, d 26.5; mobile s 50.3, m 33.5, c 46.2, h 26.6, w 19.9, t 26.3, a 26.4, b 19.0, n 29.0, p 28.7, k 31.8, d 17.7; 7-Eleven Inc. logo ok. All 24 readings are under 60 ms.
- `test_boundaries_viewport.mjs`: pass
- `test_filter_plot.mjs`: home 128 requests, non-tile 103, nat.json 202,819 bytes, point packs 0
- `test_wadm_kansas_z6.mjs`: pass
- `test_pmtiles_fast3g.mjs`: 0 states r.json, home ink 13, zoom ink 44
- `test_search_1char_bytes.mjs`: pass, including Walker Stapleton, Walt Maddox, and the people queries
