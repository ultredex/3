# Boot-bundle minification (dex292)

Rebased onto `origin/main` `8d3d5f58` (PR #337, dex291). This build is dex292. The dex291 PMTiles preload and parallel chunk reads stay in `app.js`.

`app/public/app.js`, `app.css`, and `wadm.js` stay the editable sources. The minified hashed bundles are derived and are not committed. `node app/tools/minify_boot.mjs --stage <dir>` writes them into the deploy stage and retargets that stage's `index.html`. `deploy/prepare-worker-assets.sh` calls it. `--local` writes the same gitignored copies into `app/public` so a fresh checkout can run tests.

## Before (dex291 on main, hashed names were symlinks to the sources)

`gzip -9 -n -c` and `brotli -q 11 -c`. Snap bodies are the live udx046 files.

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

## After (dex292, staged minified files)

`deploy/prepare-worker-assets.sh deploy/stage` wrote the minified hashed files and retargeted the stage index. The script then stopped at the postal ZCTA fetch (`gh` returned 404 for ge0r9b/v3). The boot files below are the staged copies. The stage manifest is the cd120 rewrite `manifest.fbff494a39dd8ac7b0d6e9f5e7d27108.json`.

| File | Raw | gzip -9 -n | brotli -q 11 |
|---|---:|---:|---:|
| index.html | 7,041 | 2,558 | 2,120 |
| app.css (staged) | 72,239 | 12,353 | 11,038 |
| app.js (staged) | 386,453 | 130,926 | 104,512 |
| wadm.js (staged) | 5,748 | 2,765 | 2,479 |
| manifest (staged cd120) | 70,554 | 20,784 | 14,873 |
| dex-head | 28,509 | 2,804 | 2,111 |
| topics | 5,788 | 1,186 | 958 |
| geo-index | 4,871 | 2,070 | 1,613 |
| **Total** | **581,203** | **175,446** | **139,704** |

Staged md5 pointers: `app.dex292.4ca9667eb0e58ba38e8653f8b6171c23.js`, `wadm.dex279.60c70c1416c04b38e3629cbee270d44c.js`. CSS id `46a4f1d6379b9cad1868ebe81cb64b1b`.

## Checks

- `node app/tools/check_dex145.mjs` — pass, including the staged hashed files
- `node app/tools/test_boundaries_viewport.mjs` — pass
- `node app/tools/test_filter_plot.mjs` — pass
- `node app/tools/test_wadm_kansas_z6.mjs` — pass on rerun
- `node app/tools/test_pmtiles_fast3g.mjs` — pass (dex291 parallel chunk reads)
- `node --test wr/health.test.mjs` — 6 pass
- `node app/tools/test_hold_send.mjs` — fail at the dots-layer wait, same as earlier runs in this environment
- Playwright smoke on port 8864 against `deploy/stage`, 1280×800 and 390×844 — dex292, starbucks, profile, Back, zoom, zero page errors. The page loaded the staged minified script and wadm.
