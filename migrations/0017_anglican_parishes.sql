-- 0017_anglican_parishes.sql
-- Add Episcopal Church (US) and Anglican Church of Canada parishes / church sites as kind `church`
-- orgs (meta.jurisdiction_kind = 'parish'), each with one hq_in point so it plots on the Dex map, a
-- `parent` relation + parent_nid to its diocese (0016), and for US rows an `in_county` relation when
-- the county org exists.
--
-- Input: dex_stage.anglican_parish, filled by  python3 tools/churches/stage_anglican_sql.py parishes | psql
-- from data/churches/anglican/parishes_tec_us.csv.gz and parishes_acc_ca.csv.gz (gzip pins).
-- Requires 0016. Safe to re-run (existing entity_ids skipped).
--
-- LICENSE NOTE: rows whose source_license starts with ODbL are OpenStreetMap-derived (derivative
-- database under ODbL 1.0; keep "(c) OpenStreetMap contributors" wherever parishes are shown).
-- IRS BMF rows are US public domain; CRA rows are Open Government Licence - Canada.

DO $m$
DECLARE
  v_kid int2; s_osm int2; s_irs int2; s_cra int2; n0 int; n1 int; n_loc int; n_stage int;
BEGIN
  IF to_regclass('dex_stage.anglican_parish') IS NULL THEN
    RAISE EXCEPTION '0017: dex_stage.anglican_parish is missing; run tools/churches/stage_anglican_sql.py parishes first';
  END IF;
  SELECT kid INTO v_kid FROM dex.kind WHERE kind = 'church';
  IF v_kid IS NULL THEN RAISE EXCEPTION '0017: kind church missing; apply 0016 first'; END IF;

  INSERT INTO dex.license (license_id, name, url, commercial_ok, attribution_required, share_alike) VALUES
   ('odbl-1.0', 'Open Database License 1.0', 'https://opendatacommons.org/licenses/odbl/1-0/', true, true, true),
   ('ogl-ca-2.0', 'Open Government Licence - Canada 2.0', 'https://open.canada.ca/en/open-government-licence-canada', true, true, false)
  ON CONFLICT (license_id) DO NOTHING;

  INSERT INTO dex.source (source_id, title, publisher, url, retrieved_at, license_id, notes) VALUES
   ('anglican-parishes-osm-2026-11-26', 'Episcopal and Anglican places of worship in the US and Canada', 'OpenStreetMap contributors (osm2rdf/QLever osm-planet)',
    'https://www.openstreetmap.org/copyright', DATE '2026-11-26', 'odbl-1.0', 'amenity=place_of_worship with an episcopal/anglican denomination tag or an Episcopal/Anglican name. See data/churches/anglican/README.md'),
   ('tec-parishes-irs-bmf-2026-11-26', 'IRS Exempt Organizations Business Master File: Episcopal congregations', 'Internal Revenue Service; US Census Bureau Geocoder',
    'https://www.irs.gov/charities-non-profits/exempt-organizations-business-master-file-extract-eo-bmf', DATE '2026-11-26', 'pd', 'Congregations named Episcopal or under TEC diocesan group exemptions, not matched to an OSM building; points from the Census geocoder or ZCTA centroid'),
   ('acc-parishes-cra-2026-11-26', 'CRA List of charities, category 0030 Christianity / sub-category 0002 Anglican (2024 and 2025 identification files)', 'Canada Revenue Agency',
    'https://open.canada.ca/data/en/dataset/4b60228a-2b78-45d3-8e05-f7150b8fe8d8', DATE '2026-11-26', 'ogl-ca-2.0', 'Registered Anglican Church of Canada parishes; coordinates from an OSM name match or the GeoNames postal-code centroid (CC BY 4.0)')
  ON CONFLICT (source_id) DO NOTHING;
  SELECT sid INTO s_osm FROM dex.source WHERE source_id = 'anglican-parishes-osm-2026-11-26';
  SELECT sid INTO s_irs FROM dex.source WHERE source_id = 'tec-parishes-irs-bmf-2026-11-26';
  SELECT sid INTO s_cra FROM dex.source WHERE source_id = 'acc-parishes-cra-2026-11-26';
  IF s_osm IS NULL OR s_irs IS NULL OR s_cra IS NULL THEN RAISE EXCEPTION '0017: a parish source is missing'; END IF;

  SELECT count(*) INTO n0 FROM dex.org WHERE kid = v_kid;
  SELECT count(*) INTO n_stage FROM dex_stage.anglican_parish s WHERE NOT EXISTS (SELECT 1 FROM dex.org o WHERE o.entity_id = s.parish_id);

  CREATE TEMP TABLE _new ON COMMIT DROP AS
  SELECT s.*, d.nid AS dio_nid,
         CASE WHEN s.source_license LIKE 'ODbL%' THEN s_osm WHEN s.irs_ein <> '' AND s.source_license LIKE 'Public domain%' THEN s_irs ELSE s_cra END AS sid
    FROM dex_stage.anglican_parish s
    LEFT JOIN dex.org d ON d.entity_id = s.diocese_id
   WHERE NOT EXISTS (SELECT 1 FROM dex.org o WHERE o.entity_id = s.parish_id);

  INSERT INTO dex.org (entity_id, kid, name, country, admin1, parent_nid, website, src, meta, n_points,
                       map_bbox_xmin, map_bbox_ymin, map_bbox_xmax, map_bbox_ymax)
  SELECT n.parish_id, v_kid, n.name, lower(n.country), lower(n.country)||'-'||lower(n.admin1), n.dio_nid, CASE WHEN n.website ~* '^https?://' THEN n.website END, n.sid,
         jsonb_strip_nulls(jsonb_build_object('denomination',n.denomination,'jurisdiction_kind','parish','site_type',n.site_type,
           'confidence',nullif(n.confidence,''),'diocese_method',nullif(n.diocese_method,''),'flags',nullif(n.flags,''),'geocode',nullif(n.geocode_quality,''),
           'source_url',n.source_url,'license',n.source_license,'cra_bn',nullif(n.cra_bn,''),'irs_ein',nullif(n.irs_ein,''),'osm',nullif(n.osm_url,''))),
         1, round(n.lon*100000)::int4, round(n.lat*100000)::int4, round(n.lon*100000)::int4, round(n.lat*100000)::int4
    FROM _new n;

  INSERT INTO dex.org_location (location_key, nid, role, address, lon, lat, country, county_geoid, retrieved_at, src)
  SELECT 'anglican-parish:'||n.parish_id, o.nid, 'hq_in',
         nullif(concat_ws(', ', nullif(n.address_1,''), nullif(n.city,''), nullif(trim(n.admin1||' '||n.postal_code),'')),''),
         round(n.lon*100000)::int4, round(n.lat*100000)::int4, lower(n.country), nullif(n.county_fips,''), DATE '2026-11-26', n.sid
    FROM _new n JOIN dex.org o ON o.entity_id = n.parish_id;

  INSERT INTO dex.org_relation (child_nid, parent_nid, relation, method, src)
  SELECT o.nid, n.dio_nid, 'parent',
         (CASE WHEN n.diocese_method IN ('county_crosswalk','navajo_nation_polygon') THEN 'point_in_polygon'
               WHEN n.diocese_method IN ('name_of_diocesan_corporation','single_diocese_state','single_diocese_province','territory') THEN 'sourced'
               ELSE 'overlay' END)::dex.rel_method, n.sid
    FROM _new n JOIN dex.org o ON o.entity_id = n.parish_id
   WHERE n.dio_nid IS NOT NULL
  ON CONFLICT DO NOTHING;

  INSERT INTO dex.org_relation (child_nid, parent_nid, relation, method, src)
  SELECT o.nid, c.nid, 'in_county', 'point_in_polygon', n.sid
    FROM _new n JOIN dex.org o ON o.entity_id = n.parish_id
    JOIN dex.org c ON c.entity_id = 'county:'||n.county_fips
   WHERE n.county_fips <> ''
  ON CONFLICT DO NOTHING;

  INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
  SELECT 'org', n.parish_id, 'insert', NULL,
         jsonb_strip_nulls(jsonb_build_object('name', n.name, 'kind', 'church', 'jurisdiction_kind', 'parish', 'denomination', n.denomination, 'diocese', nullif(n.diocese_id,''))),
         CASE WHEN n.sid = s_osm THEN 'anglican-parishes-osm-2026-11-26' WHEN n.sid = s_irs THEN 'tec-parishes-irs-bmf-2026-11-26' ELSE 'acc-parishes-cra-2026-11-26' END,
         n.source_url, '0017: add Episcopal/Anglican parish'
    FROM _new n;

  SELECT count(*) INTO n1 FROM dex.org WHERE kid = v_kid;
  IF n1 - n0 <> n_stage THEN RAISE EXCEPTION '0017 after-check: % new church orgs, % staged', n1 - n0, n_stage; END IF;
  SELECT count(*) INTO n_loc FROM dex.org_location WHERE location_key LIKE 'anglican-parish:%';
  IF n_loc < n1 - n0 THEN RAISE EXCEPTION '0017: % parish points for % parishes', n_loc, n1 - n0; END IF;
  IF EXISTS (SELECT 1 FROM dex.org_location WHERE location_key LIKE 'anglican-parish:%'
              AND (lon NOT BETWEEN -18000000 AND 18000000 OR lat NOT BETWEEN -9000000 AND 9000000)) THEN
    RAISE EXCEPTION '0017: a parish point is out of range';
  END IF;
  RAISE NOTICE '0017: church orgs % -> % (% parishes added, % without a diocese)', n0, n1, n1 - n0,
    (SELECT count(*) FROM _new WHERE dio_nid IS NULL);
END
$m$;
