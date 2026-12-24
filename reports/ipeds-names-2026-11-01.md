# IPEDS names: mojibake / broken-encoding audit (2026-11-01)

Read-only audit of every IPEDS-derived text field in Ultredex. No database writes, no DDL, no Neon, no edits to existing files.
Output: `review/ipeds-name-corrections-2026-11-01.csv` (95 lines: header + 93 recommended + 1 low). Scratch scripts and dumps are in `work/ipeds-names-20261101/`.

## Scope (what counts as IPEDS data)
- `ultredex_main` (local, port 5544): **5,731 orgs** linked to an IPEDS UNITID. 2,450 are keyed `ipeds:<unitid>` (src 1, from v3). 3,281 are `wikidata:Q…` colleges with a `dex.org_ident` sch 8 (ipeds) row.
  - Fields scanned: `dex.org.name`, `description`, `website`, and every string inside `meta` (system_name, sector_label, carnegie_basic_label, highest_offering, website…).
  - `dex.org_alias`: **0 rows** for these orgs. IALIAS is not loaded. `dex.org_location`: **0 rows**. `dex.change`: 11,487 rows on these subjects, none contain mojibake.
- Points: these orgs' locations live in the static pack `static/points/org_location-establishment-main-20261029.tsv.gz` (one point per org, 5,731 rows, source `v3-neon-2026-10-20`). Columns scanned: `name` (empty for all 5,731) and `address`.
- Raw source: `cache/ipeds/HD2024.csv` (6,072 rows) and `HD2023.csv` (6,163 rows). Both are **valid UTF-8 with BOM**. Fields scanned: INSTNM, IALIAS, ADDR, CITY, CHFNM, CHFTITLE, F1SYSNAM, COUNTYNM, all URL fields, EIN/UEIS/OPEID/CLOSEDAT. All 5,731 DB rows match a HD2024 UNITID.

## Method
1. Classify each string as one of the following:
   - Latin-1/cp1252 double-encoding: `[\u00c2-\u00f4][\u0080-\u00bf]`, and the string round-trips strictly through `s.encode('latin-1').decode('utf-8')`. This is the same rule as `demojibake()` in `tools/export_snapshot.py`.
   - U+FFFD
   - C0/C1 control characters
   - `?` between letters
   - internal runs of 2 or more spaces
   - leading/trailing whitespace
   - correct non-ASCII (reported for review only)
   - URL query `?` is ignored.
2. Compare each DB value with HD2024: org name with INSTNM, point address with "ADDR, CITY, STABBR, ZIP", and meta.system_name with F1SYSNAM.
3. Verify against NCES College Navigator (`https://nces.ed.gov/collegenavigator/?id=<unitid>`, fetched 2026-10-31 ~10:05 PM ET) and, for the system name, the institution's own catalog.

Confidence ratings:
- **High:** repair is an exact round-trip **and** equals the raw NCES file and College Navigator; or the change is whitespace-only with letters identical to the source.
- **Medium:** the source itself is defective and the fix comes from the institution's own published name.
- **Low:** unverifiable.

## Results: counts by type
| Where | Type | Hits | Recommended |
|---|---|---|---|
| dex.org.name | Latin-1 double-encoding (`Ã­` for `í`) | 2 | 2 high |
| static pack point address | Latin-1 double-encoding (`Ã³` for `ó`) | 1 | 1 high |
| dex.org.name | internal double space | 8 (6 ipeds-keyed, 2 wikidata-keyed) | 8 high |
| static pack point address | internal double/multiple spaces | 81 | 81 high (17 of them look like a joined 2nd address line) |
| dex.org.meta.system_name | `?` substituted for apostrophe | 1 | 1 medium |
| any | U+FFFD, control chars, edge whitespace, cp1252-only mojibake | 0 | – |
| raw HD2024 only (not loaded) | odd `„` (U+201E) in IALIAS | 1 | 1 low (nothing to apply) |

**Totals: 92 high, 1 medium, 1 low.** Of the 93 recommended rows, 3 are true encoding repairs, 89 are whitespace-only and 1 is a `?` fix.

The strict round-trip check across **all** 137078 `dex.org` names finds only the 2 IPEDS names, so there are no other DB-wide name hits.

