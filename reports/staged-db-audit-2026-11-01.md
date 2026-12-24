# Staged DB audit — udx_staged_20261101 (2026-11-01)

Scope: local Postgres on the box only. Compared read-only against `ultredex_main`. Neon, `udx045`, `ultredex_main` and `udx_staged_20261101` were **not modified**. Size cuts were tested on a new scratch copy `udx_slimtest_20261101` (made with `createdb -T udx_staged_20261101`; left in place, safe to drop later).
Proposed fixes: `review/staged-db-audit-fixes-2026-11-01.csv` (263 rows: 194 high, 57 medium, 12 low; 38 need G). Nothing was applied.
Work files: `work/staged-db-audit-20261101/`. New raw data: `raw/geonames-2026-11-01/cities1000.{zip,txt}` + SHA256SUMS (free download, download.geonames.org).

## 1. Integrity

### Row counts (staged − main)
change +667, geo_unit +97, org +23, org_area +1, person −45, person_role +19, redirect +46, source +8. All other tables are unchanged. This matches reports/staged-corrections-2026-11-01.md.

### FKs, orphans and merges: clean
- All FK constraints are validated, so there are 0 broken FKs.
- 46 redirects: 0 missing targets, 0 old ids still live, 0 chains.
- Merged ids appear nowhere in person_ident, change.subject or org.meta.
- 0 people without a role.
- 222 people have no ident. All are `cand:` ids and pre-existing (231 in main).
- Name sanity check on the 46 merges: 10 differ in last name. 9 are FEC misspellings merged into bioguide records (e.g. Alderholt→Aderholt). 1 is a hyphenation variant (Laird Fetzer Hamblin ↔ Fetzer-Hamblin). All 10 pairs share a state. None look wrong.

### Duplicate natural keys
- 0 duplicates for: org wikidata_q, iso_3166_2, (csch, code), person wikidata, postal code, org_ident, or alias equal to name.
- 4 same-name person pairs (Dan Sullivan, David Torres, Jeff Gorman, Robert Williams). Each pair is in different states, so they are likely different people. Left as is.
- Duplicate candidacies exist only on the junk person `fec:` (pid 431, role_ids 1054–1056, 1058–1059). This is already G item 11.
- geo_unit (plan, admin1, name) duplicates exist only for cousub (1,529) and place (11). These are legitimate and unchanged from main.
- Same-name subdivisions within a country: 9 pairs, up from 7. The two new ones are TW Chiayi (city/county) and TW Hsinchu (city/county). See H02.

### Null and required fields
- **Regression:** the 12 new Senate special/runoff candidacies (role_id 7568–7579) and their 12 `dex.change` rows have source_id NULL. The count of change rows with no source in the batch went from 0 to 12. All 324 Senate candidacies already lacked source_id (pre-existing). No dex.source row exists for the cited `senate_photos_manifest.csv`. Fix: A03, medium.
- `person_role.status` now mixes office-term values (current/former) with the new candidacy values (special/runoff). This is already G item 2.
- n_points ≠ pack n for 98 orgs. Not a bug: these are exactly the 98 orgs that have both a pack and an HQ, and n_points counts the HQ.
- Null bboxes for geo_unit county/state/CD went from 5 to 0, which is an improvement.

### Text
- 0 U+FFFD, 0 C1 controls.
- 2 mojibake hits, both in change.before. These are the logged old names of the fixed ipeds:430935 and 449135, which is expected.
- 1 double space remains: intermunicipal:fr-200071116 (A04, medium).

### Bboxes
- 0 inverted, 0 out of range.
- The 3 geo_unit rows unwrapped below −180 (AK state 02, county 02016, CD 0200) follow the convention. So do fj-n, fj-e, ki-p and ru-chu.
- **Inconsistency:** `dex.org.map_bbox` for state:02 and county:02016 still spans about 359°, while their geo_unit bboxes were fixed. The exporter already overrides map_bbox with the geo bbox for state and county (export_snapshot.py l.879–881), so the app is unaffected. Fixes A01/A02, high.
- 68 org map_bboxes and 66 pack bboxes span more than 180°. All are global brands, so this is legitimate. McDonald's ymin is −79.86, caused by the bad points below.

