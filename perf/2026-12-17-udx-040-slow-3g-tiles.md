# UDX-040 slow-3G last-tile latency — 2026-12-17

Branch `perf/udx-040-slow-3g-tiles` off `bdbe4137` (`origin/main`, dex277). Shipped as **dex278**. The page loads `app.dex278.6c5d40b651324b78a75dd4804378e8b0.js` (symlink to `app.js`). `v1` and `/test` were not edited. Nothing was merged, deployed, or written to Neon.

There is no UDX-040 note under `perf/`. The carried bug is in `app/qa/dex209-bugs.md` and `handoff/03-bugs-and-issues.md`: on a phone, the last basemap tile waited behind other reads (then, serial PMTiles directory reads). dex075 was rejected because a tile preload made LCP worse. This pass measured dex277 before changing it.

## What the waterfall showed

Headless Chrome (`/opt/google/chrome/chrome`, `--headless=new`), cache disabled, a fresh profile per run. A local server on a port in 8860–8899 served `app/public` with `brotli -q 11` for text and proxied `/snap/` and `/valid-to.json` to `https://ultredex.ultredex.workers.dev`, keeping the upstream `content-encoding`. Mobile: 390×844, deviceScaleFactor 3, touch, CPU throttle 4×, and Chrome DevTools network emulation of Slow 3G as 400 ms latency, 400 kbps down, 400 kbps up (`downloadThroughput` 50,000 B/s, `connectionType: cellular3g`). Desktop: 1280×800, deviceScaleFactor 1, no network or CPU throttle. Times are milliseconds from the document request. The last visible tile is the latest `loadingFinished` among Esri street tiles whose image intersects `#map`.

dex277 home is one tile wave. Mobile settles at map zoom 2 and, because `detectRetina` is on, requests tile zoom 3: 24 tiles, all visible, 0 wasted, 335,571 encoded bytes. Desktop settles at zoom 4 with 24 tiles and 355,936 encoded bytes. Nothing refits the map after the basemap is added, so there is no second `fitBounds` wave. Leaflet `keepBuffer: 4` only keeps tiles already loaded; the first view does not request a buffer ring.

The first Esri connection on the throttled mobile run spent about 21 ms in DNS, TCP, and TLS. The 400 ms emulation is added to every request's header delay, including requests on a warm socket, so a `<link rel="preconnect">` does not take that 400 ms off the tile transfer. It was not the lever.

The lever is bytes on the 400 kbps pipe after the tiles have started. Tiles cannot start until `app.js` (109,000 B brotli) has executed. That is ~6.5 s, overlapping the states PMTiles header chunk (`000000`, 65,536 B), which finishes just before the first tile. From the first tile request until the last visible tile, dex277 also had these non-tile bodies on the wire:

| Request | Encoded bytes | When it starts |
|---|---:|---|
| `search/dex.cd72a872.json` | 346,127 (brotli; still in flight at the last tile) | same `Ct()` call as `valid-to.json`, ~6.6 s |
| `geo-index…counties.json` | 80,871 | ~6.5 s (`ge()` prefetch) |
| `search/people….json` | 72,372 | ~6.5 s (`Je()` prefetch) |
| `lp/…/nat.json` | 44,658 | ~6.4 s (`Ni()`) |
| `/uv-usstates.js` | 41,524 | app.js evaluation |
| `/valid-to.json` | 37,172 | `Ct()` |
| 51 `/img/stateflags/*.png` | 50,000–66,000 finished inside the window | list render, ~6.5 s |
| `/gcities.json` | 3,925 | `Ct()` |

`Ct()` is `Promise.all` of the full dex, `valid-to.json`, and `gcities.json`. The dex file is 4,130,738 B raw and 346,127 B brotli. At 400 kbps that body alone is about 7 s of the pipe, and on dex277 it starts in the same turn as the tiles. The completed non-tile overlap recorded for the three mobile runs was 348,653 / 342,522 / 332,798 B, and that figure does not include the dex bytes still transferring when the run stopped.

## What changed

