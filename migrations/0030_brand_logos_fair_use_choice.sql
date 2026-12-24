-- 0030_brand_logos_fair_use_choice.sql
-- Logos for the five Choice Hotels brands that 0029 could not take because choicehotels.com refused automated fetches:
-- Comfort Inn, Comfort Suites, Ascend Hotel Collection, MainStay Suites and Suburban Studios (1,254 down to 115 store
-- points). Batch 6 of the brand-logo pass, under the 2026-12-02 policy: Ultredex treats a brand's current logo, shown to
-- identify that brand, as fair use.
--
-- DEPENDS ON ((a) is checked below; (b) and (c) have to be true at deploy time):
--   (a) migrations/0028_fair_use_logo_public.sql (Back, PR #177): replaces dex.image image_check1 so a fair-use row
--       may be public only when it is a trademark logo with an https url, and adds license_id IS DISTINCT FROM
--       'fair-use' to dex_api.v1_image. This migration refuses to run unless image_check1 has exactly 0028's new
--       definition, dex_api.v1_image carries the fair-use exclusion, and a trial insert of a public fair-use
--       trademark logo is not rejected by image_check1 (the trial insert is rolled back). Apply 0028 first.
--       Independent of 0029 (same source row, which both insert with ON CONFLICT DO NOTHING).
--   (b) the files patch: the 5 files under app/public/img/logos/ (logos-0030-files.patch), served by the Worker
--       static assets at https://ultredex.ultredex.workers.dev/img/logos/<brand>-logo.<sha8>.svg.
--       Apply and deploy it BEFORE this migration, or the new thumbs 404.
--   (c) the exporter change in app/tools/export_snapshot.py (line 717) that lets such rows through to th/thumb.
--       Without (c) the thumbs simply stay empty in the snapshot; the after-check below uses the new condition.
--
-- Format as 0029:
--   one dex.image row per logo: role logo, url = the absolute live-origin URL of the repo asset, file NULL (so
--   dex.image_x.url_full = url), sha256 = sha256 of the stored file (the sha8 in the URL is its first 8 hex digits),
--   license_id fair-use, license_raw says why, attribution '(c) <owner>; trademark of <owner>', source_url = the
--   brand page the logo was taken from (choicehotels.com), is_trademark true, public true,
--   retrieved_at 2026-12-02; then dex.org.thumb_image_id = that image.
--   dex.change is the 0005 ledger: one 'insert' row per image (record_id = image_id) and one 'update' row per
--   org thumb (record_id = entity_id); source official-brand-logos-fair-use-2026-12.
--
-- Sourcing: each file is the logo in the hero of the brand's own page on choicehotels.com (/comfort-inn, /comfort-suites,
-- /ascend, /mainstay, /suburban), saved through a browser (curl gets HTTP 403). Original SVGs with the XML declaration and
-- whitespace removed (render identical, 0 differing pixels), no script, foreignObject or external reference, at most 17 KB.
-- Nothing redrawn, traced or generated. Manifest and citations: data/brand-logos/README.md (batch 6).
--
-- Matching: dex.org.entity_id = 'wikidata:Q...' and dex.org.wikidata_q agree, kind brand. Applies only to orgs with
-- no thumb and no logo image yet. Nothing is deleted or overwritten. Re-run is a no-op once all have a thumb.
-- Local test: tools/verify/brand_logos_test.sh (0030 block: refuses on the pre-0028 schema, applies 0028 itself, then loads).

\set ON_ERROR_STOP 1
BEGIN;

INSERT INTO dex.source (source_id, title, publisher, url, retrieved_at, license_id, notes) VALUES
 ('official-brand-logos-fair-use-2026-12',
  'Current official brand logos used under fair use to identify the brand (the brand''s own file, or the English Wikipedia or Commons file page that cites it)',
  'Brand owners', NULL, '2026-12-02', 'fair-use',
  'Brand page or file page in dex.image.source_url and dex.change.citation_url; files in app/public/img/logos; full table in data/brand-logos/README.md')
ON CONFLICT (source_id) DO NOTHING;

CREATE TEMP TABLE bl (entity_id text, qid int, brand text, url text, sha256 text, license_id text, license_raw text,
  attribution text, source_url text, is_trademark boolean, nid int, image_id int) ON COMMIT DROP;
