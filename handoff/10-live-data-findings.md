# Ultredex live-site data-quality audit

Read-only audit of what the live workers actually serve. No Neon connection, no writes to any repo, Drive, R2, Cloudflare, or database.

- **When:** Thursday, November 19, 2026, starting about 3:10 AM America/New_York (EST, UTC-5).
- **Hosts (identical for every check below):** https://ultredex.ultredex.workers.dev/ and https://v1.ultredex.workers.dev/
- **App:** dex145, shipped November 18, 2026 at 5:50 PM America/New_York. Live HTML (6,304 bytes, same MD5 on both hosts) references `app.dex145.044a404b7b2b8e8e81a21cff54d53211.js` (246,199 bytes) and `app.dex143.fe0c4f2daaf1a73d43f00ef45fffa358.css`. Those bytes match the shipped source zip.
- **Snapshot:** `udx046`, via `/current.json` → `/snap/udx046/manifest.a063fee607125ef4b9bce0194e7ed945.json`. Manifest `built_at` is November 10, 2026 at 9:28 AM America/New_York. The site has no `/api/{org,entity,profile,…}` data API (those return `{"ok":false,"error":"static_only"}`). Data is static packs under `/snap/udx046/` plus `/current.json` and `/valid-to.json`.
- **Served volume vs today’s Neon audit** (`db-findings.md`): live dex index is **23,629** orgs (manifest `subset.dex` agrees) vs Neon **138,745**; live people **2,920** vs Neon **10,766**. This is a PA-centered subset plus later US company/nonprofit appends (`dex088` / `dex089c`), not a full DB export. Comparisons below say when a Neon issue is present in this snapshot, present with a different count, or not packed at all.

Pack filenames that use an 8-hex suffix match `sha256(file)[:8]` (dex, people, topics, meta, profile shards, world countries after gunzip). All 256 profile shards also match `meta.sha256`. Core boot files (manifest, dex, dex-head, people, topics, geo-index boot/counties, valid-to, lp nat/cd119, school-names, tiles listed in HTML) returned HTTP 200 with the expected JSON/gzip/pmtiles types.

---

## A. Load and serving problems

### 1. All brand store-point sidecars (`pts/…`) 404

**What’s wrong:** 71 current brand profiles tell the app to load map points from `map.points_ref` paths such as `pts/838f05d360c7.6b0de9fa.json`. The loader (`A(points_ref)`) resolves those under the snapshot prefix, i.e. `/snap/udx046/pts/…`. Every path tried returns **404**. `meta.sha256` still lists **75** `pts/` files, so they were in the export, but they are not in the live manifest and are not on the workers. About **202,215** store points are therefore advertised (`n_points`) but cannot be drawn. This matches the handoff question about sidecars after the dex140 restore: `lp/` and `lpa/` are present; `pts/` is the missing set.

**Count:** 71 unique refs, 71/71 sampled-as-all 404 (Home Depot, Starbucks, 7-Eleven, and the rest). `n_points` sum = 202,215.

**Examples:**

| ID | Name | n_points | Live URL (404) |
| --- | --- | ---: | --- |
| `wikidata:Q259340` | 7-Eleven | 54,073 | `/snap/udx046/pts/6f2290646a46.fea2549d.json` |
| `wikidata:Q37158` | Starbucks | 34,980 | `/snap/udx046/pts/ddc57ce603f3.a1a5653d.json` |
| `wikidata:Q38076` | McDonald's | 34,827 | `/snap/udx046/pts/415733dc48f3.9f00a864.json` |
| `wikidata:Q2078880` | CVS Pharmacy | 8,832 | `/snap/udx046/pts/5f179c8beed8.98534622.json` |
| `wikidata:Q864407` | The Home Depot | 2,209 | `/snap/udx046/pts/838f05d360c7.6b0de9fa.json` |

**Shown by:** profile shards `/snap/udx046/p/*.json` (`map.points_ref`); GET of those `pts/` URLs on both workers.

**Suggested fix:** Restore the 75 `pts/` objects from the udx046 export into the live snapshot (same hashes as `meta.sha256`), add them to the manifest if the app relies on it for inventory, and confirm a large brand (Starbucks / 7-Eleven) actually plots points. Do not rebuild from scratch unless the export copies are gone.

