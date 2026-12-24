# Ultredex Neon final payload (local build, Nov 9 2026, ~12:30 AM ET)

Local only. No Neon connection, no Ultrevote access, no repo edits. Source DB `udx_next2_20261104` unchanged (no citations deleted there).

## Result
- Final scratch DB `udx_final_20261109` (port 5544): 36 `dex` tables, 42 views, 73 indexes, 3 functions, 1 trigger, extensions `pg_trgm` + `plpgsql` only, no PostGIS, no `public` relations.
- **Size on disk: 108 MB** (dex tables 100 MB) vs the 134 MB draft (`udx_boot_scratch3`), -19%. A clean restore of the dump measures 112 MB (dex 103 MB).
- **Dump:** `migrations-draft/final/udx_final_20261109.dump` (custom format, zstd:19) **9.0 MB**. A gzip-9 fallback `udx_final_20261109.gz9.dump` is 11.6 MB, for clients without zstd. SHA-256 values are in `final/SHA256SUMS`.
- **Rows:** 741,284 (draft 742,324). The manifest is `final/manifest-final-2026-11-09.tsv` (count + order-independent md5 per table, same format as `preflight/postflight-hash.sql`).
- **Estimated Neon storage:** about 105 MB of data on top of Neon's empty-DB baseline, about 10% of the 1,024 MB free branch limit. Loading is ingress, under 10 MB uploaded. Postflight output is under 5 KB of egress. A local restore takes about 3 s, so it should take a few minutes at 0.25 CU at most, well under 0.1 CU-h. These figures are estimates.

## What was trimmed (payload only, `final/trim-2026-11-09.sql`)
| Item | Rows removed | Why |
|---|---|---|
| `source` | 829 (1,712 -> 883) | Referenced by nothing in the payload: refetch 153, atp 122, audit 101, govpark 100, github 72, candlist 44, mayor 39, govleague 36, nesites 28, sweep 22, other 112. The one unreferenced v3-origin source was kept for Ultrevote alignment. List: `final/dropped-sources.txt` |
| `source_url` | 59 | Extra URLs of those dropped sources (cascade) |
| `person` | 27 (10,793 -> 10,766) | Merged tombstones (`merged_into:` flag) with no roles, idents, images or officeholder rows. 26 already had a redirect, and 1 was added (`cand:jones-gina` -> `fec:H8TX23121`), so `redirect` went from 93 to 94. List: `final/dropped-persons.txt` |
| `person_source` | 26 | Citations of those tombstones |
| `officeholder` | 50 (7,374 -> 7,324) | Unresolved joins: 48 `no_v3_unit_floterial` (NH) and 2 `no_v3_unit_tribal` (ME). List: `final/dropped-officeholders.tsv` |
| `officeholder_source` | 50 | Citations of those rows |
| `org.meta` key `world_fix` | 20 values | Process marker only (`"20261104"`) |
| Indexes | none dropped | No exact or left-prefix duplicates were found. All btree indexes were set to fillfactor 100, then VACUUM FULL + ANALYZE. Index bloat left by the load was most of the saving (about 20 MB). |

Already absent per the rules: `elect.*`, `dex.change`, `static_pack`, staging and debug tables, PostGIS geometry (integer lon/lat x1e5).

Checked and found clean: blank or whitespace names, test/debug names (the only match is the real "Test Valley"), duplicate `(nid,sid)` / `(pid,sid)` / `(officeholder_id,sid)` source links, duplicate org_area pairs, FK orphans, and redirects pointing to missing ids.

## Validation
- FKs: all 64 dropped and re-added (real revalidation) without error. 0 `org_id_check` violations. Identity sequences are kept at the table max.
- Views: all 42 run. Against the source DB, 32 match exactly (rows + hashes). 10 differ only by the intentional drops: `v1_source`/`v3compat.source` 1,712 -> 883, `source_expand` 1,944 -> 1,115, `v3compat.source_url` 1,489 -> 778, `v1_person`/`v3compat.person` 10,793 -> 10,766, `person_source` 16,945 -> 16,919, `officeholder_source` 8,696 -> 8,646. `org_x`, `v1_org` and `v3compat.entity` have the same row counts but differ by the 20 `world_fix` meta values. `v3compat.entity_source` (491,133), `entity_image`, `unit`, `entity_geoid` and the other entity views are identical. Details: `final/compare-views.out`.
- Dump round trip: restored into a fresh DB with `pg_restore --exit-on-error -1`. The per-table hashes match the build exactly.
- Speed (local, warm): `v1_org`, `v3compat.entity`, `v1_postal_code`, `v1_profile`, `v1_profile_areas`, `v1_person_role` and `v3compat.person` lookups by id took 0.1-0.25 ms to execute. `v3compat.unit` by unit_key took 2.7 ms. The person name trigram search took 0.1 ms.

## Rebuild
`migrations-draft/final/build-final-2026-11-09.sh` runs the bootstrap DDL, loader v2, the view layer, load_extras, the trim, the dump and the manifest. The whole run takes about 30 s locally.

## Still open
1. The repo port by the cloud agent must include `final/trim-2026-11-09.sql` logic (or load this dump directly). The DDL itself is unchanged from the draft, so no schema divergence.
2. The v3compat geometry-as-text contract (WKT/box text) still needs a decision before Ultrevote reads Ultredex.
3. 1,694 `fec:` primary person ids are kept as-is for this load (per rule). They are not Ultrevote-valid yet.
4. Optional further trims not taken, to keep view output and DDL parity:
   - `org_source` repeats `org.src` as ord 1 for 137,129 rows. About 8-10 MB could be saved if `v3compat.entity_source` synthesized that row.
   - About 2.5 MB of columns no view reads, mostly officeholder provenance (`upstream_url`, `source_record_id`, ...), `person_role.website` and `redirect.reason`.
   - 4,430 v3 fair-use seal images with no file or url are kept because Ultrevote ids reference them via `v3compat.entity_image`.
5. The 50 dropped unresolved officeholders (NH floterial, ME tribal) can return once v3 has matching units.
6. Marriott staged rows are not in the payload (not finalized org records).
7. Run `preflight/neon-preflight-2026-11-08.sql` before the restore, then diff postflight against `manifest-final-2026-11-09.tsv`. The preflight's 100 MB pre-import cap applies to the empty target and is fine.
