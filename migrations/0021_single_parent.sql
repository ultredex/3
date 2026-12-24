-- 0021_single_parent.sql
-- Four orgs have more than one active parent (handoff/09-db-cleanup-queue.md item 6).
-- Each keeps the one current Wikidata P749 parent. The other parent edges are closed.
--
-- Where a parent lives:
--   dex.org.parent_nid          the primary parent (0001: "extra parents in org_relation")
--   dex.org_relation            one row per edge. relation parent / parent_org is a parent.
-- 0003 dropped org_relation.valid_from and valid_to because every value was null, and said
-- those columns come back when we start filling them. dex_api.v1_org_relation still emits
-- a typed null for valid_to. This migration adds valid_to back and sets it on the extra
-- edges. Rows stay. Nothing is hard-deleted (handoff/01-rules.md: close with valid_to).
-- An active parent edge is valid_to IS NULL.
--
-- The four children and both of their parent_org edges are in
-- app/review/udx045-brand-country.csv. The published parent map in app/public/app.js
-- (UdxPar, one parent per child, from parent_nid) is:
--   wikidata:Q136654852 Access Wireless  -> wikidata:Q153417 Kroger
--   wikidata:Q136655445 Spectrum Mobile  -> wikidata:Q2961234 Charter Communications
--   wikidata:Q16846423 Kroger Wireless   -> wikidata:Q153417 Kroger
--   wikidata:Q61889291 Xfinity Mobile    -> wikidata:Q919641 Verizon
--
-- Wikidata entity JSON, retrieved 2026-11-27 (wbgetentities, claims P749). Each item has
-- one P749 statement, rank normal, no preferred-rank statement, no end-time qualifier.
-- A lone normal-rank statement is the current truthy parent. The target is already a Dex org.
-- No new entity id is created.
--
--   Q136654852 Access Wireless. P749 = Q16846423 Kroger Wireless.
--     Kroger Wireless P355 lists Q136654852. Kroger (Q153417) is P749 of Kroger Wireless,
--     so it is the grandparent. T-Mobile US (Q3511885) is not P749.
--     Close both current edges. Add parent_org to Kroger Wireless. Set parent_nid to it.
--   Q136655445 Spectrum Mobile. P749 = Q7805197 Spectrum.
--     Spectrum is in Dex (udx045 brand-country row) and its P749 is Charter (Q2961234).
--     Charter is the grandparent. Verizon (Q919641) is not P749.
--     Close both current edges. Add parent_org to Spectrum. Set parent_nid to it.
--   Q16846423 Kroger Wireless. P749 = Q153417 Kroger, which is already parent_nid.
--     Close the T-Mobile US edge. Leave parent_nid.
--   Q61889291 Xfinity Mobile. P749 = Q5151002 Xfinity, already a parent_org edge.
--     Close the Verizon edge. parent_nid is Verizon; set it to Xfinity.
--
-- Only these four entity ids are written, and only while that child still has more than
-- one active parent or parent_org edge and the P749 org exists. A second run matches
-- nothing and writes nothing. No id changes and no redirects.
-- export_snapshot.py still reads every org_relation row and forces the dates to null
-- (the 0003 comment in that file). This migration does not change the exporter or the bundle.
-- Do not apply to production from this file alone; apply on a local copy first.

\set ON_ERROR_STOP 1
BEGIN;

DO $col$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'dex' AND table_name = 'org_relation' AND column_name = 'valid_to'
  ) THEN
    ALTER TABLE dex.org_relation ADD COLUMN valid_to date;
  END IF;
END
$col$;

