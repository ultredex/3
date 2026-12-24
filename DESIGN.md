# Ultredex database design (draft v0.1, Oct 28 2026 ET)

Status: **local only.** The schema is `migrations/0001_init.sql`, tested on the box's local Postgres 18.6 + PostGIS 3.6. Nothing has been created on Neon or Cloudflare. Inputs are `SCHEMA-INVENTORY.md`, `docs/v3/ULTREDEX-READ-INTERFACE.md` (the v1 contract) and `ULTREDEX-PLAN-SEED.md` (both on branch `docs/account-split`).

## 0. Scope (from G)
- Dex: institutions and organizations worldwide (companies with parents, subsidiaries and brands; US and foreign governments; institutions; locations). Geo: plan-versioned boundaries. A Topic filter with tags on Dex. A default geo.
- A people directory: all US federal election candidates, with name, photo, website and links to offices and districts.
- **No votes, no results, no seating charts, no analytics, no charts.** A profile is listing info plus **one map of the entity's points and areas**.
- Global from day one. Mirror v3 conventions where they exist.

## 1. Principles
1. **Public IDs are forever.** `entity_id` keeps every v3 form (`nation:us`, `state:{FIPS}`, `county:{GEOID}`, `muni:place:{GEOID}`, `school:<LEAID>`, `wikidata:Q<n>`, `usd:<uuid>`, plus the foreign `municipality:fr-…`, `subdivision:de-by`, …) and adds `lei:<LEI>` for companies with no Wikidata item. Renames and merges go to `dex.redirect`.
2. **int4 keys internally** (`nid`, `pid`, `unit_id`, `loc_id`), as in the v3 Size layout. Text IDs appear once per table.
3. **Country is mandatory and lowercase ISO 3166-1** on every org, unit and point (`zz` = not yet sourced, which is visible and countable). **US territories (PR, GU, VI, AS, MP, UM) are country `us`** and keep the territory as the subdivision: `admin1` `us-pr`, `us-gu`, `us-vi`, `us-as`, `us-mp`, `us-um` (state FIPS 72, 66, 78, 60, 69, 74 via `state_fips` / `dex.admin1_fips`; UM subdivisions keep `um-NN` in `iso_3166_2`). `dex.country` (from `seed/country.csv`) keeps the territory rows with `sovereign_iso2 = 'us'` for the world map and roll-ups, but no org, unit or point uses them (G, Oct 29 2026; `tools/load_v3.sql`, `tools/territory_us.sql`). Other territories with their own ISO code (hk, gl …) use that code, rolled up by `sovereign_iso2`. `admin1` is ISO 3166-2 (`us-ny`, `fr-idf`) for every country.
4. **Every row has a `source_id`. Every change is dated** (`valid_from`/`valid_to` on the fact, `dex.change` holds the dated, sourced log with before/after). Nothing is deleted: rows get retracted or closed (`valid_to`).
5. **Store once, derive the rest.** No duplicate ID columns, no state/county link table per point, no `'{}'` meta. Kind-derived topic tags are implicit.
6. **Snapshots, not live SQL.** Neon is the authoring store. The app and Ultrevote read static, hashed snapshots, as v3 does today with `SNAPSHOT_ONLY=1`.

## 2. Schemas
- `dex`: private tables (below).
- `dex_api`: **the Ultrevote v1 contract**, views only, with names and columns exactly as in `ULTREDEX-READ-INTERFACE.md` §4: `v1_dataset`, `v1_country`, `v1_node`, `v1_org`, `v1_org_relation`, `v1_org_location`, `v1_org_geoid`, `v1_alias`, `v1_image`, `v1_source`. No person or election views.
- `dex_web`: Ultredex-app-only views (`v1_person`, `v1_person_role`, `v1_profile`, `v1_profile_points`, `v1_profile_areas`). People stay **out of** the v3 contract.

