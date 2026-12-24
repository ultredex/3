# Ultredex pipeline

Who builds, checks, and ships `ultredex/ultredex`. This file mirrors the `ge0r9b/v4` channel pipeline (`v4a` → `v4b` → `v4c`) onto Ultredex Workers `dex4a` → `dex4b` → `dex4c`. Ultredex has no designated stable site yet; only Ultrevote is stable. This file does not authorize a deploy.

The Cloudflare account switch for these channel Workers is currently pending with George. Do not live-deploy `dex4a`, `dex4b`, or `dex4c` until that switch is done. This PR stands up the configs and these rules only.

## Single trunk

- One `main` trunk.
- Short-lived per-PR branches, deleted on squash-merge.
- Zero long-lived channel branches. Channel hosts are Workers, not git branches.

## Starting baseline (George)

George's exact starting baseline for the three channel Workers:

- **`dex4c` (Clean RC — `dexC`):** Starts from the version currently deployed and running on Ultrevote (`dex288`, currently live on `ultredex-v4a.ge0r9b.workers.dev` / Ultrevote) for cleaning up and hardening.
- **`dex4b` (Beta/base — `dexB`):** Also starts from that same currently deployed Ultrevote baseline version (`dex288`).
- **`dex4a` (Alpha — `dexA`):** Anything new introduced from `main` / the queue (currently starting clean/empty for new queue work not yet started, plus post-baseline builds once promoted).

`dex4b` and `dex4c` share the `dex288` Ultrevote baseline. `dex4a` is the alpha lane for new `main` / queue work. Promotion stays byte-identical from clean `main` SHAs, on the single `main` trunk, using the per-channel Wrangler configs.

## Channels

Cloudflare Workers with Static Assets. Promotion order:

`dex4a` (alpha, active integration) → `dex4b` (beta / base version) → `dex4c` (clean release candidate).

Ultredex has **no designated stable site yet**. Only Ultrevote is stable. `dex4c` serves as the clean RC channel until George decides a build is complete enough to designate or archive as Ultredex stable. Only George can make that designation.

| Host | Role | Starting baseline | Config | Owner |
|---|---|---|---|---|
| https://dex4a.ultredex.workers.dev | Alpha. Active integration. New `main` / queue work. | Clean/empty for new queue work not yet started, plus post-baseline builds once promoted. | `wr/wrangler.dex4a.toml`. Worker name `dex4a`. | `dexA` |
| https://dex4b.ultredex.workers.dev | Beta. **Base version.** The verified foundation each cycle builds from. | Same currently deployed Ultrevote baseline (`dex288`). | `wr/wrangler.dex4b.toml`. Worker name `dex4b`. | `dexB` |
| https://dex4c.ultredex.workers.dev | Clean RC. Ultredex has no designated stable site yet; `dex4c` stays the clean RC until George designates or archives a build as Ultredex stable. Cleaning up and hardening. | Currently deployed Ultrevote version (`dex288`, live on `ultredex-v4a.ge0r9b.workers.dev` / Ultrevote). | `wr/wrangler.dex4c.toml`. Worker name `dex4c`. | `dexC` |

`wr/wrangler.jsonc` stays the existing `ultredex` Worker config (`https://ultredex.ultredex.workers.dev`). Leave that file untouched so existing deploys never break.

Each channel config matches `wr/wrangler.jsonc` on entry, compatibility date, and static assets: `main = "worker.mjs"`, `compatibility_date = "2026-11-09"`, `[assets]` with `directory = "../deploy/stage"`, `binding = "ASSETS"`, `html_handling = "none"`, `not_found_handling = "none"`, `run_worker_first = ["/snap/*.pmtiles"]`. Each also sets `workers_dev = true` and `preview_urls = false`. Each pins `account_id = "70fb78652c6b23388e9701fdc675342d"`, the same Ultredex Cloudflare account id in `admin/wrangler.jsonc` and `deploy/deploy.sh`, so a deploy cannot land on the wrong account. None of the channel files sets `DATABASE_URL`.

## Byte-identical promotion

Promotions from `dex4b` to `dex4c`, and across lanes, are byte-identical clean SHAs from `main`. Do not rebuild a different tree for the next channel. Promote the same `main` SHA that already passed on the previous channel.

## Cycle 1 vs cycle 2

- **Cycle 1:** promote polished `dex4a` to `dex4b` with no feature flags. Channel configs keep `FEATURES = ""`.
- **Cycle 2:** feature flags start here. Do not turn flags on during cycle 1.

## Deploy and build rules

- Strictly one fix, tweak, or feature per build. Never bundle.
- Never deploy from a docs-only commit.
- **Render-first UI approval:** every UI change must be rendered by Render for George's direct approval before code, PR, merge, or deploy.
- Stage Worker assets with `deploy/prepare-worker-assets.sh` before deploying from `wr/`. Do not point a channel config at `app/public` alone: that tree has no snapshot.
- After a gated stage, deploy a channel from `wr/` with that channel's config, for example `npx wrangler deploy --config wrangler.dex4a.toml`. A bare `npx wrangler deploy` from `wr/` still targets the existing `ultredex` Worker via `wr/wrangler.jsonc`.
- Free tiers only (Cloudflare, Neon, GitHub).
- Never write to prod Neon (`cold-union-25061003`) or stable Ultrevote without George's direct OK.
- Post every live build to Success.
- Save durable work to the repo, R2 (`v3-backups`), or `ultredex@gmail` Drive. Do not keep the only copy on a bot computer.
- **Bot computer drive = active scratch cache ONLY** (George, relayed by Ultredex, 2026-12-19). Never store queued work, drafts, QA reports, or anything saved for later on `/workspace` or `/tmp`. Deliver every output immediately to GitHub `ultredex/ultredex`, Cloudflare R2 `v3-backups`, Neon, or `ultredex@gmail.com` Google Drive, then clean up local temp files. Full text: `handoff/01-rules.md`.

## Channel ownership

- `dexA` owns `dex4a`.
- `dexB` owns `dex4b`.
- `dexC` owns `dex4c`.
- Ultredex has no designated stable site yet. Only Ultrevote is stable. `dex4c` is the clean RC channel until George decides a build is complete enough to designate or archive as Ultredex stable.

The Cloudflare account switch is currently pending with George. No live deploy from this PR.
