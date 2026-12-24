# Sources for 0010 pro-sports franchises

Full hand-off: [README.md](README.md).

Retrieved 2026-11-19, America/New_York. Official league and club pages first; Wikidata API for QID, and for home city / admin1 / coordinates only when the official page had no structured field (or, for Dallas Wings admin1, when the official state field conflicted).

## League roster pages

| League | Official roster / clubs page | League site |
| --- | --- | --- |
| NFL | https://www.nfl.com/teams/ | https://www.nfl.com |
| NBA | https://www.nba.com/teams | https://www.nba.com |
| MLB | https://www.mlb.com/team | https://www.mlb.com |
| NHL | https://www.nhl.com/info/teams and official standings API (api-web.nhle.com) | https://www.nhl.com |
| MLS | https://www.mlssoccer.com/clubs/ and https://www.mlssoccer.com/news/2026-mls-competition-guidelines | https://www.mlssoccer.com |
| WNBA | https://www.wnba.com/teams | https://www.wnba.com |
| NWSL | https://www.nwslsoccer.com/teams | https://www.nwslsoccer.com |

## League Wikidata items (verified via wbgetentities)

- NFL Q1215884, NBA Q155223, MLB Q1163715, NHL Q1215892, MLS Q18543, WNBA Q2593221, NWSL Q1101443

## Club official websites

Each club's `org.website` / `change.citation_url` is the official club site taken from the league roster page (NFL "View Full Site" CTA, NBA `nba.com/{slug}`, MLB contact-info official-site link, NHL `nhl.com/{slug}`, MLS "Club Site", WNBA permalink, NWSL "Team Site"). The Cleveland Guardians contact-info href is `http://www.cleguardians.com`; HTTPS of that host 301s to https://www.mlb.com/guardians (verified 2026-11-19).

## Wikidata

Club QIDs were resolved with the Wikidata Action API (`wbsearchentities` + `wbgetentities`) and accepted only when claim P118 (league) matched the league QID above, except the 2026 Portland Fire which uses Q130329996 (the current WNBA item). Q1470412 is the dissolved 2000–2002 Portland Fire and was not used.

Home city / admin1 / coordinates from Wikidata use preferred-rank P115 (home venue) then P159 (headquarters), walking P131 to a municipality and P300 (ISO 3166-2). Official structured city/state fields were never overwritten.

Seven clubs had been pinned to a state centroid. Those pins are now the current 2026 home venue, from Wikidata `Special:EntityData` P625, with `county_geoid` taken from the venue's county (P882). For the LA Clippers, the venue source is the official club site https://www.nba.com/clippers (retrieved 2026-11-19), which names Intuit Dome. Wikidata P115 is stale: the preferred home venue is still Crypto.com Arena (Q186080) with no end date. Coordinates are Intuit Dome Q54958436 P625, not the stale P115 item.

| Club | Venue | Wikidata | P625 (lat, lon) | County FIPS |
| --- | --- | --- | --- | --- |
| Los Angeles Lakers | Crypto.com Arena | Q186080 | 34.043055555556, -118.26722222222 | Los Angeles 06037 |
| LA Clippers | Intuit Dome | Q54958436 | 33.945127, -118.343102 | Los Angeles 06037 |
| Los Angeles Kings | Crypto.com Arena | Q186080 | 34.043055555556, -118.26722222222 | Los Angeles 06037 |
| Los Angeles Sparks | Crypto.com Arena | Q186080 | 34.043055555556, -118.26722222222 | Los Angeles 06037 |
| Vegas Golden Knights | T-Mobile Arena | Q3338973 | 36.102916666667, -115.17836111111 | Clark 32003 |
| New York Islanders | UBS Arena | Q48742753 | 40.712094, -73.727157 | Nassau 36059 |
| Connecticut Sun | Mohegan Sun Arena | Q2056942 | 41.4911, -72.0897 | New London 09011 |

County check, same retrieval: Los Angeles County Q104994 P882 `06037` (Crypto.com Arena via Los Angeles Q65; Intuit Dome via Inglewood Q621549). Clark County Q108403 P882 `32003` (T-Mobile Arena P131). Nassau County Q54064 P882 `36059` (UBS Arena P276 Elmont Q3300920). New London County Q54240 P882 `09011` (Mohegan Sun Arena P276 Uncasville Q7882479; the venue's own P131 is the state, whose P625 is the old centroid 41.6, -72.7).

Six more clubs were pinned to an HQ, a city centroid, or a demolished stadium. Wikidata P625 of the current venue matches the values below with no difference above 0.001°. Official pages agree, except the Chicago Stars club pages fetched on 2026-11-19 did not include a stadium name in the HTML; the preferred P115 (SeatGeek Stadium, from 2016, no end) and https://www.seatgeekstadium.com (Bridgeview) do. Athletics and Dallas Wings were left on their official venues. Town names already on the row were not rewritten, and none of these six had a `home_place_entity_id`, so no `in_county` row changes.

| Club | Venue | Wikidata | P625 (lat, lon) | County FIPS | Was |
| --- | --- | --- | --- | --- | --- |
| Gotham FC | Sports Illustrated Stadium | Q761682 | 40.736666666667, -74.150277777778 | Hudson 34017 | Whippany HQ. https://www.gothamfc.com/schedule ; preferred P115 from 2020 |
| Red Bull New York | Sports Illustrated Stadium | Q761682 | 40.736666666667, -74.150277777778 | Hudson 34017 | Giants Stadium. https://www.newyorkredbulls.com/schedule ; P115 from 2010 |
| LA Galaxy | Dignity Health Sports Park | Q200684 | 33.864444444444, -118.26111111111 | Los Angeles 06037 | Los Angeles city. https://www.lagalaxy.com/stadium ; P115 Q200684 |
| Miami Dolphins | Hard Rock Stadium | Q864339 | 25.958055555556, -80.238888888889 | Miami-Dade 12086 | Miami city. https://www.hardrockstadium.com ; P115 Q864339 |
| Chicago Stars FC | SeatGeek Stadium | Q999781 | 41.764722222222, -87.806111111111 | Cook 17031 | Chicago city. Preferred P115 from 2016; seatgeekstadium.com |
| Las Vegas Aces | Michelob Ultra Arena | Q1888848 | 36.0907, -115.179 | Clark 32003 | Henderson. https://aces.wnba.com ; P115 Q1888848. Venue P131 is Nevada; county via Paradise Q984542 |

County check: Hudson Q490505 P882 `34017` (Harrison Q336330). Los Angeles Q104994 `06037` (Carson Q494690). Miami-Dade Q468557 `12086` (Miami Gardens Q721455). Cook Q108418 `17031` (Bridgeview Q913915). Clark Q108403 `32003` (Paradise Q984542).

## Notes recorded in this load

- **Washington Commanders.** Official NFL teams page has no structured city. Preferred Wikidata home venue is Northwest Stadium (Q583085), P131 Prince George's County, Maryland (Q26807). Landover CDP (Census GEOID 2445325) was not in repo data or production as a census place or municipality (read-only SELECT, 2026-11-19). The home location is therefore linked to `county:24033` and the town is left empty. Landover Hills town (`muni:place:2445400`) is a different place and was not used. See README.md.
- **Dallas Wings.** Official WNBA JSON (`https://www.wnba.com/teams` `__NEXT_DATA__`, 2026-11-19) listed `city=Dallas` and `state=OK`. `admin1` is kept as `us-tx` because that official state field conflicted with the official city and with College Park Center. The conflict is noted on the club's `dex.change` row and in `franchises.json`. See README.md.

The full hand-off (counts, tests, citations, unresolved items) is in [README.md](README.md).
