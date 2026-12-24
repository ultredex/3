# Export-layer data fixes

These fixes are applied in `tools/export_snapshot.py` when the snapshot is written. They never change the source DB (`ultredex_t2`), the Geo files or the People CSVs. Each fix is tagged on its records (`export_fix`), so it can be removed once the source is fixed.

Numbering: FIX-001 is udx.004, FIX-002 is udx.007, FIX-003 is udx.008 and FIX-004 is udx.006. FIX-002 and FIX-003 were assigned in advance.

(This file was first written in udx.004. It was missing from `app/` after the box restore at 20:50 ET on Oct 28, and was recreated here in udx.006 with the same FIX-001 content.)

## FIX-001: Philadelphia County, GEOID 42101 (udx.004)

**Problem.** The Oct 20 dump has no county org for 42101. The area `us-county-2024/42101` is attached only to the city, `muni:place:4260000` "Philadelphia city", with role `consolidated_city_county`. "Philadelphia County" exists only as one of the city's aliases. As a result, Pennsylvania showed 66 counties instead of 67.

**Fix.** `fix_philadelphia_county()`:
- Adds `county:42101` "Philadelphia County": kind `county`, parent `state:42`, ids `{geoid: 42101}`, and primary area `us-county-2024/42101`, using Geo's TIGER 2024 outline.
- Adds it to the PA Dex list and to the county:42101 member set.
- Links it to the city with a two-way `coextensive_with` relation.
- Leaves the city as its own place entity. Its area, alias and ids are unchanged.
- Adds no website, thumbnail or other ids.
- Does nothing if the source ever contains `county:42101`.

## FIX-004: Connecticut planning regions (udx.006)

**Problem.** Starting with the TIGER 2022 vintage, Census uses CT's 9 planning regions (GEOIDs 09110–09190) as the state's county-equivalents. The dump has both the 9 regions and the 8 old counties (`county:09001`–`09015`), all as plain "County" entries. The old counties use plan `us-county-2020`, which has no geometry anywhere locally.

**Fix.** `fix_ct_planning_regions()`:
- **Planning regions:** labelled "Planning region (county-equivalent)", with ids `{geoid}`, Geo's TIGER 2024 outline and the crosswalk as a source. The Dex list marks them "planning region".
- **Old counties:** labelled "County (historic)", with ids `{geoid}` and no outline. Their area has `role: historic, shape: null`, and the map frames the regions they overlap. The Dex list marks them "historic" and sorts them after the regions.
- **Overlaps:** 19 old-county × region pairs, linked both ways (`overlaps_planning_region` / `overlaps_historic_county`).

