# Ultredex QA pass dex209 (2026-12-02)

- **Live build:** `dex209`, dataset `udx046`, on both https://ultredex.ultredex.workers.dev/ and https://v1.ultredex.workers.dev/. `/api/health` = `{"ok":true,"static":true,"build":"dex209","dv":"udx046","db":null}` with `x-ultredex-worker: 1`.
- **Identity:** app JS `app.dex209.b66e9259….js` = blob 7408177c, 308,367 B, byte-identical on both hosts and equal to `app/public/app.js` at e476375 (PR #149). CSS and listpts equal main. `index.html` is not what git has: the deploy overlay swaps the manifest to `manifest.cde8f61f.json` and adds `<!-- ctype-fix 2026-11-27 -->`. `current.json` (156 B) points at `manifest.cde8f61f` (main's current.json is 94 B and points at `manifest.a063fee6`).
- **main at test time:** b84fc154, 174 commits past b7cb8f3. main's app.js is dex214 (PR #169, merged 2026-12-02 20:35Z) and is NOT live. Open PRs that bear on bugs below: #172 (geo 404 caching), #174 (cousub tile fallback, dex218).
- **Method:** Playwright 1.65 Chromium (headless shell) and WebKit, desktop 1280x800 and iPhone 13 profile at 390x844, from the box (egress proxy). Event Timing with durationThreshold 16 (durations are rounded to 8 ms). Logs and shots in `/workspace/qa-evidence/d1202/`.

## Retest of BUG-001..008

### BUG-001 (was High): global search shard files all 404 → FIXED
- `gx/` 256/256 and `px/` 1,024/1,024 now return 200 on ultredex (v1: 1,023 plus one curl connect failure that returned 200 on retry), `urls-status.tsv`, `retry-000.tsv`.
- `search2-desktop.log`: "chicago" → first row "Chicago city" (IL, 2 counties), 60 entries; "toronto" → Toronto census subdivision, 13 entries; "london" → London, ON first, 66 entries; "fort worth" → Fort Worth city. Snapshot requests with non-200: none.
- Remaining oddity (see BUG-011): the geo picker `#gq` still ranks school districts first.

### BUG-002 (was Med): `geo/us-cousub-2024-c/79daab27/*` all 404 → STILL PRESENT on dex209; FIXED as of live dex243
- 3,235/3,235 files 404 on ultredex; 3,235/3,235 on v1 (2 curl connect failures, both 404 on retry). `urls-status.tsv`.
- Chester County (42029) deep link: `__fm1.extras` = 0, request `geo/us-cousub-2024-c/79daab27/42029.json.gz` → 404 at 330 ms (`county2-chester-desktop.log`). Same 404 for Ontario County NY (36069) via `#gq`. WebKit desktop and mobile show the same 404.
- London Grove township profile still downloads the 732,446 B `geo/us-cousub-2024/42.97828152.json.gz` (`town-londongrove.log`), profile visible in 75 ms.
- Note: 404 responses now carry `cache-control: no-store` (was immutable-cacheable before; consistent with PR #172's goal). Fix for the missing files (#174) is not live.
- **Fixed in the app as of live dex243** (PR #213, merge `ec73532f`). Tester's browser pass on both hosts (ultredex and v1) at 1280x800 and 390x844, with Municipal on, made 0 `us-cousub-2024-c` requests for the profiles of Anchorage 02020, Philadelphia 42101, Broomfield 08014, Alexandria 51510, DC 11001 and Kalawao 15005. The control, Chester 42029, returned 200 at 20,733 B. The 111 county-equivalent GEOIDs are listed in the manifest's `cc.x`. A direct URL fetch of those packs still 404s by design, because those packs never existed. Evidence: `/cursor/stores/bot/handoff/bug002-browser/report.md` (not committed).

### BUG-003 (was High): all `pts/*.json` 404, brand maps empty → STILL PRESENT
- 75/75 `pts/*.json` 404 on both hosts (`urls-status.tsv`).
- Starbucks (`wikidata:Q37158`): profile says "34,980 points on the map". After opening the map: `ptsMode:none`, `__mapPts.total` 0, zoom 2.25 (desktop) / 2 (mobile) (`profile-map-desktop-starbucks.log`, `profile-map-mobile-starbucks.log`). `pts/ddc57ce603f3.a1a5653d.json` → 404 each time. 7-Eleven: `pts/6f2290646a46.fea2549d.json` 404 (`brand-7eleven.log`). In the list view the brand falls back to state bubbles (16,760 US locations by state for Starbucks), but `painted: 0`.
- Same 404 seen in WebKit desktop and mobile.

### BUG-004 (was High): first keystroke paint → IMPROVED, not fully under budget
First-key Event Timing, ms, 3 runs each, same script as before (`keylat-desktop.log`, `keylat-mobile.log`). Budget: `search_keystroke_ms` limit 60.

| query | desktop was | desktop now | mobile was | mobile now |
|---|---|---|---|---|
| chicago | 176/168/160 | 88/56/56 | 232/144/144 | 72/56/56 |
| starbucks | 104/88/96 | 64/48/56 | 112/88/88 | 64/56/48 |
| harvard | 88/56/48 | 40/32/40 | 64/56/48 | 40/32/40 |
| pennsylvania | 40/40/40 | 32/32/40 | 40/40/40 | 32/32/24 |

- Runs over 60 ms: desktop 2 of 12 (88, 64), mobile 2 of 12 (72, 64). All are first runs after a cold query.
- 120-char typing: desktop p50 32, p95 56, max 80 (was p50 24, max 40); mobile p50 32, p95 48, max 64 (was p50 24, max 56). The long-input max and p50 are slightly higher than last pass; at 8 ms rounding the p50 change is 1 step.
- WebKit (new): desktop first key 80/48/48, 48/40/56, 64/56/64, 32/56/32; mobile 80/56/48, 48/40/40, 64/48/48, 40/32/24 (`keylat-webkit-*.log`). Long input max 160 (desktop) p95 104.
- Under 4x CPU throttle (new, no network throttle): chicago 336/216/192 (desktop), 312/256/192 (mobile); starbucks 224/200/184 and 256/192/216; harvard 152/136/136 and 152/144/152; pennsylvania 112/112/120 and 120/96/96. 120-char run desktop and mobile: p50 120, p95 184, max 272 (budget p95 115). (`keylat-cpu4x-*.log`)
- Status: first-key cost roughly halved; still over the 60 ms limit on cold "chicago"/"starbucks" and over budget everywhere at 4x CPU.

### BUG-005 (was Med): mobile requested 32 z5 tiles, all aborted → FIXED
- `bootrep.log`: mobile 3/3 runs request 24 tiles at z3, 0 aborted, final tile zoom 3. Desktop 3/3: 24 at z4, 0 aborted. (Was: mobile 32 z5 aborted + 24 z3.) `boot-*.har` from the first pass deleted (see cleanup).

### BUG-006 (was Low): St/Saint, Mt/Mount, Ft/Fort equivalence → PARTLY FIXED
`stsaint.log`:
- "st. louis" and "st louis": 21 entries, includes "Saint Louis University". "saint louis": 9 entries, includes "St. Louis city" and "St. Louis County" but not "St. Louis Park", "St. Louisville" or the St. Louis school districts (12 of the 21).
- "mount sinai": 3 (Mount Sinai Phillips School of Nursing, Mount Sinai UFSD, Mount Sinai CDP). "mt sinai" and "mt. sinai": 1 each (only the nursing school). The UFSD and the CDP are missing.
- "fort worth": 4 (Fort Worth city, CCD, Airlines, ISD). "ft worth": 1 (only "Fort Worth Airlines"; Fort Worth city is missing).
- So St→Saint works in the forward direction; Mt/Ft still drop most matches.

### BUG-007 (was Low): Kansas chamber "No boundary", map jumps out → FIXED for the map
- `sync-desktop.log`: Kansas z7 centre 38.985,-98.024; after opening `chamber:ks-lower` z7.5 centre 38.847,-98.11 (still on Kansas; was z4.5 at 40.597,-94.272). Profile text not re-read for the "No boundary" line this pass.

### BUG-008 (was High): live Worker script not in git → PARTLY ADDRESSED, cannot confirm
- main now has `wr/live/worker.js` (13,834 B) but it is the Nov-19 download: it hard-codes `/api/health` as `build:"udx.092 dex092", dv:"udx045"` (lines 337-338). The deployed Worker answers `build:"dex209", dv:"udx046"` computed from the shipped files, which matches the new `wr/health.mjs` source in main (reads the `Qo="dexNNN"` assignment). So the deployed script has changed since the recorded copy; `wr/worker.mjs` + `health.mjs` in git look like its source, but I cannot read the deployed script bytes (no Cloudflare read access used), so identity is unverified.

## Retest of UDX items

- **UDX-004 (outside hosts): STILL OPEN, and wider.** Chromium desktop home → profile Starbucks and Docomo: requests to `server.arcgisonline.com` (36 desktop / 40 mobile; the basemap), `ultredex-geo.ultredex.workers.dev` (18, desktop only), `thumb.wikimedia.org`. People view: `unitedstates.github.io` (23-29 images), `commons.wikimedia.org`/`thumb.wikimedia.org` (111 + 48 on a first Dex scroll), and **`v3.ge0r9b.workers.dev`** (see BUG-012). Logs: `udx004.log`, `hosts-people.log`, `people-*.log`.
- **UDX-020 (parent country): CHANGED.** NTT Docomo USA (Q11236082) now "Brand · United States" (fixed). Claro Puerto Rico (Q5127725) now "Brand · Puerto Rico" (was mx; udx.045 text expects us). `open-Q11236082.log`, `open-Q5127725.log`.
- **UDX-026 (county name after counties file fails twice): FIXED.** `{"gs":"42","gc":"42091"}` with `geo-index.*.counties.json` returning 503 twice: crumbs "United States›Pennsylvania›Montgomery", count "181 entries · Montgomery County, PA", exactly 2 counties requests, map z7 centre 41.586,-77.308 (state fit). Normal load: z10 centre 40.27,-75.319, same text. `udx026.log`.
- **UDX-035 (boot burst / inline current.json): FIXED.** live `index.html` carries `window.__udxCur` and no `/current.json` request appears in any boot log (first requests: topics, dex-head, geo-index boot, manifest).
- **UDX-040 (serial PMTiles reads on phones): CHANGED, still serial.** With Fast 3G (562.5 ms RTT, 1.6 Mbps) + 4x CPU, cache disabled, mobile 3 runs (`thr-fast3g-mobile.log`): states pmtiles `/000000` requested at ~1,225 ms (before the basemap) and done ~2,720-2,770; `.r.json` 2,915-4,046; `/000001` requested ~4,000, done 7,526-7,528. First basemap tile request 2,853-2,917 ms; last basemap tile done 8,768-8,859; list ready 2,856-2,920; load event 8,770-8,913. Desktop layout under the same throttle: leaf done 7,910-7,949, load 9,338-9,365. The header read now starts early, but the three reads are still serial and the last one (the leaf, bulk of the 132,320 B) finishes about 7.5 s in.

## New bugs
(see below; appended as found)

## BUG-009: Typing one character in search downloads ~5.2 MB of state-legislature boundary files
- **Severity (proposed):** Medium (speed, data use)
- **URL / build:** https://ultredex.ultredex.workers.dev/ · dex209 / udx046
- **Browser/width:** Chromium 1280x800 and 390x844 (iPhone 13 profile)
- **Repro:** 1) Open the home page, wait 6 s. 2) Open Search (`#bSearch`). 3) Type `7`.
- **Expected:** Typing a query fetches the search shard (gx/px, tens of KB) and nothing else large.
- **Actual:** 96 `geo/us-sldl-2024/*.json.gz` and `us-sldu-2024` files (plus `nh-floterial-2024`) are fetched, 5,227,324 B on the wire (desktop) / 5,227,305 B (mobile); the last finishes 367 ms (desktop) / 351 ms (mobile) after the first key on this fast link. "12": 92 files, 5,127,114 B; "3": 95 files, 5,218,957 B. Page total after the key: 208 requests / 5,995,493 B. Typing "starbucks" fetches `us-sldu-2024/01,02,04,05` (4 files, 247,895 B) after "st"/"sta". "harvard" fetches none. The list result itself is right (413 entries for "7"); nothing in the UI uses the boundaries (map layers and `__fm1.extras` unchanged). Key paint stays 32-56 ms (`ev` in log), no long tasks, so this is bandwidth, not main-thread, cost.
- **Evidence:** `digit-typing.log`, `sld-on-typing.log`, `bytes-desktop.log` (typing phase: `geo/us-sldu-2024` 4 files 247,895 B).
- **Date:** 2026-12-02
- **Status:** Fixed in dex271. A search row for a state house or senate district no longer downloads that state's boundary file just to place a star on the thumbnail. Typing `7` fetches no `us-sldl` or `us-sldu` files, and the list still has entries.

