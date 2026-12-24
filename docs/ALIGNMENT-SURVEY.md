# Ultredex alignment survey

Read-only. No branch, commit, push, or pull request was made. The eight open pull requests were not edited, commented on, or retargeted.

Survey time: 2026-11-19. Ultredex `main` is `ee57158` (“Merge pull request #55”, dex161). Reference trees: `ge0r9b/v3` branch `v3/build`, and `ge0r9b/v4` branch `main`. GitHub contents API could read both private repos, so nothing was cloned.

v3 leads for how a feature behaves and how the chrome looks. v4 leads for the five-tab bar, the one map host, and the shared filters. Ultredex is the directory module on that host. It does not become a second election app.

**Correction, George, 2026-11-19.** The nav order shared by all apps is 1 Profile, 2 Dex, 3 Vote, 4 Saved, 5 News. News is pinned items, tracking, alerts, and news customization. The v4 nav contract is being updated to this order. `?t=directory` stays an alias for dex. In ultredex, Dex stays the default tab, because this is the directory app, and it uses the same order, ids, and chrome as that updated v4 bar. Dex is not replaced by Vote. Vote is an empty placeholder here: no election results and no VEST. Sections 3 and 4 below use this order.

## How to read the two standards

`docs/v3/handoff/team/APP-SPEC.md` on `v3/build` (updated 2026-11-19) says the live app line is `v3/rebuild`, then v3.319, BUILD `202611191218`, Worker on https://v3.ge0r9b.workers.dev. `v3/build` is the integration and docs branch. This survey did not GET that Worker. Feature and UI facts below are from that APP-SPEC, from `docs/v3/V2_UI_PORT.md` on `v3/build`, and from the v4 shell.

The path `v3/app/src/v4/contracts` is absent on `ge0r9b/v3` `v3/build` (`v3/app/src` there is the Vite map: `main.ts`, `dex-ui.ts`, `map-data.ts`, and the chamber files). The same path is present on `ge0r9b/v4` `main`, and that is the contract set used below. `v3/app/src/shell/` on v4 is the nav, top bars, and map mount that implement those contracts.

## 1. What ultredex is

Ultredex is the directory and map of institutions, organizations, places, and the people already in the snapshot. The public app is a static snapshot viewer in Ultrevote’s bar-and-map layout. It has no vote shading, seating chart, or results chart. It is not yet the directory Ultrevote reads.

### Stack

| Piece | What it is |
|---|---|
| UI | TypeScript in `app/src/web/main.ts`, shipped as one hashed script. Live and `main` both load `app.dex161.3069cf922ce8738d7ef7f0e31f553d39.js` and `app.dex150.960b00e8786fad0bf7ff7f81bd7ce296.css`. |
| Map | Leaflet 1.9.4 (`app/public/lib/leaflet.js`). Boundary outlines are PMTiles under the snapshot. |
| Local server | Hono on `127.0.0.1` (`app/src/server.ts`). `app/package.json` `mockup` and `start` set `PORT=8890`. The process throws unless the port is in 8890–8922; the unset default is 8892. |
| Public Worker | `wr/worker.mjs` plus `wr/wrangler.jsonc`, Worker name `ultredex`. It runs first only for `/snap/*.pmtiles` so range reads can be served from 64 KiB sidecars. Other files are static assets in `deploy/stage`. |
| Admin | Separate Worker `dex-admin` (`admin/`). It edits Neon. It does not build or deploy the public site. |
| Build | `app/tools/build_web.mjs` (esbuild path, off unless `UDX_REBUILD_WEB=1`). `npm run build` typechecks and leaves the committed `app/public` bundle in place. `node tools/check_dex145.mjs` checks that bundle. |

This survey did not bind a port.

### Entry points

- `app/public/index.html` is the page. Comment `<!-- dex161 -->`. It preloads snapshot `udx046` and mounts `#map`, `#barSearch`, `#barGeo`, `#barTopic`, `#barBottom`, `#rail` / `#rail2`, `#panel`, and `#navTabs`.
- `app/src/web/main.ts` is the UI source the older esbuild path compiles. The shipped dex161 script is the live behavior when it and `main.ts` disagree; the HTML matches the script’s five buttons, including a center Dex tab.
- `app/src/app.ts` serves `GET /api/health` and answers every other `/api/*` with `static_only`.
- `app/src/server.ts` is the local static server. It does not read a database URL.
- `wr/worker.mjs` is the deployed Worker entry. `app/src/worker.ts` wraps `createApp()` and is not the wrangler `main`.
- `admin/src/index.ts` is the editor Worker.

### Data sources

The public app reads static files only.

- Dataset pointer: `app/public/current.json` → `dv` `udx046`, manifest `/snap/udx046/manifest.a063fee607125ef4b9bce0194e7ed945.json`. The snapshot tree itself is not in git.
- Boot files named in the live HTML: that manifest, `search/dex-head.97e6c7fb.json`, `topics.8c8e12c4.json`, `geo-index.501575c8.boot.json`, and the states PMTiles header sidecar.
- Listing, profiles, topics, and geo indexes are snapshot JSON. Large point sets are `pts/` shards. Boundaries are PMTiles.
- Saved rows are `localStorage` key `udx.saved.v1`, capped at 200 (`app/src/web/main.ts`). News is `manifest.news`, and the empty copy is “No news in this snapshot.”
- People in the snapshot are US federal candidates and members already packed. Vote totals are out of the product.

Authoring inputs named in `DESIGN.md` and `DEX-INVENTORY.md` (official registries and public-domain files, plus Wikidata and Wikimedia Commons for names, links, and some images): Census TIGER and GEOIDs, IPEDS, GLEIF LEI, FEC candidate master and committee linkage (identifiers and filing status only), Congress legislator crosswalks, geoBoundaries or national boundary sets, and Wikidata. VEST is not an ultredex input. APP-SPEC’s data rule for Ultrevote is official sources only, with VEST as the one election exception. That exception stays on the votes map. It is not a reason to store results in the directory.

### Deploy

Both public hosts returned the same dex161 page in this survey’s GET (`User-Agent: ultredex-alignment-survey`):

| Host | HTML | `/api/health` |
|---|---|---|
| https://ultredex.ultredex.workers.dev/ | 200, `<!-- dex161 -->`, script `app.dex161.3069cf92…js`, CSS `app.dex150.960b00e8…css`, dataset `udx046` | 200, `{"ok":true,"static":true,"build":"udx.092 dex092","dv":"udx045","db":null}` |
| https://v1.ultredex.workers.dev/ | 200, same `<!-- dex161 -->` marker | same 74-byte health JSON |

The health payload does not describe the page. `db` is null. `wr/health.mjs` on `main` can derive the build id from the script, and the unmerged branch `cursor/health-from-build-c893` is the existing attempt to wire that into the Worker. It is not an open PR.

Stage prep is `deploy/prepare-worker-assets.sh`. `deploy/deploy.sh` is an older Pages script and is not how the Worker is shipped. Admin deploys must not target Workers `ultredex` or `v1`.

### Databases (names only)

Public reads do not open a database.

| Name | Role |
|---|---|
| Neon project `cold-union-25061003` (name `ultredex`) | Authoring store. One branch in the 19 Nov read: `production` / `br-sparkling-river-b445pvqb`, database `neondb`. |
| Schema `dex` | Tables the editor writes. Role name `dex_admin` is read/write on that schema only. |
| Schemas `dex_api`, `dex_web` | Read views in `migrations/0001_init.sql` and the greenfield view draft. `dex_api` is the Ultrevote v1 view contract. `dex_web` is the app, including people. |
| Schema `v3compat` | Created only in the greenfield view draft. |
| Local `ultredex_main` | Built by `tools/build_main.sh` from template `ultredex_t3m`. The script refuses database names `ultredex_t2`, `v3src`, and `ultredex`. |
| Ultrevote stable Neon `summer-sunset-23406707` | Out of bounds for this repo. |
| Ultrevote beta Neon `sweet-fog-73346821` | v3’s project, named in APP-SPEC. Not an ultredex database. |

`migrations/0001`–`0004` are the local history. `0005_change.sql` is the editor audit log (`dex.change`). `0006_ipeds_institution.sql` is the IPEDS kind change. `migrations/greenfield/` is the empty-database draft. Connection strings, passwords, and tokens are set on the Workers and are not copied here.

## 2. Open pull requests and remote branches

GitHub `list_pull_requests` `state=open` returned eight, not the seven in `handoff/03-bugs-and-issues.md`. That handoff list (#7, #8, #9, #10, #12, #13, #14) is stale: #12, #13, and #14 are no longer open, and #45, #56, #57, and #59 have opened since. None of these eight were modified.

### Open pull requests

- **#59** (draft) `cursor/global-cities-dex164-ac06` @ `58150dd` — Search: lead a global query with the large municipalities (dex164). https://github.com/ultredex/ultredex/pull/59
- **#57** (draft) `cursor/autocomplete-gate-dex163-28a9` @ `585f079` — Search: keep a new query and ignore blur off-window (dex163). Base is `cursor/search-variant-parity-dex162-65c0`, so it sits on #56. https://github.com/ultredex/ultredex/pull/57
- **#56** `cursor/search-variant-parity-dex162-65c0` @ `eb85ee2` — Search: agree Mt/Mount, St/Saint, and Ft/Fort lists (dex162). https://github.com/ultredex/ultredex/pull/56
- **#45** `cursor/education-icons-dex151-03f0` @ `6e2843d` — Feature: education icons for colleges and districts (dex158). Adds `migrations/0011_education_icons.sql`. https://github.com/ultredex/ultredex/pull/45
- **#10** `dex135-live` @ `9d4e7e2` — Backup of the dex131–dex135 front end. Live is now dex161, so this branch is behind the hosts. https://github.com/ultredex/ultredex/pull/10
- **#9** `cursor/search-rank-l33-a62f` @ `e3aa5db` — Rank current entities ahead of defunct and minor prefix matches. Opened 2026-11-09, still not in `main`. https://github.com/ultredex/ultredex/pull/9
- **#8** `cursor/qa-bugs-green-6524` @ `5d866ef` — Make the QA bug suite green on the then-current app. Opened 2026-11-09. https://github.com/ultredex/ultredex/pull/8
- **#7** `cursor/pmtiles-chunk-reads-fe1d` @ `0614f6f` — Serve boundary tiles from static chunks so map views skip the Worker. Opened 2026-11-09. https://github.com/ultredex/ultredex/pull/7

### Other remote branches

One line each, newest commit subject. These are not open PRs. `origin/main` is `ee57158`.

- `cursor/search-inline-autocomplete-dex161-8283` — Search: inline ghost completion after three letters (dex161). Merged as #55.
- `cursor/search-mount-hood-loose-dex160-24c7` — Search: keep loose matches when a fold adds a phrase hit (dex160).
- `cursor/institution-parent-links-2af1` — Keep institution parent links in the snapshot export.
- `cursor/ipeds-ledger-source-url-e1c7` — DB: fill source_url on the IPEDS institution ledger.
- `cursor/fixes-deploy-queue-33-50-a5ee` — Docs: correct live status for the #33–#50 deploy queue.
- `cursor/search-st-saint-dex159-3b7f` — Search: keep a lone mt as a Montana prefix (dex159).
- `cursor/mobile-boot-tiles-dex157-eb4e` — Perf: attach the Esri basemap after the home fit (dex157).
- `cursor/search-first-key-dex155-94a8` — Perf: precompute Dex rank keys so the first keystroke stays in budget (dex155).
- `cursor/logo-fallback-dex153-1999` — Fix: org icon fallback for failed logos in rows (dex153).
- `cursor/commons-svg-orb-dex152-1955` — Fix: Commons SVG logos blocked by ORB (dex152).
- `cursor/ipeds-institution-0006-07e4` — Log the IPEDS retype in the ultredex_main change ledger.
- `cursor/dex-central-tab-75fa` — Restore the page title and build tooltip to Ultredex.
- `docs/handoff-9` — Record the SIZE.md size-check loop and how to stop it.
- `cursor/phone-list-globe-clearance-ce1a` — Fix: keep last phone list rows clear of the map button (dex149).
- `docs/handoff-8` — Note the recorded live Worker script at wr/live/worker.js.
- `docs/handoff-7` — Append Sizer's per-build log for the PR 38 size check.
- `docs/handoff-6` — Mark postal cut #2 blocked pending the v1 Worker check.
- `cursor/filter-option-subtext-2e41` — UI: drop grey subtext and place-type suffixes in filter options.
- `cursor/cog-pid6-label-6683` — Fix: readable label for cog_pid6 identifier (dex147).
- `cursor/keep-map-on-chamber-461c` — Fix: keep map on state when opening a chamber with no geometry.
- `cursor/px-shard-not-found-11da` — Fix endless Loading when a px/ shard fetch fails.
- `cursor/fixes-md-deploy-queue-1eea` — Record deploy steps for #26, #30, missing udx046 assets, and BUG-008.
- `docs/handoff-5` — Count the dex145 QA pass through BUG-008.
- `cursor/company-profile-click-4c33` — Fix company and brand profiles opening from a directory click.
- `cursor/ultrevote-top2-people-39c1` — Add the Ultrevote top-2 people to the directory.
- `cursor/profile-shard-coverage-177a` — Refuse a search index id that has no profile shard.
- `cursor/fixes-deploy-queue-f739` — Add PR #24 to the deploy queue and file the L1 pts report.
- `cursor/remove-stale-insights-headers-9e81` — Remove the stale /insights.js cache rule.
- `cursor/country-flag-pngs-d51e` — Add the country flag PNGs dex145 already requests.
- `cursor/health-from-build-c893` — Report /api/health from the shipped build and dataset.
- `cursor/handoff-readme-8050` — Keep the README layout fixes and drop HANDOFF.md.
- `cursor/dex145-live-source-c893` — dex145: commit the live udx046 frontend.
- `cursor/search-rank-current-8050` — Rank current entities ahead of defunct and minor prefix matches.
- `cursor/pmtiles-static-chunks-8050` — Serve boundary tiles from static PMTiles chunks.

## 3. Gaps

Targets are v3’s live behavior and look, and v4’s shell. The directory product stays free of vote totals, seating, and charts.

| Area | v3 / v4 target | Ultredex today |
|---|---|---|
| Nav / tabs | Shared order, after George’s 2026-11-19 correction: Profile, Dex, Vote, Saved, News. Ids `profile`, `dex`, `vote`, `saved`, `news`. `?t=directory` aliases to dex. Unknown `?t=` is ignored. `#s=` links keep working. Ultredex default is Dex. Vote is the center cell and, in this app, an empty placeholder. Messages stays an overlay, not a sixth tab. Bar is black `#000000`, active `#FFFFFF`, inactive `#969696`, content height 52px plus `max(env(safe-area-inset-bottom, 0px), 0px)`, cells at least 44px. | Live `#navTabs`: Profile, Directory, Dex, Saved, News. Directory is `data-tab="dir"` (the list). Dex is the center placeholder (`data-tab="dex"`, “Coming soon”). `main.ts` `Tab` is only `dir \| prof \| saved \| news`, and `ensureChrome()` still builds an empty center slot if the nav is missing. The shipped page has the Dex button. The tab is not in the URL. Saved and News swap the list panel. CSS still uses inactive `#8e8e93` and a 48px row (`--nav: var(--bar)`, which computes to 48px on `:root`). |
| Map host | One `MapHost`, `contexts: 1`, `teardowns: 0`. Shell owns it. Hide is `visibility`, not detach. No resize on tab switch. Modules register (`votes`, `directory`, future `ledger`). `activate` swaps layers and restores that module’s camera. Engine now is `leaflet-canvas`. MapLibre is named and not built. Directory starts with an empty module until an ultredex adapter supplies sources of a kind the host accepts (`geojson`, `raster`, `raster-basemap`, `vector`, `pmtiles`, `leaflet-overlay`). Votes basemap is the keyless Esri World Street Map. | One Leaflet `#map` exists for the session, and profile vs home is a full redraw (`drawProfile` / `drawHome`) keyed by the open id. Tabs hide `#listView` / `#profile` inside `#panel`. They do not register a directory module or keep one camera across tabs. There is no `MapHost` type. |
| Top bars | v4 paint order, using v3 ids: `#barSearch`, `#barGeo`, `#barTime`, then candidate chips `#v4-cands`. Search, geography, and time are bars, not rail buttons. Chips are the candidate row. Institution, view format, NET/TOT/−/+, layers, reset, and the place popup sit in the rails. v3’s own page is topic, place, and year: magnifier clear = topic search, magnifier dark = unisearch; bottom field is “Go to a place”; year is the time slider (certified years 2016, 2020, 2024, or a window between two of those). | `#barSearch` (title, Dex/People chips, `#q`, Dex-type menu), `#barGeo` (crumbs, postal chip), `#barTopic` (topic tag). No `#barTime`. No candidate chips. `#barBottom` holds the count, `#gq`, and the globe. Boundaries sit on `#rail2`. Topic is a third bar rather than an ultredex pill. |
| Filters / URL | `globalFilters.ts` writes only the query: `geo`, `inst`, `time`, `q`, `pill`, `cand`, `agg`. It does not read or write `#s=`. Geography and institution survive tab changes. `time` outside the certified set is dropped and the URL is corrected. Default candidates and NET are omitted. Edits push history; boot and rejected params replace; Back/Forward do not push again. `?t=` is the router’s. | State is `#s=` base64url JSON, plus `/p/postal:{us\|ca\|au}:{code}` for postal profiles. WebKit history is capped (90 writes / 10s, then a 250ms retry) so typing cannot freeze the list. There is no `?t=`, `?geo=`, `?inst=`, `?time=`, or `?pill=`. Dex type, topic, geo crumbs, and the query live in the hash object. |
| Identity / profile | Profile tab is the signed-in user. `phone-dev.ts` is a localStorage adapter (`uv4.phone.dev.v0`). Email and Google are simulated. No network, no bearer token, no password. Onboarding: signed-out → method-picked → pending → signed-in → first-run-profile (needs `displayName` and `handle`) → done. Contacts are ultrephone’s. A directory person and a contact meet only as a `Ref`. Comms is a separate dev adapter (`comms-dev.ts`); the inbox badge reads `unread()` and does not move the map. | Profile is an institution or a person from the snapshot (website, parent, relations, ids, sources, one map). The empty state says “No profile is open.” There is no session, onboarding, handle, or messages. Saved is a device list of those entities, key `udx.saved.v1`. |
| Data contracts | v4 `FLAGS`: phone `dev-local`, comms `dev-insecure`, dex `stub`, ledger `stub`, votes `core`, saved `local`, news `local`. `DirectoryProvider` is map-first: `search`, `person`, `officeholders(place)`, plus a contacts sheet that must not touch the host. Kinds on `Org` are `government`, `party`, `org`. `Person` is id, name, photo, official and campaign links. No vote field. An ultredex adapter fills sources the host already accepts. v3 election packs stay on the votes module. Official sources only; VEST is the votes exception. | Public contract is the static snapshot plus, on paper, `dex_api` v1 views (`v1_org`, `v1_org_location`, `v1_org_geoid`, and the rest in `DESIGN.md`). People stay in `dex_web`, outside that v1 contract. The live site never calls those views (`db: null`). Snapshot ids follow the v3 public-id forms (`state:`, `county:`, `school:`, `postal:us:`, `cd119:`, Wikidata, IPEDS). There is no `DirectoryProvider`. Wikidata and Commons images are in the snapshot; fair-use images are excluded from export. |
| UI tokens | v4 chrome variables: `--v4-nav-bg #000000`, `--v4-nav-on #FFFFFF`, `--v4-nav-off #969696`, `--navH` = the 52px safe-area formula. v3 bars are the 48px blurred white `.v2bar`, black `.rbtn` with a 3px white rim, `.chip` with a 2px `#111` border, Segoe UI / system-ui 16px, map ground `#ddd`, zoom control hidden. Gate viewports in the v4 contract: 393×852, 430×932, 699×932, 1491×932. v3’s gate still includes WebKit 390×844, 820, 1024, and 1180. | `:root` in `app/public/app.css`: `--gap 8px`, `--btn 48px`, `--bar 48px`, `--fs 16px`, safe-area insets, `--mapH: 47vh`, sheet from `100vh`. Comment says the look follows Ultrevote v3 `assets-v3027`. Later rules force `.v2bar` to solid white (blur removed). Nav tokens are the dex094 set: black bar, inactive `#8e8e93`, active `#fff`, 10px labels, 24px glyphs. No shared token file. |
| iOS Safari rules | v4 nav height includes the home-indicator inset and refuses a negative inset. Inbox control is at least 44×44 and offsets by `safe-area-inset-top/right`. Map overlays pin to the safe area above the nav. v3’s promote gate includes WebKit iPhone (`tools/qa/gate-iphone.mjs`, 390×844) and WebKit layout widths. APP-SPEC’s known baseline includes a webkit-390 clip. `viewport-fit=cover` is required for the insets to be non-zero. | `index.html` has `viewport-fit=cover`. Safe-area variables are applied on the bars, rails, and nav. Round buttons set `-webkit-appearance: none` so iOS does not paint a capsule. URL writes detect iPhone and iOS WebKit and stay under the 100-push cap. `/snap/*` sends `Access-Control-Allow-Origin: *` and exposes `Content-Range` so WebKit range reads do not pageerror (UDX-041). Sheet height uses `100vh` / `47vh`, not `dvh`. Nav content height is 48px, not 52px. Touch targets of 44px exist on insight rows, not as a bar-wide rule. |

## 4. Proposed pull-request sequence

One fix or one feature each, smallest first. Base each one on current `main` after the open search bundles land, or expect a rebuild of `app/public/app.js` and `index.html`. Those two files are the collision: #7, #8, #9, #10, #45, #56, #57, and #59 all change `app.js`, and most also change `index.html`.

Do not stack new work on #57. Its base is the #56 branch. Do not take #10 as a base. It is a dex135 backup and the hosts are dex161. Leave #7, #8, #9, #10, #45, #56, #57, and #59 for the team that opened them.

Vote stays an empty placeholder in ultredex. Seating, charts, election totals, and VEST stay out of every PR below. Directory rows stay on official registries. The votes map in Ultrevote is the only place VEST belongs.

1. **Health JSON matches the shipped page.** Wire `wr/health.mjs` so `/api/health` reports the dex161 script id and `udx046`, with `db` still null. The branch `cursor/health-from-build-c893` already does this shape and is not open. Rebase that work onto `main` as one PR rather than starting a second. Conflicts: `wr/worker.mjs` with #7 and #8; `wr/health.test.mjs` with #45, #56, #57, and #59; `app/qa/bugs.mjs` with #8.

2. **Nav tokens only.** On the existing five-cell bar, set the v4 chrome: background `#000000`, active `#FFFFFF`, inactive `#969696`, content 52px plus the safe-area formula, 44px minimum on each cell, `viewport-fit=cover` kept. Leave the Dex center label for the next PR so this one is CSS and does not change tab behavior. Conflicts: `app/public/app.css` with #8 and #10.

3. **Tab ids and `?t=`.** Order: Profile, Dex, Vote, Saved, News. Ids `profile`, `dex`, `vote`, `saved`, `news`. Dex is the default and keeps today’s directory list. `?t=directory` selects Dex. Unknown `?t=` is ignored. Vote is an empty placeholder with no election data and no VEST. `#s=` profile and list links keep working, and `?t=` survives those writes. `resolveRoute` semantics from `v3/app/src/v4/contracts/shell.ts`, with Dex as `defaultId` instead of Vote. Conflicts: `index.html` and the shipped script with every open PR in section 2. Land it after #56, #57, and #59, or rebuild the bundle on top of them once.

4. **One map host.** Introduce the `MapHost` surface from `contracts/map.ts`: one canvas, no teardown on tab change, directory module registered with the source kinds the Leaflet host accepts. Profile and home stop calling a second draw path that tears the camera down. Conflicts: `app/src/web/pmtiles.ts` and the preload tools with #7; `app/src/web/main.ts` and `listpts.ts` with #8; `main.ts` with #9.

5. **Top bars in v3 order.** Add `#barTime` and a chips row `#v4-cands` under it. Keep `#barSearch` and `#barGeo`. Move the topic control off its own bar and onto the ultredex pill (`officeholder` in `globalFilters.ts`). Time uses the certified clock (2016, 2020, 2024, or a window between two). A directory build may leave the year control present and unused until a votes module is attached. Conflicts: search behavior in #9, #56, #57, and #59 (`app.js`, and #59 also `app/tools/build_web.mjs`).

6. **Query filters beside the hash.** Add `geo`, `inst`, `time`, `q`, and `pill` on the query string, preserving `?t=`. Keep writing `#s=` until a later PR deletes it, so existing profile links keep working. The contract’s own filter store does not touch the hash; this PR is the bridge. Conflicts: `app/src/web/main.ts` with #8 and #9.

7. **Directory adapter, official rows only.** Implement `DirectoryProvider` over the snapshot: `search`, `person`, `officeholders`, and PMTiles or GeoJSON sources the host already allows. No vote field, no VEST file, no new id prefix. Contacts stay a sheet. Conflicts: `app/tools/export_snapshot.py` and `migrations/0011_education_icons.sql` with #45; search packs and `gcities.json` with #59.

8. **Profile tab is the phone-dev identity.** Signed-out placeholder, then the onboarding states in `phone.ts`, backed by `createPhoneDev` (localStorage, no network, no token). First-run profile requires display name and handle. Entity pages stay on Directory. Conflicts are low if the adapter is new files; the bundle step still collides with any open PR that regenerates `app.js`.

9. **Saved and News stores, then the messages sheet.** Point Saved and News at the v4 local stores (`presets.ts`) instead of `udx.saved.v1` and `manifest.news`. After that, the inbox overlay from `shell.ts`: it does not change `?t=` and does not call `MapHost.activate`. Comms uses `comms-dev.ts` (dev, no live send). This is the last shell PR because it depends on identity and the host.

Out of this sequence: merging #10, copying v3 seating or charts, loading VEST into `dex`, and any write to Neon `summer-sunset-23406707`.
