#!/usr/bin/env bash
# Load dex.postal_code + static_pack rows from geo/postal/build (LOCAL ONLY: refuses anything but the box socket).
set -euo pipefail
cd "$(dirname "$0")/.."
export PGHOST=/tmp PGPORT=5544 PGUSER=postgres PGDATABASE=${PGDATABASE:-ultredex_main}
[ "$PGHOST" = /tmp ] || { echo "local only"; exit 1; }
TSV=geo/postal/build/postal_area.load.tsv  # slim area level: us ca au gb nl (lead decision 2026-10-31)
psql -v ON_ERROR_STOP=1 -q <<SQL
begin;
create temp table pc_in (country char(2), code text, name text, admin1 text, lat int4, lon int4, bbox box2d, source_id text) on commit drop;
\copy pc_in from '$TSV'
truncate dex.postal_code;
insert into dex.postal_code (country, code, name, admin1, lat, lon, bbox, src)
  select i.country, i.code, i.name, i.admin1, i.lat, i.lon, i.bbox, s.sid
  from pc_in i join dex.source s using (source_id) order by 1, 2;
do \$\$ begin
  if (select count(*) from pc_in) <> (select count(*) from dex.postal_code) then raise exception 'row count mismatch (unknown source_id?)'; end if;
end \$\$;
commit;
SQL
# static packs (one row per pack; points = index.json, the per-chunk sums are in static/postal/SHA256SUMS)
rows_pts=$(python3 -c "import json;print(json.load(open('static/postal/points/index.json'))['total_rows'])")
{
  echo "postal_points	static/postal/points/index.json	$rows_pts	$(sha256sum static/postal/points/index.json | cut -d' ' -f1)"
  for f in static/postal/tiles/*.pmtiles; do
    n=$(basename "$f" .pmtiles); pre=${n%%-*}; d=${n#*-}; d=${d%%-*}
    case $n in us-*) pat='^us\t';; ca-fsa-2021-x) pat='^ca\tX';; ca-*) pat='^ca\t[^X]';; au-*) pat='^au\t';; esac
    case $n in us-zcta5-2024-0-3) r=$(grep -cP '^us\t[0-3]' <(awk -F'\t' '$8=="census-zcta5-2024"' $TSV));;
               us-zcta5-2024-4-6) r=$(grep -cP '^us\t[4-6]' <(awk -F'\t' '$8=="census-zcta5-2024"' $TSV));;
               us-zcta5-2024-7-9) r=$(grep -cP '^us\t[7-9]' <(awk -F'\t' '$8=="census-zcta5-2024"' $TSV));;
               ca-fsa-2021-x)     r=$(grep -cP '^ca\tX' <(awk -F'\t' '$8=="statcan-fsa-2021"' $TSV));;
               ca-fsa-2021-a-v)   r=$(grep -cP '^ca\t[^X]' <(awk -F'\t' '$8=="statcan-fsa-2021"' $TSV));;
               au-poa-2021)       r=$(awk -F'\t' '$8=="abs-poa-2021"' $TSV | wc -l);; esac
    echo "postal_tiles_${n//-/_}	$f	$r	$(sha256sum "$f" | cut -d' ' -f1)"
  done
} > /tmp/postal_packs.tsv
psql -v ON_ERROR_STOP=1 -q <<SQL
begin;
create temp table sp_in (name text, path text, rows int, sha256 char(64)) on commit drop;
\copy sp_in from '/tmp/postal_packs.tsv'
delete from dex.static_pack where name like 'postal\_%';
insert into dex.static_pack (name, path, rows, sha256) select * from sp_in;
commit;
SQL
psql -Atc "select count(*) from dex.postal_code; select name, rows from dex.static_pack where name like 'postal%' order by 1"
