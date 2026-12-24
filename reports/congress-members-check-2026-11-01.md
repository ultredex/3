# US Congress members check — 2026-11-01

Run: Sun Nov 1, 2026, 2:02–2:15 AM ET, box only. Nothing applied. No Neon, no DB writes, no pushes, no messages.
Corrections: `review/congress-member-corrections-2026-11-01.csv` (115 rows, every row cites its source). Work scripts: `work/congress-check-20261101/` (cmp*.py, gen.py).

## What was checked
- Ultredex inputs: `/workspace/people/congress_member_terms.csv` (2,995 term rows, 975 people, built Oct 20), `congress_candidates_source.csv`, `r2s-copy/senate_photos_manifest.csv`, exporter `app-fix21/tools/export_snapshot.py` (people block ~L1013–1301).
- Shipped people list: `app-fix21/public/snap/udx045/search/people.80693643.json` (2,933 people: 978 bioguide, 1,724 fec, 231 cand), plus the 2,933 person profiles in `udx045/p/*.json`.
- Sources downloaded today (read-only) into `raw/people/check-20261101/`, sha256 in `sha256sums.txt`:
  - congress-legislators `legislators-current.yaml` sha256 `fcd8e7f3b8b8286d99056a2be95907c7f6bce4d2dce069a074aa2f6970ecc717`; `legislators-historical.yaml` `ea7a1e35e7854418033b155420b522d3cefffc9763b67d7044cde45b8e49a355` (main @ 15530b7d62, Oct 24, 2026 7:56 AM ET).
  - Clerk `MemberData.xml` (publish-date Oct 1, 2026; identical to the copy People used), Clerk Vacancies page, Resigned.pdf, Deceased.pdf (Oct 1).
  - senate.gov `senators_cfm.xml` (last_updated Oct 8, 2026).
  - FEC API candidate records (free DEMO_KEY, about 25 calls), saved under `fec-api/`.

## Result in one line
The **membership itself is correct**: all 539 current members (439 House incl. 6 delegates/RC, 100 Senate) match congress-legislators, the Clerk and senate.gov on bioguide id, state, district, class and party. There are no bad bioguide ids, no mojibake, and the territories are right. The problems are in the **candidate side and the exporter**: duplicate people, wrong FEC ids taken from the FEC books, dropped Senate special/runoff cycles, one party-mapping bug and FEC footnote marks left in names.

