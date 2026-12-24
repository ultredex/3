# World first-level subdivisions (ADM1) check, Nov 1, 2026

Local only. I read the world ADM1 build (`geo/world/adm1/gbmix_20261031/`), the US and Canada indexes, and the box Postgres `ultredex_main` (port 5544, SELECT/`\copy` only). Neon was not touched. No DB, index, geometry or snapshot file was changed. Everything below is a proposal. Scratch work and the source copies are in `work/world-adm1-check-20261101/`, and the CSV is rebuilt by `build_csv.py`.

## Short version

- **The world ADM1 layer is not in the shipped app yet.** Snapshot `udx045` only ships US states and counties, so nothing below affects users today.
- **Text and bbox quality in the index is clean.** Across 3,219 units in 204 countries:
  - 0 mojibake, 0 non-NFC, 0 edge or double spaces;
  - 0 bad or 0,0 bboxes, 0 bboxes wider than 180°, 0 antimeridian-flag mismatches;
  - 0 label points outside their bbox or country;
  - 0 wrong parent country, 0 duplicate codes or ids.
  The one text defect is an invisible U+200E in `subdiv:dz-34`.
- **The DB is clean too.** All 3,480 `subdivision:` orgs:
  - carry a valid current ISO top-level code;
  - have names equal to the current iso-codes name;
  - where `wikidata_q` is set (3,373), it is the right Wikidata P300 item.
  The gaps:
  - **Taiwan's 22 subdivisions are missing**, although `nation:tw` exists;
  - 107 have no `wikidata_q` (95 can be filled, 7 of them unambiguously);
  - `map_bbox` is NULL for every subdivision.
- **Real errors in the index:**
  1. PG-WHM and PG-WPD are swapped. "Western Province" (98,122 km²) carries the Western Highlands code, and the reverse.
  2. `subdiv:ps-gza` "Gaza" is the whole Gaza Strip (365 km²), not the Gaza governorate (~70 km²).
  3. Argentina: the Buenos Aires polygon includes Entre Ríos, and AR-E has no unit.
  4. Hungary: Pest includes Budapest, and HU-BU has no unit.
  5. Niger: "Tahoua/Agadez" and "Zinder/Diffa" are merged pairs.
  6. Indonesia: ID-PA (315,905 km²) still covers the 3 Papua provinces split off in 2022, and Southwest Papua is missing.
  7. Mexico: "Mexico" and "Distrito Federal" both lost their codes (should be MX-MEX and MX-CMX).
  8. CN: a Macau unit duplicates world entity MO (HK and TW are already excluded).
  9. Kosovo is covered nowhere. Serbia's units exclude it and the country layer has no Kosovo row.
- **Outdated source countries** (gbOpen vintages older than ISO): DZ (10 new wilayas), ET, ML, ME, MZ, TZ, SL, PA, KG, KZ, TM, TT, BW, MM, MR, NA, OM, LY, KR (metro city extents) and VN (Côn Đảo split off).
- **121 units have a blank code that can be filled**, 102 of them with high confidence. Examples: PL (14), EE (11), KP (11), IR (11), KZ, LV state cities, CL, ES, CN autonomous regions, and the SC districts whose names are truncated to 10 characters.
- **About 40 outdated or misspelled names** (high), e.g.:
  - La Roja → La Rioja
  - Province 1/2 → Koshi/Madhesh
  - Caprivi → Zambezi
  - La Estrelleta → Elías Piña
  - Saigang → Sagaing
  - Guangzhou Province → Guangdong
  - "Ningxia Ningxia…"

  77 more are medium, mostly all-caps PT/PY/RO/SG names plus mixed-language BE names.
- **Real-world changes not yet in ISO 3166-2:**
  - Vietnam: 63 → 34 provincial units (Resolution 202/2025/QH15, operating since Jul 1, 2025).
  - Burkina Faso: 13 → 17 renamed regions (Jul/Aug 2025 decrees).
  - Ethiopia: SNNPR split in 2023.

  iso-codes 4.20.1 (Jan 2026) and the latest ISO OBP change found (Nov 11, 2024) still have the old units.

## Data used

| Layer | Checked |
|---|---|
| World ADM1 index `world_adm1_gbmix_20261031_index.csv` + MANIFEST | 3,219 units, 204 countries, 2,980 with ISO code |
| US states `geo/states/tiger2024/states_2024_index.csv` | 56 (all `US-xx` valid) |
| Canada `geo/canada/pt/2021cbf/ca_pt_2021cbf_index.csv` | 13 (all valid) |
| DB `dex.org` `subdivision:*` | 3,480 rows |
| Country outlines `geo/world/countries/lsib11_4` | bbox/containment, Kosovo check |
| geoBoundaries metadata `geo/raw/world/adm_meta/*_ALL_ADM1.json` | alternative newer sources per country |

## Official sources (copies in `work/world-adm1-check-20261101/src/`)