INSERT INTO bl (entity_id, qid, brand, url, sha256, license_id, license_raw, attribution, source_url, is_trademark) VALUES
  ('wikidata:Q113152349', 113152349, 'Comfort Inn', 'https://ultredex.ultredex.workers.dev/img/logos/comfort-inn-logo.abb79a26.svg', 'abb79a26c5fac38714994e1ddc824af14abd9a40f487602f0d51dd777bd425a2', 'fair-use', 'Fair use: current official brand mark, shown only to identify the brand (Ultredex policy, 2026-12-02); file from the brand site, linked in the source', '© Choice Hotels International, Inc.; trademark of Choice Hotels International, Inc.', 'https://www.choicehotels.com/comfort-inn', true),
  ('wikidata:Q55525150', 55525150, 'Comfort Suites', 'https://ultredex.ultredex.workers.dev/img/logos/comfort-suites-logo.bb2369a1.svg', 'bb2369a12abc7b00076cc4bdcfbea5dcfcc52d8dd2a5d4bd3272a69a84874ff1', 'fair-use', 'Fair use: current official brand mark, shown only to identify the brand (Ultredex policy, 2026-12-02); file from the brand site, linked in the source', '© Choice Hotels International, Inc.; trademark of Choice Hotels International, Inc.', 'https://www.choicehotels.com/comfort-suites', true),
  ('wikidata:Q113152464', 113152464, 'Ascend Hotel Collection', 'https://ultredex.ultredex.workers.dev/img/logos/ascend-logo.d829e771.svg', 'd829e771704a84a85e4dc0f870314fe8d47ab968df63416a0c3cf73dc9344054', 'fair-use', 'Fair use: current official brand mark, shown only to identify the brand (Ultredex policy, 2026-12-02); file from the brand site, linked in the source', '© Choice Hotels International, Inc.; trademark of Choice Hotels International, Inc.', 'https://www.choicehotels.com/ascend', true),
  ('wikidata:Q113152432', 113152432, 'MainStay Suites', 'https://ultredex.ultredex.workers.dev/img/logos/mainstay-suites-logo.b6c89e06.svg', 'b6c89e06d19297ff73b320c4345713e0eded45177d44b0a77eef5cc270d95594', 'fair-use', 'Fair use: current official brand mark, shown only to identify the brand (Ultredex policy, 2026-12-02); file from the brand site, linked in the source', '© Choice Hotels International, Inc.; trademark of Choice Hotels International, Inc.', 'https://www.choicehotels.com/mainstay', true),
  ('wikidata:Q113152401', 113152401, 'Suburban Studios', 'https://ultredex.ultredex.workers.dev/img/logos/suburban-studios-logo.e4ae29ff.svg', 'e4ae29ff0e75b521ef0cf468fbf63aacdd094b8778082f8985e7402864feea97', 'fair-use', 'Fair use: current official brand mark, shown only to identify the brand (Ultredex policy, 2026-12-02); file from the brand site, linked in the source', '© Choice Hotels International, Inc.; trademark of Choice Hotels International, Inc.', 'https://www.choicehotels.com/suburban', true);

UPDATE bl SET nid = o.nid
  FROM dex.org_x o WHERE o.entity_id = bl.entity_id AND o.wikidata_q = bl.qid AND o.kind = 'brand';

DO $$
DECLARE n_rows int; n_match int; n_bad int; v_nid int; v_def text; v_con text;
  -- 0028's new image_check1 definition, verbatim (pg_get_constraintdef form)
  v_new_def constant text := $new$CHECK (((public = false) OR (license_id IS DISTINCT FROM 'fair-use'::text) OR (is_trademark AND (role = 'logo'::dex.image_role) AND COALESCE(starts_with(url, 'https://'::text), false))))$new$;
BEGIN
  SELECT count(*), count(nid), count(*) FILTER (WHERE license_id <> 'fair-use' OR license_id NOT IN (SELECT license_id FROM dex.license)
           OR url !~ '^https://ultredex\.ultredex\.workers\.dev/img/logos/[a-z0-9-]+\.[0-9a-f]{8}\.svg$'
           OR sha256 !~ '^[0-9a-f]{64}$' OR substring(url from '\.([0-9a-f]{8})\.[a-z]+$') IS DISTINCT FROM left(sha256, 8)
           OR source_url !~ '^https://www\.choicehotels\.com/(comfort-inn|comfort-suites|ascend|mainstay|suburban)$' OR attribution NOT LIKE '© %; trademark of %' OR NOT is_trademark)
    INTO n_rows, n_match, n_bad FROM bl;
  IF n_rows <> 5 OR n_bad <> 0 THEN
    RAISE EXCEPTION '0030: expected 5 clean rows, found % (% bad)', n_rows, n_bad;
  END IF;
  IF n_match < 4 THEN
    RAISE EXCEPTION '0030: only % of 5 brands matched by entity_id + wikidata_q + kind brand; wrong database?', n_match;
  END IF;

  -- dependency (a): migrations/0028_fair_use_logo_public.sql must be applied. Same constraint name, same predicate.
  SELECT pg_get_constraintdef(c.oid) INTO v_def
    FROM pg_constraint c WHERE c.conname = 'image_check1' AND c.conrelid = 'dex.image'::regclass AND c.contype = 'c';
  IF v_def IS DISTINCT FROM v_new_def THEN
    RAISE EXCEPTION '0030: migrations/0028_fair_use_logo_public.sql is not applied: dex.image image_check1 is %', coalesce(v_def, '<missing>');
  END IF;
  IF pg_get_viewdef('dex_api.v1_image'::regclass) NOT LIKE '%''fair-use''%' THEN
    RAISE EXCEPTION '0030: migrations/0028_fair_use_logo_public.sql is not applied: dex_api.v1_image does not exclude fair-use';
  END IF;
  -- and behaviour: a public fair-use trademark logo with an https url is not rejected by image_check1. Trial insert, rolled back.
  SELECT nid INTO v_nid FROM bl WHERE nid IS NOT NULL ORDER BY nid LIMIT 1;
  BEGIN
    INSERT INTO dex.image (nid, role, url, license_id, public, is_trademark)
    VALUES (v_nid, 'logo'::dex.image_role, 'https://ultredex.ultredex.workers.dev/img/logos/probe', 'fair-use', true, true);
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = '0030-probe-ok';
  EXCEPTION
    WHEN check_violation THEN
      GET STACKED DIAGNOSTICS v_con = CONSTRAINT_NAME;
      IF v_con = 'image_check1' THEN
        RAISE EXCEPTION '0030: image_check1 still refuses a public fair-use trademark logo; apply migrations/0028_fair_use_logo_public.sql first';
      END IF;
      RAISE;
    WHEN raise_exception THEN
      IF SQLERRM <> '0030-probe-ok' THEN RAISE; END IF;
  END;
