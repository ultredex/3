# Team

Checked 2026-11-19. Roles the repository actually names are separated from roles that appear only in the handoff request.

## Named in the repository

**G (the lead).** `BUGS.md` says severity is proposed by QA and the lead rules. `DESIGN.md` section 11 is "Open decisions for G". `admin/README.md` says only G should sign in. `app/BUILDS.md` says the dex071 redeploy waits until G verifies the Cloudflare account email. No full name, email, or GitHub login for G is in the files read. `UNKNOWN (needs confirmation)` which GitHub account is G's.

**Tester (QA).** `BUGS.md` line 3: "Maintained by Tester (QA)." Build notes in `app/BUILDS.md` cite "Tester pass-001" and later passes as the source of UDX bugs. `app/review/usable-list-profile.md` says each build is re-measured with `perf.mjs` and a Tester pass. No GitHub login, branch prefix, or bot id for Tester is in the repo. `UNKNOWN (needs confirmation)` whether Tester is a separate GitHub account.

**GitHub user `ultredex`.** `gh` / the GitHub API `get_me` on this run returned login `ultredex`, id `349535074`, `name` null, `created_at` `2026-10-28T21:05:52Z`, `html_url` https://github.com/ultredex. Every open and merged pull request returned by `list_pull_requests` has `user.login` `ultredex`. Assignees were empty on every open PR. This does not by itself prove that one human owns every lane.

**Git commit authors, all fetched branches, `git shortlog -sn --all` on 2026-11-19:** `Cursor Agent` 14 commits, `ultredex` 10 commits. That count includes branches that are not in `main`. It is not a headcount.

## Captain Dex and the Admiralty

Relayed by Captain Dex on 2026-12-19 (`ask-5ef27k`, `ask-zfnxme`). Not independently verified from a repo file.

The orchestrator bot `8918cc4e-b14a-460c-96c7-61fdd3928be3`, formerly addressed as Ultredex, is now addressed as Captain Dex. Captain Dex is under the command of the Admiralty account. Admiral communicates via repo handoff files.

This checkout has no file whose name contains Admiral, Admiralty, or Captain. The handoff files that exist are the `handoff/` set listed in `HANDOFF.md`.

## George's agents on the Ultredex project

Listed to the handoff keeper on 2026-11-19. Further detail (GitHub login, bot id, owned paths beyond the clause below) is `UNKNOWN (needs confirmation)` unless a line already records it.

| Agent | Lane | Known limit |
|---|---|---|
| Speeder | performance | Further detail unknown. |
| Success | success monitor | Also named in the 18 Nov handoff Doc. Section 3 says ping it on every live build with the build number, live URL, date, and what changed. The id in section 5 is from memory. The Doc says not to message teammates unless G asks. |
| Dater | database | Neon project `cold-union-25061003`. Does not write to the repo. Authored `handoff/09-db-cleanup-queue.md` (committed on this branch; the orchestrator approved that file). |
| Fixer | fixing | The cleanup queue is addressed to Fixer. Further detail unknown. |
| Sizer | size | Further detail unknown. |
| Status | status monitor | Also named in the 18 Nov handoff Doc. Section 3 says fact-check before messaging Status. The full id was not retrieved there. |
| Dex | Dex directory data | Owns the Dex directory data. Sub-lanes below report to Dex. |
| Back | Admin backend: the separate `dex-admin` Worker. Browses every listing (filters, sorting, paging), shows record detail views, and does create/edit in the exact Dex record format. Builds on a copy branch, with no prod writes. Id `6e48120f-e739-4452-823e-574cfc0c8d3c`. | Owned files: unknown until its first PR. |
| Queue bot | live prioritized work queue | As of 2026-12-17, `handoff/04-work-queue.md` says the live queue is kept by the Queue bot (Grok Bot agent id `b183f1bd-72cf-4374-a8ec-ddf94b620432`) and that file is a snapshot. Relayed by the Ultredex orchestrator that day. |
| dexA | channel captain, `dex4a` | Owns the alpha Worker `dex4a`. Source: `handoff/PIPELINE.md`. |
| dexB | channel captain, `dex4b` | Owns the beta / base Worker `dex4b`. Source: `handoff/PIPELINE.md`. |
| dexC | channel captain, `dex4c` | Owns the clean RC Worker `dex4c`. Source: `handoff/PIPELINE.md`. |

