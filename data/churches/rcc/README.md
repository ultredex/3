# Roman Catholic parishes — US and Canada (phase 1)

Built 2026-11-26 (America/New_York) for the Dex "Church" layer. Owner request (George, Nov 26 2026 6:36 AM ET):
"add to the database and the map in the dex: Roman Catholic Church. Plot and list all the parishes in the USA and Canada."
Phase 2 (Episcopal Church USA + Anglican Church of Canada) follows the same layout in `data/churches/anglican/`.

## Files

| File | Rows | What |
|---|---:|---|
| `parishes_rcc_us.csv.gz` | 16,185 | US Catholic church sites (parish churches, cathedrals, missions, chapels, shrines), incl. 332 Eastern Catholic and 243 in PR/GU/MP/AS |
| `parishes_rcc_ca.csv.gz` | 4,663 | Canada: 3,282 registered parishes (CRA) + 1,381 OSM-only church buildings |
| `dioceses_rcc_ca.csv` | 70 | 59 Latin (arch)dioceses (CCCB list) + 11 Eastern Catholic / military jurisdictions in Canada (new ids `church:rcc-ca-*`) |
| `jurisdictions_rcc.csv` | 318 | All Catholic jurisdictions to load: 248 Catholic rows of `churches_all.csv` (ge0r9b/v3 `dex/churches-handoff` @047bbe86) + CCCB + the 70 Canadian rows |
| `coverage_rcc_us.csv`, `coverage_rcc_ca.csv` | | found vs expected parishes per diocese |
| `expected_counts_wikipedia_*.json` | | expected parish counts read from each diocese's Wikipedia infobox (Annuario/OCD-derived; year varies) |
| `review_rcc_us.csv`, `review_rcc_ca.csv` | | rows dropped (other denominations, non-parish charities) for human review |

IDs: `church:rcc-us-parish-osm-{n|w|r}<osm id>`, `church:rcc-ca-parish-cra-<BN9>-<RR####>`, `church:rcc-ca-parish-osm-…`.
Every parish is kind `church` (family institution) with `jurisdiction_kind = parish`. **Do not use the existing `parish` kind** — it is a government kind (Louisiana parishes).

## Sources and licenses

| Source | Used for | License |
|---|---|---|
| OpenStreetMap, `amenity=place_of_worship` with a `*catholic*` denomination tag, via osm2rdf/QLever `osm-planet` (queries in `tools/churches/queries/`) | US sites; Canada coordinates and OSM-only sites | **ODbL 1.0** — attribution "(c) OpenStreetMap contributors"; the parish layer is a derivative database and must stay ODbL |
| Same, but no denomination tag and a strongly Catholic name (Our Lady, Sacred Heart, Guadalupe, Saint-…, Paroisse…) | 1,251 US rows, `confidence=medium`, flag `denomination_inferred_from_name` | ODbL 1.0 |
| CRA "List of charities" identification files 2024 + 2025, category 0030 / sub-category 0005 Catholic (open.canada.ca) | Canadian parish list, legal + account names, mailing address, diocese from the episcopal-corporation name | Open Government Licence – Canada 2.0 |
| CCCB "Dioceses in Canada" page | Canadian Latin diocese list | facts |
| kburchfiel/us_diocese_mapper `counties_by_diocese.csv` + `diocese_boundaries_revised.geojson` | US county → diocese crosswalk (Latin rite) | county files public domain; code MIT |
| Census cartographic boundary counties 2024 (500k), 2024 Gazetteer places | county GEOID; city name when OSM has no `addr:city` | public domain |
| GeoNames postal codes (CA_full) | Canadian postal-code / see-city centroids | CC BY 4.0 |
| Wikipedia diocese infoboxes | expected parish counts only | facts (CC BY-SA text) |

