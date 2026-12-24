-- 0029_brand_logos_fair_use.sql
-- Logos for 11 of the largest brands that show the generic glyph and were held for want of a free license:
-- Wawa, Quality Inn, DoubleTree by Hilton, Econo Lodge, Candlewood Suites, Sleep Inn, InterContinental,
-- Garner Hotels, Food City (K-VA-T), JW Marriott Hotels and Ritz-Carlton (1,318 down to 128 store points).
-- Batch 5 of the brand-logo pass, and the first one under the 2026-12-02 policy: Ultredex treats a brand's current
-- logo, shown to identify that brand, as fair use. Wrong-entity and historical-only marks are still held
-- (see data/brand-logos/README.md, batch 5: 10 more of the top 20 were skipped).
--
-- DEPENDS ON ((a) is checked below; (b) and (c) have to be true at deploy time):
--   (a) migrations/0028_fair_use_logo_public.sql (Back, PR #177): replaces dex.image image_check1 so a fair-use row
--       may be public only when it is a trademark logo with an https url, and adds license_id IS DISTINCT FROM
--       'fair-use' to dex_api.v1_image. This migration refuses to run unless image_check1 has exactly 0028's new
--       definition, dex_api.v1_image carries the fair-use exclusion, and a trial insert of a public fair-use
--       trademark logo is not rejected by image_check1 (the trial insert is rolled back). Apply 0028 first.
--       (Main has no migrations/0027; this batch is numbered right after 0028.)
--   (b) the files patch: the 11 files under app/public/img/logos/ (logos-0029-files.patch), served by the Worker
--       static assets at https://ultredex.ultredex.workers.dev/img/logos/<brand>-logo.<sha8>.<svg|webp>.
--       Apply and deploy it BEFORE this migration, or the new thumbs 404.
--   (c) the exporter change in app/tools/export_snapshot.py (line 717) that lets such rows through to th/thumb.
--       Without (c) the thumbs simply stay empty in the snapshot; the after-check below uses the new condition.
--
-- Format as 0023 to 0026, with the differences the policy and hosting need:
--   one dex.image row per logo: role logo, url = the absolute live-origin URL of the repo asset, file NULL (so
--   dex.image_x.url_full = url), sha256 = sha256 of the stored file (the sha8 in the URL is its first 8 hex digits),
--   license_id fair-use, license_raw says why, attribution '(c) <owner>; trademark of <owner>', source_url = the
--   file page the logo was taken from (English Wikipedia non-free file, or Commons), is_trademark true, public true,
--   retrieved_at 2026-12-02; then dex.org.thumb_image_id = that image.
--   dex.change is the 0005 ledger: one 'insert' row per image (record_id = image_id) and one 'update' row per
--   org thumb (record_id = entity_id); source official-brand-logos-fair-use-2026-12.
--
-- Sourcing: DoubleTree (hilton.com DT.svg), InterContinental (digital.ihg.com ic-logo-updated) and Garner Hotels
-- (digital.ihg.com Garner-logo) are the brands' own current files, checked against the live brand pages. The other
-- eight are the current mark from the English Wikipedia infobox (or Commons) file whose description cites the
-- official source, compared with the brand's current logo: wawa.com, choicehotels.com and the Marriott pages refuse
-- automated fetches (HTTP 403). SVGs are the original files with comments, metadata and non-rendering elements
-- removed (pixel-identical render, at most 30 KB). The three official files are over the cap (DoubleTree 97 KB,
-- InterContinental 1.5 MB, Garner a 160 px PNG), so they are WebP renders of the original at most 240 px wide
-- (at most 20 KB). Nothing redrawn, traced or generated. Held, not loaded: Hannaford (site blocked, current mark
-- unverified), the Choice brands (files not yet fetched). Manifest and citations: data/brand-logos/README.md (batch 5).
--
-- Matching: dex.org.entity_id = 'wikidata:Q...' and dex.org.wikidata_q agree, kind brand. Applies only to orgs with
-- no thumb and no logo image yet. Nothing is deleted or overwritten. Re-run is a no-op once all have a thumb.
-- Local test: tools/verify/brand_logos_test.sh (0029 block: refuses on the pre-0028 schema, applies 0028 itself, then loads).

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
  ('wikidata:Q5936320', 5936320, 'Wawa', 'https://ultredex.ultredex.workers.dev/img/logos/wawa-logo.6f7bd93d.svg', '6f7bd93d7eabeddd63bd19f50a014f63c177a5897673cf5188ffc4fde5e7c024', 'fair-use', 'Fair use: current official brand mark, shown only to identify the brand (Ultredex policy, 2026-12-02); file page on en.wikipedia.org, tagged {{Non-free logo}}', '© Wawa, Inc.; trademark of Wawa, Inc.', 'https://en.wikipedia.org/wiki/File:Wawa_logo.svg', true),
  ('wikidata:Q113152195', 113152195, 'Quality Inn', 'https://ultredex.ultredex.workers.dev/img/logos/quality-inn-logo.b1dc573c.svg', 'b1dc573c9ca8f143b3426b5dc8ba09ff4bdc1d087b390f55d4ac93bfa6e01d3e', 'fair-use', 'Fair use: current official brand mark, shown only to identify the brand (Ultredex policy, 2026-12-02); file page on en.wikipedia.org, tagged {{Non-free logo}}', '© Choice Hotels International, Inc.; trademark of Choice Hotels International, Inc.', 'https://en.wikipedia.org/wiki/File:Quality_Inn_logo.svg', true),
  ('wikidata:Q2504643', 2504643, 'DoubleTree by Hilton', 'https://ultredex.ultredex.workers.dev/img/logos/doubletree-logo.27948a85.webp', '27948a85717445716f8875f818cf1bf18327b6ce24f427fd07f05312d13d63ad', 'fair-use', 'Fair use: current official brand mark, shown only to identify the brand (Ultredex policy, 2026-12-02); file from the brand site named in the source, linked in the source', '© Hilton Worldwide Holdings Inc.; trademark of Hilton Worldwide Holdings Inc.', 'https://www.hilton.com/en/brands/doubletree/', true),
  ('wikidata:Q5333330', 5333330, 'Econo Lodge', 'https://ultredex.ultredex.workers.dev/img/logos/econo-lodge-logo.c242b23c.svg', 'c242b23cb012155cdf4f4a4d6cb29b283b0df999a5ef5e845cf6545240944d52', 'fair-use', 'Fair use: current official brand mark, shown only to identify the brand (Ultredex policy, 2026-12-02); file page on en.wikipedia.org, tagged {{Non-free logo}}', '© Choice Hotels International, Inc.; trademark of Choice Hotels International, Inc.', 'https://en.wikipedia.org/wiki/File:Econo_Lodge_Logo_(2007-present).svg', true),
  ('wikidata:Q5032010', 5032010, 'Candlewood Suites', 'https://ultredex.ultredex.workers.dev/img/logos/candlewood-suites-logo.fefd99cc.svg', 'fefd99ccca49a014ec38722a215853617c0e7a6eb8b039cd84ac7215bdc8371f', 'fair-use', 'Fair use: current official brand mark, shown only to identify the brand (Ultredex policy, 2026-12-02); file page on en.wikipedia.org, tagged {{Non-free logo}}', '© InterContinental Hotels Group PLC; trademark of InterContinental Hotels Group PLC', 'https://en.wikipedia.org/wiki/File:Candlewood_Suites_by_IHG_logo.svg', true),
  ('wikidata:Q69588194', 69588194, 'Sleep Inn', 'https://ultredex.ultredex.workers.dev/img/logos/sleep-inn-logo.e41f6d71.svg', 'e41f6d71c9f9c96feaf09ff58c0fc47c7d14b0488492ceb17d87912c737a5dc1', 'fair-use', 'Fair use: current official brand mark, shown only to identify the brand (Ultredex policy, 2026-12-02); file page on commons.wikimedia.org, tagged {{PD-textlogo}}+{{Trademarked}} (Commons)', '© Choice Hotels International, Inc.; trademark of Choice Hotels International, Inc.', 'https://commons.wikimedia.org/wiki/File:Sleep_in_2019.svg', true),
  ('wikidata:Q1825730', 1825730, 'InterContinental', 'https://ultredex.ultredex.workers.dev/img/logos/intercontinental-logo.952482d8.webp', '952482d82327fd824289aa56d44af2c096733aa0b029be7fd07b26ffa608e7e9', 'fair-use', 'Fair use: current official brand mark, shown only to identify the brand (Ultredex policy, 2026-12-02); file from the brand site named in the source, linked in the source', '© InterContinental Hotels Group PLC; trademark of InterContinental Hotels Group PLC', 'https://www.ihg.com/intercontinental/hotels/us/en/reservation', true),
  ('wikidata:Q136125302', 136125302, 'Garner Hotels', 'https://ultredex.ultredex.workers.dev/img/logos/garner-hotels-logo.7f9e8a9e.webp', '7f9e8a9e58c5d2015203811cbf01aa784841db843762d19e6cf0998d324991b9', 'fair-use', 'Fair use: current official brand mark, shown only to identify the brand (Ultredex policy, 2026-12-02); file from the brand site named in the source, linked in the source', '© InterContinental Hotels Group PLC; trademark of InterContinental Hotels Group PLC', 'https://www.garnerhotels.com/', true),
  ('wikidata:Q16981107', 16981107, 'Food City', 'https://ultredex.ultredex.workers.dev/img/logos/food-city-logo.76dc0696.svg', '76dc0696ae306a4bbeb4914847f1e04e56d3dc646436e5fe94fdb2b867b35140', 'fair-use', 'Fair use: current official brand mark, shown only to identify the brand (Ultredex policy, 2026-12-02); file page on en.wikipedia.org, tagged {{PD-textlogo}} (uploader tag)', '© K-VA-T Food Stores, Inc.; trademark of K-VA-T Food Stores, Inc.', 'https://en.wikipedia.org/wiki/File:Food_City_logo.svg', true),
  ('wikidata:Q1067636', 1067636, 'JW Marriott Hotels', 'https://ultredex.ultredex.workers.dev/img/logos/jw-marriott-logo.78c63e98.svg', '78c63e98e53a08ee7669c588901f7395489f62a7a2606a9351ce6bb2bce2a9af', 'fair-use', 'Fair use: current official brand mark, shown only to identify the brand (Ultredex policy, 2026-12-02); file page on en.wikipedia.org, tagged {{Non-free logo}}', '© Marriott International, Inc.; trademark of Marriott International, Inc.', 'https://en.wikipedia.org/wiki/File:JWMarriott.svg', true),
  ('wikidata:Q782200', 782200, 'Ritz-Carlton', 'https://ultredex.ultredex.workers.dev/img/logos/ritz-carlton-logo.52a90a0d.svg', '52a90a0dad12eff7a3a040211d719462672000f9804fb95e6a89b03335a1319f', 'fair-use', 'Fair use: current official brand mark, shown only to identify the brand (Ultredex policy, 2026-12-02); file page on en.wikipedia.org, tagged {{Non-free logo}}', '© Marriott International, Inc.; trademark of Marriott International, Inc.', 'https://en.wikipedia.org/wiki/File:RitzCarlton.svg', true);

UPDATE bl SET nid = o.nid
  FROM dex.org_x o WHERE o.entity_id = bl.entity_id AND o.wikidata_q = bl.qid AND o.kind = 'brand';

DO $$
DECLARE n_rows int; n_match int; n_bad int; v_nid int; v_def text; v_con text;
  -- 0028's new image_check1 definition, verbatim (pg_get_constraintdef form)
  v_new_def constant text := $new$CHECK (((public = false) OR (license_id IS DISTINCT FROM 'fair-use'::text) OR (is_trademark AND (role = 'logo'::dex.image_role) AND COALESCE(starts_with(url, 'https://'::text), false))))$new$;
BEGIN
  SELECT count(*), count(nid), count(*) FILTER (WHERE license_id <> 'fair-use' OR license_id NOT IN (SELECT license_id FROM dex.license)
           OR url !~ '^https://ultredex\.ultredex\.workers\.dev/img/logos/[a-z0-9-]+\.[0-9a-f]{8}\.(svg|webp)$'
           OR sha256 !~ '^[0-9a-f]{64}$' OR substring(url from '\.([0-9a-f]{8})\.[a-z]+$') IS DISTINCT FROM left(sha256, 8)
           OR source_url !~ '^https://((en\.wikipedia|commons\.wikimedia)\.org/wiki/File:|www\.hilton\.com/en/brands/|www\.ihg\.com/|www\.garnerhotels\.com/)' OR attribution NOT LIKE '© %; trademark of %' OR NOT is_trademark)
    INTO n_rows, n_match, n_bad FROM bl;
  IF n_rows <> 11 OR n_bad <> 0 THEN
    RAISE EXCEPTION '0029: expected 11 clean rows, found % (% bad)', n_rows, n_bad;
  END IF;
  IF n_match < 8 THEN
    RAISE EXCEPTION '0029: only % of 11 brands matched by entity_id + wikidata_q + kind brand; wrong database?', n_match;
  END IF;

  -- dependency (a): migrations/0028_fair_use_logo_public.sql must be applied. Same constraint name, same predicate.
  SELECT pg_get_constraintdef(c.oid) INTO v_def
    FROM pg_constraint c WHERE c.conname = 'image_check1' AND c.conrelid = 'dex.image'::regclass AND c.contype = 'c';
  IF v_def IS DISTINCT FROM v_new_def THEN
    RAISE EXCEPTION '0029: migrations/0028_fair_use_logo_public.sql is not applied: dex.image image_check1 is %', coalesce(v_def, '<missing>');
  END IF;
  IF pg_get_viewdef('dex_api.v1_image'::regclass) NOT LIKE '%''fair-use''%' THEN
    RAISE EXCEPTION '0029: migrations/0028_fair_use_logo_public.sql is not applied: dex_api.v1_image does not exclude fair-use';
  END IF;
  -- and behaviour: a public fair-use trademark logo with an https url is not rejected by image_check1. Trial insert, rolled back.
  SELECT nid INTO v_nid FROM bl WHERE nid IS NOT NULL ORDER BY nid LIMIT 1;
  BEGIN
    INSERT INTO dex.image (nid, role, url, license_id, public, is_trademark)
    VALUES (v_nid, 'logo'::dex.image_role, 'https://ultredex.ultredex.workers.dev/img/logos/probe', 'fair-use', true, true);
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = '0029-probe-ok';
  EXCEPTION
    WHEN check_violation THEN
      GET STACKED DIAGNOSTICS v_con = CONSTRAINT_NAME;
      IF v_con = 'image_check1' THEN
        RAISE EXCEPTION '0029: image_check1 still refuses a public fair-use trademark logo; apply migrations/0028_fair_use_logo_public.sql first';
      END IF;
      RAISE;
    WHEN raise_exception THEN
      IF SQLERRM <> '0029-probe-ok' THEN RAISE; END IF;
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
    RAISE NOTICE '0029: 0 brands left without a logo; no-op';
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
         v_src, bl.source_url, 'Brand logo batch 5 (' || bl.brand || '): current official mark, fair use for identification, retrieved 2026-12-02'
    FROM bl ORDER BY bl.nid;
  GET DIAGNOSTICS n_chg = ROW_COUNT;

  WITH upd AS (
    UPDATE dex.org o SET thumb_image_id = bl.image_id FROM bl
     WHERE o.nid = bl.nid AND o.thumb_image_id IS NULL
    RETURNING o.nid, o.entity_id, o.thumb_image_id)
  INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
  SELECT 'org', u.entity_id, 'update', jsonb_build_object('thumb_image_id', NULL),
         jsonb_build_object('thumb_image_id', u.thumb_image_id, 'url', bl.url),
         v_src, bl.source_url, 'Brand logo batch 5 (' || bl.brand || '): thumb set to the new logo image'
    FROM upd u JOIN bl USING (nid) ORDER BY u.nid;
  GET DIAGNOSTICS n_chg2 = ROW_COUNT;
  SELECT count(*) INTO n_thumb FROM dex.org o JOIN bl USING (nid) WHERE o.thumb_image_id = bl.image_id;

  IF n_thumb <> n_org OR n_img <> n_org OR n_chg <> n_org OR n_chg2 <> n_org OR EXISTS (SELECT 1 FROM bl WHERE image_id IS NULL) THEN
    RAISE EXCEPTION '0029: % brands, % thumbs set, % images, % image ledger rows, % thumb ledger rows', n_org, n_thumb, n_img, n_chg, n_chg2;
  END IF;
  -- every new thumb must pass the exporter's filter (the line-717 condition with fair-use allowed for own-origin trademark logos)
  IF EXISTS (SELECT 1 FROM bl JOIN dex.org o USING (nid) LEFT JOIN dex.image_x i ON i.image_id = o.thumb_image_id
              WHERE i.image_id IS NULL OR NOT i.public OR i.license_id IS NULL OR i.url_full !~ '^https://'
                 OR (i.license_id = 'fair-use' AND NOT (i.is_trademark AND i.role = 'logo'
                                                      AND i.url ~ '^https://ultredex\.ultredex\.workers\.dev/img/logos/'))) THEN
    RAISE EXCEPTION '0029 after-check: a new thumb would not export';
  END IF;
  RAISE NOTICE '0029: % brands got a logo thumb, % images inserted, % change rows (batch brand-logos-batch5)', n_thumb, n_img, n_chg + n_chg2;
END $$;

COMMIT;
