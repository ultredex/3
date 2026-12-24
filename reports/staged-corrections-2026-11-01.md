# Staged corrections candidate — 2026-11-01

Built 2026-11-01, about 10:00–10:25 AM ET. **Everything here is local and staged only.** Nothing went to Neon, nothing was pushed or deployed, and nothing was deleted. The existing local DB `ultredex_main`, the shipped snapshot udx045, the apps on ports 8890–8913 and all raw data are unchanged (`ultredex_main` row counts were re-checked after the run and match exactly).

Only **high and medium** rows from the six review CSVs (2026-11-01) were applied. **Low** rows were skipped, and so were rows that had no sourced value or that need geometry in Postgres.

## Where things are

| What | Path |
|---|---|
| Staged DB | local Postgres `udx_staged_20261101` (socket /tmp, port 5544), cloned from `ultredex_main` |
| SQL that was applied, in order | `staging/corrections-20261101/sql/00_sources.sql` … `08_world_map_bbox.sql` (literal, guarded statements) |
| Applied / skipped rows | `staging/corrections-20261101/applied.csv` (3,498 change entries), `skipped.csv` (884 rows with reasons) |
| Generators | `gen_db.py`, `gen_congress.py`, `gen_files.py`, `validate.py`, `summarize.py` (same dir) |
| Staged points pack | `staging/corrections-20261101/files/org_location-establishment-main-20261101-staged.tsv.gz` (216,779 rows; the staged DB's `static_pack` row points here) |
| Staged churches CSV | `staging/corrections-20261101/files/churches_all-20261101-staged.csv` |
| Staged world ADM1 | `geo/world/adm1/gbmix_20261031_staged-corrections-20261101/` (index csv/json, GeoJSON, PMTiles rebuilt with the original tippecanoe command, SHA256SUMS regenerated, STAGED.md). The original `gbmix_20261031/` is untouched. |
| Validation | `staging/corrections-20261101/validate/` (row counts before/after, apply trace, checks.md, world file edits) |

## Per-CSV results (rows)

| CSV | rows (high/med/low) | applied | skipped: low | skipped: other |
|---|---|---|---|---|
| congress-member | 115 (49/54/12) | 78 | 12 | 25 |
| institution-location | 3,103 (1,769/875/459) | 2,641 | 459 | 3 |
| ipeds-name | 94 (92/1/1) | 93 | 1 | 0 |
| school-district | 182 (1/177/4) | 27 | 4 | 151 |
| us-geo | 418 (390/23/5) | 403 (5 of them only partly) | 5 | 10 |
| world-adm1 | 443 (200/113/130) | 233 | 130 | 80 |

### What was applied
- **us-geo (DB):** 91 territory county-equivalents (AS 5, GU 1, MP 4, PR 78, VI 3) and 5 territory at-large House districts were added as `geo_unit` rows. They have names, admin1, parent and bbox; `has_geom` is false and label_pt/area are NULL. 5 delegate/resident-commissioner office terms are now linked to those districts. 286 district names now use the CB 2024 NAMELSAD form ("Congressional District 7"). 3 Alaska bboxes are fixed, with the west edge unwrapped below −180. The 5 territory state bboxes were filled; the label_pt/has_geom part of those rows was skipped because it needs geometry. The 8 legacy Connecticut county orgs got `valid_to = 2022-06-06`.
- **schools (DB):** Added Puerto Rico Department of Education (`school:7200030`) as an org, a plan-4 unit and a primary org_area. Its parent is territory:72 (it is coded country US / us-pr), its class is "unified (grades PK-12), status unknown", and the name and grades come from the 2024 Gazetteer. 26 district names on `dex.org` were renamed to their 2026 Gazetteer names. The 2024 `geo_unit` names were left as they are.
- **world ADM1 (DB):** Added 22 Taiwan subdivision orgs (names and types from iso-codes 4.20.1, parent nation:tw). Filled 3 wikidata_q values. Filled `map_bbox` for 2,549 subdivisions from the staged index. Units that cross the antimeridian have their west edge unwrapped below −180, the same convention as Alaska.
- **world ADM1 (files):** In the staged copy of the index, GeoJSON and PMTiles: filled 108 ISO codes (ids not changed), swapped the PG-WHM/PG-WPD code and id, fixed 117 names, and removed the duplicate Macau unit inside CN. The z8 tile scan confirms 3,218 ids, Macau gone, and the new codes and names present.
- **ipeds:** 10 `org.name` whitespace/character fixes and 1 `meta.system_name` in the DB, plus 82 point addresses in the staged pack.
- **institution locations:** In the staged points pack: 1,349 district units, 457 state_fips, 422 county_geoid, 69 admin1, 114 ZIP and 4 state address tokens, 1 college address and 16 moved points (shoprite:737, wawa:9598 and others; EWKB was recomputed and the `org_point_pack` bbox recomputed for the 8 affected orgs). In the DB, 120 HQ `org_location.county_geoid` values were filled. In the staged churches CSV, 89 church `county_fips` values were filled.
- **congress (DB):**
  - Removed the "#" markers from 7 names.
  - Amash's 2019–21 term is split R → I → L. Party-within-term splits were also made for Kiley, Van Drew, Mitchell, Manchin and Sinema. Earlier segments are marked `former`.
  - Fixed 4 term end dates.
  - Merged 11 duplicate FEC persons into their bioguide person. Ed Case's nonexistent FEC id H8HI01234 was dropped.
  - Merged 35 persons from the 33 medium "probable same person" rows.
  - Every merged-away id gets a row in `dex.redirect` (46 in total).
  - Nouri's id changed fec:H8PA05071 → fec:H4PA16093.
  - The Reynolds/Ball record was split into two people (new fec:H6TN04200 Steven Reynolds).
  - Fixed 2 bad FEC idents (Stutzman, McGuire).
  - Added 12 special/runoff Senate candidacies; party comes from the Senate manifest.
- Every DB change is logged in `dex.change` (batch `corrections-20261101`, 667 rows). 8 new `dex.source` rows (`corr20261101-*`) were added; existing sources (iso_codes, Gazetteer unsd, congress-legislators) were reused where they fit.

### Why the other rows were skipped (not low confidence)
- **schools (151):** 103 kind changes (the CSV says to apply them only with a 2026 boundary refresh). 35 retirements (no sourced end date). 13 new 2026 districts (they need 2026 boundaries).
- **world (80):** 54 missing units, 9 country-level source swaps, 7 geometry problems, 1 merge, and 4 proposals that are a split or merge rather than a code (OM, GM) — all of these need boundary work. 4 wikidata_q values are already held by another row (unique constraint; see below). 1 proposal blanks PS-GZA (no value).
- **congress (25):** 24 role-level FEC ids. They exist only in the exporter/profile JSON, and the DB's `person_ident` is already right. 1 is the exporter `clean_name()` code fix.
- **us-geo (10):** us-cd-120 plan rows (need TIGER2026 boundaries and your decision on when the 120th Congress plan goes current).
- **institution-location (3):** medium ZIP rows already satisfied by the high ZIP+4 reformat in the same row.

## Validation
- **Row counts** (staged before → after): change 13,701→14,368; geo_unit 65,998→66,095; org 137,078→137,101; org_area 58,663→58,664; person 2,933→2,888; person_role 7,560→7,579; redirect 0→46; source 515→523. All other tables are unchanged; person_ident stays at 3,491 (−1 bad Ed Case id, +1 new Reynolds id).
- **Replay check:** all SQL was replayed on a scratch clone of `ultredex_main` (dropped afterwards). It gave identical row counts. No guarded UPDATE matched 0 rows (3,119 × UPDATE 1, 863 INSERTs, 46 DELETEs).
- **Duplicate keys:** none in geo_unit (plan_id, unit_key), org entity_id / iso_3166_2 / wikidata_q, person_id, person_ident, redirect, org_area, pack location_key / loc_id, world index ids/codes or church ids. There are no overlapping office terms, no dangling units, and no persons left without roles. All redirect targets exist.
- **DB size:** `ultredex_main` is 98,096,831 bytes (94 MB, not compacted). The staged DB is 103,850,511 bytes before VACUUM FULL and **93,782,543 bytes (89 MB) after VACUUM FULL**. A VACUUM FULL'd scratch clone of `ultredex_main` is 93,381,135 bytes, so the corrections add about **+0.4 MB (+0.4%)**.
- **Spot checks: 10 of 10 PASS** (`validate/checks.md`). Each compares the staged value with the local copy of the source the report used:
  1. County 72127 vs 2024 Gazetteer
  2. CD 0107 name vs CB 2024 cd119
  3. CD 7298 name vs CB 2024 cd119
  4. PR DOE vs 2024 Gazetteer unsd
  5. school:0900005 vs 2026 Gazetteer
  6. TW-KHH vs iso-codes
  7. ipeds:118143 vs HD2024
  8. colleges_us:101897 address vs HD2024
  9. shoprite:737 point vs Census geocoder JSON
  10. Van Drew party segments vs congress-legislators

## Needs G's judgment
1. **CT counties end date:** used 2022-06-06 (Federal Register notice). You may prefer another date.
2. **New candidacy status values:** the 12 Senate candidacies use `status` 'special' / 'runoff'. These are new values; existing candidacies have NULL status, so the exporter and app would need to handle them.
3. **35 medium person merges** ("probable same person") were applied. They are listed in applied.csv as CM-dup2-*, and each has a redirect. Please confirm.
4. **Nouri id change:** no redirect was added for fec:H8PA05071, because that id really belongs to Glenn Thompson.
5. **Wikidata Q conflicts:** Q26180 (bq-se vs nl-bq3), Q26273 (territory:sx vs nl-sx), Q25396 (nl-bq1 vs bq-bo) and Q25528 (nl-bq2 vs bq-sa). These look like duplicate Caribbean Netherlands / Sint Maarten org rows; you need to pick which rows to keep.
6. **PS-GZA:** blank the code or not (the unit is the whole Gaza Strip).
7. **PR DOE modelling:** class "status unknown", bp 10000/10000, parent territory:72. This follows the existing Hawaii DOE pattern; the class is not sourced for PR.
8. **School renames:** only `dex.org.name` was changed; the 2024 geo_unit names were kept. Broadview's CCD name differs from the Gazetteer name.
9. **map_bbox exclusions:** left NULL for 385 coded units in 32 countries with outdated or structural sources and for 4 units with known bad geometry. 150 index codes have no matching dex.org row.
10. **colleges_us:129367:** the medium point fix overrides the NCES coordinate.
11. **Found while validating, not changed:** in both DBs there is a person with `person_id = 'fec:'` (empty FEC id) that holds 7 House candidacies for 2024. It is a junk catch-all record.
12. **Not fixed:** marriott:PENBT (still at 0,0, low confidence with no value) and the territory state label_pt/has_geom (needs geometry).

## Disk
The staged world ADM1 dir is 87 MB, the staged files are 13 MB, and `staging/corrections-20261101/tmp/` holds a 55 MB PMTiles build input. That tmp file is safe to move aside later. Nothing was deleted except two scratch DB clones (`udx_verify_tmp_20261101`, `udx_sizecmp_tmp_20261101`) that I created for the replay and size checks.
