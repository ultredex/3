-- Read-only post-import verification: per dex table, row count and order-independent row hash.
-- Output is one short line per table (~36 lines, < 4 KB egress). Diff against manifest-2026-11-08.tsv.
\set ON_ERROR_STOP on
BEGIN READ ONLY;
SELECT string_agg(format('SELECT %L||E''\t''||count(*)||E''\t''||coalesce(md5(string_agg(h, '''' ORDER BY h)),''-'') FROM (SELECT md5(x::text) h FROM dex.%I x) s', c.relname, c.relname), E' UNION ALL ' ORDER BY c.relname)
  FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='dex' AND c.relkind='r'
\gexec
COMMIT;
