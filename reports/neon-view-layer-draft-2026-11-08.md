# Neon bootstrap gap 1: view layer without PostGIS (local draft, Nov 8 2026, ~5:30 PM ET)

Local only. Nothing was written to Neon, and nothing was changed in the ultredex/ultredex repository (Cursor still cannot see it).

## Result

All 42 API-facing views now build on a database with no PostGIS. They return the same rows as the current local database `udx_next2_20261104`. That covers the 39 `dex_api` / `dex_web` / `v3compat` views plus `dex.org_x`, `dex.image_x` and `dex.source_expand`.

- Tested in the new local scratch DB `udx_boot_scratch3`, cloned from `udx_boot_scratch2`. It has 36 `dex` tables, 42 views and no PostGIS, and it is 134 MB.
- On every non-coordinate column, all 42 views give identical row counts and identical row hashes (`migrations-draft/viewwork/compare.out`).
- The seven views that carry coordinates have identical keys and row counts. The largest coordinate difference is 0.00001 degrees, which is the 1e5 integer step from floor/ceil on boxes (`viewwork/geo_delta.out`).
- After the load, all 64 `dex` foreign keys were dropped and re-added, so each one was checked again against the data.

## New finding: the 25-table bootstrap was not enough for the API

The views depend on 11 tables that the 25-table bootstrap draft left out. Each is listed with its row count:

- `officeholder` (7,374)
- `officeholder_source` (8,696)
- `org_source` (187,155)
- `person_source` (16,945)
- `image_source` (9,572)
- `location_unit` (874)
- `postal_code` (53,640)
- `source_set_member` (364)
- `source_url` (203)
- `org_topic` (0)
- `person_location` (0)

Together they add about 26 MB locally, taking the total from 108 MB to 134 MB, which is still well under Neon's free storage. `location_unit` is new to these reports. It is needed by `dex_api.v1_org_location` (`ushouse_geoid`).

## Changes in the draft (`migrations-draft/viewwork/view-layer-draft-2026-11-08.sql`)

- There are two new SQL helper functions. `dex.bbox_text(int,int,int,int)` returns the PostGIS `BOX(x y,x y)` text form. `dex.point_wkt(int,int)` returns a `POINT(x y)` text value.
- `person_location.geom` becomes integer `lon`/`lat`. `postal_code.bbox` becomes the integers `bbox_xmin`, `bbox_ymin`, `bbox_xmax` and `bbox_ymax`. All of these are degrees × 1e5.
- In `dex_api.v1_org_location`, `dex_web.v1_profile_points`, `v1_profile` and `v1_profile_areas`, and `dex_api.v1_postal_code`, the output column names and their text or number form stay the same.
- **This needs review because it changes what Ultrevote receives.** In `v3compat.entity_location.geom`, `v3compat.unit.label_point`, `v3compat.unit.bbox` and `v3compat.unit.centroid`, the values change from PostGIS geometry/box2d to WKT or box text. Ultrevote would need `ST_GeomFromText` or something equivalent when it reads them. That has to be decided before Ultredex feeds Ultrevote, and it follows the standing rule of keeping formats aligned.
- The scripts are `viewwork/transform.py` (which builds the draft from `pg_dump` of the current DB), `viewwork/load_extras.sh`, `viewwork/compare_views.sh` and `viewwork/geo_delta.py`.

## Still open before any Neon write

1. The draft has to be ported into the ultredex/ultredex migrations through a cloud coding agent. That's blocked until Cursor's GitHub App can see the repository; access was requested Nov 8 at 10:55 AM ET.
2. G needs to decide on the v3compat geometry-as-text contract described above.
3. Gap 5: the pre-import check, which covers the target, an empty schema and current quotas, within 0.05 GB egress and 2 CU-h per week.
4. Person ids: the `fec:` primary-id decision is still with G (see `person-id-format-2026-11-08.md`).
