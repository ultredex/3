# World ADM1 fixes, 2026-11-01

Applied the high- and medium-confidence rows of `review/world-adm1-corrections-2026-11-01.csv` (from `reports/world-adm1-check-2026-11-01.md`) to a **new local build**: `geo/world/adm1/gbmix_20261101/`. The shipped/previous build `gbmix_20261031` is untouched (its SHA256SUMS still verify). Nothing went to Neon, git or a deploy. Every source is free and open, with its licence noted below. No names, codes or geometry were invented: each change cites its CSV row plus ISO 3166-2, or the source file it came from.

## Summary

| confidence | applied (attribute/op) | applied by source swap | deferred | skipped |
|---|---|---|---|---|
| high | 135 | 31 | 26 | 8 |
| medium | 84 | 14 | 14 | 1 |
| low | 0 | 0 | 0 | 130 |

Total: **264 applied** (166 high, 98 medium), **40 deferred**, **130 low skipped**, and **9 DB rows** that are not part of the file layer. None FAILED.

Build: 3240 units (was 3219), 3113 with an ISO 3166-2 code (was 2980), 204 countries. Size 92.1 MB (was 90.1 MB); largest file is the PMTiles at 20.7 MB (19.8 MiB, under 24 MiB). The **existing verify script `tools/world/adm1/verify_manifest_adm1.py` passes all 16 checks**, and `sha256sum -c` is OK.

## Source swaps and new sources (licences)

Whole countries were re-sourced, never mixed within a country (except the single Rotuma unit added to FJ):

| country | new source | licence | what it fixes | IoU vs LSIB old → new |
|---|---|---|---|---|
| AR | gbHumanitarian ARG (IGN + UNHCR 2020) | CC BY 3.0 IGO | Entre Ríos separate from Buenos Aires (AR-B 382,937 → 305,822 km², AR-E 78,405 km²) | 0.9837 → 0.9984 |
| BW | gbHumanitarian BWA (UNFPA 2021) | CC BY 3.0 IGO | 6 town/city councils (FR, GA, JW, LO, SP, ST) + Orapa (no ISO code) | 0.9999 → 1.0000 |
| ET | gbHumanitarian ETH (CSA + BoFED 2020) | CC BY 3.0 IGO | Sidama, South West Ethiopia | 0.9908 → 0.9893 |
| HU | gbHumanitarian HUN (OSM via HDX 2022) | CC BY 3.0 IGO; underlying OSM, so **treated as ODbL 1.0** | Budapest separate (HU-BU 526 km², HU-PE 6,924 → 6,389 km²); previous accented names kept | 0.9842 → 0.9997 |
| KG | gbHumanitarian KGZ (MES 2018) | CC BY 3.0 IGO | Bishkek and Osh cities | 0.9952 → 0.9964 |
| KZ | gbHumanitarian KAZ (Stat. Committee 2019) | CC BY 3.0 IGO | Shymkent city; all 17 units coded (was 4 of 16); South Kazakhstan → Turkestan | 0.9926 → 0.9926 |
| ML | gbHumanitarian MLI (DNCT 2015) | CC BY 3.0 IGO | Ménaka | 0.9964 → 0.9964 |
| MZ | gbHumanitarian MOZ (INE / OCHA 2019) | CC BY 3.0 IGO | Maputo City | 0.9966 → 0.9965 |
| TZ | gbHumanitarian TZA (NBS / OCHA 2018) | CC BY 3.0 IGO | Songwe. **This source leaves out the great lakes** (e.g. Mwanza 24,641 → 11,570 km²) | 0.9979 → 0.9378 |
| NE | Natural Earth 10m admin-1 v5.1.1 | Public domain | 8 regions: Agadez/Tahoua and Diffa/Zinder split, Dossa → Dosso, NE-3 coded | 0.9979 → 0.9906 |
| OM | Natural Earth 10m admin-1 v5.1.1 | Public domain | 11 governorates (2011): Batinah N/S, Sharqiyah N/S, Buraymi, Musandam. NE codes OM-BA/OM-SH recoded to OM-BS/OM-SJ per ISO | 0.9995 → 0.9849 |
| FJ | gbOpen FJI + Rotuma unit from Natural Earth | CC BY 2.5 (gbOpen) + public domain | FJ-R Rotuma added (39.5 km²) | 0.8582 → 0.8593 |

The raw files are kept unmodified with their sha256:

