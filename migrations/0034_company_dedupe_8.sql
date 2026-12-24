-- 0034_company_dedupe_8.sql
-- Cleanup queue item #8: retire 7 confirmed duplicate commercial company/brand rows and add dex.redirect entries.
--
-- Scope (audited 2026-12-18 against production Neon br-sparkling-river-b445pvqb + Wikidata API):
--   Out of 84 duplicate (name, country) groups among current company/brand/nonprofit rows:
--   * 33 are IPEDS-only US school multi-campus groups (retyped to institution by merged PR #43 / 0006).
--   * 12 are mixed IPEDS + Wikidata US school groups (Schools lane).
--   * 21 are non-IPEDS US colleges/universities (18 verified distinct homonyms including standing-rule pairs
--     Davis College@us NY vs OH and University of St Thomas@us MN vs TX, plus 3 multi-campus colleges).
--   * 9 commercial groups are confirmed distinct entities (Food City AZ vs K-VA-T, Pinnacle Bank NE vs TX,
--     Walgreens brand vs WBA parent, Verizon parent vs wireless brand, O2 global vs UK, TPG brand vs parent,
--     Boost Mobile AU vs US, Cyfrowy Polsat parent vs MVNO, Domestic Airlines vs dissolved Tassili Airlines).
--   * 2 commercial groups are uncertain and left untouched (Air Georgia@ge, Lyca Mobile@gb).
--   * 7 commercial groups are confirmed true duplicates of the exact same legal entity / brand:
--       1. Airtel Kenya@ke:        retire wikidata:Q25999148  -> wikidata:Q60761407
--       2. Avianca Costa Rica@cr:  retire wikidata:Q19259875  -> wikidata:Q1028575  (preserve thumb_image_id 6005, https site)
--       3. Avianca El Salvador@sv: retire wikidata:Q19259876  -> wikidata:Q1139145  (preserve thumb_image_id 6029)
--       4. Paranair@py:            retire wikidata:Q58533086  -> wikidata:Q21097908 (preserve https://www.paranair.com)
--       5. SETAR@aw:               retire wikidata:Q141459264 -> wikidata:Q7456351
--       6. SMARTY@gb:              retire wikidata:Q135551887 -> wikidata:Q47508568
--       7. Air Highnesses@am:      retire wikidata:Q21295881  -> wikidata:Q60776482
--
-- DESIGN.md compliance:
--   * Nothing is deleted. Duplicate rows are retired via valid_to = '2026-12-18'.
--   * Public IDs stay forever: every retired entity_id gets a dex.redirect row pointing to the canonical survivor.
--   * Every write is logged in dex.change with dex.source citation.
--   * Idempotent: re-run is a no-op.
--   * Numbering: 0031 (#240), 0032 (#251, held), 0033 (#272, draft) are open, so this is 0034. Independent of all three.

\set ON_ERROR_STOP 1
BEGIN;

DO $$
BEGIN
  IF to_regclass('dex.source') IS NULL OR to_regclass('dex.change') IS NULL
     OR to_regclass('dex.org') IS NULL OR to_regclass('dex.redirect') IS NULL THEN
    RAISE EXCEPTION '0034: not an Ultredex dex schema';
  END IF;
END $$;

DROP TABLE IF EXISTS pg_temp.dedupe_pairs;
CREATE TEMP TABLE dedupe_pairs (
  grp text PRIMARY KEY,
  keep_eid text NOT NULL,
  retire_eid text NOT NULL,
  preserve_thumb int,
  preserve_website text,
  citation_url text NOT NULL,
  rationale text NOT NULL,
  keep_nid int,
  retire_nid int
) ON COMMIT DROP;

INSERT INTO dedupe_pairs (grp, keep_eid, retire_eid, preserve_thumb, preserve_website, citation_url, rationale) VALUES
  ('Airtel Kenya@ke', 'wikidata:Q60761407', 'wikidata:Q25999148', NULL, NULL, 'https://www.wikidata.org/wiki/Q60761407', 'Both Wikidata items represent Airtel Kenya (same website https://www.airtelkenya.com/, same parent Airtel Africa Q4699029, same country ke). Q60761407 is canonical (enwiki Airtel Kenya).'),
  ('Avianca Costa Rica@cr', 'wikidata:Q1028575', 'wikidata:Q19259875', 6005, 'https://www.avianca.com/en-cr/', 'https://www.wikidata.org/wiki/Q1028575', 'Both Wikidata items represent Avianca Costa Rica / formerly LACSA (identical IATA LR, ICAO LRC, HQ San Jose, Costa Rica). Q1028575 is canonical (holds parent_org -> Avianca Group Q790788 and HQ location); thumb_image_id 6005 and https website preserved from Q19259875.'),
  ('Avianca El Salvador@sv', 'wikidata:Q1139145', 'wikidata:Q19259876', 6029, NULL, 'https://www.wikidata.org/wiki/Q1139145', 'Both Wikidata items represent Avianca El Salvador / formerly TACA (identical IATA TA, flag carrier of El Salvador). Q1139145 is canonical (holds HQ San Salvador, parent_org -> Avianca Group Q790788, child Aerovias Brasil, ICAO TAI); thumb_image_id 6029 preserved from Q19259876.'),
  ('Paranair@py', 'wikidata:Q21097908', 'wikidata:Q58533086', NULL, 'https://www.paranair.com', 'https://www.wikidata.org/wiki/Q21097908', 'Both Wikidata items represent Paranair / formerly Amaszonas Paraguay (identical IATA ZP, ICAO AZP, country py). Q21097908 is canonical (enwiki Paranair, holds HQ location); current official website https://www.paranair.com preserved from Q58533086.'),
  ('SETAR@aw', 'wikidata:Q7456351', 'wikidata:Q141459264', NULL, NULL, 'https://www.wikidata.org/wiki/Q7456351', 'Q141459264 is a duplicate stub scraped from SETAR''s subpage (https://www.setar.aw/business/cloud-hosting/domain-name/). Q7456351 is canonical (enwiki SETAR NV, Aruba state telecom, holds HQ location).'),
  ('SMARTY@gb', 'wikidata:Q47508568', 'wikidata:Q135551887', NULL, NULL, 'https://www.wikidata.org/wiki/Q47508568', 'Q135551887 is an empty duplicate stub (no description, website, or relations; en-gb SMARTY, P31 MVNO, country GB). Q47508568 is canonical (enwiki Smarty (wireless carrier), https://www.smarty.co.uk/, parent_org -> Vodafone).'),
  ('Air Highnesses@am', 'wikidata:Q60776482', 'wikidata:Q21295881', NULL, NULL, 'https://www.wikidata.org/wiki/Q60776482', 'Q21295881 is an empty duplicate stub (no description, sitelinks, ICAO, or locations; Armenian airline). Q60776482 is canonical (enwiki Air Highnesses, Armenian cargo airline founded 2008, ICAO HNS, HQ Yerevan).');

DO $$
DECLARE
  c_src constant text := 'company-dedupe-8-2026-12-18';
  n_found int;
  r record;
  v_old_thumb int;
  v_old_web text;
  v_retire_vt date;
BEGIN
  UPDATE dedupe_pairs p SET keep_nid = o.nid FROM dex.org o WHERE o.entity_id = p.keep_eid;
  UPDATE dedupe_pairs p SET retire_nid = o.nid FROM dex.org o WHERE o.entity_id = p.retire_eid;

  SELECT count(*) INTO n_found FROM dedupe_pairs WHERE keep_nid IS NOT NULL AND retire_nid IS NOT NULL;
  IF n_found <> 7 THEN
    RAISE EXCEPTION '0034: matched % of 7 duplicate pairs; wrong database?', n_found;
  END IF;

  INSERT INTO dex.source (source_id, title, publisher, url, retrieved_at, license_id, notes)
  VALUES (
    c_src,
    'Ultredex cleanup queue #8 company/brand duplicate entity audit (Wikidata API verification)',
    'Wikidata / Ultredex Companies Audit',
    'https://www.wikidata.org/w/api.php',
    '2026-12-18',
    'cc0-1.0',
    'Verified 7 confirmed duplicate Wikidata entity pairs sharing identical IATA/ICAO codes, official domains, and parent links. All 7 retired rows have 0 child parent_nid references and 0 inbound parent_org relations.'
  ) ON CONFLICT (source_id) DO NOTHING;

  FOR r IN SELECT * FROM dedupe_pairs ORDER BY grp LOOP
    -- 1. Preserve thumb_image_id on canonical survivor if missing
    IF r.preserve_thumb IS NOT NULL THEN
      SELECT thumb_image_id INTO v_old_thumb FROM dex.org WHERE nid = r.keep_nid;
      IF v_old_thumb IS NULL THEN
        UPDATE dex.org SET thumb_image_id = r.preserve_thumb WHERE nid = r.keep_nid AND thumb_image_id IS NULL;
        INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
        VALUES ('org', r.keep_eid, 'update',
                jsonb_build_object('thumb_image_id', NULL),
                jsonb_build_object('thumb_image_id', r.preserve_thumb),
                c_src, r.citation_url,
                '0034: preserved thumb_image_id from retired duplicate ' || r.retire_eid || ' (' || r.grp || ').');
      END IF;
    END IF;

    -- 2. Preserve official https website on canonical survivor when retired row had the newer/official URL
    IF r.preserve_website IS NOT NULL THEN
      SELECT website INTO v_old_web FROM dex.org WHERE nid = r.keep_nid;
      IF v_old_web IS DISTINCT FROM r.preserve_website THEN
        UPDATE dex.org SET website = r.preserve_website WHERE nid = r.keep_nid;
        INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
        VALUES ('org', r.keep_eid, 'update',
                jsonb_build_object('website', v_old_web),
                jsonb_build_object('website', r.preserve_website),
                c_src, r.citation_url,
                '0034: preserved official website from retired duplicate ' || r.retire_eid || ' (' || r.grp || ').');
      END IF;
    END IF;

    -- 3. Retire duplicate row (never delete)
    SELECT valid_to INTO v_retire_vt FROM dex.org WHERE nid = r.retire_nid;
    IF v_retire_vt IS NULL THEN
      UPDATE dex.org
         SET valid_to = GREATEST('2026-12-18'::date, COALESCE(valid_from, '2026-12-18'::date))
       WHERE nid = r.retire_nid AND valid_to IS NULL;
      INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
      VALUES ('org', r.retire_eid, 'retire',
              jsonb_build_object('valid_to', NULL),
              jsonb_build_object('valid_to', (SELECT valid_to FROM dex.org WHERE nid = r.retire_nid), 'redirect_to', r.keep_eid),
              c_src, r.citation_url,
              '0034: ' || r.rationale);
    END IF;

    -- 4. Insert dex.redirect for retired entity_id -> canonical survivor
    IF NOT EXISTS (SELECT 1 FROM dex.redirect WHERE old_id = r.retire_eid) THEN
      INSERT INTO dex.redirect (old_id, new_id, at, reason)
      VALUES (r.retire_eid, r.keep_eid, '2026-12-18', '0034 (#8 dedupe): duplicate of ' || r.keep_eid || ' (' || r.grp || ')');
      INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
      VALUES ('redirect', r.retire_eid, 'insert', NULL,
              jsonb_build_object('old_id', r.retire_eid, 'new_id', r.keep_eid, 'at', '2026-12-18'),
              c_src, r.citation_url,
              '0034: redirect retired duplicate ' || r.retire_eid || ' -> ' || r.keep_eid || '.');
    END IF;
  END LOOP;

  -- After-checks
  IF (SELECT count(*) FROM dedupe_pairs p JOIN dex.org o ON o.nid = p.retire_nid WHERE o.valid_to IS NOT NULL) <> 7 THEN
    RAISE EXCEPTION '0034: after-check failed on retired rows';
  END IF;
  IF (SELECT count(*) FROM dedupe_pairs p JOIN dex.redirect d ON d.old_id = p.retire_eid AND d.new_id = p.keep_eid) <> 7 THEN
    RAISE EXCEPTION '0034: after-check failed on redirect rows';
  END IF;
  RAISE NOTICE '0034: retired 7 confirmed duplicate commercial orgs and added 7 redirects';
END $$;

COMMIT;
