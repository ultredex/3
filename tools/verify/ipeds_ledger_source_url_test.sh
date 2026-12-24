#!/bin/bash
# Local-only check for migrations/0006_ipeds_institution.sql and
# migrations/0008_ipeds_ledger_source_url.sql. Creates a throwaway database on
# the local Postgres socket. Never reads DATABASE_URL and never connects out.
set -euo pipefail
unset PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE DATABASE_URL NEON_DATABASE_URL || true
cd "$(dirname "$0")/../.."
PSQL=(sudo -u postgres psql -h /var/run/postgresql -p 5432 -v ON_ERROR_STOP=1 -X)
DB=ipeds_url_test
HD24='https://nces.ed.gov/ipeds/datacenter/data/HD2024.zip'
HD23='https://nces.ed.gov/ipeds/datacenter/data/HD2023.zip'
KEPT='https://nces.ed.gov/collegenavigator/?id=166027'

q() { "${PSQL[@]}" -d "$DB" -Atc "$1"; }
run() {
  local out
  out=$("${PSQL[@]}" -d "$DB" -f "$1" 2>&1) || { echo "$out"; return 1; }
  printf '%s\n' "$out"
  LAST=$out
}

"${PSQL[@]}" -d postgres -c "DROP DATABASE IF EXISTS $DB;"
"${PSQL[@]}" -d postgres -c "CREATE DATABASE $DB;"

"${PSQL[@]}" -d "$DB" -v ON_ERROR_STOP=1 <<'SQL'
create schema dex;
create table dex.source (
  source_id text primary key,
  url text
);
insert into dex.source (source_id, url) values ('v3-neon-2026-10-20', null);
create table dex.kind (
  kind text primary key,
  family text not null,
  id_prefix text,
  kid int not null unique
);
insert into dex.kind (kind, family, id_prefix, kid) values
  ('institution', 'institution', 'wikidata: / usd: / ipeds:', 1),
  ('company', 'company', 'wikidata: / usd: / lei:', 2),
  ('nonprofit', 'institution', 'wikidata: / usd: / ipeds:', 3);
create table dex.org (
  nid int generated always as identity primary key,
  entity_id text not null unique,
  kid int not null references dex.kind (kid)
);
create table dex.change (
  change_id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  effective date,
  subject text not null,
  op text not null,
  before jsonb,
  after jsonb,
  source_id text references dex.source (source_id),
  batch text
);
SQL

echo '-- empty copy: 0006 and 0008 both no-op'
run migrations/0006_ipeds_institution.sql
echo "$LAST" | grep -q '0 ipeds: orgs left to retype'
run migrations/0008_ipeds_ledger_source_url.sql
echo "$LAST" | grep -q '0 ipeds-institution-20261119 rows with a null source_url'
test "$(q "select count(*) from dex.change")" = "0"

echo '-- seed 2450 ipeds orgs already retyped, plus the old null ledger'
"${PSQL[@]}" -d "$DB" -v ON_ERROR_STOP=1 <<SQL
insert into dex.org (entity_id, kid)
select 'ipeds:' || lpad(n::text, 6, '0'), 1
from generate_series(1, 2450) n;
insert into dex.change (at, effective, subject, op, before, after, source_id, batch)
select timestamptz '2026-11-19 16:00:00+00', date '2026-11-19', o.entity_id, 'update',
       jsonb_build_object('kind', case when substr(o.entity_id, 7)::int <= 1901 then 'company' else 'nonprofit' end),
       jsonb_build_object('kind', 'institution', 'source_url', null, 'type', 'ipeds_institution', 'confidence', 'high'),
       'v3-neon-2026-10-20', 'ipeds-institution-20261119'
from dex.org o;
insert into dex.change (at, effective, subject, op, before, after, source_id, batch)
values (timestamptz '2026-11-19 16:00:00+00', date '2026-11-19', 'ipeds:000001', 'update',
        '{"kind":"company"}', jsonb_build_object('kind','institution','source_url','$KEPT','type','ipeds_institution','confidence','high'),
        'v3-neon-2026-10-20', 'ipeds-institution-20261119');
insert into dex.change (at, effective, subject, op, before, after, source_id, batch)
values (timestamptz '2026-10-29 16:00:00+00', date '2026-10-29', 'wikidata:Q1', 'update',
        '{"country":"zz"}', jsonb_build_object('country','us','source_url', null, 'type','country_from_zz','confidence','high'),
        'v3-neon-2026-10-20', 'fixes-20261029');
