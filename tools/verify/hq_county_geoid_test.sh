#!/bin/bash
# Local-only check for migrations/0019_hq_county_geoid.sql.
# Throwaway database on the local Postgres socket. dex.change is the repo's 0005
# ledger. The org_location columns are the production ones this migration writes
# (int4 lon/lat at degrees * 1e5, county_geoid char(5)). Never reads DATABASE_URL
# and never connects out.
set -euo pipefail
unset PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE DATABASE_URL NEON_DATABASE_URL || true
cd "$(dirname "$0")/../.."
PSQL=(sudo -u postgres psql -h /var/run/postgresql -p 5432 -v ON_ERROR_STOP=1 -X)
DB=hq_county_geoid_test
q() { "${PSQL[@]}" -d "$DB" -Atc "$1"; }
run() { local out; out=$("${PSQL[@]}" -d "$DB" -f "$1" 2>&1) || { echo "$out"; return 1; }; printf '%s\n' "$out"; LAST=$out; }
# The two Dater rows that were missing a county.
nulls() { q "select count(*) from dex.org_location where location_key in ('wikidata-p159:Q864407','wikidata-p159:Q598884') and county_geoid is null"; }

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
  country char(2) not null
);
create table dex.org_location (
  loc_id int generated always as identity primary key,
  location_key text not null unique,
  nid int not null references dex.org (nid),
  role text not null,
  name text,
  address text,
  lon int not null,
  lat int not null,
  country char(2) not null,
  county_geoid char(5),
  retrieved_at date,
  retracted bool not null default false,
  src smallint
);
insert into dex.org (entity_id, name, country) values
  ('wikidata:Q864407', 'The Home Depot', 'us'),
  ('wikidata:Q598884', 'Hilton Hotels & Resorts', 'us'),
  ('wikidata:Q1', 'Decoy Other Point', 'us'),
  ('wikidata:Q2', 'Decoy Cobb Point', 'us'),
  ('wikidata:Q3', 'Already Filled', 'us');
insert into dex.org_location (location_key, nid, role, address, lon, lat, country, county_geoid, retracted) values
  ('wikidata-p159:Q864407', (select nid from dex.org where entity_id='wikidata:Q864407'), 'hq_in',
   'Cobb County, United States', -8438972, 3375444, 'us', null, false),
  ('wikidata-p159:Q598884', (select nid from dex.org where entity_id='wikidata:Q598884'), 'hq_in',
   'Texas, United States', -10000000, 3100000, 'us', null, false),
  ('wikidata-p159:Q1', (select nid from dex.org where entity_id='wikidata:Q1'), 'hq_in',
   'Somewhere, United States', -8438972, 3375444, 'us', null, false),
  ('wikidata-p159:Q2', (select nid from dex.org where entity_id='wikidata:Q2'), 'hq_in',
   'Cobb County, United States', -8458000, 3394000, 'us', null, false),
  ('wikidata-p159:Q3', (select nid from dex.org where entity_id='wikidata:Q3'), 'hq_in',
   'Fulton County, United States', -8458000, 3394000, 'us', '13121', false);
SQL
"${PSQL[@]}" -d "$DB" -q -f migrations/0005_change.sql

echo '-- a different point on the Home Depot key stays null'
run migrations/0019_hq_county_geoid.sql
echo "$LAST" | grep -q '0019: wikidata-p159:Q864407 left null; stored lon/lat is not the Cobb County point'
test "$(q "select county_geoid is null from dex.org_location where location_key='wikidata-p159:Q864407'")" = "t"
test "$(q "select count(*) from dex.change")" = "0"
test "$(q "select count(*) from dex.source where source_id='census-geocoder-cobb-2026-11-27'")" = "0"

echo '-- put the Census Cobb County point on the Home Depot row'
"${PSQL[@]}" -d "$DB" -q -c "update dex.org_location set lon=-8458000, lat=3394000 where location_key='wikidata-p159:Q864407';"

BEFORE=$(nulls)
echo "before=$BEFORE"
test "$BEFORE" = "2"

echo '-- apply'
run migrations/0019_hq_county_geoid.sql
echo "$LAST" | grep -q '0019: updated 1 org_location'
echo "$LAST" | grep -q '0019: wikidata-p159:Q598884 left null; headquarters place is the state of Texas'
AFTER=$(nulls)
echo "after=$AFTER"
test "$AFTER" = "1"
test "$(q "select btrim(county_geoid) from dex.org_location where location_key='wikidata-p159:Q864407'")" = "13067"
test "$(q "select county_geoid is null from dex.org_location where location_key='wikidata-p159:Q598884'")" = "t"
test "$(q "select county_geoid is null from dex.org_location where location_key='wikidata-p159:Q1'")" = "t"
test "$(q "select county_geoid is null from dex.org_location where location_key='wikidata-p159:Q2'")" = "t"
test "$(q "select btrim(county_geoid) from dex.org_location where location_key='wikidata-p159:Q3'")" = "13121"
test "$(q "select location_key || '|' || lon::text || '|' || lat::text || '|' || address from dex.org_location where location_key='wikidata-p159:Q864407'")" = "wikidata-p159:Q864407|-8458000|3394000|Cobb County, United States"
test "$(q "select entity_id || '|' || name from dex.org where entity_id in ('wikidata:Q864407','wikidata:Q598884') order by 1")" = "wikidata:Q598884|Hilton Hotels & Resorts
wikidata:Q864407|The Home Depot"
test "$(q "select count(*) from dex.change where table_name='org_location' and action='update'")" = "1"
test "$(q "select record_id from dex.change")" = "wikidata-p159:Q864407"
test "$(q "select before->>'county_geoid' is null and (before ? 'county_geoid') from dex.change")" = "t"
test "$(q "select after->>'county_geoid' from dex.change")" = "13067"
test "$(q "select source_id from dex.change")" = "census-geocoder-cobb-2026-11-27"
test "$(q "select count(*) from dex.source where source_id='census-geocoder-cobb-2026-11-27'")" = "1"

echo '-- rerun is a no-op'
run migrations/0019_hq_county_geoid.sql
echo "$LAST" | grep -q '0019: 0 target HQ rows with a null county_geoid; no-op'
RERUN=$(nulls)
echo "rerun=$RERUN"
test "$RERUN" = "1"
test "$(q "select count(*) from dex.change")" = "1"
test "$(q "select count(*) from dex.source where source_id='census-geocoder-cobb-2026-11-27'")" = "1"
test "$(q "select btrim(county_geoid) from dex.org_location where location_key='wikidata-p159:Q864407'")" = "13067"
test "$(q "select county_geoid is null from dex.org_location where location_key='wikidata-p159:Q598884'")" = "t"

echo "ok 0019 before=$BEFORE after=$AFTER rerun=$RERUN"
"${PSQL[@]}" -d postgres -qc "DROP DATABASE $DB;"