END $$;

-- brands to change: matched, no thumb, no logo image yet
DELETE FROM bl WHERE nid IS NULL
   OR EXISTS (SELECT 1 FROM dex.org o WHERE o.nid = bl.nid AND o.thumb_image_id IS NOT NULL)
   OR EXISTS (SELECT 1 FROM dex.image i WHERE i.nid = bl.nid AND i.role = 'logo');

DO $$
DECLARE n_org int; n_img int; n_thumb int; n_chg int; n_chg2 int; v_src text := 'official-brand-logos-fair-use-2026-12';
BEGIN
  SELECT count(*) INTO n_org FROM bl;
  IF n_org = 0 THEN
    RAISE NOTICE '0030: 0 brands left without a logo; no-op';
    RETURN;
  END IF;

  WITH ins AS (
    INSERT INTO dex.image (nid, role, url, file, license_id, license_raw, attribution, source_url, sha256, public, is_trademark, retrieved_at)
    SELECT nid, 'logo'::dex.image_role, url, NULL, license_id, license_raw, attribution, source_url, sha256, true, is_trademark, DATE '2026-12-02'
      FROM bl ORDER BY nid
    RETURNING image_id, nid)
  UPDATE bl SET image_id = ins.image_id FROM ins WHERE ins.nid = bl.nid;
  GET DIAGNOSTICS n_img = ROW_COUNT;

  INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
  SELECT 'image', bl.image_id::text, 'insert', NULL,
         jsonb_build_object('entity_id', bl.entity_id, 'role', 'logo', 'url', bl.url, 'sha256', bl.sha256, 'license_id', bl.license_id,
                            'license_raw', bl.license_raw, 'attribution', bl.attribution, 'source_url', bl.source_url,
                            'is_trademark', bl.is_trademark),
         v_src, bl.source_url, 'Brand logo batch 6 (' || bl.brand || '): current official mark, fair use for identification, retrieved 2026-12-02'
    FROM bl ORDER BY bl.nid;
  GET DIAGNOSTICS n_chg = ROW_COUNT;

  WITH upd AS (
    UPDATE dex.org o SET thumb_image_id = bl.image_id FROM bl
     WHERE o.nid = bl.nid AND o.thumb_image_id IS NULL
    RETURNING o.nid, o.entity_id, o.thumb_image_id)
  INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
  SELECT 'org', u.entity_id, 'update', jsonb_build_object('thumb_image_id', NULL),
         jsonb_build_object('thumb_image_id', u.thumb_image_id, 'url', bl.url),
         v_src, bl.source_url, 'Brand logo batch 6 (' || bl.brand || '): thumb set to the new logo image'
    FROM upd u JOIN bl USING (nid) ORDER BY u.nid;
  GET DIAGNOSTICS n_chg2 = ROW_COUNT;
  SELECT count(*) INTO n_thumb FROM dex.org o JOIN bl USING (nid) WHERE o.thumb_image_id = bl.image_id;

  IF n_thumb <> n_org OR n_img <> n_org OR n_chg <> n_org OR n_chg2 <> n_org OR EXISTS (SELECT 1 FROM bl WHERE image_id IS NULL) THEN
    RAISE EXCEPTION '0030: % brands, % thumbs set, % images, % image ledger rows, % thumb ledger rows', n_org, n_thumb, n_img, n_chg, n_chg2;
  END IF;
  -- every new thumb must pass the exporter's filter (the line-717 condition with fair-use allowed for own-origin trademark logos)
  IF EXISTS (SELECT 1 FROM bl JOIN dex.org o USING (nid) LEFT JOIN dex.image_x i ON i.image_id = o.thumb_image_id
              WHERE i.image_id IS NULL OR NOT i.public OR i.license_id IS NULL OR i.url_full !~ '^https://'
                 OR (i.license_id = 'fair-use' AND NOT (i.is_trademark AND i.role = 'logo'
                                                      AND i.url ~ '^https://ultredex\.ultredex\.workers\.dev/img/logos/'))) THEN
    RAISE EXCEPTION '0030 after-check: a new thumb would not export';
  END IF;
  RAISE NOTICE '0030: % brands got a logo thumb, % images inserted, % change rows (batch brand-logos-batch6)', n_thumb, n_img, n_chg + n_chg2;
END $$;

COMMIT;