`app/public/app.js` only. A gate, `udxAfterTiles`, resolves when the Esri layer fires `load`, with a 30 s fallback so a failed tile host cannot strand the directory. Until that load:

- the idle full-dex prefetch (`Ct`: `dex.cd72a872.json`, `valid-to.json`, `gcities.json`) waits
- the home prefetches of `counties.json` and `people.json` wait
- `nat.json` and `/uv-usstates.js` wait
- government rows put state flags on `data-src`; they are promoted when the gate opens
- the state fill and state-line layers are added on the gate, so states PMTiles chunk `000001` is not fetched while the basemap is loading

On-demand calls (opening People, a county, a profile) use the same functions. Once the gate is open they run immediately. The settled map is the same tiles, the same zoom, and the same outlines and flags after the gate. Retina, `keepBuffer`, colors, and controls are unchanged.

Two follow-ups keep that deferral from changing boot counts or a tap:

- The US flag image is inlined as one data URL. `test_filter_plot.mjs` serves every file with `cache-control: no-cache` and counts `requestWillBeSent`. The crumb and the list both draw that flag, and `Ct()` / `Ni()` rebuild that HTML after the first response has finished, so each new `<img src="/img/flags/US.png">` was another request (104, 105, or 106 depending on how many rebuilds landed in the 2.5 s window). Every copy now shares the same data URL, which Chrome counts once. State flags stay deferred.
- `ve()` shows the profile and its Back button in the click turn, and `Rl()` switches the list and profile visibility before it awaits the full dex. With the dex held until the basemap loads, a tap otherwise set the hash immediately and painted the profile only after that download. WebKit's hold test then saw a hidden list (`#list li` with no box) because the profile opened after the check that would have pressed Back.

## Before dex277 vs after dex278

Three cold runs each. Median is the middle value.

### Mobile Slow 3G, 390×844 DPR 3, 4× CPU

| | Run 1 | Run 2 | Run 3 | Median |
|---|---:|---:|---:|---:|
| dex277 first tile request | 6,517 | 6,519 | 6,595 | 6,519 |
| dex278 first tile request | 6,578 | 6,556 | 6,549 | 6,556 |
| dex277 first tile loaded | 10,581 | 10,702 | 10,618 | 10,618 |
| dex278 first tile loaded | 8,828 | 8,919 | 8,916 | 8,916 |
| dex277 last visible tile | 22,491 | 22,133 | 21,927 | 22,133 |
| dex278 last visible tile | 14,048 | 14,049 | 14,046 | 14,048 |
| dex277 FCP | 1,352 | 2,272 | 2,288 | 2,272 |
| dex278 FCP | 1,236 | 2,308 | 2,300 | 2,300 |
| dex277 LCP | 10,600 | 10,716 | 10,648 | 10,648 |
| dex278 LCP | 8,844 | 8,936 | 8,928 | 8,928 |

LCP is an Esri tile image (`tile/3/3/1`) on every mobile run. It got faster, by 1,720 ms at the median. The last visible tile got faster by 8,085 ms (22,133 → 14,048), 37%. Both builds request 24 tiles, 0 wasted, one zoom (z3). Tile encoded bytes stay 335,355–335,571. dex277 logged 97 requests; dex278 logged 96 because the state-flag and dex work starts at the load event and some of it is still in flight when the run stops.

On this build the US flag is not a network request, so competing bytes inside the tile window are 0. `dex.cd72a872.json`, counties, people, `nat.json`, `uv-usstates.js`, `valid-to.json`, `gcities.json`, and the state flags start after the last visible tile. Before, the completed non-tile overlap was 348,653 / 342,522 / 332,798 B, plus the dex body still in flight.

The tile transfer itself, 6,556 ms to 14,048 ms, is 7.49 s for ~335 KB. At 400 kbps that body is 6.7 s plus the per-request header delay. That is the pipe, not another hidden fetch. These three dex278 runs are after the inlined US flag.

### Desktop 1280×800, unthrottled

Run 1 on each build is the cold Esri connection. Runs 2 and 3 are the warm connection, still a fresh profile and cache.

