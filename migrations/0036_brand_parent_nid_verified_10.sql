-- 0036_brand_parent_nid_verified_10.sql
-- Cleanup queue item #10: backfill dex.org.parent_nid for 38 current brands that already have a single
-- verified active parent_org edge in dex.org_relation (12 official-site-sourced + 26 wholly-owned US
-- grocery/retail supermarket brands from wikidata-verify-2026-10-29).
--
-- Scope (audited 2026-12-18 against production Neon br-sparkling-river-b445pvqb):
--   * Production has 1,065 current brands with parent_nid IS NULL (624 have a single active parent_org/brand_of edge).
--   * Excluded: 30 Marriott edges (handled by draft PR #272 / 0033), 530 unverified companies-bot edges,
--     and 26 wikidata-verify edges that are JVs, minority stakes, or recent divestitures (e.g., Winn-Dixie,
--     GetGo, Cox Communications, Arelion, Moldcell, STET, TPG Telecom/Vodafone, Vodafone Idea, Inwi, True Corp).
--   * Every one of these 38 rows already carries an active parent_org edge in dex.org_relation to the exact
--     same current parent_nid; this migration populates dex.org.parent_nid so profiles and UdxPar display it.
--   * Nothing deleted, no public ID changes, no redirects needed. Idempotent rerun is a no-op.
--   * Numbering: 0036 (independent of 0031, 0032, 0033, 0034, 0035).

\set ON_ERROR_STOP 1
BEGIN;

DO $$
BEGIN
  IF to_regclass('dex.source') IS NULL OR to_regclass('dex.change') IS NULL
     OR to_regclass('dex.org') IS NULL OR to_regclass('dex.org_relation') IS NULL THEN
    RAISE EXCEPTION '0036: not an Ultredex dex schema';
  END IF;
END $$;

DROP TABLE IF EXISTS pg_temp.bp_map;
CREATE TEMP TABLE bp_map (
  child_eid text PRIMARY KEY,
  parent_eid text NOT NULL,
  edge_src text NOT NULL,
  child_nid int,
  parent_nid int,
  old_parent int
) ON COMMIT DROP;

INSERT INTO bp_map (child_eid, parent_eid, edge_src) VALUES
  ('wikidata:Q1591889', 'wikidata:Q18712620', 'v3gaps-companies-official-2026-11-02'),
  ('wikidata:Q2078880', 'wikidata:Q624375', 'v3gaps-companies-official-2026-11-02'),
  ('wikidata:Q259340', 'usd:9641187a-18cd-53f7-aa89-8662bd79cbc3', 'v3gaps-companies-official-2026-11-02'),
  ('wikidata:Q3268010', 'wikidata:Q2836957', 'v3gaps-companies-official-2026-11-02'),
  ('wikidata:Q5465282', 'wikidata:Q153417', 'wikidata-verify-2026-10-29'),
  ('wikidata:Q5495932', 'wikidata:Q153417', 'wikidata-verify-2026-10-29'),
  ('wikidata:Q5276954', 'wikidata:Q153417', 'wikidata-verify-2026-10-29'),
  ('wikidata:Q5506547', 'wikidata:Q153417', 'wikidata-verify-2026-10-29'),
  ('wikidata:Q7265425', 'wikidata:Q153417', 'wikidata-verify-2026-10-29'),
  ('wikidata:Q6412065', 'wikidata:Q153417', 'wikidata-verify-2026-10-29'),
  ('wikidata:Q7371288', 'wikidata:Q153417', 'wikidata-verify-2026-10-29'),
  ('wikidata:Q3929820', 'wikidata:Q153417', 'wikidata-verify-2026-10-29'),
  ('wikidata:Q4849080', 'wikidata:Q5276954', 'wikidata-verify-2026-10-29'),
  ('wikidata:Q5123299', 'wikidata:Q153417', 'wikidata-verify-2026-10-29'),
  ('wikidata:Q7544856', 'wikidata:Q153417', 'wikidata-verify-2026-10-29'),
  ('wikidata:Q7156587', 'wikidata:Q153417', 'wikidata-verify-2026-10-29'),
  ('wikidata:Q115350320', 'wikidata:Q17108901', 'wikidata-verify-2026-10-29'),
  ('wikidata:Q341975', 'wikidata:Q2831861', 'wikidata-verify-2026-10-29'),
  ('wikidata:Q578387', 'wikidata:Q2831861', 'wikidata-verify-2026-10-29'),
  ('wikidata:Q7941609', 'wikidata:Q2831861', 'wikidata-verify-2026-10-29'),
  ('wikidata:Q17108901', 'wikidata:Q2831861', 'wikidata-verify-2026-10-29'),
  ('wikidata:Q115350331', 'wikidata:Q17108901', 'wikidata-verify-2026-10-29'),
  ('wikidata:Q3178470', 'wikidata:Q2831861', 'wikidata-verify-2026-10-29'),
  ('wikidata:Q119405196', 'wikidata:Q17108901', 'wikidata-verify-2026-10-29'),
  ('wikidata:Q1508234', 'wikidata:Q2831861', 'companies-official-2026-11-02'),
  ('wikidata:Q5638683', 'wikidata:Q2831861', 'wikidata-verify-2026-10-29'),
  ('wikidata:Q1972120', 'wikidata:Q483551', 'wikidata-verify-2026-10-29'),
  ('wikidata:Q98550869', 'wikidata:Q1522721', 'wikidata-verify-2026-10-29'),
  ('wikidata:Q112922067', 'wikidata:Q7286970', 'wikidata-verify-2026-10-29'),
  ('wikidata:Q4866786', 'wikidata:Q7286970', 'wikidata-verify-2026-10-29'),
  ('wikidata:Q130253202', 'wikidata:Q4866786', 'wikidata-verify-2026-10-29'),
  ('wikidata:Q110209230', 'wikidata:Q2940968', 'official-site-20261109:9d2633ea6a'),
  ('wikidata:Q123269534', 'wikidata:Q6450420', 'official-site-20261109:4799ff351f'),
  ('wikidata:Q4733292', 'wikidata:Q75851666', 'official-site-20261109:8acbd6558f'),
  ('wikidata:Q64128179', 'wikidata:Q7194412', 'official-site-20261109:95cb85cf0a'),
  ('wikidata:Q64149010', 'wikidata:Q16974822', 'official-site-20261109:6f5d952683'),
  ('wikidata:Q64224605', 'wikidata:Q319642', 'official-site-20261109:bdc461fd8f'),
  ('wikidata:Q7271689', 'wikidata:Q19604459', 'official-site-20261109:e389b0bb32');

DO $$
DECLARE
  c_src constant text := 'brand-parent-nid-verified-10-2026-12-18';
  n_found int;
  n_bad int;
  n_updated int := 0;
  r record;
BEGIN
  UPDATE bp_map m SET child_nid = o.nid, old_parent = o.parent_nid
    FROM dex.org o JOIN dex.kind k ON k.kid = o.kid
   WHERE o.entity_id = m.child_eid AND k.kind = 'brand' AND o.valid_to IS NULL;
  UPDATE bp_map m SET parent_nid = p.nid
    FROM dex.org p
   WHERE p.entity_id = m.parent_eid AND p.valid_to IS NULL;

  SELECT count(*) INTO n_found FROM bp_map WHERE child_nid IS NOT NULL AND parent_nid IS NOT NULL;
  IF n_found <> 38 THEN
    RAISE EXCEPTION '0036: matched % of 38 verified brand->parent pairs; wrong database?', n_found;
  END IF;

  SELECT count(*) INTO n_bad FROM bp_map WHERE old_parent IS NOT NULL AND old_parent <> parent_nid;
  IF n_bad > 0 THEN
    RAISE EXCEPTION '0036: % brands already have a different parent_nid; not overwritten', n_bad;
  END IF;

  SELECT count(*) INTO n_bad
    FROM bp_map m
   WHERE NOT EXISTS (
     SELECT 1 FROM dex.org_relation x
      WHERE x.child_nid = m.child_nid AND x.parent_nid = m.parent_nid AND x.relation::text = 'parent_org'
   );
  IF n_bad > 0 THEN
    RAISE EXCEPTION '0036: % brands lack their expected dex.org_relation parent_org edge', n_bad;
  END IF;

  INSERT INTO dex.source (source_id, title, publisher, url, retrieved_at, license_id, notes)
  VALUES (
    c_src,
    'Ultredex cleanup queue #10 verified brand parent_nid backfill from existing official/Wikidata org_relation edges',
    'Ultredex Companies Audit',
    NULL,
    '2026-12-18',
    NULL,
    'Populates dex.org.parent_nid on 38 current brands from verified existing parent_org edges (12 official-site-sourced + 26 wholly-owned US grocery/retail supermarket brands). Excludes Marriott (0033), companies-bot, JVs, and recent divestitures.'
  ) ON CONFLICT (source_id) DO NOTHING;

  FOR r IN SELECT * FROM bp_map WHERE old_parent IS NULL ORDER BY child_eid LOOP
    UPDATE dex.org SET parent_nid = r.parent_nid WHERE nid = r.child_nid AND parent_nid IS NULL;
    INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
    VALUES ('org', r.child_eid, 'update',
            jsonb_build_object('parent_entity_id', NULL),
            jsonb_build_object('parent_entity_id', r.parent_eid),
            c_src,
            (SELECT s.url FROM dex.source s WHERE s.source_id = r.edge_src),
            '0036 (#10): set parent_nid -> ' || r.parent_eid || ' from existing verified parent_org edge (source ' || r.edge_src || ').');
    n_updated := n_updated + 1;
  END LOOP;

  SELECT count(*) INTO n_found FROM bp_map m JOIN dex.org o ON o.nid = m.child_nid WHERE o.parent_nid = m.parent_nid;
  IF n_found <> 38 THEN
    RAISE EXCEPTION '0036: after-check failed: % of 38 brands linked', n_found;
  END IF;
  RAISE NOTICE '0036: updated % brands (total 38 linked to verified parent_nid)', n_updated;
END $$;

COMMIT;
