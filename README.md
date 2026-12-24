# Ultredex

Ultredex is the index and directory of incorporated and sovereign entities, their subsidiaries, and their locations. It is the directory service in a family of apps currently led by Ultrevote. The product is a map and a list, filterable by boundaries, in Ultrevote's visual style. It has no votes, seating charts, analytics, or charts. It is not yet the directory Ultrevote reads.

What the app shows:

- **Dex** — institutions and organizations.
- **Geo** — countries, ADM1, ADM2, postal codes, and US congressional districts, with a default geo.
- **Topic** — tags on Dex entries.
- **Results** — the list and the map stay in sync (points and boundary filters).
- **People** — US federal candidates and members of Congress that are in the snapshot. Vote records are out of scope. Whether Ultredex should hold this data at all is still an open decision; see [HANDOFF.md](HANDOFF.md).
- **Profiles** — an institution or a person, with a website link and one map.

## Layout

| Path | What it is |
|---|---|
| `app/` | Public web app. Local Hono server, TypeScript UI in `app/src/web/`, built files in `app/public/`, QA scripts in `app/qa/`. |
| `app/tools/` | Snapshot export and the web build (`export_snapshot.py`, `build_web.mjs`). |
| `wr/` | Public Cloudflare Worker. It answers byte ranges for `*.pmtiles`, because Workers static assets do not. |
| `admin/` | Private `dex-admin` Worker. It edits Neon. It does not deploy the public site. |
| `deploy/` | Stage prep (`prepare-worker-assets.sh`). `deploy.sh` is an older Pages script and is not how the Worker host is shipped. |
| `tools/` | Local Postgres load and check scripts (`build_main.sh`, `load_v3.sql`, `tools/verify/`). |
| `migrations/` | Postgres schema. `0001`–`0004` are the local history. `0005_change.sql` is the editor audit log. `greenfield/` is the empty-database draft. |
| `reports/` | Dated build and data-check writeups. |

Large static data (PMTiles, snapshot packs, `deploy/stage/`, database dumps) is built locally and is not committed.

`npm run build` in `app/` typechecks the server and leaves the shipped `app/public` frontend in place. That frontend is the dex145 bundle (`node tools/check_dex145.mjs`). `UDX_REBUILD_WEB=1` runs the older esbuild path (`src/web/main.ts`, preload hints, geo-index split, postal copy, precompress), which needs the snapshot under `app/public/snap/`. `node tools/build_ins094.mjs` appends the insights block onto that older bundle.

What is deployed, which branches still matter, and what to do next is in [HANDOFF.md](HANDOFF.md).