## BUG-010: Desktop home load fetches 16 world admin-1 files from a second workers.dev host
- **Severity (proposed):** Medium (speed on desktop) / Low (UDX-004 host rule)
- **URL / build:** https://ultredex.ultredex.workers.dev/ · dex209
- **Browser/width:** Chromium 1280x800 only (not seen at 390x844)
- **Repro:** Load the home page, wait 10 s, list requests.
- **Expected:** Home (US view, z4) loads the US states tiles and list only.
- **Actual:** Desktop requests `ultredex-geo.ultredex.workers.dev/wadm-2026/wadm/current.json` + `index.c0dfb7aa.json` (41,842 B) and 16 `wadm-2026/geo/world-adm1-2026/{mx,gl,ni,cu,hn,gt,ve,do,bs,co,ht,bz,sv,cr,jm,tt}.*.json.gz` files (474,048 B), starting at 800 ms. Desktop boot is 147 requests / 2,184,831 B; mobile boot is 129 requests / 1,649,032 B with no wadm requests (`grep -c wadm bytes-mobile.log` = 0). That is a separate worker host on workers.dev.
- **Evidence:** `hosts-people.log`, `bytes-desktop.log`, `bytes-mobile.log`.
- **Date:** 2026-12-02

## BUG-011: Geo picker (`#gq`) + Enter jumps to a school district instead of the city
- **Severity (proposed):** Medium
- **URL / build:** https://ultredex.ultredex.workers.dev/ · dex209
- **Browser/width:** Chromium 1280x800 and 390x844
- **Repro:** Click the bottom geography box (`#gq`), type the name, press Enter without picking a row.
- **Expected:** The first row is the best geographic match (the city or province).
- **Actual:** Rows start with school districts. The first row is picked on Enter:
  - "chicago" → Chicago Park Elementary School District (CA), crumbs `United States›California›…`, 3,355 entries, map z11 at 39.171,-120.953. The visible list shows 7 school districts then companies; no City of Chicago row in the first 10 (`shots/gqmenu-chromium-desktop-chicago.png`). The top-bar search `#q` for "chicago" puts "Chicago city" first.
  - "toronto" → Toronto City School District (OH), z11 at 40.495,-80.597; the Canadian Toronto row is second.
  - "paris" → Paris School District (AR), z11. "london" → Londonderry School District (NH), 680 entries. "fort worth" → Fort Worth ISD (TX) z11.
  - Mobile gives the same results ("toronto", "paris", "chicago").
