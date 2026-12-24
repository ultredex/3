# Ultredex BUGS

dex145 QA pass (2026-11-19, Tester): see app/qa/dex145-bugs.md (BUG-001..007).

Maintained by Tester (QA). IDs `UDX-NNN`, never reused. Severity is **proposed** by QA; the lead rules.
Carried-over Ultrevote v3 bugs are filed here only when they reproduce on Ultredex, marked "was QA-0xx".

Format per bug: ID · title · severity (proposed) · build · browser/width · repro · expected · actual · evidence · status · was.

---

## UDX-001: Geo search isn't scoped to the selected state; "Montgomery County" + Enter jumps to Alabama
- **Severity (proposed):** Medium
- **Build:** udx.004 (snapshot udx004)
- **Browser/width:** Chromium + WebKit, all widths (320, 390, 768, 1024, 1280)
- **Repro:** 1) Open `http://127.0.0.1:8890/#s=eyJncyI6IjQyIn0` (Geo = Pennsylvania). 2) Type `Montgomery County` in the Geo field. 3) Press Enter.
- **Expected:** With PA selected, PA's Montgomery County (county:42091) is suggested first and Enter picks it; the state context stays PA.
- **Actual:** First suggestion is "Montgomery County · Alabama"; Enter sets Geo to Alabama / county 01101, dropping PA. Suggestions come from all states' counties.
- **Evidence:** `/workspace/ultredex/qa/pass-001/logs/pass-*-run2.log`, `pass-*-320-recheck.log` (check "Montgomery"); reproduced in 3 separate runs.
- **Status:** Fixed in udx.010 (verified pass-003). CT variant split out as UDX-007.
- **Recheck pass-002 (udx.009, 8891):** Still open, all 5 widths in both engines: PA + "Montgomery County" + Enter → `gs 01 / gc 01101` (Alabama). Same cause seen in CT: with CT selected, typing "Hartford" offers Harford County MD, Hertford County NC and Hansford County TX. Logs: `qa/pass-002/logs/regress-{chromium,webkit}.log`.
- **Was:** QA-085
- **Verified pass-003 (udx.010, 8892):** PA + "Montgomery County" + Enter → `gs 42 / gc 42091` at 320/390/768/1024/1280 in Chromium and WebKit. Also verified: PA+Philadelphia picked → 42091; TX/NY/AL + "Washington County" → 48477/36115/01129; KY/TX + "Jefferson" → 21111/48245; LA → Jefferson Parish 22051; nothing picked → unchanged national order. pass-001 harness 322/0 per engine. Logs: `qa/pass-003/logs/p3-8892-*.log`, `regress-*.log`.

## UDX-002: Geo menu runs off the right edge of the screen on phones (320/390)
- **Severity (proposed):** Medium
- **Build:** udx.004
- **Browser/width:** Chromium + WebKit at 320 (also with nothing selected) and 390 (when a state/county is selected)
- **Repro:** 1) 390×844 touch, open `#s=` with `{"gs":"42","gc":"42101"}` (Philadelphia County). 2) Tap the Geo field.
- **Expected:** The menu floats fully inside the viewport (G's menu rule).
- **Actual:** The menu starts at x≈216–223 and ends at x≈456–463 on a 390 px screen (~70 px cut off; the state column, e.g. "Penns…", is clipped). At 320 with nothing selected: x 123–369 (≈49 px off); with a county selected: x 216–457. Cause: `#geoMenu` is `left:0; right:0; min-width:240px` inside a field that the crumbs have shrunk to ~50–120 px.
- **Evidence:** `qa/pass-001/evidence/{chromium,webkit}-geo-menu-county-{320,390}.png`; logs as above.
- **Status:** Fixed in udx.011 (verified pass-003).
- **Recheck pass-002 (udx.009, 8891):** Still open in both engines. At 320 home the menu is at x 123–363 (WebKit) / 129–369 (Chromium). With a county selected at 320/390 it's at x 216–463. Logs: `qa/pass-002/logs/regress-*.log`.
- **Verified pass-003 (udx.011, 8892):** #geoMenu (empty + typed), #dexMenu, #topicMenu and the People office menu stay ≥ 8 px inside both edges at all 5 widths in both engines, with none / PA / PA+Philadelphia / long labels / CT region / People; they scroll vertically and still float (panel and first row unchanged); re-placed after a 1280→360 resize. E.g. 390 + Philadelphia: geo menu x 81.7–381.7. Logs: `qa/pass-003/logs/p3-8892-*.log`.

## UDX-003: Long Dex type label crushes the search field; × overlaps the type chip at 320
- **Severity (proposed):** Medium
- **Build:** udx.004
- **Browser/width:** Chromium + WebKit at 320 (overlap) and 390 (field crushed)
- **Repro:** 1) 320×568 touch, open `#s=` with `{"gs":"42","gc":"42101","dex":"government/state_senate_district","topic":"tag:religious","q":"Philadelphia"}`. (Any long type label plus a search term.)
- **Expected:** Search field stays usable; buttons never overlap; nothing off-screen.
- **Actual:** 320: the search × (`#qx`) overlaps the "State legislative district (upper) ▾" chip by 28×36 px. In Chromium the type-clear × (`#dexX`) is pushed off-screen (x 298–334) and `#barSearch` overflows (334 > 320). 390: no overlap, but the search input is 12 px wide (Chromium) / 26 px (WebKit), so typed text is invisible ("Pl").
- **Evidence:** `qa/pass-001/evidence/{chromium,webkit}-long-labels-{320,390}.png`
- **Status:** Fixed in udx.012 (verified pass-003); regression on short labels filed as UDX-008.
- **Recheck pass-002 (udx.009, 8891):** Still open. At 320, qx overlaps dexBtn by 28×36 in both engines, and in Chromium dexX is off-screen (298–334) and barSearch overflows 334>320. At 390 the search input is 12 px (Chromium) / 26 px (WebKit). Shots: `qa/pass-002/shots/regress-*/long-labels-*.png`.
- **Verified pass-003 (udx.012, 8892):** with the repro state and the longest labels ("County subdivision, not a government (CCD etc.)", "Telecommunications service provider", "State legislative district (upper)") the labels ellipsize, the ▾ stays inside the chip, title = full label, search wrap ≥ 140 px (input 143 px at 390), no overlaps/off-screen/bar overflow at any width in both engines. Logs: `qa/pass-003/logs/p3-8892-*.log`.

## UDX-004: App requests outside hosts (thumbnail hotlinks), so it isn't fully local
- **Severity (proposed):** Low (documented in MOCKUP.md "Known gaps"; no Neon/Cloudflare/workers.dev/Ultrevote hosts seen)
- **Build:** udx.004
- **Browser/width:** both engines, all widths
- **Repro:** Load the home list, People list, or any profile with a thumbnail, with non-loopback requests blocked.
- **Expected (local-only rule):** No non-loopback requests, or images served from the snapshot.
- **Actual:** `<img>` requests to `commons.wikimedia.org` and `unitedstates.github.io` (pass-001: chromium ~1,950 blocked, webkit ~520 blocked; zero others). The fallback icon works when blocked, and there are no console errors other than the blocked loads.
- **Evidence:** `qa/pass-001/logs/results-*.json` (`blocked` array), `logs/baseline-blocked.log`
- **Status:** Accepted (MOCKUP.md Known gaps, udx.010).
- **Recheck pass-002 (udx.009, 8891):** Still open, unchanged. The only non-loopback hosts attempted are commons.wikimedia.org and unitedstates.github.io: regress run Chromium 1,672 + 55, WebKit 461 + 12; baseline 713 + 130. There are no neon.tech, workers.dev, Cloudflare or Ultrevote requests, and no other hosts. The built app.js only contains outside URLs as link hrefs.
- **pass-003 (8892):** unchanged; only commons.wikimedia.org and unitedstates.github.io attempted (aborted); no neon.tech/workers.dev/Cloudflare/Ultrevote.

## UDX-005: Member profiles show another candidate's FEC id as `fec_2` (udx.008 regression)
- **Severity (proposed):** Medium (wrong public identifiers, each linked to fec.gov)
- **Build:** udx.008 (still in udx.009)
- **Browser/width:** data issue; confirmed in Chromium + WebKit at 390 (and seen at 1280)
- **Repro:** Open `#s=` with `{"view":"people","open":"bioguide:D000600"}` (also `bioguide:C001072`, `bioguide:P000615`, `bioguide:S000168`) on 8891, then look at Identifiers.
- **Expected:** FIX-003 only splits the 25 multi-ID cells. Profiles of people without a multi-ID cell keep their own FEC id, as they do on 8890 (udx.004).
- **Actual:** The person-level FEC list now gathers every FEC id from every source row joined to that bioguide id. That includes rows the source CSV matched by `name_state` that carry someone else's id:
  - Mario Diaz-Balart: `fec_2 = H4FL20023` (Debbie Wasserman Schultz's id).
  - André Carson and Greg Pence: both get `fec_2 = H2IN04168`.
  - Maria Salazar: `fec_2 = H0FL23090` (Carla Spalding's id).
  - On 8890 each of these shows only its own `fec`.
  - Data scan: 12 FEC ids now sit on two different person entries (`qa/pass-002/evidence/fec-shared-ids.txt`).
- **Evidence:** `qa/pass-002/evidence/confirm-fec.json` (8891 vs 8890, both engines, rerun) and `evidence/udx005-bioguide-*-390.png`.
- **Status:** Fixed in udx.013 (verified pass-004, 8893). Diaz-Balart H2FL25018, Carson H8IN07184, Pence H8IN06129, Salazar H8FL27185 only; 14 intended primary-id changes all match own fec_id source rows; 9 remaining shared ids all inside review groups; UI 60/60 both engines. Evidence `qa/pass-004/evidence/fec4.json`, `confirm4.json`, `logs/check_fec_ids-udx013.log`.
- **Recheck pass-003 (8892):** still open in both engines (same 4 profiles). `qa/pass-003/evidence/confirm-fec.json`.

## UDX-006: Duplicate review misses people who share an FEC id (e.g. LaLota)
- **Severity (proposed):** Low
- **Build:** udx.008 (`review/duplicate-people.*` from `tools/review_duplicates.py`)
- **Browser/width:** n/a (data/review file)
- **Repro:** Scan the snapshot's person profiles for FEC ids that appear on more than one person, then grep `review/duplicate-people.csv` for those ids.
- **Expected:** Two person entries that share an FEC id appear in the duplicate review.
- **Actual:** 12 shared ids, and none of them is in the review (0 hits by id or by name). Examples:
  - `bioguide:L000598` Nicolas LaLota (`fec_2 H0NY02200`, from his split cell) and `fec:H0NY02200` Nicholas J. LaLota (2022) are still two people.
  - Spelling-variant pairs that share one id: Norcross/Norcoss, Bucshon/Buchson, Sherrill/Sherril, Aderholt/Alderholt, LaMalfa/La Malfa, Gonzales/Gonzalez, Pettersen/Petterson.
  - Preston Nouri (`fec:H8PA05071`) carries Glenn Thompson's id.
  - The four UDX-005 cases.
- **Evidence:** `qa/pass-002/evidence/fec-shared-ids.txt` (rerun twice, same 12).
- **Status:** Fixed in udx.013 (verified pass-004). `review/duplicate-people` now groups by shared FEC id too: 41 groups / 197 rows (name_state 73, shared_fec 124); all 12 pass-002 ids covered (groups 30–41).
- **Recheck pass-003 (8892):** `review/duplicate-people.*` byte-identical to app-next; still open.

## UDX-007: CT picked + "Hartford" in Geo search jumps to Harford County, Maryland
- **Severity:** Medium (Stack ruling 2026-10-29; proposed Low–Medium)
- **Build:** udx.006 onward (seen on 8891 udx.009 and 8892 udx.012; not fixed by udx.010)
- **Browser/width:** Chromium + WebKit, all widths
- **Repro:** 1) Open `#s=` with `{"gs":"09"}` (Connecticut). 2) Type `Hartford` in the Geo field. 3) Press Enter.
- **Expected:** Something in CT (e.g. Capitol Planning Region, which contains Hartford, or the historic Hartford County), or at least no jump out of the picked state.
- **Actual:** The menu shows only fuzzy matches "Harford County · Maryland", "Hertford County · North Carolina", "Hansford County · Texas"; Enter sets `gs 24 / gc 24025`. The Geo search pool is states + current counties only, so CT's 8 historic counties and its towns are not searchable, and when nothing really matches the fuzzy fallback ignores the picked state.
- **Evidence:** `qa/pass-003/logs/p3-8892-chromium.log` (5 widths, "09 \"Hartford\""), rerun in `scripts/probe.mjs` on 8891 and 8892 (same result).
- **Status:** Fixed in udx.016 (verified pass-005, 8894) for the reported case — see UDX-011 for a regression the fix introduced. Original suggestion: include the historic CT counties (and/or towns → region) in the Geo pool, and don't let Enter pick a fuzzy match outside the picked state.
- **Verified pass-005 (udx.016 code, served tip dfb2cf0 on 8894):** CT + "Hartford" lists Hartford County (historic), Hartford town, East/West/New Hartford towns; Enter opens county:09003 with gs 09 (no gc); ↓+Enter → Hartford town, gc 09110. CT+NE region / MD / WY / NY / PA+Phila + "Hartford", CT + "Harford", CA + "Zzqx": "No match in <State>", Enter stays. MD + "Harford" → 24025, PA + "Washington" → 42125, TX + "Washington County" → 48477. UDX-001 scoping (pass3 RANK) unchanged. All 5 widths, both engines. Logs `qa/pass-005/logs/p5-*.log`, `p3-8894-*.log`.

