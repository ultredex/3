# Institution point locations: correctness check (2026-11-01)

This was a read-only check run on the box only. Neon was not touched, and nothing in `ultredex_main`, the static packs or the udx045 snapshot was changed. Everything below is a proposal.
- Corrections: `review/institution-location-corrections-2026-11-01.csv` (3,103 rows; columns id, field, current, proposed, source, confidence, note).
- Scratch: `work/instloc-20261101/` (prep.py, gen.py, exports) and a scratch PostGIS DB `udx_loccheck_20261101` on the local 5544 cluster (1.3 GB, safe to drop). New raw files are Census Geocoder responses in `raw/census-geocoder-2026-11-01/`.

## What was checked
| Source | Rows | Notes |
|---|---:|---|
| Static points pack `static/points/org_location-establishment-main-20261029.tsv.gz` | 216,779 (115,954 country `us`) | establishment_at points; 5,731 are IPEDS colleges (`colleges_us:<unitid>`), the rest are chain stores and hotels |
| `ultredex_main.dex.org_location` (hq_in) | 6,120 (996 US) | city-level Wikidata P159 HQ points |
| Churches `r2s-copy/churches_all.csv` (snapshot-only source) | 365 (292 with a point) | |
| Snapshot `app-fix21/public/snap/udx045` (`p/*.json` inline points and `pts/*.json` delta packs) | 212,925 points for 3,402 orgs | |
| Raw IPEDS `cache/ipeds/HD2024.csv` | 6,072 | LATITUDE, LONGITUD, COUNTYCD, CNGDSTCD, ZIP, STABBR |

Boundaries: full-resolution Census TIGER/Line 2024 already on the box, nothing re-downloaded. These are `tl_2024_us_state` and `tl_2024_us_county` (3,235 county equivalents, territories included), all 56 `tl_2024_<ss>_cd119` (119th Congress, including the 5 territory delegate districts) and `tl_2024_us_zcta520` (33,791 ZCTAs). The only downloads were Census Geocoder lookups for 214 suspicious addresses (free public API). Territories (PR, GU, VI, AS, MP) are treated as country US, each with its own state FIPS. Alaska's Aleutians are handled because the test is plain point-in-polygon on TIGER, which stores longitudes in the −180..180 range; no bbox math was used.

## Headline results
- **IPEDS colleges are clean.** All 5,731 pack college points are identical to HD2024 LATITUDE/LONGITUD (0 m). HD2024 COUNTYCD matches the TIGER county at every point, and HD2024 CNGDSTCD matches TIGER CD119 at every point, so HD2024 already uses the 119th plan. No college has a null, (0,0), swapped or out-of-range point. 341 HD2024 institutions are not in Ultredex at all; that is a coverage gap, not a location error.
- **Snapshot is faithful to its sources.** Every one of the 212,925 udx045 points equals a pack, HQ or church point at 5 dp, and point counts per org match exactly (3,402 of 3,402). This means the bad source points below are **published** in udx045: ShopRite in the Atlantic, Wawa in the mid-Atlantic and Marriott at (0,0).
- **States: 99.96% right.** 115,952 of 115,954 US pack points fall inside a US state or territory. 44 have an admin1/state_fips that disagrees with the point; in 40 of those the address agrees with the point, so the stored code is the error (e.g. 7 West Lebanon NH stores coded VT, 4 Delmar DE stores coded MD, 2 Omaha NE stores coded IA). 26 rows have no admin1 at all (23 PR, 2 VI, 1 GU).
- **Counties: 7 wrong, 414 missing.** The 414 missing are 388 territory points plus the 26 with no admin1. The 7 wrong are mostly Virginia independent cities (e.g. Lexington city 51678 coded as Rockbridge 51163) plus a Hy-Vee in Prairie Village, KS coded to MO.
- **Congressional districts: 1,019 wrong, 461 missing.** All 1,019 wrong districts sit within 633 m of the stated district (145 within 25 m, 527 within 25–100 m, 347 beyond 100 m). The v3 assignment evidently used simplified district shapes. The 461 missing are 388 territory points (delegate districts 7298/6698/7898/6098/6998), 26 no-admin1 rows and 47 coastal points that the simplified shapes missed.
- **Bad coordinates: 16 point moves proposed (6 high, 10 medium).** These include ShopRite Pearl River NY at lon −71.01 (a typo for −74.01, in the Atlantic), Wawa Media PA at (−45.4, 36.0), Piggly Wiggly Slidell LA placed 543 km away in Texas, a Home Depot in Gainesville TX 49 km off and a Circle K in Phoenix 12 km off. Separately, 1 null-island row (Marriott PENBT, Malaysia) is flagged with no proposal.
- **Duplicates:** 96 groups (193 rows) share an exact point but have different addresses; 65 of those groups (131 rows) are US. 49 of the US groups share the street number (same building, legitimate). 16 have different street numbers and are flagged low.
- **Missing coordinates:** 0 in the pack, 0 in HQ and 0 in HD2024. Churches have 73 without a point: 44 provinces, 15 regions and 2 denominations (all abstract), plus 12 dioceses (10 Episcopal dioceses outside the US with no office address in the source, TEC Europe in Paris, and the RC Diocese of St Thomas VI with only a PO box).

