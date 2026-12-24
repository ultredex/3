# Skip LSIB tiles when wadm already covers the country — 2026-12-17

Rebased onto `origin/main` `82c0e99a` (`#279` dex274 county gate, `#278` dex273 Nebraska LD aliases, `#238` dex272 / BUG-010). This branch is build **dex275**. The page loads `app.dex275.a959c16345a495ae37efa05004c8011e.js` (symlink to `app.js`, 392,894 bytes) and `wadm.dex197.1ed166a1eeaca211e22d14fd7e9910d0.js`. `usHit()` and `needIndex()` are still in the bundle. v1 and `/test` were not edited. Nothing was merged, deployed, or written to Neon.

## What changed

`wadm.js` answers `covers(cc)` and `whenReady(fn)` from the index it already loads once the zoom has settled at 4 or above, and only when `needIndex()` says the view is outside the US and Canada (or a country is selected). `covers` stays `null` until that index is in memory or the load has failed, then `true` only for an ISO code with an admin-1 pack in Europe or the Americas outside the US and Canada.

`app.js` asks that before it opens `world/countries`. While the answer is unknown and the view is not already settled on the country below zoom 4, neither the gray world layer nor the blue profile highlight is added. When wadm covers the country, both stay off. The county layer is still `(wl() || natCty()) && usHit()`.

## Cornwall, zoom 10

Headless Chrome, 1280×800, device scale 2. Place-bar pick of United Kingdom, then `setView([50.12, -5.05], 10)`. Local server on 8875 (dex274 / `82c0e99a`) and 8876 (dex275). HTTP cache disabled.

- Before, dex274: `/opt/cursor/artifacts/cornwall-z10-before-dex274.png`. The pick fetched 14 LSIB requests / 854,934 bytes, and the zoom-10 move fetched one more chunk (`000262`, 65,746 bytes). wadm drew the UK admin-1 pack and then 222 admin-1+admin-2 features. County requests: 0.
- After, dex275: `/opt/cursor/artifacts/cornwall-z10-after-dex275.png`. The pick and the zoom-10 move fetched 0 LSIB requests and 0 county requests. `covers("gb")` was true. wadm still drew `gb.bb039eb1` (4 features) and, at zoom 10, `gb.557b351d` (222 features). The blue LSIB wash is gone; the coastline is the wadm outline.

## Place-bar picks on dex275

Same Chrome session, fresh page per pick, port 8876. Counts are CDP `encodedDataLength` from the click until the profile and zoom had been steady.

| Pick | Zoom | LSIB requests | LSIB bytes | County requests | wadm features | covers |
|---|---:|---:|---:|---:|---:|---|
| Germany | 5.75 | 0 | 0 | 0 | 16 | true |
| France | 5.75 | 0 | 0 | 0 | 13 | true |
| United Kingdom | 5.25 | 0 | 0 | 0 | 4 | true |
| Japan | 4.75 | 6 | 328,966 | 0 | 0 | false |

Japan's six URLs are `….pmtiles.r.json`, chunk `000000`, and `000057`–`000060`. The country fill is on the map. dex274's UK pick, measured in the same harness, was 14 LSIB requests / 854,934 bytes and 0 county requests.

## Sizes

`gzip -9 -n`, `brotli -q 11`. KB = 1,000 bytes.

`app.js` dex275: raw 392,894 (392.894 KB), gzip 133,850 (133.850 KB), brotli 108,635 (108.635 KB).

dex274 `app.js` was 391,177 / 133,320 / 108,235. dex274 `wadm.js` was 11,959 / 4,711 / 4,104. dex275 `wadm.js` is 13,271 / 5,094 / 4,454.

Settled 8-file boot set (the files the home page names: `index.html`, `app.css`, `app.js`, `wadm.js`, `manifest.efd95514142520be9c5b3ab2850c5d06.json`, `dex-head.97e6c7fb.json`, `topics.8c8e12c4.json`, `geo-index.501575c8.boot.json`):

| File | Raw | gzip -9 -n | brotli -q 11 |
|---|---:|---:|---:|
| index.html | 6,553 | 2,364 | 1,951 |
| app.css | 81,996 | 18,450 | 16,141 |
| app.js | 392,894 | 133,850 | 108,635 |
| wadm.js | 13,271 | 5,094 | 4,454 |
| manifest | 70,095 | 20,674 | 14,767 |
| dex-head | 28,509 | 2,804 | 2,111 |
| topics | 5,788 | 1,186 | 958 |
| geo-index | 4,871 | 2,070 | 1,613 |
| **Total** | **603,977** | **186,492** | **150,630** |

## Checks

`check_dex145.mjs` matches the dex275 locks. `node --test wr/health.test.mjs` passed 6 and reads `dex275`. `test_parish_layer.mjs`, `test_filter_plot.mjs`, and `test_wadm_zoom.mjs` passed (22 home loads; 0 wadm requests below zoom 4; US homes at zoom 4+ load no wadm index; a fly to Germany loads `current.json` and the index once). `test_ne_ld_aliases.mjs` passed on desktop 1280×800 and mobile 390×844. `test_wadm.mjs` passed.
