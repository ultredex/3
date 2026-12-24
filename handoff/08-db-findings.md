# Database and design findings (19 Nov 2026)

**Never touch Ultrevote Neon `summer-sunset-23406707`.** This page is about Ultredex project `cold-union-25061003` only. Source: the 18 Nov handoff Doc, sections 2 and 3.

Summary of the orchestrator's box file `db-findings.md`, written Thursday, 19 Nov 2026 (America/New_York). That file is not durable storage. This page is the copy in git. Facts are as that file states them. This pass did not re-query Neon, did not open Cloudflare, and did not download Drive zips.

The box pass was read-only: Neon project `cold-union-25061003`, GitHub `ultredex/ultredex` and `ge0r9b/v3`, and three Google Drive accounts. No SQL writes, no DDL, no branch create or delete, no pushes, no deploys. Connection strings are not copied here.

Console link named in the findings: https://console.neon.tech/app/projects/cold-union-25061003

The 8 Nov 2026 reports that said production `neondb` was empty are older than this pass. Use the counts below for the database as it was read on 19 Nov 2026.

## Neon shape

Sources named in the findings: Neon `list_branches`, `list_postgres_databases`, `describe_branch`, and `run_sql` on database `neondb` on the default branch.

Only one branch exists. There is no child branch to use as a cleanup copy.

| Field | Value |
|---|---|
| Name | `production` |
| Id | `br-sparkling-river-b445pvqb` |
| Default / primary | yes |
| Protected | no |
| Created | 28 Oct 2026, 7:41 PM ET (`2026-10-28T23:41:57Z`) |
| Updated | 18 Nov 2026, 10:19 PM ET (`2026-11-19T03:19:02Z`) |
| Logical size | 146,554,880 bytes |

One database: `neondb` (owner `neondb_owner`). Schemas: `dex` (tables), `dex_api` (views only), `dex_web` (views only), `v3compat` (views only), `public` (`pg_trgm` support functions only). No PostGIS. No `elect.*` schema. That matches the "no election schema" line in `reports/neon-final-payload-2026-11-09.md`.

`dex.dataset` has one row: `dataset_version` 0, `built_at` 29 Oct 2026 3:31 PM ET (`2026-10-29 19:31:43.690302+00`), `sha256` null, `phase` 0, `coverage_id` `local-load-test`, `verified_lists` empty. `dex.setting` has `default_geo` = `{"plan": "us-state-2024", "entity_id": "nation:us"}`. The findings say that dataset label is stale: person count is 10,766 (the 9 Nov local payload figure) and `dex.change` holds 52 `retire` rows that `admin/README.md` attributes to the 4 Nov 2026 editor work. Do not treat `coverage_id=local-load-test` or `dataset_version=0` as a description of the current contents.

`0005_change.sql` is present as that `dex.change` table. Do not apply `0001` through `0004` to this Neon project (`migrations/greenfield/README.md`).

## Table counts

Exact `count(*)`. Total for all 37 `dex` tables: **748,446** rows. The 9 Nov local payload report measured 741,284 rows in 36 tables. This Neon copy is larger (`change` exists, and several fact tables grew). Sizes are `pg_total_relation_size` at query time, not exact row-byte counts.