- **Evidence:** `gq-desktop.log`, `gq-mobile.log`, `gq-menus-desktop.log`, `shots/gqmenu-chromium-desktop-*.png`.
- **Date:** 2026-12-02

## BUG-012: Candidate photos load from another Ultrevote workers.dev host (breaks the local-only rule)
- **Severity (proposed):** Medium
- **URL / build:** https://ultredex.ultredex.workers.dev/ · dex209
- **Browser/width:** Chromium 1280x800 and 390x844
- **Repro:** Directory ▸ category button ▸ People, or search "brown" in People view. Watch network.
- **Expected:** No requests to Ultrevote/other workers.dev hosts (UDX-004 rule); images come from the snapshot or an allowed Wikimedia/GitHub source.
- **Actual:** `/candidates.json` (17,934 B on the wire, served from the app root, not `/snap`) has 59 of 517 rows whose `th` is `https://v3.ge0r9b.workers.dev/img/people/<slug>.jpg`; its `src` also names `https://v3.ge0r9b.workers.dev` ("Ultrevote v3 top-2 candidates (BUILD 202611190732), fetched 2026-11-19"). Example: "Sam Brown (R) U.S. Senate NV · Candidate 2024" requests `https://v3.ge0r9b.workers.dev/img/people/sam-brown.jpg` (200, image/jpeg, 30,756 B).
- **Evidence:** `candidates.json`, `people2.log`, `people-desktop.log`, `people-mobile.log` (`EXT GET image …sam-brown.jpg`).
- **Date:** 2026-12-02

