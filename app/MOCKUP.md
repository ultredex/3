# udx.001: Local interface mockup

Ultredex looks like Ultrevote v3, minus votes. This is local only: no database, no deploys, no Cloudflare, and no live or preview Ultrevote.

## Run

```bash
cd /workspace/ultredex/app
npm run mockup        # builds public/app.js (esbuild), serves on http://127.0.0.1:8890
npm run qa            # headless Chromium checks + screenshots (needs the server running)
npm run build:data    # rebuilds public/snap/udx001 from the LOCAL Postgres (socket /tmp, port 5544, read-only SELECTs)
```

- Port 8890 is bound to 127.0.0.1. The server refuses ports outside 8890–8899.
- No env file is read. The `mockup`/`start` scripts no longer use `--env-file=.env.local`, and nothing reads `DATABASE_URL`.
- `GET /api/health` returns a constant: `{"ok":true,"static":true,"build":"udx.001: Local interface mockup","dv":"udx001","db":null}`.
- `/api/*` returns 404 `static_only`. All data is loaded from static files under `public/`.
- `src/db.ts` and `neon.ts` are left in place but nothing imports them.

## What you can do

- **Dex filter** (top bar): type to filter the list instantly; v3 search scoring with prefix, word start and fuzzy fallback. The `All Dex ▾` menu picks a family (Government / Institutions / Companies) or a kind. Counts update with the other filters.
- **Geo filter** (2nd bar): defaults to **United States** (DESIGN `default_geo` = `nation:us`). Pick a state or county by typing in the field or clicking the map. The crumbs go back up a level. `×` resets only Geo.
- **Topic filter** (3rd bar): derived topic tags (airline, religious, diocese, catholic, telecom…), Dex only. In People view the topic bar is disabled and says so.
- **Each filter has its own `×`.** Clearing one leaves the others alone (checked in QA).
- **Results list:** a left card on desktop and a bottom sheet at 390px. It renders 120 rows at a time as you scroll.
- **People** (bottom bar toggle): U.S. House and Senate members and candidates. The office menu offers All / House / Senate / Members / Candidates. Party appears as a colored `(D)`/`(R)` suffix. There is no vote, percentage, outcome or rank data anywhere.
- **Profiles:** every list row opens a profile at `#s=…` (pushState), so browser Back works. Each profile shows:
  - name, thumbnail, and website (or "No website on file")
  - parent and related links, identifiers, sources, and image credit
  - a map of the entity's areas and points

  Clicking an area row, or a person's role row, selects that boundary and outlines it.
- **Map:**
  - Leaflet 1.9.4, the same file as v3
  - filled areas are separated by 1px white seams
  - the dark outline appears only when a state, county, or profile boundary is selected (none at the default US view)
  - points use a canvas renderer (Starbucks: 34,979 points)
- Menus float over the list and never resize it. Bar and rail buttons never overlap; QA checks this at 390 and 1280.
- `≈` marks estimates:
  - People filtered to a county use ≈: a district counts if it overlaps more than 1% of the county's area.
  - House terms before 2017 are drawn on the 2016 (cd115) lines and marked `≈ lines`.

## Data subset (snapshot `public/snap/udx001`, 29 MB, 716 files)

Default geo is the United States, with **Pennsylvania** as the one detail state.

