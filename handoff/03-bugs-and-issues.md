# Bugs, issues, and pull requests

Sync date: 2026-12-19. The sections dated 2026-11-19 and 2026-12-02 are the earlier syncs. The 2026-12-19 section is the current `BUGS.md` read. There is no `handoff/03-open-bugs.md` in the repo; this file is the bugs index.

## 2026-12-20

Read from `BUGS.md` on `main` at `c3bea926`. The file is still 93,595 bytes. This pass did not re-run QA. The non-UDX status lines below are unchanged from the 2026-12-19 read: BUG-018 fixed, BUG-019 has no Status line, the BUG-009 addendum has no Status line, NEW-249-1 and NEW-249-2 fixed, NEW-249-3 Open.

`BUGS.md` has no `BUG-004` heading and no BUG-004 status line. BUG-004 is named elsewhere in the repo:

- `app/qa/dex145-bugs.md`: "BUG-004: First keystroke in Dex search takes 144–232 ms to paint (budget limit 60 ms median / 115 ms p95)".
- `app/qa/dex209-bugs.md`: "BUG-004 (was High): first keystroke paint → IMPROVED, not fully under budget". That retest's budget line is `search_keystroke_ms` limit 60.
- `app/FIXES.md`: PR #48, dex155, "First-keystroke search stays under budget (BUG-004)".
- `app/tools/test_bug004_first_keystroke_latency.mjs`: "BUG-004: the first keystroke in #q stays under 60 ms on desktop and mobile."
- PR #364 on `main` (`8944bda8`, dex313) says it speeds up the first Dex search keystroke. The commit message does not give a millisecond result.

A claim that first-keystroke latency is under 29 ms was relayed by Captain Dex on 2026-12-19. It is not a `BUGS.md` status, and this pass did not re-measure it.

## 2026-12-19

Read from `BUGS.md` on `main` at `2150afa7` (93,595 bytes). This pass did not re-run QA. GitHub open issues were listed again the same day and the list was empty.

`BUGS.md` still opens with the dex145 pointer to `app/qa/dex145-bugs.md`. It does not point at `app/qa/dex209-bugs.md`; that retest note stays in the 2026-12-02 section below.

Entries in `BUGS.md` that are not a plain UDX "Fixed" line, using the file's own latest status text:

| ID | File status | One line |
|---|---|---|
| UDX-004 | Accepted | Thumbnail hotlinks. Still the file status. |
| UDX-020 | Partly fixed; later paragraph says the udx.045 remainder holds and "Can be closed" | Unchanged from the 2026-11-19 index. |
| UDX-022 | Accepted | udx045 manifest keeps the `udx.009` stamp. |
| UDX-027 | Fixed in udx.065b; a later note says not to reopen it from the old Open line | Unchanged. |
| UDX-033 | Fixed in dex069, pending gate chain | The file was not updated after that sentence. |
| UDX-035 | First status line still says dex072 pending; a later Result line says Fixed in dex072, deploy blocked by 10034 | Use the later Result line. |
| UDX-040 | dex075 rejected; dex077 gate "running" | Still the file's last status. |
| BUG-018 | Fixed in #227 (`e183f83`); verified on live dex229 | `/valid-to.json` 404. |
| BUG-019 | No `Status` line in the file | Geo search "paris" + Enter opens Paris School District, AR. Open PR #233 is titled "docs: mark BUG-019 fixed (dex247)" and was not merged on this read. Do not treat that PR title as the file status. |
| BUG-009 addendum | No `Status` line | Desktop single-keystroke bytes on dex230. |
| NEW-249-1 | Fixed in #244 (`c4778a63`); verified dex250 | Location labels. |
| NEW-249-2 | Fixed in #244 (`c4778a63`); verified dex250 | Duplicate store row labels. |
| NEW-249-3 | Open; dex250 retest 2026-12-11 still open | Institution filter turns off after Map to Directory. |

The UDX-001 through UDX-041 tables in the 2026-11-19 section were re-checked against the `Status` lines in the current file for the rows named above. The other UDX rows were not rewritten.

Open pull requests on 2026-12-19 (`gh pr list`, state open). The 2026-11-19 open-PR table later in this file is historical: #12 and #13 are closed, #14 is merged, and #7, #8, #9, and #10 are still open.

