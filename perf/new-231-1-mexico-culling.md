# NEW-231-1: Kansas z6 no longer downloads Mexico (dex279)

Measurements are against dex278 at `de73e6ea923202e594e5c152958f6427e78fcc38`. The branch was rebased onto `origin/main` `a08ab315d6bb9283725fbe4c0f8c33720c26b317`. The two commits after the measurement (`4493b39`, export tool; `a08ab31`, migration 0037) do not change the shipped frontend, so those byte counts still apply.

A cold Kansas view at zoom 6 (`[39.5, -98.5]`) used to fetch the world-admin index and Mexico/Sonora packs. The centre sits inside the lower-48 box (`[-125, 32.8, -67, 49.6]`), but the viewport extends south of 32.8, so `needIndex()` treated the view as outside the US/Canada and `viewportCc()` then fell back to the first overlapping country, Mexico.

`needIndex()` now uses the map centre. `viewportCc()` returns no country when the centre is inside a US/Canada box and no admin-1 box contains it. A selected country (`selectedCc()`, including a Mexico profile) still loads that country's outlines. No UI change.

## Kansas z6, before and after

Playwright Chromium, local server on `127.0.0.1:8861`, `app/public` with `/snap/` proxied to `https://ultredex.ultredex.workers.dev`. Cold load, then `setView([39.5, -98.5], 6, { animate: false })`. Counts are responses whose URL is `https://ultredex-geo.ultredex.workers.dev/wadm-2026/*`. Bytes are the response body (`curl` `size_download`; the same numbers as `content-length` where that header was present). The index response omitted `content-length`; its body is 99,437 B.

| View | dex278 requests | dex278 bytes | dex279 requests | dex279 bytes |
|---|---:|---:|---:|---:|
| 1280×800 | 4 | 294,275 | 0 | 0 |
| 1440×900 | 6 | 375,396 | 0 | 0 |

dex278 at 1280×800:

| Bytes | URL |
|---:|---|
| 37 | `wadm/current.json` |
| 99,437 | `wadm/index.c0dfb7aa.json` |
| 144,034 | `geo/world-adm1-2026/mx.fbee328e.json.gz` |
| 50,767 | `geo/world-adm2-2026/mx-mxson.3a836839.json.gz` |

dex278 at 1440×900 also fetched Baja California (`mx-mxbcn.e7e9ffe1.json.gz`, 11,018 B) and Chihuahua (`mx-mxchh.6081b4ba.json.gz`, 70,103 B). dex279 fetched none of these and drew no Mexico layer.

## Hermosillo, pan back, Mexico profile

Same session, 1280×800, after the Kansas view had made zero wadm requests.

Pan to Hermosillo (`[29.1, -110.9]`, zoom 6): 21 wadm requests, 915,476 B. That includes `mx.fbee328e.json.gz` (144,034 B, admin-1) and `mx-mxson.3a836839.json.gz` (50,767 B, Sonora), and `__wadm.canvas()` reported 1,002 drawn layers. The other 17 requests are admin-2 packs for Mexican states the zoom-6 viewport also covers, plus `current.json` and the index.

Pan back to Kansas with the index already cached: 0 new wadm requests, and `__wadm.shown()` is empty.

Select Mexico while the centre stays in the US. A fresh page centred on Kansas, then a `country:mx` crumb and `#s=` profile hash, still at about `[39.50, -98.46]`: it fetches `mx.fbee328e.json.gz` and draws it (104 layers in the regression test). On the measurement page, where those packs were already in memory, the same gesture redrew `mx.fbee328e.json.gz` and `mx-mxson.3a836839.json.gz` with no new fetch.

## Boot budget

Eight boot files, `gzip -9 -n -c <file>` and `brotli -q 11 -c <file>`. KB = 1,000 B. Snap files are the live udx046 bodies and did not change. Limits: gzip 212,800 B, brotli 170,400 B.

| File | Raw | gzip -9 -n | brotli -q 11 |
|---|---:|---:|---:|
| index.html | 6,553 | 2,363 | 1,956 |
| app.css | 81,996 | 18,450 | 16,141 |
| app.js | 398,029 | 137,020 | 111,248 |
| wadm.js | 13,248 | 5,103 | 4,463 |
| manifest | 70,095 | 20,674 | 14,767 |
| dex-head | 28,509 | 2,804 | 2,111 |
| topics | 5,788 | 1,186 | 958 |
| geo-index | 4,871 | 2,070 | 1,613 |
| **Total** | **609,089** | **189,670** | **153,257** |

dex278 on the same command was gzip 189,663 and brotli 153,190 (`wadm.js` 13,271 B). dex279 is +7 B gzip and +67 B brotli. `app.js` is still 398,029 B; only `Qo` changed. sha256 `6040afb0a5aed1b3fa8450c3789cd58cbdbafa719bddf5d9fc96775b7b6005b6`. blake3 of `base64(bytes)+"js"` is `fb5b01acfa457694b69bd581fc0259da`.

## Checks

- `node app/tools/check_dex145.mjs` — pass, dex279 hash lock
- `node app/tools/test_boundaries_viewport.mjs` — pass
- `node app/tools/test_filter_plot.mjs` — pass (home non-tile count 104)
- `node app/tools/test_hold_send.mjs` — Chromium pass and WebKit pass
- `node app/tools/test_wadm_kansas_z6.mjs` — pass (Kansas 1280×800 and 1440×900 make 0 wadm requests; Hermosillo draws Mexico and Sonora; pan back clears them; a Mexico profile over the US draws)
- `node app/tools/test_wadm_zoom.mjs` — pass (22 home loads, 0 wadm requests below zoom 4 and at zoom 4+)
- `node --test wr/health.test.mjs` — 6 pass, 0 fail