| Set | Count | Source |
|---|---|---|
| Dex entries | 10,727 | 10,362 orgs from the local master DB `ultredex_main` (udx.028+: Oct 20 dump + 0002_slim + 0003 + the 2026-10-29 corrections; static packs in `/workspace/ultredex/static/`; read-only; udx.026 read `ultredex_t3s`, udx.025 and earlier `ultredex_t2`) + 365 r2s dioceses |
| ↳ national tier | nation, 51 states, 3,080 counties, 101 chambers, 37 courts, 305 special districts, 1 DC council, US companies/brands | dump |
| ↳ PA tier | 1,013 municipalities, 1,547 townships, 500 unified school districts, plus companies/brands/nonprofits/colleges with a point in PA | dump |
| ↳ dioceses etc. | 365 (`church:*`) with website, point, parent, states covered | `/workspace/ultredex/r2s-copy/churches_all.csv` |
| Points | 209,729 | dump `dex` points (non-retracted) |
| People | 2,942: 978 `bioguide:`, 1,733 `fec:`, 231 `cand:` | `/workspace/people/congress_member_terms.csv`, `congress_candidates_source.csv` (House general 2016–2024), `raw/legislators-current.yaml` (websites), `r2s-copy/senate_photos_manifest.csv` (Senate candidates) |
| State and county shapes | 51 / 3,144 | dump `geo_geom` (state LOD3, county LOD2) |
| House district shapes | cd115, cd116 (2018), cd116 (2020), cd118, cd119 | v3 `assets-v3027/tiles/ushouse_*_s01.geojson` |
| PA place / county subdivision / unified school district shapes | 2,002 / 2,572 / 501 | U.S. Census TIGER/Line 2024 (public domain) in `data-src/tiger2024` (with SHA256SUMS). The dump only has stubs for these. Simplified to 0.0006°. |

- Missing fields stay blank: "No website on file", generic building or person icon, "no boundary in snapshot".
- Photos are used only when the licence is public domain or CC: unitedstates/images for Congress, and Commons seals/logos from the dump's `image` rows. Unverified or unknown-licence photos (for example bioguide portraits marked unverified, Ballotpedia) get the generic icon instead.
- Nothing comes from the NYT.

## Reused from v3

- `src/web/core/search.ts`, `states.ts`, `geo-entity.ts` are copied unchanged from `v3/packages/core/src` (box checkout `/workspace/v3-checkout/v3` @ 38d1c97). The list search and geo search use `scoreMatches`.
- Look and layout follow v3's `assets-v3027/index.html`:
  - `.v2bar` stacked bars (48px, 8px gap, blurred white)
  - `.rbtn` black round buttons with a 3px white rim in a right rail
  - `.chip` pills with a 2px #111 border
  - `.crumbs`
  - Segoe UI/system-ui 16px, #ddd map background, zoom control hidden
- URL state is `#s=` base64url JSON, as in v3.
- Leaflet 1.9.4 is copied from `assets-v3027/lib`.
- v3 House district GeoJSON (cd115…cd119).

## Stubbed or left out

- No votes, seating charts, analytics, bar graphs or charts (by design).
- No live API: `/api/v1/*` → 404 `static_only`. Profiles come from static shards `p/<sha1(id)[:2]>.json`.
- No Worker deploy. `src/worker.ts` builds the same static app but was not deployed.
- No search across multiple Geo selections and no multi-select topics: one value per filter.

## Known gaps

- `dex.person*` tables in the dump are empty, so people come from the CSVs rather than DESIGN's `person`/`person_role` tables. Roles do not include FEC status or I/C/O.
- 37 name+state pairs appear twice because the FEC gave the same-named candidate a different candidate ID in different cycles. Some former members also appear once as a member and once as an FEC-only candidate. They were not merged, because merging needs a confirmed crosswalk.
- The People→county link is an estimate (≈). It uses a >1% area overlap of each district with the county.
- Pennsylvania has 66 counties in the dump; Philadelphia is stored as the consolidated city. Counties outside PA have no municipalities, townships or school districts in this subset.
- Many orgs have no website or thumbnail in the dump, so those fields show as blank.
- Some brand and company `country` values look odd but are kept as given; for example Starbucks shows as AE.
- Thumbnails are hotlinked from `commons.wikimedia.org` / `upload.wikimedia.org` and `unitedstates.github.io`. These are free public hosts, not Ultrevote and not a DB. Offline, every image falls back to the generic icon. Everything else is local.
- UDX-004 (Low, accepted for the mockup by the lead, Oct 28): those thumbnail hotlinks are the only non-loopback requests. Known item; not fixed. A later build may cache thumbnails locally in the snapshot, with their licenses and attribution. QA (`qa/qa.mjs`, `qa/bugs.mjs`) aborts every non-loopback request by default, and a blocked external load is not counted as a console error.
- The map for a profile with points spread around the world fits to the world.
- The mobile sheet takes 52vh, so the map strip at 390px is small. Hide the sheet with the list rail button for a full map.

