-- 0041_district_nces_leaid.sql
-- Backfill dex.org_ident (sch 7 = nces_leaid, pattern ^[0-9]{7}$) for the 13,184
-- school:* districts whose 7-digit key is an official NCES CCD LEA 2024-25 LEAID.
--
-- Source: NCES Common Core of Data, LEA Directory 2024-25 (v1a),
--   https://nces.ed.gov/ccd/Data/zip/ccd_lea_029_2425_w_1a_073025.zip (retrieved 2026-12-17).
--   dex.source row nces-ccd-lea-2425 already cites this file (retrieved 2026-11-04).
-- Targets Neon production's 0005 dex.change ledger (table_name, record_id, action,
-- before, after, source_id, citation_url, note).
--
-- Why: dex.id_scheme defines nces_leaid, but no district had an org_ident row for it.
-- The district entity_id is school:<key>. Of the 13,310 districts, 13,184 have a key
-- equal to a CCD 2024-25 LEAID. The other 126 (listed below) are absent from CCD
-- 2024-25 (Census pseudo-districts, DoDEA districts, CA/TN/MA secondary overlays) and
-- get no row. Every district key is 7 digits, so the value is substr(entity_id, 8).
-- The verified set is staged as district-nces-leaid-verified-2026-12-18.tsv.gz.
--
-- Adds identifier rows only. No org, id, or existing row changes; nothing is deleted.
-- Ledger: one 'insert' row per identifier added (table_name 'org_ident', record_id = the
-- district entity_id), same per-row convention as 0009 image inserts.
-- Guards: exactly 13,310 districts, exactly 126 listed exclusions present, exactly
-- 13,184 districts to cover. Idempotent: districts that already carry their nces_leaid
-- row are skipped; when none are left the file returns without writing.

\set ON_ERROR_STOP 1
BEGIN;

DO $$
DECLARE
  v_src text := 'nces-ccd-lea-2425';
  v_url text := 'https://nces.ed.gov/ccd/Data/zip/ccd_lea_029_2425_w_1a_073025.zip';
  v_sch smallint;
  n_dist int;
  n_excl int;
  n_cover int;
  n_todo int;
  n_ins int;
  n_chg int;
  n_total int;
BEGIN
  SELECT sch INTO v_sch FROM dex.id_scheme WHERE scheme = 'nces_leaid';
  IF v_sch IS NULL THEN
    RAISE EXCEPTION '0041: dex.id_scheme nces_leaid is missing';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM dex.source WHERE source_id = v_src) THEN
    RAISE EXCEPTION '0041: dex.source % is missing', v_src;
  END IF;

  -- Districts with no CCD 2024-25 LEAID (checked against the CCD 2024-25 LEA directory).
  CREATE TEMP TABLE excl (entity_id text PRIMARY KEY) ON COMMIT DROP;
  INSERT INTO excl (entity_id) VALUES
