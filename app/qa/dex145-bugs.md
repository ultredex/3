# Pass dex145 (2026-11-19): live app vs b7cb8f3

New entries from this pass use the `BUG-NNN` ids the lead asked for (the `UDX-NNN` series above is unchanged and is not reused).

- **Build under test:** dex145, source `ultredex/ultredex@b7cb8f3`. Live `https://ultredex.ultredex.workers.dev/` and `https://v1.ultredex.workers.dev/` both serve `index.html`, `app.dex145.044a404b7b2b8e8e81a21cff54d53211.js` and `app.dex143.fe0c4f2daaf1a73d43f00ef45fffa358.css`, which are byte-identical to `app/public/index.html`, `app/public/app.js` and `app/public/app.css` at b7cb8f3 (git blob `eee731e2…`, `c93485b0…`, `c3d31a7a…`, from `git hash-object` on the live downloads). Snapshot `udx046`, manifest `a063fee6…`.
- **Tools:** curl 8 (box, through the box egress proxy), Playwright + Chromium headless shell 159 at 1280×800 (desktop) and 390×844 iPhone 13 profile (mobile, touch). No CPU or network throttling. Event Timing durations are rounded by the browser to 8 ms.
- **Evidence root:** `/workspace/qa-evidence/` on the QA box (logs, HARs, screenshots under `shots/`, Playwright scripts under `scripts/`).
- **Not filed (known):** `/api/health` still reports `udx.092 dex092` / `dv udx045` until PR #17 ships.
- **Rules held:** no app code edited, no deploy, no merge, no Neon access, no local server started.

## BUG-001: Global place search files (gx/ and px/) are all 404 on live, so cities outside PA never show up in Dex search
- **Severity (proposed):** High
- **URL / build:** https://ultredex.ultredex.workers.dev/ and https://v1.ultredex.workers.dev/ · dex145 / b7cb8f3 · snapshot udx046
- **Browser/width:** Chromium 1280 and 390 (the same requests fail at both sizes)
- **Repro:** 1) Open `https://ultredex.ultredex.workers.dev/`. 2) Tap the search button (`#bSearch`). 3) Type `chicago` (also try `toronto`, `london`, `fort worth`, `wichita`).
- **Expected:** The manifest's dex089 global name search (`manifest.gx`, index `gx/index.bd0d108b.json`, 256 bucket files and 1,024 `px/` profile shards) answers from the 3rd character on, so the City of Chicago (and Toronto, London, Fort Worth, Wichita city) rank in the list, the same way `philadelphia` returns "Philadelphia city · Municipality" from the PA detail subset.
- **Actual:** `chicago` returns 42 entries, all organizations ("Archdiocese of Chicago", "University of Chicago" and so on), with no City of Chicago. `toronto` returns only "Toronto-Dominion Bank". `london` returns only PA/CT townships and counties. `fort worth` returns only "Fort Worth Airlines". Each query asks twice for its bucket and gets 404 both times (`gx/fe.a5e0acd4.json` for "chi", `gx/db.021cd347.json` for "tor", `gx/69.602ae5af.json` for "lon"). The console logs `warning gx: 404 /snap/udx046/gx/<bucket>.json` and 2 × `Failed to load resource: 404`.
- **Evidence:**
  - `gx-shard-status.tsv`: all 1,280 files listed in `gx/index.bd0d108b.json` (256 `b` buckets + 1,024 `px` shards) were curled on both hosts, and all 2,560 requests returned **404**. The index itself returns 200 (35,342 B).
  - `meta-files-status.tsv`: the snapshot's own `meta.92496da7.json` sha256 table lists these files. 256 gx + 1,024 px of them answer 404.
  - `search-places-desktop.log` (queries, results and the 404s); `search-desktop.log` (13 gx buckets 404 over 20 queries).
  - Code: `app/src/web/main.ts` lines 153–194 at b7cb8f3 (gx buckets, `gxCandidates`), which matches the shipped bundle.