## ZIP vs ZCTA (US pack points with an address ZIP: 115,219)
6,823 points (5.9%) are not inside the ZCTA of their own ZIP. That is normal for ZIP vs ZCTA (5,278 are within 500 m and 457 ZIPs are not ZCTAs at all, e.g. PO box or unique ZIPs), so these were not flagged. The rest:
- 569 at 0.5–2 km and 318 at 2–5 km: not flagged.
- 201 at more than 5 km. These, plus 11 address-state mismatches and the 2 outside-US rows (214 addresses), went to the Census Geocoder batch, with a retry without ZIP for non-matches. 157 matched. Results:
  - Geocoder within 1 km of our point but a different ZIP: the address ZIP is the typo, so 120 ZIP fixes are proposed (109 medium where the geocoder ZIP equals the point's ZCTA, 11 low). Examples: Lowe's Greensboro NC `89434`→`27410`, Grocery Outlet Santa Clara `94560`→`95051`, Starbucks Marina del Rey `92092`→`90292`. 4 address-state fixes are also proposed (BJ's South Attleboro RI→MA, BJ's Portsmouth ME→NH, BJ's West Lebanon VT→NH, Aldi Covington FL→LA).
  - Geocoder more than 5 km away with the same house number, city and ZIP: the point is wrong, giving the 16 point moves above (high = Exact match; medium = Non_Exact, or a college where NCES's own point is being overridden).
  - 61 are left as low FLAG ONLY rows (no geocoder match, or a candidate rejected: wrong street direction, wrong city, ambiguous route). Examples: Grocery Outlet 934 "New City, OR, 54321" at a point in NY; Home Depot Yulee FL and Austin TX points 117–184 km off with no match.
- 8 addresses carry a 9-digit ZIP with no hyphen (e.g. `981882923`); 8 high format-only fixes.

## Corrections file: counts by type and confidence
| Category | High | Medium | Low | Notes |
|---|---:|---:|---:|---|
| Point moved (lon,lat) | 6 | 10 | – | Census Geocoder |
| Fields following a moved point (admin1/state/county/CD) | 8 | 14 | – | |
| admin1 wrong | 32 | 8 | 4 | TIGER state at point |
| state_fips wrong | 32 | 8 | 4 | |
| admin1 missing (territories, no-admin1 rows) | 26 | – | – | |
| state_fips missing | 414 | – | – | |
| county_geoid wrong | – | 2 | 5 | |
| county_geoid missing | 414 | – | – | |
| CD119 wrong (`units` us-cd-119) | 368 | 510 | 140 | high ≥100 m outside the stated district, medium 25–100 m, low <25 m or address-state conflict; colleges corroborated by HD2024 CNGDSTCD are always high |
| CD119 missing | 461 | – | – | |
| Address ZIP / state (geocoder agrees with point) | – | 113 | 11 | |
| ZIP+4 format | 8 | – | – | |
| College address (479974 → College Navigator Corona CA address; point already in Corona) | – | 1 | – | |
| HQ county missing (dex.org_location) | – | 120 | 2 | city-level HQ points |
| HQ CD missing/wrong | – | – | 139 | city-centroid points, so districts are only approximate |
| Church county missing | – | 89 | 13 | place-centroid geocodes |
| Church CT legacy county vs 2024 planning region | – | – | 4 | keep if the app intends us-county-2020 for CT |
| FLAG ONLY (proposed blank) | – | – | 137 | null island 1, far-ZIP points 61, US duplicates 65, address-state 5, colleges 3, HQ country/point conflict 2 |
| **Total** | **1,769** | **875** | **459** | 3,103 rows |

## Notable examples
- `shoprite:737` 46 N Middletown Rd, Pearl River NY: `-71.011788,41.061731` → `-74.012889,41.061950` (high; Census Geocoder Exact; latitude already agrees, so the current longitude is a one-digit typo). Published in udx045.
- `wawa:9598` 260 W Baltimore Pike, Media PA: `-45.406712,36.000282` → `-75.392877,39.917257` (medium; Non_Exact because the "W" was dropped). Published in udx045.
- `piggly_wiggly:3303` Slidell LA: the point is in Texas (`-95.37,30.73`), so admin1 us-tx follows the bad point. Proposed `-89.739144,30.266880`, us-la, 22103 (medium).
- `marriott:PENBT` (Bertam Resort, Pulau Pinang, Malaysia) at `0,0`: flag only, published in udx045.
- `colleges_us:129367` Connecticut State Community College: HD2024 point is 14 km from 185 Main St, New Britain (the College Navigator address). Proposed geocoder point (medium).
- `colleges_us:446163` Community Christian College: HD2024 says Quartzsite AZ, but its own COUNTYCD and point are San Bernardino CA. Flag only. `colleges_us:495794`/`248660` Paul Mitchell Murfreesboro/Knoxville: the HD2024 address is a Powder Springs GA street, but STABBR, county and point are TN. Flag only.
- `telecoms_world:hq:Q5270588` Dialogic Inc. (country ca, HQ "Montreal") has a point in California, and `telecoms_world:hq:Q778126` Intelsat (lu, "Luxembourg") has a point in Washington DC. Flag only.
- State-code errors are clustered at border towns: West Lebanon NH (7 coded VT), Delmar DE (4 coded MD), Beloit WI (3 coded IL), Claymont DE (3 coded PA), Omaha NE (2 coded IA), Seekonk MA (2 coded RI), Tappan NY (2 coded NJ), Ontario OR (2 coded ID), plus single cases (e.g. Bristol TN coded VA, Laughlin NV coded AZ, Washington DC coded MD). In these rows county_geoid generally already matches the point; only admin1/state_fips are wrong.

## Not issues
- No swapped lat/lon and no out-of-range values anywhere in the pack. The 3 FM/MH/PW colleges are correctly non-US (sovereign Compact states, not territories).
- The CT pack points already use 2024 planning regions; only the 4 church rows use legacy counties.

## Applying (not done)
Nothing was written. If G approves high and medium:
- Pack fields (admin1, state_fips, county_geoid, `units` us-cd-119, lon/lat, address) belong in a **new** points pack version; never edit the existing pack in place. A fresh point-in-polygon pass against TIGER 2024 CD119 during pack build would replace the 1,019 simplified-shape CD assignments wholesale.
- HQ county and district fixes go to `dex.org_location.county_geoid` and `dex.location_unit` (local first; Neon only with G's go).
- Church county fixes go into `r2s-copy/churches_all.csv` (a new copy).
- Then re-export the snapshot; 3 published points are wrong today.

## Log
- 2026-11-01 6:45 AM ET (America/New_York): check done locally and read-only. Covered 216,779 pack points (115,954 US), 6,120 HQ points, 365 churches, 212,925 udx045 points and 6,072 HD2024 rows, with 214 Census Geocoder lookups. Result: 1,769 high, 875 medium, 459 low (137 of the low rows are flag only).
