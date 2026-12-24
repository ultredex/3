-- 0019_hq_county_geoid.sql
-- Dater item 4 (handoff/09-db-cleanup-queue.md, from handoff/08-db-findings.md):
-- two non-retracted US hq_in rows have a null county_geoid:
--   wikidata-p159:Q864407  The Home Depot
--   wikidata-p159:Q598884  Hilton Hotels & Resorts
--
-- Both rows were loaded from Wikidata truthy P159 (wdt:P159) plus that place's
-- P625, rounded to 5 decimals and stored as int4 degrees * 1e5
-- (tools/verify/build_fixes.py, tools/apply_corrections.sql).
-- dex.change is the 0005 editor ledger. One 'update' row, changed field only.
--
-- wikidata-p159:Q864407 The Home Depot
--   Truthy P159 on revision 2549541757 (2026-09-26, the last revision before the
--   2026-10-29 HQ load) is Q484247 Cobb County. The older Atlanta statement
--   (Q23556) is deprecated. Cobb County's P625 is 33.94 N, 84.58 W, the same
--   point as the U.S. Census Bureau county centroid rounded to 0.01 degree
--   (CENTLAT +33.9415403, CENTLON -084.5766944). Stored lon/lat: -8458000 / 3394000.
--   The statement's street-address qualifier is 2455 Paces Ferry Road, Atlanta, GA 30339.
--   Census Geocoder (Public_AR_Current / Current_Current), retrieved 2026-11-27:
--     coordinate -84.58, 33.94 -> Counties GEOID 13067, Cobb County, Georgia
--     that street address -> 2455 PACES FERRY RD SE, ATLANTA, GA, 30339, GEOID 13067
--   The statement also cites the Census 2020 county block map for c13067_cobb.
--   Set county_geoid to 13067 only while it is null and the stored point is that
--   Cobb County coordinate.
--
-- wikidata-p159:Q598884 Hilton Hotels & Resorts
--   Truthy P159 on revision 2549154462 (2026-09-25) is Q1439 Texas, the state.
--   Its only P625 is 31 N, 100 W with precision 1 degree: a state centroid.
--   Census Geocoder puts that coordinate in Menard County (48327) only because
--   a state centroid lands somewhere. That is not a headquarters county.
--   county_geoid stays null.
--
-- A second run matches nothing and writes nothing. No id changes.
-- Do not apply to production from this file alone; apply on a local copy first.

\set ON_ERROR_STOP 1
BEGIN;

DO $m$
DECLARE
  v_lon int;
  v_lat int;
  n int;
BEGIN
  SELECT lon, lat
    INTO v_lon, v_lat
    FROM dex.org_location
   WHERE location_key = 'wikidata-p159:Q864407'
     AND county_geoid IS NULL
     AND NOT retracted
     AND country = 'us'
     AND role::text = 'hq_in';

  IF NOT FOUND THEN
    RAISE NOTICE '0019: 0 target HQ rows with a null county_geoid; no-op';
    RETURN;
  END IF;

  IF v_lon IS DISTINCT FROM -8458000 OR v_lat IS DISTINCT FROM 3394000 THEN
    RAISE NOTICE '0019: wikidata-p159:Q864407 left null; stored lon/lat is not the Cobb County point';
    RETURN;
  END IF;

  INSERT INTO dex.source (source_id, title, publisher, url, retrieved_at, notes)
  VALUES (
    'census-geocoder-cobb-2026-11-27',
    'Census Geocoder county for the Home Depot headquarters point',
    'U.S. Census Bureau',
    'https://geocoding.geo.census.gov/geocoder/geographies/coordinates?x=-84.58&y=33.94&benchmark=Public_AR_Current&vintage=Current_Current&format=json',
    DATE '2026-11-27',
    'Public_AR_Current / Current_Current, retrieved 2026-11-27. Coordinate -84.58, 33.94 (Wikidata Q484247 P625, stored as lon/lat -8458000/3394000) returns Counties GEOID 13067, Cobb County, Georgia. The same vintage matches the P159 street-address qualifier 2455 Paces Ferry Road, Atlanta, GA 30339 to 2455 PACES FERRY RD SE, ATLANTA, GA, 30339, also GEOID 13067. Wikidata Q598884 P159 is the state of Texas (Q1439) at 31 N, 100 W, precision 1 degree; that county stays null.'
  )
  ON CONFLICT (source_id) DO NOTHING;

  UPDATE dex.org_location
     SET county_geoid = '13067'
   WHERE location_key = 'wikidata-p159:Q864407'
     AND county_geoid IS NULL
     AND NOT retracted
     AND country = 'us'
     AND role::text = 'hq_in'
     AND lon = -8458000
     AND lat = 3394000;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN
    RAISE EXCEPTION '0019: expected to set county_geoid on wikidata-p159:Q864407, updated %', n;
  END IF;

  INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
  VALUES (
    'org_location',
    'wikidata-p159:Q864407',
    'update',
    jsonb_build_object('county_geoid', NULL),
    jsonb_build_object('county_geoid', '13067'),
    'census-geocoder-cobb-2026-11-27',
    'https://geocoding.geo.census.gov/geocoder/geographies/coordinates?x=-84.58&y=33.94&benchmark=Public_AR_Current&vintage=Current_Current&format=json',
    '0019: Home Depot HQ point -84.58, 33.94 is Cobb County, Georgia (Census GEOID 13067). Hilton wikidata-p159:Q598884 stays null (P159 is the state of Texas).'
  );

  IF EXISTS (
    SELECT 1 FROM dex.org_location
     WHERE location_key = 'wikidata-p159:Q864407'
       AND btrim(county_geoid::text) IS DISTINCT FROM '13067'
  ) THEN
    RAISE EXCEPTION '0019: Home Depot county_geoid is not 13067';
  END IF;

  IF EXISTS (
    SELECT 1 FROM dex.org_location
     WHERE location_key = 'wikidata-p159:Q598884'
       AND county_geoid IS NULL
  ) THEN
    RAISE NOTICE '0019: wikidata-p159:Q598884 left null; headquarters place is the state of Texas';
  END IF;

  RAISE NOTICE '0019: updated 1 org_location';
END
$m$;

COMMIT;
