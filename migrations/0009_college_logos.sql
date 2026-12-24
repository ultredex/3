-- 0009_college_logos.sql
-- Freely licensed logos (Wikidata P154) and seals (P158) for US colleges, from Wikimedia Commons.
-- Targets the database the snapshot exporter reads. Run from the repo root.
-- dex.change is production's 0005 ledger, the same columns migrations/0023_brand_logos_batch1.sql
-- and migrations/0024_brand_logos_batch2.sql write:
--   table_name, record_id, action, before, after, source_id, citation_url, note.
-- The 0001 columns this file used to write map as:
--   at          -> at (column default now(); not listed on the insert)
--   effective   -> no column. The retrieval date stays on dex.image.retrieved_at and is named in note.
--   subject     -> record_id. An image insert uses image_id; the org entity_id moves to after.entity_id.
--                  A thumb update uses the org entity_id.
--   op          -> action ('insert' or 'update')
--   before      -> before (null on insert; {"thumb_image_id": null} on the thumb update)
--   after       -> after, changed fields only, the same keys 0023 and 0024 use
--   source_id   -> source_id
--   batch       -> no column. college-logos-20261119 is named in note.
--   (none)      -> citation_url, the Commons file page (previously inside after.source_url)
--   (none)      -> note, the Wikidata item plus the batch id (previously inside after.evidence)
-- Applying this file to Neon is a separate decision. This change does not apply it.
--
-- Data: fixes/college-logos-20261119.tsv (1,360 rows, built by tools/verify/wd_logos.py on 2026-11-19):
--   one row per (Wikidata item, IPEDS id, role) with the Commons file, its license (Commons extmetadata
--   LicenseShortName -> dex.license id), Artist as attribution, the Commons file page as source_url,
--   is_trademark from the Commons Restrictions field, and ncaa_d1 (an athletics program with
--   P1268 = item and P118 = NCAA Division I, Q2842604). The builder already dropped NonFree files,
--   files not on Commons, licenses with no dex.license id, CC BY* files with no author, and extra
--   values of the same role (fixes/college-logos-skipped-20261119.tsv).
-- Eight photograph rows were removed from that file (campus signs, an entrance, a clock tower, a building, a statue):
--   Cornell University Sign 20240525.jpg, Main entrance to NSU IMG 2031.JPG, RRC sign.JPG,
--   Welch Clock Tower.jpg, Fremont College Building.jpg, SRCSign.JPG,
--   UNF Osprey Statue.JPG, Williamson College Campus Sign.png.
--   Cornell's seal (Cornell University No White Background Logo.svg) stays, so that org's thumb is the seal.
--   Logo LakeviewCON new.jpg stays; it is a wordmark, not a photograph.
--
-- Matching, in order: dex.org.wikidata_q = item; otherwise the org whose IPEDS id (ipeds: entity_id or
-- org_ident ipeds) equals the row's IPEDS id, only when no other item in the file claims that IPEDS id.
-- Applies only to orgs with no thumb and no logo/seal image yet. Per org: inserts the logo and/or seal
-- as public Commons images (url null, file set; dex.image_x builds the FilePath URL) and sets
-- thumb_image_id to the logo, else the seal. One dex.change row per inserted image and per thumb set
-- (source wikidata-commons-logos-2026-11-19; batch id college-logos-20261119 is in note).
-- Guards: the file must have 1,360 rows and only free license ids; at least 1,000 orgs must match.
-- Only orgs with no thumb and no logo/seal image are touched. Nothing in dex is deleted.
-- When every matched org already has its thumb, it returns without writing (rerun = no-op).
-- Local test: tools/verify/college_logos_test.sh (shared schema tools/verify/local_schema.sql;
-- synthetic fixtures, not a production copy).

\set ON_ERROR_STOP 1
BEGIN;

INSERT INTO dex.source (source_id, title, publisher, url, retrieved_at, notes) VALUES
 ('wikidata-commons-logos-2026-11-19', 'Wikidata P154 logo / P158 seal by IPEDS id (P1771), licenses from Wikimedia Commons extmetadata',
  'Wikimedia Foundation', 'https://commons.wikimedia.org/', '2026-11-19',
  'Per-file Commons page in dex.image.source_url and dex.change.citation_url; Wikidata item and batch college-logos-20261119 in dex.change.note')
ON CONFLICT (source_id) DO NOTHING;

CREATE TEMP TABLE lg (qid text, ipeds text, role text, file text, license_id text, license_raw text, attribution text,
  source_url text, is_trademark text, mime text, width text, height text, bytes text, sha1 text, ncaa_d1 text,
  wikidata_url text, retrieved text) ON COMMIT DROP;
\copy lg from 'fixes/college-logos-20261119.tsv' with (format csv, delimiter E'\t', header true, quote E'\x01')
ALTER TABLE lg ADD COLUMN nid int, ADD COLUMN image_id int;

CREATE TEMP TABLE lg_ip ON COMMIT DROP AS
SELECT o.nid, coalesce(i.value, substr(o.entity_id, 7)) AS ipeds
  FROM dex.org o
  LEFT JOIN dex.org_ident i ON i.nid = o.nid AND i.sch = (SELECT sch FROM dex.id_scheme WHERE scheme = 'ipeds')
 WHERE o.entity_id LIKE 'ipeds:%' OR i.value IS NOT NULL;

UPDATE lg SET nid = o.nid FROM dex.org o WHERE o.wikidata_q = substr(lg.qid, 2)::int;
UPDATE lg SET nid = x.nid
  FROM (SELECT ipeds, min(nid) nid FROM lg_ip GROUP BY ipeds HAVING count(DISTINCT nid) = 1) x
 WHERE lg.nid IS NULL AND x.ipeds = lg.ipeds
   AND NOT EXISTS (SELECT 1 FROM lg l2 WHERE l2.ipeds = lg.ipeds AND l2.qid <> lg.qid);

