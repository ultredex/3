-- 0038_church_jurisdictions_seed.sql
-- Seed validated Catholic (USCCB + CCCB) and Episcopal/Anglican (TEC + ACC) church
-- jurisdictions into dex as kind `church` (family `institution`).
--
-- Input: staging table dex_stage.church_jurisdiction, loaded by
--   python3 data/churches/stage_churches_jurisdictions.py | psql
--
-- Design & guardrails:
-- - NEVER uses government kind `parish` (kid=13, UK civil parishes). All church rows use
--   kind `church` with meta.jurisdiction_kind in ('denomination','national_body','region','province','diocese').
-- - Public IDs are forever; closed/merged dioceses (e.g. church:tec-bethlehem) are kept with valid_to.
-- - Every row has an official denominational source_url, as_of date, dex.org.src, dex.org_source,
--   and dex.change entry. Zero Wikipedia URLs, zero country='zz' rows, zero duplicates.
-- - Idempotent: safe to re-run (skips existing entity_id rows).
-- - TEST ON A NON-PROD NEON BRANCH ONLY. Never apply to production br-sparkling-river-b445pvqb
--   outside the normal Fixer/Sizer PR gate.

DO $m$
DECLARE
  v_kid int2;
  v_sid_rcc int2;
  v_sid_ang int2;
  v_sid int2;
  v_src_id text;
  n_before int;
  n_after int;
  n_stage int;
  lvl text;
  r record;
  v_nid int4;
  v_parent int4;
