# Ultredex Neon greenfield bootstrap plan (Nov 8, 2026, 12:25 PM ET)

Read-only local work on `udx_next2_20261104` (Postgres :5544). No Neon queries or writes this run (morning inventory at 11:21 AM ET still stands: production `neondb` empty, ~30 MB catalog). Live app and `app-fs58` were not touched. Official migrations were not replayed.

This follows `reports/neon-readiness-v3-compat-2026-11-08.md` with column-level sizes, a correction about `elect.*`, and a concrete first-load order. It is a plan, not a migration to apply.

## Correction: `elect.*` is not empty

The 11:21 AM report used `pg_stat_user_tables.n_live_tup`, which was also 0 for `dex.org` (actually 137,149 rows). Exact `count(*)` on `elect.*`:

| table | rows |
|---|---|
| elect.result | 130 |
| elect.answer | 130 |
| elect.candidate | 94 |
| elect.contest | 46 |
| elect.office | 46 |
| elect.result_total | 46 |
| elect.successor_elect | 41 |

`elect.result` has a `votes` column; all 130 rows have votes. The 46 contests are 2026 general `candidate` races. Their `source_id` values are leftover refetch/sweep ids from Nov 3–5 (for example `refetch2330-ca-governor-20261105`, `clark-enr-20261103`). Ultredex must not hold election results, and none of this schema or data may be copied to Neon. Nothing was deleted.

A wholesale dump is therefore more unsafe than the morning note said: it would carry real vote rows, not only empty `elect.*` tables.

## Why 0001–0005 still cannot bootstrap empty Neon

1. `dex.static_pack` is created by `tools/export_cold.sh`, not by any of `migrations/0001_init.sql`–`0005_relation_county_seat.sql`. 0002 then requires rows named `org_location_establishment` and `geo_geom` whose `rows` match live `dex.org_location` (`role='establishment_at'`) and `dex.geo_geom`. An empty database has no store-point rows and no exported polygons, so that check cannot pass.
2. Applying 0001 alone still publishes the pre-slim schema, including PostGIS and `dex.geo_geom` polygons.
3. 0004 inserts `dex.source` rows that reference `cc-by-4.0`, `cc-by-sa-4.0`, `pd`, `cc0-1.0`, and `unknown`. It only seeds `statcan-ol` into `dex.license`. 0001 creates the license table but inserts no seed rows, so 0004 fails on a 0001-only database.
4. 0003 and 0005 need objects 0002 would have created (`dex.org_x`, `dex.relation_t`).

Local `static_pack` already has 9 rows (store-point pack, `geo_geom` TSV, postal points index, and six postal PMTiles). Those files stay on disk; Neon should get only the metadata table, if a reviewed bootstrap includes it.

## Local size buckets (exact counts)

Database size 151 MB. Heaps by group:

| group | tables | heap | with indexes | notes |
|---|---|---|---|---|
| official lineage (created or altered by 0001–0005) | 31 | 72 MB | 117 MB | candidate Neon payload once a greenfield schema exists |
| local extras (not created by 0001–0005) | 9 | 10 MB | 16 MB | need reviewed DDL before any Neon copy |
| elect.* | 7 | 112 kB | 568 kB | never copy |

Largest official-lineage tables:

| table | rows | heap |
|---|---|---|
| dex.org | 137,149 | 31 MB |
| dex.geo_unit | 153,925 | 19 MB |
| dex.postal_code | 53,640 | 6.0 MB |
| dex.org_area | 58,664 | 3.5 MB |
| dex.person | 10,793 | 3.1 MB |
| dex.org_relation | 45,431 | 3.0 MB |
| dex.image | 12,756 | 1.7 MB |
| dex.person_role | 8,214 | 1.2 MB |
| dex.org_location | 6,120 | 856 kB |
| dex.source | 1,712 | 648 kB |

Local extras (DDL not in official migrations):

| table | rows | heap | role |
|---|---|---|---|
| dex.org_source | 187,155 | 6.6 MB | provenance |
| dex.officeholder | 7,374 | 2.3 MB | current officeholders |
| dex.person_source | 16,945 | 616 kB | provenance |
| dex.image_source | 9,572 | 344 kB | provenance |
| dex.officeholder_source | 8,696 | 312 kB | provenance |
| dex.person_alias | 344 | 48 kB | aliases |
| dex.source_url | 203 | 40 kB | source links |
| dex.source_set_member | 364 | 24 kB | source sets |
| dex.static_pack | 9 | 8 kB | exported file registry |

