#!/usr/bin/env bash
# Move "cold" bulk data out of Postgres into static, lossless, gzip'd TSV packs (local only).
#   1) brand/store establishment points (dex.org_location role=establishment_at) + their ushouse unit keys
#   2) v3 simplified polygons (dex.geo_geom), geometry as EWKB hex (bit-exact)
# Writes .new then mv; records rows+sha256 in dex.static_pack so migrations/0002_slim.sql can verify before dropping.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH=$PWD/.mamba/envs/pg/bin:$PATH
DB=${DB:?set DB}; OUT=${OUT:-static}
P="psql -h /tmp -p 5544 -U postgres -d $DB -v ON_ERROR_STOP=1 -qAt"
PTS=$OUT/points/org_location-establishment-v3-20261020.tsv.gz
GEO=$OUT/geo/geo_geom-v3-20261020.tsv.gz
$P -c "\copy (select l.loc_id, l.location_key, o.entity_id, l.role, l.name, l.address, st_x(l.geom) lon, st_y(l.geom) lat, encode(st_asewkb(l.geom),'hex') ewkb,
  l.country, l.admin1, l.county_geoid, l.state_fips, l.precision, l.valid_from, l.valid_to, l.retrieved_at, l.retracted, l.source_id,
  (select string_agg(g.slug||':'||u.unit_key||':'||u.unit_id, ' ' order by u.unit_id) from dex.location_unit lu join dex.geo_unit u using(unit_id) join dex.geo_plan g using(plan_id) where lu.loc_id=l.loc_id) units
  from dex.org_location l join dex.org o using(nid) where l.role='establishment_at' order by l.loc_id) to stdout with (format csv, delimiter E'\t', header)" | gzip -9n > $PTS.new
$P -c "\copy (select g.unit_id, p.slug, u.unit_key, g.lod, encode(st_asewkb(g.geom),'hex') ewkb from dex.geo_geom g join dex.geo_unit u using(unit_id) join dex.geo_plan p using(plan_id) order by g.unit_id, g.lod) to stdout with (format csv, delimiter E'\t', header)" | gzip -9n > $GEO.new
mv $PTS.new $PTS; mv $GEO.new $GEO
cnt(){ python3 -c "import csv,gzip,sys; csv.field_size_limit(1<<30); print(sum(1 for _ in csv.reader(gzip.open(sys.argv[1],'rt',newline=''),delimiter='\t'))-1)" "$1"; }
np=$(cnt $PTS); ng=$(cnt $GEO)
sp=$(sha256sum $PTS | cut -c1-64); sg=$(sha256sum $GEO | cut -c1-64)
$P <<SQL
create table if not exists dex.static_pack(name text primary key, path text not null, rows int4 not null, sha256 char(64) not null, created date not null default current_date);
insert into dex.static_pack(name,path,rows,sha256) values ('org_location_establishment','$PTS',$np,'$sp'),('geo_geom','$GEO',$ng,'$sg')
  on conflict (name) do update set path=excluded.path, rows=excluded.rows, sha256=excluded.sha256, created=excluded.created;
SQL
ls -la $PTS $GEO; echo "points=$np geom=$ng"
