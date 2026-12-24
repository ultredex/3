# Ultrevote top-2 name matches

Name-only and ambiguous matches between the staged Ultrevote top-2 file and existing `dex.person` rows. Bioguide matches are linked and are not listed one by one. Nothing here was merged, and no `fec:` id was re-keyed.

The counts below are from `tools/load_ultrevote_top2.py` against a local Postgres built from `migrations/0001_init.sql`. The existing people in that database are the bioguide matches and the name hits found by a read-only query of Neon branch `br-twilight-forest-b41lt5zs` (`churches-readonly-check`, a copy of production `br-sparkling-river-b445pvqb`). Production was not written.

The state test uses each Dex person's `person_role.state_fips` values. The candidate state is the race state, which this load stores as the stated residence. A blank race state does not agree with any Dex state.

Normalized name: lowercase, accents folded, punctuation removed, trailing suffix (jr, sr, ii, iii, iv, vi, v) removed.

## Counts from this load

- Staged rows: 518
- New people: 240
- Linked to an existing person: 278 rows, 277 people (bioguide 176, name and state 102)
- Thumbnails attached: 0
- Existing thumbnails kept: 182
- Thumbnail URLs omitted (license not public domain, US-government, or CC0): 59

No votes, results, vote shares, party shares, outcomes, or election years are stored.

## Linked by unique name and agreeing state (102)

