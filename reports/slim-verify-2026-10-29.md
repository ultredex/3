# Ultredex: slim schema and company-data check (2026-10-29)

Everything here is local: Postgres on port 5544 and files under /workspace/ultredex. I did not touch Neon or Cloudflare, did not deploy or push anything, and spent nothing. The source DBs (`ultredex_t2`, `v3src`) were not changed. I used only free public sources, cached under `cache/`.

## 1. Schema slimming (`migrations/0002_slim.sql`)

**Result: the `dex` schema went from 169.7 MB to 59.3 MB (−110.4 MB, −65%), with every view returning exactly the same output.**

How I measured it: I loaded `ultredex_t3` fresh with `tools/run_load_test.sh`, made a copy called `ultredex_t3s`, applied 0002 to it, and ran `VACUUM FULL`. A clean database (without the `v3import` staging schema) is **74.5 MB** in total: dex 59.3, pg_catalog 8.4, postgis/public 6.9, toast 1.3.

| table (MB, incl. indexes) | before | after | what changed |
|---|---:|---:|---|
| org_location | 69.77 | 1.67 | 216,779 establishment (store) points moved to a static pack; the 6,009 HQ rows stay |
| org | 51.54 | 32.62 | int2 lookups replace text keys; derived and always-null columns dropped |
| geo_unit | 10.93 | 8.80 | derived state_fips and the redundant geo_unit_key index dropped |
| org_area | 7.41 | 6.13 | role is now an enum; shares stored as int2 basis points (exact) |
| location_unit | 7.38 | 0.10 | store-point links moved into the pack |
| org_relation | 6.00 | 4.75 | relation and method are now enums; src is int2 |
| geo_geom | 5.95 | 0 | moved to a static pack |
| org_ident | 5.89 | 0.34 | derivable ipeds rows removed; cog_pid6 moved inline on org |
| image | 2.58 | 1.98 | url nulled when it equals the Commons Special:FilePath for the same file (rebuilt in `dex.image_x`) |
| org_point_pack (new) | – | 0.77 | per-org point count and bbox, so maps work without the 216k rows |
| other | ~1.2 | ~1.2 | |
| **total dex** | **169.69** | **59.30** | |

The org's remaining indexes are entity_id_key (5.3 MB), pkey (3.0 MB) and wikidata (2.4 MB).

**Columns dropped or merged on `dex.org`:**
- `kind` is now `kid int2` (→ dex.kind).
- `source_id` is now `src int2` (→ dex.source.sid).
- `level`, `gov_status` and `gov_type` merged into `cid int2` (→ dex.org_class, 227 combinations).
- `flags` is now `fs int2` (→ dex.flagset, 902 distinct sets).
- `code_scheme` is now `csch int2`.
- Dropped as derivable: `state_fips` (via dex.admin1_fips) and `updated_at`.
- The id-pattern CHECK became the trigger `dex.org_id_check`.
- `n_points` and `n_areas` are NULL when 0.

**Columns dropped or changed on other tables:**
- org_alias: the trgm index is gone (unused), `kind` is an enum, and `src` replaces the all-null source_id.
- org_location: `admin1`, `state_fips` and `source_id` replaced by `src`.
- geo_unit: `state_fips` dropped.
- org_ident: `scheme` is now `sch int2`.
- meta.v3_origin is now derived from source.v3_origin.
- B-tree fillfactor set to 100 (the data is read-mostly).

**Compatibility:** `dex.org_x` and `dex.image_x` rebuild the 0001 columns exactly. All `dex_api` and `dex_web` views were recreated with the same output.

**Proof of no quality loss:** `tools/fingerprint.sql` takes an md5 of the sorted output of every view. All **20 checks are identical** before and after (for example, v1_org has 137,078 rows and v1_alias 240,865). The store-point views were compared on their non-store rows. Both packs round-trip with 0 mismatches, and all 115,491 unit links match. `tools/refresh_profile_map_0002.sql` also gives identical fingerprints.