- **Hypothesis (non-binding):** the gx/ and px/ trees were left out of the Workers asset stage. `deploy/prepare-worker-assets.sh` warns about the 20,000-file Workers limit, and these 1,280 files plus BUG-002's 3,235 are about that size.
- **Date:** 2026-11-19

## BUG-002: All 3,235 per-county town files (geo/us-cousub-2024-c/79daab27/*.json.gz) are 404, so picking a county draws no towns and township profiles download the 732 KB state file
- **Severity (proposed):** Medium
- **URL / build:** both hosts · dex145 / b7cb8f3 · udx046
- **Browser/width:** Chromium 1280 and 390
- **Repro A (county towns layer):** 1) Open the home page. 2) In the bottom place field (`#gq`) type `Chester County` and press Enter (it picks Chester County, PA: `#s=eyJncyI6IjQyIiwiZ2MiOiI0MjAyOSJ9`). 3) Leave Boundaries on (the default).
- **Expected A:** The town/township outlines of Chester County are drawn (the code fetches `manifest.cc.b + "42029.json.gz"`).
- **Actual A:** `GET /snap/udx046/geo/us-cousub-2024-c/79daab27/42029.json.gz` → **404**. `window.__fm1.report()` gives `extras: 0`, so no towns layer is drawn. The code returns early when this fetch fails and does not fall back.
- **Repro B (township profile):** Search `london grove township` and open the row (`town:cousub:4202944480`), or deep-link `#s=` + base64url(`{"open":"town:cousub:4202944480"}`) at 390.
- **Expected B:** The shape comes from the small per-county file (udx.065b/065c design).
- **Actual B:** The deep link requests the county file and gets 404 (`open-mobile.log`). Opening it from search loads the whole PA state file `geo/us-cousub-2024/42.97828152.json.gz`, **732,446 B** on the wire (`town-londongrove.log`) for one township.
- **Evidence:** `county2-chester-desktop.log`, `town-londongrove.log`, `open-mobile.log`, `missing-assets-curl.txt` (the same 404 on both hosts). `meta-files-status.tsv`: all 3,235 `geo/us-cousub-2024-c/79daab27/*` entries listed in meta return 404. Code: `main.ts` lines 1992–2009 and 2486–2497 at b7cb8f3.
- **Date:** 2026-11-19