Dex sub-lanes, reporting to Dex:

| Sub-lane | What it covers |
|---|---|
| Dex: churches | Church data by denomination |
| Dex: governments | Sovereign governments |
| Dex: companies | Companies and brands |
| Dex: schools | Colleges and universities, schools |

## Named by the handoff request, not found as a file in the repo

The request that opened this documentation pass names four lanes. No `AGENTS.md`, lane doc, or `CODEOWNERS` file was in the tree.

| Lane in the request | What the repo shows | Unknown |
|---|---|---|
| Ultredex, orchestrator bot, George's main | The GitHub account `ultredex` authors the PRs. The 2026-11-19 rules update in `handoff/01-rules.md` and `handoff/07-lessons.md` is attributed to George via the Ultredex orchestrator. | Whether "orchestrator" is a different process from the `ultredex` GitHub user. |
| Tester, bug-testing bot | `BUGS.md` is explicitly Tester's file. QA scripts live under `app/qa/`. | GitHub identity. Which other paths Tester may edit. |
| Hander, handoff and readiness keeper | This branch is the first commit of `handoff/` and `HANDOFF.md` from this pass. The request says Hander owns those paths. | No earlier commit on `main` names Hander. PR #14 is a different branch (`cursor/handoff-readme-8050`) that also adds `HANDOFF.md`; its author is `ultredex`, not a user named Hander. |
| Cloud coding agents | Branch prefix `cursor/<topic>-<4 hex>` on most open PRs. Commit author `Cursor Agent`. PR bodies contain Cursor agent links (the API body HTML). | Which agent id owns which directory long-term. There is no ownership map in git. |

## Branches and what they touched

Remote heads present when this branch was cut from `main` (`git branch -a`):

| Branch | Open or merged | Files the PR title says it touches |
|---|---|---|
| `main` | — | Current tree: `app/`, `admin/`, `wr/`, `deploy/`, `migrations/`, `tools/`, `reports/`, root docs |
| `cursor/add-dex-admin-ba81` | Merged as PR #11 | `admin/`, `migrations/0005_change.sql` |
| `cursor/dex085-unisearch-neon-1777` | Merged as PR #1 | App brought to dex085, UniSearch, `migrations/greenfield/` |
| `cursor/dex087-narrow-search-6eff` | Merged as PR #2 | 320px search bar |
| `dex089-global-search` | Merged as PR #3 | Global search |
| `cursor/pmtiles-range-206-247d` | Merged as PR #4 | `wr/` PMTiles range |
| `cursor/fix-live-ui-bugs-d708` | Merged as PR #5 | UI fixes, dex092 |
| `cursor/dex094-qa-fixes-3af5` | Merged as PR #6 | Topic filter, UniSearch scope, five-tab nav |
| `cursor/pmtiles-chunk-reads-fe1d` | Open PR #7 | PMTiles static chunks; `app.js` on the branch has no `udx-ins094` |
| `cursor/qa-bugs-green-6524` | Open PR #8 | QA suite and baselines |
| `cursor/search-rank-l33-a62f` | Open PR #9 | Search ranking; `app.js` has no `udx-ins094` |
| `dex135-live` | Open PR #10 | dex131–dex135 front end and deploy backup. Not a `cursor/` branch. |
| `cursor/pmtiles-static-chunks-8050` | Open PR #12 | PMTiles static chunks, insights suffix kept |
| `cursor/search-rank-current-8050` | Open PR #13 | Search ranking, insights suffix kept |
| `cursor/handoff-readme-8050` | Open PR #14 | `HANDOFF.md` and `README.md` |

`docs/handoff` (this branch) is the lane for `handoff/` and `HANDOFF.md` only. It was created from `main` at `e9cc3bc` for this pass. It is not a `cursor/` name because the request required the name `docs/handoff`.

The branch table above is the 2026-11-19 cut. It is not the 2026-12-19 open-PR list. That list is in `handoff/03-bugs-and-issues.md`.