### 2. Non-US country flags are missing

**What’s wrong:** The app requests `/img/flags/US.png` for the United States (that file is present, 1,891 bytes) and `/img/flags/c/{iso2}.png` for every other country. Those country files 404. Broken images are hidden via `onerror`, so world/company rows simply show no flag.

**Count:** US flag 200; every non-US probe 404 (ca, gb, de, fr, jp, il, cn, plus name-case variants). World pack has 246 countries; 54 live brands have a non-US or null country and would hit this path when a flag is requested.

**Examples:** `/img/flags/c/ca.png`, `/img/flags/c/gb.png`, `/img/flags/c/de.png`, `/img/flags/c/jp.png`, `/img/flags/c/il.png` (all 404 on both workers).

**Shown by:** `app.dex145.js` flag helper; GET `/img/flags/…`.

**Suggested fix:** Publish the country-flag PNGs the app already points at (`/img/flags/c/{iso2}.png`, lowercase ISO 3166-1 alpha-2), at least for countries that appear in the world pack or in dex `c` values.

### 3. US territory state flags are missing

**What’s wrong:** State flags are loaded as `/img/stateflags/{State_Name}.png` (spaces → underscores). The 50 states plus DC and Hawaii work (e.g. `Kansas.png`, `District_of_Columbia.png`, `Hawaii.png`). The five territory names in `geo-index` boot do not have files, so a territory filter shows a broken (then hidden) flag.

**Count:** 5 missing of 7 territory/DC/Hawaii names; 5/5 probed 404.

**Examples (names as served in `/snap/udx046/geo-index.501575c8.boot.json`):**

- `state:72` Puerto Rico → `/img/stateflags/Puerto_Rico.png`
- `state:66` Guam → `/img/stateflags/Guam.png`
- `state:60` American Samoa → `/img/stateflags/American_Samoa.png`
- `state:69` Commonwealth of the Northern Mariana Islands → `/img/stateflags/Commonwealth_of_the_Northern_Mariana_Islands.png`
- `state:78` United States Virgin Islands → `/img/stateflags/United_States_Virgin_Islands.png`

**Shown by:** geo-index boot + GET of those image URLs.

**Suggested fix:** Add the five territory flag PNGs under the exact file names the boot state labels produce.

### 4. `/api/health` reports a stale build and snapshot

**What’s wrong:** The only live API route that returns data is `/api/health`. It says the site is static (good: `"db":null`) but advertises the wrong build and dataset: `"build":"udx.092 dex092","dv":"udx045"`. Live HTML, `/current.json`, `/valid-to.json`, and the manifest all say **dex145 / udx046**.

**Count:** 1 endpoint, same stale body on both workers (74 bytes).

**Example body:** `{"ok":true,"static":true,"build":"udx.092 dex092","dv":"udx045","db":null}`

**Shown by:** GET `/api/health` on both workers.

**Suggested fix:** Point the health payload at the same `current.json` / deploy record the HTML uses (`dex145`, `udx046`) so operators do not roll back or debug the wrong snapshot.

### 5. Postal credit “Notice” link 404s

**What’s wrong:** After postal data loads, the UI links to `ot + "postal/NOTICE"` → `/snap/udx046/postal/NOTICE`. That URL 404s. `/postal/NOTICE` (no snap prefix) is not a notice file either; it falls through to the 6,304-byte HTML app shell.

**Count:** 1 advertised credit file, 404 on both workers.

**Example:** `/snap/udx046/postal/NOTICE`

**Shown by:** `app.dex145.js` (`mo("NOTICE")`); GET of that path. `/snap/udx046/postal/points/index.json` itself is 200 (4,843,836 postal rows advertised).

**Suggested fix:** Place the NOTICE text at `/snap/udx046/postal/NOTICE` (or change the credit link to a URL that already exists). Do not leave the SPA HTML as the fallback.

### 6. Couche-Tard is in the search index but has no profile shard