## No change needed (verified)
- **Left / died / resigned / new members (119th):** the CSV has every Clerk event: Gaetz, Waltz, R. Grijalva, Turner, Connolly, Green, Sherrill, LaMalfa, Greene, Swalwell, Gonzales, Cherfilus-McCormick, D. Scott (ended), plus their successors Patronis, Fine, A. Grijalva, Walkinshaw, Van Epps, Menefee, Mejia, Fuller, Gallagher, Wahab (Sep 2), Blair (Sep 1). Senate: Vance, Rubio, Mullin (Mar 23), L. Graham (died Jul 11), and Husted, Moody, Armstrong, Darline Graham. Every successor's start date equals the Clerk oath date.
- **Vacancies:** FL-20 and TX-23 (resigned Apr 21 / Apr 14, 2026, special dates TBD) have no current member in the CSV. That is correct. The Clerk Vacancies page and a web check show no new vacancies or swearings-in from Oct 1 to Nov 1.
- **Upstream changes since Oct 20:** only historical start dates moved (1993–2001 terms; commits #1067, Oct 24). None of the 2,995 rows (2011+) is affected. The three deliberate senate.gov overrides (Feinstein end, Ricketts start/end, Vance end) still differ from upstream on purpose.
- **Territories:** AS (60), GU (66), MP (69), PR (72), VI (78) and DC (11) members and candidates all carry their own FIPS subdivision under US. The Clerk's code for American Samoa is `AQ00`. Ultredex's `AS` is right.
- **Bioguide ids:** every bioguide id in the terms CSV, candidates CSV and Senate manifest exists in congress-legislators.
- **Names:** no mojibake or replacement characters in the 2,933 names. Curly quotes and apostrophes (O’Rourke, “Phil”) are valid UTF-8.

## Findings (counts by type and confidence)
| Type | High | Medium | Low | What it is |
|---|---|---|---|---|
| duplicate_of_member | 11 | | | A member's FEC-book row was misspelled (Alderholt, Buchson, Norcoss, Sherril, Petterson, Baumgarter, La Malfa, Tony Gonzalez, Aumua Amata, Nicholas J. LaLota) or had a fake id (Ed Case H8HI01234), so it became a separate `fec:` person. FEC id = member's id per congress-legislators + FEC. |
| wrong_fec_id / merged_people | 2 | | | Preston Nouri carries Glenn Thompson's id (H8PA05071; real H4PA16093). "Steven Reynolds" (fec:H6TN05314) is two people: that id is Jody Ball's, Reynolds' own is H6TN04200. |
| bad_fec_id (profile ids) | 2 | | | Stutzman H4IN03174 and McGuire H4VA05071 do not exist at FEC (2024 book errors). Real ids are H0IN03198 and H0VA07133. |
| wrong_role_fec_id | 13 | 11 | | 24 member candidacy roles (name_state joins) keep a book id that FEC says belongs to another candidate (13: e.g. Diaz-Balart row = Wasserman Schultz; Pence and Carson rows both = Charles Bookwalter) or that does not exist (11). The proposed replacement is the member's congress-legislators House id. |
| fec_id_missing_upstream | | | 4 | Kelly (×2), McMorris Rodgers, Hardy: the book id really is theirs. No change. |
| party_mapping | 1 | | | Justin Amash: party_code `libertarian` is not in the exporter's PARTY map, so his 2019–21 role party is None and the listing shows **R** (should be **L**). |
| party_within_term | | 6 | | Kiley, Van Drew, Amash, Mitchell, Manchin and Sinema switched party mid-term. The profile shows the final party for the whole term. |
| term_end_date | | 4 | | One day off vs the Clerk: D. Scott 04-21→04-22, LaMalfa 01-05→01-06, Turner 03-04→03-05, M. Green 07-21→07-20. These come from congress-legislators, which handles this inconsistently. |
| dropped_candidacy_cycle | 12 | | | The exporter drops Senate manifest cycles written "2024-special" / "2022-runoff". Preston Love Jr, Ray Woods and Robert Murphy have **no roles at all** (empty summary, m=0, cd=0). Ricketts, Mullin and Kendra Horn lose their special-election candidacies. Schiff, Padilla, Garvey, Meuser, Warnock and Walker lose the special/runoff, and the special flag lands on the regular cycle instead. |
| name_footnote_marker | 8 | | | 7 listing names keep the FEC "#" footnote mark ("Patrick # Delices", "Steven ## Fought"…), plus 1 exporter-level row. |
| probable_same_person | | 33 | 2 | Non-members split across FEC ids per cycle (David Kim CA-34 ×3, Charlotte Bergmann, Stockham ×3…) or across House FEC and Senate manifest entries (Hung Cao, Madison Horn, David Roth…). Same name + state, but no source says they are the same person. The 2 low ones differ by suffix (Will Boyd / Will Boyd Jr., Rey Gonzalez / Jr.). |
| display_name | | | 6 | "Nicole (Nikki) Budzinski", "James (Jim) Moylan", "Eleanor Norton" (official: Eleanor Holmes Norton) and similar. This is a style choice, not an error. |
| **Total 115** | **49** | **54** | **12** | |

## What applying would change in people.json
- **High only (49 rows):** listing 2,933 → **2,923** (−11 member duplicates merged into their bioguide person, +1 for the Reynolds/Ball split).
  - 7 names lose "#". The H6TN05314 person is renamed Jody M. Ball, and a new fec:H6TN04200 Steven Reynolds is added.
  - fec:H8PA05071 is renamed to fec:H4PA16093 (Nouri).
  - Amash `pa` R → L.
  - 3 people (Love, Woods, Murphy) get their first role and summary.
  - Kendra Horn's summary goes from "U.S. House OK-05 · Candidate 2020" to "U.S. Senate OK · Candidate 2022". Ricketts gets cd 0→1. About 12 profiles gain a Senate special/runoff candidacy.
  - Profile-only changes: 2 member `ids.fec` values and 13 role `fec_id` values.
  - Most of these are **exporter fixes** (PARTY map, election_years parsing, '#' strip, a merge rule "FEC id ∈ congress-legislators id.fec → bioguide person") plus a small override table for the FEC-book id errors. The source CSVs would stay untouched, the same way FIX-003 works.
- **Plus medium (54 rows):** listing −35 more (probable same-person merges) → about **2,888**. 11 more role fec_id fixes, 6 profiles with party history, 4 profile end dates.
- No member is added or removed, and no current-member state, district or party changes.

## Needs G's decision
1. Approve the high-confidence exporter fixes (merge on congress-legislators FEC id, the Amash party map, -special/-runoff cycles, '#' strip) and the FEC-id override table.
2. Medium same-person merges of non-members: merge on name + state + office, or keep one entry per FEC id as now?
3. Mid-term party switches: split roles, or add a party_history field?
4. One-day end dates: follow the Clerk (proposed) or keep congress-legislators?
5. Display names: keep name_common, or show official_full ("Eleanor Holmes Norton", "Nikki Budzinski")?

## Coming up
- **Nov 3, 2026 general + special elections:** the FL and OH Senate specials (Moody, Husted; their terms end at the special election per congress-legislators). FL-20 and TX-23 stay vacant until their specials (dates TBD per the Clerk). Re-run this check after certification and swearings-in. congress-legislators usually updates within days.
- The Clerk's Resigned.pdf lists Mark E. Green as "Texas 07". He was TN-07. That is a Clerk typo, and Ultredex is correct.
