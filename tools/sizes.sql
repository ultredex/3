select c.relname, c.reltuples::int8 as rows, round(pg_relation_size(c.oid)/1048576.0,2) heap_mb, round(pg_indexes_size(c.oid)/1048576.0,2) idx_mb,
  round((pg_total_relation_size(c.oid)-pg_relation_size(c.oid)-pg_indexes_size(c.oid))/1048576.0,2) toast_mb, round(pg_total_relation_size(c.oid)/1048576.0,2) total_mb
from pg_class c join pg_namespace n on n.oid=relnamespace where nspname='dex' and relkind='r' order by pg_total_relation_size(c.oid) desc;
select 'TOTAL dex', round(sum(pg_total_relation_size(c.oid))/1048576.0,2) from pg_class c join pg_namespace n on n.oid=relnamespace where nspname='dex' and relkind='r';
