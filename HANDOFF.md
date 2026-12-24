# Ultredex handoff

Last updated: 2026-12-24.

Current `main` tip is `a8ce9f3c` (PR #425). The latest product build is dex339 at `a8ce9f3c` (PR #425, "Post embed Directory #dq text to the parent (dex339)", merged 2026-12-24 3:12 AM ET). `app/public/index.html` is marked `<!-- dex339 -->` (7,041 bytes) and names `/app.dex339.f1d653393637a4844c20a31f5d983daa.js`. That hashed file is not in this checkout. `app/public/app.js` is 460,022 bytes. The page still preloads dataset `udx046`. PR #425 posts embed Directory `#dq` text to the parent. `data/sld` on that merge contains only `v4-sld-lines.json`. PR #425 is merged and not deployed. Live channels were last reported as dex4a dex325, dex4b/dex4c dex316, and production dex300. Open PR #424, the 2008-2015 state legislative lines import, is still open at `8aca8f15`, is now dirty against main, still uses dex339, and must move to dex340 and rebase before it can merge. PR #421 (`81156170`, merged 2026-12-23 9:34 PM ET) drew past-year state legislative plans for the selected year and Captain Dex said it is not deployed (relayed by Captain Dex). PR #418 (`d26c6ecd`, merged 2026-12-23 9:08 PM ET) imported shared past-year state legislative lines and Captain Dex said it is not deployed (relayed by Captain Dex). On 2026-12-20 the `ge0r9b` account merged PR #382 (`d2f9bd40`, dex325, seats the embedded Directory `#barBottom` United States bar on the iframe floor) and PR #383 (`9f6ed79e`, aligns embedded Directory top rows with the v4 Vote tab).

The `dex316` milestone is `main` `c448684a8dfd391fbd0fa33c2fc2b4c79fbfcfb0` (PR #367). PRs #360 through #367 are on `main` before it. Live QA counts and channel-Worker parity numbers for that milestone were relayed by Captain Dex on 2026-12-19 and are recorded in `handoff/02-spec.md` as relayed, not re-measured here. Later merges through #425 are also on `main`.

The orchestrator formerly called Ultredex is now addressed as Captain Dex, under the Admiralty account (relayed by Captain Dex, 2026-12-19). No Admiral handoff file is in this repo. See `handoff/05-team.md`.

`migrations/` on this commit also contains `0038_church_jurisdictions_seed.sql`, `0039_ipeds_college_websites.sql`, and `0041_district_nces_leaid.sql`. `0040` is not in the directory. Whether those files are applied on production Neon is `UNKNOWN (needs confirmation)`. This pass did not query Neon. The live prioritized work queue is kept by the Queue bot; `handoff/04-work-queue.md` is a snapshot.

Handoff docs have two copies, per George's 2026-12-19 rule in `handoff/01-rules.md`: this repo (`HANDOFF.md` and `handoff/`), and an exact matching copy in the `ultredex@gmail.com` Google Drive folder `1_VvbOY-Ip8HyDHCTYhAu5BF9199-ggfJ` (`handoff/` subfolder). Never write to the `ultrevote` Drive. This pass did not open Drive.

This index was written against `main` at `e9cc3bc` ("Add dex-admin editor (Worker) and dex.change migration", merged PR #11). Live Worker checks in `handoff/02-spec.md` are GET requests from 2026-11-19. The RULES text is the Google Doc export read the same day. Neon counts are the 19 Nov read-only pass in `handoff/08-db-findings.md`, not a query from this branch. The paragraphs that still describe `e9cc3bc` are that original index, not the Dec 19 tree.

**Never touch Ultrevote Neon `summer-sunset-23406707`.** Ultredex Neon is `cold-union-25061003` only.

By the time PR #15 was merged, `main` had already moved. PR #16 (`b7cb8f3`) put the dex145 / udx046 frontend in git. PR #14 (`f0bbe6f`) merged the README only; its `HANDOFF.md` was not merged. Sections that say the dex145 source is not in git, or that `app/public` is the dex094 / udx045 bundle, describe the tree this was written against. `/api/health` on the live Workers was still `udx.092` / `udx045` at those GETs. The prose was not re-audited against the dex145 app files.

Pull request: https://github.com/ultredex/ultredex/pull/15 (`docs/handoff` → `main`), merged as `f4b4d59`. The Ultredex orchestrator said this PR owns root `HANDOFF.md`. PR #14 kept its README fixes. This branch did not edit PR #14.

| File | What it is |
|---|---|
| `handoff/01-rules.md` | Standing RULES 1–7, verbatim from the Google Doc as read 2026-11-19. `REPO-RULES.md` is superseded. Former rule 8 is not listed; it moved to process. Also records George's 2026-12-19 standing operational rules, including the bot-drive scratch cache and the synced Drive mirror. |
| `handoff/02-spec.md` | What Ultredex is, features on `main`, architecture, Workers, the 19 Nov live GET, and the full 18 Nov handoff Doc (sections 1–5). The current-main section records dex339, with main at `a8ce9f3c` after #425, the dex316 milestone, and the `dex4a` / `dex4b` / `dex4c` channel Workers. |
| `handoff/03-bugs-and-issues.md` | `BUGS.md` status index. Synced again 2026-12-20. `BUGS.md` has no BUG-004 section. The 19 Nov open-PR table is historical. |
| `handoff/04-work-queue.md` | Proposed queue snapshot. The live prioritized work queue is kept by the Queue bot (Grok Bot agent id b183f1bd-72cf-4374-a8ec-ddf94b620432). Every priority is marked proposed and tied to a source. |
| `handoff/05-team.md` | G, Tester, the `ultredex` GitHub user, the 18 Nov teammate list, and the lanes still open. Captain Dex and the Admiralty note is the 2026-12-19 relay. |
| `handoff/06-process.md` | Branch, review, deploy, Neon cleanup, and the tunable beta-slot practice (former RULES rule 8). Per the orchestrator (Ultredex), 2026-11-19: under RULES rule 2, ultredex/ultredex is a dev-pipeline repo, so merges to main go ahead without George, one PR at a time after tests pass. Only the stable site (ultrevote GitHub repos, the ultrevote Cloudflare account, the stable Neon) needs George's permission. |
| `handoff/07-lessons.md` | Dated lessons from commits, `BUGS.md`, build notes, the rules change, and the 19 Nov database read. Each entry cites a source. |
| `handoff/08-db-findings.md` | Summary of the 19 Nov read-only Neon, design, and Drive findings. No connection strings. |
| `handoff/09-db-cleanup-queue.md` | DB cleanup queue for Fixer, authored by Dater, 2026-11-19 |
| `handoff/SIZE.md` | Size ledger, authored by Sizer, 2026-11-19 |
| `handoff/SIZE-archive-2026-11.md` | November 2026 size-ledger entries moved out of `handoff/SIZE.md`. |
| `handoff/10-live-data-findings.md` | live-site data audit on udx046, authored by Dater, 2026-11-19 |
| `handoff/11-l1-missing-pts.md` | L1 report of the 75 `snap/udx046/pts/*.json` packs missing from Workers `ultredex` and `v1`. |
| `handoff/12-fair-use.md` | George's Fair Use logo policy (Dec 2, 2026): verbatim quotes plus policy; overrides trademark disclaimers; `fair-use` license is valid for display. |
| `handoff/PIPELINE.md` | Channel pipeline for `dex4a` / `dex4b` / `dex4c`. Standing operational rules there include the bot-drive scratch-cache rule in `handoff/01-rules.md`. |

Read `handoff/02-spec.md` before changing the UI or deploying. The public Workers and `main` were not the same tree on the day this was written.

## Sharing People, Places, Companies and Groups with other apps

George, Dec 17, 2026, 1:51 AM ET.

People, Places, and Companies are separate tabs in the Ultredex app. Each tab is also its own dataset. Groups is a fourth separable dataset alongside People, Places and Companies. They can be shared or provisioned to other apps all together, or as just one or more of them.

Another app can rename and present them in its own terms. For example, People can serve as "contacts", Places as locations or venues, and Companies as organizations or accounts.

For example, Ultrevote will have a single Directory (or Dex) tab that includes People, Places, Companies, and Groups together.

There will probably also be a sibling app, Ultrephone, which will likewise combine all of them in a single Dex tab, with contact info for People, Places, Companies, and Groups.

This is a product and architecture principle: future APIs and exports should keep People, Places, Companies, and Groups separable, so any one or more of them, or all four, can be provisioned to another app. This is the intended direction and does not describe existing API endpoints.

The bottom nav relabel to People, Companies, Places, Saved is pending George's approval of the renders.

## People in the directory (v4, v5, dex4, dex5)

Superseded by George's correction at 3:45 PM ET, recorded below. The 3:11 PM ET note is kept as written.

George, Dec 24, 2026, 3:11 PM ET, in Fixer's chat. He then wrote: "@Hander put that in the handoff notes for v4 and v5 and dex4 and dex5". Recorded as a note only.

George's words:

> here is how we will handle People in the directory. .... we have ultrevote pointing to dex4.... but we might want to do ultrevote's directory differently than on dex. on dex. let's have the inst directory in the center tab and the people directory in the current directory tab. but for the sake of keeping things together right now, let's keep people OUT of dex4 directory

### Correction (George, Thu Dec 24, 2026, 3:45 PM ET)

George, Dec 24, 2026, 3:45 PM ET, in Captain Dex's chat. At 3:45:43 PM ET he wrote: "mark that down in the drive and repo handoff notes. and, move the handoff notes to the new repos. i will create repos 3 4 and 5 now". Recorded as a note only. No code change. This supersedes the 3:11 PM ET note above, which is kept as written.

George's words:

> companies and public figures so yeah. i change my mind about dex4 not having people. yes it will have all of the candidates for office that we have covered in ultrevote. public figures and elected officials. they will be listed all and filtered effectively by the institutions they belong to. but we will not have a "People" filter yet is what i mean. We will have instead a constituent filter for v5 and dex5, which will filter the various types of attributes that people are constituent to
