-- 0014_church_jurisdictions_rcc.sql
-- Add the Catholic church jurisdictions (denomination, national bodies, USCCB regions,
-- ecclesiastical provinces, dioceses/eparchies) to dex as kind `church` (family institution),
-- so parishes (0015) can point at their diocese.
--
-- Input: staging table dex_stage.church_jurisdiction, filled by
--   python3 tools/churches/stage_sql.py jurisdictions | psql
-- from data/churches/rcc/jurisdictions_rcc.csv (US rows = churches_all.csv catholic rows at
-- ge0r9b/v3 047bbe86; CA rows = data/churches/rcc/dioceses_rcc_ca.csv from the CCCB list).
--
-- Production has no church: orgs and no `church` kind as of 2026-11-26 (udx046 packed the
-- church CSV at export time only). `parish` is already a GOVERNMENT kind (Louisiana parishes),
-- so church parishes are kind `church` with meta.jurisdiction_kind = 'parish' (see
-- app/tools/church_kind.py). Never use kind `parish` for churches.
--
-- org_location uses int4 degrees * 1e5. Safe to re-run: rows whose entity_id exists are skipped.
-- Test on a NON-PROD Neon branch first. Do not apply to production br-sparkling-river-b445pvqb
-- without the normal one-PR-at-a-time gate.

DO $m$
DECLARE
  v_kid int2; v_sid int2; n_before int; n_after int; n_stage int; lvl text; r record; v_nid int4; v_parent int4;
BEGIN
  IF to_regclass('dex_stage.church_jurisdiction') IS NULL THEN
    RAISE EXCEPTION '0014: dex_stage.church_jurisdiction is missing; run tools/churches/stage_sql.py first';
  END IF;

  INSERT INTO dex.kind (kind, family, label, id_prefix)
  SELECT 'church', 'institution', 'Church', 'church:'
   WHERE NOT EXISTS (SELECT 1 FROM dex.kind WHERE kind = 'church');
  SELECT kid INTO v_kid FROM dex.kind WHERE kind = 'church';

  INSERT INTO dex.topic (slug, parent_id, label, sort)
  SELECT 'institution/church', t.topic_id, 'Church', 60
    FROM dex.topic t WHERE t.slug = 'institution'
     AND NOT EXISTS (SELECT 1 FROM dex.topic x WHERE x.slug = 'institution/church');

  INSERT INTO dex.source (source_id, title, publisher, url, retrieved_at, license_id, notes)
  VALUES ('churches-rcc-jurisdictions-2026-11-26',
          'Catholic jurisdictions in the US (USCCB) and Canada (CCCB)',
          'USCCB; CCCB; ge0r9b/v3 churches_all.csv @047bbe86',
          'https://www.usccb.org/about/bishops-and-dioceses',
          DATE '2026-11-26', 'attribution',
          'US rows from churches_all.csv (USCCB bishops-and-dioceses, Census geocoder). CA rows from https://www.cccb.ca/the-church-in-canada/dioceses/ ; see data/churches/rcc/README.md')
  ON CONFLICT (source_id) DO NOTHING;
  SELECT sid INTO v_sid FROM dex.source WHERE source_id = 'churches-rcc-jurisdictions-2026-11-26';

  SELECT count(*) INTO n_before FROM dex.org WHERE kid = v_kid;
  SELECT count(*) INTO n_stage FROM dex_stage.church_jurisdiction s WHERE NOT EXISTS (SELECT 1 FROM dex.org o WHERE o.entity_id = s.church_id);

  FOREACH lvl IN ARRAY ARRAY['denomination','national_body','region','province','diocese'] LOOP
    FOR r IN SELECT s.* FROM dex_stage.church_jurisdiction s
              WHERE s.level = lvl AND NOT EXISTS (SELECT 1 FROM dex.org o WHERE o.entity_id = s.church_id)
              ORDER BY s.church_id LOOP
      SELECT nid INTO v_parent FROM dex.org WHERE entity_id = r.parent_id;
      INSERT INTO dex.org (entity_id, kid, name, country, admin1, parent_nid, website, src, meta)
      VALUES (r.church_id, v_kid, r.name, coalesce(nullif(lower(r.country),''),'zz'),
              CASE WHEN r.admin1 <> '' AND r.country <> '' THEN lower(r.country)||'-'||lower(r.admin1) END,
              v_parent, nullif(r.website,''), v_sid,
              jsonb_strip_nulls(jsonb_build_object('denomination', r.denomination, 'jurisdiction_kind', coalesce(nullif(r.jurisdiction_kind,''), r.level),
                 'rite', nullif(r.rite,''), 'church_level', r.level, 'source_url', nullif(r.source_url,''))))
      RETURNING nid INTO v_nid;
      IF v_parent IS NOT NULL THEN
        INSERT INTO dex.org_relation (child_nid, parent_nid, relation, method, src)
        VALUES (v_nid, v_parent, 'parent', 'sourced', v_sid) ON CONFLICT DO NOTHING;
      END IF;
      IF r.lat IS NOT NULL AND r.lon IS NOT NULL THEN
        INSERT INTO dex.org_location (location_key, nid, role, address, lon, lat, country, retrieved_at, src)
        VALUES ('church:'||r.church_id||':office', v_nid, 'hq_in', nullif(r.address,''),
                round(r.lon*100000)::int4, round(r.lat*100000)::int4, lower(r.country), DATE '2026-11-26', v_sid);
        UPDATE dex.org SET n_points = 1, map_bbox_xmin = round(r.lon*100000)::int4, map_bbox_ymin = round(r.lat*100000)::int4,
               map_bbox_xmax = round(r.lon*100000)::int4, map_bbox_ymax = round(r.lat*100000)::int4 WHERE nid = v_nid;
      END IF;
      INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
      VALUES ('org', r.church_id, 'insert', NULL, jsonb_build_object('name', r.name, 'kind', 'church', 'level', r.level, 'parent', r.parent_id),
              'churches-rcc-jurisdictions-2026-11-26', nullif(r.source_url,''), '0014: add Catholic jurisdiction');
    END LOOP;
  END LOOP;

  SELECT count(*) INTO n_after FROM dex.org WHERE kid = v_kid;
  IF n_after - n_before <> n_stage THEN
    RAISE EXCEPTION '0014 after-check: inserted % rows, % staged new', n_after - n_before, n_stage;
  END IF;
  IF EXISTS (SELECT 1 FROM dex_stage.church_jurisdiction s JOIN dex.org o ON o.entity_id = s.church_id
              WHERE s.parent_id <> '' AND o.parent_nid IS NULL) THEN
    RAISE EXCEPTION '0014: a jurisdiction is missing its parent';
  END IF;
  RAISE NOTICE '0014: church orgs % -> %', n_before, n_after;
END
$m$;
