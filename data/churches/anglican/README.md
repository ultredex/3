# Episcopal Church (US) and Anglican Church of Canada parishes — US and Canada (phase 2)

Built 2026-11-26 (America/New_York) for the Dex "Church" layer, the same way as phase 1 (`data/churches/rcc/`).
Owner request (George, Nov 26 2026): Roman Catholic, then Anglican/Episcopal parishes in the database and on the map.
Pinned parish files are deterministic gzip (`gzip -n -9`, same as PR #106); every tool reads `.csv.gz`.

## Files

| File | Rows | What |
|---|---:|---|
| `parishes_tec_us.csv.gz` | 5,625 | Episcopal Church congregations / church sites in the 50 states, DC, PR and USVI |
| `parishes_acc_ca.csv.gz` | 2,153 | Canada: 1,556 registered Anglican Church of Canada parishes (CRA) + 597 OSM-only Anglican church buildings |
| `jurisdictions_anglican.csv` | 154 | Jurisdictions to load: 117 Episcopal rows of `churches_all.csv` (ge0r9b/v3 `dex/churches-handoff` @047bbe86) + 1 added (`church:tec-bethlehem`) + 36 new ACC rows (`church:acc`, General Synod, 4 ecclesiastical provinces, 30 dioceses incl. the Indigenous Spiritual Ministry of Mishamikoweesh) |
| `dioceses_tec_us_added.csv` | 1 | TEC diocese missing from churches_all.csv (Bethlehem, PA) |
| `coverage_tec_us.csv`, `coverage_acc_ca.csv` | 97 / 30 | found vs expected congregations per diocese |
| `expected_counts_tec_2023.json` | 97 | expected = "Open Parishes & Missions", TEC 2023 Parochial Report table (official) |
| `expected_counts_acc_wikipedia.json` | 30 | expected = parish count in each ACC diocese's Wikipedia infobox (year varies) |
| `review_tec_us.csv.gz`, `review_acc_ca.csv.gz` | 1,471 / 73 | rows dropped, for human review |

IDs: `church:tec-us-parish-osm-{n|w|r}<osm id>`, `church:tec-us-parish-irs-<EIN>`, `church:acc-ca-parish-cra-<BN9>-<RR####>`, `church:acc-ca-parish-osm-…`.
Dioceses: TEC rows keep their `churches_all.csv` ids (`church:tec-<slug>`); new Canadian ids are `church:acc-<slug>` (`church:acc-province-<slug>` for provinces).
Every parish is kind `church` (family institution) with `jurisdiction_kind = parish`, `meta.denomination` = `episcopal` | `anglican`. **Not** the government `parish` kind.

## Sources and licenses

| Source | Used for | License |
|---|---|---|
| OpenStreetMap `amenity=place_of_worship` with an `episcopal`/`anglican` denomination tag, or a Christian place of worship whose name says Episcopal/Anglican; osm2rdf/QLever `osm-planet` (`tools/churches/queries/osm_episcopal_anglican_{us,ca}.rq`) | 4,532 US sites; 597 Canadian OSM-only sites and 653 CRA parish coordinates | **ODbL 1.0** — "(c) OpenStreetMap contributors"; the parish layer is a derivative database and stays ODbL |
| IRS Exempt Organizations Business Master File (eo1–eo4) — Episcopal-named orgs and TEC diocesan group exemptions (`extract_tec_bmf.py`) | 853 OSM sites confirmed (EIN added); 1,093 congregations missing from OSM added | US public domain |
| Census Geocoder batch (Public_AR_Current) and 2024 Gazetteer ZCTA/places, cartographic counties 2024 | points for IRS rows (844 address match, 249 ZIP centroid); county GEOID; city names | US public domain |
| marnanel/dioceses `dioceses-counties.xml` | US county → TEC diocese crosswalk (aliases for merged dioceses: Great Lakes, Wisconsin, Susquehanna, Chicago/Quincy, Northwest Texas, Western Oregon) | public domain |
| Census TIGERweb AIANNHA "Navajo Nation Reservation" | Navajoland area mission | public domain |
| TEC Office of the General Convention, Table of Statistics 2023 Parochial Reports | expected counts | facts |
| CRA List of charities, identification files 2024 + 2025, category 0030 / sub-category 0002 Anglican | Canadian parish list, legal + account names, mailing address, diocese from the synod/diocese corporation name | Open Government Licence – Canada 2.0 |
| GeoNames postal codes (CA_full) | 902 Canadian postal-code centroids, anchor towns | CC BY 4.0 |
| anglican.ca diocese list; Wikipedia infoboxes | ACC jurisdictions; expected counts only | facts |

Not used: the Episcopal Asset Map (official, but no export/licence — reference only); ACNA / continuing-Anglican / Reformed Episcopal / Charismatic Episcopal / Methodist Episcopal (AME, CME) bodies are excluded. Raw inputs (lean, xz) are in the ultredex@gmail Drive folder `ultredex-raw-sources` (`churches-raw-anglican-20261126.tar.xz`); public bulk files are listed there, not stored.

## Method (short)

US: 6,189 OSM objects → drop other denominations and "Anglican"-named churches without "Episcopal" (likely ACNA/continuing; 115, in review) → merge duplicates (same normalized name within 300 m, or any two within 15 m) → match IRS congregations by name (2.5 km for address hits, 12 km for ZIP centroids) → add unmatched IRS congregations → 5,625 (3,667 high, 1,958 medium confidence; 123 Anglican-tagged sites assumed TEC are flagged `anglican_tag_assumed_tec`). Diocese: county crosswalk 5,446, single-diocese state 130, split-county rule 40 (Santa Clara → California/El Camino Real, Riverside → Los Angeles/San Diego; approximate), PR/USVI 8, Navajo Nation polygon 1. Every row has a diocese.

Canada: CRA Anglican charities → drop non-ACC bodies (ANiC/ACNA, Anglican Catholic, Traditional Anglican, REC, "The Anglican Diocese of Canada") and diocesan bodies / non-parish charities (73, in review) → 1,556 parishes. Coordinates: 653 OSM church matched by name, 902 postal centroid (often a P.O. box — flag `mailing_address_po_box`), 1 city centroid. Diocese: 408 from the diocesan corporation name, 323 single-diocese province (NB, NS/PE, YT, NT, NU), the rest **approximate** — nearest anchor town under 3 km (433) or k-nearest anchor towns + named parishes within the diocese's provinces (989). Plus 597 OSM Anglican buildings not matched to a CRA parish.

## Coverage

TEC (97 US dioceses, official 2023 counts): 5,524 parish churches + cathedrals + missions found vs 6,292 open parishes & missions = **87.8%**; 31 dioceses >100%, 26 at 80–100%, 26 at 50–80%, 14 below 50%. Lowest: Puerto Rico 5/56, Navajoland 1/10, South Dakota 17/77, Virgin Islands 3/13, Eastern Oregon 5/20, Wyoming 13/45, Nevada 10/29, Alaska 16/46, North Dakota 7/19, Delaware 13/32 (small rural / reservation missions missing from OSM and filing under a diocesan group exemption without "Episcopal" in the name).

ACC (30 dioceses, Wikipedia counts, 1,496 expected): CRA parishes alone 1,556 (≈104%); with OSM-only buildings 2,138 counted (143% — multi-point parishes). Lowest: Mishamikoweesh 4/28 (fly-in First Nations congregations, few registered separately), Territory of the People 13/19, The Arctic 36/48, Saskatchewan 18/22.

Known gaps: TEC dioceses outside the US (Province IX, Europe, Taiwan, Micronesia) and Guam/NMI/American Samoa rows are out of scope; Canadian diocese assignment is approximate for ~1,400 rows; 1,151 points are postal/ZIP centroids, not buildings.

## Load (tested on a NON-PROD Neon branch only)

`migrations/0016_church_jurisdictions_anglican.sql` (154 jurisdictions, parent links; creates kind `church` / topic `institution/church` only if missing, so it does not depend on 0014) and `migrations/0017_anglican_parishes.sql` (7,778 parish orgs, one `hq_in` point each, `parent` relation to the diocese, `in_county` for US). Stage with `tools/churches/stage_anglican_sql.py jurisdictions|parishes [--chunks DIR]`. Result on `rcc-parishes-load` (`br-soft-leaf-b43nu5z1`): 154 jurisdictions, 5,625 TEC + 2,153 ACC parishes, 7,778 points, 0 without a diocese, 5,155 `in_county`; re-run is a no-op. Production was not written.

## Rebuild

```
TEC_WORK=<dir> CHURCHES_ALL=<churches_all.csv> python3 tools/churches/build_tec_us.py   # needs shapely + pyshp
ACC_WORK=<dir> python3 tools/churches/build_acc_ca.py
CHURCHES_ALL=<churches_all.csv> python3 tools/churches/build_anglican_jurisdictions.py <work dir>
python3 tools/churches/coverage_anglican.py <parishes .csv.gz> <expected .json> <coverage .csv>
```