**The raw IPEDS files are correct.** HD2024/HD2023 hold `Cinematografía`, `Juana Díaz` and `Bayamón` correctly in UTF-8. The mojibake was introduced upstream when v3 loaded the BOM-prefixed UTF-8 CSV as Latin-1 (both the ipeds org names and the v3 point pack). The double spaces and the `Manufacturer?s` are present in NCES's own data. College Navigator HTML carries the same double spaces, which browsers render as one.

## Examples
- `ipeds:430935` name: `Colegio de CinematografÃ­a Artes y Television` → `Colegio de Cinematografía Artes y Television` (high; HD2024 INSTNM and College Navigator agree. "Television" has no accent in the official name, so it is kept.)
- `ipeds:449135` name: `Dewey University-Juana DÃ­az` → `Dewey University-Juana Díaz` (high; HD2024 and College Navigator agree)
- `wikidata:Q4570883` (unitid 241225, Universidad Central de Bayamon) point address: `…Barrio Hato Tejas, BayamÃ³n, PR, 00960-1725` → `…Bayamón…` (high; HD2024 CITY and College Navigator agree. The institution's official name is "Bayamon" with no accent, so the name is unchanged.)
- `wikidata:Q5203187` (190716) name `D'Youville  University` → `D'Youville University`; `ipeds:210711` `The  Beauty Institute` → `The Beauty Institute` (high, whitespace)
- `wikidata:Q7196285` (177302, Pinnacle Career Institute) meta.system_name `Manufacturer?s Technical Institutes, Inc` → `Manufacturers Technical Institutes, Inc` (medium). HD2024 F1SYSNAM has the same `?`. PCI's catalogs (https://www.pinnacleapps.com/pcitrainingweb/pci_catalog.pdf, Statement of Legal Control) spell it "Manufacturers Technical Institutes, Inc." with no apostrophe.
- Address whitespace: `341 Tigert Hall  300 SW 13th St, Gainesville…` → single space. A comma would read better, but it is not proposed because it is not in the source.
- Low: HD2024 IALIAS for 161509 is `MECA&D „  Meca „ Portland School of Art`. The `„` is probably a lost separator in NCES's data. IALIAS is not stored in ultredex_main, so there is nothing to apply.

## Notes / odd things
- The exporter already repairs the 2 names at export time (`demojibake` on `dex.org.name`), and its `name_ws` rule collapses name whitespace. Published snap `udx045` has no `Ã` anywhere. However, the exporter does **not** run `demojibake` on static-pack point `name`/`address`. Today that is harmless because the udx045 snapshot does not publish those addresses, but if addresses are published later, `BayamÃ³n` (241225) and one non-IPEDS store label, `Starbucks SECURE ACCESS G-Man CafÃ©` (wikidata:Q37158), would leak. The pack-wide scan found only these 2 strings.
- 449135 Dewey University-Juana Díaz is not in the udx045 subset, so its repair could not be confirmed in published output. 430935 is confirmed repaired in `search/dex.*.json` and `p/05.*.json`.
- IPEDS official names often lack Spanish accents (`Universidad Central de Bayamon`, `…-Mayaguez`, `Television`). These are NCES's official spellings, not encoding damage, so no change is proposed.
- 12 HD2024 rows have an empty ADDR. The pack correctly stores "City, ST, ZIP" for them; no issue.
- The 2 wikidata-keyed colleges with double-space names (D'Youville, Clayton State) took their name verbatim from IPEDS.

## Applying (not done)
Nothing was written. If G approves:
- Change the 11 `dex.org` rows (2 encoding repairs + 8 whitespace names + 1 meta.system_name).
- Fix the 82 point addresses in a new static pack version; never edit the existing pack in place.
- A durable alternative is to have the exporter apply `demojibake` to pack point name/address as well.

## Log
- 2026-10-31 10:07 PM ET (America/New_York): audit done locally, read-only. 5,731 IPEDS-linked orgs plus 5,731 pack points plus HD2023/HD2024 scanned. 92 high / 1 medium / 1 low; files `reports/ipeds-names-2026-11-01.md`, `review/ipeds-name-corrections-2026-11-01.csv`, scratch `work/ipeds-names-20261101/`.