| Candidate | State | Title | Dex person | Dex name | Dex states |
|---|---|---|---|---|---|
| Adam Paul Laxalt | NV | U.S. Senator | `cand:laxalt-adam-paul` | Adam Paul Laxalt | NV |
| Alan Wilson | SC | Governor | `cand:wilson-alan` | Alan Wilson | SC |
| Allan W Fung | RI | Governor | `fec:H2RI02226` | Allan W. Fung | RI |
| Allen R. Waters | RI | U.S. Senator | `fec:H2RI01202` | Allen R. Waters | RI |
| Amy McGrath | KY | U.S. Senator | `fec:H8KY06164` | Amy McGrath | KY |
| Andy Beshear | KY | Governor | `cand:beshear-andy` | Andy Beshear | KY |
| Annie Andrews | SC | U.S. Senator | `fec:H2SC01127` | Annie Andrews | SC |
| Bill Lee | TN | Governor | `cand:lee-bill` | Bill Lee | TN |
| Blake Masters | AZ | U.S. Senator | `cand:masters-blake` | Blake Masters | AZ |
| Bob Ferguson | WA | Governor | `cand:ferguson-bob` | Bob Ferguson | WA |
| Bob McDermott | HI | U.S. Senator | `cand:mcdermott-bob` | Bob McDermott | HI |
| Brad Little | ID | Governor | `cand:little-brad` | Brad Little | ID |
| Brian Kemp | GA | Governor | `cand:kemp-brian` | Brian Kemp | GA |
| Brian L. Bengs | SD | U.S. Senator | `cand:bengs-brian-l` | Brian L. Bengs | SD |
| Carol Blood | NE | Governor | `fec:H4NE01189` | Carol Blood | NE |
| Caroline Gleich | UT | U.S. Senator | `cand:gleich-caroline` | Caroline Gleich | UT |
| Charles Booker | KY | U.S. Senator | `cand:booker-charles` | Charles Booker | KY |
| Cheri Beasley | NC | U.S. Senator | `cand:beasley-cheri` | Cheri Beasley | NC |
| Chris Chaffee | MD | U.S. Senator | `cand:chaffee-chris` | Chris Chaffee | MD |
| Curtis Bashaw | NJ | U.S. Senator | `cand:bashaw-curtis` | Curtis Bashaw | NJ |
| Dan Cox | MD | Governor | `fec:H6MD08564` | Dan Cox | MD |
| Dan Osborn | NE | U.S. Senator | `cand:osborn-dan` | Dan Osborn | NE |
| David Roth | ID | U.S. Senator | `fec:H4ID02089` | David Roth | ID |
| Demi Kouzounas | ME | U.S. Senator | `cand:kouzounas-demi` | Demi Kouzounas | ME |
| Donald C. Bolduc | NH | U.S. Senator | `cand:bolduc-donald-c` | Donald C. Bolduc | NH |
| Eric Hansen | DE | U.S. Senator | `cand:hansen-eric` | Eric Hansen | DE |
| Eric Hovde | WI | U.S. Senator | `cand:hovde-eric` | Eric Hovde | WI |
| Evan McMullin | UT | U.S. Senator | `cand:mcmullin-evan` | Evan McMullin | UT |
| Gary Chambers Jr | LA | U.S. Senator | `cand:chambers-gary-jr` | Gary Chambers Jr | LA |
| Gavin Newsom | CA | Governor | `cand:newsom-gavin` | Gavin Newsom | CA |
| Gerald Malloy | VT | U.S. Senator | `cand:malloy-gerald` | Gerald Malloy | VT |
| Glenn Elliott | WV | U.S. Senator | `cand:elliott-glenn` | Glenn Elliott | WV |
| Greg Abbott | TX | Governor | `cand:abbott-greg` | Greg Abbott | TX |
| Gretchen Whitmer | MI | Governor | `cand:whitmer-gretchen` | Gretchen Whitmer | MI |
| Henry McMaster | SC | Governor | `cand:mcmaster-henry` | Henry McMaster | SC |
| Herschel Junior Walker | GA | U.S. Senator | `cand:walker-herschel-junior` | Herschel Junior Walker | GA |
| Hung Cao | VA | U.S. Senator | `fec:H2VA10240` | Hung Cao | VA |
| Jb Pritzker | IL | Governor | `cand:pritzker-jb` | JB Pritzker | IL |
| JD Vance | OH | U.S. Senator | `bioguide:V000137` | J.D. Vance | OH |
| Jeff Landry | LA | Governor | `cand:landry-jeff` | Jeff Landry | LA |
| Jim Pillen | NE | Governor | `cand:pillen-jim` | Jim Pillen | NE |
| Jo Rae Perkins | OR | U.S. Senator | `cand:perkins-jo-rae` | Jo Rae Perkins | OR |
| Joe Lombardo | NV | Governor | `cand:lombardo-joe` | Joe Lombardo | NV |
| Joe O’Dea | CO | U.S. Senator | `cand:o’dea-joe` | Joe O’Dea | CO |
| Joe Pinion | NY | U.S. Senator | `cand:pinion-joe` | Joe Pinion | NY |
| John Deaton | MA | U.S. Senator | `cand:deaton-john` | John Deaton | MA |
| Josh Stein | NC | Governor | `cand:stein-josh` | Josh Stein | NC |
| Kari Lake | AZ | U.S. Senator | `cand:lake-kari` | Kari Lake | AZ |
| Kathy Salvi | IL | U.S. Senator | `cand:salvi-kathy` | Kathy Salvi | IL |
| Katie Hobbs | AZ | Governor | `cand:hobbs-katie` | Katie Hobbs | AZ |
| Katrina Christiansen | ND | U.S. Senator | `cand:christiansen-katrina` | Katrina Christiansen | ND |
| Kay Ivey | AL | Governor | `cand:ivey-kay` | Kay Ivey | AL |
| Ken Paxton | TX | U.S. Senator | `cand:paxton-ken` | Ken Paxton | TX |
| Kevin Stitt | OK | Governor | `cand:stitt-kevin` | Kevin Stitt | OK |
| Kim Reynolds | IA | Governor | `cand:reynolds-kim` | Kim Reynolds | IA |
| Kris Kobach | KS | Governor | `cand:kobach-kris` | Kris Kobach | KS |
| Krystle Matthews | SC | U.S. Senator | `cand:matthews-krystle` | Krystle Matthews | SC |
| Larry Hogan | MD | U.S. Senator | `cand:hogan-larry` | Larry Hogan | MD |
| Laura Kelly | KS | Governor | `cand:kelly-laura` | Laura Kelly | KS |
| Leora R. Levy | CT | U.S. Senator | `cand:levy-leora-r` | Leora R. Levy | CT |
| Lucas Kunce | MO | U.S. Senator | `cand:kunce-lucas` | Lucas Kunce | MO |
| Madison Horn | OK | U.S. Senator | `fec:H4OK05199` | Madison Horn | OK |
| Mandela Barnes | WI | U.S. Senator | `cand:barnes-mandela` | Mandela Barnes | WI |
| Mark Callahan | OR | U.S. Senator | `fec:H8OR05198` | Mark Callahan | OR |
| Mark Gordon | WY | Governor | `cand:gordon-mark` | Mark Gordon | WY |
| Mark P. Meuser | CA | U.S. Senator | `cand:meuser-mark-p` | Mark P. Meuser | CA |
| Mark R. Holland | KS | U.S. Senator | `cand:holland-mark-r` | Mark R. Holland | KS |
| Matt Meyer | DE | Governor | `cand:meyer-matt` | Matt Meyer | DE |
| Matthew M. Corey | CT | U.S. Senator | `fec:H2CT01189` | Matthew M. Corey | CT |
| Maura Healey | MA | Governor | `cand:healey-maura` | Maura Healey | MA |
| Mehmet Oz | PA | U.S. Senator | `cand:oz-mehmet` | Mehmet Oz | PA |
| Michael "Dr. Mike" Katz | DE | U.S. Senator | `cand:katz-michael` | Michael “Dr. Mike” Katz | DE |
| Michael D. Sapraicone | NY | U.S. Senator | `cand:sapraicone-michael-d` | Michael D. Sapraicone | NY |
| Michael Franken | IA | U.S. Senator | `cand:franken-michael` | Michael Franken | IA |
| Mike Dewine | OH | Governor | `cand:dewine-mike` | Mike DeWine | OH |
| Mike Kehoe | MO | Governor | `cand:kehoe-mike` | Mike Kehoe | MO |
| Natalie James | AR | U.S. Senator | `cand:james-natalie` | Natalie James | AR |
| Ned Lamont | CT | Governor | `cand:lamont-ned` | Ned Lamont | CT |
| Nella Louise Domenici | NM | U.S. Senator | `cand:domenici-nella-louise` | Nella Louise Domenici | NM |
| Patricia L. Morgan | RI | U.S. Senator | `cand:morgan-patricia-l` | Patricia L. Morgan | RI |
| Patricia R. Chesbro | AK | U.S. Senator | `cand:chesbro-patricia-r` | Patricia R. Chesbro | AK |
| Patrick Morrisey | WV | Governor | `cand:morrisey-patrick` | Patrick Morrisey | WV |
| Peggy Flanagan | MN | U.S. Senator | `cand:flanagan-peggy` | Peggy Flanagan | MN |
| Phil Weiser | CO | Governor | `cand:weiser-phil` | Phil Weiser | CO |
| Preston Love Jr | NE | U.S. Senator | `cand:love-preston-jr` | Preston Love Jr | NE |
| Raul Garcia | WA | U.S. Senator | `cand:garcia-raul` | Raul Garcia | WA |
| Ron Curtis | HI | U.S. Senator | `fec:H0HI01298` | Ron Curtis | HI |
| Royce White | MN | U.S. Senator | `cand:white-royce` | Royce White | MN |
| Sam Brown | NV | U.S. Senator | `cand:brown-sam` | Sam Brown | NV |
| Sarah Huckabee Sanders | AR | Governor | `cand:sanders-sarah` | Sarah Huckabee Sanders | AR |
| Scott D. Morrow | WY | U.S. Senator | `cand:morrow-scott-d` | Scott D. Morrow | WY |
| Steve Garvey | CA | U.S. Senator | `cand:garvey-steve` | Steve Garvey | CA |
| Tate Reeves | MS | Governor | `cand:reeves-tate` | Tate Reeves | MS |
| Thomas M. McDermott Jr | IN | U.S. Senator | `cand:mcdermott-thomas-m-jr` | Thomas M. McDermott Jr | IN |
| Tiffany Smiley | WA | U.S. Senator | `cand:smiley-tiffany` | Tiffany Smiley | WA |
| Tina Kotek | OR | Governor | `cand:kotek-tina` | Tina Kotek | OR |
| Tony Evers | WI | Governor | `cand:evers-tony` | Tony Evers | WI |
| Trudy Busch Valentine | MO | U.S. Senator | `cand:valentine-trudy-busch` | Trudy Busch Valentine | MO |
| Ty Pinkins | MS | U.S. Senator | `cand:pinkins-ty` | Ty Pinkins | MS |
| Valerie McCray | IN | U.S. Senator | `cand:mccray-valerie` | Valerie McCray | IN |
| Walt Maddox | AL | Governor | `cand:maddox-walt` | Walt Maddox | AL |
| Wes Moore | MD | Governor | `cand:moore-wes` | Wes Moore | MD |

