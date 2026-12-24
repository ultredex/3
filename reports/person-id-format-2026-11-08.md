# Ultredex person-id format vs v3 (Nov 8, 2026, 3:25 PM ET)

Local read-only work on `udx_next2_20261104` and the Oct 20 `v3src` dump, plus the cached v3 file `work/v3compat-20261102/v3-8b42394b/v3/db/migrations/pending/031_candidates.sql`. No Neon queries or writes, no Ultrevote access, live dex085 and `app-fs58` untouched. No person rows were rewritten (the `cand:<dex_id>` switch stays held, as on Nov 4).

This closes bootstrap gap 4 as an analysis. It does not block an Ultredex `dex.*` load.

## Current Ultredex primary ids (`dex.person.person_id`)

10,793 people (up from 2,888 in the Nov 2 compat DB):

| scheme | count | examples |
|---|---:|---|
| `ocd-person:` | 7,301 | `ocd-person:00175071-948a-4814-b66e-b07b2ec7785d` |
| `fec:` | 1,694 | `fec:H0AL01097` |
| `bioguide:` | 979 | `bioguide:A000055` (Robert Aderholt) |
| `cand:` | 806 | `cand:abbott-greg`, `cand:anderson-john` |
| `{st}-leg:` | 13 | `vt-leg:` 9, plus one each of `la-leg`, `nm-leg`, `ok-leg`, `tx-leg` |

`person_ident` extras (not primary ids): `ocd_person` 7,313 · `fec_cand` 2,736 · `bioguide` 979 · `wikidata` 130. Fifty-four people have more than one `fec_cand` ident.

## What v3 actually accepts

There are two v3 contracts, and they disagree about `cand:`:

1. **Applied `usd.person` in the Oct 20 dump** (0 rows; this is the live table shape in that dump). `person_scheme_check` allows only `bioguide`, `ocd-person`, `ca-mp`, `{st}-leg`, and `ca-{st}-leg`. It rejects both `cand:` and `fec:`.
2. **Pending v3 migration 031** (`031_candidates.sql`, still under `pending/` in the Nov 2 cache of `v3/build` @ `8b42394b`; the file says it is not a release and was not applied). `usd.candidate_profile.person_id` must match:

```
^(bioguide:[A-Z][0-9]{6}|ocd-person:<uuid>|{st}-leg:<nonspace>|cand:[a-z0-9-]+)$
```

and a `cand:` id must equal `cand:` plus that row's frozen people-dir `dex_id` (often a slug plus a 6-hex disambiguator, e.g. `aaron-bean-4dc9eb`). `fec:` may appear as an alias, not as a primary `person_id`. 031 is written to retire the older person tables once G approves it.

Oct 20 `usd.candidate.candidate_key` values (319 rows) are unprefixed slugs such as `anderson-john`, not `cand:…` and not slug-plus-hex (318 of 319 are plain slugs; `all-others` is the leftover).

## How Ultredex ids score

Against the pending 031 regex (the more permissive, and the one that would allow `cand:`):

| bucket | count | 031 regex |
|---|---:|---|
| `bioguide:` | 979 | all pass |
| `ocd-person:` | 7,301 | all pass (canonical UUID) |
| `{st}-leg:` | 13 | all pass |
| `cand:` | 805 | pass the charset regex |
| `cand:o'dea-joe` (Joe O’Dea) | 1 | fail (apostrophe) |
| `fec:` | 1,694 | all fail (scheme not allowed as primary) |

8,293 people already use a primary scheme that both contracts accept (`bioguide` / `ocd-person` / `{st}-leg`). 9,098 pass the 031 regex if `cand:` slugs are kept. 1,695 fail 031: every `fec:` person, plus Joe O’Dea's apostrophe.

None of the 1,694 `fec:` people and none of the 806 `cand:` people have a `bioguide` or `ocd_person` ident that could be promoted without minting a new id. 1,671 of the `fec:` people already store a matching `fec_cand` ident (`value` equals the `fec:…` suffix); 23 have no `fec_cand` ident (listed below). 203 `cand:` people also have an `fec_cand` ident.

