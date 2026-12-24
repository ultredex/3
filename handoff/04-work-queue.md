# Work queue

As of 2026-12-17, the live prioritized work queue is kept by the Queue bot (Grok Bot agent id b183f1bd-72cf-4374-a8ec-ddf94b620432). Treat that as the source of truth and this section as a snapshot. Relayed by the Ultredex orchestrator on 2026-12-17.

2026-12-17, relayed by Ultredex, not yet confirmed by George: George is undecided on the top nav, choosing between splitting Dex into People, Companies, Government or Institutions, and Places, or keeping a single Dex tab, and is leaning toward a single tab. The nav render work is paused until he decides. All lanes are on the remaining software fixes at full throttle until 9 AM ET on 2026-12-17, then the team goes to a single lane.

Written 2026-11-19 from `handoff/02-spec.md`, `handoff/03-bugs-and-issues.md`, `BUGS.md`, open PRs, and `DESIGN.md` section 11.

Every priority below is **proposed**. Nothing in the repo assigns P0 or P1. The basis is the source named on the line. Per the orchestrator (Ultredex), 2026-11-19: under RULES rule 2, ultredex/ultredex is a dev-pipeline repo, so merges to main go ahead without George, one PR at a time after tests pass. Only the stable site (ultrevote GitHub repos, the ultrevote Cloudflare account, the stable Neon) needs George's permission. Do not deploy from this list. `admin/README.md` still separates an editor write from a public release.

## Proposed now

1. **Do not deploy `main` over the live Workers.** Basis: on 2026-11-19 both https://ultredex.ultredex.workers.dev/ and https://v1.ultredex.workers.dev/ returned HTML marked `<!-- dex145 -->` for dataset `udx046`. `main` at `e9cc3bc` serves `udx045` via `/app.js` with the Boundaries button inside `#rail`. `deploy/prepare-worker-assets.sh` copies `app/public/app.js` onto whatever stage it is pointed at. A deploy from this tree would not be a no-op against that HTML. Proposed P0 because the live page and the git page are different trees.

2. **Land the dex145 sources in git before editing the UI on `main`.** Basis: the Ultredex orchestrator on 2026-11-19 said the source is Drive file `ultredex-dex145-source.zip` (id `17CfWYGquUPxt-MOE3R6iG90uX7Ay4kqw`) and is not yet in git, and that the orchestrator is moving it into git next. No `dex145` branch was on the remote when this branch was cut. PR #10 is the dex135 backup. Proposed P0 until that zip is in git, because a UI patch against `main` is still a patch against an older page than the Workers returned. Do not unzip or deploy as part of this documentation branch.

3. **Treat PR #12 and PR #13 as the copies that keep the dex094 insights suffix. Leave PR #7 and PR #9 until someone chooses.** Basis: `git grep udx-ins094 -- app/public/app.js` on 2026-11-19. Present on `cursor/pmtiles-static-chunks-8050` (#12) and `cursor/search-rank-current-8050` (#13). Absent on `cursor/pmtiles-chunk-reads-fe1d` (#7) and `cursor/search-rank-l33-a62f` (#9). Both pairs edit `app/public/app.js`. Merging a pair that drops `/*udx-ins094*/` drops the suffix `main` currently has. Proposed P1. Live HTML already fetches `.r/000000`; whether the deployed script already contains the ranking strings was not checked (the JS file was not downloaded).

4. **Do not merge PR #10 in order to catch the site up.** Basis: PR body says the branch is a secret-free backup of dex131–dex135 and that merging does not change production by itself. The 2026-11-19 GET is dex145, not dex135. Proposed P1 as a "keep, don't use as the new main" decision. Product call is G's.

5. **PR #8 (QA green) needs a proving run this pass did not do.** Basis: PR body. It regenerates `app/qa/baselines/udx064` and changes the Worker. The snapshot and Playwright browsers it names are not established in this checkout. Proposed P1 only after that run, and not as a production fix for dex145.

6. **PR #15 owns `HANDOFF.md`. PR #14 keeps the README fix.** Basis: Ultredex orchestrator, 2026-11-19. This branch did not edit PR #14. If PR #14 still contains its `HANDOFF.md` when it merges, the two indexes will conflict. Proposed P1 for whoever edits PR #14: drop that file there, keep the README change. Not done from this branch. Done on `main`: PR #14 landed as README only (`f0bbe6f`). PR #15's earlier handoff set landed as `f4b4d59`.

7. **Re-read the seven `BUGS.md` rows that are not a clean Fixed.** Basis: the status lines quoted in `handoff/03-bugs-and-issues.md`. UDX-004 and UDX-022 are Accepted. UDX-020 says it can be closed. UDX-033 and UDX-035 still say a gate is pending inside `BUGS.md`, while `app/BUILDS.md` says dex072's gates passed. UDX-040's dex077 chain is "running" in the file as of 2026-11-05 and the cited reject report is not in the repo. Proposed P1 to reconcile the file with the later build log and with the live `.r/000000` fetch. Not proposed as a code change until that read is done.