## BUG-013: Canadian postal prefix in the geo picker filters the list to New York
- **Severity (proposed):** Medium
- **URL / build:** https://ultredex.ultredex.workers.dev/ · dex209
- **Browser/width:** Chromium 1280x800 and 390x844
- **Repro:** `#gq` → type `m5v` → Enter (the menu lists POSTAL CODES M5V 0A1, M5V 0A2, …).
- **Expected:** Map and filter on Toronto (M5V is Toronto) or a Canada-wide state.
- **Actual:** The map goes to 43.645,-79.402 z13 (Toronto), but the filter is `{"gs":"36"}`: crumbs "United States›New York", "3,251 entries · New York" (list shows "New York Legislature (lower chamber)", …). For `k1a 0a6` the map goes to 45.45,-75.615 z13 with crumbs "United States" and "23,629 entries · United States". US postal codes work (19103 → Pennsylvania z13 at 39.96,-75.17; 90210 → California z13 at 34.112,-118.412).
- **Evidence:** `m5v.log`, `gq-desktop.log`, `gq-mobile.log`, `shots/gqmenu-chromium-desktop-m5v.png`, `shots/m5v-after.png`.
- **Date:** 2026-12-02

## BUG-014: Top-bar search finds no people ("pelosi", "bernie sanders" return 0)
- **Severity (proposed):** Low (check intended scope)
- **URL / build:** https://ultredex.ultredex.workers.dev/ · dex209
- **Browser/width:** Chromium 1280x800 and 390x844
- **Repro:** Search (`#bSearch`) → type `pelosi`; again `bernie sanders`, `fetterman`.
- **Expected:** People match, or the empty state points to the People category.
- **Actual:** "0 entries · United States" (all 3 queries; `search2`/`geo-*.log`). After switching to People (catBtn ▸ People) the same queries return "Nancy Pelosi (D) U.S. House CA-11 · Member 2025", "Bernie Sanders (I) U.S. Senate VT · Member 2025", "John Fetterman (D) U.S. Senate PA · Member 2023" in the 2,920-person list (`people-desktop.log`). Fetterman's profile matches congress-legislators: sen PA, term 2023-01-03 to 2029-01-03, Democrat (`legislators-current.json`).
- **Evidence:** `geo-desktop.log`, `geo-mobile.log`, `people-desktop.log`, `people-mobile.log`.
- **Date:** 2026-12-02

