#!/usr/bin/env bash
# Build the local master DB ultredex_main: slim schema (0002, from ultredex_t3m) + 0003 + corrections + US-territory recode.
# Local only. Never touches ultredex_t2, v3src or anything remote.
set -euo pipefail
cd /workspace/ultredex; export PATH=$PWD/.mamba/envs/pg/bin:$PATH
DB=${DB:-ultredex_main}; P="psql -h /tmp -p 5544 -U postgres -v ON_ERROR_STOP=1"
case "$DB" in ultredex_t2|v3src|ultredex) echo "refusing to touch $DB"; exit 1;; esac
$P -d postgres -qc "drop database if exists $DB" -c "create database $DB template ultredex_t3m"
$P -d $DB -qf migrations/0003_drop_planned.sql 2>&1 | grep -v 'NOTICE\|DETAIL\|drop cascades' || true
$P -d $DB -f tools/apply_corrections.sql
mv fixes/skipped-main-20261029.tsv.new fixes/skipped-main-20261029.tsv
$P -d $DB -f tools/territory_us.sql
# store points: territory-recoded copy of the pack (the v3 pack stays as the raw archive)
python3 tools/pack_territory_us.py
$P -d $DB -qc "update dex.static_pack set path='static/points/org_location-establishment-main-20261029.tsv.gz', sha256='$(sha256sum static/points/org_location-establishment-main-20261029.tsv.gz | cut -d' ' -f1)', created='2026-10-29' where name='org_location_establishment'" \
              -c "update dex.static_pack set path='static/geo/geo_geom-v3-20261020.tsv.gz' where name='geo_geom'"
$P -d $DB -qf tools/refresh_profile_map_0002.sql
# people directory (2,933; same files as the exporter; no votes; PD/US-gov/CC0 thumbs only)
python3 tools/load_people.py | $P -d $DB -qf - >/dev/null
# 0004 postal (slim area-level table; full code lists are static/postal/points)
$P -d $DB -qf migrations/0004_postal.sql
PGDATABASE=$DB tools/load_postal.sh
$P -d $DB -qc "vacuum full analyze"
$P -d $DB -Atc "\copy (select change_id, to_char(at,'YYYY-MM-DD\"T\"HH24:MI:SSOF') applied_at, subject, op, k as field, before->>k as old, after->>k as new, coalesce(after->>'source_url','') source_url, effective retrieved, coalesce(after->>'type','') type, coalesce(after->>'confidence','') confidence, source_id, batch from dex.change, lateral (select key k from jsonb_object_keys(after) key where key not in ('source_url','type','confidence','evidence') limit 1) x order by change_id) to 'fixes/ledger-main-20261029.tsv.new' with (format csv, delimiter E'\t', header true)"
mv fixes/ledger-main-20261029.tsv.new fixes/ledger-main-20261029.tsv
echo built $DB
