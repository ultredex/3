#!/usr/bin/env bash
# Local-only test for 0010 against a production-faithful schema.
# Does not touch Neon. PostGIS is not required.
set -euo pipefail
export PATH="/usr/lib/postgresql/17/bin:${PATH}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
PGHOST="${PGHOST:-/tmp}"
PGPORT="${PGPORT:-5433}"
PGUSER="${PGUSER:-box}"
PGDATABASE="${PGDATABASE:-ultredex_sports}"
export PGHOST PGPORT PGUSER
echo "host=$PGHOST port=$PGPORT user=$PGUSER db=$PGDATABASE"
psql -d postgres -v ON_ERROR_STOP=1 -c "SELECT 1" >/dev/null
dropdb --if-exists "$PGDATABASE"
createdb "$PGDATABASE"
psql -d "$PGDATABASE" -v ON_ERROR_STOP=1 -f "$ROOT/tools/pro-sports/local_schema.sql"

echo "SCHEMA CHECK (org_location must match production: lon/lat int4, no geom):"
psql -d "$PGDATABASE" -v ON_ERROR_STOP=1 -c "
SELECT a.attname, pg_catalog.format_type(a.atttypid, a.atttypmod) AS typ
  FROM pg_attribute a
  JOIN pg_class c ON c.oid=a.attrelid
  JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname='dex' AND c.relname='org_location' AND a.attnum>0 AND NOT a.attisdropped
 ORDER BY a.attnum;
SELECT EXISTS (
  SELECT 1 FROM pg_attribute a
  JOIN pg_class c ON c.oid=a.attrelid
  JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname='dex' AND c.relname='org_location' AND a.attname='geom' AND NOT a.attisdropped
) AS has_geom_column;
"

echo "BEFORE clubs/leagues:"
psql -d "$PGDATABASE" -c "
SELECT k.kind, count(*) FROM dex.org o JOIN dex.kind k ON k.kid=o.kid GROUP BY 1 ORDER BY 1;
SELECT entity_id, nid FROM dex.org ORDER BY nid;
"

echo "BEGIN/ROLLBACK dry run (local only; 0010 COMMIT replaced so the apply is rolled back):"
DRY="$(mktemp)"
sed 's/^COMMIT;/ROLLBACK; -- test_local.sh dry-run/' "$ROOT/migrations/0010_pro_sports_franchises.sql" > "$DRY"
psql -d "$PGDATABASE" -v ON_ERROR_STOP=1 -f "$DRY"
rm -f "$DRY"
echo "After dry-run rollback, fixture-only orgs should remain:"
psql -d "$PGDATABASE" -v ON_ERROR_STOP=1 -c "
SELECT count(*) FILTER (WHERE k.kind='club') AS clubs,
       count(*) FILTER (WHERE k.kind='league') AS leagues,
       (SELECT count(*) FROM dex.org_location) AS locations
  FROM dex.org o JOIN dex.kind k ON k.kid=o.kid;
"
# Sequences do not roll back. Restore production last_values so the real
# apply gets the same next ids production would (kid 35, nid 204687, ...).
psql -d "$PGDATABASE" -v ON_ERROR_STOP=1 -c "
SELECT setval('dex.kind_kid_seq', 34, true);
SELECT setval('dex.topic_topic_id_seq', 38, true);
SELECT setval('dex.source_sid_seq', 6249, true);
SELECT setval('dex.org_nid_seq', 204686, true);
SELECT setval('dex.org_location_loc_id_seq', 441729, true);
SELECT setval('dex.change_change_id_seq', 52, true);
SELECT setval('dex.org_class_cid_seq', 226, true);
SELECT setval('dex.flagset_fs_seq', 902, true);
SELECT setval('dex.image_image_id_seq', 13662, true);
"

echo "APPLY:"
psql -d "$PGDATABASE" -v ON_ERROR_STOP=1 -f "$ROOT/migrations/0010_pro_sports_franchises.sql"
echo "AFTER:"
psql -d "$PGDATABASE" -c "
SELECT k.kind, count(*) FROM dex.org o JOIN dex.kind k ON k.kid=o.kid GROUP BY 1 ORDER BY 1;
SELECT country, count(*) FROM dex.org o JOIN dex.kind k ON k.kid=o.kid WHERE k.kind='club' GROUP BY 1;
SELECT (SELECT count(*) FROM dex.org_relation r
          JOIN dex.org c ON c.nid=r.child_nid
          JOIN dex.kind ck ON ck.kid=c.kid
         WHERE r.relation='member_of' AND ck.kind='club') AS member_of,
       (SELECT count(*) FROM dex.org_relation WHERE relation='member_of') AS member_of_all,
       (SELECT count(*) FROM dex.org_location) AS locations,
       (SELECT count(*) FROM dex.change WHERE action='insert') AS change_inserts,
       (SELECT count(*) FROM dex.org WHERE thumb_image_id IS NOT NULL) AS logos,
       (SELECT count(*) FROM dex.org o JOIN dex.kind k ON k.kid=o.kid WHERE k.kind='club' AND o.country='ca') AS canadian_clubs;
"

echo "COMMANDERS / DALLAS WINGS / COORD SCALE:"
psql -d "$PGDATABASE" -v ON_ERROR_STOP=1 -c "
SELECT o.name, o.admin1, o.country,
       l.name AS town, l.county_geoid, l.lon, l.lat,
       p.entity_id AS county_id, p.name AS county_name, p.nid AS county_nid
  FROM dex.org o
  JOIN dex.org_location l ON l.nid=o.nid AND l.role='hq_in' AND NOT l.retracted
  LEFT JOIN dex.org_relation r ON r.child_nid=o.nid AND r.relation='in_county'
  LEFT JOIN dex.org p ON p.nid=r.parent_nid
 WHERE o.entity_id='wikidata:Q212654';
SELECT o.name, o.admin1, o.country, c.note
  FROM dex.org o
  JOIN dex.change c ON c.table_name='org' AND c.record_id=o.entity_id
 WHERE o.entity_id='wikidata:Q21334944';
SELECT (SELECT count(*) FROM dex.org_relation WHERE relation='in_county') AS in_county;
-- Commanders Northwest Stadium 38.907777777778, -76.864444444444 at 1e5
SELECT CASE
  WHEN l.lon = -7686444 AND l.lat = 3890778 THEN 'ok'
  ELSE format('FAIL commanders lon/lat %s %s', l.lon, l.lat)
END AS commanders_scale
  FROM dex.org o
  JOIN dex.org_location l ON l.nid=o.nid AND l.role='hq_in'
 WHERE o.entity_id='wikidata:Q212654';
"

# no-op rerun
psql -d "$PGDATABASE" -v ON_ERROR_STOP=1 -f "$ROOT/migrations/0010_pro_sports_franchises.sql"