## BUG-015: `#gq` "tokyo" + Enter does nothing; text stays in the box
- **Severity (proposed):** Low
- **URL / build:** https://ultredex.ultredex.workers.dev/ · dex209
- **Browser/width:** Chromium 1280x800 and 390x844
- **Repro:** `#gq` → `tokyo` → Enter.
- **Expected:** A geo match or an empty-state message. `#q` finds "Tokyo Subdivision (ISO 3166-2) · Japan" and "ZIPAIR Tokyo".
- **Actual:** Crumbs stay "United States", 23,629 entries, `#gq` keeps "tokyo", map z4 at 41.64,-93.604 (desktop) / z2 (mobile). No message.
- **Evidence:** `gq-desktop.log`, `gq-mobile.log`.
- **Date:** 2026-12-02

## BUG-016: Unknown hashed asset path returns 200 text/html
- **Severity (proposed):** Low
- **URL / build:** https://ultredex.ultredex.workers.dev/ · dex209
- **Repro:** `curl -i https://ultredex.ultredex.workers.dev/app.dex214.deadbeef.js`.
- **Expected:** 404.
- **Actual:** `HTTP/2 200`, `content-type: text/html`, `cache-control: no-cache` (the SPA index). A client or CDN that asks for a stale hashed JS/CSS path gets HTML, which the browser rejects as script. `/snap/udx046/pts/nope.json` correctly returns 404 `text/plain`, `no-store`.
- **Evidence:** command output above (not logged to file; re-run curl).
- **Date:** 2026-12-02

## BUG-017: Municipality profiles say "full Dex details are outside this snapshot's detail subset (PA)" for IL and TX places
- **Severity (proposed):** Low (wording / data)
- **URL / build:** https://ultredex.ultredex.workers.dev/ · dex209
- **Repro:** Search "chicago" → open "Chicago city" (`muni:place:1714000`, IL); search "fort worth" → "Fort Worth city" (`muni:place:4827000`, TX).
- **Actual:** About reads "In the Dex; its full Dex details are outside this snapshot's detail subset (PA)." Both are not in PA. Same text on mobile (Chicago).
- **Evidence:** `ent-desktop.log`, `ent-mobile.log`.
- **Date:** 2026-12-02

