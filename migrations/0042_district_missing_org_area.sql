-- 0042_district_missing_org_area.sql
-- Give the 4 school districts that have no dex.org_area row a primary area, using the
-- same stub convention as the other 13,306 districts: one dex.geo_unit on plan 4
-- (us-school-unified-2024), unit_key = the district's 7-digit key, has_geom=false
-- (polygons come from the geo/tile pipeline, DESIGN.md), linked by dex.org_area role
-- 'primary', and dex.org.n_areas = 1.
--
--   school:1743966  St. Anne Unit District 24 (IL)            Census 2026 UNSD GEOID 1743966
--   school:3480370  Henry Hudson Regional School District (NJ) Census 2026 UNSD GEOID 3480370
--   school:3170470  Sandy Creek Schools (NE)                 Census 2026 UNSD GEOID 3176390
--   school:3100175  Lawrence-Nelson Public Schools (NE)      Census 2026 UNSD GEOID 3172700
--
-- The two NE districts are keyed by their NCES LEAID, which differs from the Census
-- GEOID. Existing NE districts in the same situation (school:3100096 Friend, school:3100133
-- Exeter-Milligan) are also keyed by LEAID, so unit_key follows that convention.
-- No geo_unit exists today for any of 1743966, 3480370, 3170470, 3100175, 3176390, 3172700.
--
-- Sources: NCES CCD LEA Directory 2024-25 (districts exist, LEAID),
--   https://nces.ed.gov/ccd/Data/zip/ccd_lea_029_2425_w_1a_073025.zip (dex.source nces-ccd-lea-2425);
--   Census 2026 Gazetteer unified school districts (names, GEOIDs),
--   https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2026_Gazetteer/2026_Gaz_unsd_national.zip
--   (retrieved 2026-12-17).
-- Adds rows only; nothing is deleted. Ledger: one 'insert' per geo_unit, one 'insert' per
-- org_area, one 'update' per org.n_areas. Idempotent: rerun finds 0 missing and returns.

\set ON_ERROR_STOP 1
BEGIN;