### Points in the DB (dex.org_location, 6,120 HQ points)
- US: 0 outside their state or county bbox, 0 at (0,0).
- Non-US: 73 fall outside every ADM1 bbox of their country. Nearly all are explainable: overseas territories, the Budapest gap in the HU ADM1 set, Iraqi Kurdistan, Crimea, Vojvodina.
- Real error: **B&H Airlines** (Q794959) sits in Egypt (29.70, 30.92). The upstream Wikidata P159 coordinate qualifier is wrong. Fix E01, medium: use the Sarajevo coordinate from Q11194 P625.
- Questionable country codes, left for review with no change proposed: Hong Kong Airways (gb); Celtel (cd), Interxion (de) and Enreach (dk), which all have Amsterdam HQs; Intelsat (lu) at McLean VA; Viasat (no) at a coarse 15,61.

### Staged points pack (216,779 rows; sha256 matches the static_pack row)
- US: 0 points outside their state or county bbox, 0 unknown counties.
- **3 admin1/state_fips mismatches remain** (seven_eleven:us-37393 RI→MA, ihg:OMAAD IA→NE, bjs:0320 VT→NH). The review CSV rated them low, so they were skipped. But county_geoid, address and point all agree on the proposed state, and bjs:0320 is now internally inconsistent because its address was already corrected to NH. Fixes B-*: proposed upgrade to medium, needs G.
- marriott:PENBT is still at (0,0). No sourced value.
- Non-US: 357 points outside every ADM1 bbox of their country (same count in the main pack). Checked against GeoNames cities1000 using the city named in each address:
  - 199 lat/lon swaps: 197 BR McDonald's, plus mcdonalds:ec-SMR-DC-001 and mcdonalds:eg-Chillout-Ismailia.
  - 4 sign errors: es-1610 Leganés lon, au-8556 Caboolture lat, and one BR row each for lat and lon.
  - Of these 203: 188 high (corrected point within 15 km of the named city), 15 medium (15–30 km). Fixes C-*.
  - 31 Marriott Taiwan hotels are coded `cn`. The address says TW and GeoNames says TW. Fix D-*: medium, **needs G** (policy).
  - 2 McDonald's in Bertrange and Foetz are coded `de` but are in Luxembourg → `lu`, high.
  - ihg:PLSGC (Grace Bay, postcode TKCA 1ZZ) is coded `bs` → `tc`, high.
  - 11 rows have no sourced correction: es-2000, fr-9005, gt-118, gt-122, my-277, br-QCL, br-GSC, br-SES, br-JND, br-PAK, and marriott:PENBT. Listed as F-*, low, with no value proposed. They need a geocode or a retract.
  - Not errors: Maldives and Seychelles islands outside atoll bboxes, Budapest (94), Vojvodina (7).

### Territory county-equivalents
The 91 new territory county-equivalents (PR 78, AS 5, MP 4, VI 3, GU 1) exist only as geo_unit rows. They have no dex.org row and no org_area, so there are no county profile pages. All 3,144 state counties do have them. H01, **G decision**.

### Spot checks of applied corrections: 21/21 pass
1. colleges_us:241739 → 72/72127 (IPEDS HD2024)
2. colleges_us:243188 → 72141 (HD2024)
3. sams_club:6225 → 72/72097 (national_county2020)
4. circle_k:us-2703419 → CD 0405 (Census geocoder, ACS2025 / 119th CD)
5. church:tec-east-tennessee → 47093 (Census geocoder)
6. church:tec-puerto-rico → 72127 (Census geocoder)
7. Guayanilla 72059: name and bbox (2024 Gazetteer, TIGER)
8–10. CDs 2405, 2707, 3404: names match cb_2024_us_cd119_20m
11–13. IR-02, IR-29, SC-25 (iso-codes 4.18.0)
14. No '#' in any person name
15. Nouri H4PA16093 (FEC API raw)
16. Warnock GA 2022 runoff (senate manifest)
17–18. ipeds 190071 and 486567 addresses (HD2024)
19–21. School renames 1905970, 1808040, 3307115 (2026 Gazetteer UNSD)

