# Ultredex DB cleanup queue for Fixer (from handoff/08-db-findings.md, Nov 19 2026)

Rules: every item is one fix or one type of fix / tweak / feature (RULE 4 build scope) = ONE PR = ONE build, gated and shipped alone (RULE 4). Work on a local copy or a Neon copy branch, never production `br-sparkling-river-b445pvqb`. No new Neon scans; no outside scraping (fixes use only data already in the DB). Every id change adds a `dex.redirect` row so old URLs keep working. After each fix, re-run the matching count below and expect the "after" value.

Note: the Neon project has only the production branch. The first lane to ship a fix (Fixer, item 3) creates the one shared copy branch, and every lane reuses it.

## P1 small, certain, user-visible
1. Chamber ids: `us-house`, `us-senate` lack `chamber:` prefix. Rename to `chamber:us-house` / `chamber:us-senate` + 2 redirects. Check: 0 chamber rows without prefix.
2. `kind.agency` has null `id_prefix` (10 orgs, all `wikidata:Q…`). Set prefix rule `wikidata:` (1 row in `dex.kind`). Check: 0 agency prefix mismatches.
3. Inception after end date: `wikidata:Q7537634`, `wikidata:Q8045809` have `meta.inception` > `valid_to`. Correct whichever date is wrong using their own `org_source` rows. Check: 0.
4. 2 non-retracted US HQ rows missing `county_geoid`: `wikidata-p159:Q864407`, `wikidata-p159:Q598884`. Fill from lat/lon point-in-county using local geo data. Check: 0.
5. 3 `dex.source.url` values are relative paths (`static/postal/NOTICE`, the two `geo/world/adm1|adm2/gbmix_*_index.csv`). Make absolute site URLs or move to a path field. Check: 0 urls without scheme.
6. 4 orgs with more than one parent/parent_org relation: `wikidata:Q136654852`, `wikidata:Q136655445`, `wikidata:Q16846423`, `wikidata:Q61889291`. Keep one parent each (match `org.parent_nid`). Check: 0.
17. Missing provenance: 20 orgs have `org.src` set but no `dex.org_source` row. These are the Iraq, Mali and Norway subdivisions (`subdivision:iq-*`, `ml-*`, `no-*`). Add the org_source rows from each org's existing `src`. Check: 0 orgs with src but no org_source. Owner: Dex governments, shipped through Fixer.

## P2 larger, needs a best-call decision (RULE 1: make it and go)
7. Colleges typed as company/nonprofit: 1,901 company + 549 nonprofit with `ipeds:` ids; `kind.institution` has 0 rows. Recommended call: give `institution` the `ipeds:` prefix and retype all 2,450 to `institution` (ids unchanged, so no redirects). Check: 0 `ipeds:` rows outside `institution`; company prefix mismatch 0.
8. Duplicate name+country: 84 current company/brand/nonprofit groups (e.g. `ATA College@us`, `Air Georgia@ge`, `Airtel Kenya@ke`). Do item 7 first (many are colleges). Then per group: merge true duplicates (retire loser via `dex.change`, redirect) or leave distinct ones. Check: groups count down, 0 merged ids without redirect.
9. Country `zz`: 621 orgs (579 company, 40 brand, 2 nonprofit). Fill country only where the DB already shows it (non-retracted HQ location country, or a parent's country). Rest stay `zz`. Report how many resolved.
10. Brands with no parent: 1,065 current (818 with HQ). Set `parent_nid` only where an existing `org_relation` (`brand_of`/`parent_org`) already names one. Rest go to a review list, not guessed. Report how many linked.

## P3 people (after DESIGN §11 candidate decision, best call allowed)
11. 1,671 `person_id` = `fec:…`. Re-key to `ocd_person` (or `bioguide`) where that ident already exists for the person, with redirects. Check: count of `fec:` primary ids.
12. 46 same-name current person groups (Adam Smith, Andrew Jones, Bill Weber…): work through `app/review/duplicate-people.md`; merge only where idents match.

## P4 small cleanups / confirm only
13. One-char names: `wikidata:Q287662`=N, `wikidata:Q3326234`=R, `wikidata:Q407009`=3. Check against own sources; `municipality:fr-80829`=Y is a real commune, leave it.
14. Historic codes: `dd`=3, `yu`=5 all have `valid_to` (OK, no change). `xk`=10 Kosovo: keep `xk`, no change. Just confirm UI labels them as historic/Kosovo.
15. Images `public=false` (ids 382, 11780) and 53 retracted HQ locations: no DB change; Dater is confirming they are not in the live snapshot.
16. `dex.dataset` row (version 0, `local-load-test`, Oct 29): refresh LAST, after the reviewed cleanup load, never as a hot edit.

Not bugs, do not "fix": 132,678 orgs without org_location and 5,812 with n_points>0 but no HQ (points live in the static pack); empty `org_topic`.