DO $m$
DECLARE
  v_child int;
  v_keep int;
  v_n int;
  v_done int := 0;
  v_sid int;
  v_old text;
  v_closed date;
  rec record;
  edge record;
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM dex.org c
     WHERE c.entity_id IN (
             'wikidata:Q136654852', 'wikidata:Q136655445',
             'wikidata:Q16846423', 'wikidata:Q61889291')
       AND (
         SELECT count(DISTINCT r.parent_nid)
           FROM dex.org_relation r
          WHERE r.child_nid = c.nid
            AND r.relation::text IN ('parent', 'parent_org')
            AND r.valid_to IS NULL
       ) > 1
  ) THEN
    RAISE NOTICE '0021: 0 of the four orgs have more than one active parent; no-op';
    RETURN;
  END IF;

  INSERT INTO dex.source (source_id, title, publisher, url, retrieved_at, notes)
  VALUES (
    'wikidata-p749-2026-11-27',
    'Wikidata P749 parent organization for the four multi-parent orgs',
    'Wikimedia Foundation',
    'https://www.wikidata.org/',
    DATE '2026-11-27',
    'Entity JSON retrieved 2026-11-27. Each item has one P749 statement, rank normal, no preferred statement and no end time. Q136654852 -> Q16846423. Q136655445 -> Q7805197. Q16846423 -> Q153417. Q61889291 -> Q5151002. Other parent_org edges on those children are closed with valid_to.'
  )
  ON CONFLICT (source_id) DO NOTHING;

  SELECT sid INTO v_sid FROM dex.source WHERE source_id = 'wikidata-p749-2026-11-27';
  IF v_sid IS NULL THEN
    RAISE EXCEPTION '0021: source row missing';
  END IF;

  FOR rec IN
    SELECT * FROM (VALUES
      ('wikidata:Q136654852', 'wikidata:Q16846423',
       'P749 is Kroger Wireless; Kroger is that parent''s parent; T-Mobile US is not P749'),
      ('wikidata:Q136655445', 'wikidata:Q7805197',
       'P749 is Spectrum; Charter is Spectrum''s parent; Verizon is not P749'),
      ('wikidata:Q16846423', 'wikidata:Q153417',
       'P749 is Kroger, already parent_nid; T-Mobile US is not P749'),
      ('wikidata:Q61889291', 'wikidata:Q5151002',
       'P749 is Xfinity, already a parent_org edge; Verizon is not P749')
    ) AS t(child_id, keep_id, why)
  LOOP
    SELECT nid INTO v_child FROM dex.org WHERE entity_id = rec.child_id;
    SELECT nid INTO v_keep FROM dex.org WHERE entity_id = rec.keep_id;
    IF v_child IS NULL OR v_keep IS NULL THEN
      RAISE NOTICE '0021: skip % (child or P749 parent is not in dex.org)', rec.child_id;
      CONTINUE;
    END IF;
    IF (
      SELECT count(DISTINCT r.parent_nid)
        FROM dex.org_relation r
       WHERE r.child_nid = v_child
         AND r.relation::text IN ('parent', 'parent_org')
         AND r.valid_to IS NULL
    ) <= 1 THEN
      CONTINUE;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM dex.org_relation r
       WHERE r.child_nid = v_child
         AND r.parent_nid = v_keep
         AND r.relation::text IN ('parent', 'parent_org')
         AND r.valid_to IS NULL
    ) THEN
      SELECT r.valid_to INTO v_closed
        FROM dex.org_relation r
       WHERE r.child_nid = v_child
         AND r.parent_nid = v_keep
         AND r.relation::text = 'parent_org'
         AND r.valid_to IS NOT NULL;
      UPDATE dex.org_relation
         SET valid_to = NULL
       WHERE child_nid = v_child
         AND parent_nid = v_keep
         AND relation::text = 'parent_org'
         AND valid_to IS NOT NULL;
      GET DIAGNOSTICS v_n = ROW_COUNT;
      IF v_n = 0 THEN
        INSERT INTO dex.org_relation (child_nid, parent_nid, relation, method, src)
        VALUES (v_child, v_keep, 'parent_org', 'sourced', v_sid);
        INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
        VALUES (
          'org_relation',
          rec.child_id || '|parent_org|' || rec.keep_id,
          'insert',
          NULL,
          jsonb_build_object('relation', 'parent_org', 'parent_entity_id', rec.keep_id, 'valid_to', NULL),
          'wikidata-p749-2026-11-27',
          'https://www.wikidata.org/wiki/Special:EntityData/' || split_part(rec.child_id, ':', 2) || '.json',
          '0021: add the current Wikidata P749 parent. ' || rec.why
        );
      ELSIF v_n = 1 THEN
        INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
        VALUES (
          'org_relation',
          rec.child_id || '|parent_org|' || rec.keep_id,
          'unretire',
          jsonb_build_object('relation', 'parent_org', 'parent_entity_id', rec.keep_id, 'valid_to', v_closed),
          jsonb_build_object('relation', 'parent_org', 'parent_entity_id', rec.keep_id, 'valid_to', NULL),
          'wikidata-p749-2026-11-27',
          'https://www.wikidata.org/wiki/Special:EntityData/' || split_part(rec.child_id, ':', 2) || '.json',
          '0021: reopen the current Wikidata P749 parent. ' || rec.why
        );
      ELSE
        RAISE EXCEPTION '0021: more than one closed parent_org row for % -> %', rec.child_id, rec.keep_id;
      END IF;
    END IF;

    FOR edge IN
      SELECT r.relation::text AS rel, p.entity_id AS parent_id
        FROM dex.org_relation r
        JOIN dex.org p ON p.nid = r.parent_nid
       WHERE r.child_nid = v_child
         AND r.relation::text IN ('parent', 'parent_org')
         AND r.valid_to IS NULL
         AND r.parent_nid <> v_keep
    LOOP
      UPDATE dex.org_relation r
         SET valid_to = DATE '2026-11-27'
        FROM dex.org p
       WHERE r.child_nid = v_child
         AND r.parent_nid = p.nid
         AND p.entity_id = edge.parent_id
         AND r.relation::text = edge.rel
         AND r.valid_to IS NULL;
      GET DIAGNOSTICS v_n = ROW_COUNT;
      IF v_n <> 1 THEN
        RAISE EXCEPTION '0021: expected to close one % edge % -> %, updated %',
          edge.rel, rec.child_id, edge.parent_id, v_n;
      END IF;
      INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
      VALUES (
        'org_relation',
        rec.child_id || '|' || edge.rel || '|' || edge.parent_id,
        'retire',
        jsonb_build_object('relation', edge.rel, 'parent_entity_id', edge.parent_id, 'valid_to', NULL),
        jsonb_build_object('relation', edge.rel, 'parent_entity_id', edge.parent_id, 'valid_to', DATE '2026-11-27'),
        'wikidata-p749-2026-11-27',
        'https://www.wikidata.org/wiki/Special:EntityData/' || split_part(rec.child_id, ':', 2) || '.json',
        '0021: not the current Wikidata P749 parent; closed valid_to. ' || rec.why
      );
    END LOOP;

    SELECT p.entity_id INTO v_old
      FROM dex.org c
      LEFT JOIN dex.org p ON p.nid = c.parent_nid
     WHERE c.nid = v_child;
    IF v_old IS DISTINCT FROM rec.keep_id THEN
      UPDATE dex.org
         SET parent_nid = v_keep
       WHERE nid = v_child
         AND parent_nid IS DISTINCT FROM v_keep;
      GET DIAGNOSTICS v_n = ROW_COUNT;
      IF v_n <> 1 THEN
        RAISE EXCEPTION '0021: parent_nid update for % changed % rows', rec.child_id, v_n;
      END IF;
      INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
      VALUES (
        'org',
        rec.child_id,
        'update',
        jsonb_build_object('parent_entity_id', v_old),
        jsonb_build_object('parent_entity_id', rec.keep_id),
        'wikidata-p749-2026-11-27',
        'https://www.wikidata.org/wiki/Special:EntityData/' || split_part(rec.child_id, ':', 2) || '.json',
        '0021: parent_nid set to the current Wikidata P749 parent. ' || rec.why
      );
    END IF;

    IF (
      SELECT count(DISTINCT r.parent_nid)
        FROM dex.org_relation r
       WHERE r.child_nid = v_child
         AND r.relation::text IN ('parent', 'parent_org')
         AND r.valid_to IS NULL
    ) <> 1
    OR (
      SELECT p.entity_id
        FROM dex.org c
        JOIN dex.org p ON p.nid = c.parent_nid
       WHERE c.nid = v_child
    ) IS DISTINCT FROM rec.keep_id THEN
      RAISE EXCEPTION '0021: % does not have exactly one active parent matching %', rec.child_id, rec.keep_id;
    END IF;

    v_done := v_done + 1;
  END LOOP;

  RAISE NOTICE '0021: reduced % orgs to one active parent', v_done;
END
$m$;

-- 0003's view hardcodes null::date as valid_to. Once the column is filled, emit it.
-- A view that already selects r.valid_to (0002, or this file on a second run) is left as it is.
DO $v$
DECLARE
  vdef text;
BEGIN
  IF to_regclass('dex_api.v1_org_relation') IS NULL THEN
    RETURN;
  END IF;
  vdef := pg_get_viewdef('dex_api.v1_org_relation'::regclass, true);
  IF vdef ILIKE '%r.valid_to%' THEN
    RETURN;
  END IF;
  IF vdef NOT ILIKE '%valid_to%' THEN
    RETURN;
  END IF;
  EXECUTE $sql$
    CREATE OR REPLACE VIEW dex_api.v1_org_relation AS
    SELECT c.entity_id AS child_entity_id,
           p.entity_id AS parent_entity_id,
           r.relation::text AS relation,
           NULL::date AS valid_from,
           r.valid_to,
           s.source_id
      FROM dex.org_relation r
      JOIN dex.org c ON c.nid = r.child_nid
      JOIN dex.org p ON p.nid = r.parent_nid
      LEFT JOIN dex.source s ON s.sid = r.src
  $sql$;
END
$v$;

COMMIT;