**What’s wrong:** `wikidata:Q2836957` (Couche-Tard) is in `/snap/udx046/search/dex.cd72a872.json` with a Commons logo, country `ca`, and aliases, but it is **absent** from its profile shard `p/fd.e33690c1.json` (SHA-1 of the id starts with `fd`). It is the only dex id missing from the 26,548 packed profiles (manifest `counts.profiles` = 26,548 = 23,628 orgs + 2,920 people). Opening the row will fail to load a profile.

**Count:** 1 org (of 23,629 dex rows).

**Example:** `wikidata:Q2836957` “Couche-Tard”, kind `company`, country `ca`. Thumb: `https://commons.wikimedia.org/wiki/Special:FilePath/Alimentation_Couche-Tard_logo.svg`.

**Shown by:** dex pack vs shard `p/fd.e33690c1.json`.

**Suggested fix:** Pack the Couche-Tard profile into `p/fd.…` (or drop the dex row if it was retired from the snapshot). Re-run a dex-vs-shards completeness check so this cannot slip through again.

### 7. `favicon.ico` is 404

**What’s wrong:** GET `/favicon.ico` returns 404 (`text/plain`, 9 bytes) on both workers. Minor chrome issue only.

**Count:** 1 asset.

**Example:** `https://ultredex.ultredex.workers.dev/favicon.ico`

**Suggested fix:** Add a favicon or stop advertising one in the HTML if none is intended.

### 8. `meta.sha256` was not refreshed for the dex145 school and ZCTA packs

**What’s wrong:** `meta.meta_rule` says sha256 covers every snapshot file except meta and the manifest. The live manifest lists 51 `geo/us-school-unified-2024/*` packs, `geo/us-school-names.…json.gz`, and 56 `geo/us-zcta-2024/*` packs that are **not** in `meta.sha256`. The files themselves exist (HEAD/GET 200; one Hawaii school pack had a single dropped connection and succeeded on retry). This is an inventory/integrity gap, not a 404.

**Count:** 52 school files + 56 ZCTA files = 108 live manifest paths missing from `meta.sha256`.

**Examples:** `geo/us-school-names.2f5c1f0fa5800963d7994776d361de18.json.gz`, `geo/us-school-unified-2024/20.1968dd2f5a5c34884dd8b46ccf84fbf0.json.gz`, `geo/us-zcta-2024/42.0155959e205500621e34a7d009aee1d5.json.gz`.

**Shown by:** manifest `geo` vs `/snap/udx046/meta.92496da7.json`.

**Suggested fix:** Re-run the meta sha256 refresh after any pack added post-export (school + ZCTA from dex145) so the integrity map matches what the manifest serves.

---

## B. Data-quality issues visible in the served snapshot

### 9. 2,450 `ipeds:` colleges are still typed as company or nonprofit (same as Neon)

**What’s wrong:** Every `ipeds:` org in Neon is also in the live dex pack, with the same kind split. They are **not** shown as `kind=institution`. On the live site, `kind=institution` is used only for **365** `church:` rows (the 365 “churches_r2s” in the manifest). Colleges appear as Company or Nonprofit in search and profiles.

**Count:** **2,450** total = **1,901** `company` / family `company` + **549** `nonprofit` / family `institution`. Exact match to today’s Neon counts.

**Examples:** `ipeds:210599` All-State Career School (company); `ipeds:418658` All-State Career School-Pittsburgh (company); `ipeds:214023` ASPIRA City College (nonprofit); `ipeds:210748` Altoona Beauty School Inc (company); `ipeds:490258` American Barber and Beauty Academy (company). Neon’s `ipeds:101277` etc. are in this set as well.

**Shown by:** `/snap/udx046/search/dex.cd72a872.json` and matching profile shards (`kind` / `kind_label`).

**Suggested fix:** Decide the college kind (add/fill `kind.institution`, or a dedicated prefix rule), retag the 2,450 `ipeds:` rows, and re-export the snapshot so search labels and filters stop calling trade schools “Company”.

### 10. Chamber IDs `us-house` and `us-senate` still lack the `chamber:` prefix

**What’s wrong:** 101 chamber rows are served. 99 use `chamber:…`; the two federal chambers do not.

**Count:** 2 of 101.

