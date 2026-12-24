-- 0008_ipeds_ledger_source_url.sql
-- Documented no-op on the 0005 dex.change ledger (Neon production).
--
-- 0008 filled after.source_url on the IPEDS institution retype ledger written by the
-- earlier 0006, which used the 0001 ledger shape (subject / op / batch). The 0006
-- adapted on 2026-12-18 writes the 0005 shape and sets dex.change.citation_url to
-- https://nces.ed.gov/ipeds/datacenter/data/HD2024.zip on every retype row, so there
-- is nothing left for 0008 to fill. The file keeps its number (nothing numbered is
-- removed) and stays safe to run in sequence.
--
-- On the 0005 ledger (no batch column) this file writes nothing. It only checks that
-- every 0006 retype row has the HD2024 citation, and raises if one does not.
-- On the 0001 ledger (batch column present, local master ultredex_main) it keeps the
-- original behavior below unchanged.

\set ON_ERROR_STOP 1
BEGIN;

DO $$
DECLARE
  v_url text;
  n_null int;
  n_upd int;
  n_rows int;
  n_uncited int;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'dex' AND table_name = 'change' AND column_name = 'batch'
  ) THEN
    SELECT count(*),
           count(*) FILTER (WHERE citation_url IS DISTINCT FROM 'https://nces.ed.gov/ipeds/datacenter/data/HD2024.zip')
      INTO n_rows, n_uncited
      FROM dex.change
     WHERE table_name = 'org' AND action = 'update'
       AND note LIKE 'IPEDS institution retype (ipeds-institution-20261119)%';
    IF n_uncited <> 0 THEN
      RAISE EXCEPTION '0008: % of % 0006 retype ledger rows lack the HD2024 citation_url', n_uncited, n_rows;
    END IF;
    RAISE NOTICE '0008: 0005 ledger; % 0006 retype rows already cite HD2024; no-op', n_rows;
    RETURN;
  END IF;

  -- Original 0008 behavior, only on the 0001 ledger (has batch).
  EXECUTE $q$
    SELECT count(*) FROM dex.change
     WHERE batch = 'ipeds-institution-20261119'
       AND (after->>'source_url') IS NULL
  $q$ INTO n_null;

  IF n_null = 0 THEN
    RAISE NOTICE '0008: 0 ipeds-institution-20261119 rows with a null source_url; no-op';
    RETURN;
  END IF;

  SELECT nullif(url, '') INTO v_url
    FROM dex.source
   WHERE source_id = 'v3-neon-2026-10-20';

  IF v_url IS NULL THEN
    v_url := 'https://nces.ed.gov/ipeds/datacenter/data/HD2024.zip';
  END IF;

  EXECUTE $q$
    UPDATE dex.change
       SET after = jsonb_set(after, '{source_url}', to_jsonb($1), true)
     WHERE batch = 'ipeds-institution-20261119'
       AND (after->>'source_url') IS NULL
  $q$ USING v_url;
  GET DIAGNOSTICS n_upd = ROW_COUNT;

  IF n_upd <> n_null THEN
    RAISE EXCEPTION '0008: expected to fill % rows, updated %', n_null, n_upd;
  END IF;

  RAISE NOTICE '0008: filled source_url on % ipeds-institution-20261119 rows (%)', n_upd, v_url;
END $$;

COMMIT;
