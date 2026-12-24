# Long-cache hashed static assets — 2026-12-11

Lane: Speeder. One change, in `app/public/_headers` (copied onto the Worker asset stage by `deploy/prepare-worker-assets.sh`). The Worker does not set `Cache-Control` for JS, CSS, images, or JSON. Static assets with no `_headers` rule keep the Workers default `public, max-age=0, must-revalidate`. `/` is the SPA fallback in `wr/worker.mjs`, which sets `no-cache`. Nothing here was deployed. v1 and `/test` were not edited.

## How names are hashed

Checked against the bytes in `app/public` on main `bb04473` (dex249).

| URL the page loads | Hash in the filename | Matches |
|---|---|---|
| `/app.dex249.0b65d3348cc019a22930f84db3af5f07.js` | blake3(base64(bytes) + `js`)[:32] | yes (`check_dex145.mjs` lock) |
| `/app.dex232.72057700c5e9861b2d0bccec07e6df8b.css` | blake3(base64(bytes) + `css`)[:32] | yes |
| `/wadm.dex197.2b5633602ded138e38de1dc21a97cc75.js` | md5(bytes) | yes |
| `/img/logos/<stem>.<8 hex>.svg` and `.webp` (16 files) | sha256(bytes)[:8] | yes, all 16 |
| `/snap/udx046/…` (manifest, search, geo-index, pmtiles) | hash already in the path | already `max-age=31536000, immutable` |

`/wadm.dex197.39cb25b27a8cd2bb2bbd775e46f2fc45.js` is a second symlink to the same `wadm.js`. Its name is not the md5. The page loads `2b563360…`. The stale name stays `max-age=0, must-revalidate`.

No font files. `app.css` uses `system-ui` / `Segoe UI`. The home load requested none.

## Home URLs that are not content-hashed

These are stable names, so they do not get a year-long immutable cache. Flags, shapes, leaflet, `listpts.js`, `uv-usstates.js`, and `mcdonalds-golden-arches.svg` now get `public, max-age=3600, stale-while-revalidate=86400`. HTML and the unhashed JSON stay on `no-cache` or `max-age=0, must-revalidate`.

Loaded on this home view (desktop and mobile):

- `/` HTML (`no-cache`, unchanged)
- `/lib/leaflet.css`, `/lib/leaflet.js` (hour cache)
- `/listpts.js`, `/uv-usstates.js` (hour cache)
- `/gcities.json` (`max-age=0, must-revalidate`, unchanged)
- `/valid-to.json` (`no-cache`, unchanged)
- `/img/flags/US.png` (hour cache)
- `/img/stateflags/{State}.png` — all 51, including `District_of_Columbia.png` (hour cache)
- `/img/shapes/{State}.svg` — 28 of the stable names on this view (Alaska, California, Colorado, Florida, Idaho, Illinois, Indiana, Iowa, Kentucky, Louisiana, Maryland, Michigan, Minnesota, Mississippi, Missouri, Nebraska, New York, North Carolina, North Dakota, Ohio, Oklahoma, Pennsylvania, South Carolina, Vermont, Virginia, Washington, Wisconsin, Wyoming). The other state silhouettes and `/img/shapes/US.svg` use the same rule.

Same hour-cache rule, not requested by this home view: `/img/flags/c/{iso}.png` and `/img/logos/mcdonalds-golden-arches.svg`. Still revalidating, and not requested by this home view: `/app.js`, `/app.css`, `/wadm.js`, `/current.json`, `/candidates.json`, `/geo/postal.json`, `/packs/parishes.json` (the pointer; `/packs/parishes.*.json` is already immutable), `/postal.js`, `/insights.js`.

`/img/logos/starbucks-siren.svg` is referenced from `app.js` and is not in the tree.

Hashed logos are immutable now. This home view did not request any.

## Measurement

`npx wrangler@4.50.0 dev --local --port 8871 --ip 127.0.0.1`. Assets were a temp stage (not committed): `app/public`, plus the udx046 JSON and pmtiles the home page fetches (copied from the live worker so the page can boot; those files are not in git), state shapes from `app/tools/build_state_shapes.mjs`, and pmtiles sidecars from `app/tools/pmtiles_parts.mjs`. Before and after used that same stage. Only `_headers` changed, and wrangler was restarted.