## Deviations from DESIGN.md

DESIGN.md was read and not modified.

- **Shape bundles are GeoJSON, not topojson.** They live at `geo/<plan>/<state>.<sha8>.json`. Seams are drawn per feature.
- **Plan slugs:** extra House plans `us-cd-115`, `us-cd-116` (2018), `us-cd-116-2020` and `us-cd-118` alongside `us-cd-119`.
- **Person IDs:** `bioguide:`, `fec:` and `cand:` prefixes. This is DESIGN open decision #2.
- **Diocese IDs** are `church:*`. They are not one of DESIGN's id schemes or kinds; they are listed as kind `institution`.
- **Topic tags:** level-3 tags come from splitting the dump's compound topic slugs (for example `company/airline;business` becomes `tag:airline`, `tag:business`), with n ≥ 3. The taxonomy is still an open decision.
- **Snapshot layout:**
  - follows `snap/<v>/manifest.json`, `search/<family>`, `topics`, `p/<hh>.json`, and `pts/<hash>.json` (delta ints, scale 1e5), with ≤200 points inlined
  - adds `geo-index.json` (states and counties with bboxes) and `members/<state>.json` (county → list indexes)
  - adds `public/current.json` as the pointer to the active snapshot

## Files

- `tools/export_snapshot.py`: the local DB + CSV → `public/snap/udx001` exporter. Runs in `.venv` (shapely, pyshp, pyyaml).
- `tools/build_web.mjs`: esbuild bundle of `src/web/main.ts` → `public/app.js`.
- `public/index.html`, `public/app.css`, `public/lib/leaflet.*`
- `src/app.ts` (static health), `src/server.ts` (static files on 8890), `src/worker.ts`
- `qa/qa.mjs`: Playwright 1.56.1 with Chromium at `/workspace/ms-playwright`. Last run: 64/64 passed, no console errors at 1280×800 and 390×844.
- `screenshots/`:
  - `home-{1280,390}.png`
  - `people-{1280,390}.png`
  - `institution-{1280,390}.png` (Pittsburgh city)
  - `person-{1280,390}.png` (John Fetterman)
  - `institution-points-{1280,390}.png` (Starbucks, 34,979 points)

---

# udx.002: National boundaries

**What changed**
- **Shape sources.** The old sources were the DB LOD state/county shapes and the v3 cd118/cd119 tile copies. Both are replaced by Geo's finished layers in `/workspace/ultredex/geo/`:

  | Plan | Geo layer | Profiles |
  |---|---|---|
  | `us-state-2024` | `states/tiger2024` | 56 |
  | `us-county-2024` | `counties/tiger2024` | 3,235 |
  | `us-cd-118` | `cd/cd118` | 441 |
  | `us-cd-119` | `cd/cd119` | 441 |
  | `us-sldl-2024` | `sldl/tiger2024` | 4,873 |
  | `us-sldu-2024` | `sldu/tiger2024` | 1,958, incl. 49 NE + 8 DC |
  | `nh-floterial-2024` | `sldl_floterial/nh2024` | 39 |

  - Profiles read Geo's `_s002` GeoJSON. It is rounded to 4 decimals, split per plan and per state, and stored as `geo/<plan>/<st>.<hash>.json.gz`. The browser gunzips it with `DecompressionStream`.
- **National home map.**
  - Geo's `states_2024.pmtiles` and `county_2024.pmtiles` are copied with hashed names into `snap/udx002/tiles/` and read over HTTP Range. The Hono `serveStatic` returns 206.
  - The reader is `src/web/pmtiles.ts`, ported from the v3 `assets-v3027/v2/congress.js` reader. Added on top of the port:
    - gzip directories and tiles
    - Hilbert tile ids
    - leaf directories
    - overzoom above z10
    - tile-space click hit-testing
  - Rendering:
    - Each layer is a Leaflet canvas GridLayer.
    - States are always drawn. Counties are drawn only for the selected state.
    - Seams are thin white lines, and the black outline appears only when a state or county is selected. The outline itself comes from the `_s002` GeoJSON.