**Static packs** (`tools/export_cold.sh`; files are written as .new then mv; each one has a sha256 in `static/SHA256SUMS` and a row in `dex.static_pack`). 0002 refuses to drop anything unless the pack row counts match.
- `static/points/org_location-establishment-v3-20261020.tsv.gz`: 12.7 MB, 216,779 rows, every column, EWKB hex.
- `static/geo/geo_geom-v3-20261020.tsv.gz`: 1.98 MB, 7,262 rows.

**Note for Stack (I did not edit app, app-fix* or app-next):** the exporter reads several things 0002 removes:
- `dex.org.state_fips`, `kind`, `level` and similar columns → read them from `dex.org_x` instead.
- `geo_unit.state_fips` → read it via `dex.admin1_fips`.
- `org_location` store points and `geo_geom` → read them from the static packs, or keep 0002 off the exporter's DB.

## 2. Company-data check against the web

**Sources** (each correction row carries its source URL and the retrieval date 2026-10-29):
- Wikidata SPARQL for 12,299 items (P17, P159, P856, P749, P127, P1278, P5531, P576, redirects, P131 territory chain, P1771), at 6 s per batch with 429 backoff.
- GLEIF API for 836 LEIs.
- IPEDS HD2024/HD2023 (NCES) for 2,450 colleges.
- HEAD/GET checks on 10,058 websites (16 hosts at a time, 12–15 s timeout).
- The 3,051 `http://` sites were re-checked in their https:// form, because this box's egress blocks plain http. Every 404/410 was re-checked with a GET, because some servers answer 404 to HEAD only.

**Output files:**
- `fixes/companies-20261029.tsv`: id, field, old, new, source_url, retrieved, plus type, confidence and evidence.
- `fixes/companies-dups-20261029.tsv`
- `fixes/companies-parents-20261029.tsv`
- `fixes/summary-20261029.json`

**Corrections by type and confidence (11,664 rows):**

