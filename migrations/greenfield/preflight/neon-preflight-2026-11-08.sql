-- Gap 5 pre-import check for Ultredex Neon (cold-union-25061003, branch br-sparkling-river-b445pvqb, db neondb).
-- READ-ONLY. Run once in a single session right before the finalized import; it raises (aborts) on any surprise.
-- Do not run against Ultrevote (summer-sunset-23406707). Expected egress: < 5 KB.
\set ON_ERROR_STOP on
\if :{?expect_db}
\else
\set expect_db neondb
\endif
SELECT set_config('udx.expect_db', :'expect_db', false);
BEGIN READ ONLY;
DO $$
DECLARE n int; v int; s bigint;
BEGIN
  v := current_setting('server_version_num')::int;
  IF v < 180000 OR v >= 190000 THEN RAISE EXCEPTION 'preflight: expected PG 18, got %', v; END IF;
  IF current_database() <> current_setting('udx.expect_db') THEN RAISE EXCEPTION 'preflight: wrong database %', current_database(); END IF;
  SELECT count(*) INTO n FROM pg_namespace WHERE nspname IN ('dex','dex_api','dex_web','v3compat');
  IF n > 0 THEN RAISE EXCEPTION 'preflight: % target schema(s) already exist; never overwrite, stop and report', n; END IF;
  SELECT count(*) INTO n FROM pg_class c JOIN pg_namespace ns ON ns.oid=c.relnamespace
   WHERE ns.nspname='public' AND c.relkind IN ('r','v','m','p');
  IF n > 0 THEN RAISE EXCEPTION 'preflight: public has % relation(s); unexpected existing data, stop and report', n; END IF;
  SELECT count(*) INTO n FROM pg_available_extensions WHERE name='pg_trgm';
  IF n = 0 THEN RAISE EXCEPTION 'preflight: pg_trgm not available'; END IF;
  SELECT count(*) INTO n FROM pg_extension WHERE extname='postgis';
  IF n > 0 THEN RAISE NOTICE 'preflight: postgis is installed; draft does not need it and must not use it'; END IF;
  s := pg_database_size(current_database());
  IF s > 100*1024*1024 THEN RAISE EXCEPTION 'preflight: db already % bytes (expected ~30 MB catalog)', s; END IF;
  RAISE NOTICE 'preflight OK: PG %, db % bytes, no target schemas, public empty', v, s;
END $$;
COMMIT;
