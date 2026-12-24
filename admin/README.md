# Dex admin

Private editor for the Ultredex Dex database. It runs as a Cloudflare Worker
named `dex-admin` at https://dex-admin.ultredex.workers.dev.

Only G should sign in. The public `ultredex` and `v1` Workers are not part of
this app and must not be changed by a deploy here.

## Secrets

Set these on the Worker (Cloudflare dashboard: Workers & Pages → dex-admin →
Settings → Variables and Secrets). Never put them in the repo, wrangler
config, or chat.

| Name | Purpose |
|---|---|
| `ADMIN_PASSWORD` | The login password. If this secret is unset, login is locked and the page says so. |
| `SESSION_SECRET` | Random string used to sign the session cookie. Already set on first deploy. Rotate by replacing the secret (this signs everyone out). |
| `DATABASE_URL` | Pooled Neon connection string for project `cold-union-25061003`, branch `br-sparkling-river-b445pvqb`, role `dex_admin` (read/write on schema `dex` only). |

Do not commit `.dev.vars`. For local `wrangler dev`, copy `.dev.vars.example` if present and fill it yourself.

## Login

The session cookie is `__Host-dexadmin`: HttpOnly, Secure, SameSite=Strict,
12-hour expiry. Login is rate-limited to 5 tries per 15 minutes per IP.
Write forms include a CSRF token. Responses send `X-Robots-Tag: noindex`.

## What it can do

Browse every org without a search (`/`). The catalog is a table of
`entity_id`, name, kind label, country, admin1, label, and status (active when
`valid_to` is empty, retired when it is set). Filters — kind (grouped by
family), country, admin1, status, label, has website, has `wikidata_q` — combine
with the `q` name / `entity_id` search. Sort, page size (25 / 50 / 100, default
50), and the keyset cursor live in the query string. The count is exact
(`count(*)` of the filtered set, plus `count(*)` of `dex.org`). The name in
each row opens a read-only detail page at `/org/:id/detail`. The catalog
query is kept in `back`, so “Back to results” returns to the same filters,
sort, and page. That page links to the existing `/org/:id` editor and does
not write. The entity_id cell still opens the editor. People (`/?type=person`) and geography
(`/?type=geo`) keep the 25-row name / id search. `?type=all&q=` still adds
those people and geography hits under the org table.

The detail page lists every `dex.org` column in groups: identity (name,
brand_name, entity_id, wikidata_q, label, kind, family), location (country,
admin1, iso_3166_2), relations (parent and children, linked to their detail
pages), web (website, description), validity (valid_from, valid_to, active or
retired), and source and audit (`src`, plus the latest `dex.change` rows when
that table exists). Images list `dex.image` rows (role, license_id, public,
is_trademark, url). Identifier labels and links match the public profile.

`migrations/0012_org_browse.sql` adds the indexes this browse uses. Do not
apply it to production (`br-sparkling-river-b445pvqb`) or to Ultrevote Neon.
Apply it on a non-prod branch and check plans there. The Worker does not run DDL.

View a row with parent, relations,
locations and sources. Add an org at `/org/new` and edit it at `/org/:id`.
The form is the dex.org record: name, brand_name, entity_id, kind (grouped by
family), label, country, admin1, parent, wikidata_q, iso_3166_2, code, website,
description, valid_from, valid_to, src, and the other columns (cog_pid6, class,
flags, meta). Identifier labels match the public profile (wikidata, ISO 3166-2,
Census of Governments ID). Logos and other `dex.image` rows are added or edited
on the same form. The server checks the org id rule, website, country, admin1,
uniqueness, dates, enums, and the fair-use logo rule before the database sees
the write. Retire (`valid_to`) and un-retire still work for orgs and people.
Retract or un-retract `org_location` rows (`retracted`). Edit geo unit
name, admin1 and parent. New IDs must use an existing prefix from
`dex.kind.id_prefix` (orgs) or existing person_id prefixes. New prefixes are
rejected.

Every write requires a citation: an existing `source_id`, or a new source
title plus URL. That source is linked in `dex.org_source` or `dex.person_source`
(geo has no `*_source` table; the citation is stored on `dex.change` only).

Writes to `dex.change` run when that table exists (migration `0005_change.sql`).
If the table is missing, edits still go through and still record `*_source`
citations; the audit row is skipped.

`geo_unit` has no `valid_to` column, so retire is not offered there. Adding a
new geo unit is not in this first UI (it needs a plan and a unique unit_key).

## Publish flow (explicit, not automatic)

This editor writes Neon only. It does **not** rebuild or deploy the public
site. After edits you want public:

1. Run the existing snapshot / `deploy/stage` build from the ultredex repo.
2. Deploy the public `ultredex` and/or `v1` Workers yourself.

Keep `dex-admin` deploys separate so a public release is a conscious step.

## Schema

- `migrations/0005_change.sql` creates lean `dex.change` (applied on Ultredex
  Neon only). Do not apply it to any other Neon project.
- `migrations/0012_org_browse.sql` is the catalog indexes. It is not applied
  anywhere by this repo. Do not apply it to production.
- Retire means `org.valid_to` / `person.valid_to`, or `org_location.retracted`.
  The ad-hoc `meta.retired_20261104` keys were left in place; those 52 orgs
  already had `valid_to` set and were logged in `dex.change`.
- The Worker does not run DDL.

## Deploy

From this directory, after secrets exist:

```sh
npm ci
npm run build
npx wrangler deploy
```

Use `--keep` / existing secret bindings so this deploy does not wipe secrets.
Do not target the `ultredex` or `v1` Workers.