DO $$
DECLARE n_rows int; n_bad int; n_match int; n_todo int;
BEGIN
  SELECT count(*), count(*) FILTER (WHERE license_id IN ('fair-use', 'unknown') OR license_id IS NULL
                                       OR license_id NOT IN (SELECT license_id FROM dex.license)
                                       OR role NOT IN ('logo', 'seal') OR file IS NULL OR file = ''
                                       OR source_url NOT LIKE 'https://commons.wikimedia.org/wiki/File:%'),
         count(DISTINCT nid)
    INTO n_rows, n_bad, n_match FROM lg;
  IF n_rows <> 1360 OR n_bad <> 0 THEN
    RAISE EXCEPTION '0009: expected 1360 clean rows in fixes/college-logos-20261119.tsv, found % (% bad)', n_rows, n_bad;
  END IF;
  IF n_match < 1000 THEN
    RAISE EXCEPTION '0009: only % orgs matched (expected 1,220); wrong database?', n_match;
  END IF;
END $$;

-- orgs to change: matched, no thumb, no logo/seal image yet
CREATE TEMP TABLE lg_org ON COMMIT DROP AS
SELECT DISTINCT lg.nid FROM lg JOIN dex.org o USING (nid)
 WHERE o.thumb_image_id IS NULL
   AND NOT EXISTS (SELECT 1 FROM dex.image i WHERE i.nid = lg.nid AND i.role IN ('logo', 'seal'));
DELETE FROM lg WHERE nid IS NULL OR nid NOT IN (SELECT nid FROM lg_org);

DO $$
DECLARE n_org int; n_img int; n_thumb int; n_chg int;
BEGIN
  SELECT count(*) INTO n_org FROM lg_org;
  IF n_org = 0 THEN
    RAISE NOTICE '0009: 0 orgs left without a thumb; no-op';
    RETURN;
  END IF;

  WITH ins AS (
    INSERT INTO dex.image (nid, role, url, file, license_id, license_raw, attribution, source_url, public, is_trademark, retrieved_at)
    SELECT nid, role::dex.image_role, NULL, file, license_id, nullif(license_raw, ''), nullif(attribution, ''), source_url,
           true, is_trademark = '1', retrieved::date
      FROM lg ORDER BY nid, role
    RETURNING image_id, nid, role::text AS role)
  UPDATE lg SET image_id = ins.image_id FROM ins WHERE ins.nid = lg.nid AND ins.role = lg.role;
  GET DIAGNOSTICS n_img = ROW_COUNT;

  INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
  SELECT 'image', lg.image_id::text, 'insert', NULL,
         jsonb_build_object('entity_id', o.entity_id, 'role', lg.role, 'file', lg.file, 'license_id', lg.license_id,
                            'license_raw', nullif(lg.license_raw, ''), 'attribution', nullif(lg.attribution, ''),
                            'source_url', lg.source_url, 'is_trademark', lg.is_trademark = '1'),
         'wikidata-commons-logos-2026-11-19', lg.source_url,
         'College logo ' || lg.role || ' (college-logos-20261119): Commons file page, retrieved ' || lg.retrieved
           || ' | ' || lg.wikidata_url
    FROM lg JOIN dex.org o USING (nid) ORDER BY lg.nid, lg.role;
  GET DIAGNOSTICS n_chg = ROW_COUNT;

  -- thumb: the logo, else the seal ('logo' < 'seal')
  WITH pick AS (SELECT DISTINCT ON (nid) nid, image_id, source_url, file, license_id, role, wikidata_url, retrieved FROM lg ORDER BY nid, role),
  upd AS (UPDATE dex.org o SET thumb_image_id = p.image_id FROM pick p WHERE o.nid = p.nid AND o.thumb_image_id IS NULL
          RETURNING o.nid, o.entity_id, o.thumb_image_id)
  INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
  SELECT 'org', u.entity_id, 'update', jsonb_build_object('thumb_image_id', NULL),
         jsonb_build_object('thumb_image_id', u.thumb_image_id, 'file', p.file),
         'wikidata-commons-logos-2026-11-19', p.source_url,
         'College logos (college-logos-20261119): thumb set to the new ' || p.role || ', retrieved ' || p.retrieved
           || ' | ' || p.wikidata_url
    FROM upd u JOIN pick p USING (nid) ORDER BY u.nid;
  GET DIAGNOSTICS n_thumb = ROW_COUNT;

  IF n_thumb <> n_org OR n_chg <> n_img OR EXISTS (SELECT 1 FROM lg WHERE image_id IS NULL) THEN
    RAISE EXCEPTION '0009: % orgs, % thumbs set, % images, % image ledger rows', n_org, n_thumb, n_img, n_chg;
  END IF;
  -- every new thumb must pass the exporter's filter (public, not fair-use, https URL)
  IF EXISTS (SELECT 1 FROM lg_org g JOIN dex.org o USING (nid) LEFT JOIN dex.image_x i ON i.image_id = o.thumb_image_id
              WHERE i.image_id IS NULL OR NOT i.public OR coalesce(i.license_id, '') = 'fair-use' OR i.url_full !~ '^https://') THEN
    RAISE EXCEPTION '0009 after-check: a new thumb would not export';
  END IF;
  RAISE NOTICE '0009: % orgs got a thumb, % images inserted (batch college-logos-20261119)', n_thumb, n_img;
END $$;

COMMIT;
