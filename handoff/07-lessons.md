# Lessons

Each entry is dated and tied to a source that was read. `git log --all --grep=Revert` on 2026-11-19 returned no commits. Pull-request review threads were not downloaded, so lessons that exist only in review comments are not here. Where the written record is thin, the entry says so.

## 2026-11-19

**Each merged PR that only touched `handoff/SIZE.md` fired Sizer's size check, which produced a new per-build line and another PR, a loop.** Fix: Sizer skips SIZE.md-only PRs, and Hander batches per-build lines into the next regular handoff PR.

**The box was wiped, and the only copy of unshipped packs went with it.** The 18 Nov handoff Doc says the box was wiped around 10:47 AM America/New_York on 17 Nov 2026, including accepted-but-unshipped Starbucks packs 60–96 and official geo packs that had not been copied to Drive that day. Lesson: do not leave the only copy of accepted work on the box. G's instruction in that Doc was to forget the lost packs and work on features and the interface, not to rebuild them unless asked.

**The handoff first recorded "George approves main merges"; the orchestrator corrected it per RULES 2 (dev repo vs stable).** The earlier sentence said George approves merges to `ultredex/ultredex` `main` until a `CODEOWNERS` file exists. Per the orchestrator (Ultredex), 2026-11-19: under RULES rule 2, ultredex/ultredex is a dev-pipeline repo, so merges to main go ahead without George, one PR at a time after tests pass. Only the stable site (ultrevote GitHub repos, the ultrevote Cloudflare account, the stable Neon) needs George's permission. `ultredex/ultredex` is not an ultrevote GitHub repo. Source: the Ultredex orchestrator, the same day. The corrected wording is in `handoff/01-rules.md`, `handoff/05-team.md`, and `handoff/06-process.md`.

**RULES rule 8 ("three beta tests in parallel, always") removed from George's standing RULES; reclassified as a tunable process practice.** Reason: parallel beta slot count should be optimized for gate throughput within free-tier cost rather than fixed at three. Source: George via Ultredex orchestrator. Recorded in `handoff/06-process.md`. The seven remaining rules were copied the same day from the RULES Google Doc (`handoff/01-rules.md`). That Doc does not mention a rule 8.

**The 8 Nov "neondb is empty" line is not the 19 Nov database.** `reports/neon-bootstrap-schema-2026-11-08.md` and `reports/neon-preflight-gap5-2026-11-08.md` describe an empty production database. The orchestrator's 19 Nov read-only pass (`handoff/08-db-findings.md`) counted 748,446 rows in 37 `dex` tables on the only branch, `production` / `br-sparkling-river-b445pvqb`, including 52 `retire` rows in `dex.change`. Lesson: use the later read. Do not apply cleanup SQL to that production branch. There is no child branch.

**dex145's source was not in git.** The orchestrator said it is Drive file `ultredex-dex145-source.zip` (id `17CfWYGquUPxt-MOE3R6iG90uX7Ay4kqw`), and that it is being moved into git next. The 18 Nov handoff Doc records the ship. A 19 Nov GET of both Workers still returned dex145 HTML for `udx046` while `main` preloads `udx045`. Lesson: do not rebuild the live page from `main` until that source is in the repo.

**`passwordsMatch` is unused, and its return expression is true whenever the digests match.** `admin/src/auth.ts` defines it and login calls `checkPassword` instead. The `&&` length check is followed by `|| out === 0`, so a digest match returns true. First noted in PR #14's `HANDOFF.md`; confirmed by reading `admin/src/auth.ts` on 2026-11-19. The rate limit in that file is an in-memory `Map`, so it does not hold across isolates. Lesson: do not describe `passwordsMatch` as the login check.

**`main` and the live Workers are different builds.** GET on 2026-11-19 of both public Worker hosts returned HTML commented `<!-- dex145 -->` for dataset `udx046`, while `/api/health` on the same hosts returned `build` `udx.092 dex092` and `dv` `udx045`. `main` at `e9cc3bc` preloads `udx045` and `app/src/app.ts` still labels the build `udx.089 dex089`. Source: that GET, `app/src/app.ts`, `app/public/current.json`, `deploy/prepare-worker-assets.sh` (comment says the bundle labels itself dex091). Lesson: a health JSON and a build comment are not the page users have. Check the HTML comment and the script URL.

**Rebuilding `app/public/app.js` can drop the insights suffix.** `git grep udx-ins094` on `app/public/app.js` found the marker on `main`, on PR #12, and on PR #13, and did not find it on PR #7 or PR #9. Source: that grep, 2026-11-19. `app/public/app.js` on `main` is a committed bundle with `/*udx-ins094*/` after the esbuild output. A branch that rebundles from `main.ts` and forgets the suffix ships a different file than the one `main` has.

## 2026-11-09

**Workers static assets ignore HTTP Range.** PR #4 (https://github.com/ultredex/ultredex/pull/4), merged as `7d708c8`: assets answer `200` with the whole `.pmtiles` file, the map client only accepts `206`, and county, country, province, and ZIP outlines draw nothing. `wr/worker.mjs` lines 1–13 say the same thing and describe 64 KiB sidecars so the Worker does not read an archive into memory. `deploy/deploy.sh` says not to use the Pages script for that host. Lesson: a header that claims `Accept-Ranges` on a Workers asset is a lie unless the Worker actually sliced the object. The script comment says exactly that.