## Unique name, state does not agree (16)

A new person was created. The existing row was not changed.

| Candidate | State | Title | New person | Existing Dex person | Existing name | Existing states |
|---|---|---|---|---|---|---|
| Angie Nixon | FL | U.S. Senator | `cand:uv-angie-nixon` | `ocd-person:66c3a112-3008-4332-a6b0-8990a7d992d5` | Angie Nixon | — |
| Bill Schuette | MI | Governor | `cand:uv-schuette-bill` | `ocd-person:5355f558-55bb-4f29-81eb-89179f55d69a` | Bill Schuette | — |
| Christine Drazan | OR | Governor | `cand:uv-drazan-christine` | `ocd-person:9c7dcacb-50b9-4338-924b-cf6d333dc43a` | Christine Drazan | — |
| David Brock Smith | OR | U.S. Senator | `cand:uv-smith-david-brock` | `ocd-person:26a734f0-51f9-4959-a213-bc345c1050ec` | David Brock Smith | — |
| Eric Barlow | WY | Governor | `cand:uv-barlow-eric` | `ocd-person:afa67bb0-3191-4dce-94ab-ddb3a9e7475c` | Eric Barlow | — |
| Gina Hinojosa | TX | Governor | `cand:uv-hinojosa-gina` | `ocd-person:1f9ed42e-27de-4cd1-b2bf-f890ee33cb49` | Gina Hinojosa | — |
| James Talarico | TX | U.S. Senator | `cand:uv-talarico-james` | `ocd-person:5e4e2fd2-e8a9-46f3-aab5-ffbc782afa8b` | James Talarico | — |
| Jamie Smith | SD | Governor | `cand:uv-smith-jamie` | `ocd-person:bea6d77a-6773-463b-946c-b23b27f5f4c0` | Jamie Smith | — |
| Jane Raybould | NE | U.S. Senator | `cand:uv-raybould-jane` | `ocd-person:0f176ff3-ed75-4605-9e8b-5bb5a3d3c4cf` | Jane Raybould | — |
| Josh Turek | IA | U.S. Senator | `cand:uv-turek-josh` | `ocd-person:c9679bfc-5a21-405a-bae1-e2de9a85baf8` | Josh Turek | — |
| Karin Housley | MN | U.S. Senator | `cand:uv-housley-karin` | `ocd-person:dde8cf7d-52c2-48e5-bf65-f0fe2477713c` | Karin Housley | — |
| Kathy Szeliga | MD | U.S. Senator | `cand:uv-szeliga-kathy` | `ocd-person:943d1601-904b-40dc-8b98-84bbb02851ab` | Kathy Szeliga | — |
| Mark Baisley | CO | U.S. Senator | `cand:uv-baisley-mark` | `ocd-person:b4002b84-79a0-481a-94a8-00136c2dabb6` | Mark Baisley | — |
| Roy Cooper | NC | U.S. Senator | `cand:uv-cooper-roy` | `ocd-person:f7a82cd3-d2c6-4f57-b0d0-d38322d1ad54` | Roy Cooper | — |
| Scott Walker | WI | Governor | `cand:uv-walker-scott` | `fec:H6DE00214` | Scott Walker | DE |
| Steve Williams | WV | Governor | `cand:uv-williams-steve` | `fec:H2CA36504` | Steve Williams | CA |