SQL

echo '-- 0008 backfill (source url null -> HD2024)'
run migrations/0008_ipeds_ledger_source_url.sql
echo "$LAST" | grep -q "filled source_url on 2450 ipeds-institution-20261119 rows ($HD24)"
test "$(q "select count(*) from dex.change where batch='ipeds-institution-20261119' and after->>'source_url' is null")" = "0"
test "$(q "select count(*) from dex.change where batch='ipeds-institution-20261119' and after->>'source_url'='$HD24'")" = "2450"
test "$(q "select after->>'source_url' from dex.change where batch='ipeds-institution-20261119' and subject='ipeds:000001' and after->>'source_url'<>'$HD24'")" = "$KEPT"
test "$(q "select after->>'source_url' is null from dex.change where batch='fixes-20261029'")" = "t"
test "$(q "select count(*) from dex.change where batch<>'ipeds-institution-20261119'")" = "1"

echo '-- 0008 rerun is a no-op'
run migrations/0008_ipeds_ledger_source_url.sql
echo "$LAST" | grep -q '0 ipeds-institution-20261119 rows with a null source_url'
test "$(q "select count(*) from dex.change where batch='ipeds-institution-20261119' and after->>'source_url'='$HD24'")" = "2450"

echo '-- fresh 0006 with a null source url writes HD2024; 0008 then no-ops'
"${PSQL[@]}" -d "$DB" -v ON_ERROR_STOP=1 -c "delete from dex.change;"
"${PSQL[@]}" -d "$DB" -v ON_ERROR_STOP=1 -c "update dex.org set kid = case when substr(entity_id,7)::int <= 1901 then 2 else 3 end;"
run migrations/0006_ipeds_institution.sql
test "$(q "select count(*) from dex.change where batch='ipeds-institution-20261119'")" = "2450"
test "$(q "select count(*) from dex.change where after->>'source_url'='$HD24'")" = "2450"
test "$(q "select count(*) from dex.org o join dex.kind k using (kid) where o.entity_id like 'ipeds:%' and k.kind='institution'")" = "2450"
run migrations/0006_ipeds_institution.sql
echo "$LAST" | grep -q '0 ipeds: orgs left to retype'
test "$(q "select count(*) from dex.change")" = "2450"
run migrations/0008_ipeds_ledger_source_url.sql
echo "$LAST" | grep -q '0 ipeds-institution-20261119 rows with a null source_url'
test "$(q "select count(*) from dex.change where after->>'source_url'='$HD24'")" = "2450"

echo '-- a stored source url wins over the HD2024 fallback'
"${PSQL[@]}" -d "$DB" -v ON_ERROR_STOP=1 -c "update dex.source set url='$HD23' where source_id='v3-neon-2026-10-20'; delete from dex.change; update dex.org set kid = case when substr(entity_id,7)::int <= 1901 then 2 else 3 end;"
run migrations/0006_ipeds_institution.sql
test "$(q "select count(*) from dex.change where after->>'source_url'='$HD23'")" = "2450"
test "$(q "select count(*) from dex.change where after->>'source_url'='$HD24'")" = "0"

echo '-- 0008 backfill also prefers the stored source url'
"${PSQL[@]}" -d "$DB" -v ON_ERROR_STOP=1 <<'SQL'
delete from dex.change;
insert into dex.change (at, effective, subject, op, before, after, source_id, batch)
select timestamptz '2026-11-19 16:00:00+00', date '2026-11-19', o.entity_id, 'update',
       jsonb_build_object('kind', 'company'),
       jsonb_build_object('kind', 'institution', 'source_url', null, 'type', 'ipeds_institution', 'confidence', 'high'),
       'v3-neon-2026-10-20', 'ipeds-institution-20261119'
from dex.org o;
SQL
run migrations/0008_ipeds_ledger_source_url.sql
echo "$LAST" | grep -q "filled source_url on 2450 ipeds-institution-20261119 rows ($HD23)"
test "$(q "select count(*) from dex.change where after->>'source_url'='$HD23'")" = "2450"
run migrations/0008_ipeds_ledger_source_url.sql
echo "$LAST" | grep -q '0 ipeds-institution-20261119 rows with a null source_url'

echo "ok 0008 backfill=2450 fresh-0006=2450 rerun=0"
"${PSQL[@]}" -d postgres -c "DROP DATABASE $DB;"