| type | high | medium | low | needs G |
|---|---:|---:|---:|---:|
| country_from_ipeds (zz → state/territory from IPEDS STABBR) | 2,363 | | | |
| country_from_zz (Wikidata P17/P159, GLEIF where available) | 853 | 2,717 | | |
| country_wrong (e.g. Starbucks ae→us, Walgreens pr→us, Lidl us→de, Delta Hotels us→ca) | 11 | 17 | | |
| country_conflict (P17 ≠ HQ country) | | | 1 | |
| website_add_scheme (meta.website → website, https:// answers) | 3,308 | | 132 (redirects off-site) | |
| website_https (http:// → https://, same host answers) | 1,381 | | | |
| website_offsite_redirect (https form lands on another domain) | | | 269 | |
| website_multi_value ("a;b" in field → first live URL) | 162 | 17 | | |
| website_dead (GET-confirmed 404/410 or DNS failure) | | 20 | 40 (deep-link 404s) | |
| parent_from_wikidata (brand with no parent; P749/P127 target is in Dex) | 45 | 18 | | |
| relation_transitive (extra parent edge that is an ancestor of the other parent) | | 89 | | |
| kind_college (IPEDS CONTROL vs Dex kind) | | | | 221 |

**Accuracy checks:**
- I compared the proposed countries with the independent `meta.country` field where it exists: **227 of 228 agree (99.6%)**. The one disagreement is Air Flamenco (pr vs "United States"), where pr follows the Dex territory convention.
- I hand-checked samples of every type. That found three systematic errors, and all three were fixed before the final build:
  - Wikidata gives P17=us for Puerto Rico, Guam and other territories. Dex codes these separately, so I ran a P131/P159 chain check, which moved 41 items to pr/gu/vi/as/mp and kept 5 existing territory codes.
  - 30 HEAD-only 404s were false; they are now GET-confirmed.
  - Off-site redirects (e.g. kanairlines.com → safestreetsdc.com) are now low confidence and not applied.
- Medium means a single strong source (P17 alone, or P159 alone). High means two sources agree (P17 + HQ, or + GLEIF) or the source is official (IPEDS).

**Measured on a local copy (`ultredex_t3v`, made from `ultredex_t3s`)**, applying high and medium only:
- 5,961 country changes, 4,874 website changes, 63 parent edges added, 89 transitive edges removed.
- **country = zz: 6,552 → 619.** What's left: 578 companies, 39 brands and 2 nonprofits. Wikidata has no usable P17/P159 for them, or the two disagree (104 conflicts are listed in the summary).
- Starbucks is now us.
- Rows with no website: 129,890 → 126,588.
- dex size: 59.33 → 59.48 MB.

**Duplicates (121 groups, see `fixes/companies-dups-20261029.tsv`):**
- 75 are distinct Wikidata items (different description or place).
- 28 are distinct IPEDS campuses (different cities).
- 11 mix IPEDS and Wikidata rows with no P1771 link. They are probably different schools with the same name, e.g. Western Technical College in El Paso vs La Crosse WI.
- **5 have the same name in the same city in IPEDS** (Larry's Barber College in Chicago, Trend Barber College in Houston, Tulsa Welding School in Jacksonville, Southern Careers Institute in San Antonio, Interactive College of Technology in Houston). These are separate UNITIDs, so most likely real separate campuses or programs.
- **2 are possible duplicate Wikidata items** (Paranair Q21097908 / Q58533086; Pacific College of Health and Science).
- I found 0 same-entity duplicates (a Wikidata P1771 pointing at an IPEDS row that is also in Dex).

**Parents (see `fixes/companies-parents-20261029.tsv`):**
- Of 403 brands with no parent: 63 now have a parent that is in Dex, 36 have several candidates, 257 have a parent that isn't in Dex, and 47 have none in Wikidata.
- Of 93 orgs with several parents: 89 are transitive, e.g. NTT Docomo USA → NTT plus NTT Docomo, or Airtel Tanzania → Bharti plus Airtel Africa. 2 match Wikidata's direct parent and 2 are unresolved.

**Other findings:**
- Wikidata marks 3,210 items as dissolved (P576). I have not acted on this.
- 43 store points have a state_fips that disagrees with their county_geoid.
- SEC was skipped because its API wants a contact email in the User-Agent.

## 3. Geo folder size (measured only; I did not change any of Geo's files)

`geo/` is 17 GB:
- raw: 7.4 GB (keep)
- build: 7.7 GB
  - pkl intermediates: 6.0 GB, including the ca_cd_raw v1–v4 at about 445 MB each
  - superseded_mojibake: 994 MB
  - superseded_cd292: 236 MB
  - tmp: 693 MB
- tools: 307 MB
- published layers: about 884 MB, including a 146 MB .venv

Ways to shrink it without losing anything, all for G or Geo to decide:
1. Delete the build intermediates, superseded dirs and tmp, which can all be rebuilt from raw: about 7.7 GB.
2. Publish with brotli or zstd instead of gzip.
   - The CA CSD geojson goes from 22.3 MB as gzip to 13.6 MB as brotli (−39%).
   - The cousub index.json goes from 2.14 MB as gzip to 1.52 MB as brotli.
3. index.csv duplicates index.json (40 MB raw), and the per-state copies duplicate the national indexes. Keep one of each.
4. The 81.5 MB of simplified tiers and the 306 MB of pmtiles cover the same geometries. Choose one delivery path per zoom level.

Coordinates are already about 5 decimals, so rounding gains little.

## 4. Open questions for G
1. **College kind:** IPEDS CONTROL says public → institution, private nonprofit → nonprofit, for-profit → company. Should I apply the 221 `kind_college` rows?
2. **Territories:** should PR, GU, VI, AS and MP stay as their own country codes (current Dex convention, which I kept) or become us?
3. **Applying fixes to the source:** should I apply the 11,001 high and medium rows to the real data, and should the medium ones need a second source first?
4. **Websites:** should the 269 off-site redirects and 132 off-site meta websites be reviewed by hand or dropped? And should deep-link 404s be replaced with the site root?
5. **Planned columns:** lei, name_local, valid_from/valid_to and precision are always null. Should they stay for the planned features or be dropped (they cost little)?
6. **0002 adoption:** Stack's exporter has to switch to `dex.org_x` and the packs before 0002 can go to any real DB.
7. **Geo cleanup:** OK to delete geo/build intermediates (about 7.7 GB) and switch to brotli?
8. **Bad store points:** what should happen to the 43 store points whose state and county disagree?
