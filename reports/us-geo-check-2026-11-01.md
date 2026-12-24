# US states, counties and congressional districts check, Nov 1, 2026

Local only. I read the box Postgres `ultredex_main` (port 5544) with SELECT/COPY and read the app snapshot files. Neon was not touched, and nothing in the DB or any app snapshot was changed. Everything below is a proposal.

## Short version

- **The shipped app snapshot (`app-fix21/public/snap/udx045`, the one `current.json` points at) matches Census exactly.** That covers 56 states and territories, 3,235 counties and county-equivalents, and 441 congressional districts. GEOIDs, names (including Doña Ana and the 16 Puerto Rico municipios with accents), state assignment and Census district names (at-large, delegate and resident commissioner) are all correct. There are no missing, extra, duplicate or retired units and no mojibake.
- **The local DB (`ultredex_main`, the data meant for Neon) is behind the snapshot:**
  1. 91 territory county-equivalents are missing from `us-county-2024`: 78 Puerto Rico municipios, 5 American Samoa, 1 Guam, 4 Northern Mariana Islands and 3 US Virgin Islands. The DB has 3,144 (50 states + DC); Census has 3,235.
  2. 5 territory House districts are missing from `us-cd-119`: 6098 AS, 6698 GU, 6998 MP, 7298 PR and 7898 VI. As a result, the 5 current territory delegates and the resident commissioner have `person_role.unit_id = NULL`.
  3. 286 district names use codes instead of Census names, e.g. "Congressional District 07" instead of "Congressional District 7", "Congressional District 00" instead of "Congressional District (at Large)", and "Congressional District 98" instead of "Delegate District (at Large)".
  4. The Alaska bbox (state 02, Aleutians West 02016, district 0200) spans -179.1 to +179.8, i.e. 359° of longitude, because it is not handled across the 180th meridian.
  5. The 5 territory state units (60, 66, 69, 72, 78) have no bbox, no label point and `has_geom=false`.
  6. The 8 old Connecticut counties are still open-ended orgs (`valid_to` NULL). Census replaced them with 9 planning regions in 2022.
- **Mid-decade redistricting:** Census lists 9 states with new districts for the 2026 elections: AL, CA, FL, LA, NC, OH, TN, TX and UT. Missouri stays on its 2022/2024 map after the Supreme Court order of Sep 23, 2026. District counts did not change in any state (435 + 6 non-voting). Ultredex only has `us-cd-119`, which is still correct for the members serving until Jan 3, 2027. A `us-cd-120` plan is needed for the Nov 3, 2026 election results and the next Congress. **Caution:** the 2026 Gazetteer and TIGER2026 still carry Missouri's blocked map, so don't load Missouri from them.
- **County lists:** the 2024, 2025 and 2026 Census county lists are identical (3,222 rows each; same GEOIDs, names and ANSI codes). The only county change in the 2020s is Connecticut (Census county-changes page). Earlier changes are reflected correctly in both the DB and the snapshot: Chugach 02063 and Copper River 02066 are present and Valdez-Cordova 02261 is absent; Kusilvak 02158 is present and Wade Hampton 02270 is absent; Oglala Lakota 46102 is present and Shannon 46113 is absent; Bedford city 51515 is absent.

## Data used (source of truth)

| Layer | What ships to users | DB (to Neon) |
|---|---|---|
| States/territories | snapshot `geo-index.501575c8.json` states (56) + `geo/us-state-2024/us.*.json.gz` | `dex.geo_unit` plan `us-state-2024` (56) + `dex.org` state:/territory: (51 + 5) |
| Counties | snapshot `geo-index.501575c8.counties.json` (3,235) + `geo/us-county-2024/*.json.gz` (3,235 features) | plan `us-county-2024` (3,144); `us-county-2020` (8 CT legacy, not current); 3,080 `county:` orgs |
| Congressional districts | snapshot `geo/us-cd-119/*.json.gz` (441 features, 56 files) | plan `us-cd-119` (436), `us-cd-118` (67, partial, not current) |

I checked both sides. Problems exist only in the DB, so the DB needs the fixes before any Neon write. The snapshot can be used as the model, since it is already correct.