**Examples:** `us-senate` “United States Senate”; `us-house` “United States House of Representatives”. Contrast: `chamber:dc-council` “Council of the District of Columbia”.

**Shown by:** dex pack (`k=chamber`).

**Suggested fix:** Rename those two ids to `chamber:us-house` and `chamber:us-senate` (or a documented exception plus aliases) and add aliases so old links keep working.

### 11. 54 brands have a null country (Neon’s `zz` residual is not in this snapshot)

**What’s wrong:** Live dex/profiles contain **0** orgs with country `zz`, `dd`, `yu`, or `xk`. The world countries pack (246 rows) also has no Kosovo / GDR / Yugoslavia / `zz`. Instead, **54 brands** are served with `c: null` and an empty place string. Manifest `brand_country` notes 57 brands set “to_none” at export (no HQ / no accepted correction); 54 remain in the packed dex. The app will request a country flag with no ISO code and cannot place them in a country filter.

**Count:** 54 brands (of 349 brands; 0 `zz`/`dd`/`yu`/`xk` in dex or world pack).

**Examples:** `wikidata:Q4975085` Brookshire Grocery Company; `wikidata:Q2079198` Market Basket; `wikidata:Q5936320` Wawa; `wikidata:Q5032010` Candlewood Suites; `wikidata:Q5911596` Hotel Indigo.

**Shown by:** dex `c` field and profile `country`.

**Suggested fix:** Fill country from a reliable HQ or already-reviewed `dex.change` where possible; leave a documented unknown only when evidence is missing. If `zz` is the stored unknown code in Neon, either map it to a visible “Unknown” country in the snapshot or keep null but stop implying a flag/ISO code. Historic `dd`/`yu` (and the `xk` policy) can stay out of this US-heavy snapshot or be added later with `valid_to` handled as in Neon.

### 12. Most live brands still have no `parent` (subset of the Neon gap)

**What’s wrong:** Neon: 1,065 current brands with no `parent_nid` (818 with HQ). Live snapshot has 349 brands, 334 current (`valid_to` empty). Only **7** have the profile `parent` object set. **112** have an upward `parent_org` relation (so a parent is known, but the dedicated `parent` field is empty). **222** current brands have neither; **146** of those still have map points (`n_points` > 0).

**Count:** 327 current brands with `parent` null; 222 with no parent field and no upward relation; 146 of those have points.

**Examples (no parent field and no upward relation, with points):** `wikidata:Q5032010` Candlewood Suites (445 pts, country null); `wikidata:Q5046735` Carrs-Safeway (11, us); `wikidata:Q5445707` Festival Foods (43, us); `wikidata:Q5911596` Hotel Indigo (209, country null). The 7 that *do* have `parent` include `wikidata:Q123269534` Kwik Star → Kwik Trip, `wikidata:Q7271689` QuickChek → Murphy USA, `wikidata:Q64224605` ExtraMile → Chevron.

**Shown by:** profile shards.

**Suggested fix:** For the Fixer/data lane: where a `parent_org` relation already exists, copy it into `parent` so the profile chrome can show it; for the 222 with neither, review HQ/ownership (Neon’s list is the full set). Re-export after edits. Map points for these brands also depend on finding 1.

### 13. 70 current company/brand/nonprofit groups share the same name+country

**What’s wrong:** Neon had 84 such current groups. The live snapshot, being smaller and US-heavy, still has **70** current groups (163 rows). Including historic rows: 83 groups. Several of Neon’s examples are present; non-US ones such as Air Georgia / Air Highnesses / Airtel Kenya are not packed.

**Count:** 70 current groups (163 rows); 83 if historic rows are included.

**Examples:** `ATA College@us` — `wikidata:Q4686323`, `ipeds:447935`, `ipeds:449728`; `Academy of Beauty Professionals@us` — `ipeds:421771`, `ipeds:489122`, `ipeds:489131`, `ipeds:489140`; `Advantage Technical College@us` — `ipeds:423397`, `ipeds:493071`; `American College of Healthcare and Technology@us` — `ipeds:422835`, `ipeds:483009`; `Cortiva Institute@us` (6 rows, including `ipeds:215044` and `wikidata:Q14714880`).

