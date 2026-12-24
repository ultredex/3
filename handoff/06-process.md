# Process

Checked 2026-11-19 against `main` at `e9cc3bc`, the wrangler configs, `package.json` scripts, and the absence of `.github/` workflows. Deploy commands below are documentation of what the scripts do. This pass did not run them.

2026-12-19: `.github/workflows/admin.yml` is in the tree. It runs on pull requests and on pushes to `main` when `admin/**`, `migrations/0012_org_browse.sql`, or that workflow file changes. The job checks out the repo, sets up Node 22, then runs `npm ci`, `npm run typecheck`, and `npm test` in `admin/`. The 2026-11-19 sentence below that says there is no CI configuration is the earlier read, not the current tree. This pass did not re-read workflow run results.

## Branching

2026-12-19, from `handoff/PIPELINE.md`: one `main` trunk. Short-lived per-PR branches, deleted on squash-merge. No long-lived channel branches. Channel hosts are the Workers `dex4a`, `dex4b`, and `dex4c`, not git branches.

- `main` is the branch PRs use as base. Merged PRs #1 through #6 and #11 used base `main`.
- Cloud-agent branches in the remote list use `cursor/<short-topic>-<4 hex>` (`handoff/05-team.md`). Exceptions already on the remote: `dex089-global-search`, `dex135-live`, and this documentation branch `docs/handoff`.
- `ge0r9b/v3` `REPO-RULES.md` is superseded by the standing RULES in `handoff/01-rules.md`. Do not apply an older paraphrase of that file as the current rule set.
- This documentation branch was cut from `main` at `e9cc3bc`. The orchestrator limited it to `handoff/` and `HANDOFF.md`, with small commits and `git pull --rebase` before push, and with no merge, no deploy, and no Neon writes. Those limits are the scope of this PR, not a substitute for the standing RULES.
- Per the orchestrator (Ultredex), 2026-11-19: under RULES rule 2, ultredex/ultredex is a dev-pipeline repo, so merges to main go ahead without George, one PR at a time after tests pass. Only the stable site (ultrevote GitHub repos, the ultrevote Cloudflare account, the stable Neon) needs George's permission. `ultredex/ultredex` is not an ultrevote GitHub repo. Source: that orchestrator note. See `handoff/01-rules.md`.

## Pull requests

- Open a PR to `main`. Per the orchestrator (Ultredex), 2026-11-19: under RULES rule 2, ultredex/ultredex is a dev-pipeline repo, so merges to main go ahead without George, one PR at a time after tests pass. Only the stable site (ultrevote GitHub repos, the ultrevote Cloudflare account, the stable Neon) needs George's permission. `admin/README.md` says a public release is a separate step from an admin edit. This documentation PR was not merged.
- 2026-11-19 read: there was no CI configuration in the repo. `find` of `*.yml` under the checkout, ignoring `.git`, returned nothing. That read is superseded by `.github/workflows/admin.yml` (see the 2026-12-19 note at the top). "After tests pass" in the orchestrator note is still the local QA the scripts define, plus that admin workflow where it runs.
- Open PRs as of the 2026-12-19 list in `handoff/03-bugs-and-issues.md` are not the seven PRs named in the next bullets. Those bullets are the 2026-11-19 snapshot.
- Review comments were not downloaded for this pass.
- Open PRs as of the 2026-11-19 sync in `handoff/03-bugs-and-issues.md` were #7, #8, #9, #10, #12, #13, and #14. All were authored by GitHub user `ultredex` and had no assignee.
- PR #7 and PR #12 both change PMTiles chunk reads. PR #9 and PR #13 both change search ranking. PR #12 and PR #13 keep the `/*udx-ins094*/` suffix in `app/public/app.js`; PR #7 and PR #9 do not (`git grep` on 2026-11-19). Merging both copies of either change will conflict on `app/public/app.js`.
- The orchestrator said PR #15 owns root `HANDOFF.md` and PR #14 will keep only its README fixes. This branch did not change PR #14. If both `HANDOFF.md` copies remain, they conflict.

## Merge queue (snapshot, not a rule)

Reported by the Ultredex orchestrator on 2026-11-19. This is a snapshot of work in flight, not a standing rule. A separate cloud agent (`bc-6c15c498`) is merging holdovers in this order:

1. dex145 into git
2. PR #14
3. PR #15
4. `/api/health`
5. PRs #12 and #13
6. a 7-branch cleanup