### Shipping note
The `dex.static_pack` row for the establishment pack points into `staging/corrections-20261101/files/`. Copy the file into `static/points/` and update the path when the DB is promoted (G05).

## 2. Size

Staged DB: 93,836,991 bytes. ultredex_main: 98,096,831 bytes (not compacted).

Largest tables (bytes incl. indexes and TOAST):

| Table | Size |
|---|---|
| org | 34.6M |
| geo_unit | 9.26M |
| postal_code | 7.73M |
| public.spatial_ref_sys | 7.28M |
| org_area | 6.42M |
| change | 4.87M |
| org_relation | 4.64M |
| image | 2.27M |

dex indexes total 28.0 MB. No exact duplicate indexes. Never-scanned indexes: org_location_geom (GiST, 254 KB), person_name_trgm, and two unique indexes that are kept for integrity.

**Geometry in Postgres: points only, no polygons.** geo_unit.label_pt has 3,631 points (105 KB), org_location.geom has 6,120 points (177 KB), person_location.geom is empty. Bboxes are box2d. This meets the "no geometry" rule for shapes, but PostGIS stays a dependency.

Always-empty columns (20): country.fh_edition, fh_status; dataset.sha256; geo_plan.admin1, tiles_url; image.sha256; org_alias.lang, src; org_location.name; org_relation.ownership_pct; person.flags, valid_from, valid_to, wikidata_q; person_role.incumbent_challenge, website; topic.isic, naics, ntee, wikidata_q. Of these, 9 are referenced by dex_api/dex_web views or the exporter. NULL columns cost about 0 bytes.

Constant-value columns (e.g. geo_unit.country is all 'us', 198 KB; org_topic.method, 132 KB) and derivable labels in org.meta (carnegie_basic_label 226 KB, sector_label 225 KB) are small. Not proposed, because they would need exporter changes.

### Tested on udx_slimtest_20261101 (each step VACUUM FULL)

| Step | DB bytes | Δ |
|---|---|---|
| baseline (compacted copy) | 93,648,575 | – |
| drop org_location_geom GiST | 93,394,623 | −253,952 |
| spatial_ref_sys keep only 4326 | 86,251,199 | −7,143,424 |
| drop reference-free empty cols (geo_plan.tiles_url, topic.isic/naics/ntee) | 86,251,199 | 0 |
| postal_code.bbox → 4×int4 (view rebuilt; output md5 identical) | 84,883,135 | −1,368,064 |

The first three steps together save −7.40 MB (−7.9%) with no speed cost. The postal step would bring the total to −8.77 MB (−9.4%), but it is **not recommended**: a point lookup is unchanged (≈0.014 ms), but a full-US read through dex_api.v1_postal_code went from 32 to 42 ms. Speed comes first.

The spatial_ref_sys trim is lost on dump/restore, because CREATE EXTENSION re-creates the table. On Neon it would have to be done after load, which is a Neon write → G.

## 3. Decisions for G
Carry-over from the staged report (12): CT county end date, special/runoff statuses, 35 medium person merges, Nouri redirect, Wikidata Q conflicts (Q26180/Q26273/Q25396/Q25528), PS-GZA, PR DOE modelling, school renames, map_bbox exclusions, colleges_us:129367, junk `fec:` person pid 431, marriott:PENBT and territory label_pt.

New from this audit:
1. cn→tw for 31 Taiwan Marriott points (D-*).
2. 91 territory county-equivalents without org rows (H01).
3. Upgrade the 3 low-rated admin1/state_fips fixes to medium (B-*).
4. Disambiguate same-name subdivisions (H02).
5. Trim spatial_ref_sys on Neon after load (G01).
6. Whether to drop the 20 empty columns, given that 9 need view/exporter edits and the saving is ≈0 (G03).
7. Whether to move the 4.87 MB change log out to files.
8. Whether keeping PostGIS for points and box2d is acceptable, or whether to switch to plain lon/lat floats.