| Table | Rows | Size (est.) | Notes from the findings |
|---|---:|---|---|
| `org` | 138,745 | 37 MB | PK `nid`; unique `entity_id`. `name`, `country char(2)`, `kid` NOT NULL |
| `org_source` | 191,076 | 11 MB | (`nid`,`sid`,`ord`) |
| `geo_unit` | 153,925 | 23 MB | PK `unit_id`; unique (`plan_id`,`unit_key`) |
| `org_area` | 58,664 | 5.8 MB | (`nid`,`unit_id`,`role`) |
| `postal_code` | 53,640 | 5.9 MB | shapes and points are static files |
| `org_relation` | 45,438 | 4.6 MB | (`child_nid`,`parent_nid`,`relation`) |
| `person_source` | 17,060 | 1.1 MB | |
| `person_ident` | 11,158 | 1.9 MB | |
| `person` | 10,766 | 4.0 MB | unique `person_id` |
| `image` | 9,217 | 2.5 MB | |
| `org_ident` | 8,714 | 968 kB | |
| `officeholder_source` | 8,646 | 544 kB | |
| `person_role` | 8,214 | 1.4 MB | |
| `officeholder` | 7,324 | 3.0 MB | |
| `image_source` | 7,244 | 512 kB | |
| `org_location` | 6,120 | 1.7 MB | all `role=hq_in`; `lon`/`lat` int4 |
| `org_alias` | 4,777 | 512 kB | |
| `source` | 4,184 | 1.9 MB | |
| `flagset` | 902 | 216 kB | |
| `location_unit` | 874 | 104 kB | |
| `geo_plan` | 399 | 144 kB | |
| `source_set_member` | 364 | 80 kB | |
| `country` | 276 | 48 kB | |
| `org_class` | 226 | 72 kB | |
| `source_url` | 144 | 48 kB | |
| `redirect` | 94 | 48 kB | |
| `admin1_fips` | 57 | 48 kB | |
| `change` | 52 | 120 kB | all 52 actions are `retire` |
| `topic` | 35 | 48 kB | |
| `kind` | 34 | 48 kB | |
| `id_scheme` | 28 | 48 kB | |
| `geo_unit_type` | 26 | 32 kB | |
| `license` | 21 | 32 kB | |
| `dataset` | 1 | 32 kB | see above |
| `setting` | 1 | 32 kB | |
| `org_topic` | 0 | 24 kB | unused |
| `person_location` | 0 | 24 kB | unused |

Views (no stored rows): `dex.org_x`, `dex.image_x`, `dex.source_expand`; 11 `dex_api` `v1_*` views; 5 `dex_web` views; 22 `v3compat` views. `v3compat.entity_location` is documented there as only the HQ and office rows. Establishment points stay in the static snapshot pack.

Family totals from the kind counts sum to 138,745 orgs. Largest kinds: municipality 66,262, township 18,077, company 11,521, parish 11,490, school_unified 10,877. **62,928** orgs have `country='us'`. `org.country` is NOT NULL, so the Oct 2026 dump's 65,997 null countries are not this schema's problem. Kinds with 0 rows include `institution`.

## Data quality (as counted)

Foreign-key orphans checked on the relations the findings list were all 0 (`org_location.nid`, `org.parent_nid`, `org_relation` child and parent, `org_source` nid and sid, `org_area` nid and unit, `person_role` person, org, and unit, `image` nid and pid).

1. **1,901 companies and 549 nonprofits still use `ipeds:` ids**, which are not in `kind.id_prefix` for company. Total `ipeds:` orgs = 2,450, the same total as the October inventory. `kind.institution` has 0 rows. This is the `DESIGN.md` section 11 college-kind question, still open. Examples: `ipeds:101277`, `ipeds:103741`.
2. **`us-house` and `us-senate` still have no `chamber:` prefix** (2 rows).
3. **621 orgs are `country='zz'`** (579 company, 40 brand, 2 nonprofit). The country table accepts `zz`.
4. **Historic codes still stored:** `dd` = 3 and `yu` = 5, both with `historic=true` on `dex.country`, and the rows checked have `valid_to` set. `xk` = 10 with `historic=false`. Examples: `wikidata:Q1203441` Deutsche Lufthansa (DDR), `valid_to=1963-01-01`.
5. **1,065 current brands have no `parent_nid`**, of which 818 also have a non-retracted HQ. The October "403 of 891 located brands" figure used establishment points that are no longer in Postgres, so the counts are not the same measure.
6. **84 current company, brand, or nonprofit groups share `name`+`country`.** 0 duplicate `entity_id` values. October inventory had 130, then 121, groups.
7. **4,544 orgs have `valid_to`.** 52 of those also have `meta.retired_20261104`, and 0 of those 52 lack `valid_to`. 3,226 have `valid_to` without that meta key. 1,167 have `valid_from`. 0 rows have `valid_to < valid_from`. **2** rows still have `meta.inception` later than `valid_to`: `wikidata:Q7537634`, `wikidata:Q8045809`.
8. **53 `org_location` rows are retracted.** All 6,120 location rows are `hq_in`. **2** non-retracted US HQ rows have no `county_geoid`: `wikidata-p159:Q864407`, `wikidata-p159:Q598884`. 0 locations at (0, 0). 0 locations whose country is missing from `dex.country`.
9. **`dex.dataset` is the stale row above.** The findings say to refresh it only after a reviewed load, not as a hot edit on production.
10. **People ids are still not Ultrevote-valid.** 10,766 people, 0 with `valid_to`. **1,671** `person_id` values like `fec:…` (the 9 Nov report said 1,694; this copy has 23 fewer). Other identifiers: `ocd_person` 7,313, `fec_cand` 2,736, `bioguide` 979, `wikidata` 130. **46** current same-name person groups. `DESIGN.md` section 11 still asks whether candidates belong here. Do not drop people and do not add vote columns until that is decided.