## BUG-003: Big brand profiles (Starbucks, 7-Eleven, McDonald's, Walmart…) say "N points on the map" but the map draws none; every pts/*.json is 404
- **Severity (proposed):** High
- **URL / build:** both hosts · dex145 / b7cb8f3 · udx046
- **Browser/width:** Chromium 1280 and 390
- **Repro:** 1) Open `https://ultredex.ultredex.workers.dev/#s=eyJvcGVuIjoid2lraWRhdGE6UTM3MTU4In0` (Starbucks profile). 2) The profile reads "LOCATIONS · 34,980 points on the map". 3) Tap the globe (`#bGlobe`) to see the map.
- **Expected:** The map shows Starbucks' locations and fits to them, as it does for Buc-ee's (57 dots fitted over TX–VA) and Harvard (1 dot in Cambridge).
- **Actual:** The map shows a blank world view at zoom 2.25 (desktop) or 2 (mobile), with no points. The network log shows `GET /snap/udx046/pts/ddc57ce603f3.a1a5653d.json` → **404**.
- **Same result for:** 7-Eleven (54,073 points; `pts/6f2290646a46.fea2549d.json` 404, zoom 2.5), McDonald's (34,827; `415733dc48f3…` 404, zoom 2), CVS Pharmacy (8,832; `5f179c8beed8…` 404), Walmart (4,258; `d8f8a4865fad…` 404, empty North America view), Target Corporation (2,027; `7c77cf513a2f…` 404), The Home Depot (2,209; `838f05d360c7…` 404).
- **Evidence:** `starbucks-profile-map.log`, `profile-map-brands.log`, `profile-map-compare.log`. Screenshots: `shots/starbucks-profile-map-desktop.png`, `shots/starbucks-profile-map-mobile.png`, `shots/profile-map-desktop-wikidata_Q483551.png` (Walmart, empty), and the working controls `shots/profile-map-desktop-wikidata_Q4982335.png` (Buc-ee's) and `…Q13371.png` (Harvard). `meta-files-status.tsv`: all 75 `pts/*.json` files listed in meta return 404.
- **Related:** `lp/35e4df14/index.json` and `postal/NOTICE` are also in the meta sha256 table and return 404. The app was not seen requesting them; this is recorded for completeness and is not filed separately.
- **Date:** 2026-11-19

## BUG-004: First keystroke in Dex search takes 144–232 ms to paint (budget limit 60 ms median / 115 ms p95)
- **Severity (proposed):** High (speed is priority #1)
- **URL / build:** https://ultredex.ultredex.workers.dev/ · dex145 / b7cb8f3
- **Browser/width:** Chromium 1280 and 390 iPhone 13 profile, no throttling
- **Repro:** 1) Load home and wait for network idle. 2) Open search (`#bSearch`) and wait 2.5 s (the full index is loaded). 3) With the field empty, press `c` (then `h`,`i`,`c`,`a`,`g`,`o`, 150 ms apart). 4) Read the Event Timing (`type: "event"`) duration for each key.
- **Expected:** Every keystroke paints within the `app/qa/perf-budgets.json` limits: `search_keystroke_ms` limit 60, `search_keystroke_p95_ms` limit 115, target 100.
- **Actual (max event duration per key, in ms, 3 runs each, `keylat-*.log`):**

  | query | desktop 1st key | mobile 1st key | later keys (both) |
  |---|---|---|---|
  | chicago | 176 / 168 / 160 | 232 / 144 / 144 | 16–32 |
  | starbucks | 104 / 88 / 96 | 112 / 88 / 88 | 16–48 |
  | harvard | 88 / 56 / 48 | 64 / 56 / 48 | 16–24 |
  | pennsylvania | 40 / 40 / 40 | 40 / 40 / 40 | 16–24 |

  The first letter of a broad query is slow: `c` measured 144–232 ms in all 6 runs and `s` 88–112 ms in all 6 runs. Later keys meet budget. In a 120-character run (`x` × 120) the p50 was 24 ms and the max 40/56 ms (desktop/mobile), so long input is not the problem.
- **Evidence:** `/workspace/qa-evidence/keylat-desktop.log`, `keylat-mobile.log`, `search-places-desktop.log` (same pattern: 176 ms on the first key of "chicago").
- **Note:** These are box measurements without throttling. A real phone was not measured, and no number is given for one.
- **Date:** 2026-11-19

## BUG-005: On phones the home map requests 32 zoom-5 basemap tiles and aborts all of them before drawing zoom 3
- **Severity (proposed):** Medium (speed, mobile data)
- **URL / build:** https://ultredex.ultredex.workers.dev/ · dex145 / b7cb8f3
- **Browser/width:** Chromium, 390×844 iPhone 13 profile (touch)
- **Repro:** Cold-load the home page on a 390-wide touch viewport and record requests to `server.arcgisonline.com/.../World_Street_Map/MapServer/tile/{z}/…`.
- **Expected:** Only the tiles for the zoom the map settles on are requested, as on desktop, where 24 tiles are requested at z4 and none are aborted.
- **Actual:** In 3 of 3 runs, 32 tiles are requested at z5 and all 32 fail with `net::ERR_ABORTED`, then 24 load at z3. The shipped bundle's initial view is `setView([39.5,-97],4)`, so the z5 requests come from a zoom step between that and the final z3 fit. The cause was not traced.
- **Evidence:** `boot-basemap-tiles.log` (`{"mode":"mobile","requestedByZoom":{"3":24,"5":32},"abortedByZoom":{"5":32}}` × 3; desktop `{"4":24}`, aborted `{}` × 3), `boot-mobile.har`, `explore-boot.log`.
- **Date:** 2026-11-19