DB cleanup queue for Fixer, authored by Dater, 2026-11-19: `handoff/09-db-cleanup-queue.md`.

8. **Do not clean the production Neon branch in place.** Basis: `handoff/08-db-findings.md` (read-only pass, 19 Nov 2026). The only branch is `production` / `br-sparkling-river-b445pvqb` (748,446 `dex` rows, 52 `retire` rows in `dex.change`). There is no child branch. The findings say to leave that branch untouched and to do corrections on a new branch or a local copy, only when cleanup is approved. Proposed P1 as the constraint on any later cleanup, not as a write. A merge of that cleanup, if it is a PR to this repo, follows the dev-pipeline rule in `handoff/01-rules.md` (no George approval for `ultredex/ultredex` `main`). Writing the stable Neon still needs George's permission.

## Proposed after the tree matches production

9. **Settle `DESIGN.md` section 11.** Basis: that section's own "Open decisions for G". Item 6 (US territories) is marked decided. The others are still questions in the file: people versus the plan seed, person id scheme, whether FEC filing status counts as results, whether brand store points stay in Postgres, college kind, `us-house` / `us-senate` aliases, city-level CN/JP addresses, fair-use images, topic taxonomy, and the 0.5 GB versus 1 GB budget line. Proposed P2. They are product decisions, not implementation tasks, until G picks.

10. **Data gaps named in `DEX-INVENTORY.md` (28 Oct 2026).** Basis: that file, plus the 19 Nov counts in `handoff/08-db-findings.md` (`dex.org` is 138,745 rows, not the October 137,078). Not loaded in the October inventory: churches, most special districts, tribes, federal agencies, Canada governments, sports teams. Those gaps were not re-counted in the Neon pass. Proposed P2, and only after a fresh count of those specific sets.

11. **Export-layer fixes versus the database.** Basis: `app/FIXES.md` says FIX-001 onward are applied in `tools/export_snapshot.py` and never change the source DB. `BUGS.md` UDX-022 accepts a stale manifest build string on udx045. Proposed P2: the next snapshot export should set its own build id, which is what the UDX-022 acceptance already asks. Do not re-export udx045 just to change the stamp.

12. **Merged remote branches.** Basis: `git diff --stat` was empty for `origin/cursor/add-dex-admin-ba81` against `e9cc3bc` and for `origin/cursor/dex085-unisearch-neon-1777` against `0fbcf26`. Other merged heads were not compared. Proposed P3, and only after the same empty-diff check. Deleting them is a remote write and was not done.

## From the 18 Nov handoff Doc, section 4

Cited from that Doc. "No builds tonight" and the 96.3% usage note are a snapshot from that evening, not a standing halt (`handoff/01-rules.md`).

13. **Confirm live `/snap/udx046/lp/` sidecars.** Basis: the Doc says those store-point files 404'd after the 17 Nov wipe, and dex140 restored 58 `lp/35e4df14` files from an old workers.dev preview. Whether every sidecar is on live was not re-checked that turn, and was not re-checked here. Proposed.
14. **Close five unmatched school-district names without new prefixes, or leave them out.** Basis: the Doc, section 1. Maine Grand Lake Stream Plantation; Michigan Melvindale-Northern Allen Park Schools; New Hampshire White Mountains Regional School District; New Jersey Ramapo Indian Hills Regional High School District; Texas LaPoynor Independent School District. 13,301 of Ultrevote's 13,305 districts were packed. Proposed.
15. **Do not start distance sort. Do not rebuild lost unshipped packs unless G asks. Logos stay held, except Starbucks.** Basis: the Doc, sections 3 and 4. The lost packs (Starbucks 60–96, retail batches, official geo) are described in `handoff/02-spec.md`. These are instructions from that Doc, not a guess.
16. **The public site still does not read Ultredex Neon.** Basis: the Doc says the editor should be the source of truth and the public app should read that database. PR #11 put the admin Worker on `main`. The public app on `main` is still static snapshots (`handoff/02-spec.md`). The live editor was not re-checked in the Doc or here. Proposed as later work, not a write from this branch. Company parent/subsidiary completeness on live was unknown in the Doc after dex138 (903 `org_relation` pairs). Not re-checked here.

## Explicitly not in this queue

- Deploying, publishing, or merging. Not done in this pass.
- Writing to Neon, including `0005` (the PR says it is already applied; this pass did not re-apply it).
- Rewriting `README.md` (that is PR #14's diff, outside the file list for this branch).