Playwright 1.49.1 (`playwright-core`) driving system Chrome. Cache left on. Desktop 1280×800. Mobile 390×844, `deviceScaleFactor` 2. Cold = new context. Warm = second navigation in that context. Each load waited until the network had been quiet for 1.5s (about 2.2–2.5s after `load`). Bytes are CDP `Network.loadingFinished.encodedDataLength` for responses that were not served from disk or memory cache. 304s are CDP status 304.

Four profile shards 404 both times (`/snap/udx046/p/ee.3cd8fa2c.json`, `61.6addca4b.json`, `f1.5ae6f647.json`, `54.8d0a1f6f.json`). They are not in the fixture. The Worker answers missing assets with `no-store`. Counts below include them.

### Response headers (curl -I, after)

| Asset | Cache-Control |
|---|---|
| `/`, `/index.html`, `/current.json`, `/valid-to.json`, `/app.js`, `/app.css`, `/packs/parishes.json` | `no-cache` |
| `/app.dex249.0b65d334….js`, `/app.dex232.72057700….css`, `/wadm.dex197.2b563360….js` | `public, max-age=31536000, immutable` |
| `/wadm.dex197.39cb25b2….js`, `/wadm.js` | `public, max-age=0, must-revalidate` |
| `/lib/leaflet.js`, `/lib/leaflet.css`, `/listpts.js`, `/uv-usstates.js` | `public, max-age=0, must-revalidate` |
| `/gcities.json`, `/candidates.json`, `/geo/postal.json` | `public, max-age=0, must-revalidate` |
| `/img/flags/US.png`, `/img/stateflags/Texas.png`, `/img/flags/c/fr.png`, `/img/shapes/Texas.svg`, `/img/shapes/US.svg` | `public, max-age=0, must-revalidate` |
| `/img/logos/mcdonalds-golden-arches.svg` | `public, max-age=0, must-revalidate` |
| `/img/logos/ascend-logo.d829e771.svg`, `/img/logos/wawa-logo.6f7bd93d.svg`, `/img/logos/doubletree-logo.27948a85.webp`, `/img/logos/intercontinental-logo.952482d8.webp` | `public, max-age=31536000, immutable` |
| `/snap/udx046/manifest….json`, `/snap/udx046/search/dex.cd72a872.json` | `public, max-age=31536000, immutable` |

Before the change, the three hashed shell files and the hashed logos were `public, max-age=0, must-revalidate`. Everything else in the table was already as shown.

### Cold then warm

| | Cold requests | Cold 304s | Cold network bytes | Warm events | Warm network | Warm from cache | Warm 304s | Warm network bytes | Warm same-origin bytes |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Desktop before | 131 | 0 | 1,543,622 | 130 | 95 | 35 | 86 | 19,699 | 19,411 |
| Desktop after | 131 | 0 | 1,543,656 | 130 | 92 | 38 | 83 | 19,059 | 18,776 |
| Mobile before | 129 | 0 | 1,480,849 | 128 | 94 | 34 | 86 | 19,411 | 19,411 |
| Mobile after | 129 | 0 | 1,480,991 | 128 | 91 | 37 | 83 | 18,776 | 18,776 |

Same-origin warm bytes dropped by 635 on both viewports. That is the three shell 304s (CSS 207 B, app.js 214 B, wadm.js 214 B). After the change those three are disk-cache hits and send nothing. The other 83 warm 304s are unchanged: 52 flag PNGs, 28 shape SVGs, leaflet CSS, leaflet JS, `listpts.js`.

Desktop's all-request warm total also moved 5 B on `ultredex-geo` `wadm/current.json` (288 → 283), a third-party revalidation. Mobile does not fetch that host at its boot zoom. ArcGIS basemap tiles (24) were disk-cached on the warm load both before and after, on their own headers.