## BUG-006: Search treats "St."/"St" vs "Saint", "Mt" vs "Mount", "Ft" vs "Fort" as different words
- **Severity (proposed):** Low
- **URL / build:** https://ultredex.ultredex.workers.dev/ · dex145 / b7cb8f3
- **Browser/width:** Chromium 1280
- **Repro:** Search `saint louis`, then `st. louis`. Then `mount sinai` and `mt sinai`. Then `fort worth` and `ft worth`.
- **Expected:** The common abbreviations match the spelled-out word both ways, the way accents already fold (`Dona Ana` finds Doña Ana County).
- **Actual:**
  - `st. louis` and `st louis`: 6 entries (St. Louis city, 2 × St. Louis County, St. Louis Med Tech, 2 × St Louis College of Health Careers). Saint Louis University and Saint Louis Community College are missing.
  - `saint louis`: only those 2 (no city, no counties).
  - `mount sinai`: 1 entry; `mt sinai` and `mt. sinai`: 0.
  - `fort worth`: 1 entry; `ft worth`: 0.
- **Evidence:** `search-st-saint.log`.
- **Date:** 2026-11-19

## BUG-007: Opening a state legislative chamber (e.g. Kansas House) says "No boundary or location" and zooms the map out of the state
- **Severity (proposed):** Low
- **URL / build:** https://ultredex.ultredex.workers.dev/ · dex145 / b7cb8f3
- **Browser/width:** Chromium 1280
- **Repro:** 1) Pick Kansas (`#gq` → `Kansas` → Enter; the map is at zoom 7 on Kansas). 2) Switch to the list. 3) Open "Kansas Legislature (lower chamber)" (`chamber:ks-lower`).
- **Expected:** The map stays on (or fits to) Kansas, which is shown as the chamber's "Part of".
- **Actual:** The profile's MAP section says "No boundary or location in this snapshot." The map moves to zoom 4.5 centred 40.597, −94.272 (a US view), away from the Kansas view the user just had.
- **Evidence:** `sync-desktop.log` (`row-clicked` state), `shots/sync-desktop-row-clicked.png`.
- **Date:** 2026-11-19

## Pass dex145 notes (checked, not filed as bugs)
- **Transfer speed (curl, 10 runs per URL, ultredex host; `curl-timing-ultredex.tsv`; v1 has 5 runs in `curl-timing-v1.tsv`):**
  - TTFB median 51–72 ms for `/`, app JS (80,437 B compressed), CSS, `current.json`, manifest, dex-head, topics, geo-index boot, leaflet and listpts.
  - `search/dex.cd72a872.json` (346,016 B compressed): median 119.9 ms TTFB, 127.8 ms total.
  - `meta.92496da7.json` (660,440 B): median 105.6 ms TTFB, 121.8 ms total.
- **Browser boot (single run, `explore-boot.log`):**
  - Desktop: TTFB 110 ms, FCP 216 ms, first list rows 351 ms.
  - Mobile: TTFB 51 ms, FCP 108 ms, first list rows 242 ms.
- **Other speed checks:**
  - Map tap on Kansas → filter applied in 35 ms (desktop) and 39 ms (mobile) (`mapclick.log`).
  - Enter in `#gq` → crumbs updated in 46–66 ms.
