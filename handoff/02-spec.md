# Ultredex spec (as found)

Checked 2026-11-19. Git facts are from `main` at `e9cc3bc` unless a branch is named. Live HTTP facts are from GET requests the same day. This pass did not deploy, did not run Wrangler publish, and did not connect to Neon.

## Current main (2026-12-24, `a8ce9f3c`, dex339)

Read from `main` at `a8ce9f3c34d880582026e8ffc62942621d390b33` (PR #425). The latest product build is dex339 at `a8ce9f3c` (PR #425). This pass did not connect to Neon. Sections below this one that still describe `e9cc3bc`, the 19 Nov GET, or the dex289 page are the earlier record.

`app/public/index.html` (7,041 bytes) is marked `<!-- dex339 -->`. It preloads snapshot `udx046` manifest `/snap/udx046/manifest.efd95514142520be9c5b3ab2850c5d06.json`, and names stylesheet `/app.dex256.2dd7386ab9d9b72492c3d3b045a49c25.css`, script `/app.dex339.f1d653393637a4844c20a31f5d983daa.js`, and deferred `/wadm.dex279.60c70c1416c04b38e3629cbee270d44c.js`. Those three hashed paths are not present in this checkout. `app/public/app.js` is 460,022 bytes. `app/public/app.css` is 102,009 bytes. `app/public/wadm.js` is 13,248 bytes. `app/public/current.json` still points at the `udx046` manifest `efd95514…` and keeps `manifest_dex089_base` at `a063fee6…`. The `snap/` tree is still not in git.

### dex316 milestone

`main` commit `c448684a8dfd391fbd0fa33c2fc2b4c79fbfcfb0` is PR #367, "Keep company history entries intact when switching brands (dex316)". The commit message says typing a new company search replaced the current history entry, so Back returned to a query still filtered by the previous company, and selecting the new company now restores that prior entry before pushing the new company.

PRs #360 through #367, from the merge commits on `main`:

- #360 `53458c30` dex309: show Wawa's committed local logo in search, profile, and map slots.
- #361 `51bac35d` dex310: map 14 fair-use brand logos to committed local files (Quality Inn, DoubleTree, Econo Lodge, Candlewood Suites, Sleep Inn, Garner, Food City, JW Marriott, Ritz-Carlton, Comfort Inn, Comfort Suites, Ascend, MainStay, and Suburban Studios).
- #362 `31119265` dex311: cache `udxHeatRestyle` county styles and skip unchanged county restyles.
- #363 `67aeaba9` dex312: recolor county fills when the selected company changes, including the bubbles layer.
- #364 `8944bda8` dex313: speed up the first Dex search keystroke. The commit message does not state a millisecond result.
- #365 `c1b1dd9b` dex314: clear company overlays when leaving a heat brand.
- #366 `5ce9b793` dex315: restore the bubbles pane when Heat falls back to bubbles. The commit message names `.leaflet-udxPts-pane`.
- #367 `c448684a` dex316: keep company history entries intact when switching brands.

Relayed by Captain Dex, 2026-12-19, and not re-measured in this pass: live QA 56 sessions / 0 errors; byte-for-byte parity across `dex4a` / `dex4b` / `dex4c` at https://dex4c.ultredex.workers.dev with 11,755/11,755 identical files and explicit HTML/JS `Content-Type` headers; BUG-004 first-keystroke latency under 29 ms. `BUGS.md` has no BUG-004 section. The repo files that name BUG-004 are `app/qa/dex145-bugs.md`, `app/qa/dex209-bugs.md`, `app/FIXES.md`, and `app/tools/test_bug004_first_keystroke_latency.mjs`.

Merged on `main` after dex316, through #425, from `git log`:

- #368 `84ac71af` dex317: rank `#gq` Enter by place prominence and keep geo scope in sync.
- #369 `501724bd` dex318: cache `Oc()` date, `Be()` dissolved flag, and empty-search sort.
- #370 `90f9444b` dex319: keep the geo filter when Directory returns from Saved.
- #371 `9904a3b1` dex320: defer `dex.json` until state outline canvases paint.
- #372 `c3bea926` dex321: keep Paris and the United States deterministic on geo Enter.
- #373 `a5750fc5` dex322: keep the desktop layer button inside the viewport.
- #377 `9e9e9ce4` dex323: keep France, Chicago, and Institutions across Directory returns.
- #379 `e59758b0` dex324: paint Wawa map fills, bubbles, and legend vivid red.
- #382 `d2f9bd40` dex325 (merged by `ge0r9b`, 2026-12-20): seat the embed Directory United States bar on the iframe floor (`html.udx-embed #barBottom { bottom: 0 }`).
- #383 `9f6ed79e` (merged by `ge0r9b`, 2026-12-20): align embedded Directory top rows with the Vote tab.
- #381 `ca4f137d` dex326 (merged 2026-12-23 3:35 PM ET): use black geo silhouettes and keep institution flags.
- #385 `34a4d210` dex327 (merged 2026-12-23 4:17 PM ET): show the France directory list when Directory returns.
- #389 `06f46b63` dex328 (merged 2026-12-23 4:30 PM ET): draw school district boundaries on the United States view.
- #391 `8475abf0` dex329 (merged 2026-12-23 4:40 PM ET): draw US House district boundaries on the United States view.
- #395 `7de49edc` dex330 (merged 2026-12-23 4:50 PM ET): draw state house district boundaries on the United States view.
- #398 `7dd09e67` dex331 (merged 2026-12-23 5:02 PM ET): match standalone Directory bar heights to the Vote tab.
- #401 `563f8f03` dex332 (merged 2026-12-23 5:12 PM ET): match standalone bottom place bar height to the Vote tab.
- #404 `c855b1cc` dex333 (merged 2026-12-23 5:25 PM ET): match standalone round map buttons to the Vote tab 8px right inset.
- #407 `eb6355f5` dex334 (merged 2026-12-23 5:41 PM ET): match standalone round map buttons to the Vote tab see-through fill.
- #410 `2599f266` dex335 (merged 2026-12-23 5:52 PM ET): match embed round map buttons to the Vote tab see-through fill.
- #413 `b23f83d9` dex336 (merged 2026-12-23 6:14 PM ET): match the Directory top-row left side to the Vote tab.
- #416 `175b2c6c` dex337 (merged 2026-12-23 8:18 PM ET): move the desktop boundary buttons above the place bar.
- #418 `d26c6ecd` (merged 2026-12-23 9:08 PM ET): import shared past-year state legislative lines. `data/sld` on that merge contains only `v4-sld-lines.json`. Not deployed (relayed by Captain Dex).
- #421 `81156170` dex338 (merged 2026-12-23 9:34 PM ET): draw past-year state legislative plans for the selected year. `data/sld` on that merge contains only `v4-sld-lines.json`. Not deployed (relayed by Captain Dex).
- #425 `a8ce9f3c` dex339 (merged 2026-12-24 3:12 AM ET): post embed Directory `#dq` text to the parent. Merged and not deployed. Live channels were last reported as dex4a dex325, dex4b/dex4c dex316, and production dex300.

Open PR #424, the 2008-2015 state legislative lines import, is still open at `8aca8f15`. It is now dirty against main, still uses dex339, and must move to dex340 and rebase before it can merge.

PR #300's commit message says a ZIP left its state on the directory filter, so a later query such as harvard or chicago was scoped to that state and the list came back empty, and that the fix drops that implicit ZIP state when the query has no rows and ships the bundle as dex289 on top of dex288.

Product merges on `main` after PR #275 (`56adce11`) and through PR #300, from `git log` (docs-only ledger PRs omitted):

- #276 dex-admin entity_id-first org lookup
- #238 no ultredex-geo fetches on desktop home (BUG-010)
- #273 stage 2026 congressional districts (us-cd-120) for 9 states
- #278 Nebraska legislative district search aliases
- #279 dex274, skip US county tiles outside the United States
- #282 dex275, skip the LSIB world-country tiles when the picked country has a wadm admin-1 pack
- #283 dex276, keep the People search off the first keystroke
- #284 dex277, defer candidate and profile-shard fetches on a 1-character query
- #287 dex278, finish Slow 3G street tiles before the dex prefetch
- #290 export reads the prod Neon schema as well as the legacy copy DBs
- #291 migration `0037_ipeds_country_admin1.sql` (country and admin1 for 3 IPEDS colleges)
- #292 migration `0034_company_dedupe_8.sql` (retire 7 duplicate companies)
- #297 migration `0035_zz_country_wikidata_9.sql` (country=zz to Wikidata ISO2 for 99 orgs)
- #296 migration `0036_brand_parent_nid_verified_10.sql` (parent_nid for 38 verified brands)
- #299 dex-admin ID validation (`loadPerson` and geo/location id checks)
- #295 dex279, skip Mexico boundary packs when the map centre is in the US
- #311 dex281, omit the embed tab bar and toggle the three location layers
- #312 dex282, seat the institution field beside its button
- #313 brand heat map shows every visible county
- #314 lock `#rail2` map buttons at 48px
- #315 frame the continental US on phone and close the top-bar gap
- #316 Directory place-list names on the x=54 column
- #317 clear the center Dex bottom-nav button
- #319 dex285, Unisearch handoff; #318 Directory location names and brand logos
- #320 parent company's child brand logo in the institution row
- #321 embed mode on Directory and Saved shared with v4
- #300 dex289, out-of-state search after ZIP selection

`migrations/` on this commit contains `0001`–`0006`, `0008`–`0012`, `0014`–`0026`, `0028`–`0030`, `0034`–`0039`, and `0041`. `0007`, `0013`, `0027`, `0031`, `0032`, `0033`, and `0040` are not in the directory. Whether `0038`, `0039`, and `0041` are applied on production Neon is `UNKNOWN (needs confirmation)`.

### Architecture and Workers

Public Worker `ultredex` is `wr/wrangler.jsonc` (`name` `ultredex`, `main` `worker.mjs`, https://ultredex.ultredex.workers.dev). `admin/README.md` also names public Worker `v3`. No wrangler file in this repo sets `"name": "v3"`. Admin Worker `dex-admin` is `admin/wrangler.jsonc`.

Channel Workers, from the committed configs and `handoff/PIPELINE.md`:

| Worker | Config | Host | Role | Starting baseline |
|---|---|---|---|---|
| `dex4a` | `wr/wrangler.dex4a.toml` | https://dex4a.ultredex.workers.dev | Alpha. Active integration. | Clean/empty for new queue work not yet started, plus post-baseline builds once promoted. Owner `dexA`. |
| `dex4b` | `wr/wrangler.dex4b.toml` | https://dex4b.ultredex.workers.dev | Beta. Base version. | `dex288`, the Ultrevote baseline named in `handoff/PIPELINE.md`. Owner `dexB`. |
| `dex4c` | `wr/wrangler.dex4c.toml` | https://dex4c.ultredex.workers.dev | Clean RC. | Same `dex288` baseline. Owner `dexC`. |

Each channel config sets `main = "worker.mjs"`, `compatibility_date = "2026-11-09"`, `account_id = "70fb78652c6b23388e9701fdc675342d"`, `workers_dev = true`, `preview_urls = false`, assets `directory = "../deploy/stage"`, `binding = "ASSETS"`, `html_handling = "none"`, `not_found_handling = "none"`, `run_worker_first = ["/snap/*.pmtiles"]`, and `FEATURES = ""`. None sets `DATABASE_URL`. `handoff/PIPELINE.md` says the Cloudflare account switch for these channel Workers is pending with George, and not to live-deploy them until that switch is done. Whether any channel Worker is currently deployed is `UNKNOWN (needs confirmation)`.

### Data, schema, and snapshot pipeline

Neon authoring store: project `cold-union-25061003`. Never touch Ultrevote Neon `summer-sunset-23406707`. Schema files are under `migrations/`. The public app reads static snapshots, not live SQL (`DESIGN.md` principle 6). `app/package.json` script `build:data` runs `app/tools/export_snapshot.py` and then `app/tools/precompress.mjs`. `deploy/prepare-worker-assets.sh` stages `app/public` assets onto a directory that must already contain the snapshot and `.pmtiles`. The snapshot tree itself is not in git. Later schema notes stay in the Data model section below. Apply status of migrations after the 2026-12-18 ledger reads is `UNKNOWN (needs confirmation)` unless a later `handoff/SIZE.md` line records a read.

### Budgets and caps

`app/PERF.md` says KB = 1,000 bytes, and that the enforced limits live in `app/qa/perf-budgets.json`. A median worse than `limit` fails the build. The opening table in `app/PERF.md` is the udx.026 baseline from 2026-10-29; the current limits are the JSON values below.

| Metric | Target | Limit |
|---|---|---|
| `boot_gzip_kb` | 400 | 266 |
| `boot_wire_kb` | 400 | 213 |
| `home_county_tiles_kb` | 0 | 430 |
| `fcp_ms` | 1500 | 1650 |
| `interactive_ms` | 2500 | 4500 |
| `lh_score` | 94 | 94 |
| `search_keystroke_ms` | 100 | 60 |
| `search_keystroke_p95_ms` | 100 | 115 |
| `geo_keystroke_ms` | 60 | 60 |
| `profile_warm_ms` | 160 | 160 |
| `profile_warm_max_ms` | 300 | 300 |
| `panzoom_frame_p95_ms` | 17.5 | 17.5 |
| `panzoom_fps` | 58 | 56 |
| `panzoom_longtask_max_ms` | 50 | 60 |
| `panzoom_longtasks` | 0 | 2 |
| `load_page_errors` | 0 | 0 |

Neon free-tier limits recorded from the 18 Nov handoff Doc, and not re-queried here: 1 GB per branch, compute cap 0.25 CU (`handoff/02-spec.md`, Neon section below).

Saved rows are capped at 200: `app/src/web/main.ts` writes `rows.slice(0, 200)` to `localStorage` key `udx.saved.v1`.

Sizer's ledger lines in `handoff/SIZE.md` (not re-checked here) record that production Neon was unchanged by the read-only checks attached to #276, #290, and #299, and that #291, #292, #297, and #296 each found `0037`, `0034`, `0035`, and `0036` not applied on production at those 2026-12-18 reads. Whether any of those four has been applied since is `UNKNOWN (needs confirmation)`. The same ledger's last public-Worker deploy note, on the #295 line, says production was still ultredex version 215 and v1 version 182 at 100% ("dex278 #287 main 8da19b6d") and that no version was uploaded for #295. Whether dex289 is live is `UNKNOWN (needs confirmation)`.

`app/src/web/main.ts` still sets `UI_BUILD` to `dex094`. The committed page's build mark is the `<!-- dex321 -->` comment and the hashed script name in `index.html`, not that source constant. `app/BUILDS.md` still ends at the dex145 row and does not record dex321.

## What it is

From `README.md`:

> A fast, lightweight directory and map of institutions, organizations and people. It mirrors Ultrevote's UI style, with **no votes, seating charts, analytics or charts**.

The 18 Nov 2026 Ultredex handoff Google Doc (id `1AaFSofUjm-7Y62ZNUpV36oR0LfD3oLgXrRpoB43Foy0`, https://docs.google.com/document/d/1AaFSofUjm-7Y62ZNUpV36oR0LfD3oLgXrRpoB43Foy0/edit) calls it G's standard reference database and directory web app of institutions, places, public figures, companies, and geography. PR #14's `HANDOFF.md` (https://github.com/ultredex/ultredex/pull/14) says the current priority is to finish the features Ultredex already has and to clean the database, and that it is not yet Ultrevote's directory. The public app reads static snapshots. It does not serve live SQL.

Surfaces named there:

- **Dex** — institutions and organizations, worldwide.
- **Geo** — standard government boundaries (countries, ADM1, ADM2, postal codes, US congressional districts) with a default geo.
- **Topic** — tags on Dex entries.
- **Results list** — synced both ways with the map.
- **People** — all US federal election candidates and members of Congress (no vote records).
- **Profiles** — every institution and person, from list name or thumbnail, with website link and map.

`DESIGN.md` section 0 says the same exclusion (no votes, results, seating charts, analytics, or charts) and says the product is global from day one. `DESIGN.md` section 11 item 1 records an unresolved conflict: an account-split plan seed said Ultredex never holds election, candidate, vote, or officeholder data, while G's message asked for a people directory of all federal candidates. The schema supports people and keeps them out of `dex_api`.

Layout named in `README.md`: `app/` (Hono + TypeScript, `npm run build`, QA in `app/qa`), `tools/` (data build scripts), `migrations/` (Postgres schema: ids, names, bboxes only; geometry is served as static PMTiles / gz chunks), `reports/` (build and data-check reports). Large static data is built locally and not committed.

## What `main` actually contains

`app/src/app.ts` on this commit:

- `BUILD` = `udx.089 dex089: global name search (US cities, towns and school districts outside PA, non-US places, 4 missing US companies) with big-entity-first ranking; no votes`
- `DATA_VERSION` = `udx045`
- `GET /api/health` returns JSON with `ok: true`, `static: true`, that build string, `dv: udx045`, `db: null`
- every other `/api/*` returns 404 `static_only`

`app/src/web/main.ts` line 3: data is static snapshot files only (`public/snap/<dv>`). No API, no database. Line 47: dex094 bottom nav is Profile, Directory, a reserved center slot, Saved, News. The tab is not in the URL. Saved rows are `localStorage` under key `udx.saved.v1` (`SAVED_KEY` in that file). `renderNews()` shows "No news in this snapshot." when the manifest has no news.

`app/public/index.html` on `main` loads `/app.css` and `/app.js`, preloads snapshot `udx045` manifest `/snap/udx045/manifest.254a0e76.json`, and puts the Boundaries button inside `<div id="rail">`. `app/public/current.json` points at the same `udx045` manifest. `app/public/app.js` is 121,874 bytes and contains the marker `/*udx-ins094*/`. `app/public/app.css` is 27,425 bytes. The `snap/` tree those URLs name is not in git (`app/public/snap` is absent in this checkout). `.gitignore` ignores `*.pmtiles`, `deploy/stage/`, and `deploy/stage-*/`.

`app/src/server.ts` is the local static server. It does not read `DATABASE_URL`. `app/src/db.ts` can open a Neon HTTP client and is not imported by `server.ts`. `app/MOCKUP.md` says the same. `app/src/worker.ts` is a Worker entry that wraps `createApp()` and its comment says it is not deployed. The Worker config that is actually in `wr/wrangler.jsonc` points at `wr/worker.mjs`, not at `app/src/worker.ts`.

`deploy/prepare-worker-assets.sh` copies `app/public/app.js`, `app.css`, and `_headers` onto a stage that must already contain `index.html` and `.pmtiles`. Its comment says the bundle in the repo labels itself dex091, and that copying `index.html` from the repo onto a dex088 stage would point the app at manifest `254a0e76`. The script writes 64 KiB `*.pmtiles.r` sidecars via `app/tools/pmtiles_parts.mjs`.

## Features present in the `main` UI source

From `README.md`, `app/MOCKUP.md`, `app/src/web/main.ts`, and `app/public/index.html`. `MOCKUP.md` is the udx.001 mockup note and is older than the dex094 UI; where they disagree, the TypeScript and HTML on `main` win.

- Dex search and a type menu (families and kinds). People is a second mode in the top bar (`#tDex` / `#tPeople`).
- Geo crumbs, geo search, and a postal-code chip (`#pcPick`).
- Topic filter. In People view the topic bar is disabled (`MOCKUP.md`).
- A list synced with the map. `MOCKUP.md` says the list renders 120 rows at a time.
- Profiles opened from the list, with website, parent, relations, identifiers, sources, image credit, and a map of areas and points. URL state is `#s=` base64url JSON (`MOCKUP.md`, "Reused from v3").
- Map: Leaflet 1.9.4, copied from Ultrevote v3 assets (`MOCKUP.md`). Boundary tiles are PMTiles. `wr/worker.mjs` exists because Workers static assets ignore `Range`.
- Five-tab bottom nav: Profile, Directory, empty center slot, Saved, News (`main.ts`, `index.html` `#navTabs`). Saved rows are capped at 200 (`rows.slice(0, 200)` in `main.ts`). News reads `manifest.news` and otherwise says "No news in this snapshot."
- Insights: `app/public/insights.js`, styles marked `udx-ins094` in `app.css`, and a second script appended to `app/public/app.js` under `/*udx-ins094*/`. `app/tools/build_ins094.mjs` is the build step. PR #6's title is "dex094: topic filter, UniSearch scope, and five-tab nav". PR #14's `HANDOFF.md` says skipping that step after esbuild drops the suffix. `git grep` on 2026-11-19 found the suffix missing from PR #7 and PR #9 and present on PR #12 and PR #13.
- `app/tools/build_web.mjs` also emits `listpts.js` and `postal.js`. PR #14's `HANDOFF.md` says `listpts.js` draws location dots and `postal.js` loads on the first code-like geo query. The trigger sentence was not re-checked in `main.ts` for this pass.

Not in the product, by `README.md` and `DESIGN.md`: votes, seating charts, analytics, charts, election results.

## Architecture

```
local Postgres (authoring)
    tools/export_snapshot.py  ->  public/snap/<dv>/   (not committed)
    app/tools/build_web.mjs   ->  app/public/app.js, postal.js, listpts.js
    deploy/prepare-worker-assets.sh
        copies app.js, app.css, _headers onto a stage that already has snap + pmtiles
        writes *.pmtiles.r / *.pmtiles.r.json sidecars
    wr/worker.mjs + wr/wrangler.jsonc
        Worker runs only for /snap/*.pmtiles (Range -> 206 from 64 KiB sidecars)
        other files are static assets

admin/  (separate Worker, dex-admin)
    reads and writes Neon schema dex
    does not rebuild or deploy the public site
```

`README.md` says geometry is static PMTiles / gz chunks and Postgres holds ids, names, and bboxes.

`DESIGN.md` section 6 describes the snapshot layout (`manifest.json`, `search/<family>`, `topics`, profile shards `p/<hh>`, point files `pts/`, geo topojson, and `v1/*.ndjson.gz` for an Ultrevote import). `app/MOCKUP.md` "Deviations from DESIGN.md" says shape bundles on the mockup are GeoJSON, not topojson, and lists extra files (`geo-index.json`, `members/<state>.json`, `public/current.json`).

## Infra

### Workers named in wrangler configs on `main`

| Config | `name` | What the file says |
|---|---|---|
| `wr/wrangler.jsonc` | `ultredex` | `main`: `worker.mjs`. `compatibility_date`: `2026-11-09`. Assets directory `../deploy/stage`, binding `ASSETS`. `run_worker_first`: `/snap/*.pmtiles`. Comment names https://ultredex.ultredex.workers.dev |
| `admin/wrangler.jsonc` | `dex-admin` | `main`: `src/index.ts`. `compatibility_date`: `2026-11-18`. `workers_dev`: true. Var `APP_NAME` = `Dex admin`. Comment: secrets `ADMIN_PASSWORD`, `SESSION_SECRET`, `DATABASE_URL` are set in the dashboard or API, never committed. `account_id` is in this file. |

No wrangler file in this repo, and none on `origin/dex135-live` (`wr/wrangler.jsonc` there is still `"name": "ultredex"`), sets `"name": "v3"`.

`admin/README.md` still names a public Worker `v3` and says a deploy from `admin/` must not change `ultredex` or `v3`. It gives the admin URL https://dex-admin.ultredex.workers.dev. Where the `v3` script's wrangler config lives is still partly open. See the 2026-11-19 note below.

**2026-11-19.** The live Worker script, which the overlay imports (`wr/live/overlay-template.mjs` imports `./worker.js`), is recorded in git at `wr/live/worker.js` (PR #36, sha256 `ba429765`…). Per Sizer's read-only Cloudflare check on 2026-11-19, v1's deployed main module worker.js matches `wr/live/worker.js` (sha256 `ba429765`…), and `ultredex` and `v1` run the same script, with only an ASSETS binding. See 'Cloudflare footprint (2026-11-19)' in `handoff/SIZE.md`. No wrangler file in the repo sets `name` `v1`, so the v1 deploy config location stays partly open.

`app/BUILDS.md` records Cloudflare account id `70fb78652c6b23388e9701fdc675342d` (also the `account_id` in `admin/wrangler.jsonc` and hardcoded in `deploy/deploy.sh`) and a display name "Ultredex@icloud.com's Account". dex074 is recorded there as live at https://ultredex.ultredex.workers.dev on 2026-11-05, version id `4db4b3b8-de11-42f4-84d9-70939b7da362`. That row is older than the live HTML checked below.

### What the public Workers returned on 2026-11-19

GET with `User-Agent: ultredex-handoff-read`. Both hosts returned the same body.

| | https://ultredex.ultredex.workers.dev/ | https://v1.ultredex.workers.dev/ |
|---|---|---|
| Status | 200 | 200 |
| HTML length | 6,304 bytes | 6,304 bytes |
| HTML sha256 | `9bfbf2bfcd44b80d3ae40fd3b432737c2bec3180d35eba116161770586307c96` | same |
| HTML comment | `<!-- dex145 -->` | same |
| Script | `/app.dex145.044a404b7b2b8e8e81a21cff54d53211.js` | same |
| Stylesheet | `/app.dex143.fe0c4f2daaf1a73d43f00ef45fffa358.css` | same |
| Dataset in the HTML | `udx046`, manifest `/snap/udx046/manifest.a063fee607125ef4b9bce0194e7ed945.json` | same |
| Tile preload | `fetch(u+".r/000000"...)` | same |
| `Range:` in the HTML | absent | absent |
| `#rail` | `<div id="rail" class="rail"></div>` | same |
| `#rail2` | present | same |
| Response header | `x-ultredex-worker: 1` | same |

`/api/health` on both hosts, 74 bytes, sha256 `574e34e6e828a44d491d4e33bf8b710aee4d477aac7809f41830dab001c1af0e`, body:

```json
{"ok":true,"static":true,"build":"udx.092 dex092","dv":"udx045","db":null}
```

That health JSON does not match the HTML (dex145, dataset `udx046`). The JavaScript file's bytes were not downloaded in this pass (HEAD returned no `content-length`). PR #14's `HANDOFF.md` says a GET the same day saw 6,295 HTML bytes and a script of 246,184 bytes, and that the script contains the strings `valid-to.json`, `Dissolved `, `.r.json`, and `__udxChunk`. Those byte counts do not match the ship record below or this pass's 6,304-byte HTML measurement. This pass did not re-download the script, so the string claim stays that PR's reading.

`main`'s `index.html` is 6,301 bytes, loads `/app.js`, preloads `udx045` manifest `254a0e76`, and puts the Boundaries button inside `#rail`. There is no `<!-- dex145 -->` comment. `deploy/prepare-worker-assets.sh` copies `app.js` and `app.css` and does not rewrite `index.html`, so it does not retarget the hashed names the live page loads.

### Ship record (18 Nov 2026 handoff Doc)

Source: Google Doc "Ultredex handoff — November 18, 2026", id `1AaFSofUjm-7Y62ZNUpV36oR0LfD3oLgXrRpoB43Foy0`, sections 1–5, read in full on 2026-11-19 from the complete Markdown export. The Doc says its facts come from memory, the box, the dex145 deploy record, Drive, a read-only look at this GitHub repo, and a read-only Neon project list. Cloudflare worker versions were not re-listed that evening; the ids come from `/workspace/ultredex-dex145/deploy/dex145-deploy.json` on the box. This pass did not re-check them against the Cloudflare API. Neon row counts in that Doc were marked unknown that turn; `handoff/08-db-findings.md` is the later read.

- Build dex145, shipped 18 Nov 2026 at 5:50 PM America/New_York.
- Both public URLs should be the same build. The 19 Nov GET above returned the same HTML sha256 from both hosts.
- Worker `ultredex` version v69, version id `3a83ba90-441a-4600-af15-eb7dea28db46`, deployment `aac92909-82a3-4e42-b1af-29ebc3d343a1`. Rollback named there: v68 `0d0d7b7c-1e1f-4e56-95ef-dc5c95f67a76` (deployment `e63b4e63-373f-4ef4-b305-a658903eea90`).
- Worker `v1` version v37, version id `b2220222-17cf-4202-8f05-3895de2161c5`, deployment `b63f87eb-12d5-4b0b-b088-b437043e9ecd`. Rollback named there: v36 `42f481e0-229e-4eae-8597-29b245a8d4ba` (deployment `f0989568-5b2c-4e93-9536-c2b6884aefef`). Where the `v1` Worker is configured is still partly open. See the 2026-11-19 note under Workers named in wrangler configs. No wrangler file in this repo sets `"name": "v1"`.
- JS `app.dex145.044a404b7b2b8e8e81a21cff54d53211.js`, 246,199 bytes, hash `044a404b7b2b8e8e81a21cff54d53211`. CSS still `app.dex143.fe0c4f2daaf1a73d43f00ef45fffa358.css`. HTML hash in the Doc `cfa153cb229a09f2063c55a218ea1072` at 6,304 bytes (algorithm not named; this pass's sha256 of the 19 Nov body is the table above, same length). Snapshot `udx046`, manifest hash `a063fee607125ef4b9bce0194e7ed945`.
- dex145 added school districts to the map-only boundary menu and geo filter: 13,301 packed (Ultrevote has 13,305), ids `school:{GEOID}`. Postal ZCTA in the same menu: 33,774 packed, ids `postal:us:{ZIP}`. It also fixed a school-name search freeze. Five Ultrevote school names were not packed: Maine Grand Lake Stream Plantation; Michigan Melvindale-Northern Allen Park Schools; New Hampshire White Mountains Regional School District; New Jersey Ramapo Indian Hills Regional High School District; Texas LaPoynor Independent School District.
- Ship-record checks, not re-run in that Doc or in this pass: 20 stores in AL-01; 29 in CA-12; Shawnee Mission `school:2011640` with 20 Starbucks; ZIP `postal:us:67202` with 1 Starbucks and an outline; Kansas schools layer 286 districts, 128 points, about 1.5 ms draw.
- dex144 shipped 4:53 PM America/New_York the same day and is the rollback target named in the Doc. It fixed a Mac Safari freeze (no grid redraw on pan, no raw points over clusters) and drew dots for the whole viewport (16,760 Starbucks US). JS was `app.dex144.18cdd79ad8a7f8711808a1105eea288e.js`. The Doc says iPhone WebKit and a six-rule sweep were not re-run, and the stored note is truncated.
- Deploy and roll back: the dex145 folder has the ship record and assets, not a script with the exact command lines. Do not invent a new deploy path. Rollback is the prior version ids above. The exact wrangler rollback command was not in that folder.
- Cloudflare account id, from earlier memory in the Doc (not re-verified that turn): `70fb78652c6b23388e9701fdc675342d`. The login seen that turn was `ultredex@icloud.com`. The same account id is in `admin/wrangler.jsonc` on `main`.
- Historical deploy method, memory dated 6 Nov 2026 in the Doc: from `/workspace/ultredex/wr`, `npx wrangler deploy`, with `CLOUDFLARE_API_TOKEN` set from `ULTREDEX_CF_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` set. The Doc says OAuth hits error 10034 and to use the token G set. The token-bearing command line is not copied. The Doc says that `wr` tree may be gone after the 17 Nov wipe, and that live assets then sat in `/workspace/ultredex-dex145/deploy/`.
- G sets secrets. The Doc says never put tokens or passwords in chat, the handoff, or the repo.
- After any live ship the Doc requires Playwright WebKit and Chromium, plus iPhone 13 and Mac Safari desktop, already passed, then a ping to Success.
- Weekly usage "about 96.3%" when that handoff started, a remembered credit reset of Tuesday 24 Nov 2026 at 10:35 AM America/New_York, and "do not start a new build unless G adds credits" are a snapshot from the evening of 18 Nov 2026. They are not a standing rule. Standing RULES rules 6 and 7 win (`handoff/01-rules.md`).

### dex145 source (not in git yet)

The Ultredex orchestrator (19 Nov 2026) said the dex145 source lives on the ultrevote Drive as `ultredex-dex145-source.zip`, Drive id `17CfWYGquUPxt-MOE3R6iG90uX7Ay4kqw`, and was not yet in git when that was said. The orchestrator was moving it into git next. Later the same day, `origin/main` moved to `b7cb8f3` ("dex145: commit the live udx046 frontend", PR #16). That commit adds `app/public/app.dex145.044a404b7b2b8e8e81a21cff54d53211.js`, the dex143 CSS filename, `app/public/index.html`, `app/public/current.json`, and `app/qa/dex145/`. This handoff was rebased onto that commit and the new files were not re-read. The sentences below that say `main` is `e9cc3bc` describe the tree the Doc and the earlier passes saw. The same file is in `handoff/08-db-findings.md`: 136,823 bytes, modified 18 Nov 2026, 5:50 PM ET, the same clock time as the ship. It was not unzipped. Older dex135–dex144 packs are listed there too. Remote heads when this branch was cut did not include a `dex145` branch. The newest backup branch in git is `origin/dex135-live` (open PR #10).

### Where the 18 Nov Doc says things live

**Never touch Ultrevote Neon `summer-sunset-23406707`.** Ultredex uses project `cold-union-25061003` only. Do not use Ultrevote's Cloudflare account for Ultredex deploys. Source: that Doc, sections 2 and 3.

The Doc says the box is temporary and was wiped around 10:47 AM America/New_York on 17 Nov 2026. Copies named there were rebuilt on 18 Nov. Do not treat the box as the system of record. Copy accepted work to Google Drive or Ultredex Neon the same day.

Box paths in the Doc (not this checkout): `/workspace/ultredex-dex145/` (live-ship tree), `/workspace/ultredex-dex136` through `/workspace/ultredex-dex144`, `/workspace/ultredex/` (deploy backups and some QA from dex132–dex135), `/workspace/ultredex-build/` (Dex admin Worker source), `/workspace/ultredex-dex135-live-pack/`, `/workspace/recovered-lp-lpa/`, and `/workspace/ultredex-recovered-lp-lpa-dex131.zip`.

Drive, confirmed in the Doc that turn: parent of the dex145 source zip `0ADdYfP9I-V-HUk9PVA` (My Drive root; the ship record also says the same place as the dex144 zip). Zips `17CfWYGquUPxt-MOE3R6iG90uX7Ay4kqw` (source) and `1f9UBB5Kwde7M-HekUcyisQVR2wWGWyF9` (QA). From memory, not re-listed that turn: icons folder `1XwwtE70SK6Vt8Nf0eXQX7nKiWTL7SsbT` (10 Nov 2026); lean official geography folder `1BOTbzt__BXTDOtGED_5E5Z6Om3ztQpOA` (10 Nov 2026, 407 MB, sha256 `3a4d9c8bc0c4c22773bab487d57ec2e21093f196c8797bb621894b5a5107c455` at upload); dex136–dex144 zips, with dex144 source `1pdkX-7tTu34Pz4yuZiJmr_6Rzy8KwInS` and QA `11LmVfxxlTa6ZuJ463bXbSP1xBxe1PEUZ` given as examples. Other ids were left in box deploy records.

GitHub as the Doc read it that evening, not a description of later commits: `main` at `e9cc3bc` (18 Nov 2026, 12:49 AM America/New_York), sitting on `a84b17aa` (dex094, merged 9 Nov). Main did not contain the dex145 front end or public-app work from dex095 through dex145. PR #10 was open and only reaches dex135. The API returned at least PR #7; its title was not fully retrieved. The Doc says the repo reported 4 open issues. That count was not re-checked here. On 19 Nov an issue search returned none (`handoff/03-bugs-and-issues.md`). The Doc's source of truth for the public site that evening was the box plus Drive zips, not GitHub.

Neon listed read-only that turn: org `org-sweet-morning-74307597`, project `cold-union-25061003` (name `ultredex`), aws-us-east-2, Postgres 18, free-tier 1 GB branch limit, compute cap 0.25 CU, last compute activity in the API record 18 Nov 2026 at 5:18 AM America/New_York. From earlier memory, not re-listed that turn: production branch `br-sparkling-river-b445pvqb`, compute `ep-shiny-shadow-b4is77yn`, loaded 9 Nov 2026 from `udx_final_20261109.dump`, alert thresholds previously relayed as 0.25 GB egress or 5 CU-h per 12 hours and 0.5 GB or 10 CU-h per day. Row counts were unknown in the Doc.

IDs: the Doc says keep them aligned with Ultrevote and do not invent prefixes. Live examples it names: `school:{GEOID}` (`school:2011640`), `postal:us:{ZIP}` (`postal:us:67202`), Canadian `ca-csd:` and related `subdiv:ca-xx` from earlier pack work. Snapshot family `udx046`.

Lost in the 17 Nov wipe, per the Doc's shared-journal note (~10:47 AM America/New_York): `/workspace/ultredex` and Ultredex working files, including unshipped accepted Starbucks packs 60–96, retail batches, official geo packs, QA notes, dumps, and CSVs. Many `official_202611*` packs had been accepted locally only and were not published to the live snapshot or, as far as those notes show, re-uploaded that day. Do not assume those trees are recoverable unless they are on Drive. G's instruction after the wipe was to forget that lost data and focus on features and the interface. A later unlink-first rebase was the planned way to fold accepted official packs; the Doc says that work was local and is not known to have survived.

The Doc says these survived or were rebuilt: the live site (then dex130, by that evening dex145) and the Ultredex Neon load of 9 Nov; the Drive icon and lean-geo folders (memory, not re-listed); dex140's recovery of 58 `lp/35e4df14` store-dot files from an old workers.dev preview; the 18 Nov box trees and Drive zips for dex136–dex145; GitHub's dex094 app, the admin Worker via PR #11, and PR #10.

Still unchecked in the Doc that evening: after the wipe, `/snap/udx046/lp/` store-point files 404'd, and whether every sidecar is on live after the dex140 restore was not re-checked. At dex137, packed companies lacked parent/subsidiary links (the subsidiary field showed locations) and list rows had no icons. dex138 shipped icons and a static child-to-parent map (903 pairs from Neon `org_relation`). Whether that hierarchy is complete on live was unknown that turn.

The Doc's suggested next work that evening, "when usage allows; no builds tonight" (the usage halt is the snapshot above, not a standing rule): put dex145 source on GitHub; finish the editor and wire the public site to Ultredex Neon without writing incomplete data; close the five unmatched school names if Ultrevote ids align without new prefixes; confirm the `lp/` sidecars; do not rebuild lost unshipped packs unless G asks; do not start distance sort. The 19 Nov orchestrator note says the dex145 zip is being moved into git. The public app on `main` still reads static snapshots, not Neon.

### Neon

**Never touch Ultrevote Neon `summer-sunset-23406707`.**

Project id `cold-union-25061003`. This documentation pass did not connect. A read-only pass on 19 Nov 2026 is summarized in `handoff/08-db-findings.md`. That pass found one branch, `production` / `br-sparkling-river-b445pvqb`, database `neondb`, 37 `dex` tables, 748,446 rows, and no child branch. `dex.change` has 52 `retire` rows, which matches PR #11's statement that `0005_change.sql` is already applied. The 8 Nov reports that called `neondb` empty are older than that pass.

`admin/README.md` names role `dex_admin` (read/write on schema `dex` only) for that branch. The connection string is not copied into this handoff.

`reports/neon-final-payload-2026-11-09.md` describes a local payload only (36 tables, 42 views, 741,284 rows, about 108 MB on disk). It says there was no Neon connection. The 19 Nov counts are larger. See `handoff/08-db-findings.md`.

## Data model

Schemas named in `migrations/0001_init.sql`: `dex` (private tables), `dex_api` (Ultrevote read contract, views only), `dex_web` (app-only views, including people). The file header says it was a local draft on 28 Oct 2026 and was not applied to any Neon. It requires PostGIS and `pg_trgm`.

Tables created in `0001_init.sql`: `license`, `source`, `dataset`, `country`, `kind`, `id_scheme`, `geo_unit_type`, `geo_plan`, `geo_unit`, `geo_geom`, `topic`, `org`, `org_ident`, `org_alias`, `org_relation`, `org_topic`, `org_location`, `location_unit`, `org_area`, `person`, `person_ident`, `person_role`, `person_location`, `image`, `change`, `redirect`, `setting`.

Views in that file: `dex_api.v1_dataset`, `v1_country`, `v1_node`, `v1_org`, `v1_org_relation`, `v1_org_location`, `v1_org_geoid`, `v1_alias`, `v1_image`, `v1_source`; `dex_web.v1_person`, `v1_person_role`, `v1_profile`, `v1_profile_areas`, `v1_profile_points`. `SCHEMA-INVENTORY.md` says no `dex_api` schema existed in the 20 Oct 2026 Ultrevote dump; the contract was on paper in `docs/v3/ULTREDEX-READ-INTERFACE.md` on branch `docs/account-split` of `ge0r9b/v3`, which this checkout cannot read.

Later migrations on `main`:

- `0002_slim.sql` (header: local draft, 29 Oct 2026, not applied to any Neon). Moves store points and v3 polygons to static packs, replaces some text keys with int2, adds `dex.admin1_fips`, `dex.org_point_pack`, `dex.org_class`, `dex.flagset`. Contract views are recreated. Prerequisite: `tools/export_cold.sh`.
- `0003_drop_planned.sql`. Drops columns that were always empty (`org.lei`, `org.name_local`, location precision and validity, relation validity, `geo_plan` validity). Views still emit those columns as NULL. Refuses to run if any of those columns has a value.
- `0004_postal.sql`. Area-level `dex.postal_code` (US ZIP/ZCTA, CA FSA, AU postcode/POA, GB outward code, NL 4-digit). Other countries' codes are static files under `static/postal/`. Lat/lon are int4 degrees times 100,000. Header: Neon only when G says the data is final.
- `0005_change.sql`. Recreates a lean `dex.change` (the `0001` table is not the same shape). Columns: `change_id`, `at`, `table_name`, `record_id`, `action` (`insert`, `update`, `retire`, `unretire`, `retract`, `unretract`), `before`, `after`, `source_id`, `citation_url`, `note`.

`migrations/greenfield/README.md` is the empty-database path. Order named there:

1. `bootstrap-greenfield-draft-2026-11-08.sql` (25 `dex` tables, no PostGIS; points and boxes are integer degrees times 100,000)
2. `load_scratch-v2-2026-11-08.sh`
3. `viewwork/view-layer-draft-2026-11-08.sql` (42 views) and `viewwork/load_extras.sh`
4. `final/trim-2026-11-09.sql`
5. `preflight/neon-preflight-2026-11-08.sql` before any restore
6. `preflight/postflight-hash.sql` after load, diffed against `final/manifest-final-2026-11-09.tsv`

The greenfield README says no `elect.*` tables and no `dex.change` rows, and that nothing there was run against Neon. `view-layer-draft-2026-11-08.sql` also creates `org_source`, `org_topic`, `person_source`, and `postal_code` (those four are not in the 25-table bootstrap list). The measured final size in that README, on local scratch database `udx_final_20261109`, is 108 MB on disk, 36 tables, 42 views, 741,284 rows.

`tools/build_main.sh` builds a local database `ultredex_main` from template `ultredex_t3m` on socket `/tmp` port 5544, then applies `0003`, `tools/apply_corrections.sql`, `tools/territory_us.sql`, people load, and `0004`. It refuses to run if `DB` is `ultredex_t2`, `v3src`, or `ultredex`. Paths in the script are `/workspace/ultredex`, which is not this checkout's path (`/workspace`).

`person_role` in `0001` is candidacy, office term, and affiliation. The column comment says no vote counts and no outcomes.

Inventory counts in `DEX-INVENTORY.md` and `SCHEMA-INVENTORY.md` are from an 20 Oct 2026 Ultrevote dump restored locally, not from the 19 Nov Neon read. `DEX-INVENTORY.md` says 137,078 entities in that dump. The 19 Nov read counted 138,745 `dex.org` rows (`handoff/08-db-findings.md`). Gaps the October inventory lists as not loaded (churches, most special districts, tribes, federal agencies, Canada governments, sports teams) were not re-counted in that Neon pass.

## Design system

The visual system is described as a mirror of Ultrevote, not as a separate design-token file.

- `README.md`: mirrors Ultrevote's UI style, with no votes, seating charts, analytics, or charts.
- `app/MOCKUP.md`: "Ultredex looks like Ultrevote v3, minus votes." Look and layout follow v3's `assets-v3027/index.html`: `.v2bar` stacked bars (48px, 8px gap, blurred white), `.rbtn` black round buttons with a 3px white rim, `.chip` pills with a 2px `#111` border, `.crumbs`, Segoe UI / system-ui 16px, `#ddd` map background, zoom control hidden. Leaflet 1.9.4 is copied from `assets-v3027/lib`. Search helpers `src/web/core/search.ts`, `states.ts`, and `geo-entity.ts` are copied from `v3/packages/core/src` at checkout commit `38d1c97` (path in that file: `/workspace/v3-checkout/v3`). Those v3 paths are not in this repo.
- `DESIGN.md` is the database design, not the UI spec. Its title is "Ultredex database design".

There is no `tokens.json` or equivalent in the tree. Colors and type beyond the `MOCKUP.md` list are in `app/public/app.css`, which has later dex094 comments (topic bar, five equal tabs, `udx-ins094`). A full token extraction was not done.

`handoff/08-db-findings.md` records what the 19 Nov findings say to mirror from Ultrevote v2 (https://ge0r9b.github.io/us-districts/v2/), and what not to copy. That section is cited from `ge0r9b/v3`, which this checkout cannot read. The findings say `v3/README.md` still calls the v3 app a scaffold, so the design to follow today is v2, not that scaffold. `app/MOCKUP.md` says the mockup followed v3's `assets-v3027/index.html`. Those two statements are both in the sources; they are not the same tree.

## Environment variable names

Names only. No values. A name appearing in a QA script is not a production secret.

### App and local server

- `PORT` — `app/src/server.ts`, `app/package.json` (`mockup` and `start` set 8890)
- `DATABASE_URL` — `app/src/db.ts` throws if it is missing. The mockup server does not import that module. `app/MOCKUP.md` says the mockup reads no env file and nothing reads `DATABASE_URL`.
- `UDX_NO_MINIFY` — `app/tools/build_web.mjs`

### Public Worker

- `ASSETS` is a wrangler asset binding in `wr/wrangler.jsonc`, not a secret. `wr/worker.mjs` calls `env.ASSETS.fetch`.
- `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` are read by Wrangler. `deploy/deploy.sh` unsets the token and sets the account id in the script. `app/BUILDS.md` also names `ULTREDEX_CF_API_TOKEN` as the token used for the dex074 deploy.
- `RANGE_PORT` — `wr/dev-check.mjs` (default 8791), `wr/render-real.mjs` (default 8792)
- `SHOT_DIR` — `wr/render-real.mjs`

### Admin Worker

From `admin/src/auth.ts` and `admin/wrangler.jsonc`:

- `ADMIN_PASSWORD`
- `SESSION_SECRET`
- `DATABASE_URL`
- `APP_NAME` (plain var in wrangler, value is the string `Dex admin` in the committed file)

### QA and one-off scripts

Found by scanning `*.ts`, `*.mjs`, `*.js`, `*.sh` under the repo, excluding `node_modules`:

`CHROME`, `DIAG_MODE`, `DIAG_OUT`, `DIAG_PROF`, `DIAG_PROF_BASE`, `DIAG_RUNS`, `DIAG_TRACE`, `DIAG_TRACE_BASE`, `E`, `H`, `N`, `O`, `ROUNDS`, `RUNS`, `U`, `UDX053_REF`, `UDX_A`, `UDX_ALLOW_EXTERNAL`, `UDX_B`, `UDX_BUGS`, `UDX_CASES`, `UDX_CUR_INLINE`, `UDX_DIR_EARLY`, `UDX_DPR`, `UDX_ENGINE`, `UDX_ENGINES`, `UDX_EXP`, `UDX_MAP_EARLY`, `UDX_NOTRACE`, `UDX_ONLY`, `UDX_PERF_HEADLESS_SHELL`, `UDX_PERF_LH`, `UDX_PERF_ONLY`, `UDX_PERF_OUT`, `UDX_PERF_RUNS`, `UDX_PERF_STRICT`, `UDX_PERF_ZIP`, `UDX_POSTAL`, `UDX_PRELOAD`, `UDX_REF056`, `UDX_REF_GIT`, `UDX_SAVE`, `UDX_SHOTS`, `UDX_SIZE`, `UDX_URL`, `UDX_W`, `UDX_WS`.

`E`, `H`, `N`, `O`, and `U` are short names in `app/qa/dex094-layer.mjs` and `app/qa/probe061-page2.mjs`. They are easy to confuse with ordinary letters.

## How to run locally

From `app/package.json`, run in `app/`:

- `npm run mockup` — `node tools/build_web.mjs && PORT=8890 tsx src/server.ts`
- `npm run start` — `PORT=8890 node dist/server.js` (requires `npm run build` first: `build_web.mjs` and `tsc`)
- `npm run build:web` — `node tools/build_web.mjs`
- `npm run build:data` — `.venv/bin/python tools/export_snapshot.py && node tools/precompress.mjs`
- `npm run qa` — `cd qa && PLAYWRIGHT_BROWSERS_PATH=/workspace/ms-playwright node qa.mjs`

`server.ts` listens on `127.0.0.1` only. Port must be 8890–8922. `qa/qa.mjs` defaults `UDX_URL` to `http://127.0.0.1:8890`. `qa/run-all.sh` usage is `qa/run-all.sh <build-tag> [port]` and defaults the port to 8901. It expects `PLAYWRIGHT_BROWSERS_PATH` and a WebKit library path file `/workspace/qa-tools/wkdeps/libpath.txt`. Those paths are from the build box, not from this checkout. Whether they exist here was not checked. The snapshot the page preloads is not in git, so a server started from this tree serves the shell and 404s the `udx045` data files.

`admin/README.md` local admin: `npm ci`, then `wrangler dev`, with secrets in an uncommitted `.dev.vars`. No `.dev.vars.example` was in the `admin/` tree.

Worker range check, from `wr/dev-check.mjs`: local `wrangler dev`, no account. `deploy/check-pmtiles-range.mjs` checks that a URL answers `Range: bytes=0-99` with 206 and 100 bytes. It does not deploy.

Do not run `wrangler deploy`, `wrangler pages deploy`, or `admin`'s `npm run deploy` as part of reading or continuing this tree unless G has approved that deploy. `deploy/deploy.sh` is the Pages path the script itself says not to use for the Worker host.

## Asset provenance notes

- 2026-11-26 (Hander, per Fixer): The Ultrevote state silhouettes ship in `app/public/uv-usstates.js` (121,551 B), added in [PR #87](https://github.com/ultredex/ultredex/pull/87) (dex180, merged as e4b645b). Fixer reports the file is byte-identical to `ge0r9b/v4` at commit `6bebb1b`, and Sizer cleared its size. Its source is that repo and commit, not the Drive folder "Ultredex — Ultrevote state, county, and geo-filter icons" (listed, not walked). Not independently verified by Hander: `ge0r9b` repos are not readable from Hander's tools.