**Overlap source**
- Official: U.S. Census Bureau, *Connecticut county to county subdivision crosswalk* (https://www2.census.gov/geo/docs/reference/ct_change/ct_cou_to_cousub_crosswalk.xlsx; free public data, fetched Oct 28 2026, xlsx sha256 f70c3ce6bac6e1e667ee29c150735224a9fb19d66edbdef17822ddc8006c238a).
  - A CSV copy is at `tools/data/ct_cou_to_cousub_crosswalk.csv`.
  - It lists every town with both its old county and its planning region. Towns nest in both, so the pairs and town counts are exact.
- Computed, shown with ≈: the land share of each pair is the sum of TIGER 2024 town `aland` values from Geo's cousub index, divided by the old county's or the region's total.

**Also in udx.006.** Geo versioned its House index ids at 20:41 ET (`cd118:`/`cd119:`, with `cd:` as a cd119 alias column). The exporter accepts both the new and the old prefix, so the result is the same as udx.005.

## FIX-002: Missing county-equivalents (udx.007)

**Problem.** Geo's TIGER 2024 county layer has 3,235 county-equivalents. 162 of them had no `county:{GEOID}` Dex entry (163 before FIX-001):

| Group | Count |
|---|---|
| Puerto Rico municipios | 78 |
| Virginia independent cities | 38 |
| Island areas (AS 5, GU 1, MP 4, VI 3) | 13 |
| Consolidated or independent cities stored only as a municipality (Anchorage, Juneau, Sitka, Wrangell, San Francisco, Broomfield, Denver, Jacksonville, six GA unified governments, Indianapolis, Kansas City KS, Lexington-Fayette, four LA parishes, Baltimore, St. Louis, Anaconda-Deer Lodge, Carson City, Lynchburg-Moore, Hartsville-Trousdale) and the five NYC boroughs | 32 |
| District of Columbia | 1 |

**Fix.** `fix_missing_county_equivalents()`; the source is untouched.
- **New entries:** each gets `county:{GEOID}` with the TIGER `namelsad` name (for example "Adjuntas Municipio", "Richmond city", "Kings County"), parent `state:{FIPS}` and ids `{geoid}` only, using Geo's outline.
  - Label: "County" or "Parish" when the TIGER name says so, otherwise "County-equivalent".
  - No websites, thumbnails or other ids are added.
- **No duplicates:** when the dump already holds the county area on another entity (`org_area` role `consolidated_city_county` or `independent_city_county_equivalent`; 71 rows), that entity is not duplicated. The new county links to it, and it links back if it is in the snapshot. When there is no holder but the county's land area equals its state's or territory's (DC, Guam), it is linked `coextensive_with` that state or territory.
- **Link type,** computed from TIGER 2024 ALAND in Geo's place, county and state indexes:

| Condition | Link | Count |
|---|---|---|
| Independent city, or land areas within 1% | `coextensive_with` | 60 |
| City larger than the county (the five NYC boroughs) | `part_of` the city; the city side shows "includes" | 5 |
| Otherwise | `consolidated_with`, with "city ≈N% of the county's land" | 7 |

The 7 `consolidated_with` links are Jacksonville, Indianapolis (balance), Augusta (balance), Kansas City KS, Baton Rouge, Lafayette LA and Houma.

**Result.** Every Geo county now has a Dex entry: 3,243 county entries (3,235 current + 8 historic CT). Many of the linked cities are outside this snapshot's subset (the subset is national tier + PA), so those links show "(not in this snapshot)".

## FIX-003: Split FEC id cells (udx.008)

**Problem.** 25 rows of `people/congress_candidates_source.csv` (all 2024 House) hold 2 or 3 FEC candidate ids in one `fec_id` cell (52 ids in all), for example `H2RI01202, H4RI01141`. The exporter turned 21 of them into malformed person ids such as `fec:H2RI01202, H4RI01141`. The other 4 rows have a bioguide id and so were already keyed `bioguide:`.

**Fix.** In the export layer only; the CSV is not edited.
- **Split:** the cell is split on commas, semicolons, slashes and whitespace.
- **Person ids:** each FEC id becomes its own identifier on the person: `fec`, then `fec_2`, `fec_3`, each linking to fec.gov.
- **Role:** the candidacy keeps the full list as `fec_ids`; `fec_id` is set only for single-id rows.
- **Person id choice:**

| Case | Person id | Rows |
|---|---|---|
| Row has a bioguide id | `bioguide:` (unchanged) | 4 |
| One of the cell's ids is already a single-id candidate in another row | `fec:<that id>` | 9 |
| Otherwise | `fec:<first id in the cell>` | 12 |

  The 9 joins are id matches stated by the source row itself, not name matches; nothing is merged by name.

**Result.**
- People: 2,942 → 2,933.
- Malformed person ids: 21 → 0.
- `review/duplicate-people.*` regenerated: 37 → 29 groups and 93 → 73 rows; all 8 "multi-ID FEC cell" groups are resolved. The script is `tools/review_duplicates.py`.

## FIX-005: Mojibake in Geo's TIGER names (udx.015)

**Problem.** Geo's TIGER 2024 county, place and county-subdivision files (`counties/tiger2024/county_2024_index.csv` and `_s002`, `places/tiger2024/place_2024_index.csv` and `place_2024.geojson.gz`, `cousub/tiger2024/cousub_2024_index.csv` and `by_state/*.geojson.gz`) are valid UTF-8, but their accented names were decoded as Latin-1 somewhere in Geo's build and re-encoded, so "Doña Ana" is stored as "DoÃ±a Ana". The Dex dump's own names are correct. Tester UDX-009.

**Fix.** `geo_csv()` / `geo_geojson()` in `tools/export_snapshot.py` wrap every Geo index and GeoJSON read. Each string with a Latin-1 lead + continuation pair (U+00C2–U+00F4 then U+0080–U+00BF) is replaced by `s.encode("latin-1").decode("utf-8")` only when that round-trips without error; anything else is left as it is. Geo's files are not changed. 435 unique strings were repaired in udx015; the exporter writes the full before → after list to `review/<dv>-mojibake.json`. `tools/check_mojibake.py` checks a snapshot (udx013: 265 mojibake strings; udx015: 0). The PMTiles are copied byte for byte; their feature names are not shown in the app. Remove this fix once Geo rebuilds its indexes with correct UTF-8.

## FIX-006: Whitespace in published names (udx.022)

**Problem.** Statistics Canada publishes 122 census division and subdivision names with a double space, for example `Division No.  1`. The UI showed them that way, and typing what was shown ("Division No. 1") didn't match exactly, so Enter picked Division No. 10 (UDX-014). The same kind of stray spacing (double spaces, a non-breaking space) sits in 6 FEC candidate names and 2 IPEDS institution names.

**Fix.** In the export layer only; the sources are not edited. In every file the exporter writes, on every layer, display and search names (`n`, `name`, and the derived place line `p`) have each run of whitespace (tabs and NBSP included) turned into one space, with the ends trimmed. The published string is kept next to the name: `nr` for index and list rows, `name_raw` for profiles. The search core (`normQuery`) also counts any run of whitespace as one space, so "division no  1" still matches. Canadian profiles show "Name as published", with each extra space shown as ␣.

**Result.** 130 names changed (122 Canadian: 36 census divisions and 86 subdivisions; 6 FEC people; 2 IPEDS), plus 1,046 Canadian subdivision place lines that repeat a division name. The full list is in `review/udx022-whitespace.json`, and the counts are in the manifest under `name_ws`.

## FIX-007: Country fit box from the main landmass (udx.024)

**Problem.** Geo's world bbox covers every part of a country. France's runs from Clipperton (-109.2°) to Corsica, so the map opened on the Atlantic (UDX-015). Chile, Ecuador, Spain, Portugal, Japan, New Zealand and others had the same problem.

**Fix.** In the export layer only; Geo's files and `b` are unchanged. For each world row, the exporter takes the parts of its s002 geometry linked to the largest part (gap at most max(250 km, 0.5·√area of the largest part)). If those parts hold at least 90% of the land area and their box is under 90% of the full box's area, the row gets `fb`. The client fits with `fb ?? b`. The US is excluded (national view).

**Result.** 23 countries refit, each listed in manifest `bbox_fixes` with `field: "fb"` and `rule: "main-landmass"`. US, Alaska and RU are unchanged; FJ and NZ improve (NZ no longer crosses 180). NO, NL, GB and DK are unchanged because their far-flung territories are separate rows.

## FIX-008: Brand country from headquarters, not the first store (udx.025)

**Problem.** Starbucks showed "United Arab Emirates" (UDX-013). For brands without a headquarters (`hq_in`) location, `dex.org.country` is the country of the first store loaded, not where the brand is based.

**Fix.** In the export layer only; the database is not edited. A brand's country comes from its own `hq_in` location. Failing that, it comes from a parent company's `hq_in` location (via `dex.org_relation`). Otherwise the brand gets no country. Nothing is inferred from store counts or names.

**Result.** 158 of 221 brands now show no country: 30 had a foreign first-store country and 128 had "United States". The full list is in `review/udx025-brand-country.csv`, and the counts are in the manifest under `brand_country`. No brand in the subset has a parent relation in our data, so the parent rule changed none of them.

## Deploy queue

Each merged PR that needs a deploy gets appended in merge order with its deploy step; remove entries once deployed and verified.

Merged work below is on `main`. A deploy step of Live means that change is already on both Workers. Live versions: `ultredex` `b24057c7` and `v1` `c190983c`. Those versions serve dex157 (`app.dex157.3d24bd749114585cd88f52fbbb8550fd.js` and `app.dex150.960b00e8786fad0bf7ff7f81bd7ce296.css`).

Live: #33, #34, #37 (dex147), #35 (dex148), #41 (dex149), #44 (dex150), #46 (dex152), #47 (dex153), #48 (dex155), and #49 (dex157). Not live: #43 and #45 (both wait on the snapshot export; #45 is still open) and #50 (open, being re-gated).

PRs #33–#50 are items 6–16 and the two open entries below. PRs #38, #39, #40, and #42 are handoff and size-ledger updates. PR #36 recorded the live Worker script; see [BUG-008](#bug-008-the-deployed-worker-script).

Bundle PRs ship by staging `index.html` plus the real bytes of the hashed `app.dexNNN` files that commit's page loads onto the existing stage; never deploy `app/public` alone.

### 1. [PR #17](https://github.com/ultredex/ultredex/pull/17) — Report `/api/health` from the shipped build

- **Merge commit:** [`a52dfda`](https://github.com/ultredex/ultredex/commit/a52dfdac634d45a09cdcf7c77b9c3edae7d81d28) (`a52dfdac634d45a09cdcf7c77b9c3edae7d81d28`)
- **Live change:** `/api/health` on both live Workers still returns `build: "udx.092 dex092"` and `dv: "udx045"`. The site itself is dex145 / udx046. This commit makes the route read the shipped files: the `Qo="dexNNN"` assignment in the script `index.html` loads (`dex145`) and `current.json` `dv` (`udx046`). A missing marker returns 500 `build_id_unavailable`. The route answers before the SPA fallback and keeps `cache-control: no-store` and `x-ultredex-worker: 1`.

**Deploy step** (from the PR body and the worker commit; the PR has no separate command block): this does not deploy. The live Workers keep returning `udx.092` / `udx045` until a Worker deploy. No Neon writes.

The commit is the Worker script (`wr/worker.mjs`, `wr/health.mjs`). Publish it from a checkout of `main` at or after `a52dfda`, with the existing full stage left in place. `wr/wrangler.jsonc` uploads `../deploy/stage` (that directory already has `snap/**` and the `.pmtiles` files). `app/public` has no snapshot, so it is the wrong assets directory.

```
cd wr
npx wrangler deploy
```

That publishes Worker `ultredex`. The PR covers both live Workers. This repo has no wrangler config with `"name": "v1"`, so the same script still has to go out on `v1` by the path that already publishes that Worker.

After deploy, `GET /api/health` should return `{"ok":true,"static":true,"build":"dex145","dv":"udx046","db":null}` with `cache-control: no-store` and `x-ultredex-worker: 1`.

### 2. [PR #23](https://github.com/ultredex/ultredex/pull/23) — Country flag PNGs

- **Merge commit:** [`cd109c3`](https://github.com/ultredex/ultredex/commit/cd109c3f5a1c4749cebf19f9b4db11cd24033e27) (`cd109c3f5a1c4749cebf19f9b4db11cd24033e27`)
- **Live change:** Adds 246 country/territory flag PNGs at `app/public/img/flags/c/`. The live dex145 page requests `/img/flags/c/{iso}.png` for every non-US country in the udx046 world pack, including territories `pr`, `gu`, `as`, `mp`, and `vi`. Those URLs 404 on both Workers until this deploy. `/img/flags/US.png` stays as it is.

**Deploy step** (copied from the PR #23 body):

This PR does not deploy. The new files are not on the workers until they are copied into the existing stage and that stage is deployed. Do not point wrangler at `app/public` alone, do not replace the stage `index.html`, and do not use `deploy/deploy.sh` (that is the old Pages script).

From a checkout of this branch, with the existing worker stage (the directory `wr/wrangler.jsonc` uses, `deploy/stage`, which already has `snap/**` and the `.pmtiles` files):

```
deploy/prepare-worker-assets.sh deploy/stage
cd wr
npx wrangler deploy
```

`prepare-worker-assets.sh` copies `app/public/img/flags/c/` into the stage (and still copies `app.js`, `app.css`, and `_headers`, and refreshes the pmtiles sidecars). If the stage lives somewhere else, pass that path instead of `deploy/stage`. To copy only the flags and leave the rest of the stage untouched:

```
mkdir -p deploy/stage/img/flags/c
cp -a app/public/img/flags/c/. deploy/stage/img/flags/c/
cd wr
npx wrangler deploy
```

After deploy, `/img/flags/c/ca.png` and `/img/flags/c/pr.png` should be 200 `image/png` on both workers. `/img/flags/US.png` should stay 200.

The merge is on `main` at `cd109c3`, so that checkout is `main`, not an open PR branch.

### 3. [PR #24](https://github.com/ultredex/ultredex/pull/24) — Remove the stale `/insights.js` cache rule

- **Merge commit:** [`3e21d02`](https://github.com/ultredex/ultredex/commit/3e21d0291d2dd3f75514cfa9b2964fef22f47955) (`3e21d0291d2dd3f75514cfa9b2964fef22f47955`)
- **Live change:** Deletes the `/insights.js` / `Cache-Control: no-cache` rule from `app/public/_headers`. Live Workers `ultredex` and `v1` already 404 `/insights.js`, and the shipped dex145 bundle does not request that URL. The rule is still on the live asset stage until this deploy copies the updated `_headers`. `app/public/insights.js` stays; this commit does not delete it.

**Deploy step** (from the PR; it has no separate command block): `deploy/prepare-worker-assets.sh` copies `app/public/_headers` onto the Worker asset stage, which is how the rule reached the live host. `deploy/deploy.sh` already writes its own `_headers` and already omits `/insights.js`; leave that script unused (it is the old Pages path).

From a checkout of `main` at or after `3e21d02`, with the existing worker stage (the directory `wr/wrangler.jsonc` uses, `deploy/stage`, which already has `snap/**` and the `.pmtiles` files):

```
deploy/prepare-worker-assets.sh deploy/stage
cd wr
npx wrangler deploy
```

That prepare also copies `app.js`, `app.css`, and `img/flags/c/`, and refreshes the pmtiles sidecars. To copy only `_headers` and leave the rest of the stage untouched:

```
cp app/public/_headers deploy/stage/_headers
cd wr
npx wrangler deploy
```

That publishes Worker `ultredex`. This repo has no wrangler config with `"name": "v1"`, so the same `_headers` still has to go out on `v1` by the path that already publishes that Worker. After deploy, the staged `_headers` has no `/insights.js` rule. `/insights.js` stays a 404.

### 4. [PR #26](https://github.com/ultredex/ultredex/pull/26) — Couche-Tard profile-shard fix

- **Merge commit:** [`4e352dd`](https://github.com/ultredex/ultredex/commit/4e352dd426c5ca8dbdd3ecf25bcd3e4c127c531e) (`4e352dd426c5ca8dbdd3ecf25bcd3e4c127c531e`)
- **Live change:** `wikidata:Q2836957` (Couche-Tard) is in the live udx046 search index and not in profile shard `p/fd`. Opening that row cannot load a profile. The shard’s other ids are present (91 dex ids and 12 people ids hash to `fd`; the shard has 102 keys). The exporter now stops before writing shards if any dex or people index id has no profile, and `tools/add_missing_dex.py` packs a missing index id from the local DB without appending a second index row. The published snapshot is unchanged until the step below.

**Deploy step** (from the PR; it has no separate command block): this does not export, upload, or deploy. Re-export the snapshot, or re-run the append, so `wikidata:Q2836957` is written into `p/fd.<hash>.json` and the manifest points at that shard, then publish that snapshot. Until it is published, udx046 still serves the index row with no profile. `px/` files the manifest names 404 on both workers, so the profile has to be in the `p/` shard. No Neon writes.

### 5. [PR #30](https://github.com/ultredex/ultredex/pull/30) — Open company and brand profiles from a directory click

- **Merge commit:** [`5064c1f`](https://github.com/ultredex/ultredex/commit/5064c1f1c7556eda3d02003448b0199dbe863e87) (`5064c1f1c7556eda3d02003448b0199dbe863e87`), squash-merged
- **Live change:** A directory click on a company or brand still opens that brand's store list. In the dex145 bundle, choosing the Profile tab while `dex` is that id sets `open` and records it in the URL. `index.html` now loads `/app.dex145.b0b053a19cd7fad2e4f4d3938e99c57a.js`. The live page keeps the previous hashed script until this deploy.

**Deploy step** (from the PR): this does not deploy. `deploy/prepare-worker-assets.sh` copies `app.js` and does not replace `index.html` or the hashed bundle, so copy both `index.html` and the new hashed bundle onto the existing stage. Leave `snap/**` and the `.pmtiles` files in place. Do not deploy `app/public` by itself, and do not use `deploy/deploy.sh` (that is the old Pages script).

From a checkout of `main` at or after `5064c1f`, with the existing worker stage (the directory `wr/wrangler.jsonc` uses, `deploy/stage`, which already has `snap/**` and the `.pmtiles` files):

```
cp app/public/index.html deploy/stage/index.html
cp -a app/public/app.dex145.b0b053a19cd7fad2e4f4d3938e99c57a.js deploy/stage/
cp app/public/app.js deploy/stage/app.js
cd wr
npx wrangler deploy
```

That publishes Worker `ultredex`. This repo has no wrangler config with `"name": "v1"`, so the same files still have to go out on `v1` by the path that already publishes that Worker.

`wr/live/README.md` ([PR #36](https://github.com/ultredex/ultredex/pull/36)) records that this bundle, with #33 and #34, shipped on Nov 19. Later `index.html` files replace `app.dex145.b0b053a19cd7fad2e4f4d3938e99c57a.js`.

### 6. [PR #33](https://github.com/ultredex/ultredex/pull/33) — Fix: show not-found instead of endless Loading when a px/ shard fails

- **Merge commit:** [`7eca962`](https://github.com/ultredex/ultredex/commit/7eca96287c734b2c3fc490cfc3a8606a65db973c) (`7eca96287c734b2c3fc490cfc3a8606a65db973c`), squash-merged
- **Live change:** `fromPx` returns null on a failed fetch, so the profile shows "Not in this snapshot". This commit's `index.html` loads `app.dex145.eafd0ad01115ece95301102cd622a8b5.js`.
- **Deploy step:** Live.

### 7. [PR #34](https://github.com/ultredex/ultredex/pull/34) — Fix: keep map on state when opening a chamber with no geometry

- **Merge commit:** [`b450fa4`](https://github.com/ultredex/ultredex/commit/b450fa41dfb7af1e5d325f8d3d06531d1a8392bf) (`b450fa41dfb7af1e5d325f8d3d06531d1a8392bf`), squash-merged
- **Live change:** A profile with no geometry fits its parent view, or keeps the current view when the parent has no geometry (BUG-007). This commit's `index.html` loads `app.dex145.41d5bbc7ed315617fcee19c94e1fe29f.js`.
- **Deploy step:** Live.

### 8. [PR #37](https://github.com/ultredex/ultredex/pull/37) — Fix: readable label for cog_pid6 identifier (dex147)

- **Merge commit:** [`e1fbfdd`](https://github.com/ultredex/ultredex/commit/e1fbfdd91a094c2c5e6a35e1258cc8970c5f54a0) (`e1fbfdd91a094c2c5e6a35e1258cc8970c5f54a0`), squash-merged
- **Live change:** dex147. Identifier labels such as `cog_pid6` show as Census of Governments ID. This commit's `index.html` loads `app.dex147.b2f6fd06eba86281f694314b9dd59c1b.js` (stylesheet stays `app.dex143.fe0c4f2daaf1a73d43f00ef45fffa358.css`).
- **Deploy step:** Live.

### 9. [PR #35](https://github.com/ultredex/ultredex/pull/35) — UI: remove grey subtext from filter options

- **Merge commit:** [`a13a1aa`](https://github.com/ultredex/ultredex/commit/a13a1aa31cc4bff3cf267b6756d9114a4c2dfec9) (`a13a1aa31cc4bff3cf267b6756d9114a4c2dfec9`), squash-merged
- **Live change:** dex148. Filter rows drop the grey subtext, and place-type suffixes are stripped in filter fields and options (Baltimore County and Baltimore city keep the suffix). This commit's `index.html` loads `app.dex148.47f8b2001c841bd245899c2975740682.js` and `app.dex148.45c3513fbd52c7c37b140408e42de7ff.css`.
- **Deploy step:** Live.

### 10. [PR #41](https://github.com/ultredex/ultredex/pull/41) — Fix: keep last list rows clear of phone map button (dex149)

- **Merge commit:** [`8a763d2`](https://github.com/ultredex/ultredex/commit/8a763d253a0ad368c1ce70a1f0bf20dc7a64e990) (`8a763d253a0ad368c1ce70a1f0bf20dc7a64e990`)
- **Live change:** dex149. Phone list bottom padding clears the globe button. This commit's `index.html` loads `app.dex149.f4dca2b474a661c854414258c866a1e6.js` and `app.dex149.6ca7e56f69a2e8f704f87b32662a0696.css`.
- **Deploy step:** Live.

### 11. [PR #44](https://github.com/ultredex/ultredex/pull/44) — Feature: Dex central tab placeholder (dex150)

- **Merge commit:** [`63433a4`](https://github.com/ultredex/ultredex/commit/63433a456bd63c7b734c4b0047213ce88366f46e) (`63433a456bd63c7b734c4b0047213ce88366f46e`)
- **Live change:** dex150. The center nav slot is a Dex tab with a coming-soon placeholder. This commit's `index.html` loads `app.dex150.d02214814cc69302a199e35c0eaeae93.js` and `app.dex150.960b00e8786fad0bf7ff7f81bd7ce296.css`.
- **Deploy step:** Live.

### 12. [PR #43](https://github.com/ultredex/ultredex/pull/43) — DB: retype ipeds orgs to institution (0006) + export institution kind

- **Merge commit:** [`2d0206c`](https://github.com/ultredex/ultredex/commit/2d0206c0fc9d1c888611c910c4f5f1cc5d8c744b) (`2d0206c0fc9d1c888611c910c4f5f1cc5d8c744b`)
- **Live change:** Migration `0006` retypes 2,450 `ipeds:` orgs (1,901 company and 549 nonprofit) to `institution`, and the exporter keeps `institution` in the US subset and in the PA location and store-point selections. No client bundle.
- **Deploy step:** Not live. Waits on the snapshot export. Apply `0006` on `ultredex_main` (the local master the exporter reads; the migration says not to apply it to production), then a full snapshot re-export. The export is blocked because the exporter's inputs are missing (Geo, tiles, TIGER, store points, `churches_all.csv`, people files). Follow-ups: `0006` copies `dex.source.url` for `v3-neon-2026-10-20` into `after.source_url`, and `tools/load_v3.sql` inserts that url as null, so the change rows record a null `source_url`. The brand-country parent query in `app/tools/export_snapshot.py` (lines 733–735) still keeps only `company` and `brand` parents, so an institution parent is dropped there.

### 13. [PR #46](https://github.com/ultredex/ultredex/pull/46) — Fix: Commons SVG logos blocked by ORB (dex152)

- **Merge commit:** [`2c4e306`](https://github.com/ultredex/ultredex/commit/2c4e3069fd7c5a8648ae803345665837390b8199) (`2c4e3069fd7c5a8648ae803345665837390b8199`)
- **Live change:** dex152. Commons SVG logos load as 120px raster thumbs. This commit's `index.html` loads `app.dex152.ec9dc2dc45233f60137b3b85034f5644.js`. The stylesheet stays `app.dex150.960b00e8786fad0bf7ff7f81bd7ce296.css`.
- **Deploy step:** Live.

### 14. [PR #47](https://github.com/ultredex/ultredex/pull/47) — Fix: org icon fallback for failed logos in rows (dex153)

- **Merge commit:** [`4e646fe`](https://github.com/ultredex/ultredex/commit/4e646fe765b477231a125c165e587f924254a49f) (`4e646fe765b477231a125c165e587f924254a49f`)
- **Live change:** dex153. A failed row logo falls back to the org icon, and Commons SVG filenames are normalized before the thumb hash. This commit's `index.html` loads `app.dex153.ab6fa10b5d76f58236a6c415ec482217.js`. The stylesheet stays the dex150 file.
- **Deploy step:** Live.

### 15. [PR #48](https://github.com/ultredex/ultredex/pull/48) — Perf: first-keystroke search paint under budget (BUG-004, dex155)

- **Merge commit:** [`dd32d5b`](https://github.com/ultredex/ultredex/commit/dd32d5bce6465bdfcfab9279179a3aa4c2ad4f11) (`dd32d5bce6465bdfcfab9279179a3aa4c2ad4f11`)
- **Live change:** dex155. First-keystroke search stays under budget (BUG-004). Rank keys are computed once per match. This commit's `index.html` loads `app.dex155.f03cccf345d52b11bd3f0d6e46e04857.js` and `app.dex150.960b00e8786fad0bf7ff7f81bd7ce296.css`.
- **Deploy step:** Live.

### 16. [PR #49](https://github.com/ultredex/ultredex/pull/49) — Perf: no aborted zoom-5 tiles on mobile boot (BUG-005, dex157)

- **Merge commit:** [`2c6d45b`](https://github.com/ultredex/ultredex/commit/2c6d45bbf9b71dfe671b9d0f4ce5e3139696592e) (`2c6d45bbf9b71dfe671b9d0f4ce5e3139696592e`)
- **Live change:** dex157. Mobile boot attaches the Esri basemap after the home fit, so the zoom-5 basemap requests are not started (BUG-005). `index.html` on `main` loads `app.dex157.3d24bd749114585cd88f52fbbb8550fd.js` and `app.dex150.960b00e8786fad0bf7ff7f81bd7ce296.css`.
- **Deploy step:** Live.

### Open. [PR #45](https://github.com/ultredex/ultredex/pull/45) — Feature: education icons for colleges and districts (dex158)

- **State:** Open. Not live. Parked at dex158. Head [`6e2843d`](https://github.com/ultredex/ultredex/commit/6e2843d09356ab24a826c2aa0069e3b4f264dd7d) (`6e2843d09356ab24a826c2aa0069e3b4f264dd7d`).
- **Live change:** Education icons (mortarboard for colleges, schoolhouse for districts) plus migration `0011`, a read-only view `dex.org_education`. It waits on the snapshot export, then one final rebase and relabel. This branch's `index.html` loads `app.dex158.0047ae9aafa30c89a006eef16c978cd9.js`. The stylesheet stays the dex150 file. The live udx046 snapshot has no `ed` field; `ipeds:` and `school:` rows already use the client fallback.
- **Deploy step:** Not live. Waits on the snapshot export. After it merges, stage `index.html` plus the real bytes of that hashed script onto the existing stage; never deploy `app/public` alone. The `ed` field needs `0011` on a copy and a snapshot re-export. The migration says to test on a copy and that it changes no org rows.

### Open. [PR #50](https://github.com/ultredex/ultredex/pull/50) — Search: match St/Saint, Mt/Mount, Ft/Fort (BUG-006, dex159)

- **State:** Open, being re-gated. Not live. Head [`6b962c6`](https://github.com/ultredex/ultredex/commit/6b962c6d55bb3178ae64a5e18955dde124f88dbe) (`6b962c6d55bb3178ae64a5e18955dde124f88dbe`).
- **Live change:** dex159. Search folds `st`/`saint`, `mt`/`mount`, and `ft`/`fort` (BUG-006). This branch's `index.html` loads `app.dex159.310cb0e77ab0581e70a533daa90771a0.js`. The stylesheet stays the dex150 file.
- **Deploy step:** Not live. After it merges, stage `index.html` plus the real bytes of that hashed script onto the existing stage; never deploy `app/public` alone.

### Missing snapshot assets on both workers (udx046)

Not a merged PR. Workers `ultredex` and `v1` are each missing the same udx046 files. The manifest and `meta.92496da7.json` reference all of them. None of the files are in git on any branch.

- Every `gx/` bucket (256). `gx/index` (`gx/index.bd0d108b.json`) is present.
- All `px/` shards (1,024).
- All `geo/us-cousub-2024-c/79daab27/` county town files (3,235).
- All `pts/*.json` store-point packs (75). The filename/sha256 table and the verify-then-deploy script are **L1**.

`deploy/prepare-worker-assets.sh` does not exclude these paths. It only overlays `app.js`, `app.css`, `_headers`, and the flags onto an existing `deploy/stage`. The generator inputs are missing too: the snapshot dir, GeoNames cities1000, and `org_location-establishment-main-20261029.tsv.gz`.

**Action** once Cloudflare access lands: check R2 (`v3-backups`) and the old stage, restore the files onto the udx046 stage, and deploy. A `pts/` regeneration has to match the meta content hashes. If that is impossible, drop `points_ref` in the next snapshot (the L1 option b). Do not point wrangler at `app/public` alone.

**Effects.** Place search misses cities outside PA (BUG-001). Counties draw no towns (BUG-002). Brand maps are empty (BUG-003 / L1). Profiles that are not in a `p/` shard call `px/` (L2).

### BUG-008: the deployed Worker script

Separate from [PR #17](https://github.com/ultredex/ultredex/pull/17). Both hosts send `x-ultredex-worker: 1` and serve `/api/health`, but `wr/worker.mjs` at [`b7cb8f3`](https://github.com/ultredex/ultredex/commit/b7cb8f3670ddf1648e58a43d8cbc759009a11bc4) (`b7cb8f3670ddf1648e58a43d8cbc759009a11bc4`) has neither the header nor the route. The live HTML, JS, and CSS match that commit. The Worker script that answers those requests does not.

**Action.** [PR #36](https://github.com/ultredex/ultredex/pull/36) (merge [`464587d`](https://github.com/ultredex/ultredex/commit/464587d110a96a8467bc8e4fb46b39023935543b), `464587d110a96a8467bc8e4fb46b39023935543b`) recorded that script at `wr/live/worker.js` and the bundle overlay at `wr/live/overlay-template.mjs`. `wr/worker.mjs` is unchanged. This note does not deploy.

### Pending uploads (no PR)

**L1.** 75 brand `snap/udx046/pts/*.json` packs are missing from both Workers `ultredex` and `v1`. The source bytes are being located. There is no PR. Full report, including the 75-row filename/sha256 table and the verify-then-deploy script: [handoff/11-l1-missing-pts.md](../handoff/11-l1-missing-pts.md). The hashes are the `pts/` keys in live `meta.92496da7.json`.

**Root cause.** Brand profiles with more than 200 locations set `map.points_ref` to packs such as `pts/6f2290646a46.fea2549d.json`. The dex145 client joins that onto the snapshot directory and requests `/snap/udx046/pts/…`. A hit under `/snap/*.json` is a static asset. Every probed `pts/` path misses, and both Workers answer with the worker’s 9-byte `Not found` (`x-ultredex-worker: 1`). Gzip variants and `/snap/udx045/pts/…` do the same. The client loads these files from `points_ref`, not from `manifest.files`.

Live `/snap/udx046/meta.92496da7.json` still lists those **75** `pts/` keys under `sha256` (the filename suffix is the first 8 hex digits). `tools/meta_sha.mjs` refuses to refresh that table if a hashed file is gone, so the 75 files were on disk when this meta was sealed (snapshot `built_at` 2026-11-10). The deployed tree kept that meta and the `lp/35e4df14/` set and does not contain `pts/`. That matches the dex140 restore: after the 17 Nov wipe, dex140 put back the 58 `lp/35e4df14` store-dot files. The named recovery archive `ultredex-recovered-lp-lpa-dex131.zip` is `lp/` and `lpa/` only. Later udx046 batches say “no store points,” and `dex088` / `dex089c` record `pts_files: 0`, so these 75 objects are the earlier export’s packs, carried in meta and then left out of the asset upload. `lp/` cannot stand in for them. `nat.json` counts **99,746** points with no state polygon, and those coordinates exist only in `pts/`. The per-file hashes are the `pts/` entries in live `meta.92496da7.json`.

**Verify, then deploy.** Do this from a stage that is already the full live tree. `deploy/prepare-worker-assets.sh` does not copy snapshot data, and deploying `app/public` alone would drop the snapshot. Copy the 75 files into `snap/udx046/pts/` on that stage, check each sha256 against live meta, and deploy only when the check prints `pts 75 bad 0`. Then upload the same files onto Worker `v1`. Leave profiles, `points_ref`, the manifest, and `app.js` as they are.

```bash
STAGE=deploy/stage   # full live tree, snap/udx046 already present
mkdir -p "$STAGE/snap/udx046/pts"
# copy the 75 files into "$STAGE/snap/udx046/pts/"
python3 - << 'PY'
import hashlib, json, urllib.request
from pathlib import Path
meta = json.load(urllib.request.urlopen(
    "https://ultredex.ultredex.workers.dev/snap/udx046/meta.92496da7.json"))
root = Path("deploy/stage/snap/udx046")
bad = []
n = 0
for rel, want in sorted(meta["sha256"].items()):
    if not rel.startswith("pts/"):
        continue
    n += 1
    p = root / rel
    if not p.is_file():
        bad.append(rel + " MISSING")
        continue
    got = hashlib.sha256(p.read_bytes()).hexdigest()
    if got != want:
        bad.append(rel + " HASH")
print(f"pts {n} bad {len(bad)}")
print("\n".join(bad))
raise SystemExit(1 if bad else 0)
PY
# only after that prints "pts 75 bad 0":
#   cd wr && npx wrangler deploy
# then upload the same snap/udx046/pts files onto Worker v1
# (this repo has no wrangler config with "name": "v1")
```

After deploy, `GET /snap/udx046/pts/ddc57ce603f3.a1a5653d.json` (Starbucks) and `GET /snap/udx046/pts/6f2290646a46.fea2549d.json` (7-Eleven) should return 200 JSON with `scale`, `n`, `dx`, and `dy`.

**Decision needed if bytes aren't found.** Either (a) regenerate the 75 packs and update the meta sha256 table as one PR, or (b) drop `points_ref` for those brands.

**L2.** The dex145 bundle does request `px/` shards, through `loadProfile` → `fromPx`, when a profile id is not in a `p/` shard and is not a lazy geo id. `school:2011640` requests `/snap/udx046/px/2d5.09bb88ac.json`, which 404s. [PR #33](https://github.com/ultredex/ultredex/pull/33) is live: `fromPx` returns null and the profile shows "Not in this snapshot". The `px/` files themselves are still the missing shards in [Missing snapshot assets on both workers (udx046)](#missing-snapshot-assets-on-both-workers-udx046).

### Known drift

Unhashed `/app.js` and `/app.css` on live are older than git, but the hashed URLs the page loads match git. The next asset deploy fixes it.
