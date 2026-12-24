# US school districts check, Nov 1, 2026

Local only (box Postgres `ultredex_main` on port 5544, read-only SELECT/COPY). Neon was not touched. Nothing in the DB or any app snapshot was changed; everything below is a proposal.

## Short version

- **Ultredex matches the official Census 2024 school district list exactly.** All 13,305 Ultredex districts (unified 10,872, elementary 1,952, secondary 481) are in the Census 2024 Gazetteer (built from TIGER/Line 2024) with the **same GEOID, same name, same state and same type**. There are no wrong names, no mojibake, no double or edge spaces, no wrong states, no wrong types, no GEOID mismatches and no duplicate ids.
- **One real district is missing:** Puerto Rico Department of Education (`7200030`, unified). It is in Census 2024 and 2026 and is Open in NCES CCD 2024-25. High confidence. (v3 never loaded it either; Ultredex codes PR as country US, subdivision us-pr.)
- The other 20 Census 2024 rows missing from Ultredex are the "School District Not Defined" placeholders (GEOID `xx99997`, mostly water). They are not real districts and correctly left out. No action.
- **The newer Census 2026 list (released Sep 8, 2026) has moved on.** If Ultredex refreshes to the 2026 vintage: 39 districts are gone (closed or merged), 13 new ones appear, 26 were renamed and 103 changed type (mostly Maine 62 and Vermont 30, from unified to elementary). These are all medium or low confidence, because Ultredex is deliberately on the 2024 boundary plan (`us-school-*-2024`) and these changes only make sense together with a 2026 boundary refresh.

## Counts

| Check | Result |
|---|---|
| Ultredex school districts | 13,305 (unified 10,872 · elementary 1,952 · secondary 481) |
| Census 2024 Gazetteer rows | 13,326 (unified 10,893 · elementary 1,952 · secondary 481) |
| GEOID matches with Census 2024 | 13,305 / 13,305 (100%) |
| Name exact match with Census 2024 | 13,305 / 13,305 |
| State (admin1) match | 13,305 / 13,305 |
| Type match | 13,305 / 13,305 |
| entity_id LEAID = geo_unit GEOID | 13,305 / 13,305 |
| Mojibake / double spaces / edge spaces (org name and geo_unit name) | 0 / 0 / 0 |
| Duplicate GEOIDs | 0 |
| Missing vs Census 2024 | 21 = 20 "Not Defined" placeholders + 1 real (PR DOE) |
| Extra vs Census 2024 | 0 |
| Found in NCES CCD 2024-25 | 13,179 (Open 13,150 · Closed 14 · Inactive 12 · Changed boundary/agency 3) |
| Not in CCD 2024-25 | 126, all Census-only areas (64 grade-split pieces like "(9-12)", plus military bases, Maine unorganized territories, Illinois/Kentucky split pieces, interstate districts). Normal, not errors |
| CCD state vs Census state | 0 differences |
| Census 2026 vintage: gone / new / renamed / type changed | 39 / 13 / 26 / 103 |

## Proposed corrections (review/school-district-corrections-2026-11-01.csv, 182 rows)

| Field | High | Medium | Low | What it is |
|---|---|---|---|---|
| existence: add | 1 | 13 | 0 | High: PR DOE (Census 2024). Medium: 13 new in Census 2026 |
| existence: retire (valid_to) | 0 | 35 | 4 | Gone from Census 2026. Medium when CCD agrees (Closed/Inactive/Changed/absent) or a successor district appears in the same state in 2026. Low (4) when only Census says so: Healy KS `2007080`, Edmore ND `3805950`, Albion OK `4002580`, Big Stone City SD `4606960` |
| kind | 0 | 103 | 0 | Census 2026 type differs; 2024 type equals Ultredex |
| name | 0 | 26 | 0 | Renamed in Census 2026 (CCD 2024-25 agrees in nearly all) |
| admin1 | 0 | 0 | 0 | |
| geoid | 0 | 0 | 0 | |