## UDX-008: Short Dex type / office labels are truncated at 320 although the search field has room (udx.012 regression)
- **Severity:** Medium (Stack ruling 2026-10-29)
- **Build:** udx.012 (also udx.013); not on udx.009
- **Browser/width:** Chromium + WebKit at 320
- **Repro:** 320×568 touch, open `#s=` with `{"dex":"government/county"}`; also `{"view":"people","office":"cand"}`.
- **Expected:** A short label shows in full when there is room (udx.009: "County ▾" 98 px chip, "Candidates ▾" 128 px).
- **Actual:** "C… ▾" (chip 72 px Chromium / 83 px WebKit) while the search input is 184 / 171 px; "Candi… ▾" (84 / 96 px) while the search is 170 / 158 px. The chip shrinks before the search field even though the field is well above its 140 px minimum.
- **Evidence:** `qa/pass-003/evidence/chip-county-{chromium,webkit}-{8891,8892,8893}-320.png`, `qa/pass-003/shots/p3-8892-chromium/labels-short-320.png`; `scripts/probe3.mjs` output (8890/8891 full labels, 8892/8893 truncated).
- **Status:** Fixed in udx.014 (verified pass-005, 8894).
- **Verified pass-005 (8894):** "County ▾", "Candidates ▾", "Members ▾", "U.S. House", "U.S. Senate" in full at 320/390/768 in both engines (none and PA+Philadelphia); all 24 Dex types: ▾ inside chip, title = label, field ≥ 140, input ≥ 104, no overlap/off-screen. 17 short topic labels in full. UDX-003 repro still OK (field 140 / input 104 at 320). Note: at 320 "Government", "Municipality" (and "Institutions" in Chromium) still ellipsize because the search field is exactly at its 140 px floor; by design, not filed. Logs `qa/pass-005/logs/p5-*.log`, shots `qa/pass-005/shots/p5-*/label-*.png`.

## UDX-009: Accented names from the Geo TIGER indexes are mojibake (e.g. "AÃ±asco Municipio", "DoÃ±a Ana County, NM")
- **Severity:** Medium (Stack ruling 2026-10-29)
- **Build:** udx.007 (PR municipios, FIX-002) and udx.009 (lazy places/cousubs); present on 8891, 8892, 8893
- **Browser/width:** data issue; seen in Chromium + WebKit at all widths
- **Repro:** Open `#s=` with `{"gs":"72","dex":"government/county"}` (Puerto Rico).
- **Expected:** "Añasco Municipio", "Bayamón Municipio", "Canóvanas Municipio", "Cataño Municipio".
- **Actual:** "AÃ±asco Municipio", "BayamÃ³n Municipio", "CanÃ³vanas Municipio", "CataÃ±o Municipio" (UTF-8 read as Latin-1). Same in snapshot files: `muni/72` (501 strings), `geo/us-cousub-2024/72` (175), `geo/us-place-2024/72` (65), `muni/35` (48, e.g. "DoÃ±a Ana County, NM" as the county label of NM places), `geo-index` (17, incl. "DoÃ±a Ana County"), `search/dex` (16 PR municipios), Guam ("HagÃ¥tÃ±a"), TX ("CÃ©sar ChÃ¡vez CDP"), CA ("La CaÃ±ada Flintridge city", "PiÃ±on Hills CDP"). The source is Geo's own indexes (`/workspace/ultredex/geo/{counties,places,cousub}/tiger2024/*_index.{csv,json}` already contain "DoÃ±a"). Dex entries from the Dex dump are correct ("Doña Ana County").
- **Evidence:** `qa/pass-003/evidence/pr-list-{8891,8892,8893}-320.png`, `scripts/probe3.mjs` output, snapshot scan in this pass (counts above).
- **Status:** Fixed in udx.015 (verified pass-005, 8894). Original suggestion: fix at the Geo index (or repair with `s.encode('latin-1').decode('utf-8')` in the export layer).
- **Verified pass-005 (8894, snapshot udx015):** `tools/check_mojibake.py` 995 files / 5,028,962 strings, 0 mojibake, 0 Ã/Â. Independent scan for Ã, Â, â€, U+FFFD, Ð/Å pairs: 0 hits; served bytes = disk for dex, geo-index, muni/72. All 435 repairs in `review/udx015-mojibake.json` round-trip and contain only á å é í ñ ó ú ü + U+0307 (Utqiaġvik as g + combining dot, correct but NFD); no repaired string was legitimately non-ASCII before; 16 Dex names changed vs udx013, all explained by the list; legit non-ASCII (Süd, en dashes, Puertorriqueña) unchanged. UI: Añasco/Bayamón/Canóvanas/Cataño Municipio, Doña Ana County, Española, Cañon City, La Cañada Flintridge, Hagåtña, César Chávez, Piñon Hills lists + profiles correct, no mojibake on page, both engines, 5 widths. Accent-free search gap filed as UDX-012. Logs `qa/pass-005/logs/check_mojibake.log`, `moji-scan.log`, `repair-review.log`, `p5-*.log`.

## UDX-010: Geo bar on phones: long current crumb is cut mid-word and the Geo field shrinks to 51 px
- **Severity:** Low (Stack ruling 2026-10-29)
- **Build:** pre-existing (same on udx.009 and udx.012)
- **Browser/width:** Chromium + WebKit at 320 (and 390 for CT regions)
- **Repro:** 320×568 touch, open `#s=` with `{"gs":"09","gc":"09150"}`.
- **Expected:** The current crumb ellipsizes (or wraps) and the Geo field keeps a usable width, like the search field (≥ 104 px input).
- **Actual:** "US › CT › Northeastern Co|" cut mid-letter with no ellipsis (crumbs are a horizontal scroller, 417 px of content in 201 px); the Geo input is 51 px at 320 ("State o"), 75 px at 390. With Philadelphia picked at 320 the input is also 51 px.
- **Evidence:** `qa/pass-003/evidence/geo-crumb-ct-{chromium,webkit}-{320,390}.png`, `scripts/probe2.mjs` (8891 = 8892).
- **Status:** Fixed in udx.017 (verified pass-005, 8894).
- **Verified pass-005 (8894):** at 320 and 390, both engines: current crumb ellipsizes with full name in title (NE CT Planning Region, Philadelphia Co., Matanuska-Susitna Borough, Prince George's Co., CNMI, District of Columbia, plus CT region with Dex+search and People view); Geo input 104 px; × visible; no overlap/off-screen/bar overflow, also while typing. Shots `qa/pass-005/shots/p5-*/geo-crumb-*.png`.

## UDX-011: With a state picked, a typo that matches an in-state place says "No match in <State>" / "Similar names elsewhere" and Enter does nothing (udx.016 regression)
- **Severity:** Medium (Stack ruling 2026-10-29)
- **Build:** udx.016 (26453c1), served tip dfb2cf0 on 8894; not on udx.013 (8893)
- **Browser/width:** Chromium + WebKit, all widths
- **Repro:** 1) Open `#s=` with `{"gs":"42"}` (Pennsylvania). 2) Type `Montgomry County` (or `Philadelfia`; TX + `Harris Conty`; CT + `Hartfrod`) in the Geo field. 3) Press Enter.
- **Expected:** As on udx.013: the in-state match (Montgomery County PA 42091 / Philadelphia 42101 / Harris County TX 48201) is first and pre-selected, and Enter picks it. No "No match" note when the top hits are in the picked state.
- **Actual:** The menu shows "No match in Pennsylvania", then a "Similar names elsewhere" header above "Montgomery County · Pennsylvania"; nothing is pre-selected, and Enter leaves gs 42 with no county. CT + "Hartfrod" says "No match in Connecticut" / "Similar names elsewhere" over five CT entries. Cause: `geoCandidates()` sets `sec: "similar"` for any fuzzy hit (score ≥ 10) regardless of tier, and `renderGeoMenu()` treats `c[0].sec !== undefined` as "no in-state match".
- **Evidence:** `qa/pass-005/evidence/typo.json` (8893 vs 8894, both engines), `evidence/typo-pa-montgomry-8894-390.png`, `evidence/typo-ct-hartfrod-8894-390.png`, `logs/p5-*.log` ("Hartfrod").
- **Status:** Fixed in udx.021 (da9ebf1) (verified pass-007, 8896, tip 9799ccf).
- **Rechecked pass-006 (udx.020 tip a567020, 8895):** still open, same on 8894 and 8895 in both engines: PA + "Montgomry County" / "Philadelfia", TX + "Harris Conty", CT + "Hartfrod" show "No match in <State>" / "Similar names elsewhere" over the in-state hit, and Enter stays on the state with no county. Same in Canada: QC + "Montreal" shows "No match in Quebec" / "Similar names elsewhere" over Montpellier. Evidence `qa/pass-006/evidence/typo.json`, `typo-pa-montgomry-8895-390.png`, `typo-ct-hartfrod-8895-390.png`.
- **Verified pass-007 (8896, tip 9799ccf), Chromium + WebKit, all 5 widths:** PA + "Philadelfia" / "Montgomry County", TX + "Harris Conty", CT + "Hartfrod", QC + "Montreal" pre-select the in-state hit and Enter picks it; "No match in <State>" only when nothing in-state matches; exact state name (PA + "New York") switches to NY by design. Evidence `qa/pass-007/SUMMARY.md`, `qa/pass-007/logs/`.

## UDX-012: Search is accent-sensitive: "Dona Ana", "Anasco", "Espanola", "Canon City" find nothing
- **Severity:** Low (Stack ruling 2026-10-29)
- **Build:** all (same on udx.013 and udx.017)
- **Browser/width:** Chromium + WebKit, all widths
- **Repro:** Geo field with NM picked: type `Dona Ana`. Dex search `{"gs":"35","q":"Dona Ana"}`, `{"gs":"35","q":"Espanola"}`, `{"gs":"72","q":"Anasco"}`, `{"gs":"08","q":"Canon City"}`.
- **Expected:** Accent-free queries match accented names (Doña Ana County 35013, Española city, Añasco Municipio, Cañon City).
- **Actual:** Geo: "No match in New Mexico"; Dex: 0 entries. With nothing picked, Geo "Anasco" + Enter jumps to Atascosa County, TX (fuzzy). `core/search.ts` `normQuery`/`words` lower-case only and split on `[^a-z0-9]`, so "Doña" becomes "do" + "a". Suggest NFD + strip combining marks in `normQuery` (also fixes Utqiaġvik, stored decomposed).
- **Evidence:** `qa/pass-005/evidence/typo.json`, `logs/p5-*.log` ("Dona Ana").
- **Status:** Fixed in udx.023 (33c2ff8) (verified pass-007, 8896, tip 9799ccf).
- **Rechecked pass-006 (udx.020, 8895):** still open, and it now hits the French Canadian names:
  - With QC picked, Geo search for "Montreal" says "No match in Quebec" and only suggests Montpellier. "Trois-Rivieres" and "Levis" find nothing in Quebec ("Levis" suggests US Lewis counties).
  - With nothing picked, Geo "Montreal" finds nothing, and Dex search QC + "Montreal" gives 1 entry, Montpellier.
  - The accented spellings work: "Montréal", "Trois-Rivières" and "Lévis" stay in QC.
  - "Quebec" (no accent) still finds the province, because StatCan's English name is "Quebec".
  - The US repros are unchanged.
  - Evidence: `qa/pass-006/evidence/typo.json`, `logs/p6-*.log`.
- **Verified pass-007 (8896, tip 9799ccf), Chromium + WebKit, all 5 widths:** Dona Ana, Anasco, Montreal, Trois-Rivieres, Levis (Geo) and Espanola, Canon City, Utqiagvik (Dex) match; accented queries still match; displayed names keep accents. Evidence `qa/pass-007/SUMMARY.md`, `qa/pass-007/logs/`.

