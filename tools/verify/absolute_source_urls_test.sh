#!/bin/bash
# Local-only check for migrations/0020_absolute_source_urls.sql.
# Throwaway database on the local Postgres socket. dex.change is the repo's 0005
# ledger. Never reads DATABASE_URL and never connects out.
set -euo pipefail
unset PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE DATABASE_URL NEON_DATABASE_URL || true
cd "$(dirname "$0")/../.."
PSQL=(sudo -u postgres psql -h /var/run/postgresql -p 5432 -v ON_ERROR_STOP=1 -X)
DB=absolute_source_urls_test
POSTAL='https://download.geonames.org/export/zip/'
GEO='https://www.geoboundaries.org/'
OLD1='static/postal/NOTICE'
OLD2='geo/world/adm1/gbmix_20261101/world_adm1_gbmix_20261101_index.csv'
OLD3='geo/world/adm2/gbmix_20261031/world_adm2_gbmix_20261031_index.csv'
DECOY='postal/NOTICE'
q() { "${PSQL[@]}" -d "$DB" -Atc "$1"; }
run() { local out; out=$("${PSQL[@]}" -d "$DB" -f "$1" 2>&1) || { echo "$out"; return 1; }; printf '%s\n' "$out"; LAST=$out; }
left() { q "select count(*) from dex.source where url in ('$OLD1','$OLD2','$OLD3')"; }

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
  sid smallint generated always as identity unique
);
SQL
"${PSQL[@]}" -d "$DB" -q -f migrations/0005_change.sql

echo '-- empty copy: 0020 is a no-op'
run migrations/0020_absolute_source_urls.sql
echo "$LAST" | grep -q '0020: 0 relative source urls left; no-op'
test "$(q "select count(*) from dex.change")" = "0"

# The three urls from handoff/08-db-findings.md. source_id is not in that note;
# these slugs are fixtures. postal/NOTICE is a different relative path and must stay.
# https://nces.ed.gov/ipeds/ is an absolute row and must stay.
"${PSQL[@]}" -d "$DB" -q <<SQL
insert into dex.source (source_id, title, url) values
  ('postal-notice', 'Postal pack notice', '$OLD1'),
  ('world-adm1-gbmix-20261101', 'World ADM1 gbmix index', '$OLD2'),
  ('world-adm2-gbmix-20261031', 'World ADM2 gbmix index', '$OLD3'),
  ('decoy-relative', 'Lookalike relative path', '$DECOY'),
  ('decoy-absolute', 'Already absolute', 'https://nces.ed.gov/ipeds/');
SQL

echo '-- before'
BEFORE=$(left)
echo "before=$BEFORE"
test "$BEFORE" = "3"

echo '-- apply'
run migrations/0020_absolute_source_urls.sql
echo "$LAST" | grep -q '0020: updated 3 source urls'
AFTER=$(left)
echo "after=$AFTER"
test "$AFTER" = "0"
test "$(q "select url from dex.source where source_id='postal-notice'")" = "$POSTAL"
test "$(q "select url from dex.source where source_id='world-adm1-gbmix-20261101'")" = "$GEO"
test "$(q "select url from dex.source where source_id='world-adm2-gbmix-20261031'")" = "$GEO"
test "$(q "select url from dex.source where source_id='decoy-relative'")" = "$DECOY"
test "$(q "select url from dex.source where source_id='decoy-absolute'")" = "https://nces.ed.gov/ipeds/"
test "$(q "select count(*) from dex.change where action='update' and table_name='source'")" = "3"
test "$(q "select before->>'url' from dex.change where record_id='postal-notice'")" = "$OLD1"
test "$(q "select after->>'url' from dex.change where record_id='postal-notice'")" = "$POSTAL"
test "$(q "select before->>'url' from dex.change where record_id='world-adm1-gbmix-20261101'")" = "$OLD2"
test "$(q "select after->>'url' from dex.change where record_id='world-adm1-gbmix-20261101'")" = "$GEO"
test "$(q "select before->>'url' from dex.change where record_id='world-adm2-gbmix-20261031'")" = "$OLD3"
test "$(q "select after->>'url' from dex.change where record_id='world-adm2-gbmix-20261031'")" = "$GEO"
test "$(q "select citation_url from dex.change where record_id='postal-notice'")" = "$POSTAL"
test "$(q "select count(*) from dex.change where record_id in ('decoy-relative','decoy-absolute')")" = "0"

echo '-- rerun is a no-op'
run migrations/0020_absolute_source_urls.sql
echo "$LAST" | grep -q '0020: 0 relative source urls left; no-op'
RERUN=$(left)
echo "rerun=$RERUN"
test "$RERUN" = "0"
test "$(q "select count(*) from dex.change")" = "3"
test "$(q "select url from dex.source where source_id='decoy-relative'")" = "$DECOY"
test "$(q "select url from dex.source where source_id='postal-notice'")" = "$POSTAL"

echo "ok 0020 before=$BEFORE after=$AFTER rerun=$RERUN decoy_left=1"
"${PSQL[@]}" -d postgres -qc "DROP DATABASE $DB;"