**Shown by:** dex pack, treating missing `valid_to` as current (same idea as Neon “current”).

**Suggested fix:** Review campus-vs-system duplicates (many are `ipeds:` campuses sharing a brand name) and either merge, qualify the display name (city/campus), or add a disambiguator. Use the existing review list; do not bulk-delete.

### 14. People IDs are still FEC-heavy; 25 same-name groups in the snapshot

**What’s wrong:** Live people pack is 2,920 rows: **1,717** `fec:…` primary ids, 978 `bioguide:…`, 225 `cand:…`. Neon today is 10,766 people / 1,671 `fec:` — so the *snapshot* actually serves more `fec:` primary ids than current Neon, in a much smaller people list (older or different slice). Same-name groups: **25** in the snapshot (50 people) vs Neon 46. Several are the same candidate in two cycles with two FEC ids, not two different people.

**Count:** 1,717 `fec:` of 2,920 people; 25 same-name groups.

**Examples:** `fec:H2CO07170` Erik Aadland; `fec:H2MN07162` (same examples as Neon). Same-name: Aaron Bashir `fec:H2PA02170` (2022) and `fec:H4PA02069` (2024); Dan Sullivan `bioguide:S001198` (Senator, AK) vs `fec:H2MA09254` (House candidate, MA-09); David Roth `fec:H4ID02089` and `cand:roth-david`. Neon examples Adam Smith / Andrew Jones appear once each here; Bill Weber is not in the snapshot.

**Shown by:** `/snap/udx046/search/people.0b756bf2.json`.

**Suggested fix:** Product decision first (DESIGN §11: do candidates belong). Then merge same-person FEC ids across cycles, and stop using raw `fec:` as the primary id when a bioguide / stable person id exists.

### 15. Seven person display names still contain FEC “#” artifacts

**What’s wrong:** New issue visible on the live list and profiles. Seven people are shown with `#` or `##` in the name (FEC punctuation leftover). Raw `nr` / `name_raw` also has double spaces; one name has a U+00A0 non-breaking space in `name_raw` only (`James A. Thompson`).

**Count:** 7 with `#` in the served name; 1 additional NBSP in raw only.

**Examples:** `fec:H0NY15202` “Patrick # Delices”; `fec:H4FL17037` “Allen # Ellison”; `fec:H2NY16115` “Miriam L. # Flisser”; `fec:H6OH08331` “Steven ## Fought”; `fec:H0NY25094` “George # Mitris”; `fec:H6MI08262` “Suzanna # Shkreli”; `fec:H8VT01065` “Anya # Tynio”.

**Shown by:** people pack (`n` / `nr`) and profile `name` / `name_raw`.

**Suggested fix:** Strip the `#` tokens and collapse whitespace in display names (keep raw in `name_raw`). Recheck other FEC fields for the same pattern.

### 16. One of the two inception > `valid_to` orgs is served, but inception is not exported

**What’s wrong:** Neon: `wikidata:Q7537634` and `wikidata:Q8045809` have `meta.inception` after `valid_to`. Live: **Q7537634 is not packed**. **Q8045809 “YAGO”** is packed as a historic company, `valid_to=1990-01-01`, `x=historic`, website `http://www.getyago.com`. Profiles have no `inception` field, so the date contradiction is not visible in the served JSON (0 profiles have `valid_from` > `valid_to`).

**Count:** 1 of 2 Neon ids present; inception field absent on all 26,548 profiles.

**Example:** `wikidata:Q8045809` YAGO, `/snap/udx046/p/08.ed7b2d8c.json`, `valid_to` also in `/valid-to.json` (dataset_version `udx046`, 4,505 keys).

**Shown by:** dex, profile shard, `/valid-to.json`.

**Suggested fix:** Correct YAGO’s inception/`valid_to` in the database (and Q7537634 if it is still wrong). If inception is meant to appear on profiles, export it; if not, the DB fix is enough.

### 17. School-name pack: five unmatched districts still absent; 35 IDs are listed twice