Also stated:

- Four one-character names remain, including French commune `municipality:fr-80829` = `Y`. Do not bulk-rename short legitimate names.
- 10 `agency` orgs have a null `kind.id_prefix`. Their ids are already `wikidata:Q…`.
- 4 orgs have more than one `parent` or `parent_org` relation (down from 93 in the October inventory).
- Websites without a URL scheme: **0** (the October inventory's 3,613 appear fixed). 54,559 orgs have a website; 84,186 do not. Government: 32,094 have a website, 77,000 do not.
- Images: 9,217 (seal 3,380, logo 3,093, flag 1,762, photo 982). **`public=false` is 2 rows** (image ids 382 and 11780). That does not match older reports of thousands of fair-use rows. Confirm on the next snapshot export that no fair-use asset is published.
- 3 `dex.source.url` values are relative paths: `static/postal/NOTICE`, `geo/world/adm1/gbmix_20261101/world_adm1_gbmix_20261101_index.csv`, `geo/world/adm2/gbmix_20261031/world_adm2_gbmix_20261031_index.csv`.
- `org_topic` is empty. `dex.topic` has 35 rows.
- Relation counts: member_of 35,112; parent 3,857; county_seat 2,886; parent_org 1,982; predecessor 1,284; in_county 291; area 17; consolidated_with 5; brand_of 4.
- 132,678 orgs have no `org_location` row, and 5,812 have `n_points > 0` but no HQ row. The findings say that split is intended (HQ in Postgres, establishment points in the static pack). Do not load the brand points back into Postgres without a `DESIGN.md` section 11 decision.
- Mojibake in `geo_unit.name` was not re-checked.
- `reports/staged-db-audit-2026-11-01.md`: 263 proposed fixes (194 high, 57 medium, 12 low, 38 needing a decision). That report says nothing was applied. Point-level examples (Brazil McDonald's coordinates, Marriott Taiwan coded `cn`, B&H Airlines in Egypt) may live in the static pack, not in the 6,120 HQ rows.

## Cleanup (do not touch this production branch)

The findings say there is no child Neon branch. Create one only when cleanup is approved, or work on a local restore. Do not point correction scripts at `production` / `br-sparkling-river-b445pvqb`.

1. Leave production untouched. Do not apply DDL or `tools/apply_corrections.sql` there.
2. Build a scratch database from `migrations/greenfield/` or a local dump. Run `preflight/neon-preflight-2026-11-08.sql` before a restore and `preflight/postflight-hash.sql` after. Diff against `migrations/greenfield/final/manifest-final-2026-11-09.tsv`.
3. Review the 1 Nov staged audit and apply only reviewed corrections. `tools/apply_corrections.sql` is written to no-op when the old value has already changed, and to log `dex.change`.
4. On the copy, not on production: decide a kind or prefix for the 2,450 `ipeds:` colleges; document `us-house` / `us-senate`; set a prefix rule for the 10 agency rows; classify the 621 `zz` rows without inventing a country; keep `dd` and `yu` as historic or map them, and decide `xk`; review the 84 same-name groups and 4 multi-parent orgs without auto-merge; review the 1,065 parentless brands; fix the 2 inception-after-`valid_to` companies and the 2 US HQ rows missing `county_geoid`; confirm the 53 retracted airline HQs and the 4 one-character names; normalize or document the 3 relative source URLs; refresh `dex.dataset` only after the reviewed load.
5. People, topics, and brand-point storage stay product decisions (`DESIGN.md` section 11).
6. Export a snapshot from the cleaned copy. Publishing that snapshot is a separate deploy. dex-admin is not a release.

## What the findings say Ultredex should mirror

Cited there from `ge0r9b/v3` (private; last push named as 19 Nov 2026, 2:32 AM ET) and from `v2/index.html`. This pass did not re-read that repo (`gh` still 404s it).

`v3/README.md`, as quoted in the findings, says the v3 application is still a scaffold ("No application code yet"). The design to follow today is **v2**, live at https://ge0r9b.github.io/us-districts/v2/. In the checkout the findings used, `window.BUILD="202610181584"`.

Mirror: one Leaflet map plus a list; institution field and geo field; crumbs; boundary filter; 48px bars and round black buttons with a 3px white ring; spacing `--gap: 8px`, `--btn: 48px`, `--bar: 48px`, `--fs: 16px`; system-ui / Segoe UI; stone scale plus accent `#1d4ed8`; hash state; no-jump lists; icon axis at x=27 and text at x=52; states and countries called sovereign, counties and cities and towns called incorporated.

Do not copy: votes, seating charts, analytics, the election time slider, result charts, or any `elect.*` data.

`docs/v3/DECISIONS.md`, as summarized there: Neon (not Supabase) for Phase 2; Canada loads after v3.0 parity; proposed `person_id` stays bioguide / ocd-person with Wikidata as an alias. Those matter when Ultredex becomes Ultrevote's directory, not for copying charts.

## Drive (names and ids from the findings)

`ultredex@gmail.com` Drive searches returned no files.

`ultrevote@gmail.com` holds the dex145 source, which is not in git. The orchestrator (19 Nov 2026) said that zip is being moved into git next. It was not unzipped in the findings pass.

| File | Drive id | Size | Modified (ET) |
|---|---|---:|---|
| ultredex-dex145-source.zip | `17CfWYGquUPxt-MOE3R6iG90uX7Ay4kqw` | 136,823 | 18 Nov 2026, 5:50 PM |
| ultredex-dex145-qa.zip | `1f9UBB5Kwde7M-HekUcyisQVR2wWGWyF9` | 69,935,084 | 18 Nov 2026, 5:51 PM |
| Ultredex handoff — November 18, 2026 | `1AaFSofUjm-7Y62ZNUpV36oR0LfD3oLgXrRpoB43Foy0` | 13,377 | 18 Nov 2026, 7:27 PM |
| RULES | `1sMDFN3SrSaTF85SN3jUv8n7guqwatDydTg4Khy7mW8g` | 3,638 | 19 Nov 2026, 1:37 AM |

The findings also list source and QA zips for dex135 through dex144 on that Drive, plus `ultredex-recovered-lp-lpa-dex131.zip` (`1B1MMosonzwdn70AnSPSnNkgAGRlAhJ0-`). Those packs were listed, not unpacked. Folder "v3 TEAM DOCS" (`1o0eoMIxU8Smms9wIkKCklglRKYf_IfbZ`) holds TOP-RULES, ROLES, REPLICATE, LESSONS, and APP-SPEC. Contents were not fully read. TEAM is named in the RULES Doc header; this findings section lists the five files above in that folder.

`Lean official geography README.txt` (`1ZH0a5fChw-zyzOtCCVuDVdH5h9AnCWuP`) says some countries are on a publication hold (CO, PE, and others in each MANIFEST) and must not go live until the hold is lifted.

`ge0r9b@gmail.com` Drive, in the findings, had only "US Districts stable archives" and no Ultredex-named files.

## Limits of that pass

- Cloudflare was not opened. Live Worker version ids in the 18 Nov Doc were not re-checked against the API.
- The 18 Nov handoff Doc is now read in full (`handoff/02-spec.md`). Its own row counts were unknown that evening. The counts in this file are the 19 Nov read.
- Nested Drive folders and zip, tar, and dump payloads were not unpacked.
- Geo-name mojibake and the 1 Nov point-level audit were not re-queried inside `dex.org_location`.

Fixer queue from these findings: `handoff/09-db-cleanup-queue.md` (DB cleanup queue for Fixer, authored by Dater, 2026-11-19).