## 3. Tables (lean, global)
| Group | Table | What it holds |
|---|---|---|
| Provenance | `license`, `source`, `dataset`, `change`, `redirect` | normalised licence ids (cc0, cc-by-sa-4.0, pd, fair-use …); a source per row; the published snapshot versions; a dated change log; id redirects |
| Reference | `country` (ISO 3166-1 incl. historic 3166-3 + `xk`, `zz`), `kind`, `id_scheme` | kinds and id schemes are rows, so adding a foreign government type or a new registry needs no migration |
| Geo | `geo_unit_type`, `geo_plan`, `geo_unit`, `geo_geom` | **plan = versioned boundary set** (`us-cd-118`, `us-cd-119`, `us-county-2024`, `fr-commune-2025`, …) with `congress`, `valid_from`/`valid_to`, `is_current` (one current per type, country and admin1), `tiles_url`. Units are keyed (plan, unit_key = GEOID or native code) with `label_pt` and `bbox` for cheap map framing. `geo_geom` holds only simplified LOD 0–3 polygons; full-resolution shapes stay in static tiles |
| Dex | `org` | one row per institution, government, company or brand: `entity_id`, kind, name, `country`, `admin1`, `state_fips`, primary `parent_nid` (acyclic), `wikidata_q` int4, `iso_3166_2`, native `code_scheme`/`code`, `website`, `thumb_image_id`, `description`, `valid_from`/`valid_to`, `flags`, `meta` (null when empty), `source_id`, and the **profile-map summary** (`n_points`, `n_areas`, `map_bbox`) |
| | `org_ident` | secondary ids only (`cog_pid6`, `ipeds`, `ein`, `cik`, `opencorporates`, `geonames`, extra LEIs …). Unique (scheme, value) gives a global lookup |
| | `org_alias` | names: abbr, alt, historic, local-language |
| | `org_relation` | extra parents and memberships: parent_org, owned_by, subsidiary_of (with `ownership_pct`), brand_of, member_of, parent, in_county, county_seat (child = seat municipality/town, parent = county; migration 0005, udx127), predecessor, consolidated_with, operates. Dated and sourced |
| | `org_topic` | tags that are not implied by kind (e.g. `company/airline`). A `topic` row holds an optional ISIC, NAICS or NTEE code and a Wikidata Q |
| Points | `org_location` | HQ, establishment, office, mailing and seat points. Keeps v3 `location_key`. Has `country`, `admin1`, `county_geoid` and `state_fips` inline (state and county never change), `retrieved_at`, `retracted` and source (`precision`, `valid_from`/`valid_to` dropped in 0003 until filled) |
| | `location_unit` | only **plan-versioned** district links of a point (US House 118/119, state legislature …) |
| Areas | `org_area` | org ↔ geo unit, by role: v3 relations kept verbatim (primary, coextensive, consolidated_city_county, …) plus jurisdiction, service_area, seat_district, contains, part_of. Shares are kept |
| People | `person`, `person_ident`, `person_role`, `person_location` | person (name parts, country, wikidata, website, thumbnail). IDs: fec_cand (many per person), bioguide, ocd_person, wikidata. `person_role` holds candidacy, office_term and affiliation with office, `org_nid` (e.g. `us-house`), `unit_id` (district **in the plan of that cycle**), state, party label, cycle, FEC status and I/C/O **as filed**. **No vote counts, percentages, outcomes or ranks.** `person_location` holds campaign or district office points for the map |
| Images | `image` | one table for org and person thumbnails: url, Commons file, normalised `license_id` + `license_raw`, attribution, source_url, sha256, `public` (fair-use is never public or exported), `is_trademark` |
| Config | `setting` | `default_geo` = `{"entity_id":"nation:us","plan":"us-state-2024"}` |