**What’s wrong:** `/snap/udx046/geo/us-school-names.2f5c1f0fa5800963d7994776d361de18.json.gz` has **13,301** rows (matches the dex145 ship note) but only **13,263 unique IDs**. **35** IDs appear more than once (**38** extra rows), typically a California unified district plus a “(9-12)” label on the same id. The five Ultrevote names called out in the ship record are still absent. `school:2011640` Shawnee Mission is present, as advertised.

**Count:** 13,301 rows / 13,263 unique IDs; 35 duplicate IDs; 5 unmatched names missing.

**Examples (duplicate IDs):** `school:0600045` Orland Joint Unified School District vs “… (9-12)”; also `school:0636805`, `school:0600051`, `school:0601418`, `school:0601423`. Missing names: Maine Grand Lake Stream Plantation; Michigan Melvindale-Northern Allen Park Schools; New Hampshire White Mountains Regional School District; New Jersey Ramapo Indian Hills Regional High School District; Texas LaPoynor Independent School District.

**Shown by:** school-names pack (13,301 list rows).

**Suggested fix:** Deduplicate the (9-12) alias rows (aliases, not second ids). Align the five unmatched Ultrevote names if their GEOIDs can be used without new prefixes.

### 18. Eight Connecticut counties are flagged historic but have no `valid_to`

**What’s wrong:** All eight CT counties have profile `historic: true` and dex `x=historic`, but they are **not** in `/valid-to.json` and profile `valid_to` is null. The UI can label them “Former” while still treating them as current geography.

**Count:** 8.

**Examples:** `county:09001` Fairfield; `county:09003` Hartford; `county:09005` Litchfield; `county:09009` New Haven; `county:09011` New London.

**Shown by:** profile `historic`, dex `x`, `/valid-to.json`.

**Suggested fix:** Either set a documented `valid_to` (if they should be retired as governments) or drop the historic flag if they remain statistical/judicial geography. Be consistent with how the map and filters treat them.

### 19. Sixteen `parent_org` “up” relations are marked `in_snapshot: true` but the parent is not packed

**What’s wrong:** Some relations claim the other org is in this snapshot when it is not in dex or profile shards. (Municipality targets such as `muni:place:0820000` Denver *are* in lazy `muni/*.json.gz` packs — those are not a break. Wikidata parents below are.) Clicking the parent will miss a profile.

**Count:** 16 upward `parent_org` links to missing wikidata parents (40 `parent_org` links in either direction if downward children are included).

**Examples:** `wikidata:Q136655357` Lycamobile USA → `wikidata:Q2357706` Lyca Mobile; `wikidata:Q7975272` WaveDivision Holdings → `wikidata:Q4811127` Astound Broadband; `wikidata:Q3637059` Bay Networks → `wikidata:Q464996` Nortel; `wikidata:Q11236082` NTT Docomo USA → `wikidata:Q853958` NTT DoCoMo; `wikidata:Q645084` Virgin America → `wikidata:Q494917` Virgin Group.

**Shown by:** profile `relations` vs dex/profile membership.

**Suggested fix:** Set `in_snapshot` false when the target was not packed, or pack the missing parents. Add a snapshot-build check: every `in_snapshot: true` id must exist in dex, people, lazy geo, or world rows.

### 20. 214 `website_unverified` values are host paths with no URL scheme

**What’s wrong:** The official `website` field is fine (8,506 `http://` or `https://`). All 214 `website_unverified` values are bare hosts such as `www.north-westcollege.edu/` with no scheme. If any UI path turns that field into an href as-is, the link is broken.

**Count:** 214 (all unverified websites).

**Examples:** `ipeds:120069` `www.north-westcollege.edu/`; `ipeds:481429` `www.universaluti.com/`; `ipeds:220756` `www.tcatmckenzie.edu/`; `ipeds:420370` `www.careertechnical.edu/`; `ipeds:488110` `natural-images-bc.com/`.

**Shown by:** profile shards.

**Suggested fix:** Normalize with `https://` at export time (or do not emit the field until it is a full URL). Spot-check that the official `website` field is preferred in the UI.

---

## C. Confirmed fixed, absent, or not visible on the live site

### 21. Neon `country='zz'` (621), `dd` (3), `yu` (5), `xk` (10) are not in the live packs

