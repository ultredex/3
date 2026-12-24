# Duplicate people review (data review only, not a build)

Source: snapshot `public/snap/udx013` (2,933 people), built from the People Oct 20 CSVs. Regenerated after udx.013 (UDX-005: FEC ids only from a person's own source cell) with the UDX-006 shared-FEC-id grouping. There are **41 groups and 197 role rows** in `duplicate-people.csv`, one row per person id × role in the group's state(s):
- **By exact display name + role state:** 29 groups, 73 rows.
- **By a shared FEC id (UDX-006):** 12 groups, 124 rows. An id counts when it is on more than one person, either in the profile's identifiers or as a candidacy row's source id. Since udx.013, 9 of these ids appear on more than one profile.

Regenerate with `python3 tools/review_duplicates.py [DV]`. `tools/check_fec_ids.py` fails if an FEC id sits on more than one profile without being listed here.

**Nothing was merged, by name or by id.** FIX-003 only joins a split FEC cell onto a profile that already carries one of that cell's ids, an id match taken from the source row itself. Since udx.013, a person's extra FEC ids (fec_2, fec_3) come only from that person's own split cell. A source row joined by `name_state` adds none, and its id stays on the candidacy row (`row_fec_match` = name_state).

Malformed person ids (containing `,` or a space): **0**.

Columns:
- `group`, `name`, `state`, `person_id`, `bioguide`
- `fec_id`: all FEC ids on the profile, separated by `; `
- `role`: member term or candidacy
- `office`, `district`, `cycle_or_term`, `party`
- `row_source`: the file that row came from
- `profile_sources`: all sources on that profile
- `group_by`: `name_state` or `shared_fec`
- `shared_fec_id`
- `row_fec_id`: the candidacy row's own source id(s)
- `row_fec_match`: `name_state` when the source joined the row to a bioguide id by name

## Pattern counts

- FEC re-issued candidate ID: 21
- member vs FEC-only candidate, same FEC id, name spelling variant: 8
- FEC vs Senate-manifest candidate: 7
- id from a name_state source row (another candidate's id; not on the profile since udx.013): 3
- member vs FEC-only candidate: 1
- member vs FEC-only candidate, same FEC id, different names (source row likely carries another candidate's id): 1

## Groups

| # | Grouped by | Name | State | Ids | Office · cycles | Pattern |
|---|---|---|---|---|---|---|
| 1 | name + state | Aaron Bashir | PA | `fec:H2PA02170`<br>`fec:H4PA02069` | U.S. House 02 2022; U.S. House 02 2024 | FEC re-issued candidate ID |
| 2 | name + state | Benito Benny Bernal | CA | `fec:H4CA29158`<br>`fec:H6CA29203` | U.S. House 29 2018; U.S. House 29 2024 | FEC re-issued candidate ID |
| 3 | name + state | Caroline Colarusso | MA | `fec:H0MA05132`<br>`fec:H2MA05153` | U.S. House 05 2020; U.S. House 05 2022 | FEC re-issued candidate ID |
| 4 | name + state | Charles "Casper" Stockham | CO | `fec:H0CO06101`<br>`fec:H6CO01208` | U.S. House 01 2016; U.S. House 07 2020 | FEC re-issued candidate ID |
| 5 | name + state | Charlotte Bergmann | TN | `fec:H0TN09061`<br>`fec:H8TN09114` | U.S. House 09 2018; U.S. House 09 2020; U.S. House 09 2022; U.S. House 09 2024 | FEC re-issued candidate ID |
| 6 | name + state | Danny Tarkanian | NV | `fec:H2NV04045`<br>`fec:H8NV03275` | U.S. House 03 2016; U.S. House 03 2018 | FEC re-issued candidate ID |
| 7 | name + state | David Kim | CA | `fec:H0CA34131`<br>`fec:H2CA34079`<br>`fec:H4CA34083` | U.S. House 34 2020; U.S. House 34 2022; U.S. House 34 2024 | FEC re-issued candidate ID |
| 8 | name + state | David Roth | ID | `cand:roth-david`<br>`fec:H4ID02089` | U.S. House 02 2024; U.S. Senate 2022 | FEC vs Senate-manifest candidate |
| 9 | name + state | Devin Lance Graham | LA | `cand:graham-devin-lance`<br>`fec:H6LA06133` | U.S. House 02 2024; U.S. Senate 2022 | FEC vs Senate-manifest candidate |
| 10 | name + state | Ed Case | HI | `bioguide:C001055`<br>`fec:H8HI01234` | U.S. House 01 2018; U.S. House 01 2019-01-03–2021-01-03; U.S. House 01 2020; U.S. House 01 2021-01-03–2023-01-03; U.S. House 01 2022; U.S. House 01 2023-01-03–2025-01-03; U.S. House 01 2024; U.S. House 01 2025-01-03–2027-01-03 | member vs FEC-only candidate |
| 11 | name + state | Frankie Robbins | OK | `fec:H6OK03215`<br>`fec:H8OK03047` | U.S. House 03 2016; U.S. House 03 2018 | FEC re-issued candidate ID |
| 12 | name + state | Gretchen D. Driskell | MI | `fec:H0MI07150`<br>`fec:H6MI07223` | U.S. House 07 2016; U.S. House 07 2018; U.S. House 07 2020 | FEC re-issued candidate ID |
| 13 | name + state | Hung Cao | VA | `cand:cao-hung`<br>`fec:H2VA10240` | U.S. House 10 2022; U.S. Senate 2024 | FEC vs Senate-manifest candidate |
| 14 | name + state | Jeannine Lee Lake | IN | `fec:H8IN06152`<br>`fec:H8IN06202` | U.S. House 05 2022; U.S. House 06 2018; U.S. House 06 2020 | FEC re-issued candidate ID |
| 15 | name + state | John Briscoe | CA | `fec:H4CA42136`<br>`fec:H8CA47078` | U.S. House 42 2022; U.S. House 42 2024; U.S. House 47 2018; U.S. House 47 2020 | FEC re-issued candidate ID |
| 16 | name + state | Johnny J. Nalbandian | CA | `fec:H0CA27127`<br>`fec:H8CA28185` | U.S. House 27 2020; U.S. House 28 2018 | FEC re-issued candidate ID |
| 17 | name + state | Joshua Harris-Till | OK | `fec:H2OK05169`<br>`fec:H4OK02170` | U.S. House 02 2016; U.S. House 05 2022 | FEC re-issued candidate ID |
| 18 | name + state | Juan M. Hidalgo Jr. | CA | `fec:H6CA51066`<br>`fec:H8CA51062` | U.S. House 51 2016; U.S. House 51 2018; U.S. House 51 2020 | FEC re-issued candidate ID |
| 19 | name + state | Larry Rader | LA | `fec:H6LA03155`<br>`fec:H8LA03155` | U.S. House 03 2016; U.S. House 03 2018 | FEC re-issued candidate ID |
| 20 | name + state | Lee Ann Dugas | LA | `fec:H4LA01147`<br>`fec:H8LA01148` | U.S. House 01 2016; U.S. House 01 2018; U.S. House 01 2020 | FEC re-issued candidate ID |
| 21 | name + state | Madison Horn | OK | `cand:horn-madison`<br>`fec:H4OK05199` | U.S. House 05 2024; U.S. Senate 2022 | FEC vs Senate-manifest candidate |
| 22 | name + state | Mark Coester | VT | `cand:coester-mark`<br>`fec:H4VT01056` | U.S. House AL 2024; U.S. Senate 2022 | FEC vs Senate-manifest candidate |
| 23 | name + state | Matthew M. Corey | CT | `cand:corey-matthew-m`<br>`fec:H2CT01189` | U.S. House 01 2016; U.S. Senate 2024 | FEC vs Senate-manifest candidate |
| 24 | name + state | May Lor Xiong | MN | `fec:H2MN04177`<br>`fec:H4MN04157` | U.S. House 04 2022; U.S. House 04 2024 | FEC re-issued candidate ID |
| 25 | name + state | Meg Gorman | TN | `fec:H0TN03452`<br>`fec:H2TN03219` | U.S. House 03 2020; U.S. House 03 2022 | FEC re-issued candidate ID |
| 26 | name + state | Shirley J. McKellar | TX | `fec:H2TX01062`<br>`fec:H6TX01238` | U.S. House 01 2016; U.S. House 01 2018 | FEC re-issued candidate ID |
| 27 | name + state | Sri Preston Kulkarni | TX | `fec:H8MA22015`<br>`fec:H8TX22313` | U.S. House 22 2018; U.S. House 22 2020 | FEC re-issued candidate ID |
| 28 | name + state | Tamie Wilson | OH | `fec:H2OH04156`<br>`fec:H2OH04164` | U.S. House 04 2022; U.S. House 04 2024 | FEC re-issued candidate ID |
| 29 | name + state | Tharon Chandler | TN | `cand:chandler-tharon`<br>`fec:H6TN07146` | U.S. House 07 2016; U.S. Senate 2024 | FEC vs Senate-manifest candidate |
| 30 | shared FEC `H0FL23090` | Maria Salazar / Carla Spalding | FL | `bioguide:S000168`<br>`fec:H0FL23090` | U.S. House 23 2020; U.S. House 25 2022; U.S. House 27 2018; U.S. House 27 2020; U.S. House 27 2021-01-03–2023-01-03; U.S. House 27 2022; U.S. House 27 2023-01-03–2025-01-03; U.S. House 27 2024; U.S. House 27 2025-01-03–2027-01-03 | id from a name_state source row (another candidate's id; not on the profile since udx.013) |
| 31 | shared FEC `H0IN08114` | Larry Bucshon / Larry D. Buchson | IN | `bioguide:B001275`<br>`fec:H0IN08114` | U.S. House 08 2015-01-06–2017-01-03; U.S. House 08 2016; U.S. House 08 2017-01-03–2019-01-03; U.S. House 08 2018; U.S. House 08 2019-01-03–2021-01-03; U.S. House 08 2020; U.S. House 08 2021-01-03–2023-01-03; U.S. House 08 2022; U.S. House 08 2023-01-03–2025-01-03 | member vs FEC-only candidate, same FEC id, name spelling variant |
| 32 | shared FEC `H0NY02200` | Nicolas LaLota / Nicholas J. LaLota | NY | `bioguide:L000598`<br>`fec:H0NY02200` | U.S. House 01 2022; U.S. House 01 2023-01-03–2025-01-03; U.S. House 01 2024; U.S. House 01 2025-01-03–2027-01-03 | member vs FEC-only candidate, same FEC id, name spelling variant |
| 33 | shared FEC `H0TX35015` | Tony Gonzales / Tony Gonzalez | TX | `bioguide:G000594`<br>`fec:H0TX35015` | U.S. House 23 2020; U.S. House 23 2021-01-03–2023-01-03; U.S. House 23 2022; U.S. House 23 2023-01-03–2025-01-03; U.S. House 23 2024; U.S. House 23 2025-01-03–2026-04-14 | member vs FEC-only candidate, same FEC id, name spelling variant |
| 34 | shared FEC `H2CA02142` | Doug LaMalfa / Doug La Malfa | CA | `bioguide:L000578`<br>`fec:H2CA02142` | U.S. House 01 2015-01-06–2017-01-03; U.S. House 01 2016; U.S. House 01 2017-01-03–2019-01-03; U.S. House 01 2018; U.S. House 01 2019-01-03–2021-01-03; U.S. House 01 2020; U.S. House 01 2021-01-03–2023-01-03; U.S. House 01 2022; U.S. House 01 2023-01-03–2025-01-03; U.S. House 01 2024; U.S. House 01 2025-01-03–2026-01-05 | member vs FEC-only candidate, same FEC id, name spelling variant |
| 35 | shared FEC `H2IN04168` | André Carson / Greg Pence | IN | `bioguide:C001072`<br>`bioguide:P000615` | U.S. House 06 2018; U.S. House 06 2019-01-03–2021-01-03; U.S. House 06 2020; U.S. House 06 2021-01-03–2023-01-03; U.S. House 06 2022; U.S. House 06 2023-01-03–2025-01-03; U.S. House 07 2015-01-06–2017-01-03; U.S. House 07 2016; U.S. House 07 2017-01-03–2019-01-03; U.S. House 07 2018; U.S. House 07 2019-01-03–2021-01-03; U.S. House 07 2020; U.S. House 07 2021-01-03–2023-01-03; U.S. House 07 2022; U.S. House 07 2023-01-03–2025-01-03; U.S. House 07 2024; U.S. House 07 2025-01-03–2027-01-03 | id from a name_state source row (another candidate's id; not on the profile since udx.013) |
| 36 | shared FEC `H4FL20023` | Mario Diaz-Balart / Debbie Wasserman Schultz | FL | `bioguide:D000600`<br>`bioguide:W000797` | U.S. House 23 2015-01-06–2017-01-03; U.S. House 23 2016; U.S. House 23 2017-01-03–2019-01-03; U.S. House 23 2018; U.S. House 23 2019-01-03–2021-01-03; U.S. House 23 2020; U.S. House 23 2021-01-03–2023-01-03; U.S. House 25 2015-01-06–2017-01-03; U.S. House 25 2016; U.S. House 25 2017-01-03–2019-01-03; U.S. House 25 2018; U.S. House 25 2019-01-03–2021-01-03; U.S. House 25 2020; U.S. House 25 2021-01-03–2023-01-03; U.S. House 25 2022; U.S. House 25 2023-01-03–2025-01-03; U.S. House 25 2024; U.S. House 25 2025-01-03–2027-01-03; U.S. House 26 2022; U.S. House 26 2023-01-03–2025-01-03; U.S. House 26 2024; U.S. House 26 2025-01-03–2027-01-03 | id from a name_state source row (another candidate's id; not on the profile since udx.013) |
| 37 | shared FEC `H4NJ01084` | Donald Norcross / Donald W. Norcoss | NJ | `bioguide:N000188`<br>`fec:H4NJ01084` | U.S. House 01 2015-01-06–2017-01-03; U.S. House 01 2016; U.S. House 01 2017-01-03–2019-01-03; U.S. House 01 2018; U.S. House 01 2019-01-03–2021-01-03; U.S. House 01 2020; U.S. House 01 2021-01-03–2023-01-03; U.S. House 01 2022; U.S. House 01 2023-01-03–2025-01-03; U.S. House 01 2024; U.S. House 01 2025-01-03–2027-01-03 | member vs FEC-only candidate, same FEC id, name spelling variant |
| 38 | shared FEC `H6AL04098` | Robert Aderholt / Robert Alderholt | AL | `bioguide:A000055`<br>`fec:H6AL04098` | U.S. House 04 2015-01-06–2017-01-03; U.S. House 04 2016; U.S. House 04 2017-01-03–2019-01-03; U.S. House 04 2018; U.S. House 04 2019-01-03–2021-01-03; U.S. House 04 2020; U.S. House 04 2021-01-03–2023-01-03; U.S. House 04 2022; U.S. House 04 2023-01-03–2025-01-03; U.S. House 04 2024; U.S. House 04 2025-01-03–2027-01-03 | member vs FEC-only candidate, same FEC id, name spelling variant |
| 39 | shared FEC `H8CO07045` | Brittany Pettersen / Brittany Petterson | CO | `bioguide:P000620`<br>`fec:H8CO07045` | U.S. House 07 2022; U.S. House 07 2023-01-03–2025-01-03; U.S. House 07 2024; U.S. House 07 2025-01-03–2027-01-03 | member vs FEC-only candidate, same FEC id, name spelling variant |
| 40 | shared FEC `H8NJ11142` | Mikie Sherrill / Mikie Sherril | NJ | `bioguide:S001207`<br>`fec:H8NJ11142` | U.S. House 11 2018; U.S. House 11 2019-01-03–2021-01-03; U.S. House 11 2020; U.S. House 11 2021-01-03–2023-01-03; U.S. House 11 2022; U.S. House 11 2023-01-03–2025-01-03; U.S. House 11 2024; U.S. House 11 2025-01-03–2025-11-20 | member vs FEC-only candidate, same FEC id, name spelling variant |
| 41 | shared FEC `H8PA05071` | Glenn Thompson / Preston Nouri | PA | `bioguide:T000467`<br>`fec:H8PA05071` | U.S. House 05 2015-01-06–2017-01-03; U.S. House 05 2016; U.S. House 05 2017-01-03–2019-01-03; U.S. House 15 2018; U.S. House 15 2019-01-03–2021-01-03; U.S. House 15 2020; U.S. House 15 2021-01-03–2023-01-03; U.S. House 15 2022; U.S. House 15 2023-01-03–2025-01-03; U.S. House 15 2024; U.S. House 15 2025-01-03–2027-01-03; U.S. House 16 2024 | member vs FEC-only candidate, same FEC id, different names (source row likely carries another candidate's id) |

## Notes

- **Split multi-ID FEC cell, no shared id.** The row's ids were split (FIX-003) but match none of the other profile's ids. These are probably FEC re-issued ids; confirming them needs an FEC candidate crosswalk.
- **Senate-manifest candidates** without a bioguide id get `cand:<candidate_id>` ids, so they can never match an `fec:` id for the same person.
- **Shared FEC id, name spelling variant** (for example Norcross/Norcoss and Sherrill/Sherril). The 2022 or 2024 FEC list misspells the name, so that row did not join the member's bioguide id. These are probably one person; nothing is merged until it's confirmed.
- **Shared FEC id, different names** (for example Preston Nouri carrying Glenn Thompson's H8PA05071). The source row probably carries another candidate's id. It's listed for review; the snapshot does not change it.
- **Id from a name_state source row.** The source joined a row to a member by name, but the row's FEC id belongs to another candidate (UDX-005). Since udx.013 the id is no longer on that member's profile; it remains only on the candidacy row as source data.