- Debian iso-codes main, 4.20.1 (2026-01-01). It has the same 5,046 codes as pycountry 26.2.16. The box package 4.18.0 differs only in 121 romanized names (no code changes). https://salsa.debian.org/iso-codes-team/iso-codes/-/raw/main/data/iso_3166-2.json
- ISO OBP per country: https://www.iso.org/obp/ui/#iso:code:3166:XX. The change feed is from https://iso3166-updates.vercel.app/api/latest. The last subdivision change is 2024-11-11; the 2025-07-22 change only restyles BS names.
- Wikidata P300 items, English labels, area (P2046) and coordinates (P625), from https://query.wikidata.org/sparql. Used only to corroborate.
- Vietnam: Resolution 202/2025/QH15, https://thuvienphapluat.vn/van-ban/EN/Bo-may-hanh-chinh/Resolution-202-2025-QH15-the-rearrangement-of-provincial-administrative-divisions/660927/tieng-anh.aspx (also the official gazette congbaocdn.chinhphu.vn).
- Burkina Faso: Conseil des ministres, 2 Jul 2025, https://www.presidencedufaso.bf/conseil-des-ministres-du-2-juillet-2025/

## Counts checked

| Check | Result |
|---|---|
| ISO 3166-2 | 5,046 codes; 3,590 top-level (no parent) in 200 countries |
| Index codes valid, top-level, prefix = country | 2,980/2,980 |
| Per-country count vs ISO | 1:1 in most countries. Differences: source outdated (above), structural (AZ, MK, SI, MC, GR, PS, ST, MG, SG: gb ADM1 is not the ISO level), by design (US/CA in own layers; FR overseas, NL AW/CW/SX/BQ, NO-21/22, CN-HK/MO/TW separate world entities) |
| ISO "top-level" grouping codes whose children are in the index (CV-B/S, DO-33…42, GQ-C/I, GW-L/N/S, ID-JW…, IQ-KR, KN-K/N, MH-L/T, RS-VO) | 30, skipped (not missing) |
| Extra non-ISO units | AU "Other Territories", GL NE Greenland NP, LB Keserwan-Jbeil (2017, not in ISO), SD Abyei PCA, SC Outer Islands; kept |
| Countries with no ISO subdivisions (BM, GF, GP, KY, MQ, MS, NU, SX, TC, VG) | units kept without code; fine |
| Text (control chars, mojibake, NFC, spaces) | index 1 (DZ-34 LRM); DB 0 |
| bbox sanity, antimeridian, label inside bbox/country | 0 problems |
| Areas vs Wikidata | 137 outliers, mostly Wikidata errors or lagoon/sea areas (MH, MV, PW, TV). Proposed only where corroborated (PG, PS, AR, HU, ID, KR, UA-40, AR-C) |
| DB names vs iso-codes main | 3,480/3,480 equal |
| DB wikidata_q vs P300 | 3,373 correct, 0 wrong, 107 empty |
| DB coverage of ISO top-level | missing TW 22 (gap); US 57, CA 13, FR 12, CN 3, NL 2, FI-01 handled by other orgs (by design); UM admin1 `us-um` per owner rule |

## Proposed corrections (`review/world-adm1-corrections-2026-11-01.csv`, 443 rows)

| Category | High | Medium | Low |
|---|---|---|---|
| Wrong code on unit (PG swap, PS-GZA) | 3 | | |
| Fill blank ISO code | 102 | 10 | 8 |
| Name fix (typos, renamed, truncated, caps) | 40 | 77 | |
| Missing ISO unit (source outdated or merged) | 40 | 14 | 24 |
| Geometry: merged/split/extra unit (AR-B, HU-PE, NE-1/2, ID-PA, VN Côn Đảo, CN Macau, MH, KR, UA-40, AR-C, IR sliver) | 7 | 2 | 3 |
| Source/level replacement (one row per country) | | 9 | 4 |
| Real-world change not yet in ISO (VN, BF, ET) | | | 3 |
| DB: add 22 TW subdivisions (one row) | 1 | | |
| DB: fill wikidata_q | 7 | | 88 |
| DB: fill map_bbox from index (one row) | | 1 | |
| **Total** | **200** | **113** | **130** |

Low rows include: HU cities with county rights (23), the LY 2001-era shabiyat mapped to 2007 districts, the GM LGA vs division mapping, Kosovo, and wikidata_q values with several candidates.

## Open questions for G

1. Display names: the index uses geoBoundaries English names and the DB uses ISO local romanizations (e.g. "Silesian Voivodeship" vs "Śląskie"). Which should the app show? The fixes above follow each layer's own style.
2. Swap in newer sources for outdated countries? These exist in `adm_meta`: gbHumanitarian for AR, ET, MZ, TZ, KG, BW, TT and VN (63); gbAuthoritative for NE (licence to check). Some (DZ 58, ID 38) have no newer gb source and would need a national source.
3. Use the ISO level in structural countries (AZ 70, MK 80, SI 212, GR 13, PS 16), or keep the coarser units?
4. Vietnam 34, Burkina Faso 17 and Ethiopia's SNNPR split: follow the national law now, or wait for ISO codes?
5. Kosovo: add a country or ADM1 shape, and under which code?
6. Add the 22 Taiwan subdivisions to the DB (Neon write later)?
7. Fill `map_bbox` for subdivisions (and nations/provinces) from the index bboxes?
8. Hungary's 23 cities with county rights: add them as nested ISO units or leave them out?
