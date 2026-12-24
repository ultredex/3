# Local-only: copy view-layer extra tables from $D to $S (never Neon). Point -> int lon/lat x1e5; box2d -> floor/ceil ints.
set -euo pipefail
: "${D:?}" "${S:?}"
for t in officeholder image_source location_unit officeholder_source org_source org_topic person_location person_source postal_code source_set_member source_url; do
  cols=$(psql -d "$S" -Atc "select string_agg(quote_ident(attname),',' order by attnum) from pg_attribute where attrelid='dex.$t'::regclass and attnum>0 and not attisdropped")
  sel=$(psql -d "$S" -Atc "select string_agg(case
     when '$t'='person_location' and attname='lon' then 'round(st_x(geom)*1e5)::int'
     when '$t'='person_location' and attname='lat' then 'round(st_y(geom)*1e5)::int'
     when '$t'='postal_code' and attname ~ '^bbox_' then (case when attname ~ 'min\$' then 'floor' else 'ceil' end)||'(st_'||substr(attname,6)||'(bbox)*1e5)::int'
     else quote_ident(attname) end, ',' order by attnum) from pg_attribute where attrelid='dex.$t'::regclass and attnum>0 and not attisdropped")
  psql -d "$D" -v ON_ERROR_STOP=1 -c "\copy (select $sel from dex.$t) to stdout" | psql -d "$S" -v ON_ERROR_STOP=1 -q -c "set session_replication_role=replica" -c "\copy dex.$t ($cols) from stdin"
  echo "$t $(psql -d "$D" -Atc "select count(*) from dex.$t") $(psql -d "$S" -Atc "select count(*) from dex.$t")"
done
psql -d "$S" -Atc "select pg_get_serial_sequence('dex.'||c.relname, a.attname) from pg_attribute a join pg_class c on c.oid=a.attrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='dex' and a.attidentity<>'' and c.relname in ('officeholder','image_source','location_unit','officeholder_source','org_source','org_topic','person_location','person_source','postal_code','source_set_member','source_url')" >/dev/null
psql -d "$S" -v ON_ERROR_STOP=1 -q <<'SQL'
do $$ declare r record; m bigint; begin
 for r in select c.relname t, a.attname col, pg_get_serial_sequence('dex.'||c.relname, a.attname) s from pg_attribute a join pg_class c on c.oid=a.attrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='dex' and a.attidentity<>'' loop
  execute format('select max(%I) from dex.%I', r.col, r.t) into m;
  if m is not null then perform setval(r.s, m); end if; end loop;
 for r in select conrelid::regclass rel, conname from pg_constraint where contype='f' and connamespace='dex'::regnamespace loop
  execute format('alter table %s drop constraint %I, add constraint %I %s', r.rel, r.conname, r.conname, (select pg_get_constraintdef(oid) from pg_constraint where conname=r.conname and conrelid=r.rel)); end loop; end $$;
SQL
echo "FKs revalidated: $(psql -d "$S" -Atc "select count(*) from pg_constraint where contype='f' and connamespace='dex'::regnamespace and convalidated")"