BEGIN
  IF to_regclass('dex_stage.church_jurisdiction') IS NULL THEN
    RAISE EXCEPTION '0038: dex_stage.church_jurisdiction is missing; run stage_churches_jurisdictions.py first';
  END IF;

  INSERT INTO dex.kind (kind, family, label, id_prefix)
  SELECT 'church', 'institution', 'Church', 'church:'
   WHERE NOT EXISTS (SELECT 1 FROM dex.kind WHERE kind = 'church');
  SELECT kid INTO v_kid FROM dex.kind WHERE kind = 'church';

  INSERT INTO dex.topic (slug, parent_id, label, sort)
  SELECT 'institution/church', t.topic_id, 'Church', 60
    FROM dex.topic t
   WHERE t.slug = 'institution'
     AND NOT EXISTS (SELECT 1 FROM dex.topic x WHERE x.slug = 'institution/church');

  INSERT INTO dex.source (source_id, title, publisher, url, retrieved_at, license_id, notes)
  VALUES (
    'churches-rcc-jurisdictions-2026-12-17',
    'Catholic jurisdictions in the US (USCCB) and Canada (CCCB)',
    'USCCB; CCCB',
    'https://www.usccb.org/about/bishops-and-dioceses/all-dioceses',
    DATE '2026-12-17',
    'attribution',
    'Validated 318 Catholic jurisdictions (US USCCB + CA CCCB Latin dioceses, Eastern eparchies, Military Ordinariate). All source URLs verified HTTP 200 on 2026-12-17.'
  )
  ON CONFLICT (source_id) DO NOTHING;
  SELECT sid INTO v_sid_rcc FROM dex.source WHERE source_id = 'churches-rcc-jurisdictions-2026-12-17';

  INSERT INTO dex.source (source_id, title, publisher, url, retrieved_at, license_id, notes)
  VALUES (
    'churches-anglican-jurisdictions-2026-12-17',
    'Episcopal Church (TEC) and Anglican Church of Canada (ACC) jurisdictions',
    'The Episcopal Church (Office of the General Convention, Episcopal Asset Map); Anglican Church of Canada',
    'https://www.episcopalassetmap.org/dioceses',
    DATE '2026-12-17',
    'attribution',
    'Validated 154 Episcopal/Anglican jurisdictions (TEC US/international + ACC Canada). Includes Jan 1 2026 Bethlehem->Susquehanna reunification lifecycle dates. All source URLs verified HTTP 200 on 2026-12-17.'
  )
  ON CONFLICT (source_id) DO NOTHING;
  SELECT sid INTO v_sid_ang FROM dex.source WHERE source_id = 'churches-anglican-jurisdictions-2026-12-17';

  SELECT count(*) INTO n_before FROM dex.org WHERE kid = v_kid;
  SELECT count(*) INTO n_stage
    FROM dex_stage.church_jurisdiction s
   WHERE NOT EXISTS (SELECT 1 FROM dex.org o WHERE o.entity_id = s.church_id);

  FOREACH lvl IN ARRAY ARRAY['denomination','national_body','region','province','diocese'] LOOP
    FOR r IN
      SELECT s.*
        FROM dex_stage.church_jurisdiction s
       WHERE s.level = lvl
         AND NOT EXISTS (SELECT 1 FROM dex.org o WHERE o.entity_id = s.church_id)
       ORDER BY s.church_id
    LOOP
      IF r.denomination = 'catholic' THEN
        v_sid := v_sid_rcc;
        v_src_id := 'churches-rcc-jurisdictions-2026-12-17';
      ELSE
        v_sid := v_sid_ang;
        v_src_id := 'churches-anglican-jurisdictions-2026-12-17';
      END IF;

      v_parent := NULL;
      IF r.parent_id IS NOT NULL AND r.parent_id <> '' THEN
        SELECT nid INTO v_parent FROM dex.org WHERE entity_id = r.parent_id;
        IF v_parent IS NULL THEN
          RAISE EXCEPTION '0038: missing parent_id % for %', r.parent_id, r.church_id;
        END IF;
      END IF;

      INSERT INTO dex.org (
        entity_id, kid, name, country, admin1, parent_nid, website,
        valid_from, valid_to, src, meta
      )
      VALUES (
        r.church_id,
        v_kid,
        r.name,
        lower(r.country),
        CASE WHEN coalesce(r.admin1, '') <> '' AND coalesce(r.country, '') <> ''
             THEN lower(r.country) || '-' || lower(r.admin1) END,
        v_parent,
        nullif(r.website, ''),
        r.valid_from,
        r.valid_to,
        v_sid,
        jsonb_strip_nulls(jsonb_build_object(
          'denomination', r.denomination,
          'jurisdiction_kind', coalesce(nullif(r.jurisdiction_kind, ''), r.level),
          'rite', nullif(r.rite, ''),
          'church_level', r.level,
          'source_url', r.source_url,
          'as_of', to_char(r.as_of_date, 'YYYY-MM-DD'),
          'notes', nullif(r.notes, '')
        ))
      )
      RETURNING nid INTO v_nid;

      INSERT INTO dex.org_source (nid, sid, ord)
      VALUES (v_nid, v_sid, 1)
      ON CONFLICT DO NOTHING;

      IF v_parent IS NOT NULL THEN
        INSERT INTO dex.org_relation (child_nid, parent_nid, relation, method, src)
        VALUES (v_nid, v_parent, 'parent', 'sourced', v_sid)
        ON CONFLICT DO NOTHING;
      END IF;

      IF r.lat IS NOT NULL AND r.lon IS NOT NULL THEN
        INSERT INTO dex.org_location (
          location_key, nid, role, address, lon, lat, country, retrieved_at, src
        )
        VALUES (
          r.church_id || ':office',
          v_nid,
          'hq_in',
          nullif(r.address, ''),
          round(r.lon * 100000)::int4,
          round(r.lat * 100000)::int4,
          lower(r.country),
          r.as_of_date,
          v_sid
        )
        ON CONFLICT (location_key) DO NOTHING;

        UPDATE dex.org
           SET n_points = 1,
               map_bbox_xmin = round(r.lon * 100000)::int4,
               map_bbox_ymin = round(r.lat * 100000)::int4,
               map_bbox_xmax = round(r.lon * 100000)::int4,
               map_bbox_ymax = round(r.lat * 100000)::int4
         WHERE nid = v_nid;
      END IF;

      INSERT INTO dex.change (
        table_name, record_id, action, before, after, source_id, citation_url, note
      )
      VALUES (
        'org',
        r.church_id,
        'insert',
        NULL,
        jsonb_build_object(
          'name', r.name,
          'kind', 'church',
          'denomination', r.denomination,
          'level', r.level,
          'parent', nullif(r.parent_id, ''),
          'as_of', to_char(r.as_of_date, 'YYYY-MM-DD')
        ),
        v_src_id,
        r.source_url,
        '0038: add validated church jurisdiction'
      );
    END LOOP;
  END LOOP;

  SELECT count(*) INTO n_after FROM dex.org WHERE kid = v_kid;
  IF n_after - n_before <> n_stage THEN
    RAISE EXCEPTION '0038 after-check: inserted % rows, expected %', n_after - n_before, n_stage;
  END IF;
  IF EXISTS (
    SELECT 1 FROM dex_stage.church_jurisdiction s
    JOIN dex.org o ON o.entity_id = s.church_id
    WHERE coalesce(s.parent_id, '') <> '' AND o.parent_nid IS NULL
  ) THEN
    RAISE EXCEPTION '0038 after-check: a jurisdiction is missing its parent_nid';
  END IF;
  IF EXISTS (
    SELECT 1 FROM dex.org WHERE kid = v_kid AND country = 'zz'
  ) THEN
    RAISE EXCEPTION '0038 after-check: found church row with country=zz';
  END IF;

  RAISE NOTICE '0038: church orgs % -> % (inserted %)', n_before, n_after, n_after - n_before;
END
$m$;