`main` is expected to move before this branch lands, because dex145 and PR #14 are ahead of it in that list. Re-read the queue before treating it as current. As of the later `main` tip `f4b4d59`, steps 1 and 2 had landed (PR #16 `b7cb8f3`, PR #14 `f0bbe6f`) and the earlier handoff set had landed as PR #15 (`f4b4d59`). This follow-up is the Doc sections that were missing from that merge.

## Local test and beta slots

`app/src/server.ts` accepts ports 8890–8922 and binds `127.0.0.1`. `app/package.json` uses `PORT=8890` for `mockup` and `start`. `app/qa/run-all.sh` defaults to port 8901. The standing RULES Doc, as read 2026-11-19, does not name a port range.

QA entry points that exist in the tree:

- `app/package.json` script `qa` runs `app/qa/qa.mjs` with `PLAYWRIGHT_BROWSERS_PATH=/workspace/ms-playwright`.
- `app/qa/run-all.sh <build-tag> [port]` runs `bugs.mjs` for Chromium and WebKit at several widths, then perf unless `UDX_PERF=0`.
- `app/qa/package.json` depends on `playwright` `^1.56.1`.
- Budgets file: `app/qa/perf-budgets.json`. Narrative: `app/PERF.md`.

The snapshot those tests load is not committed. A run against this checkout's `app/public` does not have `snap/udx045`.

**Parallel beta test slots: tunable practice, not a rule.** The number of parallel beta slots is subject to optimization, chosen for gate throughput within free-tier cost. (Was formerly RULES rule 8, "three beta tests in parallel, always"; removed Nov 19, 2026.)

`app/BUILDS.md` is the log of how builds were actually paired with ports (8890 and up into the 8922 window, plus later notes on 8900). Those historical ports are evidence of past runs, not a requirement to reuse a busy port.

## Deploy and publish

2026-12-19 gates, from `handoff/PIPELINE.md` and `handoff/01-rules.md`:

- **Render-first UI approval.** Every UI change must be rendered by Render for George's direct approval before code, PR, merge, or deploy.
- Channel deploy: stage with `deploy/prepare-worker-assets.sh`, then from `wr/` deploy with that channel's config, for example `npx wrangler deploy --config wrangler.dex4a.toml`. The channel configs are `wr/wrangler.dex4a.toml`, `wr/wrangler.dex4b.toml`, and `wr/wrangler.dex4c.toml`. A bare `npx wrangler deploy` from `wr/` still targets the existing `ultredex` Worker via `wr/wrangler.jsonc`. Do not live-deploy `dex4a`, `dex4b`, or `dex4c` until George finishes the Cloudflare account switch named in `handoff/PIPELINE.md`.
- Do not write production Neon `cold-union-25061003`, or stable Ultrevote, without George's direct OK. This 2026-12-19 rule supersedes any earlier 2026-11-19 note for prod Neon writes. Never touch Ultrevote Neon `summer-sunset-23406707`.

Two public hosts are named. Only one has a wrangler config in this repo.

1. **Worker `ultredex`.** `wr/wrangler.jsonc`. Static assets from `../deploy/stage` (gitignored). The Worker script `wr/worker.mjs` runs first only for `/snap/*.pmtiles` and answers one byte range with 206 by reading 64 KiB sidecars. `deploy/prepare-worker-assets.sh <stage-dir>` prepares a stage and does not deploy. The next command it prints is `npx wrangler deploy` from `wr/`. `deploy/check-pmtiles-range.mjs` is the range gate. It does not deploy.
2. **Worker `v3`.** Named in `admin/README.md`. This Worker was named `v1` when it was confirmed responding on 2026-11-19 (`handoff/02-spec.md`). The 18 Nov handoff Doc records a ship of `v1` v37 (version id `b2220222-17cf-4202-8f05-3895de2161c5`) from a box file, not from a wrangler config in git. No `wrangler.jsonc` in the repo has `"name": "v3"`. Where that Worker is configured is still `UNKNOWN (needs confirmation)`.
3. **Pages script.** `deploy/deploy.sh <app-dir> <label>` stages files and runs `npx wrangler pages deploy` to project `ultredex`. The script header says not to use it for the Worker host, because Pages honors `Range` and the live host is the Worker, whose static assets do not. It unsets `CLOUDFLARE_API_TOKEN` and sets `CLOUDFLARE_ACCOUNT_ID` to the account id also stored in `admin/wrangler.jsonc`.
4. **Worker `dex-admin`.** `admin/package.json` script `deploy` is `npm run build && wrangler deploy`. `admin/README.md`: run it only after secrets exist, use `--keep` so existing secret bindings stay, and do not target `ultredex` or `v3`. Publishing the public site after an edit is a separate snapshot build and a separate Worker deploy. The editor does not do either.