Cold request counts and status mix did not change. Cold encoded sizes jitter by a few bytes on unchanged files (shapes, snap JSON); the shell responses themselves grew by 1–2 B each because the `Cache-Control` value is longer.

## Hour cache for stable names

Follow-up on the same stage and the same Playwright procedure (`wrangler@4.50.0 dev --local` on `127.0.0.1:8871`). Before is the shell-immutable run above (its "after" row). After adds `public, max-age=3600, stale-while-revalidate=86400` for `/img/flags/*`, `/img/stateflags/*`, `/img/shapes/*`, `/lib/leaflet.css`, `/lib/leaflet.js`, `/listpts.js`, `/uv-usstates.js`, and `/img/logos/mcdonalds-golden-arches.svg`.

curl -I after this change:

| Asset | Cache-Control |
|---|---|
| `/`, `/app.js`, `/app.css`, `/valid-to.json`, `/current.json`, `/packs/parishes.json` | `no-cache` (unchanged) |
| `/wadm.js`, `/gcities.json`, `/candidates.json`, `/geo/postal.json` | `public, max-age=0, must-revalidate` (unchanged) |
| `/lib/leaflet.css`, `/lib/leaflet.js`, `/listpts.js`, `/uv-usstates.js` | `public, max-age=3600, stale-while-revalidate=86400` |
| `/img/flags/US.png`, `/img/flags/c/fr.png`, `/img/stateflags/Texas.png`, `/img/shapes/Texas.svg`, `/img/shapes/US.svg`, `/img/logos/mcdonalds-golden-arches.svg` | `public, max-age=3600, stale-while-revalidate=86400` |
| `/img/logos/ascend-logo.d829e771.svg`, `/img/logos/wawa-logo.6f7bd93d.svg`, `/img/logos/doubletree-logo.27948a85.webp`, `/img/logos/intercontinental-logo.952482d8.webp` | `public, max-age=31536000, immutable` |
| hashed `app.*.js`, `app.*.css`, `wadm.dex197.2b563360….js`, `/snap/*` | `public, max-age=31536000, immutable` (unchanged) |

The sha256 logo rules are listed after the hour-cache rules and detach `Cache-Control` before setting `immutable`, so a hashed logo does not pick up the hour cache. `mcdonalds-golden-arches.svg` is an exact rule after those, so it keeps the hour cache. Checked: the four hashed logos above are immutable, and the McDonald's file is `max-age=3600, stale-while-revalidate=86400`.

| | Cold requests | Cold 304s | Warm events | Warm network | Warm from cache | Warm 304s | Warm network bytes | Warm same-origin bytes |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Desktop before | 131 | 0 | 130 | 92 | 38 | 83 | 19,059 | 18,776 |
| Desktop after | 131 | 0 | 130 | 8 | 122 | 0 | 3,915 | 3,623 |
| Mobile before | 129 | 0 | 128 | 91 | 37 | 83 | 18,776 | 18,776 |
| Mobile after | 128 | 0 | 129 | 8 | 121 | 0 | 67,760 | 67,760 |

Warm 304s went from 83 to 0 on both viewports. Flags (52), shapes (28), leaflet (2), and `listpts.js` are disk-cache hits. `uv-usstates.js`, which had been a 214 B network 200 on the warm load, is a disk-cache hit too. Still on the network: `/` (2,541 B), `/valid-to.json` (174 B), `/gcities.json` (200 B), and the four missing profile shards (177 B each, `no-store`). Desktop also revalidates ultredex-geo `wadm/current.json` (292 B). That set is 3,623 B same-origin on desktop.

Mobile's warm same-origin total is 67,760 B because the second view requested `/snap/udx046/tiles/states_2024.7fe16384.pmtiles.r/000001` (64,137 B) for the first time. It was not in that cold load. The chunk is immutable, so this is a first fetch, not a revalidation. The other mobile warm same-origin bytes are the same 3,623 B as desktop. Mobile cold was 128 requests rather than 129 for the same reason: that chunk was not asked for until the warm navigation. ArcGIS tiles (24) were disk-cached on the warm load on both viewports.
