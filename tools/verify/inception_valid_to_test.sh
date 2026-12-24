#!/bin/bash
# Local-only check for migrations/0018_inception_after_valid_to.sql.
# Throwaway database on the local Postgres socket. dex.change is the repo's 0005
# ledger. dex.org / dex.source are the columns that migration writes (entity_id,
# meta.inception, valid_to, and the 0005 source row). Never reads DATABASE_URL
# and never connects out.
set -euo pipefail
unset PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE DATABASE_URL NEON_DATABASE_URL || true
cd "$(dirname "$0")/../.."
PSQL=(sudo -u postgres psql -h /var/run/postgresql -p 5432 -v ON_ERROR_STOP=1 -X)
DB=inception_valid_to_test
q() { "${PSQL[@]}" -d "$DB" -Atc "$1"; }
run() { local out; out=$("${PSQL[@]}" -d "$DB" -f "$1" 2>&1) || { echo "$out"; return 1; }; printf '%s\n' "$out"; LAST=$out; }
bad() { q "select count(*) from dex.org where meta->>'inception' is not null and valid_to is not null and (meta->>'inception')::date > valid_to"; }

"${PSQL[@]}" -d postgres -qc "DROP DATABASE IF EXISTS $DB;" -c "CREATE DATABASE $DB;"
"${PSQL[@]}" -d "$DB" -q <<'SQL'
create schema dex;
create table dex.source (
  source_id text primary key,
  title text,
  publisher text,
  url text,
  retrieved_at date,
  license_id text,
  sha256 text,
  notes text,
  sid smallint generated always as identity unique,
  v3_origin text
);
create table dex.org (
  nid int generated always as identity primary key,
  entity_id text not null unique,
  name text not null,
  country char(2) not null,
  valid_from date,
  valid_to date,
  meta jsonb,
  check (valid_to is null or valid_from is null or valid_to >= valid_from)
);
SQL
"${PSQL[@]}" -d "$DB" -q -f migrations/0005_change.sql

# Before values: year/decade Wikidata times are stored as YYYY-01-01 (the same
# fill that made Q8045809 P576 +1990-00-00 into the published valid_to 1990-01-01).
# Q1 is a consistent control. Its dates must survive.
"${PSQL[@]}" -d "$DB" -q <<'SQL'
insert into dex.org (entity_id, name, country, valid_to, meta) values
  ('wikidata:Q7537634', 'Skycraft Air Transport', 'ca', date '1994-01-01',
   '{"inception":"2004-01-01","inception_precision":"year"}'),
  ('wikidata:Q8045809', 'YAGO', 'zz', date '1990-01-01',
   '{"inception":"2014-09-01","inception_precision":"day"}'),
  ('wikidata:Q1', 'Control Org', 'us', date '2000-01-01',
   '{"inception":"1960-01-01","inception_precision":"day"}');
SQL

test "$(bad)" = "2"
echo '-- apply'
run migrations/0018_inception_after_valid_to.sql
echo "$LAST" | grep -q '0018: updated 2 orgs'
test "$(bad)" = "0"

test "$(q "select meta->>'inception' is null from dex.org where entity_id='wikidata:Q7537634'")" = "t"
test "$(q "select valid_to from dex.org where entity_id='wikidata:Q7537634'")" = "1994-01-01"
test "$(q "select meta->>'inception_precision' from dex.org where entity_id='wikidata:Q7537634'")" = "year"
test "$(q "select meta->>'inception' from dex.org where entity_id='wikidata:Q8045809'")" = "2014-09-01"
test "$(q "select valid_to is null from dex.org where entity_id='wikidata:Q8045809'")" = "t"
test "$(q "select meta->>'inception' || '|' || valid_to from dex.org where entity_id='wikidata:Q1'")" = "1960-01-01|2000-01-01"
test "$(q "select count(*) from dex.org where entity_id in ('wikidata:Q7537634','wikidata:Q8045809')")" = "2"

test "$(q "select count(*) from dex.change where action='update'")" = "2"
test "$(q "select before->>'inception' from dex.change where record_id='wikidata:Q7537634' and action='update'")" = "2004-01-01"
test "$(q "select after->>'inception' is null and (after ? 'inception') from dex.change where record_id='wikidata:Q7537634' and action='update'")" = "t"
test "$(q "select before->>'valid_to' from dex.change where record_id='wikidata:Q8045809' and action='update'")" = "1990-01-01"
test "$(q "select after->>'valid_to' is null and (after ? 'valid_to') from dex.change where record_id='wikidata:Q8045809' and action='update'")" = "t"
test "$(q "select count(*) from dex.change where record_id not in ('wikidata:Q7537634','wikidata:Q8045809')")" = "0"
test "$(q "select count(*) from dex.source where source_id='wikidata-p571-p576-2026-11-27'")" = "1"

echo '-- rerun is a no-op'
run migrations/0018_inception_after_valid_to.sql
echo "$LAST" | grep -q '0018: 0 orgs with inception > valid_to; no-op'
test "$(bad)" = "0"
test "$(q "select count(*) from dex.change")" = "2"
test "$(q "select count(*) from dex.source where source_id='wikidata-p571-p576-2026-11-27'")" = "1"

echo '-- a different id with inception > valid_to is left alone'
"${PSQL[@]}" -d "$DB" -q -c "insert into dex.org (entity_id, name, country, valid_to, meta) values ('wikidata:Q9', 'Decoy', 'us', date '1990-01-01', '{\"inception\":\"2020-01-01\"}');"
run migrations/0018_inception_after_valid_to.sql
echo "$LAST" | grep -q '0018: 0 orgs with inception > valid_to; no-op'
test "$(q "select (meta->>'inception')::date > valid_to from dex.org where entity_id='wikidata:Q9'")" = "t"
test "$(bad)" = "1"
test "$(q "select count(*) from dex.change")" = "2"
test "$(q "select meta->>'inception' is null from dex.org where entity_id='wikidata:Q7537634'")" = "t"
test "$(q "select valid_to is null from dex.org where entity_id='wikidata:Q8045809'")" = "t"

echo "ok 0018 before=2 after=0 rerun=0 decoy_left=1"
"${PSQL[@]}" -d postgres -qc "DROP DATABASE $DB;"