DO $$
DECLARE
  v_src text := 'nces-ccd-lea-2425';
  v_url text := 'https://nces.ed.gov/ccd/Data/zip/ccd_lea_029_2425_w_1a_073025.zip';
  v_plan smallint;
  n_missing int;
  n_done int;
  n int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM dex.source WHERE source_id = v_src) THEN
    RAISE EXCEPTION '0042: dex.source % is missing', v_src;
  END IF;
  SELECT plan_id INTO v_plan FROM dex.geo_plan WHERE slug = 'us-school-unified-2024';
  IF v_plan IS NULL THEN
    RAISE EXCEPTION '0042: geo_plan us-school-unified-2024 is missing';
  END IF;

  CREATE TEMP TABLE want (entity_id text PRIMARY KEY, census_geoid text) ON COMMIT DROP;
  INSERT INTO want (entity_id, census_geoid) VALUES
    ('school:1743966', '1743966'),
    ('school:3480370', '3480370'),
    ('school:3170470', '3176390'),
    ('school:3100175', '3172700');

  IF (SELECT count(*) FROM want w JOIN dex.org o USING (entity_id)
        JOIN dex.kind k USING (kid) WHERE k.kind = 'school_unified') <> 4 THEN
    RAISE EXCEPTION '0042: expected the 4 listed unified school districts';
  END IF;

  SELECT count(*) INTO n_missing
    FROM dex.org o JOIN dex.kind k USING (kid)
   WHERE k.kind IN ('school_unified','school_elementary','school_secondary')
     AND NOT EXISTS (SELECT 1 FROM dex.org_area a WHERE a.nid = o.nid);

  SELECT count(*) INTO n_done
    FROM want w JOIN dex.org o USING (entity_id)
    JOIN dex.geo_unit g ON g.plan_id = v_plan AND g.unit_key = substr(o.entity_id, 8)
    JOIN dex.org_area a ON a.nid = o.nid AND a.unit_id = g.unit_id AND a.role = 'primary';

  IF n_missing = 0 AND n_done = 4 THEN
    RAISE NOTICE '0042: all 4 districts already have their primary area; no-op';
    RETURN;
  END IF;
  IF n_missing <> 4 OR n_done <> 0 OR EXISTS (
       SELECT 1 FROM dex.org o JOIN dex.kind k USING (kid)
        WHERE k.kind IN ('school_unified','school_elementary','school_secondary')
          AND NOT EXISTS (SELECT 1 FROM dex.org_area a WHERE a.nid = o.nid)
          AND o.entity_id NOT IN (SELECT entity_id FROM want)) THEN
    RAISE EXCEPTION '0042: unexpected state: % districts missing an area, % of the 4 already linked', n_missing, n_done;
  END IF;
  IF EXISTS (SELECT 1 FROM want w JOIN dex.geo_unit g ON g.unit_key IN (substr(w.entity_id, 8), w.census_geoid)) THEN
    RAISE EXCEPTION '0042: a geo_unit already exists for one of the keys or Census GEOIDs';
  END IF;

  CREATE TEMP TABLE made ON COMMIT DROP AS
  WITH ins AS (
    INSERT INTO dex.geo_unit (plan_id, unit_key, name, country, admin1, has_geom)
    SELECT v_plan, substr(o.entity_id, 8), o.name, o.country, o.admin1, false
      FROM want w JOIN dex.org o USING (entity_id)
     ORDER BY o.entity_id
    RETURNING unit_id, unit_key, name
  )
  SELECT i.unit_id, i.unit_key, o.nid, o.entity_id, w.census_geoid
    FROM ins i JOIN dex.org o ON o.entity_id = 'school:' || i.unit_key
    JOIN want w ON w.entity_id = o.entity_id;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 4 THEN RAISE EXCEPTION '0042: expected 4 geo_unit rows, got %', n; END IF;

  INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
  SELECT 'geo_unit', 'us-school-unified-2024:' || unit_key, 'insert', NULL,
         jsonb_build_object('unit_id', unit_id, 'plan', 'us-school-unified-2024', 'unit_key', unit_key, 'has_geom', false),
         v_src, v_url,
         'District missing area (0042): stub geo_unit for ' || entity_id || '; Census 2026 UNSD GEOID ' || census_geoid
    FROM made;

  INSERT INTO dex.org_area (nid, unit_id, role, src)
  SELECT m.nid, m.unit_id, 'primary', s.sid FROM made m JOIN dex.source s ON s.source_id = v_src;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 4 THEN RAISE EXCEPTION '0042: expected 4 org_area rows, got %', n; END IF;

  INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
  SELECT 'org_area', entity_id, 'insert', NULL,
         jsonb_build_object('unit_id', unit_id, 'unit_key', unit_key, 'role', 'primary'),
         v_src, v_url,
         'District missing area (0042): primary area link; Census 2026 UNSD GEOID ' || census_geoid
    FROM made;

  UPDATE dex.org o SET n_areas = 1 FROM made m WHERE o.nid = m.nid AND o.n_areas IS NULL;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 4 THEN RAISE EXCEPTION '0042: expected 4 org.n_areas updates, got %', n; END IF;

  INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
  SELECT 'org', entity_id, 'update', jsonb_build_object('n_areas', NULL), jsonb_build_object('n_areas', 1),
         v_src, v_url, 'District missing area (0042): n_areas set to match the new primary area'
    FROM made;

  SELECT count(*) INTO n_missing
    FROM want w JOIN dex.org o USING (entity_id) JOIN dex.kind k USING (kid)
   WHERE k.kind IN ('school_unified','school_elementary','school_secondary')
     AND NOT EXISTS (SELECT 1 FROM dex.org_area a WHERE a.nid = o.nid);
  IF n_missing <> 0 THEN
    RAISE EXCEPTION '0042 after-check failed: % districts still missing an area', n_missing;
  END IF;
END $$;

COMMIT;
