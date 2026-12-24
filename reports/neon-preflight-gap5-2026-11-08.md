# Neon bootstrap gap 5: pre-import check (local draft, Nov 8 2026, ~6:15 PM ET)

Local only. Nothing was written to Neon. One read-only Neon API call (project details) was made; it does not wake compute.

## Target as of Nov 8, 6:15 PM ET

- Project `cold-union-25061003` ("ultredex"), org `org-sweet-morning-74307597`, AWS us-east-2, Postgres 18, free plan (`free_v3`).
- Branch logical size limit is 1,024 MB. Autoscaling is fixed at 0.25 CU, with scale-to-zero at the default timeout.
- November use so far: 162 compute seconds (about 0.01 CU-h at 0.25 CU), 1,994 bytes of data transfer, 0 bytes written.
- History retention is 6 hours.

## What the import would need

- The local scratch DB `udx_boot_scratch3` uses Postgres 18.6, matching Neon's major version. Its only extensions are `pg_trgm` and `plpgsql`, and it needs no PostGIS. It holds 36 `dex` tables, 73 indexes, 3 functions and 1 trigger (`org_id_check`). Total size is 134 MB, or 124 MB for the `dex` tables, about 13% of the branch limit.
- Loading it is inbound data, not egress. Using today's 0.6-second local hash run as a rough guide, the restore, index builds and checks should take minutes of 0.25 CU compute, well under 0.1 CU-h. That's an estimate, not a measurement. Verification output is under 5 KB of egress. Both fit the weekly budgets of 0.05 GB egress and 2 CU-h.

## New files (`migrations-draft/preflight/`)

- `neon-preflight-2026-11-08.sql` is a read-only check that stops the import on any surprise. It requires Postgres 18 and the expected database (`neondb` by default). It stops if the `dex`, `dex_api`, `dex_web` or `v3compat` schemas already exist, if any table or view is in `public`, if `pg_trgm` is unavailable, or if the database is over 100 MB. It also flags PostGIS if it's present. Local self-test: it passes on an empty database and stops on `udx_boot_scratch3` with "4 target schema(s) already exist".
- `postflight-hash.sql` is a read-only check to run after the import. For each `dex` table it reports the row count and an md5 hash of all rows that doesn't depend on row order.
- `manifest-2026-11-08.tsv` holds the expected values from `udx_boot_scratch3`: 36 tables and 742,324 rows. Two local runs gave identical output. The hashes depend on Postgres text output, so they hold on Postgres 18 only.

## Still open before any Neon write

1. The schema and views have to be ported into ultredex/ultredex migrations through a cloud coding agent. That's blocked until Cursor's GitHub App can see the repository.
2. G needs to decide whether v3compat will send geometry as text.
3. G needs to decide on the `fec:` person primary ids.

With gap 5 done, every local bootstrap gap is closed. The rest needs repository access or G's decisions.
