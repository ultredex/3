# Ultredex local master build (ultredex_main), Oct 29 2026, 6:37 PM ET

Local only. No Neon, no Cloudflare, no deploys or pushes, zero cost. ultredex, ultredex_t1, ultredex_t2 and v3src were not touched.

## Build
`tools/build_main.sh` makes **ultredex_main** from ultredex_t3m (the 0002 slim schema) by running these steps in order:
1. `migrations/0003_drop_planned.sql`
2. `tools/apply_corrections.sql` (high and medium rows only, guarded by the old value)
3. `tools/territory_us.sql`
4. The territory-recoded store-point pack
5. Profile-map refresh, then VACUUM FULL

The build is reproducible and takes about 5 s.

## Size
- ultredex_main: **79 MB** on disk (83,310,271 B); the dex tables are 63.7 MB.
- For comparison:
  - ultredex_t3m (0002): 75 MB / dex 59.3 MB
  - ultredex_t2 (0001): 390 MB
- The extra 4.4 MB is the new corrections ledger (`dex.change`, 13,701 rows).
- 0003 itself saves almost nothing, because all-null columns cost about 0 B in Postgres. Its benefit is a simpler schema.

## Applied (ledger: dex.change, fixes/ledger-main-20261029.tsv)

| Type | Applied |
|---|---|
| country (IPEDS 2,450, zz→country 853 high + 2,717 medium, wrong 12 + 17) | 6,049 |
| admin1 (IPEDS 2,450, territory 4) | 2,454 |
| website (scheme 3,308, https 1,381, multi-value 179, dead medium 6) | 4,874 |
| parent edge from Wikidata (45 high, 18 medium) | 63 |
| transitive parent edge retracted (full row kept in `before`) | 89 |
| HQ point from Wikidata P159 + P625 (92 high, 19 medium) | 111 |
| US territory recode (country us, admin1 us-xx; ISO 3166-2:US) | 61 |

- 11 HQ rows were skipped because the org already had an HQ point, and the existing point agrees. They are listed in fixes/skipped-main-20261029.tsv.
- Not applied:
  - all low rows (269 offsite redirects, 132 offsite scheme, 40 dead, 29 meta.website)
  - kind_college (221, needs G)

## Territories
- 149 orgs, 5 geo units and 388 store points are now country `us`, with admin1 us-pr, gu, vi, as, mp or um.
- The 9 UM subdivisions keep um-NN in iso_3166_2.
- dex.country keeps the territory rows for the map and the sovereign roll-up.
- The loader (`tools/load_v3.sql`) was patched. A fresh load into the test DB ultredex_t4 gives 0 orgs and 0 points on territory codes, against 149 and 388 in t2.
- The store points use the new pack `static/points/org_location-establishment-main-20261029.tsv.gz`. It differs from the v3 pack only in the 388 territory rows, and the v3 pack is kept unchanged.

## Checks
- Fingerprints (main vs t3m):
  - **Unchanged:** v1_dataset, v1_country, v1_node, v1_alias, v1_image, v1_org_geoid, v1_profile_areas, people, image, org_topic.
  - **Changed only by the corrections:** v1_org and v1_profile (same 137,078 rows); v1_org_relation 42,522→42,496 (−89 +63); v1_org_location and profile_points 6,009→6,120 (+111 HQ); v1_source 503→508.
  - geo_unit changed by the 5 territory units; geo_plan only by the dropped columns.
- zz countries fell from 6,552 to 619.

## Brand countries (Stack's udx.025 rule)
- **89 of the 158** brands with no country now get one from their own new HQ point. Across all brands, 886 of 1,148 have a country, up from 803.
- 10 more would get one if the rule also accepted parents of kind brand (for example, Kroger for City Market). The rule takes company parents only.
- 59 have no sourced HQ.
- Details are in work/brand158-main.tsv.

## Left for G / Stack
- kind_college: 221 rows, needs G.
- Low website rows: 470.
- 618 zz countries still unresolved; 104 P17/P159 conflicts; 1 low country conflict.
- IPEDS names have mojibake (e.g. "Dewey University-Juana DÃ­az").
- Store-point state mismatches: 43.
- **Stack:** export_snapshot.py line 599 reads `r.valid_from` and `r.valid_to` straight from dex.org_relation, and 0003 drops those columns. The query needs `null::date` or dex_api.v1_org_relation. Everything else it reads goes through org_x, which still emits name_local and lei as NULL.
