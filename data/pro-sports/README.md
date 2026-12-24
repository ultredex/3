# Pro-sports franchises hand-off

This is the in-repo hand-off for `migrations/0010_pro_sports_franchises.sql`. Nothing important about this load should live only on a working-box path such as `/workspace/companies-audit/`.

Draft PR (opened by Fixer, not from this packet): https://github.com/ultredex/ultredex/pull/72
Branch: `data/pro-sports-franchises`
PR head this revision is against: `9bcda518b8f03cd13980260d5f1aaa061a712e66`
Base (current main): `b6e62cd61721e5ce14ff432d396e9713683fa9e8` (2026-11-19, 2:33 PM America/New_York; “Search: agree Mt/Mount, St/Saint, and Ft/Fort lists (dex162) (#71)”). That tip includes `migrations/0009_college_logos.sql` (landed in parent `2156a9198414e2bc6c5f1a27df10234374a8dfab`, PR #68). Main’s `migrations/` is 0001–0006, 0008, and 0009_college_logos.sql (no 0007, no 0010), so this load is **0010_pro_sports_franchises.sql**.

This packet does **not** push and does **not** update the PR. No Neon writes or Neon branches were made. The deliverable on the box is the cumulative `/workspace/companies-audit/pro-sports-rev3.patch` against `9bcda518` (replaces rev2). Read-only SELECTs and catalog queries on production (Neon project `cold-union-25061003`, branch `br-sparkling-river-b445pvqb`) were used to regenerate the local schema, measure the lon/lat scale, and look up Landover / Prince George's County.

`git fetch origin main` was attempted read-only and failed (`could not read Username for 'https://github.com': terminal prompts disabled`); same credential wall as an HTTPS clone. Main SHA, PR #72, and file contents at `9bcda518` were confirmed read-only via the GitHub API (no writes).

Fixer reported that notice and change-note text inside `migrations/0010_pro_sports_franchises.sql` at `9bcda518` still said `0009:` (the filename was renamed to 0010 but “The SQL statements are unchanged”). This revision changes every leftover `0009:` prefix, and the leftover `0009 after-check` text, to `0010`.

## PR title

Dex: add 185 major-league clubs and 7 league orgs

## PR body

Adds the current (2026) North American major-league clubs that were missing from the dex (live snapshot udx046 had none), plus the seven league orgs and two kinds those rows need.

Counts were checked against official league roster pages on 2026-11-19 (America/New_York) and match the brief:

- NFL 32, NBA 30, MLB 30, NHL 32, MLS 30, WNBA 15, NWSL 16
- 172 US and 13 Canadian

The official WNBA teams page also lists Houston Comets (debut 2027) and Cleveland Sirens (debut 2028) with `isInactive=1`. Those are not current 2026 clubs and are not added.

A sports-club / sports-league kind did not exist (closest were `organization` / `other`, both unused for this). League orgs also did not exist. This change adds, minimally, in the same load:

- `dex.kind` `league` and `club` (family `other`, `id_prefix` `wikidata:`)
- topics `other/league` and `other/club`
- 7 league orgs, 185 club orgs (`entity_id` + `wikidata_q`, official name, official website, country `us`/`ca`, `admin1` when verified)
- `org.parent_nid` to the league and `org_relation` `member_of` / method `sourced`
- `org_location` role `hq_in` when coordinates were verified (188 points: 185 clubs + NFL, MLB, and NHL league HQs)
- `dex.change` insert rows in the 0005 production shape, with `citation_url` / `after.source_url` set to the official website

No team or league logos and no `thumb_image_id`. Listing row icons fall through to the existing generic `UdxIco.list`. Optional sport-SVG mapping is documented in `data/pro-sports/ICONS.md` and does not need a listing-pack key.

Official sources first (league roster pages and official club sites). Wikidata Action API for every QID (accepted when P118 matches the league). Home city / state or province / coordinates from official structured fields when present; otherwise from preferred-rank Wikidata P115/P159 + P131/P300/P625. Country is never `zz`.

The Washington Commanders home town is left empty and the home location is linked to Prince George's County, MD (`county:24033`); see the Commanders path below. Dallas Wings keep `admin1=us-tx`, with a note that the official WNBA source listed the state as OK. The load is idempotent: a second apply is a no-op when the seven league entity_ids already exist.

## Files changed

```
data/pro-sports/README.md
data/pro-sports/ICONS.md
data/pro-sports/SOURCES.md
data/pro-sports/franchises.json
data/pro-sports/franchises.tsv
migrations/0010_pro_sports_franchises.sql
tools/pro-sports/local_schema.sql
tools/pro-sports/test_local.sh
```

## Washington Commanders home location

Question: does the dex already have Landover CDP, MD as a census place or municipality? If yes, link the home location to it and set town to Landover. If not, link the home to the Prince George's County, MD row and leave the town empty. Do not invent a city.

**Path taken: Prince George's County (`county:24033`); town empty.**

Evidence, 2026-11-19, America/New_York:

- Repo data (this branch and a search of the workspace checkout) has no Census GEOID `2445325` and no `muni:place:2445325` row. Landover CDP was not present as a census place or municipality.
- Read-only SELECT on production `dex.org`: no row named Landover or Landover CDP as a place/municipality; no `entity_id` / code `2445325`; no `muni:place:2445325`.
- A name search does hit **Landover Hills town** (`muni:place:2445400`), which is a different municipality (Census GEOID 2445400). That row was not used.
- Prince George's County, MD is present on production as `entity_id=county:24033` (county GEOID 24033, kind `county`, name “Prince George's County”, country `us`, admin1 `us-md`, `wikidata_q=26807`, production `nid=5319`). Municipalities in that county use `parent_nid` pointing at this row.

How the link is stored (existing format, no invented city):

- `org_location` role `hq_in` for the Commanders (`wikidata:Q212654`): `name` (town) is empty; `county_geoid='24033'`; coordinates remain the preferred-rank Wikidata point for Northwest Stadium (Q583085, P625). Official NFL teams page has no structured city. Wikidata P115 is the stadium, whose P131 is the county (Q26807), not a municipality.
- When `county:24033` already exists (production, and the local test fixture), `org_relation` `in_county` / method `sourced` links the club (child) to that county org (parent). `org.parent_nid` stays the NFL league.
- The path is recorded on `dex.change.note` and in `franchises.json` (`notes`, `county_geoid`, `home_place_entity_id`, `change_note`).

## Dallas Wings admin1

`admin1` is **`us-tx`**, city Dallas, venue College Park Center. That is unchanged.

The official WNBA source (`https://www.wnba.com/teams` `__NEXT_DATA__`, retrieved 2026-11-19) listed `city=Dallas` and `state=OK`, which conflicts with the official city and with College Park Center in Arlington, Texas. The official state field was not used. `admin1=us-tx` comes from Wikidata P115 walking to Texas (P300 US-TX).

This conflict is noted where the format allows:

- `franchises.json` `notes` and `change_note` on the Dallas Wings object
- `dex.change.note` for `wikidata:Q21334944` (prefix `0010: add WNBA club; Official WNBA source listed the state as OK; …`)
- `change.after.notes`
- this README and `SOURCES.md`

## State-centroid pins replaced with 2026 venues

Seven clubs were stored on a round state-center coordinate. Those home points are now the venue's Wikidata P625 (`Special:EntityData`, retrieved 2026-11-19), and `county_geoid` is that venue's county. Official marketed city names are unchanged. No other club sits on a round state-center value; other shared coordinates are two or more clubs at the same arena.

| Club | Venue | QID | P625 lat, lon | County |
| --- | --- | --- | --- | --- |
| Los Angeles Lakers | Crypto.com Arena | Q186080 | 34.043055555556, -118.26722222222 | Los Angeles 06037 |
| LA Clippers | Intuit Dome | Q54958436 | 33.945127, -118.343102 | Los Angeles 06037 |
| Los Angeles Kings | Crypto.com Arena | Q186080 | 34.043055555556, -118.26722222222 | Los Angeles 06037 |
| Los Angeles Sparks | Crypto.com Arena | Q186080 | 34.043055555556, -118.26722222222 | Los Angeles 06037 |
| Vegas Golden Knights | T-Mobile Arena | Q3338973 | 36.102916666667, -115.17836111111 | Clark 32003 |
| New York Islanders | UBS Arena | Q48742753 | 40.712094, -73.727157 | Nassau 36059 |
| Connecticut Sun | Mohegan Sun Arena | Q2056942 | 41.4911, -72.0897 | New London 09011 |

Lakers, Kings, and Sparks use the club's open P115 (Crypto.com Arena). For the LA Clippers, the venue source is the official club site https://www.nba.com/clippers, which names Intuit Dome. Wikidata P115 is stale (preferred home venue is still Crypto.com Arena, Q186080, with no end date). Coordinates are Intuit Dome Q54958436 P625. Golden Knights, Islanders, and Sun match the only current P115 and the official club site (T-Mobile Arena, UBS Arena, Mohegan Sun Arena). County FIPS values were checked on the county items: Q104994 `06037`, Q108403 `32003`, Q54064 `36059`, Q54240 `09011`. The Sun's venue P131 is Connecticut the state (P625 41.6, -72.7, the old pin); the county comes from Uncasville (P276) to New London County.

## Six more clubs moved onto the current venue

These were an HQ, a city centroid, or a demolished stadium, not a state centroid. P625 matched the stored replacement with a difference of 0°. Town labels already on the row are unchanged. None of these clubs had `home_place_entity_id`, so `in_county` is unchanged. Athletics stay at Sutter Health Park and Dallas Wings stay at College Park Center.

| Club | Venue | QID | P625 lat, lon | County |
| --- | --- | --- | --- | --- |
| Gotham FC | Sports Illustrated Stadium | Q761682 | 40.736666666667, -74.150277777778 | Hudson 34017 |
| Red Bull New York | Sports Illustrated Stadium | Q761682 | 40.736666666667, -74.150277777778 | Hudson 34017 |
| LA Galaxy | Dignity Health Sports Park | Q200684 | 33.864444444444, -118.26111111111 | Los Angeles 06037 |
| Miami Dolphins | Hard Rock Stadium | Q864339 | 25.958055555556, -80.238888888889 | Miami-Dade 12086 |
| Chicago Stars FC | SeatGeek Stadium | Q999781 | 41.764722222222, -87.806111111111 | Cook 17031 |
| Las Vegas Aces | Michelob Ultra Arena | Q1888848 | 36.0907, -115.179 | Clark 32003 |

Official pages: gothamfc.com/schedule, newyorkredbulls.com/schedule, lagalaxy.com/stadium, hardrockstadium.com, aces.wnba.com. Chicago Stars club HTML fetched the same day did not name a stadium; preferred P115 (from 2016, no end) and seatgeekstadium.com (Bridgeview) name SeatGeek Stadium. County FIPS: Hudson Q490505 `34017`, Los Angeles Q104994 `06037`, Miami-Dade Q468557 `12086`, Cook Q108418 `17031`, Clark Q108403 `32003`.

## Column mapping (especially lon/lat)

`0010` inserts into production `dex.org_location` columns. There is **no `geom` column** on production.

| Insert field | Production column | Type | Notes |
| --- | --- | --- | --- |
| location key | `location_key` | text unique | `pro-sports:{qid}:home` |
| org | `nid` | int4 | identity always, from the just-inserted org |
| role | `role` | `dex.loc_role` | `hq_in` |
| town / city | `name` | text null | Commanders: empty |
| address | `address` | text null | official address when present |
| longitude | `lon` | int4 NOT NULL | `round(degrees * 100000)` |
| latitude | `lat` | int4 NOT NULL | `round(degrees * 100000)` |
| country | `country` | char(2) | `us` / `ca` |
| county | `county_geoid` | char(5) null | Commanders: `24033` |
| retrieved | `retrieved_at` | date null | `2026-11-19` |
| retracted | `retracted` | bool default false | default |
| source | `src` | int2 | `pro-sports-2026-11-19` sid |

`org.n_points` is set to 1 and `map_bbox_*` is set to the same int4 point (`xmin=xmax=lon`, `ymin=ymax=lat`). Production single-point bboxes sometimes expand one unit from float conversion; this load uses the exact point.

**Scale: degrees × 1e5, stored as int4 (~1 m).** Evidence, all read-only, 2026-11-19 America/New_York:

1. `migrations/0004_postal.sql` on main: “lat/lon = int4 degrees*1e5 (~1 m)”, with checks `lat between -9000000 and 9000000` and `lon between -18000000 and 18000000`, and API views that divide by 1e5.
2. `0002_slim.sql` / `0003_drop_planned.sql` public views: `round(st_x(l.geom)::numeric, 5)` — five decimal places is the same 1e5 grid (from when locations still had `geom`).
3. Production `wikidata:Q5558336` Giant Food `hq_in`: `lon=-7689670`, `lat=3893390`, `county_geoid=24033`, address “Landover, United States”. That is −76.89670, 38.93390, a real Landover, MD point. ×1e6 or ×1e7 would be −7.7° or −0.77°, which is not a Maryland coordinate.
4. Production `county:24033` (Prince George's County) `map_bbox` −7708600..−7667000, 3853600..3913100 = −77.086..−76.670, 38.536..39.131, which matches the county’s real extent.
5. Production `state:24` (Maryland) bbox −7948700..−7504900, 3791700..3972200 = −79.487..−75.049, 37.917..39.722, also a Maryland extent on the same grid.
6. Production `wikidata:Q778126` Intelsat, a single `hq_in` point: `lon=-7706361`, `lat=3894167` = −77.06361, 38.94167 (plausible Tysons / McLean area).

Local test of this load: Washington Commanders (Northwest Stadium 38.907777777778, −76.864444444444) stored as `lat=3890778`, `lon=-7686444`. NFL league HQ (40.7578, −73.9725) stored as `4075780`, `-7397250`.

`org.nid`, `kind.kid`, `source.sid`, `org_location.loc_id`, and `change.change_id` are `GENERATED ALWAYS AS IDENTITY`, same as production. The local fixture sets those sequences to production `last_value` so a first apply gets the same next ids production would (kid 35 = league, kid 36 = club, nid 204687+, loc_id 441730+, change_id 53+, source sid 6250). `0010` does not insert `org_ident` (wikidata stays on `org.wikidata_q` / `entity_id`) or `dex.redirect`.

## Test commands and results (local Postgres only)

Local Postgres 17 on `/tmp:5433` (user-owned cluster at `/workspace/pro-sports/pgdata`). **PostGIS is not required.** Database `ultredex_sports` is created from `tools/pro-sports/local_schema.sql`, which was regenerated from the production catalog for every table 0010 touches or references, plus fixture rows copied from production (`dex.kind` kids 1–34, `county:24033` nid 5319, parent `state:24` nid 379, `nation:us` nid 360, sources 404/447/493, topic `other` id 4, org_class / flagset ids those rows use). County/state/nation `thumb_image_id` is left null in the fixture so image binaries are not needed; every other identifying field on that chain matches production. **No Neon connection, no Neon branch, no production write.**

```bash
# cluster already running in this environment:
#   /usr/lib/postgresql/17/bin/pg_ctl -D /workspace/pro-sports/pgdata start
export PATH=/usr/lib/postgresql/17/bin:$PATH
export PGHOST=/tmp PGPORT=5433 PGUSER=box
cd /workspace/pro-sports/ultredex
./tools/pro-sports/test_local.sh
```

The script also runs the whole of `0010` inside `BEGIN; ... ROLLBACK;` on this local copy only (the file’s terminal `COMMIT` is rewritten to `ROLLBACK` for that dry run). That is a syntax, trigger, and constraint check; it is not run against Neon. Sequences do not roll back in Postgres, so the script then restores production `last_value`s before the real apply.

### Before (local fixture only)

- `dex.org`: **53** rows — `nation:us` nid 360, `state:24` nid 379, `county:24033` nid 5319, plus 50 kind-`other` fixture orgs used only as children of pre-existing `member_of` rows
- those 50 `member_of` rows point at `nation:us` and are not clubs. The 0010 after-check counts club children only, so they stay outside the expected 185
- no `club` or `league` rows
- `dex.org_location`: no `geom` column; `lon`/`lat` int4, `county_geoid` char(5)

### After (first apply)

NOTICE: `0010: inserted 7 leagues, 185 clubs, 185 member_of, 188 home points`

| Check | Result |
| --- | --- |
| kind `league` | 7 |
| kind `club` | 185 |
| kind `county` / `state` / `nation` (fixture) | 1 / 1 / 1 |
| club country `us` / `ca` | 172 / 13 |
| NFL / NBA / MLB / NHL / MLS / WNBA / NWSL clubs | 32 / 30 / 30 / 32 / 30 / 15 / 16 |
| `org_relation` `member_of` (club children only) | 185 |
| `org_relation` `in_county` | 1 (Commanders → `county:24033`) |
| `org_location` home points | 188 (185 clubs + 3 league HQs) |
| Commanders town / `county_geoid` / lon,lat / county nid | empty / `24033` / `-7686444`,`3890778` / 5319 |
| Dallas Wings `admin1` and change note | `us-tx`; note records official WNBA state=OK |
| `dex.change` action `insert` | 192 |
| `thumb_image_id` / logos | 0 |
| country `zz` | 0 |

### Dry run (`BEGIN` / `ROLLBACK`)

NOTICE: `0010: inserted 7 leagues, 185 clubs, 185 member_of, 188 home points`, then `ROLLBACK`. After rollback: 0 clubs, 0 leagues, 0 locations. Fixture nids unchanged.

### Rerun

NOTICE: `0010: 7 league orgs already present; no-op` — counts unchanged, psql exit 0.

Local test of the production-faithful schema and lon/lat rewrite was re-run 2026-11-19, 2:51 PM America/New_York.

## Snapshot size delta

Live snapshot is udx046. This load adds 192 compact listing rows (7 leagues + 185 clubs) and **no logo or thumb assets**.

Estimated listing-pack payload, using the export_snapshot row shape (`i,n,k,f,c,s,t,th,p,np,na,al`), `th` left null:

- 192 rows
- ~32,405 bytes raw JSON
- ~3,560 bytes gzip
- logo/thumb files: **0 bytes**

Family `other` already lazy-falls through in the app; no new lazy geo packs. Impact is a small addition to the main org listing pack only.

## Citation list

Retrieved 2026-11-19, America/New_York.

Official roster / clubs pages:

- NFL https://www.nfl.com/teams/ (official names and “View Full Site” club URLs)
- NBA https://www.nba.com/teams (official names and `https://www.nba.com/{slug}`); city field from the official teams-page companion stats dump
- MLB https://www.mlb.com/team official `teamsData` (official name, venue address, city, state, `defaultCoordinates`) and contact-info official-site links
- NHL official standings API (`teamName`, `placeName`) and https://www.nhl.com/info/teams club path `https://www.nhl.com/{slug}`
- MLS https://www.mlssoccer.com/clubs/ (official heading/alt, including “Red Bull New York”, and Club Site URLs) and https://www.mlssoccer.com/news/2026-mls-competition-guidelines
- WNBA https://www.wnba.com/teams `__NEXT_DATA__` (city, state, permalink, `isInactive`, `seasonDebut`)
- NWSL https://www.nwslsoccer.com/teams (official headings and Team Site URLs)

League sites and Wikidata QIDs (wbgetentities, P118 verified for clubs):

- NFL Q1215884 https://www.nfl.com
- NBA Q155223 https://www.nba.com
- MLB Q1163715 https://www.mlb.com
- NHL Q1215892 https://www.nhl.com
- MLS Q18543 https://www.mlssoccer.com
- WNBA Q2593221 https://www.wnba.com
- NWSL Q1101443 https://www.nwslsoccer.com

Every club website is the official club site from those roster pages. Cleveland Guardians contact-info href is `http://www.cleguardians.com`; `https://www.cleguardians.com` 301s to https://www.mlb.com/guardians (verified 2026-11-19).

Wikidata Action API (`wbsearchentities`, `wbgetentities`) for QIDs and, only when official structured city/state/coords were missing, preferred-rank P115 / P159 + P131 / P300 / P625.

13 Canadian clubs (official country `ca`): Toronto Raptors; Toronto Blue Jays; CF Montréal, Toronto FC, Vancouver Whitecaps FC; Edmonton Oilers, Ottawa Senators, Montréal Canadiens, Winnipeg Jets, Calgary Flames, Toronto Maple Leafs, Vancouver Canucks; Toronto Tempo.

## Unresolved items

1. **Washington Commanders home city** is empty by design (see the Commanders path above). Do not invent Landover, and do not use Landover Hills.
2. **Dallas Wings official state=OK** is recorded in the data and this doc; `admin1` stays `us-tx`.
3. **Official marketed locations that are regions, not municipalities**, were kept when they came from official structured fields: e.g. NBA/WNBA “Utah”, “Golden State”, “Minnesota”, “Indiana”, “Connecticut”, “LA”; NHL placeName “Utah”, “Minnesota”, “Florida”, “Carolina”, “Colorado”, “New Jersey”, “Vegas”, “Tampa Bay”. Admin1 was filled from Wikidata when official state/province was absent.
4. **Home city is the preferred home venue’s municipality** when only Wikidata had a location (most NFL, MLS, NWSL clubs). That can differ from the marketed name (Cowboys → Arlington; 49ers → Santa Clara; Rams/Chargers → Inglewood; Giants/Jets → East Rutherford; Union → Chester; Current / Sporting KC venue side of the state line). Official names were not changed.
5. **League HQ city** is filled only when Wikidata P159 walks to a municipality (NFL → Manhattan; MLB and NHL → New York City). NBA, MLS, WNBA, and NWSL league rows have no HQ point (WNBA P159 is the United States).
6. **Kinds `club` and `league`, and all 7 league orgs, were missing** and are added in this same change.
7. **Optional generic sport SVG** in `app/public/app.js` was not patched, so this change stays migration-plus-data. Current main already shows `UdxIco.list` for these kinds. Suggested hook is in `data/pro-sports/ICONS.md`.
8. The local test uses a production-faithful schema for every table 0010 touches or references, not a full production dump. `0010` targets the production 0005 `dex.change` shape (`table_name` / `action` / `citation_url`), not the older local-master ledger (`subject` / `op` / `batch`). Re-test on a real copy of production before applying there. Fixture county/state/nation rows omit `thumb_image_id` so image binaries are not needed.
9. `git fetch origin main` and an HTTPS clone of `github.com/ultredex/ultredex` both failed here for lack of credentials. Main tip `b6e62cd` and PR head `9bcda518` were confirmed read-only via the GitHub API.

## What was not done (by request)

- No `git push`, no update to GitHub PR #72 from this packet
- No Neon writes, no Neon branches, no `prepare_database_migration`