('school:0100001'),('school:0100003'),('school:0402710'),('school:0409030'),('school:0606001'),('school:0606003'),('school:0606004'),('school:0606005'),
('school:0606006'),('school:0606013'),('school:0606015'),('school:0606016'),('school:0606018'),('school:0606019'),('school:0606020'),('school:0606021'),
('school:0606022'),('school:0606025'),('school:0606026'),('school:0606028'),('school:0606031'),('school:0606034'),('school:0606037'),('school:0606038'),
('school:0606053'),('school:0606107'),('school:0699001'),('school:0699002'),('school:0699003'),('school:0699004'),('school:0699005'),('school:0699006'),
('school:0699007'),('school:0699008'),('school:0699009'),('school:0699010'),('school:0699011'),('school:0699012'),('school:0699013'),('school:0699014'),
('school:1300002'),('school:1300003'),('school:1313053'),('school:1313215'),('school:1717901'),('school:1717902'),('school:1717903'),('school:1799001'),
('school:1799002'),('school:1799003'),('school:1799004'),('school:1799005'),('school:1799006'),('school:1799007'),('school:1799008'),('school:2100078'),
('school:2100079'),('school:2121001'),('school:2121002'),('school:2121004'),('school:2121005'),('school:2382001'),('school:2382002'),('school:2382003'),
('school:2382004'),('school:2382005'),('school:2382006'),('school:2382007'),('school:2382008'),('school:2382009'),('school:2382010'),('school:2382011'),
('school:2382012'),('school:2382013'),('school:2522222'),('school:2525002'),('school:2525003'),('school:2525005'),('school:2525006'),('school:2525007'),
('school:2525008'),('school:2525009'),('school:2525010'),('school:2525012'),('school:2525013'),('school:2525014'),('school:2525015'),('school:2599001'),
('school:2631830'),('school:2727001'),('school:3333009'),('school:3434001'),('school:4013380'),('school:4029760'),('school:4107880'),('school:4500005'),
('school:4500006'),('school:4545013'),('school:4545079'),('school:4700078'),('school:4747001'),('school:4747002'),('school:4747029'),('school:4747031'),
('school:4747033'),('school:4747034'),('school:4747073'),('school:4747077'),('school:4747079'),('school:4747107'),('school:4747108'),('school:4747123'),
('school:4747143'),('school:4747149'),('school:4747187'),('school:4747189'),('school:4848285'),('school:5099001'),('school:5099002'),('school:5099003'),
('school:5099004'),('school:5100022'),('school:5100023'),('school:5100036'),('school:5101190'),('school:5101230');
  SELECT count(*) INTO n_excl FROM excl;
  IF n_excl <> 126 THEN
    RAISE EXCEPTION '0041: expected 126 excluded districts, listed %', n_excl;
  END IF;

  CREATE TEMP TABLE dist ON COMMIT DROP AS
  SELECT o.nid, o.entity_id, substr(o.entity_id, 8) AS leaid
    FROM dex.org o JOIN dex.kind k USING (kid)
   WHERE k.kind IN ('school_unified','school_elementary','school_secondary');
  SELECT count(*) INTO n_dist FROM dist;
  IF n_dist <> 13310 THEN
    RAISE EXCEPTION '0041: expected 13310 school districts, found %', n_dist;
  END IF;
  IF EXISTS (SELECT 1 FROM dist WHERE entity_id !~ '^school:[0-9]{7}$') THEN
    RAISE EXCEPTION '0041: a district entity_id is not school: plus 7 digits';
  END IF;
  IF (SELECT count(*) FROM excl e JOIN dist d USING (entity_id)) <> 126 THEN
    RAISE EXCEPTION '0041: a listed excluded district is missing';
  END IF;

  CREATE TEMP TABLE cover ON COMMIT DROP AS
  SELECT d.* FROM dist d WHERE NOT EXISTS (SELECT 1 FROM excl e WHERE e.entity_id = d.entity_id);
  SELECT count(*) INTO n_cover FROM cover;
  IF n_cover <> 13184 THEN
    RAISE EXCEPTION '0041: expected 13184 districts with a CCD LEAID, found %', n_cover;
  END IF;

  IF EXISTS (SELECT 1 FROM cover c JOIN dex.org_ident i ON i.sch = v_sch AND i.value = c.leaid
              WHERE i.nid <> c.nid) THEN
    RAISE EXCEPTION '0041: a LEAID is already attached to a different org';
  END IF;
  IF EXISTS (SELECT 1 FROM cover c JOIN dex.org_ident i ON i.sch = v_sch AND i.nid = c.nid
              WHERE i.value <> c.leaid) THEN
    RAISE EXCEPTION '0041: a district already has a different nces_leaid';
  END IF;

  CREATE TEMP TABLE todo ON COMMIT DROP AS
  SELECT c.* FROM cover c
   WHERE NOT EXISTS (SELECT 1 FROM dex.org_ident i WHERE i.sch = v_sch AND i.nid = c.nid AND i.value = c.leaid);
  SELECT count(*) INTO n_todo FROM todo;
  IF n_todo = 0 THEN
    RAISE NOTICE '0041: all 13184 districts already have their nces_leaid; no-op';
    RETURN;
  END IF;

  INSERT INTO dex.org_ident (sch, value, nid)
  SELECT v_sch, leaid, nid FROM todo ORDER BY leaid;
  GET DIAGNOSTICS n_ins = ROW_COUNT;

  INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
  SELECT 'org_ident', entity_id, 'insert', NULL,
         jsonb_build_object('scheme', 'nces_leaid', 'value', leaid),
         v_src, v_url,
         'District NCES LEAID backfill (0041): CCD LEA directory 2024-25 LEAID, retrieved 2026-12-17'
    FROM todo ORDER BY leaid;
  GET DIAGNOSTICS n_chg = ROW_COUNT;

  IF n_ins <> n_todo OR n_chg <> n_todo THEN
    RAISE EXCEPTION '0041: expected % identifier and ledger rows, got % and %', n_todo, n_ins, n_chg;
  END IF;

  SELECT count(*) INTO n_total
    FROM cover c JOIN dex.org_ident i ON i.nid = c.nid AND i.sch = v_sch AND i.value = c.leaid;
  IF n_total <> 13184 THEN
    RAISE EXCEPTION '0041 after-check failed: % of 13184 districts carry their nces_leaid', n_total;
  END IF;
  IF EXISTS (SELECT 1 FROM excl e JOIN dist d USING (entity_id) JOIN dex.org_ident i ON i.nid = d.nid AND i.sch = v_sch) THEN
    RAISE EXCEPTION '0041 after-check failed: an excluded district got an nces_leaid';
  END IF;
END $$;

COMMIT;
