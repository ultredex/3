-- 0016_church_jurisdictions_anglican.sql
-- Add the Episcopal Church (TEC) and Anglican Church of Canada (ACC) jurisdictions to dex as kind
-- `church` (family institution): denomination, national body, provinces, dioceses. Parishes (0017)
-- point at these dioceses.
--
-- Input: dex_stage.anglican_jurisdiction, filled by
--   python3 tools/churches/stage_anglican_sql.py jurisdictions | psql
-- from data/churches/anglican/jurisdictions_anglican.csv (TEC rows = churches_all.csv episcopal rows at
-- ge0r9b/v3 047bbe86 + church:tec-bethlehem; ACC rows = tools/churches/acc_dioceses_seed.py).
--
-- Independent of 0014: creates kind `church` and topic institution/church only if they are missing
-- (same definition as 0014). Church parishes are kind `church`, never the government kind `parish`.
-- Safe to re-run. Test on a NON-PROD Neon branch first; never apply to production
-- br-sparkling-river-b445pvqb outside the normal one-PR-at-a-time gate.

DO $m$
DECLARE
  v_kid int2; v_sid int2; n_before int; n_after int; n_stage int; lvl text; r record; v_nid int4; v_parent int4;
BEGIN
  IF to_regclass('dex_stage.anglican_jurisdiction') IS NULL THEN
    RAISE EXCEPTION '0016: dex_stage.anglican_jurisdiction is missing; run tools/churches/stage_anglican_sql.py jurisdictions first';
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
  VALUES ('churches-anglican-jurisdictions-2026-11-26',
          'Episcopal Church (TEC) and Anglican Church of Canada jurisdictions',
          'The Episcopal Church (Office of the General Convention, Episcopal Asset Map); Anglican Church of Canada; ge0r9b/v3 churches_all.csv @047bbe86',
          'https://www.anglican.ca/about/ccc/',
          DATE '2026-11-26', 'attribution',
          'TEC rows from churches_all.csv plus church:tec-bethlehem; ACC provinces and dioceses from anglican.ca. See data/churches/anglican/README.md')
  ON CONFLICT (source_id) DO NOTHING;
  SELECT sid INTO v_sid FROM dex.source WHERE source_id = 'churches-anglican-jurisdictions-2026-11-26';

  SELECT count(*) INTO n_before FROM dex.org WHERE kid = v_kid;
  SELECT count(*) INTO n_stage FROM dex_stage.anglican_jurisdiction s WHERE NOT EXISTS (SELECT 1 FROM dex.org o WHERE o.entity_id = s.church_id);

  FOREACH lvl IN ARRAY ARRAY['denomination','national_body','province','diocese'] LOOP
    FOR r IN SELECT s.* FROM dex_stage.anglican_jurisdiction s
              WHERE s.level = lvl AND NOT EXISTS (SELECT 1 FROM dex.org o WHERE o.entity_id = s.church_id)
              ORDER BY s.church_id LOOP
      SELECT nid INTO v_parent FROM dex.org WHERE entity_id = r.parent_id;
      INSERT INTO dex.org (entity_id, kid, name, country, admin1, parent_nid, website, src, meta)
      VALUES (r.church_id, v_kid, r.name, coalesce(nullif(lower(r.country),''),'zz'),
              CASE WHEN r.admin1 <> '' AND r.country <> '' THEN lower(r.country)||'-'||lower(r.admin1) END,
              v_parent, CASE WHEN r.website ~* '^https?://' THEN r.website END, v_sid,
              jsonb_strip_nulls(jsonb_build_object('denomination', r.denomination, 'jurisdiction_kind', coalesce(nullif(r.jurisdiction_kind,''), r.level),
                 'church_level', r.level, 'source_url', nullif(r.source_url,''))))
      RETURNING nid INTO v_nid;
      IF v_parent IS NOT NULL THEN
        INSERT INTO dex.org_relation (child_nid, parent_nid, relation, method, src)
        VALUES (v_nid, v_parent, 'parent', 'sourced', v_sid) ON CONFLICT DO NOTHING;
      END IF;
      IF r.lat IS NOT NULL AND r.lon IS NOT NULL THEN
        INSERT INTO dex.org_location (location_key, nid, role, address, lon, lat, country, retrieved_at, src)
        VALUES ('church:'||r.church_id||':office', v_nid, 'hq_in', nullif(concat_ws(', ', nullif(r.address,''), nullif(r.city,''), nullif(r.admin1,'')),''),
                round(r.lon*100000)::int4, round(r.lat*100000)::int4, coalesce(nullif(lower(r.country),''),'zz'), DATE '2026-11-26', v_sid);
        UPDATE dex.org SET n_points = 1, map_bbox_xmin = round(r.lon*100000)::int4, map_bbox_ymin = round(r.lat*100000)::int4,
               map_bbox_xmax = round(r.lon*100000)::int4, map_bbox_ymax = round(r.lat*100000)::int4 WHERE nid = v_nid;
      END IF;
      INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
      VALUES ('org', r.church_id, 'insert', NULL, jsonb_build_object('name', r.name, 'kind', 'church', 'level', r.level, 'parent', r.parent_id),
              'churches-anglican-jurisdictions-2026-11-26', nullif(r.source_url,''), '0016: add Episcopal/Anglican jurisdiction');
    END LOOP;
  END LOOP;

  SELECT count(*) INTO n_after FROM dex.org WHERE kid = v_kid;
  IF n_after - n_before <> n_stage THEN
    RAISE EXCEPTION '0016 after-check: inserted % rows, % staged new', n_after - n_before, n_stage;
  END IF;
  IF EXISTS (SELECT 1 FROM dex_stage.anglican_jurisdiction s JOIN dex.org o ON o.entity_id = s.church_id
              WHERE s.parent_id <> '' AND o.parent_nid IS NULL) THEN
    RAISE EXCEPTION '0016: a jurisdiction is missing its parent';
  END IF;
  RAISE NOTICE '0016: church orgs % -> %', n_before, n_after;
END
$m$;