Notes on the 2026 changes:
- Changes that look like mergers or splits (a district leaves and a successor appears in the same state; CCD status agrees where shown, but the pairing is inferred, not stated in the files): St Anne CCSD 256 + CHSD 302 → St. Anne Unit District 24 (IL); Henry Hudson Regional absorbed Atlantic Highlands and Highlands (NJ); Bremen, Damariscotta, Great Salt Bay, Newcastle → RSU 48 (ME, CCD "Future"); Exeter-Milligan + Friend → Exeter-Milligan-Friend (NE); Mountain View ID split into Grangeville 246 and Clearwater Valley 245; Litchfield + Regional 06 → Regional School District 20 (CT); Livingston Manor + Roscoe → Rockland CSD (NY).
- Renames include CT "Regional High School District NN" → "Regional School District NN" (8), Louisiana "X City School District" → "City of X School District" (3), New Hampshire co-op names (5), Kokomo, Tri-Central, New Palestine (IN), Iowa capitalisation (CAL, Colo-NESCO, WACO).
- Maine and Vermont type change: Census now files many K-12 or PK-12 towns that have no high school of their own (e.g. Veazie ME, PK-12 in CCD) as elementary in the 2026 vintage. Official, but a policy shift rather than an error, so medium.
- 8 of the "gone" rows are also absent from CCD 2024-25: Walnut Grove Elementary AZ `0409030`, Greenville OK `4013380`, Terral OK `4029760`, Fort Jackson SC `4500005`, Beaufort MCAS SC `4500006`, Beaufort County within Beaufort MCAS SC `4545013`, Richland 2 within Fort Jackson SC `4545079`, and Arlington Community Schools in Lakeland (9-12) TN `4747002`. Several are military-base areas; the reason Census dropped them is not stated in the files.

## Not errors (information)

- **Same name, different district:** 58 groups (within one state) share an identical official name, e.g. two "Harmony Grove School District" in Arkansas. They have different GEOIDs and areas, so they are not duplicates. The geo_unit names already carry a county tag ("Harmony Grove School District (Dallas)"), and 132 org names differ from their geo_unit names only by that tag. The Census Gazetteer has no tag, so the org names are official. Showing the county next to the name in the UI would help users tell them apart (UX choice, not a correction). Lists: work/schools-check/same-name-groups.csv, work/schools-check/org-vs-unit-name-diffs.csv.
- **CCD names use a different style** ("Bangor Public Schools" in CCD vs "Bangor" in Census, upper-case in ND/NE/OK/NY). Ultredex follows the Census/TIGER names, which match the boundaries, so no CCD-style renames are proposed.
- **Snapshot:** app-fix21/public/current.json points at udx045. Its packs hold only about 500 `school:` ids and none of the national names, so school names come from the DB (checked above) and there was nothing separate to fix in the snapshot.

## Needs G's OK

1. Add Puerto Rico Department of Education (`school:7200030`, school_unified, us-pr) with a Census 2024 unit: one new org + one geo_unit + one org_area (a Neon write once finalized). Its boundary is all of Puerto Rico (TIGER `tl_2024_72_unsd`).
2. Whether to move schools to the Census 2026 vintage. If yes, apply the 181 medium/low rows together with new 2026 boundaries (PMTiles). Retired districts should get valid_to and stay in the 2024 plan rather than being deleted. If no, keep 2024 as it is; it is internally consistent and correct.

## Method

1. Exported all 13,305 rows (org + kind + linked geo_unit) from local `ultredex_main` to work/schools-check/udx_schools.csv (read-only COPY).
2. Downloaded the Census Gazetteer school district files (unified, elementary, secondary, plus sdadm for reference) for 2024, 2025 and 2026, and the NCES CCD LEA directory for 2023-24 and 2024-25. All files are valid UTF-8; the 3 non-ASCII names (La Cañada, Española, Peñasco) are correct in both Census and Ultredex.
3. tools/schools-check/compare.py (standard library only, under 100 MB RAM) joins on GEOID = NCES LEAID and compares existence, name (exact, then whitespace/case), state, type, mojibake and duplicates against 2024. It then compares against 2026 for vintage drift and uses CCD 2024-25 status and names as a second source. Output: the corrections CSV and work/schools-check/summary.json.

## Sources (all downloaded Nov 1, 2026, about 12:11 AM ET; SHA-256 in raw/schools/SHA256SUMS)

- Census 2024 Gazetteer, school districts (from TIGER/Line 2024, file date Aug 21, 2024): https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2024_Gazetteer/2024_Gaz_{unsd,elsd,scsd,sdadm}_national.zip
- Census 2025 Gazetteer (Sep 8, 2025): https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2025_Gazetteer/2025_Gaz_{unsd,elsd,scsd,sdadm}_national.zip
- Census 2026 Gazetteer (latest, Sep 8, 2026): https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2026_Gazetteer/2026_Gaz_{unsd,elsd,scsd,sdadm}_national.zip
- NCES CCD LEA directory 2024-25 (preliminary, NCES 2025046; public domain/CC0): https://nces.ed.gov/ccd/Data/zip/ccd_lea_029_2425_w_1a_073025.zip
- NCES CCD LEA directory 2023-24: https://nces.ed.gov/ccd/Data/zip/ccd_lea_029_2324_w_1a_073124.zip
- Stored under /workspace/ultredex/raw/schools/{gaz2024,gaz2025,gaz2026,ccd}/ (about 45 MB including the CCD .sas7bdat copies inside the zips).

No blockers: every source downloaded on the first try. The TIGER/Line shapefiles themselves were not downloaded, because the Gazetteer is the official TIGER-derived GEOID/name/type list and is enough for this check.