| # | Draft | Title |
|---|---|---|
| 309 | no | Keep embed mode on Directory and share Saved with v4 |
| 308 | no | Honor embed mode, share Unisearch with v4, and clear the last row |
| 306 | no | dex280: lazy-load directory org logos |
| 302 | no | Fix BUG-013: support Canadian postal codes in top search bar (#q) |
| 293 | no | UDX-004: pin Congress portraits off unitedstates.github.io |
| 286 | no | dex278: lock the institution filter button and redraw the fullscreen menu |
| 272 | yes | dex: Marriott parent for 28 Marriott hotel entries (0033) |
| 261 | yes | Point store names at the corrected Starbucks pack (dex272) |
| 251 | yes | dex: official Starbucks store names for 137 truncated stores (0032) |
| 240 | yes | dex: sourced industry label for companies and brands (0031) |
| 233 | no | docs: mark BUG-019 fixed (dex247) |
| 175 | yes | exporter: include license=fair-use brand logos |
| 174 | yes | Map: draw county subdivisions from the state file when the county tile 404s (dex218) |
| 172 | yes | Stop caching ultredex-geo 404s as immutable |
| 132 | no | Document the full live file list for Worker asset deploys |
| 98 | yes | Rename us-house and us-senate to the chamber prefix |
| 64 | no | UI: time bar and empty chip row under geography |
| 63 | no | Profile: phone-dev identity, entities stay on the directory |
| 62 | no | UI: nav order Profile, Dex, Vote, Saved, News |
| 61 | no | UI: v4 nav bar chrome, no behavior change |
| 10 | no | Add live dex135 front end and dex131–dex135 deploy backup |
| 9 | no | Rank current entities ahead of defunct and minor prefix matches |
| 8 | no | Make the QA bug suite green on current main |
| 7 | no | Serve boundary tiles from static chunks so map views skip the Worker |

Sources read that day:

- `BUGS.md` on `main` at `e9cc3bc` (41 sections, UDX-001 through UDX-041)
- GitHub `list_issues` `state=open` for `ultredex/ultredex` (7 items, all pull requests)
- GitHub `list_pull_requests` `state=open` and `state=all`
- GitHub search `repo:ultredex/ultredex is:issue` (`total_count` 0)

No GitHub issue comments were copied. Status text below is the file's own `Status` line, shortened. Logs cited inside `BUGS.md` (`qa/pass-*`, `logs/udx*`) are not in this git checkout.

## GitHub issues

Open issues: none. The issues search returned `total_count` 0. The open issues API returned only pull requests.

## `BUGS.md`

Header: maintained by Tester (QA). IDs `UDX-NNN`, never reused. Severity is proposed by QA; the lead rules. Carried-over Ultrevote v3 bugs are filed only when they reproduce on Ultredex, marked "was QA-0xx".

The file's last dated notes are 5 Nov 2026 (UDX-039, UDX-040, UDX-041). It does not mention dex135 or dex145. Treat a "pending" line as the state of the file, not as proof the gate is still running.

### 2026-11-19

1. Tester's dex145 QA pass is at `app/qa/dex145-bugs.md` (BUG-001 through BUG-008), added in PR #28 https://github.com/ultredex/ultredex/pull/28 (merge `97342fa`). `BUGS.md` has a pointer line to it.
2. Five carried-over open entries, UDX-004, UDX-020, UDX-026, UDX-035 and UDX-040, were appended to the end of `BUGS.md` in PR #29 https://github.com/ultredex/ultredex/pull/29 (merge `c2a4ebf`). They come from Tester's pre-dex145 log and have not been rechecked on dex145.

### 2026-12-02

Tester's dex209 retest, including its recheck addendum, is at `app/qa/dex209-bugs.md`, added in PR #196 https://github.com/ultredex/ultredex/pull/196 (merge `9e8b19f5`). Headings there include `## Retest of BUG-001..008`, `## BUG-009`, `## BUG-010`, `## BUG-011`, `## BUG-012`, `## BUG-013`, `## BUG-014`, `## BUG-015`, `## BUG-016`, `## BUG-017`, and `## Recheck addendum (2026-12-02 ~5:10 PM ET)`.

### Not a plain "Fixed"

| ID | File status | One line |
|---|---|---|
| UDX-004 | Accepted (`MOCKUP.md` Known gaps, udx.010) | Thumbnails still request `commons.wikimedia.org` and `unitedstates.github.io`. No Neon, workers.dev, or Ultrevote hosts in the pass-003 check. |
| UDX-020 | Partly fixed in udx.044; the same paragraph says the udx.045 remainder holds and "Can be closed" (udx095, 2026-11-04) | A parent company's country must not override a subsidiary's own country. Own `hq_in` wins. NTT Docomo USA and Claro Puerto Rico show `us` from sourced corrections in snapshot udx045. |
| UDX-022 | Accepted | The udx044 snapshot manifest says build `udx.009`. Stack: every later export sets `UDX_BUILD`; the udx045 manifest keeps the `udx.009` stamp. No re-export. |
| UDX-027 | Fixed in udx.065b (title and the udx107 note). An earlier line in the same section says Open. A later note says not to reopen it from that line. | WebKit 390 frame gap between Leaflet load and data-map. Fixed by per-county town files. Not deployed, per the udx107 sentence. |
| UDX-033 | Fixed in dex069, pending gate chain `logs/dex069/chain.sh` | `index.html` early-fetched the pre-people manifest after `current.json` moved. Those logs are not in git. |
| UDX-035 | "Fix candidate dex072, pending its gate chain" | Boot burst of 7 requests held data-ready on HTTP/1.1. `app/BUILDS.md` later says the dex072 gates passed and the Worker deploy was blocked by Cloudflare error 10034. The BUGS line was not updated to that. |
| UDX-040 | dex075 rejected (LCP +60 ms over a +50 ms cap). Retry named dex077, gate `logs/dex077/chain.sh` "running" as of the file (after dex076 chain-done 20:52 ET on 2026-11-05). Report path `reports/dex075-reject-2026-11-05.md` is not in the repo. | Phone home map waited on three serial PMTiles directory reads. Live HTML on 2026-11-19 fetches `.r/000000` instead of `Range` (see `handoff/02-spec.md`). Whether that closes UDX-040 is `UNKNOWN (needs confirmation)`. |

### Fixed or closed in the file

One line each, from the `Status` line. "Fixed in …" means the file says so. This pass did not re-run QA.

| ID | Status in `BUGS.md` |
|---|---|
| UDX-001 | Fixed in udx.010 (pass-003). CT variant split out as UDX-007. |
| UDX-002 | Fixed in udx.011 (pass-003). |
| UDX-003 | Fixed in udx.012 (pass-003). Short-label regression filed as UDX-008. |
| UDX-005 | Fixed in udx.013 (pass-004). FEC ids only from the person's own source rows. |
| UDX-006 | Fixed in udx.013 (pass-004). Duplicate review groups shared FEC ids. |
| UDX-007 | Fixed in udx.016 (pass-005) for the reported Hartford case. See UDX-011. |
| UDX-008 | Fixed in udx.014 (pass-005). |
| UDX-009 | Fixed in udx.015 (pass-005). Mojibake in Geo TIGER names repaired at export. |
| UDX-010 | Fixed in udx.017 (pass-005). |
| UDX-011 | Fixed in udx.021 (`da9ebf1`), verified pass-007. |
| UDX-012 | Fixed in udx.023 (`33c2ff8`), verified pass-007. Accent-insensitive search. |
| UDX-013 | Fixed in udx.025 (`9799ccf`), verified pass-007. Brand country from own HQ or parent only. |
| UDX-014 | Fixed in udx.022 (`4be1929`), verified pass-007. Whitespace collapse. |
| UDX-015 | Fixed in udx.024 (`1f71bd9`, snapshot udx024b), verified pass-007. France fit box. |
| UDX-016 | Fixed in udx.031 (`18aaaa5`), verified pass-009. |
| UDX-017 | Fixed in udx.032 (`e66f4e1`), verified pass-009. Three brand point labels. |
| UDX-018 | Fixed in udx.041 (`5dc4907`), verified pass-010. |
| UDX-019 | Fixed in udx.042 (`8bb1cd2`), verified pass-011. |
| UDX-021 | Fixed in udx.043 (`823ad1c`), verified pass-011. |
| UDX-023 | Fixed in udx.047, verified pass-015 (2026-10-31). |
| UDX-024 | Closed (fixed), udx109, 2026-11-04. Search p95 under the 115 ms budget on udx.065b. |
| UDX-025 | Fixed in `9d1af29` (fix17). Test bug, caret placement. |
| UDX-026 | Fixed in udx.063. County name falls back to the county Dex row. |
| UDX-028 | Fixed in udx.053. Typing `02139` no longer prefetches an AU chunk at `0213`. |
| UDX-029 | Fixed in the harness. Case 051 waits for an end state. |
| UDX-030 | Fixed in udx.062. Blank tile column after zoom-then-pan. |
| UDX-031 | Fixed in the harness (udx074, 2026-11-03). |
| UDX-032 | Fixed in the harness (app-fix39 only). State outlines are PMTiles canvas tiles, not SVG paths. |
| UDX-034 | Fixed in dex071 (gate done 2026-11-05 09:26 ET). Deploy still blocked by 10034 in that sentence. |
| UDX-036 | Fixed in the harness. A crash is not counted as a failed suite without a resume. |
| UDX-037 | Fixed in the harness. |
| UDX-038 | Harness retry in dex073. Profile step timeout is retried once. |
| UDX-039 | Fixed/verified in dex074 (2026-11-05). List thumbnails wait for indexes and load near view. |
| UDX-041 | Fixed/verified in dex076 (2026-11-05). WebKit PMTiles "access control checks" pageerror. Deploy candidate named in that entry remains dex074. |

UDX-001 was `QA-085`. No other "was QA-0xx" line was in the titles checked.

## Open pull requests

All seven are `state=open`, not draft, author GitHub user `ultredex`, assignees empty, labels empty. No review requests were on the API objects. One-line summaries are from the PR title plus the opening of the body.

| # | Link | Head | One line |
|---|---|---|---|
| 7 | https://github.com/ultredex/ultredex/pull/7 | `cursor/pmtiles-chunk-reads-fe1d` @ `0614f6f2af` | Map reads the 64 KiB PMTiles sidecars deploy already writes, so a view does not spend a Worker invocation per range. `git grep udx-ins094` on that branch's `app/public/app.js` found no match. Opened 2026-11-09. |
| 8 | https://github.com/ultredex/ultredex/pull/8 | `cursor/qa-bugs-green-6524` @ `5d866ef331` | Makes the QA bug suite green on dex094. The body says the dex092 log had 29 failing checks, same as dex091, and that baselines were regenerated. Opened 2026-11-09. |
| 9 | https://github.com/ultredex/ultredex/pull/9 | `cursor/search-rank-l33-a62f` @ `e3aa5db864` | After match score, whole-word hits stay ahead of minor prefix hits, and dissolved or historic rows sort last. `app/public/app.js` on this branch has no `udx-ins094`. Opened 2026-11-09. |
| 10 | https://github.com/ultredex/ultredex/pull/10 | `dex135-live` @ `9d4e7e2c6e` | Backup of the dex131–dex135 front end and worker. Body says live was already dex135 on both https://ultredex.ultredex.workers.dev/ and https://v1.ultredex.workers.dev/ while `main` was dex094 (`a84b17aa`). The 2026-11-19 GET shows dex145 (see `handoff/02-spec.md`), so this branch is behind that response. Opened 2026-11-18. |
| 12 | https://github.com/ultredex/ultredex/pull/12 | `cursor/pmtiles-static-chunks-8050` @ `7e6eab9160` | Same sidecar idea as #7, on a later base. `app/public/app.js` on this branch contains `udx-ins094`. Body says a missing sidecar is an error, not a silent fall back to a Worker range. Opened 2026-11-19. |
| 13 | https://github.com/ultredex/ultredex/pull/13 | `cursor/search-rank-current-8050` @ `3074bd0187` | Same ranking idea as #9. `app/public/app.js` on this branch contains `udx-ins094`. Body says dissolved rows are a past `valid_to`, `x` of `historic`, or `tag:former entity`. Opened 2026-11-19. |
| 14 | https://github.com/ultredex/ultredex/pull/14 | `cursor/handoff-readme-8050` @ `a8bf876d08` | Adds a root `HANDOFF.md` and edits `README.md`. The Ultredex orchestrator said on 2026-11-19 that PR #15 owns root `HANDOFF.md` and PR #14 will keep only its README fixes. This branch did not edit PR #14 or its branch. Factual notes from that `HANDOFF.md` are folded into `handoff/02-spec.md` and `handoff/07-lessons.md`. Opened 2026-11-19. |

## Merged pull requests (context)

From `list_pull_requests` `state=all`. Not open. Included so a reader can see what `main` already contains.

| # | Link | Merged as | Title |
|---|---|---|---|
| 1 | https://github.com/ultredex/ultredex/pull/1 | `0fbcf26` | Sync dex085, fix UniSearch, and add the greenfield Neon path |
| 2 | https://github.com/ultredex/ultredex/pull/2 | `af6ffd7` | dex087: keep the 320px search bar from clipping Dex chips |
| 3 | https://github.com/ultredex/ultredex/pull/3 | `d0498fb` | dex089: global search plus the udx.028 org count from the manifest |
| 4 | https://github.com/ultredex/ultredex/pull/4 | `7d708c8` | Restore PMTiles boundary ranges on the Workers deploy |
| 5 | https://github.com/ultredex/ultredex/pull/5 | `88532af` | dex092: seven UI fixes (L03, L06, L07, L08, L09, L11, L12) |
| 6 | https://github.com/ultredex/ultredex/pull/6 | `a84b17a` | dex094: topic filter, UniSearch scope, and five-tab nav |
| 11 | https://github.com/ultredex/ultredex/pull/11 | `e9cc3bc` | Add dex-admin editor (Worker) and `dex.change` migration |

`git diff --stat e9cc3bc origin/cursor/add-dex-admin-ba81` was empty, and `git diff --stat 0fbcf26 origin/cursor/dex085-unisearch-neon-1777` was empty. The other merged branches were not diffed in this pass.