- geoBoundaries: `raw/world/adm1/geoboundaries/gbHumanitarian/<ISO3>/`, listed in `fetch_log_fixes_20261101.tsv`.
- Natural Earth: `raw/world/adm1/naturalearth/ne_10m_admin_1_states_provinces.zip` (sha256 efc59726…2b05, from naciscdn.org, terms at https://www.naturalearthdata.com/about/terms-of-use/).

Natural Earth is a 1:10m generalisation, so NE and OM borders are coarser than geoBoundaries. Their IoU is still 0.99 / 0.98, and the s002 tier used for the map is coarser anyway.

Fetched but **not used**:

- gbHumanitarian **MRT** and **SLE**: they do not carry the missing units.
- gbHumanitarian **TTO** and **PAN**: GADM-derived, so non-commercial.
- gbAuthoritative **NE** (UN SALB): the CSV proposed it, but its terms are non-commercial and allow no geometry changes. Natural Earth was used instead.

## Unit operations (`tools/world/adm1/fixes_20261101/ops.json`)

- CN: the Macau unit was excluded (duplicate of world entity MO).
- VN: Côn Đảo was merged into Bà Rịa–Vũng Tàu (VN-43).
- GM: Kuntaur and Janjanbureh were merged into Central River (GM-M).
- FJ: Rotuma (FJ-R) was added from Natural Earth.

## Applied rows

### high (166)

By field: exclude 1, geometry/area 2, geometry/name 2, iso3166_2 103, iso3166_2+id 2, merge 1, missing_unit 15, name 40.

| id | field | proposed | result |
|---|---|---|---|
| subdiv:pg-whm | iso3166_2+id | PG-WPD / subdiv:pg-wpd | applied: subdiv:pg-whm -> subdiv:pg-wpd code PG-WPD |
| subdiv:pg-wpd | iso3166_2+id | PG-WHM / subdiv:pg-whm | applied: subdiv:pg-wpd -> subdiv:pg-whm code PG-WHM |
| subdiv:ps-gza | iso3166_2 | (blank) | applied: subdiv:ps-gza -> adm1:ps-83478781b7121896376882 code  |
| adm1:mx-31927357b41082348713023 | iso3166_2 | MX-MEX | applied: adm1:mx-31927357b41082348713023 -> subdiv:mx-mex code MX-MEX |
| adm1:mx-31927357b79016588373767 | iso3166_2 | MX-CMX | applied: adm1:mx-31927357b79016588373767 -> subdiv:mx-cmx code MX-CMX |
| adm1:mx-31927357b79016588373767 | name | Ciudad de México | applied: subdiv:mx-cmx name 'Ciudad de México' |
| adm1:cn-43563684b97104103456250 | exclude | excluded (like CN-HK, CN-TW) | applied: CN Macau unit not in the new build |
| subdiv:ar-b | geometry/area | replace AR source (e.g. gbHumanitarian AR ADM1, IGN 2020, 24 units) | applied (source swap): AR-B now 305821.7 km2 (was 382936.6; Entre Rios separate) |
| iso:AR-E | missing_unit | Entre Ríos (AR-E) | applied (source swap): AR-E -> subdiv:ar-e 'Entre Ríos' 78404.9 km2 |
| iso:HU-BU | missing_unit | Budapest (HU-BU) | applied (source swap): HU-BU -> subdiv:hu-bu 'Budapest' 526.2 km2 |
| subdiv:hu-pe | geometry/area | ~6,393 km2 (excluding Budapest) | applied (source swap): HU-PE now 6388.7 km2 (was 6924.0; Budapest separate) |
| subdiv:ne-1 | geometry/name | split: Agadez NE-1, Tahoua NE-5 | applied (source swap): NE-1 subdiv:ne-1 'Agadez' 622215.6 km2 + NE-5 subdiv:ne-5 'Tahoua' 104839.4 km2 |
| subdiv:ne-2 | geometry/name | split: Diffa NE-2, Zinder NE-7 | applied (source swap): NE-2 subdiv:ne-2 'Diffa' 145073.2 km2 + NE-7 subdiv:ne-7 'Zinder' 146172.8 km2 |
| adm1:vn-63759600b5991530625500 | merge | merge into Bà Rịa–Vũng Tàu (VN-43) | applied: VN-43 = subdiv:vn-43 Bà Rịa–Vũng Tàu 1770.3 km2 (Con Dao merged) |
| adm1:vn-63759600b21811289888982 | iso3166_2 | VN-43 | applied: adm1:vn-63759600b21811289888982 -> subdiv:vn-43 code VN-43 |
| subdiv:dz-34 | name | Bordj Bou Arreridj | applied: subdiv:dz-34 name 'Bordj Bou Arreridj' |
| subdiv:ar-f | name | La Rioja | applied: subdiv:ar-f name 'La Rioja' |
| subdiv:np-p1 | name | Koshi Province | applied: subdiv:np-p1 name 'Koshi Province' |
| subdiv:np-p2 | name | Madhesh Province | applied: subdiv:np-p2 name 'Madhesh Province' |
| subdiv:na-ca | name | Zambezi | applied: subdiv:na-ca name 'Zambezi' |
| subdiv:do-07 | name | Elías Piña | applied: subdiv:do-07 name 'Elías Piña' |
| subdiv:do-19 | name | Hermanas Mirabal | applied: subdiv:do-19 name 'Hermanas Mirabal' |
| subdiv:eg-lx | name | Luxor Governorate | applied: subdiv:eg-lx name 'Luxor Governorate' |
| subdiv:eg-mn | name | Minya Governorate | applied: subdiv:eg-mn name 'Minya Governorate' |
| subdiv:mm-01 | name | Sagaing | applied: subdiv:mm-01 name 'Sagaing' |
| subdiv:mm-05 | name | Tanintharyi | applied: subdiv:mm-05 name 'Tanintharyi' |
| subdiv:tm-a | name | Ahal | applied: subdiv:tm-a name 'Ahal' |
| subdiv:ke-41 | name | Tharaka-Nithi | applied: subdiv:ke-41 name 'Tharaka-Nithi' |
| subdiv:sb-mk | name | Makira-Ulawa | applied: subdiv:sb-mk name 'Makira-Ulawa' |
| subdiv:ni-as | name | South Caribbean Coast Autonomous Region | applied: subdiv:ni-as name 'South Caribbean Coast Autonomous Region' |
| adm1:cn-43563684b64666899633249 | name | Ningxia Hui Autonomous Region | applied: subdiv:cn-nx name 'Ningxia Hui Autonomous Region' |
| adm1:cn-43563684b38891657012300 | name | Guangdong Province | applied: subdiv:cn-gd name 'Guangdong Province' |
| adm1:cn-43563684b38891657012300 | iso3166_2 | CN-GD | applied: adm1:cn-43563684b38891657012300 -> subdiv:cn-gd code CN-GD |
| adm1:cn-43563684b64666899633249 | iso3166_2 | CN-NX | applied: adm1:cn-43563684b64666899633249 -> subdiv:cn-nx code CN-NX |
| adm1:mt-83640313b37542325651352 | name | Saint Lawrence | applied: subdiv:mt-50 name 'Saint Lawrence' |
| adm1:mt-83640313b37542325651352 | iso3166_2 | MT-50 | applied: adm1:mt-83640313b37542325651352 -> subdiv:mt-50 code MT-50 |
| adm1:ne-87150794b47488127174201 | name | Dosso | applied (source swap): new unit subdiv:ne-3 named 'Dosso' |
| adm1:ne-87150794b47488127174201 | iso3166_2 | NE-3 | applied (source swap): NE-3 on subdiv:ne-3 'Dosso' |
| adm1:ws-40696546b94827234951055 | name | Fa'asaleleaga | applied: subdiv:ws-fa name "Fa'asaleleaga" |
| adm1:ws-40696546b94827234951055 | iso3166_2 | WS-FA | applied: adm1:ws-40696546b94827234951055 -> subdiv:ws-fa code WS-FA |
| adm1:ci-83157122b62906982633778 | name | Vallée du Bandama | applied: subdiv:ci-vb name 'Vallée du Bandama' |
| adm1:ci-83157122b62906982633778 | iso3166_2 | CI-VB | applied: adm1:ci-83157122b62906982633778 -> subdiv:ci-vb code CI-VB |
| adm1:sc-4304713b33324691861484 | name | Anse Boileau | applied: subdiv:sc-02 name 'Anse Boileau' |
| adm1:sc-4304713b33324691861484 | iso3166_2 | SC-02 | applied: adm1:sc-4304713b33324691861484 -> subdiv:sc-02 code SC-02 |
| adm1:sc-4304713b37030743125890 | name | Anse aux Pins | applied: subdiv:sc-01 name 'Anse aux Pins' |
| adm1:sc-4304713b37030743125890 | iso3166_2 | SC-01 | applied: adm1:sc-4304713b37030743125890 -> subdiv:sc-01 code SC-01 |
| adm1:sc-4304713b38530476923333 | name | Baie Lazare | applied: subdiv:sc-06 name 'Baie Lazare' |
| adm1:sc-4304713b38530476923333 | iso3166_2 | SC-06 | applied: adm1:sc-4304713b38530476923333 -> subdiv:sc-06 code SC-06 |
| adm1:sc-4304713b48375430986897 | name | Mont Buxton | applied: subdiv:sc-17 name 'Mont Buxton' |
| adm1:sc-4304713b48375430986897 | iso3166_2 | SC-17 | applied: adm1:sc-4304713b48375430986897 -> subdiv:sc-17 code SC-17 |
| adm1:sc-4304713b64732243105598 | name | Roche Caïman | applied: subdiv:sc-25 name 'Roche Caïman' |
| adm1:sc-4304713b64732243105598 | iso3166_2 | SC-25 | applied: adm1:sc-4304713b64732243105598 -> subdiv:sc-25 code SC-25 |
| adm1:sc-4304713b68430641477456 | name | Baie Sainte Anne | applied: subdiv:sc-07 name 'Baie Sainte Anne' |
| adm1:sc-4304713b68430641477456 | iso3166_2 | SC-07 | applied: adm1:sc-4304713b68430641477456 -> subdiv:sc-07 code SC-07 |
| adm1:sc-4304713b83277674209167 | name | Pointe Larue | applied: subdiv:sc-20 name 'Pointe Larue' |
| adm1:sc-4304713b83277674209167 | iso3166_2 | SC-20 | applied: adm1:sc-4304713b83277674209167 -> subdiv:sc-20 code SC-20 |
| adm1:sc-4304713b85899211000067 | name | Les Mamelles | applied: subdiv:sc-24 name 'Les Mamelles' |
| adm1:sc-4304713b85899211000067 | iso3166_2 | SC-24 | applied: adm1:sc-4304713b85899211000067 -> subdiv:sc-24 code SC-24 |
| adm1:sc-4304713b87843643892528 | name | Anse Etoile | applied: subdiv:sc-03 name 'Anse Etoile' |
| adm1:sc-4304713b87843643892528 | iso3166_2 | SC-03 | applied: adm1:sc-4304713b87843643892528 -> subdiv:sc-03 code SC-03 |
| adm1:sc-4304713b88598061182448 | name | Beau Vallon | applied: subdiv:sc-08 name 'Beau Vallon' |
| adm1:sc-4304713b88598061182448 | iso3166_2 | SC-08 | applied: adm1:sc-4304713b88598061182448 -> subdiv:sc-08 code SC-08 |
| adm1:sc-4304713b89376585633127 | name | Anse Royale | applied: subdiv:sc-05 name 'Anse Royale' |
| adm1:sc-4304713b89376585633127 | iso3166_2 | SC-05 | applied: adm1:sc-4304713b89376585633127 -> subdiv:sc-05 code SC-05 |
| adm1:sc-4304713b90252608075096 | name | Mont Fleuri | applied: subdiv:sc-18 name 'Mont Fleuri' |
| adm1:sc-4304713b90252608075096 | iso3166_2 | SC-18 | applied: adm1:sc-4304713b90252608075096 -> subdiv:sc-18 code SC-18 |
| adm1:sc-4304713b99490362371976 | name | Saint Louis | applied: subdiv:sc-22 name 'Saint Louis' |
| adm1:sc-4304713b99490362371976 | iso3166_2 | SC-22 | applied: adm1:sc-4304713b99490362371976 -> subdiv:sc-22 code SC-22 |
| adm1:sc-4304713b99498664822858 | name | English River (La Rivière Anglaise) | applied: subdiv:sc-16 name 'English River (La Rivière Anglaise)' |
| adm1:sc-4304713b99498664822858 | iso3166_2 | SC-16 | applied: adm1:sc-4304713b99498664822858 -> subdiv:sc-16 code SC-16 |
| adm1:sc-4304713b61373702137462 | name | La Digue and Inner Islands | applied: subdiv:sc-15 name 'La Digue and Inner Islands' |
| adm1:sc-4304713b61373702137462 | iso3166_2 | SC-15 | applied: adm1:sc-4304713b61373702137462 -> subdiv:sc-15 code SC-15 |
| adm1:sc-4304713b30823539589951 | name | Grand Anse Praslin | applied: subdiv:sc-14 name 'Grand Anse Praslin' |
| adm1:sc-4304713b30823539589951 | iso3166_2 | SC-14 | applied: adm1:sc-4304713b30823539589951 -> subdiv:sc-14 code SC-14 |
| adm1:sc-4304713b44273626822256 | name | Grand Anse Mahé | applied: subdiv:sc-13 name 'Grand Anse Mahé' |
| adm1:sc-4304713b44273626822256 | iso3166_2 | SC-13 | applied: adm1:sc-4304713b44273626822256 -> subdiv:sc-13 code SC-13 |
| adm1:sc-4304713b25967812410873 | name | Outer Islands | applied: adm1:sc-4304713b25967812410873 name 'Outer Islands' |
| adm1:pl-17162690b16879770934003 | iso3166_2 | PL-24 | applied: adm1:pl-17162690b16879770934003 -> subdiv:pl-24 code PL-24 |
| adm1:pl-17162690b18723007704312 | iso3166_2 | PL-28 | applied: adm1:pl-17162690b18723007704312 -> subdiv:pl-28 code PL-28 |
| adm1:pl-17162690b34878575347312 | iso3166_2 | PL-32 | applied: adm1:pl-17162690b34878575347312 -> subdiv:pl-32 code PL-32 |
| adm1:pl-17162690b37876665907262 | iso3166_2 | PL-04 | applied: adm1:pl-17162690b37876665907262 -> subdiv:pl-04 code PL-04 |
| adm1:pl-17162690b44985096553766 | iso3166_2 | PL-18 | applied: adm1:pl-17162690b44985096553766 -> subdiv:pl-18 code PL-18 |
| adm1:pl-17162690b67655395900928 | iso3166_2 | PL-12 | applied: adm1:pl-17162690b67655395900928 -> subdiv:pl-12 code PL-12 |
| adm1:pl-17162690b67719337891950 | iso3166_2 | PL-16 | applied: adm1:pl-17162690b67719337891950 -> subdiv:pl-16 code PL-16 |
| adm1:pl-17162690b69262761487853 | iso3166_2 | PL-06 | applied: adm1:pl-17162690b69262761487853 -> subdiv:pl-06 code PL-06 |
| adm1:pl-17162690b71775569625336 | iso3166_2 | PL-30 | applied: adm1:pl-17162690b71775569625336 -> subdiv:pl-30 code PL-30 |
| adm1:pl-17162690b77437931625010 | iso3166_2 | PL-22 | applied: adm1:pl-17162690b77437931625010 -> subdiv:pl-22 code PL-22 |
| adm1:pl-17162690b84565288021286 | iso3166_2 | PL-14 | applied: adm1:pl-17162690b84565288021286 -> subdiv:pl-14 code PL-14 |
| adm1:pl-17162690b86810837764805 | iso3166_2 | PL-10 | applied: adm1:pl-17162690b86810837764805 -> subdiv:pl-10 code PL-10 |
| adm1:pl-17162690b87710404837799 | iso3166_2 | PL-08 | applied: adm1:pl-17162690b87710404837799 -> subdiv:pl-08 code PL-08 |
| adm1:pl-17162690b9130125042960 | iso3166_2 | PL-02 | applied: adm1:pl-17162690b9130125042960 -> subdiv:pl-02 code PL-02 |
| adm1:ee-21999144b18638129154840 | iso3166_2 | EE-79 | applied: adm1:ee-21999144b18638129154840 -> subdiv:ee-79 code EE-79 |
| adm1:ee-21999144b24079073744872 | iso3166_2 | EE-81 | applied: adm1:ee-21999144b24079073744872 -> subdiv:ee-81 code EE-81 |
| adm1:ee-21999144b29728943841955 | iso3166_2 | EE-68 | applied: adm1:ee-21999144b29728943841955 -> subdiv:ee-68 code EE-68 |
| adm1:ee-21999144b44966158001622 | iso3166_2 | EE-56 | applied: adm1:ee-21999144b44966158001622 -> subdiv:ee-56 code EE-56 |
| adm1:ee-21999144b47767551937161 | iso3166_2 | EE-45 | applied: adm1:ee-21999144b47767551937161 -> subdiv:ee-45 code EE-45 |
| adm1:ee-21999144b6110370050072 | iso3166_2 | EE-52 | applied: adm1:ee-21999144b6110370050072 -> subdiv:ee-52 code EE-52 |
| adm1:ee-21999144b63985624838258 | iso3166_2 | EE-71 | applied: adm1:ee-21999144b63985624838258 -> subdiv:ee-71 code EE-71 |
| adm1:ee-21999144b65356680713058 | iso3166_2 | EE-87 | applied: adm1:ee-21999144b65356680713058 -> subdiv:ee-87 code EE-87 |
| adm1:ee-21999144b65964655866417 | iso3166_2 | EE-50 | applied: adm1:ee-21999144b65964655866417 -> subdiv:ee-50 code EE-50 |
| adm1:ee-21999144b8345617572164 | iso3166_2 | EE-60 | applied: adm1:ee-21999144b8345617572164 -> subdiv:ee-60 code EE-60 |
| adm1:ee-21999144b96472367616426 | iso3166_2 | EE-64 | applied: adm1:ee-21999144b96472367616426 -> subdiv:ee-64 code EE-64 |
| adm1:kp-3916807b2118550659035 | iso3166_2 | KP-10 | applied: adm1:kp-3916807b2118550659035 -> subdiv:kp-10 code KP-10 |
| adm1:kp-3916807b24987303688366 | iso3166_2 | KP-01 | applied: adm1:kp-3916807b24987303688366 -> subdiv:kp-01 code KP-01 |
| adm1:kp-3916807b42842403076429 | iso3166_2 | KP-14 | applied: adm1:kp-3916807b42842403076429 -> subdiv:kp-14 code KP-14 |
| adm1:kp-3916807b54689859523154 | iso3166_2 | KP-06 | applied: adm1:kp-3916807b54689859523154 -> subdiv:kp-06 code KP-06 |
| adm1:kp-3916807b5646338397672 | iso3166_2 | KP-04 | applied: adm1:kp-3916807b5646338397672 -> subdiv:kp-04 code KP-04 |
| adm1:kp-3916807b57216784573597 | iso3166_2 | KP-02 | applied: adm1:kp-3916807b57216784573597 -> subdiv:kp-02 code KP-02 |
| adm1:kp-3916807b59695090380014 | iso3166_2 | KP-08 | applied: adm1:kp-3916807b59695090380014 -> subdiv:kp-08 code KP-08 |
| adm1:kp-3916807b60771411413787 | iso3166_2 | KP-07 | applied: adm1:kp-3916807b60771411413787 -> subdiv:kp-07 code KP-07 |
| adm1:kp-3916807b66197610677259 | iso3166_2 | KP-09 | applied: adm1:kp-3916807b66197610677259 -> subdiv:kp-09 code KP-09 |
| adm1:kp-3916807b69422143587516 | iso3166_2 | KP-05 | applied: adm1:kp-3916807b69422143587516 -> subdiv:kp-05 code KP-05 |
| adm1:kp-3916807b80386364257881 | iso3166_2 | KP-03 | applied: adm1:kp-3916807b80386364257881 -> subdiv:kp-03 code KP-03 |
| adm1:lv-71098776b36836907015105 | iso3166_2 | LV-LPX | applied: adm1:lv-71098776b36836907015105 -> subdiv:lv-lpx code LV-LPX |
| adm1:lv-71098776b69315771541786 | iso3166_2 | LV-JUR | applied: adm1:lv-71098776b69315771541786 -> subdiv:lv-jur code LV-JUR |
| adm1:lv-71098776b72876713406332 | iso3166_2 | LV-JEL | applied: adm1:lv-71098776b72876713406332 -> subdiv:lv-jel code LV-JEL |
| adm1:lv-71098776b7836540053544 | iso3166_2 | LV-REZ | applied: adm1:lv-71098776b7836540053544 -> subdiv:lv-rez code LV-REZ |
| adm1:cl-47653553b66141875659978 | iso3166_2 | CL-LI | applied: adm1:cl-47653553b66141875659978 -> subdiv:cl-li code CL-LI |
| adm1:cl-47653553b77266651052380 | iso3166_2 | CL-AI | applied: adm1:cl-47653553b77266651052380 -> subdiv:cl-ai code CL-AI |
| adm1:cl-47653553b86325292267162 | iso3166_2 | CL-MA | applied: adm1:cl-47653553b86325292267162 -> subdiv:cl-ma code CL-MA |
| adm1:es-25490228b14384488423733 | iso3166_2 | ES-VC | applied: adm1:es-25490228b14384488423733 -> subdiv:es-vc code ES-VC |
| adm1:es-25490228b18225280299410 | iso3166_2 | ES-ML | applied: adm1:es-25490228b18225280299410 -> subdiv:es-ml code ES-ML |
| adm1:es-25490228b48808997991554 | iso3166_2 | ES-CE | applied: adm1:es-25490228b48808997991554 -> subdiv:es-ce code ES-CE |
| adm1:cn-43563684b19802372559419 | iso3166_2 | CN-XZ | applied: adm1:cn-43563684b19802372559419 -> subdiv:cn-xz code CN-XZ |
| adm1:cn-43563684b50492231896073 | iso3166_2 | CN-XJ | applied: adm1:cn-43563684b50492231896073 -> subdiv:cn-xj code CN-XJ |
| adm1:cn-43563684b59914390554750 | iso3166_2 | CN-GX | applied: adm1:cn-43563684b59914390554750 -> subdiv:cn-gx code CN-GX |
| adm1:cn-43563684b95381459098578 | iso3166_2 | CN-NM | applied: adm1:cn-43563684b95381459098578 -> subdiv:cn-nm code CN-NM |
| adm1:bj-11314189b98727282609866 | iso3166_2 | BJ-KO | applied: adm1:bj-11314189b98727282609866 -> subdiv:bj-ko code BJ-KO |
| adm1:cf-63714938b76474956810594 | iso3166_2 | CF-SE | applied: adm1:cf-63714938b76474956810594 -> subdiv:cf-se code CF-SE |
| adm1:cf-63714938b93412376758102 | iso3166_2 | CF-HS | applied: adm1:cf-63714938b93412376758102 -> subdiv:cf-hs code CF-HS |
| adm1:om-34121849b74132742221768 | iso3166_2 | OM-MA | applied (source swap): OM-MA on subdiv:om-ma 'Muscat' |
| adm1:om-34121849b8854015950868 | iso3166_2 | OM-ZU | applied (source swap): OM-ZU on subdiv:om-zu 'Dhofar' |
| adm1:kz-16772668b11242448457004 | iso3166_2 | KZ-15 | applied (source swap): KZ-15 on subdiv:kz-15 'Aktobe' |
| adm1:kz-16772668b64618180863447 | iso3166_2 | KZ-47 | applied (source swap): KZ-47 on subdiv:kz-47 'Mangystau' |
| adm1:kz-16772668b69662276924495 | iso3166_2 | KZ-11 | applied (source swap): KZ-11 on subdiv:kz-11 'Akmola' |
| adm1:kz-16772668b72218078944844 | iso3166_2 | KZ-31 | applied (source swap): KZ-31 on subdiv:kz-31 'Jambyl' |
| adm1:kz-16772668b75519035879642 | iso3166_2 | KZ-43 | applied (source swap): KZ-43 on subdiv:kz-43 'Kyzylorda' |
| adm1:kz-16772668b76678136902236 | iso3166_2 | KZ-39 | applied (source swap): KZ-39 on subdiv:kz-39 'Kostanay' |
| adm1:kz-16772668b79240574567699 | iso3166_2 | KZ-59 | applied (source swap): KZ-59 on subdiv:kz-59 'North Kazakhstan' |
| adm1:kz-16772668b81356436661636 | iso3166_2 | KZ-27 | applied (source swap): KZ-27 on subdiv:kz-27 'West Kazakhstan' |
| adm1:ly-10800210b20515568933500 | iso3166_2 | LY-WS | applied: adm1:ly-10800210b20515568933500 -> subdiv:ly-ws code LY-WS |
| adm1:ly-10800210b2800497533490 | iso3166_2 | LY-WD | applied: adm1:ly-10800210b2800497533490 -> subdiv:ly-wd code LY-WD |
| adm1:ir-17685810b20487167396081 | iso3166_2 | IR-10 | applied: adm1:ir-17685810b20487167396081 -> subdiv:ir-10 code IR-10 |
| adm1:ir-17685810b23440170667410 | iso3166_2 | IR-04 | applied: adm1:ir-17685810b23440170667410 -> subdiv:ir-04 code IR-04 |
| adm1:ir-17685810b3064942505232 | iso3166_2 | IR-12 | applied: adm1:ir-17685810b3064942505232 -> subdiv:ir-12 code IR-12 |
| adm1:ir-17685810b5034457967489 | iso3166_2 | IR-29 | applied: adm1:ir-17685810b5034457967489 -> subdiv:ir-29 code IR-29 |
| adm1:ir-17685810b58703616021829 | iso3166_2 | IR-28 | applied: adm1:ir-17685810b58703616021829 -> subdiv:ir-28 code IR-28 |
| adm1:ir-17685810b6126582797818 | iso3166_2 | IR-14 | applied: adm1:ir-17685810b6126582797818 -> subdiv:ir-14 code IR-14 |
| adm1:ir-17685810b65996934059620 | iso3166_2 | IR-11 | applied: adm1:ir-17685810b65996934059620 -> subdiv:ir-11 code IR-11 |
| adm1:ir-17685810b7382218659393 | iso3166_2 | IR-17 | applied: adm1:ir-17685810b7382218659393 -> subdiv:ir-17 code IR-17 |
| adm1:ir-17685810b81741200709170 | iso3166_2 | IR-03 | applied: adm1:ir-17685810b81741200709170 -> subdiv:ir-03 code IR-03 |
| adm1:ir-17685810b98247647047819 | iso3166_2 | IR-09 | applied: adm1:ir-17685810b98247647047819 -> subdiv:ir-09 code IR-09 |
| adm1:ir-17685810b10287014873220 | iso3166_2 | IR-02 | applied: adm1:ir-17685810b10287014873220 -> subdiv:ir-02 code IR-02 |
| iso:BW-FR | missing_unit | Francistown (BW-FR) | applied (source swap): BW-FR -> subdiv:bw-fr 'Francistown' 74.6 km2 |
| iso:BW-GA | missing_unit | Gaborone (BW-GA) | applied (source swap): BW-GA -> subdiv:bw-ga 'Gaborone' 250.7 km2 |
| iso:BW-JW | missing_unit | Jwaneng (BW-JW) | applied (source swap): BW-JW -> subdiv:bw-jw 'Jwaneng' 16.3 km2 |
| iso:BW-LO | missing_unit | Lobatse (BW-LO) | applied (source swap): BW-LO -> subdiv:bw-lo 'Lobatse' 44.7 km2 |
| iso:BW-SP | missing_unit | Selibe Phikwe (BW-SP) | applied (source swap): BW-SP -> subdiv:bw-sp 'Selibe Phikwe' 88.9 km2 |
| iso:BW-ST | missing_unit | Sowa Town (BW-ST) | applied (source swap): BW-ST -> subdiv:bw-st 'Sowa Town' 175.4 km2 |
| iso:ET-SI | missing_unit | Sidama (ET-SI) | applied (source swap): ET-SI -> subdiv:et-si 'Sidama' 6690.6 km2 |
| iso:ET-SW | missing_unit | Southwest Ethiopia Peoples (ET-SW) | applied (source swap): ET-SW -> subdiv:et-sw 'South West Ethiopia' 39035.8 km2 |
| iso:KG-GB | missing_unit | Bishkek Shaary (KG-GB) | applied (source swap): KG-GB -> subdiv:kg-gb 'Bishkek (city)' 150.3 km2 |
| iso:KG-GO | missing_unit | Osh Shaary (KG-GO) | applied (source swap): KG-GO -> subdiv:kg-go 'Osh (city)' 40.6 km2 |
| iso:ML-9 | missing_unit | Ménaka (ML-9) | applied (source swap): ML-9 -> subdiv:ml-9 'Menaka' 77915.3 km2 |
| iso:MZ-MPM | missing_unit | Maputo (MZ-MPM) | applied (source swap): MZ-MPM -> subdiv:mz-mpm 'Maputo City' 347.0 km2 |
| iso:TZ-31 | missing_unit | Songwe (TZ-31) | applied (source swap): TZ-31 -> subdiv:tz-31 'Songwe' 21698.8 km2 |

### medium (98)

By field: iso3166_2 10, missing_unit 8, name 77, source 3.

| id | field | proposed | result |
|---|---|---|---|
| adm1:cl-47653553b77266651052380 | name | Región de Aysén del General Carlos Ibáñez del Campo | applied: subdiv:cl-ai name 'Región de Aysén del General Carlos Ibáñez del Campo' |
| adm1:kz-16772668b60014547909303 | iso3166_2 | KZ-19 | applied (source swap): KZ-19 on subdiv:kz-19 'Almaty' |
| adm1:kz-16772668b31479154893463 | iso3166_2 | KZ-35 | applied (source swap): KZ-35 on subdiv:kz-35 'Karagandy' |
| adm1:kz-16772668b44102628557874 | iso3166_2 | KZ-63 | applied (source swap): KZ-63 on subdiv:kz-63 'East Kazakhstan' |
| adm1:kz-16772668b94173460365652 | iso3166_2 | KZ-61 | applied (source swap): KZ-61 on subdiv:kz-61 'Turkestan' |
| adm1:kz-16772668b94173460365652 | name | Turkistan Region | applied (source swap): new unit subdiv:kz-61 named 'Turkestan' |
| adm1:ly-10800210b74925506200485 | iso3166_2 | LY-BA | applied: adm1:ly-10800210b74925506200485 -> subdiv:ly-ba code LY-BA |
| adm1:ly-10800210b86029592505559 | iso3166_2 | LY-JI | applied: adm1:ly-10800210b86029592505559 -> subdiv:ly-ji code LY-JI |
| adm1:om-34121849b48568874604869 | iso3166_2 | (none until split: OM-SJ/OM-SS or OM-BJ/OM-BS) | applied (source swap): OM-SJ subdiv:om-sj 'Janūb ash Sharqīyah' 17442.9 km2 + OM-SS subdiv:om-ss 'Shamāl ash Sharqīyah' 15976.7 km2 |
| adm1:om-34121849b71010913728332 | iso3166_2 | (none until split: OM-SJ/OM-SS or OM-BJ/OM-BS) | applied (source swap): OM-BJ subdiv:om-bj 'Janūb al Bāţinah' 4307.8 km2 + OM-BS subdiv:om-bs 'Shamāl al Bāţinah' 7823.3 km2 |
| country:OM | source | replace with a source on the 11 governorates | applied: Natural Earth 10m admin-1 v5.1.1 (public domain), the 11 governorates (2011) - CSV rows country:OM / iso:OM-*  |
| country:NE | source | gbAuthoritative NE (8 regions) | applied: Natural Earth 10m admin-1 v5.1.1 (public domain), 8 regions incl. Agadez/Tahoua and Diffa/Zinder separate - CS |
| country:AR | source | gbHumanitarian AR (IGN/UNHCR 2020, 24 units) | applied: gbHumanitarian ARG (IGN + UNHCR 2020, 24 units, CC BY 3.0 IGO) - CSV row country:AR (medium) + subdiv:ar-b / i |
| adm1:gm-31243875b72482523363184 | iso3166_2 | GM-M (merge into Central River) | applied: subdiv:gm-m Central River 2966.8 km2 |
| adm1:gm-31243875b86283726287100 | iso3166_2 | GM-M (merge into Central River) | applied: subdiv:gm-m Central River 2966.8 km2 |
| subdiv:gm-l | name | Lower River | applied: subdiv:gm-l name 'Lower River' |
| subdiv:gm-u | name | Upper River | applied: subdiv:gm-u name 'Upper River' |
| subdiv:gm-n | name | North Bank | applied: subdiv:gm-n name 'North Bank' |
| subdiv:pt-01 | name | Aveiro | applied: subdiv:pt-01 name 'Aveiro' |
| subdiv:pt-04 | name | Bragança | applied: subdiv:pt-04 name 'Bragança' |
| subdiv:pt-05 | name | Castelo Branco | applied: subdiv:pt-05 name 'Castelo Branco' |
| subdiv:pt-06 | name | Coimbra | applied: subdiv:pt-06 name 'Coimbra' |
| subdiv:pt-09 | name | Guarda | applied: subdiv:pt-09 name 'Guarda' |
| subdiv:pt-10 | name | Leiria | applied: subdiv:pt-10 name 'Leiria' |
| subdiv:pt-11 | name | Lisboa | applied: subdiv:pt-11 name 'Lisboa' |
| subdiv:pt-12 | name | Portalegre | applied: subdiv:pt-12 name 'Portalegre' |
| subdiv:pt-14 | name | Santarém | applied: subdiv:pt-14 name 'Santarém' |
| subdiv:pt-15 | name | Setúbal | applied: subdiv:pt-15 name 'Setúbal' |
| subdiv:pt-16 | name | Viana do Castelo | applied: subdiv:pt-16 name 'Viana do Castelo' |
| subdiv:pt-17 | name | Vila Real | applied: subdiv:pt-17 name 'Vila Real' |
| subdiv:py-1 | name | Concepción | applied: subdiv:py-1 name 'Concepción' |
| subdiv:py-10 | name | Alto Paraná | applied: subdiv:py-10 name 'Alto Paraná' |
| subdiv:py-11 | name | Central | applied: subdiv:py-11 name 'Central' |
| subdiv:py-12 | name | Ñeembucú | applied: subdiv:py-12 name 'Ñeembucú' |
| subdiv:py-13 | name | Amambay | applied: subdiv:py-13 name 'Amambay' |
| subdiv:py-14 | name | Canindeyú | applied: subdiv:py-14 name 'Canindeyú' |
| subdiv:py-15 | name | Presidente Hayes | applied: subdiv:py-15 name 'Presidente Hayes' |
| subdiv:py-16 | name | Alto Paraguay | applied: subdiv:py-16 name 'Alto Paraguay' |
| subdiv:py-19 | name | Boquerón | applied: subdiv:py-19 name 'Boquerón' |
| subdiv:py-2 | name | San Pedro | applied: subdiv:py-2 name 'San Pedro' |
| subdiv:py-3 | name | Cordillera | applied: subdiv:py-3 name 'Cordillera' |
| subdiv:py-4 | name | Guairá | applied: subdiv:py-4 name 'Guairá' |
| subdiv:py-5 | name | Caaguazú | applied: subdiv:py-5 name 'Caaguazú' |
| subdiv:py-6 | name | Caazapá | applied: subdiv:py-6 name 'Caazapá' |
| subdiv:py-7 | name | Itapúa | applied: subdiv:py-7 name 'Itapúa' |
| subdiv:py-8 | name | Misiones | applied: subdiv:py-8 name 'Misiones' |
| subdiv:py-9 | name | Paraguarí | applied: subdiv:py-9 name 'Paraguarí' |
| subdiv:py-asu | name | Asunción | applied: subdiv:py-asu name 'Asunción' |
| subdiv:ro-b | name | București | applied: subdiv:ro-b name 'București' |
| subdiv:ro-bn | name | Bistrița-Năsăud | applied: subdiv:ro-bn name 'Bistrița-Năsăud' |
| subdiv:ro-br | name | Brăila | applied: subdiv:ro-br name 'Brăila' |
| subdiv:ro-bt | name | Botoșani | applied: subdiv:ro-bt name 'Botoșani' |
| subdiv:ro-bv | name | Brașov | applied: subdiv:ro-bv name 'Brașov' |
| subdiv:ro-cl | name | Călărași | applied: subdiv:ro-cl name 'Călărași' |
| subdiv:ro-cs | name | Caraș-Severin | applied: subdiv:ro-cs name 'Caraș-Severin' |
| subdiv:ro-ct | name | Constanța | applied: subdiv:ro-ct name 'Constanța' |
| subdiv:ro-cv | name | Covasna | applied: subdiv:ro-cv name 'Covasna' |
| subdiv:ro-db | name | Dâmbovița | applied: subdiv:ro-db name 'Dâmbovița' |
| subdiv:ro-gl | name | Galați | applied: subdiv:ro-gl name 'Galați' |
| subdiv:ro-gr | name | Giurgiu | applied: subdiv:ro-gr name 'Giurgiu' |
| subdiv:ro-hd | name | Hunedoara | applied: subdiv:ro-hd name 'Hunedoara' |
| subdiv:ro-hr | name | Harghita | applied: subdiv:ro-hr name 'Harghita' |
| subdiv:ro-il | name | Ialomița | applied: subdiv:ro-il name 'Ialomița' |
| subdiv:ro-mh | name | Mehedinți | applied: subdiv:ro-mh name 'Mehedinți' |
| subdiv:ro-mm | name | Maramureș | applied: subdiv:ro-mm name 'Maramureș' |
| subdiv:ro-ph | name | Prahova | applied: subdiv:ro-ph name 'Prahova' |
| subdiv:ro-sm | name | Satu Mare | applied: subdiv:ro-sm name 'Satu Mare' |
| subdiv:ro-sv | name | Suceava | applied: subdiv:ro-sv name 'Suceava' |
| subdiv:ro-tl | name | Tulcea | applied: subdiv:ro-tl name 'Tulcea' |
| subdiv:ro-tr | name | Teleorman | applied: subdiv:ro-tr name 'Teleorman' |
| subdiv:ro-vl | name | Vâlcea | applied: subdiv:ro-vl name 'Vâlcea' |
| subdiv:ro-vn | name | Vrancea | applied: subdiv:ro-vn name 'Vrancea' |
| subdiv:ro-vs | name | Vaslui | applied: subdiv:ro-vs name 'Vaslui' |
| adm1:sg-49756563b34226909336254 | name | West Region | applied: adm1:sg-49756563b34226909336254 name 'West Region' |
| adm1:sg-49756563b55738899153180 | name | North-East Region | applied: adm1:sg-49756563b55738899153180 name 'North-East Region' |
| adm1:sg-49756563b71725710252082 | name | Central Region | applied: adm1:sg-49756563b71725710252082 name 'Central Region' |
| adm1:sg-49756563b73572011151336 | name | North Region | applied: adm1:sg-49756563b73572011151336 name 'North Region' |
| adm1:sg-49756563b91384122076896 | name | East Region | applied: adm1:sg-49756563b91384122076896 name 'East Region' |
| subdiv:ni-mt | name | Matagalpa | applied: subdiv:ni-mt name 'Matagalpa' |
| subdiv:be-bru | name | Brussels-Capital Region | applied: subdiv:be-bru name 'Brussels-Capital Region' |
| subdiv:be-wal | name | Wallonia | applied: subdiv:be-wal name 'Wallonia' |
| subdiv:be-vlg | name | Flanders | applied: subdiv:be-vlg name 'Flanders' |
| subdiv:bd-b | name | Chattogram | applied: subdiv:bd-b name 'Chattogram' |
| subdiv:tt-mrc | name | Mayaro-Rio Claro | applied: subdiv:tt-mrc name 'Mayaro-Rio Claro' |
| subdiv:mx-que | name | Querétaro | applied: subdiv:mx-que name 'Querétaro' |
| subdiv:ph-00 | name | National Capital Region | applied: subdiv:ph-00 name 'National Capital Region' |
| subdiv:ph-15 | name | Cordillera Administrative Region | applied: subdiv:ph-15 name 'Cordillera Administrative Region' |
| subdiv:ph-14 | name | Bangsamoro Autonomous Region in Muslim Mindanao | applied: subdiv:ph-14 name 'Bangsamoro Autonomous Region in Muslim Mindanao' |
| subdiv:et-sn | name | Southern Nations, Nationalities, and Peoples' Region | applied: subdiv:et-sn name "Southern Nations, Nationalities, and Peoples' Region" |
| subdiv:tm-d | name | Daşoguz | applied: subdiv:tm-d name 'Daşoguz' |
| iso:FJ-R | missing_unit | Rotuma (FJ-R) | applied: FJ-R -> subdiv:fj-r 'Rotuma' 39.5 km2 (Natural Earth unit added) |
| iso:KZ-79 | missing_unit | Shymkent (KZ-79) | applied (source swap): KZ-79 -> subdiv:kz-79 'Shymkent (city)' 1165.1 km2 |
| iso:OM-BJ | missing_unit | Janūb al Bāţinah (OM-BJ) | applied (source swap): OM-BJ -> subdiv:om-bj 'Janūb al Bāţinah' 4307.8 km2 |
| iso:OM-BS | missing_unit | Shamāl al Bāţinah (OM-BS) | applied (source swap): OM-BS -> subdiv:om-bs 'Shamāl al Bāţinah' 7823.3 km2 |
| iso:OM-BU | missing_unit | Al Buraymī (OM-BU) | applied (source swap): OM-BU -> subdiv:om-bu 'Al Buraymī' 5652.4 km2 |
| iso:OM-MU | missing_unit | Musandam (OM-MU) | applied (source swap): OM-MU -> subdiv:om-mu 'Musandam' 1677.5 km2 |
| iso:OM-SJ | missing_unit | Janūb ash Sharqīyah (OM-SJ) | applied (source swap): OM-SJ -> subdiv:om-sj 'Janūb ash Sharqīyah' 17442.9 km2 |
| iso:OM-SS | missing_unit | Shamāl ash Sharqīyah (OM-SS) | applied (source swap): OM-SS -> subdiv:om-ss 'Shamāl ash Sharqīyah' 15976.7 km2 |

## Deferred (high + medium), with reasons

| conf | id | field | proposed | reason |
|---|---|---|---|---|
| high | subdiv:id-pa | geometry/area | ~82,680 km2 Papua after 2022 split; add ID-PD, ID-PE, ID-PS  | the 2022 Papua split (Papua Selatan/Tengah/Pegunungan, Papua Barat Daya) is in no free source on hand. geoBoundaries and Natural Earth are pre-2022; BIG national data would be needed |
| high | iso:DZ-49 | missing_unit | Timimoun (DZ-49) | the 10 wilayas created in 2019 (DZ-49..58) exist in no free source on the box: geoBoundaries gbOpen/gbHumanitarian and Natural Earth have only the 48 wilayas. An official ONS/INCT file would be needed |
| high | iso:DZ-50 | missing_unit | Bordj Badji Mokhtar (DZ-50) | the 10 wilayas created in 2019 (DZ-49..58) exist in no free source on the box: geoBoundaries gbOpen/gbHumanitarian and Natural Earth have only the 48 wilayas. An official ONS/INCT file would be needed |
| high | iso:DZ-51 | missing_unit | Ouled Djellal (DZ-51) | the 10 wilayas created in 2019 (DZ-49..58) exist in no free source on the box: geoBoundaries gbOpen/gbHumanitarian and Natural Earth have only the 48 wilayas. An official ONS/INCT file would be needed |
| high | iso:DZ-52 | missing_unit | Béni Abbès (DZ-52) | the 10 wilayas created in 2019 (DZ-49..58) exist in no free source on the box: geoBoundaries gbOpen/gbHumanitarian and Natural Earth have only the 48 wilayas. An official ONS/INCT file would be needed |
| high | iso:DZ-53 | missing_unit | In Salah (DZ-53) | the 10 wilayas created in 2019 (DZ-49..58) exist in no free source on the box: geoBoundaries gbOpen/gbHumanitarian and Natural Earth have only the 48 wilayas. An official ONS/INCT file would be needed |
| high | iso:DZ-54 | missing_unit | In Guezzam (DZ-54) | the 10 wilayas created in 2019 (DZ-49..58) exist in no free source on the box: geoBoundaries gbOpen/gbHumanitarian and Natural Earth have only the 48 wilayas. An official ONS/INCT file would be needed |
| high | iso:DZ-55 | missing_unit | Touggourt (DZ-55) | the 10 wilayas created in 2019 (DZ-49..58) exist in no free source on the box: geoBoundaries gbOpen/gbHumanitarian and Natural Earth have only the 48 wilayas. An official ONS/INCT file would be needed |
| high | iso:DZ-56 | missing_unit | Djanet (DZ-56) | the 10 wilayas created in 2019 (DZ-49..58) exist in no free source on the box: geoBoundaries gbOpen/gbHumanitarian and Natural Earth have only the 48 wilayas. An official ONS/INCT file would be needed |
| high | iso:DZ-57 | missing_unit | El Meghaier (DZ-57) | the 10 wilayas created in 2019 (DZ-49..58) exist in no free source on the box: geoBoundaries gbOpen/gbHumanitarian and Natural Earth have only the 48 wilayas. An official ONS/INCT file would be needed |
| high | iso:DZ-58 | missing_unit | El Meniaa (DZ-58) | the 10 wilayas created in 2019 (DZ-49..58) exist in no free source on the box: geoBoundaries gbOpen/gbHumanitarian and Natural Earth have only the 48 wilayas. An official ONS/INCT file would be needed |
| high | iso:ME-24 | missing_unit | Tuzi (ME-24) | Tuzi (2018) and Zeta (2022) are in no free source on hand. Natural Earth has 21 municipalities; geoBoundaries is also older |
| high | iso:ME-25 | missing_unit | Zeta (ME-25) | Tuzi (2018) and Zeta (2022) are in no free source on hand. Natural Earth has 21 municipalities; geoBoundaries is also older |
| high | iso:ML-10 | missing_unit | Taoudénit (ML-10) | Taoudénit is still inside Tombouctou in gbHumanitarian MLI 2015 (the newest free source); Natural Earth has 8 regions + Bamako |
| high | iso:MM-18 | missing_unit | Nay Pyi Taw (MM-18) | Naypyidaw Union Territory is in no free source on hand. Natural Earth has 14 states/regions; geoBoundaries puts it inside Mandalay |
| high | iso:MR-13 | missing_unit | Nouakchott Ouest (MR-13) | Nouakchott Nord/Ouest/Sud: Natural Earth and geoBoundaries have only one Nouakchott unit. gbHumanitarian MRT was fetched, but its 3 units are not split the same way, so it was not used |
| high | iso:MR-14 | missing_unit | Nouakchott Nord (MR-14) | Nouakchott Nord/Ouest/Sud: Natural Earth and geoBoundaries have only one Nouakchott unit. gbHumanitarian MRT was fetched, but its 3 units are not split the same way, so it was not used |
| high | iso:MR-15 | missing_unit | Nouakchott Sud (MR-15) | Nouakchott Nord/Ouest/Sud: Natural Earth and geoBoundaries have only one Nouakchott unit. gbHumanitarian MRT was fetched, but its 3 units are not split the same way, so it was not used |
| high | iso:NA-KE | missing_unit | Kavango East (NA-KE) | Kavango East/West (2013): geoBoundaries gbOpen NAM and Natural Earth both still have a single Kavango (and Caprivi) |
| high | iso:NA-KW | missing_unit | Kavango West (NA-KW) | Kavango East/West (2013): geoBoundaries gbOpen NAM and Natural Earth both still have a single Kavango (and Caprivi) |
| high | iso:PA-NT | missing_unit | Naso Tjër Di (PA-NT) | Naso Tjër Di comarca (2020): the only free file with it (gbHumanitarian PAN) is GADM-derived (non-commercial licence), so not used. Natural Earth lacks it |
| high | iso:SC-26 | missing_unit | Ile Perseverance I (SC-26) | Ile Perseverance I/II (2021) are in no free source on hand. Natural Earth has 25-26 older districts |
| high | iso:SC-27 | missing_unit | Ile Perseverance II (SC-27) | Ile Perseverance I/II (2021) are in no free source on hand. Natural Earth has 25-26 older districts |
| high | iso:SL-NW | missing_unit | North Western (SL-NW) | North West Province (2017): gbHumanitarian SLE was fetched, but its 5 units do not include it (Natural Earth has 4 provinces) |
| high | iso:TM-S | missing_unit | Aşgabat (TM-S) | Ashgabat city is in no free source on hand. Natural Earth has 5 welayats; gbOpen also has 5 |
| high | iso:TT-ARI | missing_unit | Arima (TT-ARI) | Arima: the Natural Earth version has Arima but splits Tobago into 2 non-ISO units (ISO has TT-TOB), and gbHumanitarian TTO is GADM-derived (non-commercial). Swapping would lose TT-TOB |
| medium | country:LY | source | replace with a source on the 2007 22-district map | the current 22 districts (2007) vs the 2001 set: geoBoundaries and Natural Earth have the same outdated units |
| medium | subdiv:mh-kil | geometry/bbox | Bikini & Kili (Kili Island ~169.12E 5.64N) | the Kili bbox fix needs the island geometry, which gbOpen MHL places wrongly (IoU vs LSIB 0.017 for the whole country). Needs a better MHL source |
| medium | subdiv:kr-26 | geometry/area | ~770 km2 | Gyeongsangbuk-do vs Daegu (Gunwi 2023 transfer) is not in any free source on hand |
| medium | country:AZ | adm1_level | ISO level: 66 rayons + 11 cities (70 top-level) | changing the ADM1 level is open question 3 for G (report world-adm1-check); not done without his decision |
| medium | country:MK | adm1_level | ISO level: 80 municipalities | changing the ADM1 level is open question 3 for G (report world-adm1-check); not done without his decision |
| medium | country:SI | adm1_level | ISO level: 212 municipalities | changing the ADM1 level is open question 3 for G (report world-adm1-check); not done without his decision |
| medium | country:GR | adm1_level | 13 regions (GR-A..M) + Mount Athos GR-69 | changing the ADM1 level is open question 3 for G (report world-adm1-check); not done without his decision |
| medium | country:PS | adm1_level | ISO level: 16 governorates | changing the ADM1 level is open question 3 for G (report world-adm1-check); not done without his decision |
| medium | iso:KP-13 | missing_unit | Raseon (KP-13) | Natural Earth has Rasŏn (KP-13) but no Nampho (KP-14) and no Kaesŏng (KP-15), so a swap would lose a unit. geoBoundaries lacks KP-13/15 |
| medium | iso:KP-15 | missing_unit | Kaeseong (KP-15) | Natural Earth has Rasŏn (KP-13) but no Nampho (KP-14) and no Kaesŏng (KP-15), so a swap would lose a unit. geoBoundaries lacks KP-13/15 |
| medium | iso:KZ-10 | missing_unit | Abay oblysy (KZ-10) | the 2022 oblasts Abai, Jetisu and Ulytau are in no free source: gbHumanitarian KAZ 2019 and Natural Earth predate them |
| medium | iso:KZ-33 | missing_unit | Zhetisū oblysy (KZ-33) | the 2022 oblasts Abai, Jetisu and Ulytau are in no free source: gbHumanitarian KAZ 2019 and Natural Earth predate them |
| medium | iso:KZ-62 | missing_unit | Ulytaū oblysy (KZ-62) | the 2022 oblasts Abai, Jetisu and Ulytau are in no free source: gbHumanitarian KAZ 2019 and Natural Earth predate them |
| medium | iso:TH-S | missing_unit | Phatthaya (TH-S) | Pattaya special city: no free source has it as a separate unit |

## Skipped

**DB rows, not part of the boundary files (9):** dex.org (subdivision:tw-*) missing_rows (high); subdivision:nl-bq3 wikidata_q (high); subdivision:nl-sx wikidata_q (high); subdivision:ua-40 wikidata_q (high); subdivision:bq-bo wikidata_q (high); subdivision:ar-z wikidata_q (high); subdivision:bq-sa wikidata_q (high); subdivision:ch-be wikidata_q (high); dex.org subdivision:* map_bbox map_bbox (medium).

These are already staged in local DB `udx_staged_20261101` by the corrections-20261101 run where applicable. Writing them to Neon needs G.

**Low confidence (130), not applied (rule: high and medium only):**

By field: adm1_level 4, area_km2 2, iso3166_2 8, missing_unit 24, review 1, units 3, wikidata_q 88.

| id | field | proposed |
|---|---|---|
| adm1:ly-10800210b39782956615971 | iso3166_2 | LY-WA |
| adm1:ly-10800210b44488917334986 | iso3166_2 | LY-DR |
| adm1:ly-10800210b53685260454781 | iso3166_2 | LY-TB |
| adm1:ly-10800210b65194490964920 | iso3166_2 | LY-NL |
| adm1:ly-10800210b39461050964926 | iso3166_2 | LY-JG |
| adm1:gm-31243875b42421745591684 | iso3166_2 | GM-W (merge Brikama+Kanifing) or keep LGAs |
| adm1:gm-31243875b88426941804625 | iso3166_2 | GM-W (merge Brikama+Kanifing) or keep LGAs |
| adm1:ir-17685810b76974127550435 | review | merge into Golestan (IR-27) or Mazandaran (IR-02) after check |
| subdiv:ua-40 | area_km2 | ~864 km2 |
| subdiv:ar-c | area_km2 | ~203 km2 |
| country:MC | adm1_level | ISO level: 17 quarters |
| country:MG | adm1_level | keep regions; ISO still lists 6 former provinces |
| country:SG | adm1_level | keep; ISO lists 5 CDC districts SG-01..05 |
| country:ST | adm1_level | ISO level: 6 districts + Príncipe |
| country:VN | units | 34 provincial units (28 provinces + 6 cities) under Resolution 202/2025/QH15, in |
| country:BF | units | 17 regions with new names (decrees of Jul/Aug 2025) |
| subdiv:et-sn | units | split 2023 into Central Ethiopia and South Ethiopia regions |
| adm1:lb-68408151b4671352582534 | iso3166_2 | (none; ISO lacks Keserwan-Jbeil governorate, 2017) |
| iso:HU-BC | missing_unit | Békéscsaba (HU-BC) |
| iso:HU-DE | missing_unit | Debrecen (HU-DE) |
| iso:HU-DU | missing_unit | Dunaújváros (HU-DU) |
| iso:HU-EG | missing_unit | Eger (HU-EG) |
| iso:HU-ER | missing_unit | Érd (HU-ER) |
| iso:HU-GY | missing_unit | Győr (HU-GY) |
| iso:HU-HV | missing_unit | Hódmezővásárhely (HU-HV) |
| iso:HU-KM | missing_unit | Kecskemét (HU-KM) |
| iso:HU-KV | missing_unit | Kaposvár (HU-KV) |
| iso:HU-MI | missing_unit | Miskolc (HU-MI) |
| iso:HU-NK | missing_unit | Nagykanizsa (HU-NK) |
| iso:HU-NY | missing_unit | Nyíregyháza (HU-NY) |
| iso:HU-PS | missing_unit | Pécs (HU-PS) |
| iso:HU-SD | missing_unit | Szeged (HU-SD) |
| iso:HU-SF | missing_unit | Székesfehérvár (HU-SF) |
| iso:HU-SH | missing_unit | Szombathely (HU-SH) |
| iso:HU-SK | missing_unit | Szolnok (HU-SK) |
| iso:HU-SN | missing_unit | Sopron (HU-SN) |
| iso:HU-SS | missing_unit | Szekszárd (HU-SS) |
| iso:HU-ST | missing_unit | Salgótarján (HU-ST) |
| iso:HU-TB | missing_unit | Tatabánya (HU-TB) |
| iso:HU-VM | missing_unit | Veszprém (HU-VM) |
| iso:HU-ZE | missing_unit | Zalaegerszeg (HU-ZE) |
| iso:RS-KM | missing_unit | policy decision: Kosovo (RS-KM per ISO; XK user-assigned) has no ADM1 and no cou |
| subdivision:si-016 | wikidata_q | 279072/3107121 |
| subdivision:si-033 | wikidata_q | 241462/13378373 |
| subdivision:si-049 | wikidata_q | 556210/15283322 |
| subdivision:si-052 | wikidata_q | 1021/3441893 |
| subdivision:si-106 | wikidata_q | 15913/3502521 |
| subdivision:si-113 | wikidata_q | 15917/11211457 |
| subdivision:si-114 | wikidata_q | 15919/13378155 |
| subdivision:si-138 | wikidata_q | 2068600/13378292 |
| subdivision:vn-03 | wikidata_q | 36685 |
| subdivision:vn-06 | wikidata_q | 36349 |
| subdivision:vn-14 | wikidata_q | 36015 |
| subdivision:vn-24 | wikidata_q | 23533 |
| subdivision:vn-27 | wikidata_q | 33356 |
| subdivision:vn-36 | wikidata_q | 36903 |
| subdivision:vn-40 | wikidata_q | 36869 |
| subdivision:vn-47 | wikidata_q | 36576 |
| subdivision:vn-52 | wikidata_q | 33272 |
| subdivision:vn-53 | wikidata_q | 36404 |
| subdivision:vn-54 | wikidata_q | 36367 |
| subdivision:vn-55 | wikidata_q | 36658 |
| subdivision:vn-57 | wikidata_q | 36866 |
| subdivision:vn-67 | wikidata_q | 36907 |
| subdivision:vn-70 | wikidata_q | 27566 |
| subdivision:vn-72 | wikidata_q | 36723 |
| subdivision:it-82 | wikidata_q | 1460/134470541 |
| subdivision:no-38 | wikidata_q | 56405721 |
| subdivision:no-54 | wikidata_q | 52600648 |
| subdivision:pe-cal | wikidata_q | 2071352/2634400 |
| subdivision:vn-20 | wikidata_q | 36681 |
| subdivision:vn-28 | wikidata_q | 36315 |
| subdivision:vn-31 | wikidata_q | 36693 |
| subdivision:vn-32 | wikidata_q | 36725 |
| subdivision:vn-41 | wikidata_q | 26573 |
| subdivision:vn-43 | wikidata_q | 36874 |
| subdivision:vn-46 | wikidata_q | 36666 |
| subdivision:vn-50 | wikidata_q | 33366 |
| subdivision:vn-51 | wikidata_q | 36615 |
| subdivision:vn-58 | wikidata_q | 36672 |
| subdivision:vn-61 | wikidata_q | 36729 |
| subdivision:vn-63 | wikidata_q | 36413 |
| subdivision:vn-73 | wikidata_q | 36320 |
| subdivision:kr-29 | wikidata_q | 41283 |
| subdivision:tv-nit | wikidata_q | 475219/17578833 |
| subdivision:si-040 | wikidata_q | 15877/12042076 |
| subdivision:et-sn | wikidata_q | 203193 |
| subdivision:lv-102 | wikidata_q | 432596 |
| subdivision:mg-f | wikidata_q | 841197 |
| subdivision:mg-m | wikidata_q | 669259 |
| subdivision:mg-u | wikidata_q | 162020 |
| subdivision:si-044 | wikidata_q | 1012996/3435496 |
| subdivision:si-076 | wikidata_q | 999584/1917707 |
| subdivision:si-090 | wikidata_q | 1382/565170 |
| subdivision:si-096 | wikidata_q | 15906/3441808 |
| subdivision:si-137 | wikidata_q | 1809612/13378288 |
| subdivision:si-189 | wikidata_q | 510040/13378299 |
| subdivision:si-202 | wikidata_q | 1015849/3441796 |
| subdivision:ad-07 | wikidata_q | 1863/2522163 |
| subdivision:az-agm | wikidata_q | 201647/540844 |
| subdivision:cd-kc | wikidata_q | 209706/6702952 |
| subdivision:cd-ks | wikidata_q | 255655 |
| subdivision:ph-14 | wikidata_q | 13708 |
| subdivision:no-30 | wikidata_q | 56407178 |
| subdivision:bi-bl | wikidata_q | 645043 |
| subdivision:bi-ky | wikidata_q | 720848 |
| subdivision:bi-mu | wikidata_q | 671086 |
| subdivision:bi-ng | wikidata_q | 720852 |
| subdivision:bi-rt | wikidata_q | 822566 |
| subdivision:bi-ry | wikidata_q | 822578 |
| subdivision:gr-e | wikidata_q | 166919/22807284 |
| subdivision:bi-my | wikidata_q | 822571 |
| subdivision:kr-46 | wikidata_q | 41161 |
| subdivision:bi-bb | wikidata_q | 460538 |
| subdivision:bi-bm | wikidata_q | 1816580 |
| subdivision:bi-br | wikidata_q | 431385 |
| subdivision:bi-ca | wikidata_q | 645033 |
| subdivision:bi-ci | wikidata_q | 505596 |
| subdivision:bi-ki | wikidata_q | 600840 |
| subdivision:bi-kr | wikidata_q | 735463 |
| subdivision:bi-ma | wikidata_q | 823740 |
| subdivision:bs-rc | wikidata_q | 1859950/21713441 |
| subdivision:bi-mw | wikidata_q | 847718 |
| subdivision:ci-mg | wikidata_q | 20980366 |
| subdivision:mc-sr | wikidata_q | 99324616 |
| subdivision:me-20 | wikidata_q | 189969/3305169 |
| subdivision:mg-a | wikidata_q | 639418 |
| subdivision:mg-d | wikidata_q | 656073 |
| subdivision:mg-t | wikidata_q | 489821 |
| subdivision:ng-an | wikidata_q | 117714/135162818 |

## Id changes vs gbmix_20261031

`world/adm1/gbmix_20261101/world_adm1_gbmix_20261101_id_changes.csv` has 143 rows: added 20, id_changed 112, removed 3, split 8.

- Most `id_changed` rows are uncoded units that gained an ISO code, so `adm1:xx-<shapeid>` becomes `subdiv:xx-yy`. The PG swap also lands here.
- `split` rows: NE-1/NE-2 and OM Al Batinah/Ash Sharqiyah, each into 2 units.
- `removed` rows: CN Macau, GM Kuntaur and VN Côn Đảo (merged or excluded).
- Anything in the app or DB that points at the old ids (e.g. `org.map_bbox` or geo links) must be remapped at promotion.

## Notes and flags

- TZ: gbHumanitarian leaves out lakes Victoria, Tanganyika and Nyasa, so lake-shore regions are smaller and IoU vs LSIB is 0.938. The units and codes are correct; only the lake water is gone.
- KZ-61 is named "Turkestan" (new source). The CSV proposed "Turkistan Region", which is the same unit.
- The previous 2026-11-01 staged file-edit copy `gbmix_20261031_staged-corrections-20261101` is left as it is. This build supersedes it for the file layer.
- Process: build logs are in `logs/adm1/fix_20261101/`; the per-row outcome is `build/world/adm1/fix_20261101/rows_final.csv`; the per-change log is `fixlog_gbmix_20261101.json`. Earlier attempts were moved to `build/world/adm1/fix_20261101/superseded/` (nothing deleted). All per-country builds ran under `ulimit -v 3 GB`, one country at a time, with peak RSS ≤ 0.42 GB.

## Open decisions for G

1. **Promote `gbmix_20261101`?** It replaces `gbmix_20261031` as the shipped world ADM1 (PMTiles + by_country + index), with the id changes above. Promotion, any DB remap of old ids, and any deploy need your OK.
1. **Neon write** of the 9 DB rows (TW subdivisions, Wikidata ids, map_bbox), already staged locally in `udx_staged_20261101`.
1. **ADM1 level for AZ, MK, SI, GR, PS** (open question 3 from the check report): stay at the current level or switch to ISO's level.
1. **Natural Earth as a source**: it is used for NE and OM (public domain, coarser 1:10m). OK to keep, or prefer a national source later?
1. **TZ without lakes**: accept, or go back to gbOpen TZ (lakes included, Songwe missing)?
1. **Missing new units with no free source**: DZ 10 wilayas, ID Papua 2022 split, KZ 2022 oblasts, ML Taoudénit, MR Nouakchott ×3, NA Kavango E/W, ME Tuzi/Zeta, MM Naypyidaw, SC, SL-NW, TM-S, TT-ARI, PA-NT, KP-13/15, TH-S, LY 2007 districts. Should we look for official national files, accept a licence (GADM/SALB non-commercial: not recommended), or leave them as they are?
1. **Kosovo, and the newer VN 34-province / BF 17-region / ET SNNPR changes** (from the check report): which structure should Ultredex show?
1. **Display-name style**: the new OM units use ISO names (Janūb al Bāţinah …) while older units use English-style names (Muscat, Al Wusta). Choose one style per country?
