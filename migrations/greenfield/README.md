# Greenfield path

Do not apply `migrations/0001_init.sql` through `0004_postal.sql` on an empty database. They expect PostGIS, a filled `static_pack`, and license rows `0001` does not seed. This directory is the empty-database path. Nothing here was run against Neon, and the data load is a later restore from a local dump.

## Order

The table and view definitions are the Nov 8 draft, unchanged. `final/build-final-2026-11-09.sh` applies them and then the trim:

1. `bootstrap-greenfield-draft-2026-11-08.sql` (25 `dex` tables, no PostGIS; points and boxes are integer degrees times 100,000)
2. `load_scratch-v2-2026-11-08.sh` (floor on bbox mins, ceil on bbox maxes, sequences set to the loaded max)
3. `viewwork/view-layer-draft-2026-11-08.sql` (42 views) and `viewwork/load_extras.sh`
4. `final/trim-2026-11-09.sql`
5. Before any restore: `preflight/neon-preflight-2026-11-08.sql` on the empty target
6. After load: `preflight/postflight-hash.sql`, diffed against `final/manifest-final-2026-11-09.tsv`

No `elect.*` tables and no `dex.change` rows. `pg_trgm` and `plpgsql` only.

## Trim (payload only)

`final/trim-2026-11-09.sql` is the trim that was measured locally. It does not change table or view definitions.

| Item | Rows removed | Why |
|---|---|---|
| `source` | 829 (1,712 to 883) | Referenced by nothing in the payload (refetch, atp, audit, govpark, github, candlist, mayor, govleague, nesites, sweep, and similar). The one unreferenced v3-origin source is kept. |
| `source_url` | 59 | Extra URLs of those sources |
| `person` | 27 (10,793 to 10,766) | Merged tombstones (`merged_into:` flag) with no roles, idents, images, or officeholder rows. `redirect` grows by the one missing target (`cand:jones-gina` to `fec:H8TX23121`), 93 to 94. |
| `person_source` | 26 | Citations of those tombstones |
| `officeholder` | 50 (7,374 to 7,324) | Unresolved joins: 48 `no_v3_unit_floterial` (NH) and 2 `no_v3_unit_tribal` (ME) |
| `officeholder_source` | 50 | Citations of those rows |
| `org.meta` key `world_fix` | 20 values | Process marker only |

Indexes were not dropped. Btree indexes are set to fillfactor 100, then the database is vacuumed full. That index compact is most of the size change (about 20 MB).

`fec:` primary person ids stay (1,694). They are not Ultrevote-valid yet; dropping them would change the measured payload.

## Size against the 134 MB draft

Measured on the local scratch database `udx_final_20261109` (not remeasured here):

| | Draft | Final |
|---|---:|---:|
| On disk | 134 MB | **108 MB** |
| `dex` tables | | 100 MB |
| Tables | 36 | 36 |
| Views | 42 | 42 |
| Rows | 742,324 | **741,284** |

A clean restore of that dump was 112 MB (dex 103 MB). The manifest lists every table's row count and order-independent md5. Sum of the counts is 741,284.