## Pass dex209 notes (checked, not filed as bugs)
- **Spot-checks against sources:** Chicago city GEOID 1714000, Fort Worth 4827000, Toronto CSD 3520005 (land area 631.1 km² as given by the StatCan boundary file) match the FIPS/CSDUID numbers I know; I did not re-download the source files. Fetterman profile matches `legislators-current.json` (Senate PA, 2023-01-03 to 2029-01-03). I could not reach the Census API for the London Grove township check (empty reply), so that one is unverified.
- **Profile speed (click → profile visible, ms):** Chicago 103 (desktop) / 89 (mobile), Toronto 190 / 154, Fort Worth 84, Fetterman 104 / 54; London Grove 75. Click Event Timing 24-64 ms.
- **Category filter (map view, catBtn ▸ top ▸ "All …"):** Government 14,051, Institutions 4,450, Companies 5,128, People 2,920 entries on both layouts; no horizontal overflow (scrollWidth 1280 / 390). Click event durations 16-48 ms. (`filt4-*.log`)
- **Tabs:** Saved/News/Directory/Dex/Profile switch in 173-200 ms (click to handler, 150 ms wait included); Saved keeps a saved item after reload; News shows "No news in this snapshot." (`tabs-*.log`).
- **WebKit:** home list ready 781 ms (desktop) / 670 ms (mobile); search "chicago" 60 entries, "toronto" 13, "st louis" 21; key-to-two-frames 44-131 ms; Chester County crumbs and 146 entries OK; same 404s as Chromium for pts/ and cousub-c; Starbucks profile loads. Event Timing is supported. (`webkit-*.log`, `keylat-webkit-*.log`)
- **Search shards (curl):** `gx/index.c1a69cd0.json` 35,343 B 200 at 48-68 ms TTFB.
- **Throttled home (Fast 3G, 4x CPU, cache disabled; 3 runs per layout):** FCP 1,608-1,672 ms, list ready 2,854-2,920 ms, load 8,770-9,365 ms (`thr-fast3g-*.log`).
- **Boot weight:** desktop 147 requests / 2,184,831 B, mobile 129 / 1,649,032 B in 10 s idle; `search/dex.*.json` 306,378 B, 51 state flag images 153,177 B, 28 `img/shapes` 181,160 B (`bytes-*.log`).

## Not tested
- Real-device Safari / iOS; Playwright WebKit only (Linux).
- Slow-4G/Fast-3G with a keystroke trace (throttled keylat used CPU throttle only; network throttle only on the home load).
- Search-result data accuracy for more than 3 entities against live source sites (only Fetterman and the GEOID numbers; Census API unreachable).
- Whether the deployed Worker equals `wr/worker.mjs` (no Cloudflare read).
- Map/list sync beyond the Kansas chamber case; Canada province drill-down; world-country profiles other than France; postal codes other than 19103, 90210, m5v, k1a 0a6.
- `H State ›` and `S U.S. Senate ›` submenu labels contain a leading letter in the text (probably icon text); not investigated.

## Recheck addendum (2026-12-02 ~5:10 PM ET)
- **BUG-008: closed, verified by live behavior.** On both hosts, six probes match `wr/worker.mjs` + `wr/health.mjs` on main (b84fc154): `/api/health` returns 200 JSON with `no-store` and `x-ultredex-worker: 1`; POST `/api/health` and POST `/` return 405 `allow: GET, HEAD`; `/snap/nope.pmtiles` returns 404 text/plain `no-store` + `nosniff` (`notFound()`); unknown paths (`/api/nope`, `/test`) get the SPA `index.html` with `no-cache` (line 212-215 fallback). `wr/live/worker.js` on main is a stale reference copy (dex092), not the deployed script. Suggest deleting or relabelling it (doc nit, not filed).
- **BUG-016 note:** the 200 text/html for unknown hashed assets is the source's intended SPA fallback (`wr/worker.mjs` ~L212). It stays Low as a design issue: a missing `.js`/`.css` should 404 rather than return HTML.
- **UDX-020: closed per orchestrator rule (2026-12-02).** Territories show their own label ("Puerto Rico") with country `us` in data and filters. Claro Puerto Rico is correct. The test `udx.045` in `app/qa/bugs.mjs` needs updating to expect label "Puerto Rico" + country `us` (test change, outside the Tester lane).