## 4. Topics and tags
v3's topic is the election office, so it is not reusable. Ultredex topics form a tree `dex.topic(slug, parent, label, isic, naics, ntee, wikidata_q)`. Level 1 is the kind family (government, institution, company, other). Level 2 is the kind (e.g. `government/municipality`). Below that come curated tags (`company/airline`, `institution/higher-education`, …). Each org implicitly carries its kind topic. Extra tags go in `org_topic`. Loaded today: 617 topics (4 families, 34 kinds and ~579 tags from v3 `instance_of`) and 8,834 extra tags. The taxonomy source is an **open decision** (ISIC rev.5 is global and free; NAICS is US only; NTEE is for US nonprofits; or a curated list from G).

## 5. Profile map (points + areas), cheap per profile
- `org.n_points`, `org.n_areas` and `org.map_bbox` are precomputed (`tools/refresh_profile_map.sql`), so a listing or profile header frames the map without touching points.
- Points: `dex_web.v1_profile_points` is served by the `org_location_nid` index (the 34,979 Starbucks points take 46 ms locally). For the app they are pre-baked into shards (§6).
- Areas: `dex_web.v1_profile_areas` returns (plan, unit_key, role, bbox). The shape comes from a static per-plan topojson bundle, so a profile fetches only the bundles it needs.
- People: areas come from `person_role.unit_id` (the district of each candidacy, in that cycle's plan). Points come from `person_location`.

## 6. Snapshot / shard format (build-time export; Workers Free static assets)
Limits checked Oct 28 2026 (developers.cloudflare.com/workers/platform/limits): **20,000 files per Worker version and 25 MiB per file** on Free. Static-asset requests are free and unlimited. The layout below uses about 1,000 files.
```
snap/<dataset_version>/manifest.json        version, built_at, sha256 per file, row counts, verified_lists
snap/<v>/search/<family>.<sha8>.json        listing pack (like v3 /packs/inst): [id, name, kind, country, admin1, topic_ids, thumb?, n_points>0, n_areas>0]
snap/<v>/topics.<sha8>.json                 topic tree
snap/<v>/p/<hh>.<sha8>.json                 profile shard, hh = first 2 hex of sha1(id) -> 256 shards, ~800 profiles each (orgs + people)
snap/<v>/pts/<hash(id)>.<sha8>.json         point file for profiles with > 200 points (43 orgs > 500 today; 7-Eleven 54,073)
snap/<v>/geo/<plan>/<state|admin1>.<sha8>.topo.json   simplified polygons per plan per state or admin1 (keeps file count low)
snap/<v>/v1/*.ndjson.gz                     dex_api v1 views for Ultrevote's pinned import (transport option 3)
```
Profile record (no votes):
```json
{"id":"wikidata:Q37158","type":"org","kind":"brand","name":"Starbucks","country":"us","admin1":"us-wa",
 "website":"https://…","thumb":{"url":"…","license":"cc-by-sa-4.0","attribution":"…"},
 "parent":{"id":"wikidata:Q…","name":"…"},"relations":[{"id":"…","rel":"brand_of","from":"…","to":null}],
 "topics":["company/brand"],"ids":{"wikidata":"Q37158","lei":"…"},"valid_from":null,"valid_to":null,
 "sources":["…"],
 "map":{"bbox":[-159.46,-41.46,153.43,67.28],"n_points":34979,"points_ref":"pts/3fa1….json",
        "points":[],"areas":[{"plan":"us-county-2024","key":"53033","role":"hq_in"}]}}
```
Points of 200 or fewer are inlined as `[[lon,lat,"label"],…]` at 5 decimals. Larger sets go in `pts/` files as columnar, delta-encoded int arrays (lon×1e5, lat×1e5, optional name index). Person records use `"type":"person"` and `"roles":[{"role":"candidacy","office":"us_house","plan":"us-cd-119","key":"3612","cycle":2026,"party":"DEM","status":"C"}]`. There is no vote field anywhere.

## 7. Measured load test (local, from the Oct 20 v3 dump)
All rows of v3's Dex and Geo tables fit. See `reports/load-test-2026-10-28.md`.

| Table | Rows | Size (heap+idx) |
|---|---|---|
| org_location | 222,788 | 70 MB |
| org | 137,078 | 52 MB |
| geo_unit | 65,998 | 11 MB |
| org_area | 58,663 | 7.6 MB |
| location_unit | 116,365 | 7.6 MB |
| org_relation | 42,522 | 6.1 MB |
| geo_geom | 7,262 | 6.1 MB |
| org_ident | 57,338 | 6.0 MB |
| image | 11,780 | 2.6 MB |
| org_topic / org_alias / small tables | 8,834 / 3,377 / … | ~2 MB |
| **total `dex`** | | **170 MB** (v3's same tables measured 204 MB locally and 205 MB on Neon) |

Brand store points (211,767 rows, about 48 MB of heap) dominate. Without points and location_unit the whole Dex+Geo is **93 MB**.

## 8. Size budget vs Neon Free
Budget is **0.5 GB** as the brief asks. The plan seed records Neon Free as 1 GB per project (checked Oct 28), so 0.5 GB is the conservative line. All rows below except the first are estimates.
| Item | MB |
|---|---|
| v3 Dex+Geo as loaded (measured) | 170 |
| FEC federal candidates, all cycles (~35–60k people, ~100k candidacies, ids, photos meta), est. | 20–30 |
| Phase 1 sovereign structure (~88 countries × 15–40 nodes), est. | < 2 |
| Selected companies + LEI subset (≤ 50k LEIs), est. | 10–20 |
| More geo units without polygons (cd118 full, foreign admin1/admin2 for 88 countries), est. | 10–20 |
| change log growth / headroom | 50 |
| **Total** | **~260–290 MB (≈ 52–58% of 0.5 GB)** |
Levers if needed: move brand store points out of Postgres into static `pts/` files built from the frozen CSVs (−~70 MB); keep `geo_geom` at LOD 0 only (−~3 MB); never load full GLEIF (about 2.9M records, would not fit, est.).

## 9. Load mapping decisions taken in the test (all reversible; raw v3 kept)
- Country fill: from the id (nation, territory, subdivision, province), then `state_fips` → `us` (or the territory ISO code), then the org's own `hq_in` point (1,226; marked `meta.country_inferred`). Otherwise `zz` (6,552).
- `inception` goes to `meta`, not `valid_from` (2 rows conflict with valid_to).
- Websites without `http(s)://` (3,613) stay in `meta.website` and are not promoted.
- Location `sub_entity_nid` is folded into `nid` (1,146 rows), as the Size analysis proposed.
- Point → state/county are inline columns, and only the US House link stays in `location_unit`: 349k rows become 116k.
- The 37,601 municipality and town areas get stub `geo_unit` rows (`us-place-2024`, `us-cousub-2024`, `has_geom=false`) keyed by GEOID. Their polygons come from the v3 geo git branches.
- 274 images with no entity were not loaded. Fair-use images are loaded as `public=false` and never exported (`v1_image` = 7,349 rows).

## 10. Gaps / data to collect next (free, public sources only)
1. **Candidates:** FEC bulk candidate master `cn{yy}.zip` and candidate–committee linkage `ccl{yy}.zip` per cycle (public domain, fec.gov/data/browse-data). Take ids, names, office, state, district, party, status and I/C/O only, and never the `weball`/`webl` financial or vote fields. Bioguide crosswalk: `unitedstates/congress-legislators` (CC0).
2. **Photos:** Congress bioguide photos (`unitedstates/images`, public domain) for members. Wikidata P18 → Commons with licence for the others. Leave the photo empty rather than use an unlicensed one.
3. **Candidate websites:** FEC Form 1/2 data and Wikidata P856.
4. **Companies:** GLEIF LEI Level 1 + Level 2 (parent relationships, CC0) for the selected companies. Wikidata P749/P355 (parent/subsidiary), P1056 and P452 for industry.
5. **Geo polygons:** place, cousub, sldl, sldu, school districts and **CD119** from TIGER/Line (public domain), or the existing v3 git branches. The full CD118 plan (only 67 units are loaded). Foreign admin areas: GADM is not free for commercial use, so use geoBoundaries (CC-BY) or the official national sets.
6. Industry and category tags (§4 decision). Parents for the 403 parentless located brands. Resolve the 93 multi-parent orgs.
7. A website scheme fix for 3,613 IPEDS URLs (add `https://` and verify).
8. Government websites (0 today): Wikidata P856 and the Census of Governments directory.

## 11. Open decisions for G
1. **People vs the plan seed:** the seed (Account A, Oct 28) says Ultredex "never holds election, candidate, vote or officeholder data" and that `data/dex-candidates` stays with Account A. G's own message asks for a people directory of all federal candidates. Which wins? The schema supports people but keeps them out of `dex_api`.
2. Person id scheme: `cand:` (pending in v3) vs `fec:<id>` + `bioguide:<id>`.
3. Whether candidacy `status` (FEC C/F/N/P) and incumbent/challenger as filed count as "no results" (they are filing data, not outcomes).
4. Keep the 212k brand store points in Postgres or ship them only as static files.
5. ~~Colleges~~ **Decided Nov 19 2026 (cleanup item 7, best call under RULE 1):** the 2,450 `ipeds:` orgs (1,901 company + 549 nonprofit) are kind `institution`, which owns the `ipeds:` prefix; ids are unchanged, so no redirects. See `migrations/0006_ipeds_institution.sql`. The topic tag `institution/higher-education` is not added yet.
6. ~~US territories~~ **Decided Oct 29 2026 (G):** country `us` with admin1 `us-pr` etc.; see Principle 3.
7. `us-house`/`us-senate` ids: keep them as is (v3 links) and add `chamber:us-house` aliases?
8. City-level CN/JP addresses: keep or drop until geocoded better. (`org_location.precision` was always empty and is dropped in 0003; it comes back when it is filled.)
9. Fair-use images: keep private rows or drop them.
10. Topic taxonomy source (ISIC vs NAICS vs a curated list).
11. Budget line: 0.5 GB (this draft) vs the 1 GB recorded in the plan seed.

## 12. District kinds and ids (added Oct 28 2026 ET, udx.005–udx.008; append-only)

Every boundary entity has one canonical Dex id, `{prefix}:{key}`, and the key is the Census GEOID unless noted. Outlines come from Geo's TIGER layers; an entity has a map outline only if Geo has a shape for it.

| Kind (`kind`) | Id | Key | Plan / source | Notes |
|---|---|---|---|---|
| State / territory | `state:{FIPS}` | 2-digit state FIPS | TIGER 2024 states | For example `state:42` PA, `state:11` DC, `state:72` PR. |
| County / county-equivalent | `county:{GEOID}` | 5-digit state+county GEOID | `us-county-2024` (Geo 2024 county layer) | See the county rules below. |
| U.S. House district (`us_house_district`) | `cd118:{statefp}{dd}`, `cd119:{statefp}{dd}` | 2-digit state FIPS + 2-digit district | `us-cd-118`, `us-cd-119` | Each plan is versioned explicitly. At-large is `00`, e.g. `cd119:0200`. |
| State senate district (`state_senate_district`) | `sldu:{GEOID}` | TIGER SLDU GEOID (state FIPS + 3-char district) | `us-sldu-2024` | Nebraska (unicameral) and DC are upper-chamber only. |
| State house district (`state_house_district`) | `sldl:{GEOID}` | TIGER SLDL GEOID (state FIPS + 3-char district) | `us-sldl-2024` | The NE/DC rows that TIGER and Geo carry in the lower layer are copies of their `sldu:` districts and are dropped; Geo's sldl index excludes them too. |
| Floterial district (`floterial_district`) | `floterial:{key}` | Geo's floterial key (e.g. `belknap8`) | `nh-floterial-2024` | NH House floterials overlay base `sldl:` districts and link to the ones they cover. |

### U.S. House: `cd:` alias

- `cd:{statefp}{dd}` is **not** a canonical id. It is an alias that always resolves to the current plan, `cd119:`. The manifest carries `"id_aliases": {"cd:": "cd119:"}`.
- Search, `#s=` URLs and in-profile links accept `cd:`. The app rewrites the URL to the canonical `cd119:` id, and the cd119 records list `cd:` under ids.
- When the next Congress takes office, add `cd120:` and repoint the alias. Old `cd:` URLs then follow the alias to the new plan; `cd119:` stays as it is.
- Person roles link to the plan that matches the role: 2022 candidacies and the 118th-Congress terms link to `cd118:`, while 2024 candidacies and current terms link to `cd119:`.

### Counties

- **Current county-equivalents:** all 3,235 counties in Geo's 2024 layer have a `county:{GEOID}` entry with an outline. This includes:
  - Puerto Rico municipios
  - Virginia independent cities
  - island areas
  - DC (`county:11001`)
  - consolidated city-counties
  - the five NYC boroughs
- **Gaps filled in the export layer:**
  - FIX-001 added Philadelphia County `county:42101`.
  - FIX-002 added 162 county-equivalents from TIGER names and GEOIDs; the source DB is untouched.
- **City-counties:** a city-county never duplicates an existing municipality entity. The county links to it instead:

| Link | When | Examples |
|---|---|---|
| `coextensive_with` | Land areas within 1%, or an independent city | Philadelphia, Richmond city, San Francisco; DC and Guam link to their state or territory |
| `part_of` | The city is larger than the county | NYC boroughs → New York city |
| `consolidated_with` | Otherwise, with "city ≈N% of the county's land" | Jacksonville, Indianapolis |

- **Connecticut** (FIX-004):
  - The 9 planning regions `county:09110`–`county:09190` are the current county-equivalents, with outlines, labelled "Planning region (county-equivalent)".
  - The 8 old counties `county:09001`–`county:09015` stay as historic entries: "County (historic)", no outline, listed after the regions.
  - Old counties and regions link both ways (`overlaps_planning_region` / `overlaps_historic_county`). The 19 overlap pairs come from the official Census crosswalk (`ct_cou_to_cousub_crosswalk.xlsx`).
  - The land shares shown are ≈, computed from TIGER 2024 county-subdivision ALAND.

### Not covered here yet

- **Places / municipalities** (`muni:place:{GEOID}`) wait for Geo's layer 4; no change for now.
- **PA:** the raw TIGER for PA stays as it is for now.

## 13. Slim schema and master build (added Oct 29 2026 ET; append-only)
- **0002** (`migrations/0002_slim.sql`) is the slim layout (int2 codes, store points and geometry in static packs). Contract views are unchanged (identical fingerprints).
- **0003** (`migrations/0003_drop_planned.sql`) drops the planned columns that were always empty: `org.lei`, `org.name_local`, `org_location.precision`/`valid_from`/`valid_to`, `org_relation.valid_from`/`valid_to`, `geo_plan.valid_from`/`valid_to`. The views still emit them as NULL, so the v1 contract does not change. **They come back (in a new migration) when we have data to fill them.** `org.valid_from`/`valid_to` hold data and stay. The guard in 0003 refuses to run if any of these columns has a value. It also adds `unique (parent_nid, child_nid, relation)` on `org_relation`.
- **Local master DB `ultredex_main`** (`tools/build_main.sh`): built from `ultredex_t3m` (0002), then 0003, then the high- and medium-confidence rows of `fixes/companies-20261029.tsv` (`tools/apply_corrections.sql`; a row applies only if the DB still has its old value), then `tools/territory_us.sql`. Every change is in `dex.change` (`at` = applied_at, `after.source_url`, `source_id`, `batch`), exported as `fixes/ledger-main-20261029.tsv`. Low-confidence rows and `needs_G` rows are not applied. Local only: nothing goes to Neon until G says go.
- The store-point pack used by main is `static/points/org_location-establishment-main-20261029.tsv.gz` (the v3 pack with the territory rows recoded to `us` + `us-xx`). The v3 pack is kept unchanged as the raw archive.