## Official sources (raw files kept in `raw/census-check-2026-11-01/`)

- Gazetteer 2024, 2025 and 2026: counties, states, 119th CDs (2024, 2025) and 120th CDs (2026). https://www2.census.gov/geo/docs/maps-data/data/gazetteer/ (e.g. `2024_Gazetteer/2024_Gaz_counties_national.zip`, `2024_Gazetteer/2024_Gaz_119CDs_national.zip`, `2026_Gazetteer/2026_Gaz_120CDs_national.zip`)
- Census state and county code lists, 2020 (the only source here that covers the island-area county-equivalents): https://www2.census.gov/geo/docs/reference/codes2020/national_state2020.txt, https://www2.census.gov/geo/docs/reference/codes2020/national_county2020.txt
- Cartographic boundary files 20m, 2024 and 2025 (for LSAD/NAMELSAD and extents): https://www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_us_county_20m.zip, `cb_2024_us_cd119_20m.zip`, `cb_2024_us_state_20m.zip`, https://www2.census.gov/geo/tiger/GENZ2025/shp/cb_2025_us_cd119_20m.zip, `cb_2025_us_county_20m.zip`
- TIGER/Line 2024 CD119 for DC and the territories (delegate and resident commissioner districts): https://www2.census.gov/geo/tiger/TIGER2024/CD/tl_2024_{11,60,66,69,72,78}_cd119.zip. TIGER/Line 2026 CD120 for the same areas: https://www2.census.gov/geo/tiger/TIGER2026/CD/
- County changes: https://www.census.gov/programs-surveys/geography/technical-documentation/county-changes.html, `/county-changes/2020.html` (Connecticut planning regions), `/county-changes/2010.html` (Alaska 2019 Chugach/Copper River, Kusilvak, Oglala Lakota, Bedford). Connecticut Federal Register notice: https://www.federalregister.gov/documents/2022/06/06/2022-12063/change-to-county-equivalents-in-the-state-of-connecticut
- 120th Congress districts and the Missouri note: https://www.census.gov/programs-surveys/decennial-census/about/rdo/congressional-districts.html, https://www.census.gov/geographies/mapping-files/2027/dec/rdo/120-congressional-district-bef.html

## Counts checked

| Check | DB | Snapshot |
|---|---|---|
| States + territories vs Census code list (excl. UM 74) | 56/56, names and admin1 all match | 56/56, names and USPS codes match |
| `admin1_fips` (57 rows incl. us-um) | matches Census FIPS exactly | n/a |
| Counties vs Census 2024 (3,222 + 13 island areas = 3,235) | 3,144 present, **91 missing**, 0 extra, 0 name diffs, 0 wrong state, 0 parent mismatches | 3,235/3,235 (geo index and geometry files), 0 diffs |
| Retired county codes present (02261, 02270, 46113, 51515, CT 09001–09015 in the current plan) | 0 | 0 |
| County orgs (`county:<GEOID>`) | 3,080: 3,072 current Census counties + 8 old CT counties; all names exact; all linked to their unit; admin1 all correct. The 72 county-equivalents without a `county:` org (VA independent cities, consolidated city-counties, NYC boroughs, DC) are each linked to their city/state org through `org_area`, which is by design | n/a |
| CDs vs Census 119th (435 + DC + PR + 4 island delegates = 441) | 436 present, **5 missing**, 0 extra, **286 name format diffs**, 0 wrong state | 441/441, names = Census NAMELSAD |
| District counts per state (2024 / 2025 / 2026 Gazetteer) | — | unchanged in every state |
| Text quality (mojibake, double/edge spaces, non-NFC) over 3,711 DB rows and 7,023 snapshot names | 0 | 0 |
| Names with diacritics (Doña Ana + 16 PR municipios) | Doña Ana correct; PR missing | all 17 correct |
| bbox sanity (min < max, range, Census internal point inside bbox, child bbox inside state bbox, label point inside bbox) | 3,631 units checked: Alaska antimeridian (3), SF Census point outside (2, Farallones), VT at-large bbox 0.03° wider than VT state bbox (generalization, no fix proposed), territories without bbox (5) | Index bbox = geometry bbox for all; every Census internal point is inside its bbox |
| Area (DB `area_m2` vs Census ALAND+AWATER) | median ratio 1.000; 255 outside ±20% are all coastal or Great Lakes units whose area lies between land-only and land+water (shoreline-clipped geometry, not an error) | n/a |

