# Dex data inventory (read-only), Oct 28, 2026

Checked: GitHub ge0r9b/v3 (all Dex branches and PRs) plus ge0r9b/mcdonalds-directory; Cloudflare R2 bucket v3-backups (2,952 objects, re-listed this evening with no changes since noon) and the Workers static assets; Drive ultrevote@gmail.com (1,091 items, nothing new since Oct 26); the box (/workspace, /home/box).
No Neon queries were run. DB numbers come from a local restore of the Oct 20 dump, cross-checked against the Oct 22 counts.tsv files on R2.
The item-by-item table is in `dex-inventory.tsv` (34 Dex rows and 12 people rows).

## Totals by entity type (Neon dump, Oct 20; 137,078 entities)
| Type | US | Foreign | Best copy |
|---|---:|---:|---|
| Municipalities | 19,525 | 46,720 (FR 35,971, DE 10,749) | data/inst-entities = dump; raw on data/governments |
| Townships | 18,076 | – | same |
| GB parishes / local authorities | – | 11,490 / 403 | same |
| FR submunicipal + FR/DE intermunicipal | – | 2,621 + 2,428 | same |
| Counties | 3,080 | 416 | same |
| States / territories / nations / subdivisions | 51 / 52 | 196 nations / 3,480 subdivisions | same |
| School districts | 13,305 (unified 10,872, elem 1,952, sec 481) | – | same; data-v3/geo/schools.csv |
| Special districts | 305 loaded, 39,555 in feed | – | data/governments local/<ST>.csv |
| Chambers / courts / regional authority / province / DC council | 101 / 37 / 32 / 10 / 1 | | dump |
| Companies | 4,077 | 5,933 (209 countries) | data/companies (raw), R2 dex-companies (logos and load.sql) |
| Brands | 314 | 834 | same |
| Nonprofits (incl. colleges) | 3,515 | 76 | same |
| Locations (entity_location) | 222,788 total (brand establishment_at 211,048) | global | same |
| Federal agencies / tribes | 473 / 577, not loaded | – | data/governments only |
| Canada governments | not loaded | CA municipal, indigenous, electoral units | data/inst-canada only |
| Churches | 365 (Catholic 196 dioceses, 35 provinces, 15 regions; Episcopal 106 dioceses, 9 provinces), not loaded | – | dex/churches-handoff (Oct 26); backup in R2 churches/ |
| Sports teams | NFL 32, NBA, MLB, NHL, NCAA D1 365, plus 956 logos, not loaded | some CA | R2 lead-2026-10-22/sports-logos only |

Company entities: 14,749 (wikidata-keyed 12,299 + IPEDS-keyed 2,450). Inst entities: 122,329, which matches data-v3/inst/entities.csv.

## Newest DB snapshot
R2 `handoff-2026-10-22/.../stage/db/v3_dexco-20261022.dump` (26.4 MB, uploaded Oct 24, 9:11 PM ET) holds 137,084 entities and 222,957 locations, so it is newer than the box's Oct 20 dump. A sibling, v3prod-20261022.dump, has 137,080 entities.

## Duplicates across locations
- The Oct 20 dump exists in five places: box backups/, box transfer/ (same SHA), R2 neon-2026-10-20/, the Drive handoff folder, and G's Mac.
- Churches: the repo dex/churches-handoff copy matches R2 churches/2026-10-22.
- Companies: three overlapping copies (data/companies, v3/build docs/v3/dex/companies = handoff/dex-companies = PR 209, and R2 dex-companies/). The logos, load.sql and SHA256SUMS exist only in R2.
- mcdonalds-directory/assets/locations.js duplicates data/companies locations/mcdonalds.csv.
- MLB logos are stored twice in R2 (sports-logos/mlb and mlb-logos).
- Same-name groups inside the dump: municipality 1,812, township 1,529, parish 591, company 100. Most are legitimate same-name places, but these need review.
- Seating people: box people/src06a2 (34,570 rows, Oct 18) vs data/seating people.csv (about 34,088).
- data/dex-candidates on v3/build is identical to handoff/dex-candidates (PR 222).

## People (names/counts/sources only; no vote data)
- Box /workspace/people (Oct 23), box-only:
  - FEC candidate list: 4,253 rows, 2,521 FEC IDs, 2,267 with bioguide.
  - Member terms: 2,995 terms covering 975 bioguide IDs.
  - Photo files: 8,360 coverage rows, 978 member photos.
  - Raw sources: congress-legislators (539 current, 12,231 historical), Clerk and Senate XML, FEC xlsx 2016–2024, nga_governors.json.
- Seating people: about 34k rows keyed by bp, os, fec, bioguide, kl, cid and name.
- data/inst-officeholders: persons plus House and state-legislature officeholder files. Not loaded; the dump's person and officeholder tables are empty.
- Dex candidates (v3/build): 33,215 shippable, 990 held back, 6,618 unvalidated. Not loaded; the dump has 319 candidate rows.
- Senate photos: manifest of 365 plus 327 thumbs in the repo; 343 raw photos (47.6 MB) only in R2 people/senate.
- Canada: persons_ca and the current House officeholders, on data/inst-canada.
- No people datasets in Drive.

## Notable foreign data
- France: INSEE communes, about 43k IDs.
- Germany: VG250/ARS, about 12k.
- Great Britain: ONS GSS, about 15k.
- World: 196 nations and 3,480 subdivisions.
- Canada: branch-only, not loaded.
- Global chains: McDonald's 36k, 7-Eleven 54k (JP/MX/PH), Starbucks 35k, Marriott, Hilton, IHG.
- Airlines and telecoms worldwide.
- 5,933 foreign companies across 209 countries.

## Gaps
- Not loaded into the DB: churches (and no parishes or congregations at all), special districts (39,555 in the feed vs 305 loaded), tribes, federal agencies, Canada, and sports teams.
- Companies have no source_set (14,749 rows) and no industry category. 403 of 891 brands have no parent, and 93 orgs have more than one parent. 5,731 colleges were loaded without citations.
- No IRS EO BMF or SEC bulk data was found anywhere.
- Empty in the dump: county_government, person and officeholder. Governors are not covered beyond the raw nga_governors.json.
- No individual school buildings were found (NCES CCD), only districts. Dex schools is a plan only.
- Drive has only design references (directory.numbers, database attributes.numbers, the Institution filter / GeoRegion / "Sorting out database entities" PDFs, Directory.svg), no datasets.
- The Workers static assets hold no Dex packs, only flags and member photos. Dex is served from Neon.
