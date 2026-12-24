# Rules

As read 2026-11-19. `main` at the time of the first handoff commits was `e9cc3bc`.

Standing RULES override `REPO-RULES.md`, `HANDOFF.md`, and older docs where they conflict. That sentence is in the RULES Doc itself (below) and was repeated by the Ultredex orchestrator on 2026-11-19.

## Standing RULES

Source: Google Doc `RULES`, id `1sMDFN3SrSaTF85SN3jUv8n7guqwatDydTg4Khy7mW8g`, on the ultrevote@gmail.com Drive (stable, read-only). Link: https://docs.google.com/document/d/1sMDFN3SrSaTF85SN3jUv8n7guqwatDydTg4Khy7mW8g/edit

Copied verbatim from the Drive API export attached for this pass, as read 2026-11-19. The Doc's own header says the rules were set Nov 18, 2026.

> **Team docs (start here):** [TOP-RULES](http://docs/v3/handoff/team/TOP-RULES.md) · [ROLES](http://docs/v3/handoff/team/ROLES.md) · [LESSONS](http://docs/v3/handoff/team/LESSONS.md) · [APP-SPEC](http://docs/v3/handoff/team/APP-SPEC.md) · [TEAM](http://docs/v3/handoff/team/TEAM.md) · [REPLICATE](http://docs/v3/handoff/team/REPLICATE.md) — in `docs/v3/handoff/team/` on `v3/build`; mirrored to the "v3 TEAM DOCS" Drive folder and R2 `v3-backups/team-docs/`.

# RULES

Ultrevote standing rules from the owner (set Nov 18, 2026). They apply to the Full Stack lead and every bot on the team, and override older rules in HANDOFF.md, REPO-RULES.md, and other docs where they conflict.

1. **Never stop to wait for the owner.** Never hold up work over a question. Make the best call and keep going.
2. **The only permission needed from the owner is to write to the stable site** (the ultrevote GitHub repos, the [ultrevote@gmail.com](mailto:ultrevote@gmail.com) Cloudflare account, and the stable Neon). Everything else on the dev pipeline (ge0r9b GitHub, the ge0r9b Cloudflare, the beta Neon) goes ahead without asking. Work constantly, including testing thoroughly for bugs and fixing them on your own.

Scope note (2026-11-19, per the Ultredex orchestrator): the dev pipeline also includes the ultredex GitHub org (github.com/ultredex/ultredex) and its Cloudflare Workers (ultredex, v1, dex-admin).

3. **Status updates every hour.**
4. **Frequent, focused builds. Never bundle.** Each build holds exactly one fix, one type of fix, or one feature tweak or implementation, and it is gated and shipped to live by itself before the next build starts. Never ship a branch tip that carries many merged PRs as one build (the Nov 18 v3.308/v3.309 bundle of 105 commits failed and set the project back). If work has piled up, ship it one PR at a time.

- Build scope (George, 2026-11-19 2:06 PM ET, verbatim): "make a build with a single fix or type of fix, a single tweak applied boardly or specifically exactly wheree it goes, or a feature improvement or addition". In other words, each build holds exactly one of these: one fix or one type of fix, one tweak (applied broadly or at the exact spot), or one feature improvement or addition.

5. **Never store important information on the bot's computer, and never store much there.** Ultrevote is a lightweight web app and database and should not take much space. The bot's computer holds only very temporary files: enough to work with in a couple of hours, never more than can be addressed in an afternoon. Anything important lives in the repo, Drive, R2, or the database.
6. **Don't use too much egress, traffic, or writes**, so we stay inside the free tiers of Cloudflare, Neon, and GitHub. Run tests as efficiently as possible on the bot's computer (temporary files only), and only upload or write changes that are important and already proven by passing tests.
7. **Work nonstop, 24/7, day and night.** Never idle, never wait for the owner, and keep shipping focused builds around the clock. When usage goes above 95%, automatically write complete handoff docs (repo, Drive, and R2) so the next bot can continue with no lost work.

Copies: this file (ge0r9b/v3), the "RULES" Google Doc on the beta (ge0r9b) Drive, and `RULES.md` in the ge0r9b Cloudflare R2 bucket `v3-backups`.

Former rule 8 was removed from the standing RULES on 2026-11-19 and moved to process. See `handoff/06-process.md`. It is not one of the seven rules above.

## Bot computer drive (George, 2026-12-19)

Reinforced by George, relayed by Ultredex on 2026-12-19. This restates RULES rule 5 for the bot drive. It does not change the verbatim RULES text above.

**Bot computer drive = active scratch cache ONLY.** Never store queued work, drafts, QA reports, or anything saved for later on the bot's computer (`/workspace` or `/tmp`), because it gets wiped on every usage reset or restart. Use the drive only while actively running a task right now, and deliver every output immediately to permanent external cloud storage (GitHub `ultredex/ultredex`, Cloudflare R2 `v3-backups`, Neon, or `ultredex@gmail.com` Google Drive), then clean up local temp files.

## Standing operational rules (George, 2026-12-19)

Relayed by Ultredex on 2026-12-19 (`ask-cj7exl`). RULES 1–7 above stay verbatim. These notes do not rewrite that quoted text.

1. **Two identical synced copies of the handoff docs.** Copy 1 is `ultredex/ultredex` (`HANDOFF.md` and `handoff/`). Copy 2 is an exact matching copy in the `ultredex@gmail.com` Google Drive folder `1_VvbOY-Ip8HyDHCTYhAu5BF9199-ggfJ` (`handoff/` subfolder). Never write to the `ultrevote` Drive. Both copies must include the most current Ultredex app specs and standing working rules.
2. **Bot computer drive = active scratch cache ONLY.** The section above, from PR #342, stays in force.
3. **Render-first UI approval.** Every UI change must be rendered by Render for George's direct approval before code, PR, merge, or deploy. Source: `handoff/PIPELINE.md`.
4. **Single trunk.** One `main` trunk. Short-lived per-PR branches, deleted on squash-merge. No long-lived channel branches. Channel hosts are the Workers `dex4a`, `dex4b`, and `dex4c`, not git branches. Source: `handoff/PIPELINE.md`.
5. **One focused fix, tweak, or feature per build.** This is RULES rule 4. Never bundle.
6. **No prod Neon or stable Ultrevote writes without George's direct OK.** Do not write production Neon project `cold-union-25061003`, or stable Ultrevote, without George's direct OK. This 2026-12-19 standing rule supersedes any earlier 2026-11-19 note that treated a prod Neon write as allowed without that OK. It does not change the rule that merges to `ultredex/ultredex` `main` go ahead after tests pass. Never touch Ultrevote Neon `summer-sunset-23406707`.
7. **Free tiers only.** Stay inside the free tiers of Cloudflare, Neon, and GitHub. This is RULES rule 6.

The same ultrevote Drive also holds template docs named TOP-RULES, ROLES, LESSONS, TEAM, APP-SPEC, and REPLICATE. Their contents were not read for this pass.

## Channel captains handle promotions, merges, and deployments (George, 2026-12-24)

Standing rule. George asked at 3:19 PM ET on Thu Dec 24, 2026, in Captain Dex's chat: "you don't need to create a bot for that?   put this updated way of doing things in the handoff so that the admiralty sees it and it can be practiced by the other captains in the fleet too"

George's words leading to it, same chat:

- 3:18 PM ET: "is it best that you as captain of this account of bot team working on dex do the promotions and merges and deployments yourself or would it be best to delegate that a a designated bot so that i can interface directly with you more"
- 3:18 PM ET: "to whatever the top level issues are."
- 3:18 PM ET: "so i can interface with you for whatever the top level issues are"
- 2:46 PM ET: "Should be an automated process based on how well the alpha and beta versions are doing to promote to the next one you know that, whether they passed their test, it’s an automatic process"

The practice, as Captain Dex stated it when assigning this note:

- Captain Dex delegates promotions, merges, and deployments to the existing designated channel captains. dexA handles dex4a, dexB handles dex4b, and dexC handles dex4c. Those bots run the cloud agents. No new bot is needed.
- Captain Dex stays free so George can interface directly with the captain on the top-level issues.
- Promotion from dex4a to dex4b, and from dex4b to dex4c, is automatic based on how well the alpha and beta versions are doing and whether they passed their tests. Do not wait for George to ask for a promotion.

The channel-captain names dexA, dexB, and dexC are Captain Dex's wording, not a sentence George typed. This note does not change the rule that production Neon and stable Ultrevote writes need George's direct OK, and it does not authorize a deploy by itself.

## Repo rules (superseded)

`REPO-RULES.md` in the private repository `github.com/ge0r9b/v3` is superseded. Standing RULES override it where they conflict. This checkout still cannot read that file (`gh api repos/ge0r9b/v3/contents/REPO-RULES.md` returned HTTP 404 on 2026-11-19). Do not treat any earlier paraphrase of it as current.

## This repository, from the orchestrator

Per the orchestrator (Ultredex), 2026-11-19: under RULES rule 2, ultredex/ultredex is a dev-pipeline repo, so merges to main go ahead without George, one PR at a time after tests pass. Only the stable site (ultrevote GitHub repos, the ultrevote Cloudflare account, the stable Neon) needs George's permission.

That resolves the earlier open question. `ultredex/ultredex` is not one of the "ultrevote GitHub repos" in rule 2. Source: the Ultredex orchestrator, 2026-11-19. There is still no `CODEOWNERS` file in this tree. That file is not what gates merges to `main`.

PR #15 owns root `HANDOFF.md`. The orchestrator said PR #14 will keep only its README fixes. This branch did not edit PR #14.

## Ultredex rules in the 18 Nov handoff Doc

Source: Google Doc id `1AaFSofUjm-7Y62ZNUpV36oR0LfD3oLgXrRpoB43Foy0`, section 3. Standing RULES 1–7 override this section where they conflict.

**Never touch Ultrevote Neon `summer-sunset-23406707`.** Keep Ultredex Neon, GitHub, Cloudflare, and Drive separate from Ultrevote. Do not use Ultrevote's Cloudflare account for Ultredex deploys. This ban does not conflict with RULES rule 2. Rule 2 lets dev-pipeline work proceed. It does not authorize that Ultrevote project.

Also from section 3, and not in conflict with RULES:

- Never call Ultredex stable.
- A live ship waits until Playwright WebKit and Chromium have passed, including iPhone 13 and Mac Safari desktop. The Doc says Chromium-only QA missed oval boundary buttons in dex134.
- Ping Success on every live build with the build number, live URL, date, and what changed. The Success id in section 5 is from memory. Fact-check before messaging Status. Do not message those bots unless G asks.
- Match the Ultrevote UI. For every company the Dex filter is industry/category, then parent, then brand/subsidiary, then brand or location name. An internal level such as "Starbucks US" may stay in the data and stays hidden in the UI. Icons and names in the scrollable list line up. The boundary button shows only in map view, never in list view. No row numbers in search results. State rows use state icons, never a US flag fallback.
- Do not build distance sort yet. Logos stay held, except Starbucks.
- The Doc wants the private Dex editor to be the source of truth, and the public app to read the same Ultredex Neon database. As of that evening the public app was not known to do that.
- Never put passwords, tokens, or card data in chat, code, or commits. G sets secrets.
- The box is temporary. It was wiped around 10:47 AM America/New_York on 17 Nov 2026. Do not keep the only copy of important data there. After the wipe, G said to forget the lost unshipped packs and focus on features and the interface.

Where section 3 conflicts with standing RULES, RULES wins:

- Section 3 says do what G says and do not delay, reorder, or wait. RULES rule 1 wins: do not stop for a question; make the best call and keep going. RULES rule 4 still requires one focused build, shipped before the next starts.
- Section 3 says work 24/7 when usage allows. RULES rules 6 and 7 are the standing rule: stay inside free tiers, and above 95% usage write a complete handoff and keep shipping focused builds. The Doc's "about 96.3%" weekly usage, the remembered reset of Tuesday 24 Nov 2026 at 10:35 AM America/New_York, and "no builds tonight" are a snapshot from the evening of 18 Nov 2026. They were not re-measured later.
- Section 3 says write Ultredex Neon only after data is final and tested. RULES rule 6 already requires tests before a write. RULES rule 2 wins on permission for this repo's dev pipeline. It does not lift the ban on `summer-sunset-23406707`.

## Rules found in this repository

These are what the files say. Where they conflict with the standing RULES above, the RULES win.

No `CONTRIBUTING` file, no `AGENTS.md`, and no `.github/` workflows were in the tree on `main` at `e9cc3bc`.

### Product scope

`README.md`: Ultredex is a directory and map of institutions, organizations, and people. It mirrors Ultrevote's UI style, with no votes, seating charts, analytics, or charts.

`DESIGN.md` (draft v0.1, 28 Oct 2026 ET), section 0, attributed to G: no votes, no results, no seating charts, no analytics, no charts. A profile is listing info plus one map of the entity's points and areas.

### Database principles

`DESIGN.md` section 1. The header of that file still says nothing has been created on Neon or Cloudflare. Later files disagree with that sentence. See `handoff/07-lessons.md` and `handoff/08-db-findings.md`. The six principles, shortened from that section:

1. Public IDs are forever. Renames and merges go to `dex.redirect`.
2. Internal keys are int4 (`nid`, `pid`, `unit_id`, `loc_id`). Text IDs appear once per table.
3. Country is mandatory and lowercase ISO 3166-1 on every org, unit, and point (`zz` = not yet sourced). US territories (PR, GU, VI, AS, MP, UM) are country `us` with admin1 `us-pr`, `us-gu`, `us-vi`, `us-as`, `us-mp`, `us-um` (G, 29 Oct 2026).
4. Every row has a `source_id`. Every change is dated. Nothing is deleted: rows are retracted or closed (`valid_to`).
5. Store once, derive the rest.
6. Snapshots, not live SQL. Neon is the authoring store. The app reads static hashed snapshots.

`DESIGN.md` section 11 is a list of open decisions for G. They are not settled in that file, except item 6 (US territories), which is marked decided on 29 Oct 2026.

### Editor and secrets

`admin/README.md`:

- Only G should sign in.
- The public Workers `ultredex` and `v3` are not part of the admin app and must not be changed by a deploy from `admin/`.
- Secrets `ADMIN_PASSWORD`, `SESSION_SECRET`, and `DATABASE_URL` are set on the Worker, never committed. Do not commit `.dev.vars`.
- The editor writes Neon only. It does not rebuild or deploy the public site.
- `migrations/0005_change.sql` is for the Ultredex Neon project only. The file names project `cold-union-25061003`.

### Local server ports in code

`app/src/server.ts` binds `127.0.0.1` and throws unless the port is in 8890–8922. The default when `PORT` is unset is 8892. `app/package.json` scripts `mockup` and `start` set `PORT=8890`.

`app/MOCKUP.md` still says the server refuses ports outside 8890–8899. That sentence does not match `server.ts`.

`app/qa/run-all.sh` defaults the port to 8901, which `server.ts` allows. The standing RULES Doc, as read 2026-11-19, does not name a test-port range.

### Migrations

`migrations/greenfield/README.md`: do not apply `migrations/0001_init.sql` through `0004_postal.sql` on an empty database. They expect PostGIS, a filled `static_pack`, and license rows that `0001` does not seed. That README says nothing in `migrations/greenfield/` was run against Neon.

`migrations/0004_postal.sql` header: local first; Neon only when G says the data is final.

`migrations/0005_change.sql` header: apply to Ultredex Neon only (project `cold-union-25061003`).

### Deploy

`deploy/deploy.sh` header: do not use that Pages script for the live Worker host. Stage with `deploy/prepare-worker-assets.sh` and deploy from `wr/` with `npx wrangler deploy`. `prepare-worker-assets.sh` itself does not deploy and does not talk to Cloudflare.

`admin/package.json` has a `deploy` script (`npm run build && wrangler deploy`). `admin/README.md` says not to target the `ultredex` or `v3` Workers.