## `cand:` overlap with the Oct 20 v3 candidate list

806 Ultredex `cand:` slugs vs 319 Oct 20 `usd.candidate.candidate_key` values:

- 219 slugs match (Nov 2 reported 221 of 231 manifest keys; the Oct 20 DB key set is 319 and the overlap is 219).
- 587 Ultredex `cand:` slugs are not in that dump.
- 100 dump keys are not Ultredex `cand:` slugs. 70 of those 100 names match a person exactly; 63 of those matches are `bioguide:` incumbents (expected: Tammy Baldwin, Adam Schiff as `Adam Schiff`, Bernie Sanders, J.D. Vance, and so on). The other misses are name-form differences (`Joseph R. Biden Jr.`, `Donald J. Trump`, `All others`) rather than missing people in several checked cases.

No Ultredex `cand:` id uses the `…-<6 hex>` people-dir `dex_id` shape that 031's comment cites. A silent switch to `cand:<dex_id>` would change all 806 `cand:` ids and still would not fix the 1,694 `fec:` primaries.

## `fec:` people with no `fec_cand` ident (23)

Johnny Ray Salling (`H0MD02230`), Tim Kelly (`H0MI05162`), Desiree Tims (`H0OH10116`), Alek Skarlatos (`H0OR04107`), Beth Doglio (`H0WA10075`), Wendy Rogers (`H2AZ09035`), Barbara Kirkmeyer (`H2CO08079`), Regan Deering (`H2IL13179`), Shelli Yoder (`H2IN09167`), Patrick Schmidt (`H2KS02143`), Matthew Lehman (`H2KY04212`), Jeremy Shaffer (`H2PA17160`), Heidi Campbell (`H2TN05438`), Natasha Hill (`H2WA05105`), Ann Roe (`H2WI01100`), Brad Pfaff (`H2WI03122`), Doug Owens (`H4UT04011`), Clarke Tucker (`H8AR02159`), Karen McCormick (`H8CO04091`), J.D. Scholten (`H8IA04106`), Matt Longjohn (`H8MI06155`), Jeramey Anderson (`H8MS04438`), Jay Webber (`H8NJ11217`).

## Recommendation (no data change this run)

Keep current `dex.person.person_id` values for any later Ultredex Neon load of `dex.*`. Alignment with Ultrevote still needs a coordinated decision before Ultredex writes people into Ultrevote:

1. Do not remint `cand:` slugs to `cand:<dex_id>` here. That switch has been held since Nov 2 / Nov 4, v3 031 is still pending in the cached tree, and Ultredex slugs already satisfy 031's charset regex (except Joe O’Dea).
2. The real format blocker for a future Ultrevote write is `fec:` as a primary id (1,694 people, 15.7%). v3 allows FEC only as an alias / `official_ids` entry. Those rows need a different primary scheme (`cand:…`, `bioguide:`, `ocd-person:`, or `{st}-leg:`) plus G's choice of how to mint it. Inventing OCD UUIDs would be wrong.
3. Fix `cand:o'dea-joe` (apostrophe) if `cand:` ids are kept, so the id stays in `[a-z0-9-]`.
4. Optionally backfill the 23 missing `fec_cand` idents from the `fec:` suffix. Not done here.

Until that decision, Ultredex can load its own `dex.person` table as-is. `v3compat.person` currently passes `person_id` through unchanged, so it would not make an Ultrevote insert succeed for the `fec:` rows.

## Not done this run

- No remints, merges, or ident backfills.
- No Neon pre-import check (nothing is ready to write; last empty-catalog inventory at 11:21 AM ET still stands, and waking compute just to re-read emptiness would spend budget).
- No `dex_api` / `dex_web` view rewrite (still repo work, blocked on GitHub access). Geometry-using views confirmed locally: `dex_api.v1_org_location`, `dex_web.v1_profile` (`org_x.map_bbox`), `dex_web.v1_profile_points`, `dex_web.v1_profile_areas` (`geo_unit.bbox`), plus `v3compat.entity_location` and `v3compat.unit`. `dex_api.v1_postal_code` already divides integer lon/lat by 1e5.