`dex.change` is empty (change log stays disabled). `dex.org_topic` is empty (kind-derived topics stay implicit). `dex.person_location` is empty. `dex.kind` has 34 rows; 23 are used. No hotel kind is in use; hotels remain staged elsewhere and were not imported.

An official-lineage load would land around 117 MB plus the existing ~30 MB Neon catalog, well under the 1,024 MB branch limit. Import traffic is inbound (storage and compute, little Neon egress). Still stay inside 0.05 GB egress and 2 CU-h/week; do not treat this as a go-ahead to load.

## Geometry that must not be copied as-is

Standing rule: Postgres keeps ids, names, and bboxes — not shapes.

| column | type | nonempty | bytes |
|---|---|---|---|
| dex.org_location.geom | geometry(Point,4326) | 6,120 (all `hq_in`) | 177,480 |
| dex.geo_unit.label_pt | geometry(Point,4326) | 3,631 | 105,299 |
| dex.person_location.geom | geometry(Point,4326) | 0 | 0 |
| dex.org_point_pack.bbox | box2d | 5,907 | 383,955 |
| dex.geo_unit.bbox | box2d | (column present) | — |
| dex.org.map_bbox | box2d | (column present) | — |
| dex.postal_code.bbox | box2d | (column present) | — |

Store-establishment points are already out of Postgres (only `hq_in` remains). `geo_unit.has_geom` is true for 91,461 units and false for 62,464; that flag means a polygon exists in static tiles, not in the database (`geo_geom` is already dropped locally).

`dex.postal_code` already stores `lat`/`lon` as `integer` (degrees × 1e5). HQ and label points should follow that pattern in a greenfield schema. Official `dex_api` / `dex_web` views still call `st_x(l.geom)` / `st_y(l.geom)`, and several bbox columns use `box2d`, so dropping PostGIS is an app-contract change that belongs in the ultredex/ultredex review, not an ad-hoc Neon ALTER.

## Safe first increments (after a reviewed greenfield schema)

Do not replay 0001–0005 on empty Neon. Create the post-slim schema directly, seed licenses before sources, omit `elect.*`, omit change-log rows, and skip geometry columns (or store HQ/label as integer lon/lat). Then load incrementally, skipping rows that already match:

1. Reference tables (about 88 kB heap together): `dex.license` (21, including `cc-by-4.0` and the other codes 0004 expects), `dex.country` (276), `dex.kind` (34), `dex.id_scheme` (28), `dex.geo_unit_type` (26), `dex.topic` (35), `dex.setting` (1, default geo `us-state-2024` / `nation:us`), `dex.admin1_fips` (57), `dex.dataset` (1).
2. `dex.source` (1,712).
3. Slim geo and org tables without geometry: `dex.geo_plan` (399), `dex.geo_unit` (153,925) without `label_pt`, `dex.org` (137,149) without copying `map_bbox` as geometry if the reviewed schema replaces it, then `dex.org_alias` (3,464), `dex.org_ident` (6,016), `dex.org_relation` (45,431), `dex.org_area` (58,664), `dex.org_location` (6,120) as lon/lat not `geom`, `dex.redirect` (93).
4. People: `dex.person` (10,793), `dex.person_ident` (11,158), `dex.person_role` (8,214). Person-id format questions vs v3 (`cand:<dex_id>` vs `cand:slug`) remain open and do not block Ultredex's own `dex.*` load.
5. `dex.image` (12,756) and `dex.postal_code` (53,640, already numeric lon/lat). Postal migration text still says Neon only when G calls that data final — treat step 5 as pending that call.
6. Local extras (officeholder and `*_source` tables) only after their DDL is in the reviewed bootstrap. Do not invent that schema on Neon.

v3 key-equality from this morning is unchanged and was not re-run: every Oct 20 v3 `entity_id`, `(unit_type, unit_key)`, and `entity_alias` key is present locally.

## Not done this run

- No Neon write, no compute wake, no import files generated.
- No official migration authored or applied (repo access still pending; that work goes through a cloud agent once Cursor can see https://github.com/ultredex/ultredex).
- No college re-audit, no live-site recheck, no GitHub re-request.
