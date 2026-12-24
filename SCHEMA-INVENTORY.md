# Ultrevote v3 schema inventory: Dex, Geo, topic and people (for Ultredex)

Source: the Ultrevote production dump `/workspace/backups/neon-prod-2026-10-20.dump` (taken Oct 20 2026), restored into a **local** Postgres 18.6 + PostGIS 3.6 on the box (db `v3src`, port 5544, socket /tmp). I did not run any SQL against Neon. Code and docs were read-only from `ge0r9b/v3`:
- branch `v3/build`: `docs/v3/SCHEMA.md`, `docs/v3/dex/README.md`, `docs/v3/dex/SIZE_DEX_LAYOUT.md`, `v3/db/migrations/pending/031_candidates.sql`, `docs/v3/handoff/dex-candidates/SCHEMA.md`, `v3/tests/topic-field-tag.test.ts`
- branch `docs/account-split`: `docs/v3/ULTREDEX-READ-INTERFACE.md`, `docs/v3/handoff/account-split/ULTREDEX-PLAN-SEED.md`

All of v3 lives in schema `usd` (71 tables). The row counts below are from the dump.

## 1. Dex (institutions / organizations)

| Table | Rows | Key / IDs | Notes |
|---|---|---|---|
| `entity` | 137,078 | `entity_id` text PK (public), `nid` bigint identity (internal) | 45 columns, many legacy (`v2_*`, `labels`, `owner_tenant_id`, `source_record_id`) |
| `entity_relation` | 42,522 | (parent_nid, child_nid, relation, valid_from) | relations: member_of 35,112 · parent 3,857 · parent_org 1,964 · predecessor 1,272 · in_county 291 · area 17 · consolidated_with 5 · brand_of 4 |
| `entity_location` | 222,788 | `location_id`, `location_key` unique | points (all have geom); roles: establishment_at 216,779 · hq_in 6,009; 11,912 entities have points |
| `entity_location_unit` | 348,896 | (location_id, unit_type) | point → county 116,351 / state 116,180 / ushouse 116,365 (all v2-2024) |
| `entity_geoid` | 58,663 | (entity_id, unit_layer, geoid, vintage) | entity ↔ Census unit: place 19,525 · cousub 18,076 (+4,219 coextensive, 306 also_cousub, 23 consolidated_town_city) · unsd 10,872 · county 3,072 (+42 independent city, 30 consolidated, 8 at 2020) · elsd 1,952 · scsd 481 · state 56 · federal_district_city 1 |
| `entity_image` | 12,054 | id; unique (entity_id, feed_entity_id, role) | roles seal/flag/logo; 4,574 fair-use (not public); 274 have only `feed_entity_id` (no entity) |
| `entity_alias` | 9,108 | (alias, entity_id) | external_id/ipeds 5,731 · alt 3,377 |
| `entity_unit` | 0 | | jurisdiction/seat_district/same_as (empty) |
| `entity_source` | 0 | | empty. Provenance is `source_set` (98 hashes → `source_set_member`) |
| others (`entity_succession`, `entity_history`, `entity_merge`, `entity_feed_map`, `county_government`, `body_entity`, `entity_extra`) | small/0 | | history and merge machinery; not needed for the load test |

### entity by kind
municipality 66,245 · township 18,076 · parish 11,490 · school_unified 10,872 · company 10,010 · nonprofit 3,591 · county 3,496 · subdivision 3,480 · submunicipal 2,621 · intermunicipal 2,428 · school_elementary 1,952 · brand 1,148 · school_secondary 481 · local_authority 403 · special_district 305 · nation 196 · chamber 101 · territory 52 · state 51 · court 37 · regional_authority 32 · province 10 · dc_council 1.

### ID forms in use (`entity_id` prefix → rows)
- **US government:** `muni:place:<GEOID>` 19,525 · `town:cousub:<GEOID>` 18,076 · `school:<LEAID>` 13,305 (all 7-digit NCES) · `county:<GEOID>` 3,496 · `state:<FIPS>` 51 · `special_district:` 305 · `chamber:` 100 · `court:` 37
- **Foreign government:** `municipality:<cc>-<code>` 46,720 (fr 35,971, de 10,749) · `parish:` 11,490 · `subdivision:<iso3166-2>` 3,480 · `submunicipal:` · `intermunicipal:` · `local_authority:` · `regional_authority:` · `territory:` · `province:ca-..` · `nation:<iso2>` 196
- **Organizations:** `wikidata:Q<n>` 12,299 · `ipeds:<unitid>` 2,450 · `usd:<uuid>` 0 (the form is allowed but unused)
- **Inconsistent:** `us-house` and `us-senate` have no prefix.
- Check constraint `entity_org_id_check`: org kinds must use `wikidata:Q` / `usd:<uuid>` / `ipeds:`.
- Native codes: `code_scheme`/`code`: insee_com 35,971 · ars 12,208 · gss 11,937 · insee_comd 2,105 · siren 1,263 · insee_coma 471 · insee_ctcd 95 · insee_arm 45 · insee_reg 15. Also `cog_pid6` (51,607), `iso_3166_2` (3,771) and `wikidata`.

### Country coverage
`entity.country`: null 65,997 · fr 40,232 · de 12,509 · gb 12,368 · ca 317 · us 128 · ~190 others. Null is how v3 marks US rows (via `state_fips`) and companies with no known country. `entity.country` is lowercase but `entity_location.country_code` is uppercase.

