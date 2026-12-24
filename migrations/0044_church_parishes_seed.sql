-- church_parishes_seed.sql
-- Seed validated Catholic (US + CA), Episcopal (TEC US), and Anglican (ACC CA) parishes
-- into dex as kind `church` (family `institution`), meta.jurisdiction_kind = 'parish'
-- and meta.church_level = 'parish'.
--
-- Input: staging table dex_stage.church_parish, loaded by:
--   python3 stage_churches_parishes.py churches_parishes_validated.csv.gz | psql "$DATABASE_URL" -v ON_ERROR_STOP=1
--
-- Prerequisites:
-- - Validated 472 church jurisdictions must already be loaded (kind='church', kid=35).
--
-- Design & guardrails:
-- - NEVER uses government kind `parish` (kid=13, UK civil parishes). All church rows use
--   kind `church` with meta.jurisdiction_kind = 'parish' and meta.church_level = 'parish'.
-- - Zero broken parents: every row's parent_id must resolve to an existing dex.org row
--   (40 active former Bethlehem parishes re-parented to church:tec-susquehanna effective
--   2026-01-01; 243 US territory RCC parishes in PR/GU/MP/AS parented to church:rcc until
--   CEP/CEPAC territory dioceses are added).
-- - Zero country='zz' rows, zero blank admin1 rows, zero duplicate entity_ids, zero double
--   location_key prefixes (uses parish_id || ':site').
-- - 100% dex.org_source, dex.org_location, dex.org_relation, and dex.change (0005 ledger)
--   coverage with verified source_url and as_of date.
-- - Idempotent: safe to re-run (existing entity_ids are skipped; 0 new rows on Run #2).
-- - LICENSE NOTE: rows from OpenStreetMap (odbl-1.0) require "(c) OpenStreetMap contributors"
--   attribution wherever parishes are shown; CRA rows are Open Government Licence - Canada 2.0;
--   IRS EO BMF rows are US Government public domain (pd).
-- - TEST ON A NON-PROD NEON BRANCH ONLY. Never apply to production br-sparkling-river-b445pvqb
--   outside the normal Fixer/Sizer PR gate.

DO $m$
DECLARE
  v_kid int2;
  s_rcc_osm int2;
  s_rcc_cra int2;
  s_ang_osm int2;
  s_tec_irs int2;
  s_acc_cra int2;
  n_before int;
  n_stage int;
  n_after int;
  n_missing_parent int;
  n_bad_country int;
  n_bad_coords int;
BEGIN
  IF to_regclass('dex_stage.church_parish') IS NULL THEN
    RAISE EXCEPTION 'church_parishes_seed: dex_stage.church_parish is missing; run stage_churches_parishes.py first';
  END IF;

  SELECT kid INTO v_kid FROM dex.kind WHERE kind = 'church';
  IF v_kid IS NULL THEN
    RAISE EXCEPTION 'church_parishes_seed: kind church missing; apply church jurisdictions seed first';
  END IF;

  INSERT INTO dex.license (license_id, name, url, commercial_ok, attribution_required, share_alike) VALUES
    ('odbl-1.0', 'Open Database License 1.0', 'https://opendatacommons.org/licenses/odbl/1-0/', true, true, true),
    ('ogl-ca-2.0', 'Open Government Licence - Canada 2.0', 'https://open.canada.ca/en/open-government-licence-canada', true, true, false)
  ON CONFLICT (license_id) DO NOTHING;

  INSERT INTO dex.source (source_id, title, publisher, url, retrieved_at, license_id, notes) VALUES
    ('rcc-parishes-osm-2026-11-26',
     'Catholic places of worship in the US and Canada',
     'OpenStreetMap contributors (osm2rdf/QLever osm-planet)',
     'https://www.openstreetmap.org/copyright',
     DATE '2026-11-26',
     'odbl-1.0',
     'Validated Catholic parish/church sites from OpenStreetMap (US + CA).'),
    ('rcc-parishes-cra-2026-11-26',
     'CRA List of charities, category 0030 Christianity / sub-category 0005 Catholic (2024 and 2025 identification files)',
     'Canada Revenue Agency',
     'https://open.canada.ca/data/en/dataset/4b60228a-2b78-45d3-8e05-f7150b8fe8d8',
     DATE '2026-11-26',
     'ogl-ca-2.0',
     'Registered Catholic parishes in Canada; coordinates from OSM building match or GeoNames postal-code centroid (CC BY 4.0).'),
    ('anglican-parishes-osm-2026-11-26',
     'Episcopal and Anglican places of worship in the US and Canada',
     'OpenStreetMap contributors (osm2rdf/QLever osm-planet)',
     'https://www.openstreetmap.org/copyright',
     DATE '2026-11-26',
     'odbl-1.0',
     'Validated Episcopal (US) and Anglican (CA) parish/church sites from OpenStreetMap.'),
    ('tec-parishes-irs-bmf-2026-11-26',
     'IRS Exempt Organizations Business Master File (EO BMF) Episcopal parishes',
     'Internal Revenue Service',
     'https://www.irs.gov/charities-non-profits/exempt-organizations-business-master-file-extract-eo-bmf',
     DATE '2026-11-26',
     'pd',
     'IRS EO BMF Episcopal parish records in the US; geocoded to Census TIGER / ZIP centroids.'),
    ('acc-parishes-cra-2026-11-26',
     'CRA List of charities, category 0030 Christianity / sub-category 0001 Anglican (2024 and 2025 identification files)',
     'Canada Revenue Agency',
     'https://open.canada.ca/data/en/dataset/4b60228a-2b78-45d3-8e05-f7150b8fe8d8',
     DATE '2026-11-26',
     'ogl-ca-2.0',
     'Registered Anglican Church of Canada parishes; coordinates from OSM building match or GeoNames postal-code centroid (CC BY 4.0).')
  ON CONFLICT (source_id) DO NOTHING;

  SELECT sid INTO s_rcc_osm FROM dex.source WHERE source_id = 'rcc-parishes-osm-2026-11-26';
  SELECT sid INTO s_rcc_cra FROM dex.source WHERE source_id = 'rcc-parishes-cra-2026-11-26';
  SELECT sid INTO s_ang_osm FROM dex.source WHERE source_id = 'anglican-parishes-osm-2026-11-26';
  SELECT sid INTO s_tec_irs FROM dex.source WHERE source_id = 'tec-parishes-irs-bmf-2026-11-26';
  SELECT sid INTO s_acc_cra FROM dex.source WHERE source_id = 'acc-parishes-cra-2026-11-26';

  -- Pre-flight integrity checks on staged data
  SELECT count(*) INTO n_bad_country
    FROM dex_stage.church_parish
   WHERE lower(coalesce(country, '')) IN ('', 'zz')
      OR coalesce(admin1, '') = '';
  IF n_bad_country > 0 THEN
    RAISE EXCEPTION 'church_parishes_seed: % staged rows have blank/zz country or blank admin1', n_bad_country;
  END IF;

  SELECT count(*) INTO n_bad_coords
    FROM dex_stage.church_parish
   WHERE lat NOT BETWEEN -90 AND 90
      OR lon NOT BETWEEN -180 AND 180
      OR (abs(lat) < 0.01 AND abs(lon) < 0.01);
  IF n_bad_coords > 0 THEN
    RAISE EXCEPTION 'church_parishes_seed: % staged rows have invalid or null-island coordinates', n_bad_coords;
  END IF;

  SELECT count(*) INTO n_before FROM dex.org WHERE kid = v_kid;

  CREATE TEMP TABLE _new_parishes ON COMMIT DROP AS
  SELECT
    s.*,
    p.nid AS parent_nid,
    CASE s.source_key
      WHEN 'rcc_osm' THEN s_rcc_osm
      WHEN 'rcc_cra' THEN s_rcc_cra
      WHEN 'ang_osm' THEN s_ang_osm
      WHEN 'tec_irs' THEN s_tec_irs
      WHEN 'acc_cra' THEN s_acc_cra
    END AS sid,
    CASE s.source_key
      WHEN 'rcc_osm' THEN 'rcc-parishes-osm-2026-11-26'
      WHEN 'rcc_cra' THEN 'rcc-parishes-cra-2026-11-26'
      WHEN 'ang_osm' THEN 'anglican-parishes-osm-2026-11-26'
      WHEN 'tec_irs' THEN 'tec-parishes-irs-bmf-2026-11-26'
      WHEN 'acc_cra' THEN 'acc-parishes-cra-2026-11-26'
    END AS source_id_text
  FROM dex_stage.church_parish s
  LEFT JOIN dex.org p ON p.entity_id = s.parent_id
  WHERE NOT EXISTS (SELECT 1 FROM dex.org o WHERE o.entity_id = s.parish_id);

  SELECT count(*) INTO n_stage FROM _new_parishes;

  SELECT count(*) INTO n_missing_parent FROM _new_parishes WHERE parent_nid IS NULL;
  IF n_missing_parent > 0 THEN
    RAISE EXCEPTION 'church_parishes_seed: % staged parishes have unresolved parent_id', n_missing_parent;
  END IF;

  IF EXISTS (SELECT 1 FROM _new_parishes WHERE sid IS NULL) THEN
    RAISE EXCEPTION 'church_parishes_seed: unknown source_key in dex_stage.church_parish';
  END IF;

  -- 1. Insert new parishes into dex.org
  INSERT INTO dex.org (
    entity_id, kid, name, country, admin1, parent_nid, website, src, meta,
    n_points, map_bbox_xmin, map_bbox_ymin, map_bbox_xmax, map_bbox_ymax
  )
  SELECT
    n.parish_id,
    v_kid,
    n.name,
    lower(n.country),
    lower(n.country) || '-' || lower(n.admin1),
    n.parent_nid,
    CASE WHEN n.website ~* '^https?://' THEN n.website END,
    n.sid,
    jsonb_strip_nulls(jsonb_build_object(
      'denomination', n.denomination,
      'jurisdiction_kind', 'parish',
      'church_level', 'parish',
      'site_type', nullif(n.site_type, ''),
      'rite', nullif(n.rite, ''),
      'confidence', nullif(n.confidence, ''),
      'diocese_method', nullif(n.diocese_method, ''),
      'geocode', nullif(n.geocode_quality, ''),
      'flags', nullif(n.flags, ''),
      'as_of', to_char(n.as_of, 'YYYY-MM-DD'),
      'cra_bn', nullif(n.cra_bn, ''),
      'irs_ein', nullif(n.irs_ein, ''),
      'osm', nullif(n.osm_url, '')
    )),
    1,
    round(n.lon * 100000)::int4,
    round(n.lat * 100000)::int4,
    round(n.lon * 100000)::int4,
    round(n.lat * 100000)::int4
  FROM _new_parishes n;

  -- 2. Insert dex.org_source (100% coverage)
  INSERT INTO dex.org_source (nid, sid, ord)
  SELECT o.nid, n.sid, 1
    FROM _new_parishes n
    JOIN dex.org o ON o.entity_id = n.parish_id
  ON CONFLICT DO NOTHING;

  -- 3. Insert dex.org_location with clean location_key (parish_id || ':site', no double prefix)
  INSERT INTO dex.org_location (
    location_key, nid, role, address, lon, lat, country, county_geoid, retrieved_at, src
  )
  SELECT
    n.parish_id || ':site',
    o.nid,
    'hq_in',
    nullif(concat_ws(', ', nullif(n.address_1, ''), nullif(n.city, ''), nullif(trim(n.admin1 || ' ' || n.postal_code), '')), ''),
    round(n.lon * 100000)::int4,
    round(n.lat * 100000)::int4,
    lower(n.country),
    nullif(n.county_fips, ''),
    n.as_of,
    n.sid
  FROM _new_parishes n
  JOIN dex.org o ON o.entity_id = n.parish_id
  ON CONFLICT (location_key) DO NOTHING;

  -- 4. Insert parent relation
  INSERT INTO dex.org_relation (child_nid, parent_nid, relation, method, src)
  SELECT
    o.nid,
    n.parent_nid,
    'parent',
    (CASE
       WHEN n.diocese_method IN ('county_crosswalk', 'diocese_polygon', 'diocese_polygon_nearest', 'navajo_nation_polygon')
         THEN 'point_in_polygon'
       WHEN n.diocese_method LIKE 'name_of_%'
         OR n.diocese_method IN ('single_diocese_state', 'single_diocese_province', 'territory')
         THEN 'sourced'
       ELSE 'overlay'
     END)::dex.rel_method,
    n.sid
  FROM _new_parishes n
  JOIN dex.org o ON o.entity_id = n.parish_id
  ON CONFLICT DO NOTHING;

  -- 5. Insert in_county relation for US rows whose county org exists
  INSERT INTO dex.org_relation (child_nid, parent_nid, relation, method, src)
  SELECT
    o.nid,
    c.nid,
    'in_county',
    'point_in_polygon',
    n.sid
  FROM _new_parishes n
  JOIN dex.org o ON o.entity_id = n.parish_id
  JOIN dex.org c ON c.entity_id = 'county:' || n.county_fips
  WHERE n.county_fips <> ''
  ON CONFLICT DO NOTHING;

  -- 6. Insert 0005 ledger rows into dex.change
  INSERT INTO dex.change (
    table_name, record_id, action, before, after, source_id, citation_url, note
  )
  SELECT
    'org',
    n.parish_id,
    'insert',
    NULL,
    jsonb_strip_nulls(jsonb_build_object(
      'name', n.name,
      'kind', 'church',
      'jurisdiction_kind', 'parish',
      'church_level', 'parish',
      'denomination', n.denomination,
      'parent_id', n.parent_id,
      'country', lower(n.country),
      'admin1', lower(n.country) || '-' || lower(n.admin1),
      'as_of', to_char(n.as_of, 'YYYY-MM-DD')
    )),
    n.source_id_text,
    n.source_url,
    'church_parishes_seed: add validated parish'
  FROM _new_parishes n;

  -- Post-flight checks
  SELECT count(*) INTO n_after FROM dex.org WHERE kid = v_kid;
  IF n_after - n_before <> n_stage THEN
    RAISE EXCEPTION 'church_parishes_seed: expected % new church orgs, got %', n_stage, n_after - n_before;
  END IF;

  RAISE NOTICE 'church_parishes_seed: church orgs % -> % (% parishes added)', n_before, n_after, n_stage;
END
$m$;
