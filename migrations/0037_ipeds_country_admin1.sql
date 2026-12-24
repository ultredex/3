-- 0037_ipeds_country_admin1.sql
-- Fix country and admin1 for 3 US Title IV IPEDS colleges that inherited wrong
-- country codes (zz / it) and null admin1 from Wikidata.
--
-- Targets Neon production's 0005 dex.change ledger (table_name, record_id,
-- action, before, after, source_id, citation_url, note).
-- Source: NCES IPEDS 2024 Institutional Characteristics Directory (HD2024):
--   https://nces.ed.gov/ipeds/datacenter/data/HD2024.zip (retrieved 2026-12-17)
--
-- Rows updated (3):
--   wikidata:Q4118040 (IPEDS 167987) University of Massachusetts-Dartmouth: zz/null -> us/us-ma
--   wikidata:Q1047226 (IPEDS 164368) Hult International Business School:      zz/null -> us/us-ma
--   wikidata:Q1893075 (IPEDS 455813) Pontifical John Paul II Institute for
--     Studies on Marriage and Family (Washington, DC campus):               it/null -> us/us-dc
--
-- The other 3 non-US IPEDS colleges (fm, mh, pw — Compact of Free Association)
-- are genuinely outside US states and are left untouched.
--
-- Idempotent: rerunning after all 3 rows match returns without writing.
-- Tested on Neon copy branch br-orange-brook-b4nobtr9 (copy-schools-audit-2026-12-18).

\set ON_ERROR_STOP 1
BEGIN;
DO $$
DECLARE
  v_src text := 'ipeds-hd2024-2026-12-17';
  v_url text := 'https://nces.ed.gov/ipeds/datacenter/data/HD2024.zip';
  n_todo int;
  n_upd int;
  n_chg int;
  n_bad int;
BEGIN
  INSERT INTO dex.source (source_id, title, publisher, url, retrieved_at, notes)
  VALUES (
    v_src,
    'IPEDS 2024 Institutional Characteristics Directory (HD2024)',
    'National Center for Education Statistics (NCES)',
    v_url,
    DATE '2026-12-17',
    'Verified country and admin1 (STABBR) for 3 US Title IV IPEDS institutions with wrong Wikidata-derived country (zz/it) and null admin1'
  )
  ON CONFLICT (source_id) DO NOTHING;

  CREATE TEMP TABLE fix_ipeds_geo (
    entity_id text PRIMARY KEY,
    ipeds_unitid text NOT NULL,
    old_country char(2) NOT NULL,
    new_country char(2) NOT NULL,
    new_admin1 text NOT NULL,
    note text NOT NULL
  ) ON COMMIT DROP;

  INSERT INTO fix_ipeds_geo VALUES
    ('wikidata:Q4118040', '167987', 'zz', 'us', 'us-ma', 'IPEDS HD2024 UNITID 167987: University of Massachusetts-Dartmouth (North Dartmouth, MA); country was zz, admin1 null'),
    ('wikidata:Q1047226', '164368', 'zz', 'us', 'us-ma', 'IPEDS HD2024 UNITID 164368: Hult International Business School (Cambridge, MA); country was zz, admin1 null'),
    ('wikidata:Q1893075', '455813', 'it', 'us', 'us-dc', 'IPEDS HD2024 UNITID 455813: Pontifical John Paul II Institute for Studies on Marriage and Family (Washington, DC); country was it, admin1 null');

  -- Verify every target row exists and matches its IPEDS UNITID
  IF (SELECT count(*)
        FROM fix_ipeds_geo f
        JOIN dex.org o ON o.entity_id = f.entity_id
        JOIN dex.org_ident i ON i.nid = o.nid AND i.sch = (SELECT sch FROM dex.id_scheme WHERE scheme = 'ipeds') AND i.value = f.ipeds_unitid) <> 3 THEN
    RAISE EXCEPTION '0037: expected all 3 target IPEDS orgs to exist with matching org_ident ipeds values';
  END IF;

  SELECT count(*) INTO n_todo
    FROM fix_ipeds_geo f
    JOIN dex.org o ON o.entity_id = f.entity_id
   WHERE o.country IS DISTINCT FROM f.new_country OR o.admin1 IS DISTINCT FROM f.new_admin1;

  IF n_todo = 0 THEN
    RAISE NOTICE '0037: all 3 IPEDS orgs already have corrected country/admin1; no-op';
    RETURN;
  END IF;

  INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
  SELECT 'org', o.entity_id, 'update',
         jsonb_build_object('country', o.country, 'admin1', o.admin1),
         jsonb_build_object('country', f.new_country, 'admin1', f.new_admin1),
         v_src, v_url, f.note
    FROM fix_ipeds_geo f
    JOIN dex.org o ON o.entity_id = f.entity_id
   WHERE o.country IS DISTINCT FROM f.new_country OR o.admin1 IS DISTINCT FROM f.new_admin1
   ORDER BY o.entity_id;
  GET DIAGNOSTICS n_chg = ROW_COUNT;

  UPDATE dex.org o
     SET country = f.new_country,
         admin1 = f.new_admin1
    FROM fix_ipeds_geo f
   WHERE o.entity_id = f.entity_id
     AND (o.country IS DISTINCT FROM f.new_country OR o.admin1 IS DISTINCT FROM f.new_admin1);
  GET DIAGNOSTICS n_upd = ROW_COUNT;

  IF n_upd <> n_todo OR n_chg <> n_todo THEN
    RAISE EXCEPTION '0037: expected % updates and % change rows, got % and %', n_todo, n_todo, n_upd, n_chg;
  END IF;

  SELECT count(*) INTO n_bad
    FROM fix_ipeds_geo f
    JOIN dex.org o ON o.entity_id = f.entity_id
   WHERE o.country <> f.new_country OR o.admin1 <> f.new_admin1;
  IF n_bad <> 0 THEN
    RAISE EXCEPTION '0037 after-check failed: % rows still mismatched', n_bad;
  END IF;
END $$;
COMMIT;