## Ambiguous name (3)

Each name matched two existing rows. A new person was created. The two existing rows were not merged.

| Candidate | State | Title | New person | Existing rows |
|---|---|---|---|---|
| Gloria Johnson | TN | U.S. Senator | `cand:uv-johnson-gloria` | `cand:johnson-gloria` (Gloria Johnson; TN); `ocd-person:4dbbf89b-69ab-459f-97ee-c53866e81296` (Gloria Johnson; —) |
| Phil Scott | VT | Governor | `cand:uv-scott-phil` | `cand:scott-phil` (Phil Scott; VT); `ocd-person:6a07d7b6-a4b4-42f8-9a06-6a860249f5b9` (Phil Scott; —) |
| Will Boyd | AL | U.S. Senator | `cand:uv-boyd-will` | `cand:boyd-will` (Will Boyd; AL); `fec:H6AL05202` (Will Boyd Jr.; AL) |

## Thumbnails

0 thumbnail(s) were attached by this load. 182 linked people already had a thumbnail and it was kept, including existing bioguide portraits. 59 staged thumbnail URL(s) were left off because the URL is not a public-domain Congress portrait. Ultrevote-hosted files (`v3.ge0r9b.workers.dev`) are in that omitted set.

## Presidential rows with no race state

These rows have no state, so they cannot pass the state test, and their normalized names did not match a Dex person. They were added as new people: Joe Biden (`cand:uv-biden-joe`), Hillary Clinton (`cand:uv-clinton-hillary`), Donald Trump (`cand:uv-trump-donald`).