- **Three slow curl requests (not reproduced):** in the first curl batch, 3 of 160 requests stalled (15.0 s timeout on `/` and the geo-index boot file, and 11.7 s TTFB once). They did not happen again in 60 + 60 alternating control requests (`stall-control.tsv`) or in 100 more requests to `/` (`stall-root-100.tsv`, 0 bad). The box sends traffic through a local egress proxy (connect time ≈ 2 ms), so these stalls are not blamed on the app.
- **Worker source vs live:** live responses carry `x-ultredex-worker: 1` and serve `/api/health`, but `wr/worker.mjs` at b7cb8f3 sets neither header nor route. `/api/health` appears on `main` later. So the live *Worker script* is not byte-for-byte `wr/worker.mjs@b7cb8f3`, even though the HTML, JS and CSS are. This is FYI next to the known health issue.
- **Frontend source:** `app/src/web/main.ts` at b7cb8f3 does not rebuild the shipped `app.js` (for example, `statehouse` appears 7 times in the live JS and 0 times in main.ts). This is already documented in `app/tools/build_web.mjs` ("src/web still describes dex094") and is not filed.
- **Data spot checks (all passed):**
  - 539 of 539 "Member 2025" people match `unitedstates.github.io/congress-legislators/legislators-current.json` by bioguide id and party, with none missing either way (`legislators-current.json`).
  - 6 of 6 random FEC candidates match api.open.fec.gov on name, party, state, district and cycle (`fec-spotcheck.json`).
  - 8 of 8 Wikidata QIDs match their labels (`wd-spot.json`).
  - Starbucks CIK 0000829224 = "STARBUCKS CORP", Seattle (data.sec.gov).
  - Harvard IPEDS 166027 matches Wikidata P1771.
  - Doña Ana County FIPS 35013 matches Wikidata P882.
  - Profile links for harvard.edu, donaana.gov, adams.house.gov, starbucks.com, wikidata and the dotgov-data commit return 200 (`links-check.txt`).
- **Buc-ee's store count:** the app shows 57, citing "Buc-ee's official store list (57 locations; fetched 2026-11-09)". Today's buc-ees.com/locations lists 58 store numbers (`bucees-stores.txt`). This is data drift since the cited fetch, not an app bug.
- **Filters:** category totals add up (Government 14,051 + Institutions 4,450 + Companies 5,128 = 23,629, which equals All; People 2,920 equals `manifest.counts.people`). Companies + Kansas + "bank" narrows correctly, the list scrolls in 120-row pages (1,080 rows after 8 scrolls), and there is no horizontal overflow at 390 on any page checked.
- **Not tested this pass:** WebKit / real iOS Safari and real Android devices; CPU or network throttling; the People tab beyond the profiles listed; Saved and News; Canada, world and postal-code geos; pinch and drag gestures; accessibility.

## BUG-008: Deployed Worker script is not the one in git (live sends `x-ultredex-worker` and serves `/api/health`; `wr/worker.mjs` at b7cb8f3 has neither)
- **Severity (proposed):** High (process/traceability: the code answering live requests cannot be reviewed or reproduced from main)
- **URL / build:** https://ultredex.ultredex.workers.dev/ and https://v1.ultredex.workers.dev/ · dex145 / b7cb8f3
- **Repro:** 1) `curl -s -D - -o /dev/null https://ultredex.ultredex.workers.dev/` (same for `v1.ultredex.workers.dev`). 2) `curl -s https://ultredex.ultredex.workers.dev/api/health`. 3) Search `wr/worker.mjs` at `ultredex/ultredex@b7cb8f3` for `x-ultredex-worker` and `api/health`.
- **Expected:** The live Worker script matches `wr/worker.mjs` (or another script tracked in git) at the deployed commit, so all live behavior is in source.
- **Actual:** Both hosts send response header `x-ultredex-worker: 1`, and `/api/health` returns 200 with `{"ok":true,"static":true,"build":"udx.092 dex092","dv":"udx045","db":null}`. `wr/worker.mjs` at b7cb8f3 (232 lines) has 0 matches for `x-ultredex-worker` and 0 for `api/health`. The static assets match b7cb8f3 byte for byte (see build note above), but the Worker script does not.
- **Note:** This is separate from the known stale health build number (PR #17). That issue is about the value. This bug is that the deployed Worker source is not in git.
- **Evidence:** curl output 2026-11-19 ~04:12 ET from the QA box; GitHub contents API read of `wr/worker.mjs?ref=b7cb8f3`.
- **Date:** 2026-11-19
