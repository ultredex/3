# udx.028 vs udx.026: full diff summary (Main DB export)

Source: local `ultredex_main` (0002_slim + 0003_drop_planned), read-only transactions; points pack
`static/points/org_location-establishment-main-20261029.tsv.gz` (216,779 rows, matches `dex.static_pack`;
rebuilt row for row from the SHA256SUMS-listed v3 pack + territory recode, 388 rows). Machine-readable:
`review/udx028-entities-vs-udx026.json` (attributed), `review/udx028-vs-udx026.json` (raw file diff),
`review/udx028-brand-country.csv`, `review/udx028-brand-country-vs-udx026.csv`. 0 unexplained changes.

## Totals
| | udx026 | udx028 | change |
|---|---:|---:|---:|
| Dex orgs (listing) | 7,982 | 10,362 | +2,380 (0 removed) |
| Relations | 873 | 1,421 | +548 |
| Brands | 221 | 266 | +45 |
| Brands with a country | 63 | 171 | +108 |
| Boot gz (tools/snap_size.py) | 383,251 B | 423,787 B | +40,536 B (over the 400 KB budget) |

## Company corrections (batch `fixes-20261029`, 13,640 `dex.change` rows; G-approved high/medium confidence)
- New in the subset (country now `us`): 1,817 IPEDS institutions (`country_from_ipeds`; kind still company),
  553 `country_from_zz`, 5 `country_wrong`, 7 brands via `hq_from_wikidata`.
- Existing listing rows changed: 382 (`c` 382: country_from_zz 171, country_from_ipeds 122, brand own-hq rule from
  new hq_in points 89, country_wrong 16; `p` 260; `np` 89 = the new HQ point).
- Profiles changed: 604. website 351 (https 179, add_scheme 162, multi_value 10) + website_unverified 162;
  admin1 122 (IPEDS); map 89/45/44/5 (n_points/points/points_ref/bbox); relations 86 (reparent 29 + 8 counterpart,
  transitive retracts 5 + 3 counterpart, 46 in_snapshot flips; AT&T 23 -> 16 related).
- Brand country: of the 158 brands blanked in udx.025, 89 now have a country (own hq_in, all us), 69 still none.
  New brands: 11 us + 1 mx + 1 gb via a parent company, 6 us via own hq, 26 none.

## US territories (batch `territory-us-20261029`, 61 `dex.change` rows)
- Territories coded as country `us` with admin1 `us-xx` (pr, gu, vi, as, mp, um).
- 5 companies enter the subset: Huertas College, ICPR Junior College, Prinair, Ponce Health Sciences University (pr),
  Antilles Air Boats (vi).
- Not exported (outside the org subset): 41 nonprofits, 6 `territory:*` rows, 9 `subdivision:um-*` rows.
- No existing listing row changed through this batch.
- Store points: 388 rows recoded pr/gu/vi/as/mp/um -> us + admin1 us-xx in the main points pack.

## Other
- Mojibake: 1 IPEDS name in the subset repaired (ipeds:430935 'Colegio de Cinematografía Artes y Television').
- Open issue: Claro Puerto Rico (wikidata:Q5127725) gets country mx from its parent company while its DB admin1 is us-pr.
- Checks: check_bbox PASS, check_mojibake 0, check_fec_ids 0 failures, check_geo_index PASS.
