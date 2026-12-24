-- 0025_brand_logos_batch3.sql
-- Logos for 6 more brands that show the generic glyph: Food 4 Less, Family Fare, Lunds and Byerlys,
-- Graduate by Hilton, Waldorf Astoria Hotels and Resorts, Even Hotels. Batch 3 of the brand-logo pass;
-- stacks after 0024_brand_logos_batch2.sql but does not depend on its rows (it only shares the
-- dex.source row, upserted below, and works with or without 0023 or 0024 applied).
--
-- Same format as 0023 / 0024 / migrations/0009_college_logos.sql, adapted to production's slim schema:
--   one dex.image row per logo (role logo, url NULL, file = Wikimedia Commons file name, so dex.image_x builds
--   https://commons.wikimedia.org/wiki/Special:FilePath/<file>), license_id pd, license_raw = the exact Commons
--   license templates, attribution = the Commons author field, source_url = the Commons file page,
--   is_trademark true, public true, retrieved_at 2026-11-28; then dex.org.thumb_image_id = that image.
--   The snapshot exporter reads the thumb through dex.image_x with public, license_id <> 'fair-use' and an https url.
--   dex.change is the 0005 ledger (table_name, record_id, action, before, after, source_id, citation_url, note):
--   one 'insert' row per image (record_id = image_id) and one 'update' row per org thumb (record_id = entity_id).
--
-- Sourcing: only Commons files whose own file page carries a free/PD template, read through the Commons API
-- (extmetadata and wikitext), not the Wikidata P154 claim alone; each file compared with the brand's current logo.
-- Citations: data/brand-logos/README.md (batch-3 section). Nothing non-free, fair-use,
-- redrawn or generated. Waldorf is the 512x612 stacked monogram (WaldorfLogo.svg), usable at marker size;
-- the 35x41 Waldorf-Astoria-Logo.svg is the same design at a tiny default size and is not used.
-- Even Hotels is the trademark-endorsed lockup (four bars + EVEN + "AN IHG HOTEL"); the core four-bar mark
-- matches the current official mark.
-- Held, nothing written: see the batch-3 section of README.md (27 brands screened and held in this pass).
--
-- Matching: dex.org.entity_id = 'wikidata:Q...' and dex.org.wikidata_q agree, kind brand. Applies only to orgs with
-- no thumb and no logo image yet. Nothing is deleted or overwritten. Re-run is a no-op once all six have a thumb.
-- Local test: tools/verify/brand_logos_batch3_test.sh (same shared schema as the batch-1 and
-- batch-2 verifiers, tools/verify/local_schema.sql; shared synthetic fixtures in
-- tools/verify/brand_logos_fixtures.sql, not production copies; 0023 and 0024 applied first,
-- then 0025; also 0025 alone).

\set ON_ERROR_STOP 1
BEGIN;

INSERT INTO dex.source (source_id, title, publisher, url, retrieved_at, notes) VALUES
 ('wikimedia-commons-brand-logos-2026-11-27',
  'Wikimedia Commons logo files (public domain: PD-textlogo / PD-logo) for brands, license read from each Commons file page',
  'Wikimedia Foundation', 'https://commons.wikimedia.org/', '2026-11-27',
  'Per-file Commons page in dex.image.source_url and dex.change.citation_url; license template in dex.image.license_raw; full table in data/brand-logos/README.md')
ON CONFLICT (source_id) DO NOTHING;

CREATE TEMP TABLE bl (entity_id text, qid int, brand text, file text, license_id text, license_raw text,
  attribution text, source_url text, is_trademark boolean, nid int, image_id int) ON COMMIT DROP;
INSERT INTO bl (entity_id, qid, brand, file, license_id, license_raw, attribution, source_url, is_trademark) VALUES
  ('wikidata:Q5465282', 5465282, 'Food 4 Less', 'Food4Less logo.svg', 'pd', 'Public domain ({{PD-textlogo}}); restrictions: trademarked ({{Trademarked}})', 'Food 4 Less', 'https://commons.wikimedia.org/wiki/File:Food4Less_logo.svg', true),
  ('wikidata:Q19868045', 19868045, 'Family Fare', 'Family fare 2022.jpg', 'pd', 'Public domain ({{PD-textlogo}})', 'Family Fare', 'https://commons.wikimedia.org/wiki/File:Family_fare_2022.jpg', true),
  ('wikidata:Q19903424', 19903424, 'Lunds and Byerlys', 'Lunds & Byerlys logo.svg', 'pd', 'Public domain ({{PD-textlogo}}); restrictions: trademarked ({{Trademarked}})', 'Lunds & Byerlys', 'https://commons.wikimedia.org/wiki/File:Lunds_%26_Byerlys_logo.svg', true),
  ('wikidata:Q85846030', 85846030, 'Graduate by Hilton', 'Graduate Hotels logo.svg', 'pd', 'Public domain ({{PD-textlogo}}); restrictions: trademarked ({{trademark}})', 'Graduate Hotels', 'https://commons.wikimedia.org/wiki/File:Graduate_Hotels_logo.svg', true),
  ('wikidata:Q3239392', 3239392, 'Waldorf Astoria Hotels and Resorts', 'WaldorfLogo.svg', 'pd', 'Public domain ({{PD-textlogo}}); restrictions: trademarked ({{Trademarked}})', 'Waldorf Astoria Hotels & Resorts', 'https://commons.wikimedia.org/wiki/File:WaldorfLogo.svg', true),
  ('wikidata:Q5416522', 5416522, 'Even Hotels', 'Even-tm-endorsed-logo-evergreen-rgb-en.png', 'pd', 'Public domain ({{PD-logo}}); restrictions: trademarked ({{Trademarked}})', 'Even Hotels', 'https://commons.wikimedia.org/wiki/File:Even-tm-endorsed-logo-evergreen-rgb-en.png', true);

UPDATE bl SET nid = o.nid
  FROM dex.org_x o WHERE o.entity_id = bl.entity_id AND o.wikidata_q = bl.qid AND o.kind = 'brand';

DO $$
DECLARE n_rows int; n_match int; n_bad int;
BEGIN
  SELECT count(*), count(nid), count(*) FILTER (WHERE license_id <> 'pd' OR license_id NOT IN (SELECT license_id FROM dex.license)
           OR source_url NOT LIKE 'https://commons.wikimedia.org/wiki/File:%' OR file IS NULL OR file = '')
    INTO n_rows, n_match, n_bad FROM bl;
  IF n_rows <> 6 OR n_bad <> 0 THEN
    RAISE EXCEPTION '0025: expected 6 clean rows, found % (% bad)', n_rows, n_bad;
  END IF;
  IF n_match < 4 THEN
    RAISE EXCEPTION '0025: only % of 6 brands matched by entity_id + wikidata_q + kind brand; wrong database?', n_match;
  END IF;
END $$;

-- brands to change: matched, no thumb, no logo image yet
DELETE FROM bl WHERE nid IS NULL
   OR EXISTS (SELECT 1 FROM dex.org o WHERE o.nid = bl.nid AND o.thumb_image_id IS NOT NULL)
   OR EXISTS (SELECT 1 FROM dex.image i WHERE i.nid = bl.nid AND i.role = 'logo');

DO $$
DECLARE n_org int; n_img int; n_thumb int; n_chg int; n_chg2 int; v_src text := 'wikimedia-commons-brand-logos-2026-11-27';
BEGIN
  SELECT count(*) INTO n_org FROM bl;
  IF n_org = 0 THEN
    RAISE NOTICE '0025: 0 brands left without a logo; no-op';
    RETURN;
  END IF;

  WITH ins AS (
    INSERT INTO dex.image (nid, role, url, file, license_id, license_raw, attribution, source_url, public, is_trademark, retrieved_at)
    SELECT nid, 'logo'::dex.image_role, NULL, file, license_id, license_raw, attribution, source_url, true, is_trademark, DATE '2026-11-28'
      FROM bl ORDER BY nid
    RETURNING image_id, nid)
  UPDATE bl SET image_id = ins.image_id FROM ins WHERE ins.nid = bl.nid;
  GET DIAGNOSTICS n_img = ROW_COUNT;

  INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
  SELECT 'image', bl.image_id::text, 'insert', NULL,
         jsonb_build_object('entity_id', bl.entity_id, 'role', 'logo', 'file', bl.file, 'license_id', bl.license_id,
                            'license_raw', bl.license_raw, 'attribution', bl.attribution, 'source_url', bl.source_url,
                            'is_trademark', bl.is_trademark),
         v_src, bl.source_url, 'Brand logo batch 3 (' || bl.brand || '): Commons file page license read 2026-11-28'
    FROM bl ORDER BY bl.nid;
  GET DIAGNOSTICS n_chg = ROW_COUNT;

  WITH upd AS (
    UPDATE dex.org o SET thumb_image_id = bl.image_id FROM bl
     WHERE o.nid = bl.nid AND o.thumb_image_id IS NULL
    RETURNING o.nid, o.entity_id, o.thumb_image_id)
  INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
  SELECT 'org', u.entity_id, 'update', jsonb_build_object('thumb_image_id', NULL),
         jsonb_build_object('thumb_image_id', u.thumb_image_id, 'file', bl.file),
         v_src, bl.source_url, 'Brand logo batch 3 (' || bl.brand || '): thumb set to the new logo image'
    FROM upd u JOIN bl USING (nid) ORDER BY u.nid;
  GET DIAGNOSTICS n_chg2 = ROW_COUNT;
  SELECT count(*) INTO n_thumb FROM dex.org o JOIN bl USING (nid) WHERE o.thumb_image_id = bl.image_id;

  IF n_thumb <> n_org OR n_img <> n_org OR n_chg <> n_org OR n_chg2 <> n_org OR EXISTS (SELECT 1 FROM bl WHERE image_id IS NULL) THEN
    RAISE EXCEPTION '0025: % brands, % thumbs set, % images, % image ledger rows, % thumb ledger rows', n_org, n_thumb, n_img, n_chg, n_chg2;
  END IF;
  -- every new thumb must pass the exporter's filter (public, not fair-use, https URL)
  IF EXISTS (SELECT 1 FROM bl JOIN dex.org o USING (nid) LEFT JOIN dex.image_x i ON i.image_id = o.thumb_image_id
              WHERE i.image_id IS NULL OR NOT i.public OR coalesce(i.license_id, '') = 'fair-use' OR i.url_full !~ '^https://') THEN
    RAISE EXCEPTION '0025 after-check: a new thumb would not export';
  END IF;
  RAISE NOTICE '0025: % brands got a logo thumb, % images inserted, % change rows (batch brand-logos-batch3)', n_thumb, n_img, n_chg + n_chg2;
END $$;

COMMIT;
