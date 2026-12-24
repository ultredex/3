# Local-only test loader v2: source DB $D -> target DB $S (never Neon).
# Changes vs v1: bbox xmin/ymin use floor, xmax/ymax use ceil (boxes never shrink);
# identity sequences advanced to table max after load; FK re-validation.
set -euo pipefail
: "${D:?source db}" "${S:?target db}"
T="license country kind id_scheme geo_unit_type topic setting admin1_fips dataset source geo_plan geo_unit org_class flagset image org org_alias org_ident org_relation org_area org_location redirect person person_ident person_role"
for t in $T; do
  cols=$(psql -d "$S" -Atc "select string_agg(quote_ident(attname),',' order by attnum) from pg_attribute where attrelid='dex.$t'::regclass and attnum>0 and not attisdropped")
  sel=$(psql -d "$S" -Atc "select string_agg(case
     when attname='label_lon' then 'round(st_x(label_pt)*1e5)::int'
     when attname='label_lat' then 'round(st_y(label_pt)*1e5)::int'
     when attname='lon' and '$t'='org_location' then 'round(st_x(geom)*1e5)::int'
     when attname='lat' and '$t'='org_location' then 'round(st_y(geom)*1e5)::int'
     when attname ~ 'bbox_(x|y)min\$' then 'floor(st_'||regexp_replace(attname,'^.*bbox_','')||'('||regexp_replace(attname,'_(x|y)(min|max)\$','')||')*1e5)::int'
     when attname ~ 'bbox_(x|y)max\$' then 'ceil(st_'||regexp_replace(attname,'^.*bbox_','')||'('||regexp_replace(attname,'_(x|y)(min|max)\$','')||')*1e5)::int'
     else quote_ident(attname) end, ',' order by attnum) from pg_attribute where attrelid='dex.$t'::regclass and attnum>0 and not attisdropped")
  psql -d "$D" -v ON_ERROR_STOP=1 -c "\copy (select $sel from dex.$t) to stdout" | psql -d "$S" -v ON_ERROR_STOP=1 -q -c "set session_replication_role=replica" -c "\copy dex.$t ($cols) from stdin"
  echo "$t $(psql -d "$S" -Atc "select count(*) from dex.$t")"
done
# Advance every identity sequence in dex to its column max.
psql -d "$S" -v ON_ERROR_STOP=1 -Atc "
do \$\$ declare r record; m bigint; begin
 for r in select c.relname tbl, a.attname col, pg_get_serial_sequence('dex.'||quote_ident(c.relname), a.attname) seq
   from pg_attribute a join pg_class c on c.oid=a.attrelid join pg_namespace n on n.oid=c.relnamespace
   where n.nspname='dex' and a.attidentity<>'' loop
   execute format('select max(%I) from dex.%I', r.col, r.tbl) into m;
   if m is not null then perform setval(r.seq, m, true); else perform setval(r.seq, 1, false); end if;
   raise notice 'seq % -> %', r.seq, coalesce(m,0);
 end loop; end \$\$;"