### Profile fields available today
- **name:** all rows (4 names are one character: `Y`, `3`, `N`, `R`)
- **website:** `meta.website` on 10,801 rows, companies and colleges only. 3,613 of them have no scheme (e.g. `www.alaskapacific.edu/`). No government row has a website.
- **thumbnail:** 12,054 images (seal/flag/logo, Commons file names plus licence text). 7,349 are public with a licence. 126,799 entities have no image.
- **description:** `meta.description` on 7,879 rows.
- **sources:** `source_set` hash on most rows. `entity_source` is empty.
- **validity:** `valid_from`/`valid_to` are sparse. `inception` is on companies; 2 rows have inception later than valid_to.

## 2. Geo

| Table | Rows | Notes |
|---|---|---|
| `boundary_set` | 43 | plan/vintage per unit_type. v2-2024 is current for state, county, ushouse, sldu, sldl and schools. tiger-2022-cd118 is partial (67 ushouse units). 22 Canadian sets and the tiger-2020 sets hold **0 units here** |
| `unit` | 23,835 | school_unified 10,872 · sldl 4,882 · county 3,144 · school_elementary 1,952 · sldu 1,950 · ushouse 503 · school_secondary 481 · state 51. Key (boundary_set_id, unit_key), unit_key = GEOID |
| `unit_geom` | 7,262 | LOD 0–3 MultiPolygons for **county 3,144, state 51 and ushouse 436 only** (lod0 3.2 MB). sldl, sldu, schools and cd118 have no polygons in Neon |
| `unit_type_def`, `unit_category` | small | type → category |
| `unit_crosswalk`, `zcta_unit_share`, `seat_member_unit` | | election-oriented crosswalks; not needed |
| `boundary_set_default` | | keyed by **results_year**, an election concept. Exclude it |

Place and cousub polygons (the municipalities and towns of 37,601 entities) are **not in Neon**. They live in v3 git branches (`data-v3/geo`, `data/geo-muni-national`, `data/geo-cd119-topo`, …). Foreign boundaries (DE/FR/GB/CA) are in `/workspace/countries` (5.1 GB raw) on Account A's side.

## 3. Topic
v3's "topic" field is the **election office topic** (e.g. "Senate election '24", see `topic-field-tag.test.ts`). There is **no Dex topic or tag table**. The closest things are `entity.kind`, `meta.instance_of` (airline 5,085, business 1,162, telecom, …; 5,915 companies have none) and the G model "category > parent > subsidiary or brand > location". Ultredex needs its own topic/tag model.

## 4. People
`person`, `officeholder` and `person_alias` are **empty**. `office` has 2 rows. The candidate profile build (`data/dex-candidates`, pending migration 031 that was never loaded) has 33,215 shippable profiles (34 MB). Its photos are limited to PD, US-gov or CC0. Its `races[]` include **votes**, which Ultredex must drop. The `cand:` ID scheme is still pending G.

## 5. Election data to EXCLUDE (never copied)
`result`, `result_packed`, `result_total`, `result_history`, `answer`, `answer_share`, `unit_contest_agg`, `contest`, `contest_display_slot`, `candidate` (319 results candidates), `party` (33), `congress_dr_layers` (+ bak), `precinct_rollup`, `retraction`, `stg_result_row`, `boundary_set_default`, `seat_member_unit`, `unit_crosswalk` (votes_in_split weights). The `sldl`/`sldu` units are kept as geography only.

## 6. API views
**No `dex_api` schema or views exist** in the dump or on the v3 default branch. The v1 contract is defined only on paper in `docs/v3/ULTREDEX-READ-INTERFACE.md` (branch `docs/account-split`). Ultredex migration 0001 creates the views to match it.

## 7. Dirty / issues found (v3 as-is)
1. 65,997 rows have null `country`: 58,219 US governments (US encoded only via `state_fips`), 7,778 companies/nonprofits/brands with no country (1,226 can be filled from their own `hq_in` point; 6,552 remain unknown), plus nations, subdivisions and territories whose country is only in the id.
2. Country `dd` (East Germany) and `yu` are used as current codes on historic companies. `xk` (Kosovo) is not ISO.
3. 130 duplicate company name+country groups (121 after country fill), e.g. `Balkh Airlines` ×2 (Q46994533, Q4034818), `TPG Telecom` ×2.
4. 4 one-character names.
5. Colleges are stored as `company` (1,901 ipeds) or `nonprofit`. In total, 2,450 `ipeds:` rows are company or nonprofit.
6. Addresses: 16,527 location rows repeat an address within the same entity. These are **not duplicate points**: they are city-level Chinese and Japanese addresses (e.g. 1,146 Starbucks rows share "上海市上海市, 200000" at points up to 27 km apart). There is no exact duplicate point per entity.
7. 151 points are flagged `no_unit_resolved`. 60 US points have no county geoid.
8. Brands: 403 of 891 located brands have no parent. 93 orgs have more than one parent.
9. 274 images have no `entity_id` (feed only). 4,574 are fair-use (private).
10. 3,613 websites have no URL scheme.
11. 2 companies have `inception` later than `valid_to` (e.g. `wikidata:Q7537634`).
12. `us-house` and `us-senate` ids have no prefix.
13. `boundary_set` tiger-2022-cd118 holds only 67 of 435 districts. The ushouse units in v2-2024 are labelled 2024: these are the districts used in Nov 2024, i.e. the 119th Congress (assumed; verify against TIGER CD119).
14. Point → unit links are stored three times per point (`entity_location_unit`, 349k rows, 30.5 MB on Neon), for state and county codes that never change.
