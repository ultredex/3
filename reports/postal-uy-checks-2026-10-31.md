# Postal (US) + Uruguay ADM2 checks — 2026-10-31 (LOCAL ONLY)
Box only. No Neon, no DB writes (ultredex_main not touched), no push/deploy, nothing deleted, app servers/app-fix* untouched.
Shipped files untouched: geo/postal/build/postal_area.load.tsv (sha256 238b8164…a5ad97db), static/postal/**, world/adm2/gbmix_20261031/**.

## Item A — US postal codes

### Counts before / after
| item | before | after |
|---|---|---|
| US ZIP state conflicts (GeoNames vs ZCTA land-majority state) | 12 open | 0 open: 12 decided (9 high, 3 medium); all 12 keep the shipped state, 0 admin1 changes |
| US "admin1 unresolved" (GeoNames rows with no state) | 511 rows = 511 ZIPs | 0 open: 2 already resolved in shipped (96860, 96863 → us-hi); 509 are overseas military APO/FPO/DPO ZIPs with no US state, so admin1 NULL is correct (high) |
| Military ZIP names with the wrong USPS military "state" | not checked | 141 found and corrected in a NEW file (140 high, 1 medium) |
| Codes with point spread >1° | 1,075 open | classified (below); 0 changed |

### What "state" means here (the decision rule)
A ZIP's state is the USPS mailing state, which is the state of the post office or named place. That is what GeoNames carries, and it is what the shipped `admin1` uses.
The ZCTA "dominant state" is a different idea: the state holding most of the ZCTA's land. All 12 conflicts are ZCTAs that cross a state line, where the named place sits in the smaller part.
The shipped values are therefore right, and **no admin1 was changed**. For map filtering, the 137 ZCTAs that cross state lines are listed with their land share in each state in `geo/postal/checks_20261031/us_zcta_multistate.csv`. That side table could later let a ZIP also appear under its second state (needs G's call).

### 12 conflicts (detail and source rows in geo/postal/checks_20261031/us_zip_state_conflicts_decided.csv)
| ZIP | name | state kept | conf. | evidence (Census 2020 relationship files) |
|---|---|---|---|---|
| 03579 | Errol | NH | medium | no Census place (NH town); 41.9% of land in Coos Co NH (33007); all 21 other GeoNames 035xx ZIPs are NH |
| 42223 | Fort Campbell | KY | high | place Fort Campbell North CDP (2128486, KY) |
| 56219 | Browns Valley | MN | high | place Browns Valley city (2708200, MN) |
| 57648 | Pollock | SD | high | place Pollock town (4651260, SD) |
| 72338 | Frenchmans Bayou | AR | medium | no Census place; 33.7% of land in Mississippi Co AR (05093); all 65 GeoNames 723xx ZIPs are AR |
| 79837 | Dell City | TX | high | place Dell City city (4819708, TX) |
| 82063 | Jelm | WY | high | place Woods Landing-Jelm CDP (5684852, WY) |
| 82930 | Evanston | WY | high | place Evanston city (5625620, WY) |
| 83120 | Freedom | WY | high | place Freedom CDP (5630115, WY) |
| 86515 | Window Rock | AZ | high | place Window Rock CDP (0483720, AZ) |
| 89421 | Mc Dermitt | NV | high | places McDermitt CDP (3244000) and Fort McDermitt CDP (3225490), both NV |
| 97635 | New Pine Creek | OR | medium | the CDP exists in both CA (0651168) and OR (4152400); all GeoNames 976xx ZIPs are OR; USPS L002 labels 976 to Klamath Falls OR |

### 511 "unresolved" (detail in geo/postal/checks_20261031/us_admin1_unresolved_decided.csv)
- All 511 are GeoNames US rows with an empty state. Of these, 509 are military APO/FPO ZIPs: AE 346, AA 38, AP 125. The other 2 (96860 JBPHH, 96863 MCBH Kaneohe Bay) also have an HI row, so they already ship as us-hi.
- USPS Pub 28 §225.1 and Appendix B treat AA, AE and AP as military pseudo-states, not geographic states. There is no ISO 3166-2 subdivision for them, so `admin1` stays NULL. The military pseudo-state is recorded in the CSV column `usps_military_state`.
- **Name corrections (applied in the new file only):** GeoNames labels ZIPs with the wrong military token. USPS 3-digit prefix designations (DMM L002) are: 090–099 = AE, 340 = AA, 962–966 = AP.
  - `APO AA → APO AP` 82, `FPO AA → FPO AP` 42 (prefixes 962–966; L002 2010 + Postal Bulletin 22665 (2024); points lie in Korea, Japan and the Pacific). **High.**
  - `APO AA → APO AE` 16 (09001 Italy; 15 × 098xx in the Middle East; L002 090–099 AE). **High.**
  - `APO STA → APO AP` 1 (96365, Okinawa; prefix 963 = AP; "STA" is not a USPS code). **Medium.**
  - 340xx `AA` names are already right (38).

### New corrected output (the shipped file is not overwritten)
- `geo/postal/build/v20261031b/postal_area.load.tsv`: 53,640 rows, identical to the shipped file except for 141 name values. Alongside it: `corrections.csv` (country, code, field, old_value, new_value, confidence, source, note), `stats.json`, `README.md` and `SHA256SUMS`.
- Built by `geo/postal/checks_20261031/us_fix_20261031b.py`, which reads only and is re-runnable.
- **Not applied anywhere yet.** Loading it means pointing `tools/load_postal.sh` TSV= at it, and that needs G's OK. The static US point chunks (`static/postal/points/us/*`) still carry the old GeoNames names, so a static rebuild would be needed for the names to match. That rebuild was not done.

### 1,075 codes with point spread >1° (geo/postal/checks_20261031/postal_spread_gt1deg_classified.csv)
Recomputed with the same aggregation as finalize_postal.py, which gives exactly 1,075. **None of these are US** (US codes are 1 GeoNames row each, or have ZCTA shapes).
The classification is heuristic and based on point geometry only:
| class | count | meaning |
|---|---|---|
| genuine_multi_area | 664 | points spread with no tight majority cluster (large rural or multi-locality codes) |
| outlier_point | 342 | ≥3 points, at most 20% lie >1° away, and the rest sit within 0.5° of the median → likely bad point(s) |
| two_point_ambiguous | 69 | 2 distinct points >1° apart; can't tell which is right without another source |
- By country (top): IN 280, TR 190, ID 142, AR 132, UA 98, MX 52, UY 43, PE 35, ZA 26, DZ 21, PL 17, DE 13.
- 25 outlier codes also disagree on admin1 between their points. 0 codes have points at 0/0.
- Independent cross-check with GISCO 2025 points, where available (214 codes: TR, PL, ES, FR, HR, LV). The GISCO point is within 0.5° of the shipped (median) point for 46 of 52 outlier codes and 153 of 161 multi-area codes (`postal_spread_gisco_crosscheck.csv`).
- The shipped point is the median, which already resists single outliers. **No changes:** none of these is a high-confidence sourced fix.

### Sources (fetched today into geo/postal/raw, rows in raw/fetch_log.tsv with sha256)
- Census 2020 ZCTA5↔county: https://www2.census.gov/geo/docs/maps-data/data/rel2020/zcta520/tab20_zcta520_county20_natl.txt (already present)
- Census 2020 ZCTA5↔place: https://www2.census.gov/geo/docs/maps-data/data/rel2020/zcta520/tab20_zcta520_place20_natl.txt (new, 698a5dad…)
- USPS Pub 28 §225 Military Addresses: https://pe.usps.com/text/pub28/28c2_010.htm ; Appendix B: https://pe.usps.com/text/pub28/28apb.htm
- USPS DMM L002 (archive 2010-06-07): https://pe.usps.com/archive/pdf/dmmarchive20100607/L002.pdf ; Postal Bulletin 22665 (L002 changes eff. 2025-01-01, 962–966 AP): https://about.usps.com/postal-bulletin/2024/pb22665/html/info_002.htm
- Not used: the USPS City-State file and the HUD ZIP crosswalk. The first is paid; the second needs an account and token. The current L002 page (pe.usps.com/text/LabelingLists/L002.htm) returned "File Not Found".

### Still open (postal)
- Whether each of the 509 military ZIPs is still active. GeoNames may list retired APO/FPO codes, and checking needs the USPS City-State product (paid). Not checked.
- The 7,913 US ZIPs without a ZCTA (PO-box/unique ZIPs) carry the GeoNames state, which cannot be checked against Census. Not checked.
- The 342 outlier and 69 two-point codes need a per-country official source before any point is dropped. TR 37870 is still needs-source.
- Loading v20261031b and rebuilding the static US names both need G's go.

## Item B — Uruguay ADM2

### Coverage vs LSIB 11.4 UY outline (176,440 km², EPSG:32721; geo/build/world/adm2/official/uy_check/uy_coverage_check.{py,json})
| source | units | union km² | share of UY covered | licence |
|---|---|---|---|---|
| geoBoundaries gbOpen URY ADM2 (shipped) | 124 | 63,212 | **35.7%** | CC BY-SA |
| IDEuy **Municipios 2025** (ideuy:snd_limmun; GTLA: IDEuy, OPP, INE, IGM, MVOT-DINOT; Corte Electoral Circular 12208, 12 Mar 2025) | 136 | 72,839 | **41.3%** | Licencia de Datos Abiertos – Uruguay |
| DNC **Secciones Catastrales** (PaisSecCat, file dated 2026-10-19) | 204 (18 departments) | 172,930 | **98.0%** | Licencia de Datos Abiertos – Uruguay (catalogodatos license_id odc-uy) |

**Fact:** Uruguay's municipios do not cover the whole country. The official 2025 layer has 136 municipios in 19 departments (Canelones 32, Cerro Largo 16, Colonia 13, …, Flores 1), covering about 41% of the land. The gbOpen file (35.7%) is an older, partial municipio layer, so a "full" municipio layer does not exist.
The 2.0% that the DNC cadastral sections leave out is Montevideo department, which has no rural cadastral sections in the file, plus the Rincón del Bonete and Salto Grande reservoirs.

### Downloaded (raw, untouched after fetch; rows in geo/raw/world/adm2/official/fetch_log.tsv, SHA256SUMS.fetched → sha256sum -c OK)
- `geo/raw/world/adm2/official/UY/ideuy_snd_limmun_municipios_2025.zip`: 15,923,284 B, sha256 f0eebe4a2217d4f2222e8f887ccfece79f4f80db3a8d0d0379292dd8bf2f2d35. WFS SHAPE-ZIP export from https://visualizador.ide.uy/geoserver-vectorial/ideuy/snd_limmun/wfs. WGS84; DBF is ISO-8859-1 per .cst. Fields: depto, municipio, creacion, fuente, letra, series, cod_muni, area_km2. A GeoServer export embeds a timestamp, so a refetch will not match this sha256.
  - Metadata and licence: https://visualizador.ide.uy/geonetwork/srv/api/records/a7dc1e78-3749-4453-baf4-4b7560fda321 and …/125004d1-8d5f-4c80-88b5-b2ae015bf2b3 ("licencia de uso en los términos establecidos por la Licencia de Datos Abiertos Uruguay", Ley 19.355 art. 82). The same layer is on the MVOT ArcGIS service: https://sit.mvot.gub.uy/arcgis/rest/services/07_EXTERNO/LIMITES_ADMINISTRATIVOS/MapServer/5
- `geo/raw/world/adm2/official/UY/dnc_paisseccat_shp.zip`: 51,358,462 B, sha256 see SHA256SUMS.fetched. From https://catalogodatos.gub.uy/dataset/9e0dc092-a669-4697-b3ba-88808165c902/resource/5ab54026-7ce8-4604-be54-17dcde0a02be/download/paisseccat_shp.zip (dataset "Shapes del parcelario rural y urbano", Dirección Nacional de Catastro). Fields: CODDEPTO (DNC department letter), NUMSECCAT. **No names.**
  - The first attempt was truncated by an SSL EOF. That partial file was moved to `UY/superseded/dnc_paisseccat_shp.zip.truncated-20261031`, with a NOTE row in fetch_log. The good copy passed `unzip -t`, and its size matches the CKAN size.
- Licence text, checked: https://www.gub.uy/agencia-gobierno-electronico-sociedad-informacion-conocimiento/sites/agencia-gobierno-electronico-sociedad-informacion-conocimiento/files/documentos/publicaciones/licencia_de_datos_abiertos_0.pdf. It allows commercial and non-commercial reuse, adaptation and combination. Attribution must name the provider, the "Licencia de Datos Abiertos – Uruguay" and the dataset, and note any changes. It is not share-alike, so a swap would also remove UY from the CC BY-SA list.
- Not usable: the INE "Unidades geoestadísticas 2023" GeoPackage link (https://www5.ine.gub.uy/documents/CENSO%202023/Cartografia/Vectoriales/Unidades%20Geoestadisticas%20Censo%202023.rar) returns HTTP 404 today, and INE says the Marco Censal 2023 is withdrawn for review (15/05/2026). INE census sections are also on an MGAP ArcGIS service (mapas.mgap.gub.uy …/Unidades_Estadísticas/MapServer/3), but that service shows no licence text, so it was not downloaded.

### How a swap would work (NOT done; shipped ADM2 unchanged)
Recommended option, for G to choose:
- **(a) Municipios 2025:** legal third-tier government units with real names. This is a small gain (41% vs 36%), it stays partial, and it removes BY-SA.
- **(b) DNC cadastral sections:** near-full coverage, but they are cadastral units with no names, labelled only by department letter + number.

Steps, following the IT/DE/BR pattern:
1. Extract the zip to `geo/build/world/adm2/official/uy/`.
2. In `tools/world/adm2/official_to_geojson.py`, add for (a): `uy,_=conv(f'{B}/uy/snd_limmun','latin-1',lambda d:dict(shapeName=d['municipio'],shapeISO=None,shapeID=f"ideuy-mun-{d['cod_muni']}",shapeGroup='URY',shapeType='Municipio'))` with no transform (WGS84), and write `UY_ideuy_mun_2025.geojson`.
3. Add `'UY':'build/world/adm2/official/UY_ideuy_mun_2025.geojson'` to `OFF` in `run_all.sh`.
4. Add a `'UY'` entry to `OFFICIAL` in `finish_adm2.py` with release, provider, licence, attribution and raw path. Note: `ofl` there keys `fetch_log.tsv` by iso2 and keeps the LAST UY row (the DNC file), so pin the row to the chosen raw file.
5. Run `FORCE=1 tools/world/adm2/run_all.sh <newtag> UY`, then `finish_adm2.py <newtag>` + `verify_manifest_adm2.py <newtag>`, and move the old outputs to superseded/.

### Still open (UY)
- The choice between (a) and (b) is G's.
- (b) needs a department-letter mapping, which is not in the file; source it from DNC. Never guess it.
- Montevideo is missing from the DNC sections.
- The INE census-section GeoPackage is offline (404 / marco under review).