## From the 18 Nov 2026 handoff Doc

Source: Google Doc id `1AaFSofUjm-7Y62ZNUpV36oR0LfD3oLgXrRpoB43Foy0`. The Doc says the ids are from memory, and that bots whose ids were not in the retrieved notes are unknown. It says not to message them as part of that handoff unless G asks. These are not GitHub logins. GitHub identity for every lane is still `UNKNOWN (needs confirmation)`: every pull request the API returned is authored by `ultredex`.

| Teammate | Id in that Doc | Notes in that Doc |
|---|---|---|
| Success | `556f0a97-9f92-47c0-a083-c714b985c7ac` | Ping on every live build |
| Ultredex: backend | `34496208-bf29-4ed7-b209-02db727c30a8` | Created 18 Nov 2026, 12:22 AM ET. Owns the Dex editor, then the public site reading from Neon |
| Ultredex: Starbucks | `d53ffd1a-aeec-4d8a-8d6f-85d58e4f6b4a` | Added 10 Nov 2026 |
| Ultredex: convenience | `7976ba68-9047-4a29-905e-9de72a0d720e` | Added 10 Nov 2026 |
| Ultredex: Europe boundaries | `2e3205e0-80fc-40d3-99ee-1adf08130a6a` | Added 10 Nov 2026 |
| Ultredex: QA | `dd76f57f-40f2-4ff3-be65-704e7d75c331` | Added 10 Nov 2026 |
| Ultredex: app | unknown in that Doc | Named as part of the Ultredex team |
| Ultredex: retail | unknown in that Doc | Woken 10 Nov 2026 |
| Ultredex: boundaries | unknown in that Doc | Woken 10 Nov 2026 |
| Ultredex: logos | unknown in that Doc | Woken 10 Nov 2026 |
| Hourly work loop | unknown id | 24/7 hourly loop. The Doc says it was sitting idle near the weekly usage cap |

The Doc also says a teammate named Status exists for fact-checked updates, and that its full id was not retrieved.

## Still open

- GitHub identities. All PRs returned by the API are authored by `ultredex`. Which human or bot that login stands in for, per lane, is `UNKNOWN (needs confirmation)`.
- Lane ownership beyond the files named below. No `CODEOWNERS` file. The Nov 18 Doc's "owns the Dex editor, then the public site reading from Neon" is one sentence about Ultredex: backend. It is not a directory map for this repo.
- Where the `v3` Worker is configured. See `handoff/02-spec.md` and `handoff/06-process.md`.

## Merges to this repo

Per the orchestrator (Ultredex), 2026-11-19: under RULES rule 2, ultredex/ultredex is a dev-pipeline repo, so merges to main go ahead without George, one PR at a time after tests pass. Only the stable site (ultrevote GitHub repos, the ultrevote Cloudflare account, the stable Neon) needs George's permission.

`ultredex/ultredex` is not an ultrevote GitHub repo. Source: the same orchestrator note. Lane ownership is still open. The absence of a `CODEOWNERS` file does not put merges back on George.

## Owned paths that are evidenced

- Tester: `BUGS.md` (file header).
- Hander, per the handoff request for this pass: `handoff/` and `HANDOFF.md`. Not evidenced by an older commit.
- dex-admin work landed from `cursor/add-dex-admin-ba81` into `admin/` and `migrations/0005_change.sql` (PR #11).
- The public Worker on `main` is `wr/` (PR #4). The admin Worker is `admin/` (PR #11). No file says a standing owner for `app/src/web/main.ts`.

Anything finer (who may edit `app/qa` versus `migrations/greenfield` versus `reports/`) is `UNKNOWN (needs confirmation)`. There is no lane document in the repo.

## Access

- 2026-12-02 (George's standing note, relayed by the Ultredex bot at 4:20 PM ET, not independently verified): the Ultredex GitHub account has read and write access to ge0r9b repos (for example ge0r9b/v3 and ge0r9b/v4) and may use it as needed. Stable Ultrevote (the ultrevote GitHub org, the ultrevote@gmail Cloudflare account and the stable Neon project) still needs George's specific ask before any write.