| | Run 1 | Run 2 | Run 3 | Median |
|---|---:|---:|---:|---:|
| dex277 first tile request | 966 | 107 | 112 | 112 |
| dex278 first tile request | 914 | 114 | 173 | 173 |
| dex277 first tile loaded | 994 | 129 | 140 | 140 |
| dex278 first tile loaded | 940 | 140 | 203 | 203 |
| dex277 last visible tile | 1,027 | 166 | 167 | 167 |
| dex278 last visible tile | 986 | 175 | 243 | 243 |
| dex277 FCP | 144 | 52 | 60 | 60 |
| dex278 FCP | 148 | 56 | 76 | 76 |
| dex277 LCP | 1,024 | 176 | 196 | 196 |
| dex278 LCP | 964 | 164 | 236 | 236 |

Both builds: zoom 4, 24 visible tiles, 0 wasted, 355,936 encoded tile bytes on these dex278 runs. Competing bytes inside the window: 0. Unthrottled desktop times move around with the cold Esri connection; the warm runs are 175 ms and 243 ms.

## Sizer 8-file boot set

`gzip -9 -n` and `brotli -q 11`. KB = 1,000 B. The snap files are the identity bodies from the live worker. br-11 total 153,190 ≤ 170,400.

| File | Raw | gzip -9 -n | brotli -q 11 |
|---|---:|---:|---:|
| index.html | 6,553 | 2,365 | 1,954 |
| app.css | 81,996 | 18,450 | 16,141 |
| app.js | 398,029 | 137,020 | 111,192 |
| wadm.js | 13,271 | 5,094 | 4,454 |
| manifest | 70,095 | 20,674 | 14,767 |
| dex-head | 28,509 | 2,804 | 2,111 |
| topics | 5,788 | 1,186 | 958 |
| geo-index | 4,871 | 2,070 | 1,613 |
| **Total** | **609,112** | **189,663** | **153,190** |

`app.js` sha256 `174494f2b3a38aa7036300d9e5da2ab115914c2263396f9266a77ac7eadc6cb2`. blake3 of `base64(bytes)+"js"` is `1ea86e23b2a9f4fd95b9f527c352b9b0`.

## Checks

- `node app/tools/check_dex145.mjs` — pass, dex278 hash lock
- `node --test wr/health.test.mjs` — 6 pass, build `dex278`, script `/app.dex278.6c5d40b651324b78a75dd4804378e8b0.js`
- `node app/tools/test_basemap_zoom.mjs` — pass (zoom 22 still asks Esri for tile z19; `keepBuffer` stays 4)
- `node app/tools/test_parish_layer.mjs` — pass (28,625 parishes, Church filter)
- `node app/tools/test_filter_plot.mjs` — 8/8 solo runs, home non-tile count 104 every time, plus one more 104 after the hash bump (Companies filter, Pennsylvania, towns)
- `node app/tools/test_wadm_zoom.mjs` — pass (22 home loads; 0 wadm requests below zoom 4 and at zoom 4+; fitBounds below 4 made 0)
- `node app/tools/test_ne_ld_aliases.mjs` — pass on desktop 1280×800 and mobile 390×844 (LD-1, NE LD-49, labels stay NE SD-N)
- `node app/tools/test_place_profile.mjs` — pass (Chicago census profile; Marion township keeps its detail record)
- `node app/tools/test_hold_send.mjs` — Chromium pass, and WebKit 8/8 plus an earlier 10/10 on this fix (menu, send, save, profile header, map point)
- `node app/tools/test_tile_retry.mjs` — Chromium pass (failed tiles retried with `udxr`, 24 in view)
- `node app/tools/test_wadm.mjs` — did not run: `geo-worker/public/wadm-2026/wadm/index.c0dfb7aa.json` is not in this checkout

A separate home load after the gate, waited until `dataset.full` and the outline canvases existed: 24 loaded street tiles, 50 map canvases, 119 state-flag images with `src` set, zoom 4 centered on the continental US, then the place bar on Pennsylvania at zoom 7 (`41.59, -77.31`).