Not present in dex, profiles, or the 246-row world countries pack (`/snap/udx046/world/countries.86089b08.json.gz`). This is a subset/export choice, not proof they were fixed in Neon. See finding 11 for the related live issue (54 null-country brands). Kosovo is also absent from the world layer.

### 22. The two `public=false` images, and any fair-use seals, are not served

Neon image_id `382` (Seal of Hamilton County, Indiana) and `11780` (Flag of Hiroshima Prefecture) do not appear in any live thumb. `county:18057` Hamilton County, Indiana is packed with `thumb: null`. Hiroshima is not in the snapshot. All **1,556** org thumbs (and 738 person thumbs) are Wikimedia Commons `Special:FilePath` URLs with a license of `pd`, `cc-by-*`, `cc0`, or `copyrighted-free-use`. No `fair-use` / `unknown` licenses, no `public: false` field. **Confirmed not published** on this snapshot.

### 23. Four one-character names are not in the snapshot

`municipality:fr-80829` (Y), `wikidata:Q287662` (N), `wikidata:Q3326234` (R), `wikidata:Q407009` (3) are absent. Live dex has 0 empty or one-character names. No mojibake (`Ã`, `â€`, U+FFFD) in dex or people display names. Display names are trimmed; raw double-spaces live in `nr` / `name_raw` only (finding 15).

### 24. Neon’s 3 relative source URLs are not visible

**0** relative or non-`http(s)` source URLs in 38,805 served source entries (21,971 of those have `url: null`, which is normal for some source types). Whatever the three Neon relatives were, they are not in this export.

### 25. `dex.dataset` staleness is a Neon-only row; the static snapshot has a related but different stale label

The live site does not serve `dex.dataset`. `/valid-to.json` correctly says `dataset_version: "udx046"`. The leftover problem on the workers is `/api/health` (finding 4) and manifest `counts.orgs_db: 13752`, which does not match the 23,629 packed dex rows (it predates the dex088 nonprofit append of 3,386 and other adds). Refresh those labels when the snapshot is next exported — do not edit Neon production to “fix” the live site.

### 26. Missing `county_geoid` on two US HQ rows is not represented in served packs

`wikidata:Q864407` (The Home Depot) and `wikidata:Q598884` (Hilton Hotels & Resorts) are in the snapshot as brands with large `points_ref` files (which 404; finding 1). Profiles have no `county_geoid` field, so the Neon HQ-row gap cannot be confirmed or cleared from the live files.

### 27. What is *not* broken (useful negatives)

- Both workers serve the same HTML, the same `/current.json` (`dv: udx046`, expected manifest path), and the same stale health body.
- Live JS/CSS filenames and byte sizes match the dex145 ship record; JS/CSS bytes match the source zip. (The ship record’s `jsHash` / `htmlHash` / `snapManifestHash` strings are not raw md5/sha256 of those bytes; that is a record-keeping quirk, not a live 404.)
- `/snap/udx046/lp/35e4df14/` files for all 56 listed state codes, plus `nat.json` and `cd119.json`, and `lpa/35e4df14.b0855253/` samples (01, 06, 42, 72, 78), are present. The post-dex140 sidecar hole that still matters is `pts/` (finding 1), not `lp/`.
- School unified and ZCTA geo packs listed in the manifest exist (51 school-state packs + names; 56 ZCTA packs including territories). `/school-stats.json` and `/zcta-stats.json` at the site root 404, but the app does not load those paths; it uses the snap geo packs and `files.school_index`.
- `kind` and `country` agree between the dex index and profile shards (0 mismatches), aside from the one missing profile (finding 6).
- Leaflet, `/postal.js`, `/listpts.js`, `/img/logos/starbucks-siren.svg`, and `/img/shapes/US.svg` return 200.

---

## Notes for the next snapshot export

The live snapshot is nine days older than today’s Neon audit (`built_at` November 10, 2026, 9:28 AM America/New_York). A new export is required before Neon-only fixes (full `zz` set, Q7537634, one-character names, relative source URLs, `county_geoid`, `dex.dataset`) can show up on the workers. The highest-impact live break that does *not* need a DB change is restoring the `pts/` sidecars and the missing flag assets.