Not used: USCCB has no national parish list; the Official Catholic Directory (Kenedy) and MassTimes/updateparishdata are proprietary; Wikidata has only ~19 US Catholic parish items with coordinates (cross-check only). No geocoder was needed for the US (coordinates come with the source); Canada uses OSM matches or postal centroids (no paid geocoder).

## Method (short)

US: 17,234 OSM objects → drop 261 unnamed, 23 non-communion denominations (Old/Polish National/Anglican Catholic, SSPX-type), 189 whose name says another denomination → merge 576 duplicates (same normalized name within 300 m, or any two within 15 m) → 16,185. County by point-in-polygon (Census 2024); Latin diocese by county crosswalk (15,334) or diocese polygon (276, mostly Connecticut planning regions); Eastern Catholic eparchy by rite + state (332, approximate). `site_type` from name/tags.

Canada: 3,515 CRA Catholic charities → drop 152 non-parish corporations (dioceses themselves), 72 schools/orders/foundations, 9 non-Catholic mis-codes → 3,282 parishes. Coordinates: 1,433 matched to an OSM church by name within 15 km; 1,848 postal-code centroid (often a P.O. box — flagged `mailing_address_po_box`); 1 city centroid. Diocese: 1,651 from the episcopal-corporation name; 292 Eastern by name; the rest are **approximate** (`knn_named_parishes_approx` 764, `mb_language_heuristic_approx` 190, `nearest_see_city_in_province_approx` 1,765 — mostly Quebec fabriques, whose legal names carry no diocese). Plus 1,381 OSM Catholic church buildings not matched to a CRA parish (merged-parish worship sites, missions).

## Coverage

US (145 dioceses with an expected count): 12,214 parish churches + cathedrals found vs 14,029 expected = **87%**. 45 dioceses show >100% (OSM counts buildings; merged parishes keep several churches), 40 at 80–100%, 43 at 50–80%, 17 below 50%. Worst: Fargo 19/129, Fairbanks 12/46, Bismarck 26/98, St. Cloud 37/135, Salina 30/86, New Ulm 22/55, Lafayette IN 24/61, Fall River 31/78, Green Bay 71/169 (rural Upper-Midwest churches in OSM mostly lack a denomination tag). Eastern eparchies under-covered (Melkite 12/51, Passaic 30/84). 51 US jurisdictions have no infobox count.

Canada (28 dioceses with a count): 1,402 / 1,823 = **77%**, but Quebec infobox counts predate the parish mergers, so Quebec percentages are not reliable. Lowest: Chicoutimi, Trois-Rivières, Saint-Jean-Longueuil, Valleyfield, Keewatin-Le Pas, Saint John.

Known gaps: Puerto Rico / Guam / NMI / American Samoa rows (243) have no diocese (not in churches_all.csv); Canadian diocese assignment is approximate for ~2,700 rows; Canadian points from CRA are postal centroids, not buildings, for 1,848 rows.

## Load (tested on a NON-PROD Neon branch only)

`migrations/0014_church_jurisdictions_rcc.sql` (kind `church`, topic `institution/church`, 318 jurisdictions with parent links) and `migrations/0015_rcc_parishes.sql` (20,848 parish orgs, one `hq_in` point each, `parent` relation to the diocese, `in_county` for US). Input staged with `tools/churches/stage_sql.py`. Result on branch `rcc-parishes-load` (`br-soft-leaf-b43nu5z1`, child of production at 0/8901D98): 21,166 church orgs, 20,848 parish points, 20,922 parent relations, 14,977 in_county relations, 21,166 dex.change rows; re-run is a no-op; DB 117 MB → 159 MB (incl. ~10 MB staging). Production was not written.

The Dex map reads the published snapshot, not Neon; publishing needs `export_snapshot.py` (blocked: lost local ultredex_main + v3-backups access). Smallest path to the map: `tools/churches/build_parish_pack.py` → one lazy-loaded static pack (20,848 points, 2.18 MB JSON / 456 KB gzip) drawn when the Church filter is on, as its own frontend build.