## Proposed corrections (`review/us-geo-corrections-2026-11-01.csv`, 418 rows)

| Category | High | Medium | Low |
|---|---|---|---|
| Add missing territory county-equivalents (PR 78, AS 5, GU 1, MP 4, VI 3) | 91 | | |
| Add missing territory House districts (6098, 6698, 6998, 7298, 7898) | 5 | | |
| Link the 5 current territory members' office terms to those districts | 5 | | |
| District names → Census NAMELSAD | 286 | | |
| Alaska bbox across 180° (state, 02016, 0200) | 3 | | |
| Territory state units: bbox/label/has_geom | | 5 | |
| End date for the 8 old CT county orgs | | 8 | |
| New `us-cd-120` plan: 9 redrawn states + Missouri "keep 119 map" | | 10 | |
| SF/Farallones bbox (county + CD 0611) | | | 2 |
| Hawaii NW-islands bbox (state, 15003, CD 1502) | | | 3 |
| **Total** | **390** | **23** | **5** |

Notes:
- The 286 name rows are cosmetic in the app because the snapshot already shows the Census names. They matter for the DB and API (`dex_api`), which Neon will serve.
- For the Alaska bbox I propose the unwrapped extent that the snapshot already uses (west edge -187.65). If the bbox is also used for `&&` spatial filters on points, either keep a separate display bbox or store two boxes. That is a design choice for G.
- Territory county-level **orgs**: there are none for PR municipios or island-area districts (DB has 130 PR orgs, none of them municipios). Adding them is a scope decision, so no rows are proposed.
- UM (74) has no counties or House districts in Census Gazetteer/TIGER. Midway Islands (74300) is only in the 2020 code list; it is correctly left out of both the DB and the snapshot.
- `us-cd-118` holds only 67 units (not current); per SCHEMA-INVENTORY this is known.

## Info: what changed for 2026 (120th Congress)

Comparing the 2025 Gazetteer (119th) with the 2026 Gazetteer (120th), district land area moved by >0.5% in AL 4, CA 43, FL 19, LA 6, NC 2, OH 13, TN 7, TX 36 and UT 4 districts, plus MO 6. Missouri's change is the blocked map that Census says it will regenerate. GEOIDs and district counts are unchanged everywhere. Census lists the 9 states (not Missouri) on its congressional districts page. The 120th Congress begins Jan 3, 2027, so `us-cd-119` stays current until then.

## Needs G's OK

1. DB fixes before any Neon write: add 91 county-equivalents and 5 districts, link 5 member terms, rename 286 districts, and fix the Alaska and territory bboxes (all Neon writes once finalized).
2. Whether to close the 8 old CT county orgs (`valid_to`, proposed 2022-06-06, the Federal Register notice date) or keep them as historical regions.
3. Whether to build `us-cd-120` now (9 states from TIGER2026; Missouri = 119th map) so that 2026 election results and the next Congress map correctly, and to make it current on Jan 3, 2027.
4. Low-confidence display choices: whether bboxes should include the Farallones and the full NW Hawaiian chain.

## Method

Python scripts and intermediate files are in `work/us-geo-check/`:
- `db_units.csv` is a COPY of `dex.geo_unit` for the US plans.
- `snap_geo_features.csv` holds keys, names and bboxes computed from the snapshot GeoJSON.
- `check.py` builds the Census reference sets (`ref.json`): counties = 2024 Gazetteer + island areas from the 2020 code list; CDs = 2024 Gazetteer + CB NAMELSAD/LSAD + TIGER for the island delegates; states = 2020 code list.
- `compare.py` compares keys and names.
- `geomcheck.py` runs the bbox and area checks.
- `build_csv.py` writes the corrections CSV.

Peak memory use was under 200 MB, and CPU use was a few seconds per script.