## 2026-11-05

**Cloudflare error 10034 blocked the workers.dev route after the script upload had already succeeded.** `app/BUILDS.md` rows dex065, dex071, dex072, and dex074: assets and script uploaded, then `/workers/scripts/ultredex/subdomain` failed with "You need to verify your email address to use Workers". dex074 later went live the same day using `ULTREDEX_CF_API_TOKEN` (version `4db4b3b8-de11-42f4-84d9-70939b7da362`). Lesson: "Uploaded ultredex" in a Wrangler log is not the same as a live URL. The 2026-11-19 GET shows the hosts have moved on to dex145, so the dex074 version id is not the current deploy.

**A faster tile preload was rejected for LCP.** `BUGS.md` UDX-040: dex075 verdict REJECT because LCP rose 60 ms over a +50 ms cap, even though tiles were 1,098 ms faster. The cited report `reports/dex075-reject-2026-11-05.md` is not in the repo. The retry (dex077) is "running" in that file and was not updated afterward. Lesson: a tile win that misses the LCP cap was not staged. The file does not say what the cap's owner was beyond the numbers in the status line.

## 2026-11-04 and 2026-11-03

**`BUGS.md` status lines lag the build log.** UDX-035 still says dex072's gate is pending. `app/BUILDS.md` says that gate passed and the deploy then hit error 10034. UDX-027 contains an older "Status: Open" sentence and a later note (udx146, 2026-11-05) that says not to reopen the bug from that sentence. Lesson: use the latest dated paragraph in the section, and check `BUILDS.md` before treating "pending" as current. The chain logs themselves are not in git, so the pass/fail is only as strong as those two files.

## 2026-10-29

**A search fix that refuses to leave the picked state hid in-state typos.** `BUGS.md` UDX-007 was fixed in udx.016 by never letting Enter jump outside the picked state. UDX-011, filed against that build, says fuzzy hits were all labeled "similar", so the menu showed "No match in Pennsylvania" above Montgomery County, Pennsylvania, and Enter did nothing. Fixed later in udx.021. Lesson: the guard and the ranking tier have to agree, or the guard eats the match it was meant to protect.

**Letting the type chip shrink first truncated short labels.** `BUGS.md` UDX-003 (fixed udx.012) kept a 140 px search field by shrinking the chip. UDX-008, on that build, shows "C…" for County while the search input still had room. Fixed in udx.014 by giving the field `flex: 1 1 0` so the chip shrinks only after the field is at its floor. Lesson: the minimum on the field and the minimum on the chip need an order, and the order has to be tested at 320 px with a short label.

**Brand country was one store's country.** `BUGS.md` UDX-013: Starbucks showed United Arab Emirates because `dex.org.country` for a brand without `hq_in` was the first-loaded store. Fixed in udx.025 by using the brand's own HQ, else a parent company's HQ, else blank. Lesson: do not display a country the exporter filled from an arbitrary child row. `DESIGN.md` section 9 records the same class of fill (country inferred from a point) as a load-time decision.

## 2026-10-28

**Geo names were valid UTF-8 that had already been decoded as Latin-1.** `BUGS.md` UDX-009 and `app/BUILDS.md` udx.015: files such as county indexes already contained "DoÃ±a". The export repaired strings that round-trip through Latin-1, and did not edit Geo's source files. Lesson: mojibake can be in the input, not in the reader. `tools/check_mojibake.py` is the check the build note names.

**`DESIGN.md`'s status line went stale.** The file still opens with "Nothing has been created on Neon or Cloudflare" (draft v0.1, 28 Oct 2026). `admin/README.md`, `migrations/0005_change.sql`, and PR #11 describe a Neon project and an applied audit table. `app/BUILDS.md` describes a live Worker on 5 Nov 2026. Lesson: the top status sentence of `DESIGN.md` is not the current infra description. Use `handoff/02-spec.md` and the wrangler files for hosts, and treat `DESIGN.md` as the schema draft plus the open decisions in section 11.

## Thin spots

- No reverted commits in the fetched history, so there is no revert message to learn from.
- PR review discussions were not read. If a decision lives only in a review thread, it is missing here.
- `reports/` has many one-day audits (postal, ADM1, schools, the November Neon drafts). They were not each turned into a lesson. The ones that change a process are the Neon "local only, do not write" headers and the preflight script, which `handoff/06-process.md` already points at.
- The standing RULES text for rules 1–7 is now the Doc export in `handoff/01-rules.md`. `REPO-RULES.md` is superseded and was still unreadable (HTTP 404).
- The 18 Nov Ultredex handoff Doc is now the full export (sections 1–5). An earlier cut-off copy is not a source. Where section 3 disagrees with standing RULES, RULES wins (`handoff/01-rules.md`). The Doc's 96.3% usage note is a snapshot from that evening.