- **District Dex entries and profiles (new).** 7,752 in total:
  - `cd119:{geoid}`: 441 for the 119th Congress (`cd:{geoid}` was the id at udx.002; since udx.005 it is only an alias for `cd119:`)
  - `cd118:{geoid}`: 441 for the 118th Congress (see the id issue below)
  - `sldu:{GEOID}`: 1,958
  - `sldl:{GEOID}`: 4,873
  - `floterial:{key}`: 39
  - All four new kinds belong to the government family. These kinds are not in DESIGN.md, which is a documented deviation:
    - U.S. House district
    - State legislative district (lower)
    - State legislative district (upper)
    - Floterial district (NH House)
  - What a district profile shows:
    - outline and parent state
    - Geo plan and vintage
    - geoid and Geo id
    - TIGER source zip links from the layer MANIFEST
  - House district profiles also list the members and candidates on that map (no votes). Person roles link to their district.
  - Floterial profiles link their base `sldl:` districts, and the base districts link back.
- **Existing Dex ids keep Geo's id scheme.** `state:{FIPS}` and `county:{GEOID}` map directly onto Geo's plan keys.
- **Alaska and the date line.** The exporter shifts east-hemisphere longitudes by −360 for any feature that spans the line. This applies to:
  - state 02
  - county 02016 (Aleutians West)
  - AK-AL in both cd118 and cd119
  - sldl 02037
  - sldu 0200S

  Bboxes are computed after the shift, so fitBounds stays continuous (−187.7…−130). The old hand-coded AK bbox is removed. The PMTiles layer wraps by itself.
- **Older House maps.** The 115th–117th Congress maps (2016–2020 roles) are not in Geo's set, so they still come from the v3 tiles copy.
- **Municipal and school layers.** PA municipality, township and school-district shapes stay on the PA-only TIGER 2024 files, because Geo's national place layer (layer 4) is still in progress.

