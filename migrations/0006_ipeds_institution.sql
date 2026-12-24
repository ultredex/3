-- 0006_ipeds_institution.sql
-- Cleanup item 7 (DESIGN §11 open decision 5): IPEDS colleges get kind `institution`.
-- Adapted 2026-12-18 for Neon production's 0005 dex.change editor ledger
-- (table_name, record_id, action, before, after, source_id, citation_url, note).
-- The earlier version wrote the 0001 ledger columns (effective, subject, op, batch),
-- which do not exist on Neon, so it could not be applied there. The retype itself,
-- its guards, and its after-checks are unchanged.
--
-- What it does, in one transaction:
--   1. Makes sure dex.kind 'institution' lists the `ipeds:` id prefix (already true on
--      the loaded kinds, so this is a no-op there; kept so the rule is explicit).
--   2. Logs one dex.change row per retyped org: table_name 'org', record_id = entity_id,
--      action 'update', before/after hold only the kind that changed (same convention as
--      0009 and 0023). source_id is 'v3-neon-2026-10-20', the source the `ipeds:` ids came
--      from. citation_url is the HD2024 file this repo already cites for IPEDS institutions:
--      https://nces.ed.gov/ipeds/datacenter/data/HD2024.zip
--      (tools/apply_corrections.sql source ipeds-hd2024-2026-10-29;
--       tools/verify/build_fixes.py IPEDS_URL). dex.source.url for v3-neon-2026-10-20 is
--      null. note names the batch ipeds-institution-20261119, the type, and the confidence,
--      which the 0001 version kept in batch and in after.
--   3. Retypes every `ipeds:` org that is kind company or nonprofit to kind institution.
-- Ids do not change, so no dex.redirect rows are needed.
-- Uses only data already in the DB: the `ipeds:` entity_id (each one matches its own
-- org_ident ipeds value) from source v3-neon-2026-10-20.
-- Guards: raises unless the counts are 1,901 company + 549 nonprofit and 0 other.
-- When 0 company + 0 nonprofit + 0 other are left, it returns without writing, so a
-- rerun is a no-op and psql exits 0. Any other count raises and the transaction rolls back.
-- After-checks on the apply path: 0 ipeds: orgs outside institution, 0 company prefix
-- mismatches, 2,450 ipeds: institutions, and 2,450 ledger rows with a citation.
-- 0008 is no longer needed after this file: citation_url is written here.

\set ON_ERROR_STOP 1
BEGIN;

DO $$
DECLARE
  n_company int;
  n_nonprofit int;
  n_other int;
  n_outside int;
  n_company_mismatch int;
  n_inst int;
  n_change int;
  n_cited int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM dex.kind WHERE kind = 'institution' AND family = 'institution') THEN
    RAISE EXCEPTION '0006: dex.kind institution (family institution) is missing';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM dex.source WHERE source_id = 'v3-neon-2026-10-20') THEN
    RAISE EXCEPTION '0006: dex.source v3-neon-2026-10-20 is missing';
  END IF;

  SELECT count(*) FILTER (WHERE k.kind = 'company'),
         count(*) FILTER (WHERE k.kind = 'nonprofit'),
         count(*) FILTER (WHERE k.kind NOT IN ('company', 'nonprofit', 'institution'))
    INTO n_company, n_nonprofit, n_other
    FROM dex.org o JOIN dex.kind k USING (kid)
   WHERE o.entity_id LIKE 'ipeds:%';

  -- Nothing left to retype (a rerun, or an empty copy). Do not raise.
  IF n_company = 0 AND n_nonprofit = 0 AND n_other = 0 THEN
    RAISE NOTICE '0006: 0 ipeds: orgs left to retype; no-op';
    RETURN;
  END IF;

  IF n_company <> 1901 OR n_nonprofit <> 549 OR n_other <> 0 THEN
    RAISE EXCEPTION '0006: expected 1901 company + 549 nonprofit ipeds: orgs (0 other), found % + % (% other)',
      n_company, n_nonprofit, n_other;
  END IF;

  -- 1. institution owns the ipeds: prefix (no-op when already listed).
  UPDATE dex.kind
     SET id_prefix = CASE WHEN id_prefix IS NULL OR id_prefix = '' THEN 'ipeds:'
                          ELSE id_prefix || ' / ipeds:' END
   WHERE kind = 'institution'
     AND 'ipeds:' <> ALL (string_to_array(coalesce(id_prefix, ''), ' / '));

  -- 2. Audit log, one row per org, in the 0005 dex.change shape.
  INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
  SELECT 'org', o.entity_id, 'update',
         jsonb_build_object('kind', k.kind),
         jsonb_build_object('kind', 'institution'),
         'v3-neon-2026-10-20',
         'https://nces.ed.gov/ipeds/datacenter/data/HD2024.zip',
         'IPEDS institution retype (ipeds-institution-20261119): kind ' || k.kind
           || ' -> institution; type ipeds_institution; confidence high; effective 2026-11-19'
    FROM dex.org o JOIN dex.kind k USING (kid)
   WHERE o.entity_id LIKE 'ipeds:%' AND k.kind IN ('company', 'nonprofit')
   ORDER BY o.entity_id;
  GET DIAGNOSTICS n_change = ROW_COUNT;
  IF n_change <> 2450 THEN
    RAISE EXCEPTION '0006: expected 2450 dex.change rows, inserted %', n_change;
  END IF;

  -- 3. Retype.
  UPDATE dex.org o
     SET kid = (SELECT kid FROM dex.kind WHERE kind = 'institution')
    FROM dex.kind k
   WHERE k.kid = o.kid
     AND o.entity_id LIKE 'ipeds:%'
     AND k.kind IN ('company', 'nonprofit');

  -- After-checks: 0 ipeds: orgs outside institution, 0 company prefix mismatches.
  SELECT count(*) INTO n_outside
    FROM dex.org o JOIN dex.kind k USING (kid)
   WHERE o.entity_id LIKE 'ipeds:%' AND k.kind <> 'institution';
  SELECT count(*) INTO n_company_mismatch
    FROM dex.org o JOIN dex.kind k USING (kid)
   WHERE k.kind = 'company'
     AND NOT EXISTS (SELECT 1 FROM unnest(string_to_array(k.id_prefix, ' / ')) p
                      WHERE o.entity_id LIKE p || '%');
  SELECT count(*) INTO n_inst
    FROM dex.org o JOIN dex.kind k USING (kid)
   WHERE k.kind = 'institution' AND o.entity_id LIKE 'ipeds:%';
  SELECT count(*) INTO n_cited
    FROM dex.change
   WHERE table_name = 'org' AND action = 'update'
     AND note LIKE 'IPEDS institution retype (ipeds-institution-20261119)%'
     AND citation_url = 'https://nces.ed.gov/ipeds/datacenter/data/HD2024.zip';
  IF n_outside <> 0 OR n_company_mismatch <> 0 OR n_inst <> 2450 OR n_cited <> 2450 THEN
    RAISE EXCEPTION '0006 after-check failed: % ipeds outside institution, % company prefix mismatches, % ipeds institutions, % cited ledger rows',
      n_outside, n_company_mismatch, n_inst, n_cited;
  END IF;
END $$;

COMMIT;