## UDX-013: Brand "country" is wrong for many chains (Starbucks shows "United Arab Emirates")
- **Severity:** Low (Stack ruling 2026-10-29)
- **Build:** all (udx.004, udx.009, udx.015 identical)
- **Browser/width:** data issue; Chromium + WebKit, all widths
- **Repro:** Open `#s=` with `{"gs":"09","gc":"09150"}` (Northeastern Connecticut Planning Region); row 2 is Starbucks. Open it.
- **Expected:** Starbucks (wikidata Q37158) country United States.
- **Actual:** "Brand · United Arab Emirates · 34,979 locations"; profile Details Country = United Arab Emirates. 30 of 221 brands carry a non-US country, many wrong for the brand's home: Walgreens = Puerto Rico, Holiday Inn Express = Taiwan, Holiday Inn = Saudi Arabia, Fairfield by Marriott = Vietnam, Courtyard by Marriott = United Kingdom, Marriott Hotels & Resorts = China, Four Points = Germany, Quality Inn / Comfort Inn / Comfort Suites / Econo Lodge / TownePlace Suites = Canada. Looks like one arbitrary operator country per brand from the v3 dump (`search/dex` field `c`, profile `country`).
- **Not a bug (Stack's flag):** the entity type is right (kind brand, family company, topics Companies · Brand). The pillared-building icon is the generic org placeholder (`ICON_ORG`) used for every non-person row without a thumbnail (McDonald's, CVS, towns, the region itself), so it doesn't mean "government". Starbucks is listed because it has locations in the region (members file). Optional design idea: a separate company/brand placeholder icon.
- **Evidence:** `qa/pass-005/evidence/starbucks-ct-region-{chromium,webkit}-{390,1280}.png`, `starbucks-profile-*.png`, `starbucks.json`; brand country table in `qa/pass-005/SUMMARY.md`.
- **Status:** Fixed in udx.025 (9799ccf) (verified pass-007, 8896, tip 9799ccf).
- **Rechecked pass-006 (udx.020, 8895):** still open. Starbucks in the NE CT region list is still "Brand · United Arab Emirates · 34,979 locations" in both engines. Note: country rows now exist (`country:ae` etc.), but the brand `c` field isn't linked to them, so nothing changed. Evidence `qa/pass-006/evidence/starbucks*.png`, `starbucks.json`.
- **Verified pass-007 (8896, tip 9799ccf), Chromium + WebKit, all 5 widths:** brand country now only from own HQ or parent: 63 us / 158 blank / 0 foreign (matches review/udx025-brand-country.csv); Starbucks no longer shows United Arab Emirates. A blank brand country when there is no HQ or parent data is intended. Evidence `qa/pass-007/SUMMARY.md`, `qa/pass-007/logs/`.

## UDX-014: Canadian "Division No.  N" names keep StatCan's double space, so typing what is shown ("Division No. 1") finds and picks Division No. 10
- **Severity:** Medium (Stack ruling 2026-10-29)
- **Build:** udx.018 (69d09a2), served tip a567020 on 8895. The MOCKUP lists the double space as a known gap, but not its effect on search.
- **Browser/width:** Chromium + WebKit, all widths
- **Repro:**
  1. Open `#s=` with `{"gs":"ca-nl"}` (Newfoundland and Labrador). The list shows "Division No. 1", "Division No. 2"… because HTML collapses the double space.
  2. In the Geo field, type `Division No. 1` exactly as shown.
  3. Press Enter.
- **Expected:** Division No. 1 (ca-cd:1001) is first and Enter picks it. Dex search `{"gs":"ca-nl","q":"Division No. 1"}` lists Division No. 1 and its subdivisions.
- **Actual:**
  - The Geo menu lists Division No. 10, Division No. 11 and "Division No. 10, Subd. A/B"…, with no Division No. 1.
  - Enter picks **ca-cd:1010**, and the crumbs read "Canada › NL › Division No. 10".
  - Dex search gives "9 entries", all from Division No. 10 and 11.
  - "Division No. 1, Subd. A" finds 0 entries in the Dex and "No match" in Geo.
  - Typing two spaces ("Division No.  1") finds the right rows.
- **Cause:** 122 Canadian rows have `n` with a double space before a single-digit number (`"Division No.  1"`, `"Division No.  1, Subd. V"`), as published by StatCan. Search matches the raw string and doesn't collapse whitespace.
- **Suggested fix:** collapse runs of whitespace in the indexed name and in the query (or in `normQuery`), or normalise the name at export and keep the published form in an alias.
- **Evidence:** `qa/pass-006/evidence/udx014-divno.json`, `udx014-dex-divno1-390.png`, `udx014-geo-divno1-390.png`, `udx014-enter-390.png`, `logs/divno.log`, `logs/divno-enter.log`, `logs/p6-*.log`.
- **Status:** Fixed in udx.022 (4be1929) (verified pass-007, 8896, tip 9799ccf).
- **Verified pass-007 (8896, tip 9799ccf), Chromium + WebKit, all 5 widths:** whitespace collapsed (raw kept as nr/name_raw); NL/SK/AB "Division No. 1" → xx01 first, pre-selected, Enter picks it. Brand point labels not covered: UDX-017. Evidence `qa/pass-007/SUMMARY.md`, `qa/pass-007/logs/`.

## UDX-015: France country view is centred over the Atlantic because its bbox includes Clipperton Island
- **Severity:** Low (Stack ruling 2026-10-29)
- **Build:** udx.019 (d0996e0), served tip a567020 on 8895
- **Browser/width:** Chromium + WebKit, all widths; at 320 the box doesn't even fully fit
- **Repro:** Open `#s=` with `{"open":"country:fr"}`.
- **Expected:** The map frames France (metropolitan France; overseas parts handled separately or ignored for framing).
- **Actual:** `country:fr` `b` = [-109.23407, 10.28713, 9.56043, 51.08938]. West edge −109.2 is Clipperton Island (Île de la Passion, ~6 km²; the row area is 549,360 km², about metropolitan France plus Clipperton). The view is centred near −50° lon: at 1280 it's [-197.4, -24.85, 27.6, 74.68], with mainland France at the far right edge. At 320 it's [-97.73, -62.75, 14.77, 75.58] (ratio 1.06), so the fit FAILs (p6 `udx.020 country:fr (France) fits`).
- **Suggested fix:** frame countries on their largest polygon (or the polygons holding ≥ N% of area), and keep the full extent for the "fit all" action. Check other countries with far-flung islets the same way.
- **Evidence:** `qa/pass-006/logs/p6-chromium.log`, `logs/p6-webkit-320.log` (country:fr lines), `logs/ca-world-counts.log`, `app-fix4/public/snap/udx020/world/countries.*.json.gz` row country:fr.
- **Status:** Fixed in udx.024 (1f71bd9, snapshot udx024b) (verified pass-007, 8896, tip 9799ccf).
- **Verified pass-007 (8896, tip 9799ccf), Chromium + WebKit, all 5 widths:** 23 countries fitted to main landmass (fb, full box b kept); France fits at all widths, centred east of −10°; check_bbox 13/13 crossers. Evidence `qa/pass-007/SUMMARY.md`, `qa/pass-007/logs/`.

## UDX-016: QC + "Montral" pre-selects Montcalm over Montréal, so Enter opens Montcalm
- **Severity:** Low (Stack ruling 2026-10-29; fix planned as udx.031, typo rank by edit distance)
- **Build:** udx.021 (da9ebf1), served tip 9799ccf on 8896
- **Browser/width:** Chromium + WebKit, seen at 320 and 1280
- **Repro:** 1) Open `#s=` with `{"gs":"ca-qc"}` (Quebec). 2) Type `Montral` in the Geo field. 3) Press Enter.
- **Expected:** Montréal (edit distance 1) is first and pre-selected; Enter opens it.
- **Actual:** Montcalm (ca-cd:2463, edit distance 2) is pre-selected and Enter opens Montcalm. "Montrael" correctly gives Montréal.
- **Evidence:** `qa/pass-007/logs/p7-{chromium,webkit}-{320,1280}.log` ("Montral").
- **Status:** Fixed in udx.031 (18aaaa5). Verified in pass-009 (8900, tip e66f4e1) in Chromium and WebKit at all 5 widths: QC + Montral + Enter now goes to ca-cd:2466. Evidence: `qa/pass-009/logs/p7-*.log`, `p9-*.log`.

## UDX-017: 3 brand point labels keep double spaces, not covered by udx.022's whitespace collapse
- **Severity:** Low (Stack ruling 2026-10-29; fix planned as udx.032, brand point label spaces)
- **Build:** udx.022 (4be1929), served tip 9799ccf on 8896
- **Browser/width:** data issue; all
- **Repro:** Scan brand point labels in the snapshot for runs of 2+ spaces.
- **Expected:** No double spaces in displayed or searchable labels (as for Geo/Dex names after udx.022).
- **Actual:** 3 point labels still contain double spaces: p/4c, p/59, p/d0. udx.022 collapses `n` names only.
- **Evidence:** `qa/pass-007/logs/wsscan.log`.
- **Status:** Fixed in udx.032 (e66f4e1). Verified in pass-009: 0 of 11,698 inline point labels have double or edge spaces, and the Leaflet tooltips for all 3 are clean. Evidence: `qa/pass-009/logs/data030_032.log`, `p9-*.log`.

## UDX-018: Geo search "Virgin Islands" no longer offers the US Virgin Islands
- **Severity:** Medium (Stack ruling 2026-10-30; fix planned as udx.041, USVI in search)
- **Build:** udx.030 (88adb60), served tip e66f4e1 on 8900. This is a regression; 8897 (udx.026) offered both.
- **Browser/width:** Chromium + WebKit, all 5 widths
- **Repro:** Open http://127.0.0.1:8900/, click the Geo field, type `Virgin Islands`, and wait 1.5 s.
- **Expected:** US Virgin Islands (TIGER 78, labelled US territory) appears once, along with the British Virgin Islands (x:country:vg).
- **Actual:** Only `Virgin Islands, British` appears. The world row for USVI is hidden now that TIGER 78 exists, but 78's names don't match the plain query. `Virgin Islands, U.S.` does find 78.
- **Evidence:** `qa/pass-009/logs/probe-vi.log`, `p9-*.log` (udx.030 Geo 'Virgin Islands').
- **Status:** Fixed in udx.041 (5dc4907). Verified in pass-010 (8901, tip ef5b449) in Chromium and WebKit at all 5 widths: USVI (78) appears once and first, then VG. Evidence: `qa/pass-010/logs/p9-*.log`, `stack-bugs-*.log`.

## UDX-019: "US Virgin Islands" and "U.S. Virgin Islands" find nothing
- **Severity:** Low (Stack ruling 2026-10-30; fix planned as udx.042, VI aliases). This already happened on 8897, so it isn't a regression.
- **Build:** seen on udx.026 (8897) and udx.030 (8900)
- **Repro:** Type `US Virgin Islands` or `U.S. Virgin Islands` in the Geo field.
- **Expected:** USVI (78).
- **Actual:** No match.
- **Suggested fix:** Add both as aliases.
- **Evidence:** `qa/pass-009/logs/probe-vi.log`.
- **Status:** Fixed in udx.042 (8bb1cd2). Verified in pass-011 (8902, tip b564562) in Chromium and WebKit: "US Virgin Islands", "U.S. Virgin Islands", "USVI", "usvi", "United States Virgin Islands", "u.s. virgin" all give USVI (78) first and once; USVI + Enter picks gs 78; "British Virgin Islands" still gives VG first. Evidence: `qa/pass-011/logs/stack-bugs-*.log` (udx.042), `p9-*.log` (10/10 widths x engines, 0 fail).