`app/BUILDS.md` records several deploys blocked by Cloudflare error 10034 ("You need to verify your email address to use Workers") until dex074 went live on 2026-11-05 with `CLOUDFLARE_API_TOKEN` set from `ULTREDEX_CF_API_TOKEN`. That is history, not a reason to deploy from this branch.

The 18 Nov handoff Doc, from memory and not re-verified that turn, describes the same shape of deploy: `npx wrangler deploy` from `/workspace/ultredex/wr`, with `CLOUDFLARE_API_TOKEN` set from `ULTREDEX_CF_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` set. It says OAuth hits error 10034. The token-bearing command line is not copied. Rollback version ids are in `handoff/02-spec.md`. The exact rollback command was not in the dex145 folder. Do not invent one. Before a live ship that Doc requires WebKit, Chromium, iPhone 13, and Mac Safari desktop already passed, then a ping to Success. Its "about 96.3%" weekly-usage figure is a snapshot from the evening of 18 Nov 2026, not the current cap. Do not use Ultrevote's Cloudflare account for an Ultredex deploy.

`app/src/worker.ts` is not the configured public Worker. `wr/worker.mjs` is.

Do not run `wrangler deploy` or `wrangler pages deploy` from this documentation branch.

## Database cleanup

**Never touch Ultrevote Neon `summer-sunset-23406707`.** Ultredex Neon is project `cold-union-25061003` only. Source: the 18 Nov handoff Doc, sections 2 and 3. That ban is not lifted by RULES rule 2. As of 2026-12-19, a write to production Neon `cold-union-25061003` also needs George's direct OK (`handoff/01-rules.md`).

Authoring data for Ultredex is its own Neon project. The public site on `main` reads snapshots (`DESIGN.md` principle 6, `app/src/web/main.ts`). The Doc wants the public app to read the same database the editor writes, and says that was not known to be true on the evening of 18 Nov 2026.

What the repo says about writes:

- `migrations/greenfield/README.md`: do not apply `0001` through `0004` on an empty database. Nothing in that directory was run against Neon. The data load it describes is a later restore from a local dump. Run `preflight/neon-preflight-2026-11-08.sql` before a restore and `preflight/postflight-hash.sql` after, and diff against `final/manifest-final-2026-11-09.tsv`.
- `migrations/0004_postal.sql`: local first; Neon only when G says the data is final.
- `migrations/0005_change.sql`: Ultredex Neon project `cold-union-25061003` only. PR #11 says this file is already applied. This pass did not re-check.
- `admin/README.md`: the editor writes the branch named there (`br-sparkling-river-b445pvqb`) and does not publish. Retire means `valid_to` or `org_location.retracted`, not a hard delete. The Worker does not run DDL.
- `tools/build_main.sh`: local Postgres on `/tmp` port 5544 only. It refuses database names `ultredex_t2`, `v3src`, and `ultredex`.
- `tools/apply_corrections.sql` is what `build_main.sh` applies locally. `DESIGN.md` section 13 says a row applies only if the database still has the old value, and low-confidence rows are not applied.

`handoff/08-db-findings.md` is a 19 Nov 2026 read-only pass. It found that `br-sparkling-river-b445pvqb` is the only branch, named `production`, and that `admin/README.md` already points the editor at it. There is no child branch. The findings say not to run correction scripts against that production branch. A cleanup write, if one is approved later, is a new Neon branch or a local copy, after the preflight script. This documentation pass did not open a database connection.

Standing RULES rule 6 says not to use too much egress, traffic, or writes, and to upload only changes that tests have already proved. Rule 2 names "the stable Neon" as a write that needs the owner. The findings treat this project's production branch as the one not to edit in place.

## Snapshot publish, after a reviewed database

The order the scripts implement, not a new policy:

1. Export from the local database (`app/package.json` `build:data` → `tools/export_snapshot.py`, then `tools/precompress.mjs`).
2. Build the shell (`build:web` / `build`).
3. Point `deploy/prepare-worker-assets.sh` at a stage that already has the snapshot and the `.pmtiles` files. It refuses a stage with no `.pmtiles`, and it does not replace `index.html`.
4. Run `deploy/check-pmtiles-range.mjs` against a local `wrangler dev` or a chosen URL.
5. Deploy the public Worker only with approval. `dex-admin` stays a separate deploy.

`BUGS.md` UDX-022: the udx045 manifest keeps a build stamp of `udx.009` on purpose. The next new snapshot is what should carry its own build id.
