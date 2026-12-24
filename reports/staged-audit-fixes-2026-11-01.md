# Staged audit fixes — udx_staged_20261101b (2026-11-01)

Scope: local Postgres on the box only (port 5544). New DB **`udx_staged_20261101b`** = `createdb -T udx_staged_20261101`, then fixes from `review/staged-db-audit-fixes-2026-11-01.csv` applied in one transaction. Neon, `ultredex_main`, `udx045` and `udx_staged_20261101` were **not modified**. The source DB is still 93,836,991 bytes and its pack sha256 still matches (`2acb8cc3…`). Nothing was pushed or deployed. No files were deleted.

Scripts and outputs: `staging/audit-fixes-20261101/`
- `common.py`, `gen.py`: verify each fix and generate the SQL plus a new pack file
- `apply.sh`: one transaction, then VACUUM FULL
- `validate.sh`: read-only checks on both DBs
- `sql/00..03`, `applied.csv`, `skipped.csv`, `validate/checks-*.txt`, `validate/checks-diff.txt`
- New points pack: `staging/audit-fixes-20261101/files/org_location-establishment-main-20261101b-staged.tsv.gz` (216,779 rows, sha256 `ca9c6d54591506cdbb751ed8d9021235d5c48d86f0d29c11f6c0de7ed90b679c`). The old staged pack is left untouched.
- Change log: 8 `dex.change` rows, batch `audit-fixes-20261101`. 3 new `dex.source` rows: GeoNames cities1000 (CC BY 4.0), Wikidata Q11194, and Ultredex internal.

## Applied: 242 of 263 (193 high, 49 medium)

Every fix was re-checked before it was applied. The current value had to match, and the proposed value was re-derived independently. Nothing was taken from the CSV on trust.

| Fix | n | Verification |
|---|---|---|
| C swap lat/lon (197 BR McDonald's + EC + EG) | 199 (184 high, 15 medium) | proposed = exact swap of current; old point outside every ADM1 bbox of its country, new point inside one; a GeoNames city named in the address, same country, ≤30 km (high ≤15 km) |
| C sign flips (es-1610 lon, au-8556 lat, 2 BR) | 4 high | same test |
| D cn→tw Taiwan Marriotts | 31 medium | address has a `TW` token; nearest GeoNames city is TW; point inside a tw ADM1 bbox. Applied per the lead's direction (Taiwan gets its own code; only US territories are coded US). The DB already has nation:tw and 22 tw subdivisions. The audit had marked this needs_g, so G can veto (see decisions). |
| D de→lu (Bertrange, Foetz), bs→tc (ihg:PLSGC) | 3 high | nearest GeoNames city is LU or TC; point inside a lu bbox; TC postcode TKCA 1ZZ |
| A01/A02 Alaska map_bbox (state:02, county:02016) | 2 high | equals the dex.geo_unit us-state-2024 / us-county-2024 bbox |
| A04 double space in intermunicipal:fr-200071116 | 1 medium | pure whitespace collapse |
| E01 B&H Airlines HQ moved from Egypt to Sarajevo (18.413056, 43.856389), plus its point map_bbox | 1 medium | Wikidata API, fetched today and saved in validate/: Q794959 P159 = Q11194, and the Q11194 P625 coordinate; the new point is inside a ba bbox |
| G02 drop unused GiST index dex.org_location_geom | 1 medium | 0 scans; no spatial predicates on org_location |

Follow-on changes:
- `dex.static_pack` now points to the new pack (path and sha256).
- `org_point_pack.bbox` was recomputed for the 2 entities whose points moved. McDonald's ymin went from −79.86 to −48.55. Au-8556 left Q37158's bbox unchanged.
- `org.map_bbox` was recomputed for those 2 entities. Before updating, I confirmed the old value equalled pack bbox ∪ HQ points.

## Skipped: 21

| Fix | n | Reason |
|---|---|---|
| F-* (es-2000, fr-9005, gt-118, gt-122, my-277, br-QCL/GSC/SES/JND/PAK, marriott:PENBT) | 11 low | no sourced value; needs a geocode or a retract |
| G04 postal bbox → ints | 1 low | not recommended (slower) |
| A03 source for 12 Senate special/runoff candidacies | 1 medium | **flag for G**: no source invented, roles 7568–7579 and their 12 change rows stay source_id NULL |
| B-* admin1/state_fips (seven_eleven:us-37393 RI→MA, ihg:OMAAD IA→NE, bjs:0320 VT→NH) | 3 medium | rated low at source; upgrade needs G |
| G01 spatial_ref_sys trim, G03 empty columns, H01 territory counties, H02 same-name subdivisions | 4 medium | G decision |
| G05 move pack into static/points/ | 1 high | promotion step only |

## Integrity (validate/checks-udx_staged_20261101b.txt; diff against the source DB in checks-diff.txt)

- **FKs and orphans:** 0 unvalidated FKs; 0 change rows with a missing source; 0 roles without a person; 0 packs without an org.
- **Duplicates:** 0 duplicates for entity_id, location_key, wikidata, ISO code or postal code. These are the same as before: 4 same-name people, 2 duplicate candidacies on the junk `fec:` person, and geo_unit name duplicates (cousub/place).
- **Bboxes:** 0 inverted. Org map_bboxes spanning more than 358°: 2 → 0.
- **DB HQ points:**
  - US: 0 outside their state or county bbox, 0 at (0,0).
  - Non-US outside their country's ADM1 bboxes: 73 → 72 (B&H fixed; the rest are the known explainable cases).
- **Pack:**
  - Non-US points outside their country's ADM1 bboxes: **357 → 120**. The remaining 120 are 109 explainable cases (hu 94 Budapest gap, rs 7, mv 7, sc 1) plus the 11 low F-rows.
  - US: 0 outside their state or county bbox. Remaining: 3 county/state mismatches (the B-* rows) and 1 point at (0,0) (PENBT).
  - The pack file's sha256 matches the static_pack row.
- **Change rows with NULL source:** still 12, all in batch corrections-20261101 (A03).

## Size

| | bytes |
|---|---|
| udx_staged_20261101 (source, not compacted) | 93,836,991 |
| udx_staged_20261101b before (fresh copy) | 93,836,991 |
| udx_staged_20261101b after (fixes + VACUUM FULL) | **93,419,199** (−417,792; compacted baseline was 93,648,575, so −229 KB net: −254 KB index, +~24 KB change and source rows) |
| new points pack | 12,623,037 (gz) |

## Open decisions for G

1. **Taiwan cn→tw (31 points):** applied per the lead's direction. Confirm, or veto (reverting means one pack file swap).
2. **A03:** do the 12 new Senate special/runoff candidacies get a source? The proposal is r2s-copy/senate_photos_manifest.csv plus senate.gov NewSenators. Note that all 324 existing Senate candidacies also have no source.
3. **B-*:** upgrade the 3 low-rated admin1/state_fips fixes. Address, county_geoid and Census PIP all agree.
4. **The 11 F-rows:** geocode them (a source is needed) or retract them.
5. Carry-over decisions:
   - G01: trim spatial_ref_sys on Neon after load (a Neon write).
   - G03: drop the 20 empty columns (9 need view/exporter edits; saving ≈0).
   - H01: 91 territory county-equivalents without org rows.
   - H02: disambiguate same-name subdivisions.
   - Moving the change log to files.
   - Whether to keep PostGIS for points.
   - The earlier 12 staged-report items (CT end date, special/runoff statuses, 35 person merges, Q conflicts, PS-GZA, PR DOE, junk `fec:` pid 431, …).
6. **At promotion (G05):** copy the new pack into static/points/ and repoint the static_pack path.
