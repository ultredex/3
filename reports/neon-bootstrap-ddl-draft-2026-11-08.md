# Ultredex greenfield bootstrap DDL draft, tested locally (Nov 8, 2026, 1:20 PM ET)

All work was local. No Neon queries or writes, no Ultrevote access, live dex085 untouched (smoke 200, marker dex085), `app-fs58` untouched. GitHub still cannot see private `ultredex/ultredex` (Cursor access request from 10:55 AM ET still pending), so this draft lives outside the repo and still needs review there.

## Files
- `migrations-draft/bootstrap-greenfield-draft-2026-11-08.sql`: 25 `dex.*` tables, 7 enums, `dex.org_id_check()` trigger, `pg_trgm`. Generated from `udx_next2_20261104` schema.
- `migrations-draft/load_scratch-2026-11-08.sh`: local-only test loader (source DB to scratch DB).

## Changes vs local schema
- No PostGIS. `geo_unit.label_pt` becomes `label_lon/label_lat` integers (degrees x 1e5, same as `dex.postal_code`). `org_location.geom` becomes `lon/lat` NOT NULL integers. `geo_unit.bbox` and `org.map_bbox` become four integer columns each (`*_xmin/ymin/xmax/ymax`).
- No `elect.*`, no `dex.change`, no `*_source`/officeholder extras, no `dex.static_pack`, no postal codes (still pending G's "final" call).
- The bootstrap plan missed three FK dependencies: `dex.org_class` (226 rows), `dex.flagset` (902) and `dex.image` (12,756). They are now included because `dex.org`/`dex.person` reference them.

## Local test (scratch DB `udx_boot_scratch`, port 5544)
- DDL applied cleanly with only `plpgsql` and `pg_trgm`.
- Loaded all 25 tables with row counts matching source (e.g. org 137,149; geo_unit 153,925; person 10,793; org_relation 45,431).
- All 41 foreign keys re-validated after load (drop and re-add in one transaction), and 0 org rows violate the `org_id_check` id rule.
- Converted coordinates: 3,631 label points, 91,554 geo bboxes, 17,668 org map bboxes, 6,120 HQ points (lon -176.5 to 178.5, lat -53.2 to 70.1).
- Scratch DB total 108 MB, under Neon's 1,024 MB free branch limit with room to spare (Neon catalog already ~30 MB).

## Known gaps before any Neon write
1. Official `dex_api`/`dex_web` views still use `st_x/st_y` and `box2d`; they must be rewritten for integer coordinates in a reviewed `ultredex/ultredex` change before the app can read this schema. That is cloud-agent repo work, blocked on GitHub access.
2. The test loader floors bbox max values; a final loader should use ceil for `xmax/ymax` so boxes never shrink.
3. Sequences are created but not advanced; a real load must `setval` each sequence to its table max.
4. Person-id format vs v3 (`cand:<dex_id>` vs `cand:slug`) still open; does not block `dex.*`.
5. Neon write still needs the pre-import check (target, empty schema, quotas) and stays inside 0.05 GB egress and 2 CU-h/week.

## Update 2:20 PM ET: loader v2 (gaps 2 and 3 closed locally)
- New `migrations-draft/load_scratch-v2-2026-11-08.sh` (v1 kept unchanged): bbox mins use floor, maxes use ceil; after load it advances all 13 `dex` identity sequences to their column max (e.g. `org_nid_seq` 195,372, `geo_unit_unit_id_seq` 334,717, `person_pid_seq` 18,275).
- Tested in fresh local scratch DB `udx_boot_scratch2` (port 5544): all 25 table counts match source; 0 of 91,554 geo bboxes and 0 of 17,668 org map bboxes shrink versus source geometry; 0 inverted boxes; all 41 FKs dropped and re-added (real revalidation) without error; 109 MB.
- Remaining before any Neon write: gap 1 (rewrite `dex_api`/`dex_web` views for integer coords in the repo, blocked on GitHub access), gap 4 (person-id format), gap 5 (pre-import check and budgets). Nothing was written to Neon.

## Update 3:25 PM ET: gap 4 analyzed (no data change)

Person-id format vs v3 is documented in `reports/person-id-format-2026-11-08.md`. 8,293 of 10,793 people already use a primary scheme both v3 contracts accept (`bioguide` / `ocd-person` / `{st}-leg`). The live blocker for a future Ultrevote write is 1,694 `fec:` primary ids (not allowed by Oct 20 `usd.person` or pending 031); 805 of 806 `cand:` slugs pass 031's charset regex but do not use v3's hashed people-dir `dex_id`, and `cand:o'dea-joe` fails the charset. No remint (still held). Still no Neon write. Remaining before any Neon write: gap 1 (view rewrite, blocked on GitHub access) and gap 5 (pre-import check and budgets).