## UDX-020: A parent company's country overrides a subsidiary's own country (rule question)
- **Severity:** Low (Stack ruling 2026-10-30). Rule: an org's own sourced hq_in wins, and it inherits the parent's country only when that's blank (the udx.025 rule). udx.029 broke this for NTT Docomo USA, and udx.044 fixes it. If Claro PR has no hq_in of its own, mx stays (us-pr is a location, not an HQ), and udx.044 reports which case it is
- **Build:** udx.028 (b7c6de2 + b00940d) and udx.029 (57e918a)
- **Actual:** NTT Docomo USA (wikidata:Q11236082; the DB's old country was us) shows Japan after udx.029, inherited from a parent brand outside the snapshot. Claro Puerto Rico (Q5127725) shows mx from udx.028, though its admin1 is us-pr (already noted in review/udx028-diff.md). Both follow the documented rule, so this is a question about the rule, not a code bug.
- **Evidence:** `qa/pass-009/logs/brand029.log`, `attrib028.log`.
- **Status:** Partly fixed in udx.044 (b564562), verified pass-011 (8902): the rule "own hq_in always wins" holds (158 brands with own hq_in, none took a parent's country; Starbucks us, City Market us unchanged). NTT Docomo USA (no own hq_in) still shows Japan and Claro PR (no own hq_in) still shows Mexico, as expected for udx.044. Remainder follows the G ruling as udx.045 (sourced high/medium country corrections count as own; 12 brands change incl. NTT Docomo USA jp→us, Claro PR mx→us), to verify in pass-012 (8903). Evidence: `qa/pass-011/logs/stack-bugs-*.log` (udx.044), `PROGRESS.md` (own-hq review). **udx095 (2026-11-04):** the udx.045 remainder holds in snapshot udx045 (served by app-fix36): NTT Docomo USA (wikidata:Q11236082) `c: us` in `search/dex` and `country: us` in its profile, and Claro Puerto Rico (Q5127725) `c: us`. Both come from sourced corrections (`meta` change_id 8474 medium and 8451 high, wikidata-verify-2026-10-29). Can be closed.

## UDX-021: The US Minor Outlying Islands map isn't centred on the islands at 1024
- **Severity:** Low (Stack ruling 2026-10-30; fix planned as udx.043, UM fit box at all widths)
- **Build:** udx.030 (88adb60), 8900
- **Browser/width:** Chromium + WebKit at 1024 only; 320, 390, 768 and 1280 pass
- **Repro:** Open the profile for subdiv:us-um at a 1024 width.
- **Expected:** The map frames the territory's fit box [-193.4, -0.38, -75.0, 28.27].
- **Actual:** The view is [-378.98, -70.61, -18.98, 83.98], which is close to a world view and off-centre. The bbox crosses the 180° line.
- **Evidence:** `qa/pass-009/logs/p9-{chromium,webkit}-1024.log` (subdiv:us-um map centred).
- **Status:** Fixed in udx.043 (823ad1c; profile fits at a quarter-zoom snap). Verified in pass-011 (8902) in Chromium and WebKit: at 1024 subdiv:us-um / country:um go z2 → z2.5, box inside the free area, free/box 1.08, centre offset [0.001, 0.051]; 320/390/768/1280 unchanged or better; a later zoom-in still lands on a whole level. Evidence: `qa/pass-011/logs/fit043-*.log`, `stack-bugs-*.log` (udx.043), `p9-*-1024.log`.

## UDX-022: udx044 snapshot manifest says build "udx.009"
- **Severity:** Low (Stack ruled, Oct 30, 2026 8:13 AM ET).
- **Build:** udx.044 (b564562), snapshot udx044, 8902
- **Browser/width:** n/a (data file)
- **Repro:** `public/snap/udx044/manifest.59deb3fb.json` → key `build`.
- **Expected:** "udx.044: Own HQ country first" (udx032/034/035 manifests carry their own build: "udx.032: Point label spaces", "udx.034", "udx.035: Slim boot manifest").
- **Actual:** "udx.009". `tools/export_snapshot.py` defaults `BUILD = os.environ.get("UDX_BUILD", "udx.009")`; the udx044 export ran without UDX_BUILD. The app does not read M.build (UI label and /api/health come from code), so nothing user-visible.
- **Suggested fix:** set UDX_BUILD on export (or fail the export when it is unset).
- **Evidence:** `qa/pass-011/PROGRESS.md` (Static), pass-011 SUMMARY.
- **Status:** Accepted. Stack: from now on every export sets UDX_BUILD; the udx045 manifest keeps its "udx.009" stamp (provenance only, no re-export). Verify the next new snapshot's manifest carries its own build.

## UDX-023: On-screen build label stuck at "udx.044" on 8903, 8904 and 8905
- **Severity:** Low (Stack ruled, Oct 30, 2026 8:13 AM ET).
- **Build:** udx.036/037/045 (app-fix11 96e1882, 8903), udx.038/040 (app-fix12 3992f2e, 8904), udx.039 (app-fix13 a8ca22f, 8905). udx.047 (8906) bumps it correctly.
- **Browser/width:** all (static: shipped public/app.js)
- **Repro:** Open http://127.0.0.1:8903/ (or 8904, 8905) and read the build label (#build) in the bottom bar.
- **Expected:** The label matches the build that /api/health reports (udx.045 / udx.040 / udx.039), as every build up to udx.044 did.
- **Actual:** "udx.044" on all three (`const UI_BUILD = "udx.044"` in src/web/main.ts; the only "udx.0NN" string in the minified app.js). /api/health on the same ports says "udx.045: Sourced country corrections", "udx.040: Incremental Dex search", "udx.039: 1x map tile canvases".
- **Suggested fix:** bump UI_BUILD with each build (or derive it from the same constant as /api/health).
- **Evidence:** static check 2026-10-30 07:4x EDT, `qa/pass-012/PROGRESS.md`; browser confirmation pending in the pass-012..014 chain.
- **Status:** Fixed in udx.047, verified pass-015 (2026-10-31): label reads "udx.047" in Chromium and WebKit 390, and udx.048/udx.049 labels correct in pass-016/017.

## UDX-024: udx.040 Dex search p95 misses its 115 ms budget (121.2 ms)
- **Severity:** Low (Stack, accepted 2026-10-31).
- **Build:** udx.038/040 (app-fix12 3992f2e, 8904)
- **Browser/width:** Chromium perf.mjs (qa/run-all.sh perf gate)
- **Repro:** `UDX_URL=http://127.0.0.1:8904 node perf.mjs` (5 runs).
- **Expected:** search_keystroke_p95_ms <= 115 (udx.040 budget).
- **Actual:** median-of-runs p95 121.2 ms (per run 125.5 / 148.5 / 96.3 / 105.9 / 121.2). The median is 56.3 ms, which passes the 60 ms budget. Big improvement on 8903 (137.8 / 191.4 ms in the same session), so it's not a regression. The box was loaded (pass-014 running; pan/zoom runs had 18-30 s stalls on both ports), so this may be noise.
- **Suggested fix:** rerun the perf gate on a quiet box first; if it still misses, trim the tail (the slowest keystrokes).
- **Evidence:** `qa/pass-013/logs/perf-8904.log`.
- **Status:** **Closed (fixed), udx109, 2026-11-04 2:48 PM ET.** Was: Open, accepted Low. Recheck when the box is quiet (later builds measured 85-110 ms). pass-014 (busy box, load ~3.5, 2026-10-31): 8905 126.0 ms vs 8904 112.6 ms in the same session; udx.039 doesn't touch search, so treated as noise, not a 039 regression. **udx095 (2026-11-04 10:40 AM ET):** udx.064f (app-fix36, 8891) meets the budget with margin: search_keystroke_p95_ms 56.2 / 67.6 / 63.2 ms in 3 full perf runs (limit 115, G target 100; all 16/16 PASS), median keystroke 38.3-40.9 ms. Cause found and fixed in udx.064c-064f (cold label memos on the first keystroke, query-memo thrash, list row parse). Close once udx.064f (or a successor) is the recommended build. Evidence: `logs/udx064f/f-perf-r1..3.log`, `logs/udx064c/progress.md`. **udx109 quiet-box recheck (2026-11-04, 2:21-2:48 PM ET):** udx.065b (app-fix37, 8892, the proposed build; search code same as udx.064f) passes on 3 of 3 full perf runs, each started at 1-min load < 1.5 (1.38 / 1.45 / 1.00): search_keystroke_p95_ms **56.4 / 56.2 / 58.6 ms** (limit 115, G target 100; per-run p95s 48.7-75.8 ms, one outlier run 142.2 ms in r3 that the median-of-runs drops), median keystroke 34.7 / 37.5 / 36.1 ms (limit 60). All three runs exit 0 (16/16, 16/16, 15 pass + 1 WARN interactive_ms 4,070 ms under the 4,500 limit). Evidence: `logs/udx109/perf-r1..3.log/json`, `logs/udx109/perf.txt`, load samples `logs/udx109/load-r1..3.txt`. Note: a light single-page probe ran during the profile/pan-zoom steps of r1 and r3 (never during a search step).

## UDX-025: bugs.mjs case 040 "filter changes mid-typing" fails at Chromium 320 (test bug, caret placement)
- **Severity:** Low, tests only (Stack, accepted 2026-10-31; fix in fix17; Tester's gate copies patched locally).
- **Build:** tests in app-fix12 (3992f2e), 8904
- **Browser/width:** Chromium 320 only (390-1280 pass; WebKit 320 passes)
- **Repro:** `UDX_URL=http://127.0.0.1:8904 UDX_ENGINES=chromium UDX_WS=320 UDX_BUGS=040 node bugs.mjs`. Fails 4 of 4 (main run + 3 reruns).
- **Expected:** final query "montgomery".
- **Actual:** "montgmoery". After `<filter-dex>` the test calls `box.click()`, which at 320 lands inside the text and puts the caret between "g" and "o", so "m" is inserted mid-word. Incremental = full scan held at every step (bad: []), so the app is correct; the test's expected string is wrong for that caret.
- **Suggested fix:** after each `box.click()` in typeSeq, press End (or use `box.focus()` then End).
- **Evidence:** `qa/pass-013/logs/stack-bugs-chromium-320.log`, `qa/pass-013/logs/rerun-040-chromium-320-rep{1,2,3}.log`; again in `qa/pass-014/logs/stack-bugs-chromium-320.log` (8905, same 'montgmoery', bad: []).
- **Status:** FIXED in 9d1af29 (fix17). Verified: case 040 at Chromium 320 passes on the UNPATCHED app bugs.mjs, 9/9, on 8909, 8910 and 8911 (`qa/pass-01{8,9}/gate/bugs040-chromium-320.log`, `qa/pass-020/gate/bugs040-chromium-320.log`).

---

## UDX-026: county name can show as missing after counties file fails twice on a county deep link
- Severity: Low (known, reported by Stack 2026-10-31). Build: udx.050 (8909, app-fix17, f690b9f). Status: open/known.
- If the lazily loaded counties file fails twice while opening a county deep link, the county name can render as missing.
- **Recheck udx073 (2026-11-03, udx.062 on 8917):** still open. With `{"gs":"42","gc":"42091"}` and the counties part answering 503 twice, the list head and bottom count read "181 entries · undefined, PA", the county crumb is empty, row subtitles say "in 42091", and the map stays on the national view (`logs/udx073/r026-fail99-8917.log`, `shot026-8917-fail.png`).
- **Status:** Fixed in udx.063 (app-fix31, port 8918, local only). The county name falls back to the county's own Dex row (`county:<GEOID>`, the same name for all 3,235 US counties in udx045), and the map fits the state box. Still exactly 2 requests (no third), and the text is identical to a normal load. New bugs case "udx.063 county deep link with the counties part failing twice" in the 050 block: passes on 8918, fails on 8917. Report: `reports/udx026-county-name-2026-11-03.md`.
- **udx128 recheck (2026-11-04):** still fixed. udx.065d and udx.065e carry the udx.063 `countyName()` fallback unchanged, and the bugs.mjs case "udx.063 county deep link with the counties part failing twice" (050 block) is in udx.065e's targeted run (`logs/udx065e/t-bugs-*.log`).

## UDX-027 (fixed in udx.065b, proposed): WebKit 390 shows a 56-63 ms frame gap between Leaflet load and data-map (udx.048 "no long task at map start")
- **Severity:** Low (Stack, accepted 2026-10-31). Chromium meets it (no long task >50 ms in 6 of 6 runs); WebKit has no longtask API so this is a frame-gap proxy, measured on a loaded box (pass-018 + postal smoke running).
- **Build:** udx.048 (8907) and still on udx.049 (8908). Browser/width: WebKit 390.
- **Repro:** `UDX_URL=http://127.0.0.1:8907 UDX_ENGINES=webkit UDX_WS=390 UDX_BUGS=048 node bugs.mjs`
- **Expected:** no frame gap >50 ms from Leaflet's load event to data-map.
- **Actual:** state PA gap 63 ms, county Philadelphia 59 ms (8907); state PA 56 ms (8908). Home passes.
- **Not a regression:** 8906 had no such guarantee; map pixels identical to 047.
- **Evidence:** `qa/pass-016/gate/bugs-webkit-390.log`, `qa/pass-017/gate/bugs-webkit-390.log`.
- **Status (as of udx.048-udx.064f; superseded, see udx107 below: fixed in udx.065b):** Open, accepted Low. Recheck WebKit map setup when the box is quiet; if it holds, split the post-load map setup in WebKit. **udx095 (2026-11-04 10:40 AM ET): reproducible on udx.064f.** Home and state PA pass (18-31 ms), but county Philadelphia fails in the chain run (57 ms) and in 3 of 3 isolated reruns on 8891 (59 / 51 / 53 ms). udx.063 on 8918 in the same session: 29 ms (pass). Cause: the udx.064 towns overlay. With it off, the gap was 33/18/29 ms (pass); udx.064f in the same interleaved runs had 56/49/53. The draw itself is 1 polygon. The 732 KB fetch and 3.36 MB parse of all PA subdivisions happen before data-map. Moving the parse to a worker did not help (78-93 ms). Next: a WebKit timeline, then per-county town files; see `reports/app-fix36-2026-11-04.md`. Evidence: `logs/udx064f/bugs-webkit-390.log`, `logs/udx095/rr048.txt`.
- **udx099 (2026-11-04, 11:17-11:24 AM ET): fix candidate udx.065b (app-fix37, port 8892).** The FM1 towns overlay now loads one small per-county file (export layer, `tools/split_cousub_county.mjs`, manifest `cc`; Philadelphia 1.9 KB gz, median 5.1 KB) instead of the whole state file (PA 732 KB gz), and it skips counties whose only subdivision matches the county outline (111 counties, Philadelphia included). In udx.048 alone, WebKit 390, county Philadelphia gap was 19/20/27 ms (PASS 3 of 3; udx.064f had 59/51/53). Chromium 390 passed 10/10 twice, and fm064 passed 13/13 in both engines at 390 and 1280. All 3,235 county files are identical to the old filter. The full gate chain is running detached (`logs/udx065b/chain.txt`, marker `logs/udx065b/chain-done`). Status: **fix pending the gate chain**; close it once the chain passes and udx.065b is proposed.
- **udx102 (2026-11-04, 12:17-12:45 PM ET): perf r1 pan/zoom FAIL on udx.065b was noise.** The box froze (load sampler gaps of 155 s and 1,705 s; r1 took 40 minutes), and perf r2 (0 fail) and r3 (16 pass, 0 fail) pass. In interleaved state-PA probes, 8892 had 1 long task in 12 runs and 8891 had 6 in 12. A county-pick (42003) probe showed slightly more ~50-57 ms tasks on 8892 (12 against 6 in 12 runs, under load with QA running). Not confirmed; to be rechecked on a quiet box (reports/app-fix37-2026-11-04.md, udx102 note). Status for UDX-027 is unchanged: fix candidate udx.065b, waiting for the chain QA.
- **udx107 (2026-11-04, 1:20-1:55 PM ET): fixed in udx.065b (app-fix37, 8892).** All gates pass. On a quiet box, bugs WebKit 390 is 358/0, with udx.048 gaps of 27 ms for Philadelphia, 24 ms for PA and 25 ms for home (was 51-63 ms). WebKit 1280 is 360/0 and qa Chromium 160/0. The chain's 3 exit-1 runs were Playwright timeouts under box contention, and each passes in an isolated rerun. Quiet county-42003 pan/zoom probes showed 8892 with 4 long tasks in 6 runs and 8891 with 12 in 6, so the udx102 signal was noise. **Status: Fixed (udx.065b), proposed in place of udx.063 as the recommended build; not deployed.** Evidence: `logs/udx107/`.
- **udx146 (2026-11-05, 1:25 AM ET): still fixed, no new build needed.** udx.065f (dex067, app-fix41, 8896) chain run: udx.048 WebKit gaps 18/20/22 ms at 390 (county Philadelphia / state PA / home) and 18/16/16 ms at 1280, all under 50 ms (`logs/udx065f/bugs-webkit-{390,1280}.log`). The old "Status: Open" line above is pre-fix text; work loops should not reopen this from it. No dex069 was made for it.
- **Note (Stack ruling):** the 048 request count is not an issue; the ~19 request figure counted tile requests only.

## UDX-028: typing '0213' on the way to '02139' prefetches au/0800 (~108 KB wasted)
- **Severity:** Low (Stack, accepted 2026-10-31). Build: udx.051 (8910, app-fix18, 30beae3). Browser: Chromium.
- **Repro:** Geo search, type `02139` key by key. At `0213` (4 digits, routed as AU) the app fetches the AU points chunk au/0800 before the 5th digit makes it a US code.
- **Expected:** no AU chunk fetch while the next keystroke could still make a US code.
- **Actual:** ~108 KB wasted download; final results are correct.
- **Fix (planned, a build after udx.052):** debounce the postal chunk fetch, and skip the 4-digit AU fetch while the next keystroke could still make a US code.
- **Evidence:** Tester 8910 postal smoke (Stack ruling); `qa/pass-019/gate/postal.txt` once gate-019 finishes.
- **Status:** Fixed in udx.053 (app-fix20, 8912; BUILDS.md row udx.053). It has been verified in every gate since, most recently in udx.062 bugs Chromium 390 r2 (`logs/udx072/bugs-r2-chromium-390-8917.log`): typing 02139 fetches only `us/00501.tsv.gz` and no AU chunk. Status updated by udx073 on 2026-11-03.
- **udx128 follow-up (2026-11-04, udx.065e, app-fix40, port 8895, local only, pending its gate chain):** udx.053's fixed 400 ms hold still let slow typists pull the AU chunk: on udx.065d (8894, Chromium) typing 02139 at 500 ms/key fetched `us/00501` + `au/0800` (188.5 KB instead of 99.4 KB). The mirror case also existed: typing 2000 at 500 ms/key fetched `us/18929` at '200' before `au/0800` (184.7 KB). udx.065e scales the hold for a bare 3-digit query (floor 150 ms) and a bare 4-digit AU query (floor 400 ms) to 2.2x the user's last keystroke gap, capped at 1200 ms; Enter and paste still fetch at once. On 8895, in both Chromium and WebKit: 02139 at 80/200/350/500/700 ms/key fetches only `us/00501` (99.4 KB Chromium, 101.4 KB WebKit, 0 AU requests); 2000 at 80 and 500 ms/key fetches only `au/0800` (96.8 KB); M5V, SW1A 1AA and 10115 are unchanged. Logs: `logs/udx128/repro028*.txt`; report `reports/app-fix40-2026-11-04.md`.

## UDX-029: bugs.mjs case 051 "two failures" races in WebKit 390 (test bug)
- **Severity (proposed):** Low, tests only.
- **Build:** udx.051 tests (8910, app-fix18, 30beae3). Browser/width: WebKit 390. Chromium 390/1280 pass; the same case passed in WebKit 390 on 8911.
- **Repro:** `UDX_URL=http://127.0.0.1:8910 UDX_ENGINES=webkit UDX_WS=390 UDX_BUGS=051 node bugs.mjs`. Failed in the gate and in 1 of 2 reruns; the other rerun was 11/11.
- **Expected:** after 2 forced failures: 'Could not load postal codes.', no 'No match', exactly 2 requests.
- **Actual:** `{"tries":0, wait:null, items:[]}`. No postal request was made at all. `until51(x => x.wait !== "Loading postal codes…")` is already true before the typed text reaches the menu, so it returns at once. The app was never exercised; it is not an app failure.
- **Suggested fix:** wait for `held() >= 1` (or for the 'Loading postal codes…' line) before waiting for it to clear.
- **Evidence:** `qa/pass-019/gate/bugs-webkit-390.log`, `qa/rerun/b051-wk390-8910{,-2}.log`.
- **Status:** Fixed in the harness (tests only). Case 051 "two failures" now waits for an end state (`Could not load postal codes.`, postal rows or No match) instead of for "not loading" (comment `udx.062` in `app-fix30/qa/bugs.mjs`). It passes in all gates on 8917 and 8918. Status updated by udx073 on 2026-11-03.

## UDX-030: Blank tile column at the left edge after an animated zoom then a pan back (udx.059 and earlier)
- **Severity:** Medium (visible map gap, timing-dependent). **Build:** udx.059 (8916, app-fix24) and earlier. Browser/width: seen at Chromium 412x823@1.75 (PA churn).
- **Cause:** Leaflet 1.9.4 `getCenter()` returns its cached `_lastCenter` when the pane is at (0,0). That cache is set at the end of an animated zoom while the pane is offset, so after a pan back to (0,0) the centre is stale by up to 216 px and one tile column never loads.
- **Status:** Fixed in udx.062 (app-fix30, 8917) with a `map._move` instance patch. Strip in 0 of 4 runs vs 2 of 4 on 8916, and all gates pass. Report: `reports/panzoom-tests-2026-11-02.md` (Left-strip fix udx.062). Filed after the fact by udx073 on 2026-11-03.

## UDX-031: bugs.mjs case 047 "list renders the same with and without the hints" races with the map-points count (test bug)
- **Severity (proposed):** Low, tests only. **Build:** seen on udx.063 (8918), WebKit 390, in 1 full gate run (`logs/udx073/bugs-base-webkit-390-8918.log`).
- **Actual:** the no-hints page is read right after ready, before the points layer fills in "· N locations on the map" in the list head. Head with hints: "18,642 Dex entries · United States · 113,180 locations on the map…". Head without hints: "18,642 Dex entries · United States". Count and rows were the same (`countSame` and `rowsSame` both true).
- **Not an app bug:** run alone it passed 3 of 3 on 8918 and 3 of 3 on 8917 (`logs/udx073/r047.txt`).
- **Suggested fix:** in `listOf()`, wait for the points count (or strip the "locations on the map" part) before comparing. This is the same approach udx.059 used for case 049.
- **Confirmed test race (udx074):** the head's points note is empty while the points are built from the head page only (udx.058 `partial`). It fills in about 0.1 s after the full Dex index arrives (`body[data-full=1]`), which the app loads by itself after boot (`logs/udx074/probe047-webkit-{1,2}.log`). Holding the full index 2.5 s on a no-hints load reproduces the gate failure exactly with the old read (head without the note, count and rows the same). The new read gets the full head in both engines (`logs/udx074/delay047-{webkit,chromium}.log`). The end state is identical with and without the hints, so this is not an app bug.
- **Status:** Fixed in the harness (tests only, udx074, 2026-11-03). Case 047's `listOf()` now waits for the end state first: full index in, `__mapPts` not partial and mode not "none" (max 30 s). Then it does the stable read. The comment is `udx.063 UDX-031` in `app-fix31/qa/bugs.mjs`, and the backup is `bugs.mjs.bak-udx074`. This mirrors the UDX-029 fix for case 051. Case 047 alone on 8918: WebKit 390 5/5 runs and Chromium 390 5/5 runs, 5/0 checks each (`logs/udx074/r047-*.log`). Full bugs gates on 8918: WebKit 390 358/0 and Chromium 390 358/0 (`logs/udx074/bugs-{webkit,chromium}-390-8918.log`, `logs/udx074/gates.txt`).
- **Ported to app-fix30 (udx075, 2026-11-03):** the same `udx.063 UDX-031` `listOf()` change is now in `app-fix30/qa/bugs.mjs` (backup `bugs.mjs.bak-udx075`), so the udx.062 harness matches. Case 047 alone on 8917: WebKit 390 4/4 runs and Chromium 390 4/4 runs, 5/0 checks each (`logs/udx075/r047-*.log`, `logs/udx075/gates.txt`).

## UDX-032: qa.mjs state-profile outline checks count SVG paths, but udx.065d draws state areas as PMTiles canvas tiles (test bug)
- **Severity (proposed):** Low, tests only. **Build:** udx.065d (app-fix39, 8894), qa Chromium in the gate chain (`logs/udx065d/qa-chromium.log`, 152 pass / 8 fail).
- **Failures (desktop and mobile each):** `person profile has map area + outline` (Fetterman, PA state area), `state:48 profile shows its outline` (Texas), `state:02 profile shows its outline` and `state:02 does not wrap the date line` (Alaska). All read `fills=0 outline=0 outline=none`: the checks count `path[fill="#1d4ed8"]` / `path[stroke="#111"]` SVG paths, and udx.065d by design draws `us-state-2024` profile areas into the states PMTiles tile layer (z-index 4; outline stroked in with `opts.over`, or in pane `udxProfOl` above GeoJSON fills). Every non-state case (county, cd, sldl, floterial, Aleutians, AK at-large) passed, with the same view and zoom as udx.065c.
- **Not an app bug:** the fit (view width, zoom, center) in the failing lines is identical to udx.065c, and the screenshot/`_sc119` compare already showed the same shapes (reports/app-fix39-2026-11-04.md § 3).
- **Fix (harness, udx125, 2026-11-04):** `app-fix39/qa/qa.mjs` gets `tileAreas()` (comment `udx.065d UDX-032`). When `window.__pst` is set, it waits for the z-index-4 / `udxProfOl` tiles to load, then reads their canvas pixels: blue fill pixels, and the client bbox (clipped to `#map`) of near-black `#111` outline pixels. The person, state outline and date-line checks accept either the SVG paths or the tile pixels. Backup `app-fix39/qa/qa.mjs.bak-udx125`; working copy `qa/qa.udx125.mjs`.
- **Verified:** patched qa on 8894: Chromium 160/0, WebKit 160/0. Control, patched qa on 8893 (udx.065c, SVG paths): Chromium 160/0. Outline bboxes match the SVG ones within 1 px (desktop Texas 503x478 tiles vs 503x479 SVG; Alaska 657x502 vs 656x501; Alaska center -176.3°, 657 of 1280 px, so no date-line wrap). Logs `logs/udx125/qa-{chromium,webkit}-8894.log`, `logs/udx125/qa-chromium-8893.log`.
- **Status:** Fixed in the harness (tests only, app-fix39 only).

## UDX-033: index.html early-fetches the pre-people manifest after udx.065g / dex068 moved current.json (app bug, build step skipped)
- **Severity:** Medium (one wasted ~boot request per cold load and the manifest is no longer early-fetched, so boot waits a round trip for it; no wrong data). **Build:** udx.065g / dex068 (app-fix42, 8897). Deterministic in both engines: targeted bugs Chromium 390/1280 and WebKit 390/1280 each 74/1 (`logs/udx065g/t-bugs-*.log`, `logs/udx065g/chain.txt`). Chromium did not pass by timing; it failed the same way.
- **Actual:** case udx.047 `index.html early-fetches exactly current.json, the manifest and the boot files ... and boot consumed all`: the hint list asked for `/snap/udx045/manifest.31d5edda.json` while boot fetched `manifest.0b881b92.json` (`left: 1`).
- **Cause:** `tools/people_shape.mjs` (udx141) writes a new manifest and points `current.json` at it (`manifest_people_base` = the old `31d5edda`), but nothing re-ran `tools/preload_hints.mjs`. app.js was rebuilt on its own (00:15:37; postal.js untouched, so `build_web.mjs` never ran), and `public/index.html` (+`.br`/`.gz`) stayed byte-identical to app-fix41's (mtime 2026-11-04 11:16). The hash was not computed from a different snapshot; it is simply the previous manifest.
- **Fix (dex069, app-fix43, 8898, udx148 2026-11-05):** hints regenerated (`build_web.mjs`), and a guard `tools/check_preload.mjs` checks that the index.html hint list equals `bootUrls()` for the current `current.json`, every boot file exists, and `index.html.br/.gz` decompress to `index.html`. It runs (and throws/exits 1 on a mismatch) at the end of `build_web.mjs`, `precompress.mjs` (CLI), `people_shape.mjs` (which now also re-hints and re-precompresses index.html itself), and in `restart-8898.sh`, which refuses to start the server on a mismatch. On the unfixed app-fix42 files the check reports the exact 31d5edda/0b881b92 mismatch. Backups `*.bak-udx148` in app-fix43.
- **Verified:** see `logs/dex069/targeted.txt` (udx.047 + udx.049, both engines, 390/1280, plus quick qa) and `reports/app-fix43-2026-11-05.md`.
- **Status:** Fixed in dex069 (pending its gate chain `logs/dex069/chain.sh`). Exporter follow-up: when the `g` field is folded into `tools/export_snapshot.py`, keep the export → build_web order so the guard runs.

## UDX-034: meta.<h>.json sha256 table misses the people file (and other files written after the export) (data integrity, build step skipped)
- **Severity:** Low (no user-facing effect: the app never fetches meta.<h>.json; tools/QA lose the integrity hash for those files). **Build:** udx.065g / dex068 onward (dex069 app-fix43 8898, dex070 app-fix44 8899). Deterministic in both engines: bugs case `udx.035 meta sha256 table covers the boot and lazy index files (64-hex)` failed 1 per engine/width in dex069's chain (`logs/dex069/bugs-{chromium,webkit}-{390,1280}.log`, `{"shaN":1029}`), and dex070 has the same files.
- **Cause:** `tools/people_shape.mjs` (udx141) wrote `search/people.abc4e6b5.json` and a new manifest that kept the export's `meta.d455ef34.json`, whose `sha256` (1,029 entries) predates it. The udx.035 meta_rule says sha256 covers every snapshot file except meta and the manifest; earlier post-export steps (split_geo_index, split_cousub_county, list points, postal copy) also never added theirs: 4,085 files in all, of which only the people file is in `files`/`files_lazy`, so only it tripped the test.
- **Fix (dex071, app-fix45, 8900, udx160 2026-11-05):** new `tools/meta_sha.mjs` re-checks every existing entry against its bytes (0 mismatched, 0 gone), adds the missing files, writes `meta.4f937e45.json` (5,114 entries) + `manifest.254a0e76.json`, points `current.json` at it, re-hints and re-precompresses index.html and runs check_preload. `people_shape.mjs` calls it before re-hinting (backup `people_shape.mjs.bak-udx160`). Skipped by design: manifest.*/meta.* and .br/.gz siblings of a stored file.
- **Verified so far:** HTTP replica of the udx.035 evaluate (`logs/dex071/udx035-http.mjs`, `logs/dex071/http035.txt`): 8900 3/3 PASS (shaN 5114, 0 missing); 8899 control fails the same way (missing `search/people.abc4e6b5.json`). Browser runs of bugs 035+047 (Chromium + WebKit, 390/1280) are step 1 of `logs/dex071/chain.sh` (they wait for dex070's chain so its perf A/B isn't disturbed) -> `logs/dex071/targeted.txt`.
- **Status:** Fixed in dex071 (gate chain done 2026-11-05 09:26 ET: udx.035 PASS in all 4 suites; staged as deploy/stage-dex071, Cloudflare deploy still blocked by 10034). Exporter follow-up: when the post-export steps are folded into `tools/export_snapshot.py`, compute sha256 after them (or keep running meta_sha.mjs last, before the preload guard).

## UDX-035: Boot burst is 7 requests, so the slim geo boot part queues a round trip on HTTP/1.1 and holds data-ready (~550 ms) (perf)
- **Severity (proposed):** Medium (speed: home `ready` ~1.82 s under the perf profile, ~550 ms of it waiting). **Build:** dex069-dex071 (and earlier since udx.050). Found as the udx151 side finding (`reports/app-fix44-dex070-2026-11-05.md`).
- **Actual:** under perf.mjs's Slow-4G profile (562 ms RTT, Chromium, local HTTP/1.1 server) current.json, the manifest, dex-head and topics answer at ~1.17-1.20 s, but the slim geo boot part (`geo-index.501575c8.boot.json`, 4.8 KB) answers at ~1.74 s and `data-ready` follows at ~1.82 s.
- **Cause (hypothesis, measured by the dex072 chain probe):** after index.html the page opens 7 requests at once (app.css, app.js and the 5 hints), one over Chromium's 6 connections per host, so the last hint waits for a free connection and pays a full extra round trip. On Cloudflare (HTTP/2/3) there is no per-host cap, so the live gain is smaller (one fewer request).
- **Fix candidate (dex072, app-fix46, port 8901, udx164 2026-11-05):** `tools/preload_hints.mjs` inlines current.json into index.html as `window.__udxCur` (after the hint array) and drops `/current.json` from the hint list (4 hints); `getJSON()` takes the inline copy once (no request). Both files are no-cache and written by the same step; `tools/check_preload.mjs` now also fails if the inline copy differs from `public/current.json`. `UDX_CUR_INLINE=0` restores dex071 behaviour. Without the hints (stripped HTML) the app still fetches `/current.json`. bugs udx.047 updated (inline copy equals served current.json, consumed, 0 boot requests for it); perf.mjs boot bytes skip `/current.json` when inlined.
- **Status:** Fix candidate dex072, pending its gate chain (`logs/dex072/chain.sh`, queued behind dex071's; acceptance: median ready_ms drops vs dex071 and LCP no more than +50 ms).
- **Result (udx174, 12:14 PM ET):** dex072 passed every gate (VERDICT KEEP ready 1,520 vs 1,832 ms, LCP +2 ms; full QA clean except the udx.048 WebKit flake, isolated 3/3; perf r2b 15/0). **Fixed in dex072**, staged `deploy/stage-dex072`; deploy blocked by Cloudflare 10034 (not live).
- **udx170 (2026-11-05 10:30 AM ET):** dex072 A/B so far: probe ready 1,506 vs 1,815 ms; perf r1 ready 1,501 vs 1,816 ms, LCP 2,080 vs 2,076 (r2 dex072 lost to UDX-038, rerun r2b queued). Full QA still running; final verdict in `logs/dex072/verdict.txt` + `triage170.txt`.

## UDX-036: run-all.sh counts a harness crash (renderer stall or WebKit process death) as a failed suite and loses the rest of the run (test bug)
- **Severity:** Low, tests only. **Build:** seen in the dex071 gate (app-fix45, 8900, 2026-11-05) and earlier (udx053 Chromium 1280 same stack; udx056-base, udx064d, udx065g WebKit page closed).
- **Actual:** bugs Chromium 1280 stopped after 309/0: `locator.click: Timeout 30000ms exceeded` waiting for `#gq` to be "visible, enabled and stable" (udx.050 block, section 6, typeGeo on the udx.049 reference page, `bugs.mjs:1352`). bugs WebKit 390 stopped after 145/0: `page.waitForTimeout: Target page, context or browser has been closed` (udx.023 block, `bugs.mjs:613`, WPEWebProcess gone). No FAIL line in either; the process died on the uncaught error, so every later block was skipped. At the time the box had ~1.4 GB free RAM (WPEWebProcess ~1.36 GB RSS, other workers' jobs running).
- **Cause:** environment, not the app. The `#gq` input is never disabled or hidden in either bundle; "stable" needs animation frames, so a 30 s wait means the renderer produced no frames (stalled). The same kind of stall shows in the WebKit 390 resume: `until51`'s 15 s monotonic loop returned after 252 s (udx.051 slow postal check failed with the line still loading), and that check passed 11/11 twice alone (dt3 ≈ 2.7 s).
- **Verified:** resumed in isolation on 8900 from the crashed block: Chromium 1280 from 050 (050-059) **61/0**; WebKit 390 from 023 (023-059) 214/1, the 1 being the stalled udx.051 check above, 051 alone 11/0 and 11/0 (`logs/dex071/rerun168.txt`, `bugs-*-resume.log`, `r051-*.log`).
- **Fix (harness, udx168 2026-11-05):** new `qa/resume.sh <crashed-log> <engine> <width> [bugs]` finds the crashed block from the outermost `bugs.mjs:LINE` frame (blocks = `if (BUGS.includes("NNN"))` in source order) and reruns that block plus every later block once in a fresh browser; `qa/run-all.sh` (app-fix45, app-fix46; backups `run-all.pre168.sh`) calls it automatically when a bugs run exits non-zero with no FAIL line, and gates on the resumed part. Real FAIL lines are never retried.
- **Status:** Fixed in the harness (tests only). First used by the dex072 chain.
- **Follow-up (udx174, 2026-11-05 12:20 PM ET):** `qa/resume.sh` (app-fix47/app-fix48; backup `resume.pre174.sh`) now resumes again when the resumed run itself crashes (exit != 0, no FAIL) from the new crash point, up to `UDX_RESUME_MAX` (default 2) attempts; each attempt runs under `timeout ${UDX_RESUME_TIMEOUT:-1500}` so a hard hang cannot block the chain; attempts are kept as `<log>-resume-aN.log` and appended to `<log>-resume.log` (gate = no FAIL and last attempt exit 0). Real FAIL lines are still never retried. Tested with a stub `node` (crash at 050 then 052 -> 2 attempts, rc 0). Chain triage scripts must skip `*-resume-a*.log` (done in `logs/dex074/chain.sh`).

## UDX-037: bugs.mjs udx.048 "home: map identical to the udx.047 order" differs by 1-3 px in WebKit 1280 now and then (test bug, flake)
- **Severity:** Low, tests only. **Build:** any; seen on udx.065b/065c (8892/8893, udx112: 2 of 16 rounds, 1 px and 3 px), udx.065c targeted (3 px) and dex071 (8900): full gate 1 px, then alone 1 of 4 (1 px). dex070 control on 8899: 0 of 3. State PA and Philadelphia always 0 px.
- **Actual:** `{"boot":{"z":4,...,"tiles":30},"late":{"z":4,...,"tiles":26},"diffPx":1}`: same view, layers and outlines; one pixel of the home screenshot differs (the late path holds fewer tile canvases, as allowed).
- **Cause (likely):** WebKit tile compositing/anti-aliasing at a tile seam when the two loads finish tiles in a different order; dex071 changes no app or map code (meta sha256 table only), so not a build regression.
- **Suggested fix:** allow a tiny tolerance (e.g. diffPx ≤ 4 on the home view in WebKit) or compare after `networkidle` + one extra frame; keep 0 for Chromium.
- **Seen again:** dex072 full gate WebKit 390 358/1 (udx.048), isolated 3/3 pass (`logs/dex072/triage170.txt`).
- **Fix (harness, udx174 2026-11-05 12:19 PM ET, app-fix47/app-fix48 `qa/bugs.mjs`, backup `bugs.mjs.bak-udx174`):** WebKit only: when the two screenshots differ, both pages are re-shot once after another 800 ms settle; the check then passes if the diff is 0, or 1-4 px (logged `NOTE udx.048 <view> webkit diffPx a -> b after re-shoot`). Chromium stays exact (0 px); view, layer count, outline count and tile-canvas checks are unchanged, and the detail now carries `diffPx0` (first shot).
- **Status:** Fixed in the harness (tests only). First used by the dex073 full QA and the dex074 chain.

Next free ID: **UDX-042**

## UDX-038: perf.mjs profile step can time out (60 s waitForFunction) on a loaded box (test harness, flake candidate)
- **Severity (proposed):** Low, tests only.
- **Build:** dex072 (app-fix46, 8901), perf r2 at 10:08-10:18 AM ET 2026-11-05. Chromium, throttled phone profile.
- **Repro:** `UDX_URL=http://127.0.0.1:8901 node qa/perf.mjs` while other agents load the box (load avg 2.9-4.3; `sand-host` at ~167% CPU).
- **Actual:** `profileOnce` `page.waitForFunction(window.__po.length >= n, 60 s)` timed out and perf.mjs exited 1 with no PASS/FAIL lines; in the same run cold run 2 "settled" took 59.9 s (others 4.6 s). r1 of the same build passed 16/0 (profile warm 59.8 ms).
- **Expected:** the profile step finishes (or reports a FAIL line) instead of crashing the whole perf run.
- **Evidence:** `logs/dex072/perf-dex072-r2.log`, `logs/dex072/chain.txt`.
- **Suggested fix:** catch the timeout per sample, retry the sample once and log `WARN perf profile sample timeout` so one stalled sample does not lose the run.
- **Status:** Harness fix in dex073 (app-fix47/qa/perf.mjs, backup perf.mjs.bak-udx170): a profile run that times out is retried once and logged as `NOTE perf profile run timed out`. dex072 r2 itself is rerun in isolation by dex073 chain step 0 (`perf-dex072-r2b`, old harness).
- **Result:** dex072 r2b (old harness) exit 0, 15 PASS / 0 FAIL (`logs/dex072/perf-dex072-r2b.log`, 12:14 PM ET).
- **Follow-up (udx174, 12:20 PM ET, app-fix47/app-fix48 `qa/perf.mjs`, backup `perf.mjs.bak-udx174`):** the stalled run's browser context is closed before the retry (contexts tracked in `OPEN_CTX`), and any step that still throws becomes `FAIL perf step <name> crashed: <msg>` (counted as a failure, exit 1) while the other steps' numbers are still written, instead of an uncaught crash with no PASS/FAIL lines. Budgets unchanged.
- **Status:** Fixed in the harness (tests only).


## UDX-039: On phones the list thumbnails (external hotlinks) delay the full Dex index by ~3 s and the map tiles by ~1.5 s (perf)
- **Severity:** Medium (speed on real phones). **Build:** dex073 and earlier (any build with list thumbnails, UDX-004 hotlinks).
- **Found:** udx174, 2026-11-05 12:15 PM ET, probe `app-fix48/qa/_th174.mjs` (Chromium, phone 412x823, Slow 4G 562.5 ms / 1.47 Mbps, CPU 4x, real external thumbnails allowed). perf.mjs and the QA suites abort every non-loopback request, so they never saw it.
- **Actual (dex073, 8902):** ~24 list thumbnails (~430 KB from upload.wikimedia.org, `loading="lazy"` does not hold them on a slow link) start at 2.9-3.2 s and share the link with the full Dex index (130 KB br), people, Geo counties and the states PMTiles: data-full at 6,721 ms (fetch answered at 2.1 s), map tiles done 6,084 ms, people 3,440 ms, Geo 3,641 ms. Only 3 list rows are visible on that phone.
- **Expected:** search indexes and the map first; thumbnails only for rows the user can see.
- **Fix candidate:** dex074 (app-fix48, 8903): list-row thumbnails carry `data-src`; the gate opens when the full Dex index, people and Geo parts are in (or 6 s after ready) and an IntersectionObserver (panel, 300 px margin) loads only rows near view; profile header images unchanged. Smoke (N=1): data-full 3,754 ms (-2,967), tiles 4,588 (-1,496), people 3,069, Geo 3,142, external 130 KB (-302), visible thumbnails all loaded.
- **Status:** Fixed/verified in dex074 (udx182, 2026-11-05 ~4:24 PM ET). Chain `logs/dex074/chain.sh` DONE rc=0; thumbs A/B full index 3746 vs 6738 (−2992 ms), tiles 4597 vs 6123, external 130 vs 432 KB; perf r3b 16/0 ready ~1506; full QA Chromium+WebKit 390/1280 all 0 fails; triage `logs/dex074/triage176.txt` ALL GATES PASS; staged `deploy/stage-dex074`, deploy once BLOCKED 10034 (`logs/dex074/deploy176.log`).

## UDX-040: On phones the home map tiles wait for 3 serial PMTiles directory reads that start only after Leaflet loads (perf)
- Severity: Medium (speed). Found by udx176 on 2026-11-05 in a phone waterfall of dex074 (`qa/_net174.mjs`, Slow 4G 562 ms RTT, CPU 4x; `logs/dex074/net176.txt`).
- **Actual:** the states PMTiles reader is created when Leaflet is ready (~2.07 s). It then reads the 127-byte header (2.07-2.66 s), the 44-byte root directory (2.66-3.24 s) and leaf 0 (8.7 KB, 3.25-3.87 s) one after another, so the first home tiles are requested at ~3.9 s and done at ~4.5 s (perf `home_settled_ms` ~5.2 s).
- **Fix candidate:** dex075 (app-fix49, 8904). index.html asks for header + root + metadata + leaf 0 (bytes 0-10280, the end is computed at build time by `tools/preload_hints.mjs statesDir()`) in one range request with the map assets. `PMTiles.header()` takes it from `window.__udxDir` and slices it. Without it, one 4 KB read gets header + root. Smoke A/B N=3: tiles done 3,500 vs 4,644 ms, map/ready unchanged within noise, full Dex index +126 ms (shares the link).
- **Status:** dex075 VERDICT REJECT (LCP +60 over +50; tiles −1098 OK) — not staged (`reports/dex075-reject-2026-11-05.md`). Retry as **dex077** (app-fix51, 8906): early Range is header+root/meta only; first leaf after paint. Smoke vs dex074: tiles −914, LCP +28 under +50. Gate chain `logs/dex077/chain.sh` running (started after dex076 chain-done 20:52 ET).

## UDX-041: WebKit phone: local PMTiles Range fetch pageerror "access control checks" fails the console-errors check (test / WebKit)
- **Severity:** Low (gates flake). **Build:** dex073 (app-fix47, 8902) and earlier; same pageerror seen on udx062 / udx064d.
- **Found:** udx174/udx176, 2026-11-05; full bugs WebKit 390 on dex073 ended `358 PASS / 1 FAIL` on the end-of-run "no console errors" check (`logs/dex073/bugs-webkit-390.log`). Chromium 390/1280 and WebKit 1280: 0 fails. Map/tile assertions in the same run all PASS (states + CA PT + CA CD outlines and range reads).
- **Actual:** `pageerror: /127.0.0.1:8902/snap/.../states_….pmtiles due to access control checks.` (also `ca/ca_pt_….pmtiles`, `ca/ca_cd_….pmtiles`). Node Range responses are 206 with `Accept-Ranges: bytes` and `Content-Range` (no `Access-Control-Allow-Origin` today). curl -I lies; probe with node http.
- **Expected:** same-origin PMTiles ranges do not pageerror in WebKit, or the harness treats this known WebKit quirk like blocked external thumbnails when map tile assertions still pass.
- **Evidence:** `logs/dex073/bugs-webkit-390.log` line FAIL console-errors; `logs/dex073/triage174.txt` (isoall crashed ~30s on `#gq` outside viewport TimeoutError — not a real console-errors recheck).
- **Fix (udx180, 2026-11-05 ~3:15 PM ET):**
  - **App (dex076 / app-fix50):** `fetchRange` in `src/web/pmtiles.ts` retries once on failure; local `server.ts` snap `onFound` sets `Accept-Ranges: bytes`, `Access-Control-Allow-Origin: *`, `Access-Control-Expose-Headers: Content-Range, Accept-Ranges` (same-origin still); `_headers` / `deploy/stage.sh` mirror for Cloudflare assets.
  - **Harness:** `qa/bugs.mjs` (and `qa.mjs` if present) ignore pageerrors matching `/\.pmtiles.*access control checks/i` the same way blocked external thumbnails are tolerated — ONLY valid because map tile assertions still pass.
- **Status:** Fixed/verified in dex076 (udx192, 2026-11-05 ~8:51 PM ET). Chain `logs/dex076/chain.sh` DONE rc=0; VERDICT KEEP no-regression vs REJECTED dex075; full QA Chromium+WebKit 390/1280 all 0 fails (bugs 359/361 + qa 160). Deploy candidate remains dex074 (UDX-041 is low-sev; no tiles/LCP win vs dex074). Harness tolerance for `/.pmtiles.*access control checks/i` remains.

Carried over from Tester's pre-dex145 log; not yet rechecked on dex145.

## UDX-004: App requests outside hosts (thumbnail hotlinks), so it isn't fully local
- **Severity (proposed):** Low (documented in MOCKUP.md "Known gaps"; no Neon/Cloudflare/workers.dev/Ultrevote hosts seen)
- **Build:** udx.004
- **Browser/width:** both engines, all widths
- **Repro:** Load the home list, People list, or any profile with a thumbnail, with non-loopback requests blocked.
- **Expected (local-only rule):** No non-loopback requests, or images served from the snapshot.
- **Actual:** `<img>` requests to `commons.wikimedia.org` and `unitedstates.github.io` (pass-001: chromium ~1,950 blocked, webkit ~520 blocked; zero others). The fallback icon works when blocked, and there are no console errors other than the blocked loads.
- **Evidence:** `qa/pass-001/logs/results-*.json` (`blocked` array), `logs/baseline-blocked.log`
- **Status:** Accepted (MOCKUP.md Known gaps, udx.010).
- **Recheck pass-002 (udx.009, 8891):** Still open, unchanged. The only non-loopback hosts attempted are commons.wikimedia.org and unitedstates.github.io: regress run Chromium 1,672 + 55, WebKit 461 + 12; baseline 713 + 130. There are no neon.tech, workers.dev, Cloudflare or Ultrevote requests, and no other hosts. The built app.js only contains outside URLs as link hrefs.
- **pass-003 (8892):** unchanged; only commons.wikimedia.org and unitedstates.github.io attempted (aborted); no neon.tech/workers.dev/Cloudflare/Ultrevote.

## UDX-020: A parent company's country overrides a subsidiary's own country (rule question)
- **Severity:** Low (Stack ruling 2026-10-30). Rule: an org's own sourced hq_in wins, and it inherits the parent's country only when that's blank (the udx.025 rule). udx.029 broke this for NTT Docomo USA, and udx.044 fixes it. If Claro PR has no hq_in of its own, mx stays (us-pr is a location, not an HQ), and udx.044 reports which case it is
- **Build:** udx.028 (b7c6de2 + b00940d) and udx.029 (57e918a)
- **Actual:** NTT Docomo USA (wikidata:Q11236082; the DB's old country was us) shows Japan after udx.029, inherited from a parent brand outside the snapshot. Claro Puerto Rico (Q5127725) shows mx from udx.028, though its admin1 is us-pr (already noted in review/udx028-diff.md). Both follow the documented rule, so this is a question about the rule, not a code bug.
- **Evidence:** `qa/pass-009/logs/brand029.log`, `attrib028.log`.
- **Status:** Partly fixed in udx.044 (b564562), verified pass-011 (8902): the rule "own hq_in always wins" holds (158 brands with own hq_in, none took a parent's country; Starbucks us, City Market us unchanged). NTT Docomo USA (no own hq_in) still shows Japan and Claro PR (no own hq_in) still shows Mexico, as expected for udx.044. Remainder follows the G ruling as udx.045 (sourced high/medium country corrections count as own; 12 brands change incl. NTT Docomo USA jp→us, Claro PR mx→us), to verify in pass-012 (8903). Evidence: `qa/pass-011/logs/stack-bugs-*.log` (udx.044), `PROGRESS.md` (own-hq review). **udx095 (2026-11-04):** the udx.045 remainder holds in snapshot udx045 (served by app-fix36): NTT Docomo USA (wikidata:Q11236082) `c: us` in `search/dex` and `country: us` in its profile, and Claro Puerto Rico (Q5127725) `c: us`. Both come from sourced corrections (`meta` change_id 8474 medium and 8451 high, wikidata-verify-2026-10-29). Can be closed.

## UDX-026: county name can show as missing after counties file fails twice on a county deep link
- Severity: Low (known, reported by Stack 2026-10-31). Build: udx.050 (8909, app-fix17, f690b9f). Status: open/known.
- If the lazily loaded counties file fails twice while opening a county deep link, the county name can render as missing.
- **Recheck udx073 (2026-11-03, udx.062 on 8917):** still open. With `{"gs":"42","gc":"42091"}` and the counties part answering 503 twice, the list head and bottom count read "181 entries · undefined, PA", the county crumb is empty, row subtitles say "in 42091", and the map stays on the national view (`logs/udx073/r026-fail99-8917.log`, `shot026-8917-fail.png`).
- **Status:** Fixed in udx.063 (app-fix31, port 8918, local only). The county name falls back to the county's own Dex row (`county:<GEOID>`, the same name for all 3,235 US counties in udx045), and the map fits the state box. Still exactly 2 requests (no third), and the text is identical to a normal load. New bugs case "udx.063 county deep link with the counties part failing twice" in the 050 block: passes on 8918, fails on 8917. Report: `reports/udx026-county-name-2026-11-03.md`.
- **udx128 recheck (2026-11-04):** still fixed. udx.065d and udx.065e carry the udx.063 `countyName()` fallback unchanged, and the bugs.mjs case "udx.063 county deep link with the counties part failing twice" (050 block) is in udx.065e's targeted run (`logs/udx065e/t-bugs-*.log`).

## UDX-035: Boot burst is 7 requests, so the slim geo boot part queues a round trip on HTTP/1.1 and holds data-ready (~550 ms) (perf)
- **Severity (proposed):** Medium (speed: home `ready` ~1.82 s under the perf profile, ~550 ms of it waiting). **Build:** dex069-dex071 (and earlier since udx.050). Found as the udx151 side finding (`reports/app-fix44-dex070-2026-11-05.md`).
- **Actual:** under perf.mjs's Slow-4G profile (562 ms RTT, Chromium, local HTTP/1.1 server) current.json, the manifest, dex-head and topics answer at ~1.17-1.20 s, but the slim geo boot part (`geo-index.501575c8.boot.json`, 4.8 KB) answers at ~1.74 s and `data-ready` follows at ~1.82 s.
- **Cause (hypothesis, measured by the dex072 chain probe):** after index.html the page opens 7 requests at once (app.css, app.js and the 5 hints), one over Chromium's 6 connections per host, so the last hint waits for a free connection and pays a full extra round trip. On Cloudflare (HTTP/2/3) there is no per-host cap, so the live gain is smaller (one fewer request).
- **Fix candidate (dex072, app-fix46, port 8901, udx164 2026-11-05):** `tools/preload_hints.mjs` inlines current.json into index.html as `window.__udxCur` (after the hint array) and drops `/current.json` from the hint list (4 hints); `getJSON()` takes the inline copy once (no request). Both files are no-cache and written by the same step; `tools/check_preload.mjs` now also fails if the inline copy differs from `public/current.json`. `UDX_CUR_INLINE=0` restores dex071 behaviour. Without the hints (stripped HTML) the app still fetches `/current.json`. bugs udx.047 updated (inline copy equals served current.json, consumed, 0 boot requests for it); perf.mjs boot bytes skip `/current.json` when inlined.
- **Status:** Fix candidate dex072, pending its gate chain (`logs/dex072/chain.sh`, queued behind dex071's; acceptance: median ready_ms drops vs dex071 and LCP no more than +50 ms).
- **Result (udx174, 12:14 PM ET):** dex072 passed every gate (VERDICT KEEP ready 1,520 vs 1,832 ms, LCP +2 ms; full QA clean except the udx.048 WebKit flake, isolated 3/3; perf r2b 15/0). **Fixed in dex072**, staged `deploy/stage-dex072`; deploy blocked by Cloudflare 10034 (not live).
- **udx170 (2026-11-05 10:30 AM ET):** dex072 A/B so far: probe ready 1,506 vs 1,815 ms; perf r1 ready 1,501 vs 1,816 ms, LCP 2,080 vs 2,076 (r2 dex072 lost to UDX-038, rerun r2b queued). Full QA still running; final verdict in `logs/dex072/verdict.txt` + `triage170.txt`.

## UDX-040: On phones the home map tiles wait for 3 serial PMTiles directory reads that start only after Leaflet loads (perf)
- Severity: Medium (speed). Found by udx176 on 2026-11-05 in a phone waterfall of dex074 (`qa/_net174.mjs`, Slow 4G 562 ms RTT, CPU 4x; `logs/dex074/net176.txt`).
- **Actual:** the states PMTiles reader is created when Leaflet is ready (~2.07 s). It then reads the 127-byte header (2.07-2.66 s), the 44-byte root directory (2.66-3.24 s) and leaf 0 (8.7 KB, 3.25-3.87 s) one after another, so the first home tiles are requested at ~3.9 s and done at ~4.5 s (perf `home_settled_ms` ~5.2 s).
- **Fix candidate:** dex075 (app-fix49, 8904). index.html asks for header + root + metadata + leaf 0 (bytes 0-10280, the end is computed at build time by `tools/preload_hints.mjs statesDir()`) in one range request with the map assets. `PMTiles.header()` takes it from `window.__udxDir` and slices it. Without it, one 4 KB read gets header + root. Smoke A/B N=3: tiles done 3,500 vs 4,644 ms, map/ready unchanged within noise, full Dex index +126 ms (shares the link).
- **Status:** dex075 VERDICT REJECT (LCP +60 over +50; tiles −1098 OK) — not staged (`reports/dex075-reject-2026-11-05.md`). Retry as **dex077** (app-fix51, 8906): early Range is header+root/meta only; first leaf after paint. Smoke vs dex074: tiles −914, LCP +28 under +50. Gate chain `logs/dex077/chain.sh` running (started after dex076 chain-done 20:52 ET).

## BUG-018: `/valid-to.json` returns 404 text/plain on both hosts, and the app requests it at boot
- **Severity (proposed):** Low
- **Build:** live dex228 on https://ultredex.ultredex.workers.dev/ and https://v1.ultredex.workers.dev/ · snapshot udx046 · `/api/health` `{"ok":true,"static":true,"build":"dex228","dv":"udx046","db":null}` (curl 2026-12-02) · bundle `app.dex228.fa94597e14d8612fc5a3cb9d596a3b87.js`, byte-identical to shipped `app/public/app.js`
- **Browser/width:** Playwright Chromium 1.65, 1280×800 and 390×844, both hosts
- **Repro:** 1) Open either host. 2) After `document.body.dataset.ready === "1"`, watch the first network wave. 3) Note `GET /valid-to.json`.
- **Expected:** A version-matched `application/json` body (`dataset_version` equal to the snapshot, plus `valid_to` and `county_n`), or no boot request for a file the workers do not ship.
- **Actual:** `/valid-to.json` returns 404 at boot on both hosts (`text/plain`, body `Not found`, 9 bytes, `cache-control: no-store`). The console logs the 404. First paint is not blocked. It is fetched by `vc()` in the shipped `app/public/app.js`, but `app/src/web/main.ts` has no such fetch, so the shipped bundle and the source have drifted. It feeds the list's "Dissolved YYYY" subtitles, the dissolved/historic sort, and the county_n sort. A 404 is swallowed: those subtitles fall back to "Former" and county_n sort keys stay 0.
- **Evidence:** Four Playwright boots (both hosts, 1280 and 390) all see the 404 after ready (16–63 ms; it settles before the dex file). Curl on 2026-12-02 matches. An earlier dex145 Chester log recorded HTTP 200, 187,813 B; dex219 and dex243 returned the SPA index (~2.8 KB HTML) instead of JSON. Tester write-up 2026-12-02; logs not in git.
- **Status:** Fixed in #227 (`e183f83`). The live file was restored, and the lasting fix is `export_snapshot.py` generating `valid-to.json` at deploy.
- **Verified (live dex229, Tester):** `/valid-to.json` returns 200 JSON (187,813 B). The "Dissolved YYYY" rows, the historic sort, and the county_n sort all work.

## BUG-019: Geo search "paris" + Enter opens Paris School District, AR instead of a city
- **Severity (proposed):** Medium (wrong destination on Enter; residual of BUG-011)
- **URL / build:** https://ultredex.ultredex.workers.dev/ and https://v1.ultredex.workers.dev/ · build dex230 / dv udx046 · bundle app.dex230.171c29a286f398497aa3185900cb4178.js (334,885 B)
- **Browser/width:** Playwright Chromium, 1280x800 and 390x844, both hosts
- **Repro:** 1) Open the site. 2) Type `paris` in the geography search. 3) Press Enter.
- **Expected:** Lands on a city named Paris (a populated place, ranked like the BUG-011 fix ranks chicago -> Chicago city IL), not a school district.
- **Actual:** Lands on Paris School District, AR (`school:0511130`, 2,089 entries). Same on dex226. The cited BUG-011 cases are fixed on dex230 (chicago -> muni:place:1714000, toronto -> ca-csd:3520005, london -> ca-csd:3539036, fort worth -> muni:place:4827000).
- **Evidence:** /workspace/qa-evidence/dex230-udx046-browser.md and /workspace/qa-evidence/dex230-udx046/ (gq-enter-*.log, shots)
- **Date:** 2026-12-02

## BUG-009 addendum: desktop regression on dex230 (bytes for a single keystroke)
- **Build:** dex230 / udx046, both hosts, Chromium 1280x800
- **Repro:** Open the site at desktop size, wait for idle, type `s` once, and sum the encoded bytes of the requests in the type window.
- **Expected:** Bytes no higher than dex226 desktop (157,461 B ultredex; 157,460 B v1).
- **Actual:** Still 38 requests, but 263,441 B (ultredex) and 263,190 B (v1), +105,980 / +105,730 B. The desktop type window now loads `candidates` plus five `p/*` packs (p/41, p/8c, p/c6, p/c8, p/f9), which mobile already loaded on dex226 (mobile dex230: 263,441 / 263,551 B).
- **Evidence:** /workspace/qa-evidence/dex230-udx046/bytes-type1-*.log vs /workspace/qa-evidence/dex226-udx046/
- **Date:** 2026-12-02

## NEW-249-1: Location labels cut store names into fragments
- **Severity (proposed):** Medium
- **Build:** dex249 / udx046, both hosts, both sizes · `/api/health` `{"ok":true,"static":true,"build":"dex249","dv":"udx046","db":null}` · bundle `app.dex249.0b65d3348cc019a22930f84db3af5f07.js` · found in #235
- **Browser/width:** Playwright Chromium, 1280x800 and 390x844 (iPhone 13), both hosts
- **Repro:** Open `https://ultredex.ultredex.workers.dev/#s=` + base64url(`{"dex":"wikidata:Q37158","gs":"06","gc":"06001"}`) (or pick Starbucks, set geo to Alameda County CA, or Montgomery County AL gc 01101), Directory tab, read the location rows, click each one.
- **Expected:** When several stores share a city, each row adds a distinguishing place/store/street from that record; no dangling text. (PR #235)
- **Actual:** The descriptor drops words (city names, highway numbers, cross streets) and leaves fragments with a dangling "&" or a single letter. Measured row label | official name on profile:
  - "Marina & I San Leandro, CA" | Starbucks Marina & I-880
  - "Fruitvale & I Oakland, CA" | Starbucks Fruitvale & I-880
  - "& San Ramon Dublin, CA" | Starbucks Dublin & San Ramon
  - "& Lake Chabot Castro Valley, CA" | Starbucks Castro Valley & Lake Chabot
  - "& Jarvis Newark, CA" | Starbucks Newark & Jarvis
  - "N. & Portola Livermore, CA" | Starbucks N. Livermore & Portola
  - "Blvd & Nicolet Fremont, CA" | Starbucks Fremont Blvd & Nicolet
  - "Mowry & Blvd Fremont, CA" | Starbucks Mowry & Fremont Blvd
  - "Hwy & Bernal Pleasanton, CA" | Starbucks Hwy 680 & Bernal
  - "Southfront & Livermore, CA" | Starbucks Southfront & 580
  - "Fallon & Dublin, CA" | Starbucks Fallon & 580
  - "Hopyard Rd & Pleasanton, CA" | Starbucks Hopyard Rd & Stoneridge Dr
  - "Boscell & Fremont, CA" | Starbucks Boscell & Auto Mall Pkwy
  - "Atlanta Hwy & Montgomery, AL" | Starbucks Atlanta Hwy & Hunter Lane
  - "I-85 & Montgomery, AL" | Starbucks I-85 & Taylor Rd
  - "Chantilly & Montgomery, AL" | Starbucks Chantilly & Ryan Rd
- **Evidence:** `/workspace/qa-evidence/dex249-udx046/` instpa3-ultredex-desktop-06001.json, instpa3-ultredex-desktop-01101.json, instpa2-<host>-<size>-06001.json (same 95 labels on all 4 configs).
- **Status:** Fixed in #244 (`c4778a63`).
- **Verified (dex250, Tester):** All 19 PR labels correct on 4 of 4 configs.
- **Date:** 2026-12-11

## NEW-249-2: Two different stores get the same row label
- **Severity (proposed):** Medium
- **Build:** dex249 / udx046, both hosts, both sizes · `/api/health` `{"ok":true,"static":true,"build":"dex249","dv":"udx046","db":null}` · bundle `app.dex249.0b65d3348cc019a22930f84db3af5f07.js` · found in #235
- **Browser/width:** Playwright Chromium, 1280x800 and 390x844 (iPhone 13), both hosts
- **Repro:** As NEW-249-1, Alameda County CA (gc 06001), Directory.
- **Expected:** Shared-city rows are distinguishable (PR #235).
- **Actual:** Rows k=33 and k=34 both read "Dublin Blvd Dublin, CA": Starbucks Safeway Dublin 1953 (7499 Dublin Blvd, 94568) and Starbucks Target Dublin 2771 (2800 Dublin Blvd, 94588). 1 duplicate pair of 95 rows, 4/4 configs. Montgomery County PA has 0 duplicates in 48.
- **Evidence:** `/workspace/qa-evidence/dex249-udx046/` instpa2-*-06001.json ("dups"), instpa3-ultredex-desktop-06001.json.
- **Status:** Fixed in #244 (`c4778a63`).
- **Verified (dex250, Tester):** Dublin pair now "7499 Dublin Blvd Dublin, CA" vs "2800 Dublin Blvd Dublin, CA", 0 duplicate labels.
- **Date:** 2026-12-11

## NEW-249-3: The institution filter turns off and the name disappears after Map -> Directory or on a shared link
- **Severity (proposed):** Low
- **Build:** dex249 / udx046, both hosts, both sizes · `/api/health` `{"ok":true,"static":true,"build":"dex249","dv":"udx046","db":null}` · bundle `app.dex249.0b65d3348cc019a22930f84db3af5f07.js` · found in #235
- **Browser/width:** Playwright Chromium, 1280x800 and 390x844 (iPhone 13), both hosts
- **Repro:** Directory, pick Starbucks (3 rows: Companies / Starbucks + logo + dark filter button / locations). Tap the globe (Map), then tap Directory. Or open a `#s=` link with `{"dex":"wikidata:Q37158",...}`.
- **Expected:** The selected institution stays active and its name shows on the filter row next to its logo. (George)
- **Actual:** The filter turns off by itself: one row "Companies" with the Starbucks logo, light "Filter institutions" button (`#bInst`), and the name "Starbucks" is not shown anywhere on screen; locations still listed. 4/4 configs. Tapping `#bInst` re-expands to the 3-row view, but "Starbucks" then shows in grey placeholder style.
- **Evidence:** `/workspace/qa-evidence/dex249-udx046/` collapse-*.log, shots collapse-*-B.png / -D.png, instpa-ultredex-desktop-42091-dir.png, collapse-ultredex-desktop-E-afterbtn.png.
- **Status:** Open
- **Note (dex250, Tester, 2026-12-11):** Retested on dex250 and still open. Map to Directory still collapses the row to "Companies".
- **Date:** 2026-12-11