**Geo data issues found (not fixed in Geo; handled in the export layer)**
1. **cd118 and cd119 shared the same ids** (`cd:0101` in both of Geo's indexes at udx.002), so the ids were not unique across plans. Since udx.005, Dex ids are plan-versioned: `cd119:{statefp}{dd}` for the 119th and `cd118:{statefp}{dd}` for the 118th. `cd:{statefp}{dd}` is only an alias for `cd119:` (manifest `id_aliases`), and Geo's own indexes now use `cd118:`/`cd119:` too. *(Doc corrected 2026-10-28; Tester pass-004 nit.)*
2. **NH floterial ids are `floterial:{key}`, not `sldl:`.** They have no geoid. They are kept as they are.
3. **The sldl index carries 57 `sldu:` rows** (NE 49, DC 8) copied from SLDU. They are dropped from the sldl plan, since they already exist in sldu.
4. **The `_s002` features have no `id` property.** Keys come from `geoid`, or from `floterial_key` for floterial districts.
5. **Connecticut's 8 legacy counties** (`county:09001`…`09015`, Dex plan `us-county-2020`) are not in Geo's 2024 county layer, which has the 9 planning regions instead. There is no local geometry for them, so these 8 profiles show "no boundary in snapshot".
6. **163 Geo county units have no Dex county entry:**
   - PR 78
   - territories 13
   - VA independent cities 38
   - other consolidated city-counties, stored in Dex as municipalities
   - PA 42101, which is fixed in udx.004

**Size.** `snap/udx002` is 53 MB:
- geo 14 MB (gz)
- tiles 13 MB
- profiles 21 MB

The previous `snap/udx001` is kept for rollback, and `current.json` points to udx002.

**QA.** 96/96. New checks:
- tile canvas present
- clicking PA on the tile map selects it
- profiles at 1280 and 390 with fill plus exactly one outline:
  - TX
  - Harris County
  - TX-07 (cd119)
  - PA House 101
  - NH Belknap 8 (floterial)
  - Alaska
  - Aleutians West
  - AK at-large
- the AK checks: view centred at −140…−200°, outline narrower than the map, so no wrap
- the AK home filter
- cd119 people with no votes
- floterial base links

Screenshots are in `screenshots/udx002/`.

---

# udx.003: Bigger map at 390 px

On phones (<900 px) the bottom sheet is now `height: var(--sheet)`. The sheet height is defined as:

```css
--sheet: max(200px, calc(100vh - var(--top) - var(--bot) - var(--mapH) + var(--gap)))
--mapH:  47vh
```

The Leaflet bottom controls follow the sheet. Map fitting uses the measured sheet height (`sheetPx()`), so fitBounds keeps shapes above the sheet.

Measured at 390×844 by `qa/shots.mjs`:

| | Map strip | Share of viewport | Sheet height |
|---|---|---|---|
| Before | 189 px | 22.4% | 439 px |
| After | 397 px | 47% | 231 px |

The numbers are the same in the US list, PA list, TX, Pittsburgh and House member profiles. Trade-off: the sheet shows about 3½ list rows. You can still hide it with the list rail button.

---

# udx.004: Philadelphia county fix

- PA now has 67 counties. `county:42101` "Philadelphia County" is synthesized in the export layer (FIX-001, documented in `FIXES.md`).
- The county and the city are coterminous:
  - The county profile links to "Philadelphia city" as "coextensive with".
  - The city profile links back.
  - The city remains a Municipality place entity.
- Snapshot `udx004`. `public/snap/udx002` is kept for rollback.
- QA: 102/102 (`UDX_SHOTS=udx004`).

---

# udx.005: District plan ids

- House district ids:
  - `cd119:{statefp}{dd}` for the 119th Congress (Geo `cd/cd119`)
  - `cd118:{statefp}{dd}` for the 118th Congress (Geo `cd/cd118`)
- `cd:{statefp}{dd}` is not a Dex id. It is an alias, defined in `manifest.id_aliases = {"cd:": "cd119:"}`:
  - `canonId()` resolves it in the URL state, in `openProfile`/`loadProfile` and in Dex search (exact id queries).
  - An aliased URL is rewritten in place to the canonical id.
- Geo ids are versioned too: `cd119:{geoid}` and `cd118:{geoid}` (Geo versioned its House ids in udx.006). That value is shown as `Geo id` (for example `cd119:4807`). `cd:{geoid}` is only an alias for `cd119:`. *(Doc corrected 2026-10-28; an earlier version said Geo used `cd:{geoid}`.)*
- QA: 112/112.

---

# udx.006: CT planning regions

The 9 CT planning regions are the current county-equivalents and are outlined. The 8 old counties are historic entries with no outline, linked to the regions they overlap; the overlaps come from the official Census crosswalk, with ≈ land shares. See FIXES.md FIX-004. QA: 118/118.

---

# udx.007: Missing county-equivalents

FIX-002 adds 162 county-equivalents (PR, VA cities, island areas, consolidated cities, NYC boroughs, DC) from TIGER names and GEOIDs, linked to the existing city entities without duplicating them. Every Geo county now has a Dex entry. QA: 130/130.

---

# udx.008: Split FEC id cells

FIX-003 splits multi-ID FEC cells into separate FEC ids. A profile such as Allen R. Waters now lists both FEC ids, each linked, and both cycles on one profile. Malformed ids are gone. Duplicate review: 29 groups, 73 rows. QA: 136/136.

---

# udx.009: National places and county subdivisions

Every Census place and county subdivision in the US now comes from Geo's layer 4. A state's places and towns load only when that state is picked, or when one of its ids is opened. Each profile says whether the unit is a government (Census functional status A, B, C or G) or a statistical area such as a CDP. NY, New England and other towns are outlined and linked to their county or CT planning region. PA school districts are unchanged. QA: 160/160.

---

# udx.010: Geo search scoped to the picked state

UDX-001. With a state (or a county) picked, Geo search lists that state's matches first, then the default geo's, then the rest of the country. With PA picked, "Montgomery County" + Enter now picks PA's Montgomery County and stays in PA. With nothing picked, the order is unchanged. QA: `qa/bugs.mjs` UDX-001 50/50 (Chromium + WebKit × 320/390/768/1024/1280), `qa/qa.mjs` 160/160.

---

# udx.011: Geo menu stays on screen

UDX-002. All menus stay on screen at 320 and 390: if a menu would run past an edge, it shifts back inside, and it is never wider than the screen. Menus still float over the list without shrinking it. QA: `qa/bugs.mjs` UDX-001+002 130/130, `qa/qa.mjs` 160/160.

---

# udx.012: Dex type label doesn't squeeze search

UDX-003. A long Dex type or Topic label is truncated with an ellipsis (hover or long-press shows the full label in the tooltip), and the ▾ always shows. The search field keeps a usable width (at least about 104 px for the input) at 320 px, and no buttons overlap or fall off the screen. QA: `qa/bugs.mjs` 190/190 (all three bugs, Chromium + WebKit, 5 widths), `qa/qa.mjs` 160/160.

---

# udx.013: FEC ids only from own source cell

UDX-005. A profile's FEC ids now come only from that person's own source rows. Extra ids (fec_2, fec_3) come only from the person's own multi-ID cell. When the FEC list matched a row to a member by name and that row carries another candidate's id (for example Wasserman Schultz's H4FL20023 on Diaz-Balart's 2022 row), the id stays on that candidacy row as source data but is not shown on the profile. Snapshot `udx013`. Check with `python3 tools/check_fec_ids.py`. QA: `qa/bugs.mjs` 240/240, `qa/qa.mjs` 160/160.

---

# udx.014: Short labels at 320

UDX-008. Short Dex type and People office labels ("County", "Candidates", "Members") show in full at 320 px again. The search field takes only the space the chip leaves and keeps at least 140 px (input at least 104 px); only a label too long for that space is truncated with an ellipsis. On phones the type and topic chips are a little narrower (8/7 px side padding). QA: `qa/bugs.mjs` 332/332 (Chromium + WebKit, 5 widths), `qa/qa.mjs` 160/160 in both engines.

---

# udx.015: Accented geo names

UDX-009. Accented place names from Geo's TIGER files now read correctly: "Añasco Municipio", "Bayamón Municipio", "Doña Ana County, NM", "Hagåtña", "La Cañada Flintridge city". Geo's files carry the names double-encoded; the exporter repairs each one while reading (only when it round-trips cleanly) and leaves Geo's files alone. 435 unique strings repaired; list in `review/udx015-mojibake.json`. Check any snapshot with `.venv/bin/python tools/check_mojibake.py public/snap/<dv>`. Snapshot `udx015`. QA: `qa/bugs.mjs` 402/402, `qa/qa.mjs` 160/160 in both engines.

---

# udx.016: Hartford in CT

UDX-007. With a state picked, the Geo search never leaves it on Enter. If nothing in the state matches, the menu shows "No match in <State>" and lists other places below, labelled "Elsewhere" or "Similar names elsewhere"; you can still click one or arrow to it. Connecticut's 8 historic counties and 169 towns are now searchable in the Geo field: CT + "Hartford" gives Hartford County (historic), Hartford town, East/West/New Hartford towns. A town also sets its planning region as the county filter. QA: `qa/bugs.mjs` 482/482, `qa/qa.mjs` 160/160 in both engines.

---

# udx.017: Phone geo crumb

UDX-010. On phones, a long place name in the Geo bar now ends in "…" (for example "US › CT › North…"); the full name shows on hover/long-press (title). The Geo search field always keeps room to type (input at least 104 px, same as the Dex search), and nothing in the bar overlaps. Desktop is unchanged. QA: `qa/bugs.mjs` 576/576, `qa/qa.mjs` 160/160 in both engines.

---

# udx.018: Canada layers

Canada's provinces and territories, census divisions, census subdivisions and 2023 federal ridings are in the Geo search, the Dex list (family "Canada: census and electoral areas") and the map. Type "Ontario" in Geo and pick the province: the crumbs read "Canada › Ontario", the list shows its 749 areas, and the map outlines its census divisions. Click the map or type ("Toronto") to go down a level. Every Canadian profile shows its StatCan/Elections Canada identifiers and the licence text. Canadian files load only when you use Canada; the US view is unchanged. Snapshot `udx018`.

**Data subset:** Statistics Canada 2021 cartographic boundary files (PT 13, CD 293, CSD 5,161) and Elections Canada 2023 FEDs (343), from Geo's `canada/` layers. Dex DB rows with country `ca` (provinces, territories, nation:ca, 334 wikidata rows) are not in the snapshot subset and are not linked yet.

**Known gaps:**
- A riding can't be listed under a census division filter (there is no CD↔FED membership data).
- FED land area is blank upstream, so FED profiles show none.
- The root crumb "Canada" clears back to the US home (there is no Canada-wide view yet).
- The CDR type label is long ("Census division / Division de recensement"), and some StatCan names keep a double space ("Division No.  1") as published.
- Enter on "Ontario" with nothing picked still picks Ontario County, NY (US first); the province is the next item.

# udx.019: World countries

**Source.** Geo's `world/countries/lsib11_4`: U.S. Department of State Large Scale International Boundaries / World Polygons 11.4, public domain. The exporter validates it against Geo's MANIFEST: 247 rows equal `published_count`, ids are unique and equal `country:` + ISO2, no mojibake, and the US row carries the `nation:us` alias. No issues were found.

**Ids.** Each country is `country:{iso2}`. `country:us` is canonical and `nation:us` is an exact alias:
- The manifest has `id_alias_exact`.
- The client's `canonId` resolves the alias first.
- `geo_index.default` is `country:us` with `alias: "nation:us"`.
This deviates from DESIGN.md, which names `nation:us`. That file was left unchanged.

**Loading.**
- 246 non-US rows are in `world/countries.json.gz` (19.6 KB gz).
- Shapes come from Geo's PMTiles (`tiles/world/…pmtiles`, 24.0 MB, Range reads, z0–8).
- Neither is fetched at home. Both load on Geo-search focus or when a country profile opens.
- Country profiles are built from the lazy row, so no `p/` shard is fetched.

**Geo search.** Countries come after U.S. and Canadian places (tier 4). The subtitle is "Country", "Dependency · <sovereign>" or "Other area". Picking one clears the Geo filter, because there is no world-level filter, and opens the profile.

**Profile.** It shows:
- Official name, DoS short name, ISO 3166-1 status and U.S. recognition (DoS).
- Area (km², World Polygons 11.4) and disputed areas.
- Identifiers: iso2/iso3/numeric/GENC.
- Source, plus licence, attribution and disclaimer text from Geo's MANIFEST (no URL).

**Map.** A light world base layer (`#e7e5e4`) and the attribution "World: U.S. Department of State LSIB / World Polygons 11.4 (public domain)" appear only while a non-US country profile is open. Both are removed when it closes.

**Gaps.**
- No Dex name search for countries; exact id works (`country:jp`).
- PR/GU/VI/AS/MP are both U.S. "states" and `country:xx` areas.
- EH and AX are listed by Geo as `not_separate`.
- Fits for the 6 countries that cross 180° (RU, FJ, KI, NZ, UM, US row) use Geo's RFC 7946 west>east bboxes until udx.020.

**Tests (bugs.mjs `019`).**
- No world requests at home.
- The world file loads once.
- Japan profile details, ISO ids, licence, PMTiles requests, fit, attribution and no shard.
- French Polynesia shows as a dependency of France.
- Georgia the state is listed before Georgia the country.
- `nation:us` resolves to `country:us`.
- Ontario's link opens Canada.
- Back removes the world layer.

# udx.020: Alaska bbox

**Convention.** Every bbox in the snapshot is `[west, south, east, north]` with `west <= east` and the centre in [-180, 180]. An area that crosses 180° extends past it:
- Alaska: `-187.65 … -129.97`
- Russia: `19.64 … 191.00`
- Fiji: `176.88 … 181.77`
- Kiribati: `-190.48 … -150.20`
- New Zealand: `165.87 … 184.17`
- U.S. Minor Outlying Islands: `-193.40 … -75.00`
- United States (World Polygons): `-187.56 … -66.95`

Antarctica keeps `-180 … 180` because it circles the pole. The manifest states the rule in `bbox_rule`.

**Rule (exporter `lon_interval`).** Take all longitudes of the area's own geometry and find the widest empty arc. If that arc is the one across 180, nothing changes. Otherwise the far side is shifted by ±360, so the outline and bbox are continuous. This replaces the udx.002 heuristic (`min < -100 and max > 100`, shift all positive longitudes), which was right for Alaska but would misfire on any area wider than 200° that does not cross 180. The TIGER output is byte-identical to udx.019.

**Sources (manifest `bbox_fixes`, 13 rows).**
- The 7 Alaska TIGER rows: Geo's index has the naive `-179.23109 … 179.85968`. Ours comes from the `_s002` / load geometry.
- The 6 world rows: Geo's index has RFC 7946 west > east. Ours keeps Geo's edge values ±360, checked against `world_countries_lsib11_4_s002.geojson.gz` to within 0.05°.

**Client.** `fitBbox` turns any west > east box continuous before `fitBounds`, as a safety net. On phones, minZoom 2 shows about 112–137° of longitude, so Russia and UM are centred but not fully in view.

**Check.** `tools/check_bbox.py` reports the counts below.

| Snapshot | Bboxes | Failures | Wide point sets | Narrower across 180 |
|---|---|---|---|---|
| udx020 | 101,918 | 0 | 55 | 22 (still > 180°) |
| udx019 | 101,918 | 6 (rfc7946 west > east: FJ, KI, NZ, RU, UM, US row) | 55 | 22 |

Wide point sets are brand/chain profiles whose locations span more than 180°. Profile fits for points use the 2nd–98th percentile, so these are listed in `review/udx020-bbox.json` and not changed.

**Tests (bugs.mjs `020`).**
- `bbox_fixes` holds the 13 ids with rule and source, and the US row runs -187.56…-66.95.
- RU, FJ, KI, NZ, UM, Alaska and Aleutians West fit on the area across 180, not the whole world.

# udx.021: In-state typos

With a state or province picked, the Geo menu works in this order:
1. **Real matches in the picked area** (exact, prefix or word start) come first, as since udx.010. Enter picks the first.
2. **Otherwise, an exact state, province or country name** (PA + "New York", PA + "France") is first and pre-selected. It's a deliberate switch, so Enter goes there.
3. **Otherwise, typo matches inside the picked area** are listed first under "Similar names in <State>", pre-selected, and Enter picks the first. They're found by a second typo pass on the area's own pool, because the shared search core only runs its typo pass when nothing matches anywhere.
4. **Otherwise** the menu says "No match in <State>" and nothing is pre-selected, so Enter stays. Matches elsewhere are listed under "Elsewhere" or "Similar names elsewhere", and ↓ + Enter or a click can still pick one.

A typo match outside the picked area is never pre-selected. With nothing picked, the national order is unchanged.

# udx.022: Double spaces in names

Display and search names are whitespace-normalized in the export, on every layer: each run of whitespace becomes one space, and the ends are trimmed. The published string stays in `nr` (index and list rows) or `name_raw` (profiles). See FIX-006. "Division No. 1" is now an exact match for Division No. 1, so it ranks above the prefix match Division No. 10 and Enter picks it. The search core also treats a run of whitespace in the query as one space.

# udx.023: Accent-insensitive search

Search (Geo menu and Dex) ignores accents: query and names are folded the same way (NFD, combining marks removed, plus ø→o, æ→ae, œ→oe, ß→ss, ł→l, đ/ð→d, þ→th, ı→i, ħ→h). Typing "Montreal" finds Montréal; names are still shown with their accents. No data change (snapshot `udx022`).

# udx.024: France bbox

Opening a country fits the map to its main landmass: France shows metropolitan France and Corsica, not Clipperton in the Pacific; Chile leaves out Easter Island, Ecuador the Galápagos, Portugal the Azores and Madeira, Spain the Canaries. The profile says "Map view: fitted to the main landmass" and gives the full extent. 23 countries; the shape drawn is still the whole country. Snapshot `udx024b`.

# udx.025: Brand country

A brand shows a country only when our data says where it is based: its own headquarters location, or its parent company's. Starbucks no longer shows the United Arab Emirates (its first store in the data). 158 brands now show no country rather than their first store's; they are listed in `review/udx025-brand-country.csv` for sourcing. Snapshot `udx025`.
