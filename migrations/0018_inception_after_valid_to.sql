-- 0018_inception_after_valid_to.sql
-- Two orgs have a founding date later than their end date, so the timeline runs backwards.
--
-- Where the dates live:
--   dex.org.valid_to          end date (profiles and /valid-to.json export this)
--   dex.org.meta.inception    founding date, copied from v3 entity.inception
--                             (tools/load_v3.sql). DESIGN.md §9 keeps it in meta,
--                             not valid_from, because these two rows conflict.
-- export_snapshot.py reads valid_to and does not export inception.
-- dex.change is the 0005 editor ledger. One 'update' row per org, changed fields only.
--
-- Wikidata entity JSON, retrieved 2026-11-27, one request each (P571 inception, P576 dissolved):
--
-- wikidata:Q7537634 Skycraft Air Transport, "former Canadian airline"
--   P571 +2004-00-00 precision 9 (year). Reference: imported from English Wikipedia (P143 = Q328).
--   P576 +1994-00-00 precision 9 (year). Same reference.
--   That article's infobox is commenced=1979, ceased=1994 ("operated between 1979 and 1994").
--   P571 does not match the article it cites, and it is after P576, so the founding date is the
--   bad field. Wikidata has no founding date that agrees with its own source. Do not invent 1979.
--   Remove meta.inception. Leave valid_to.
--
-- wikidata:Q8045809 YAGO, "Networking company"
--   P571 somevalue, and +2014-09-01 precision 11 (day), Crunchbase reference.
--   P576 +1990-00-00 precision 8 (decade), no reference.
--   The published snapshot stores valid_to = 1990-01-01 (handoff/10). That is the decade value
--   with the missing month and day filled in as 01. Wikidata does not state a dissolution day.
--   The end date is the bad field. Set valid_to null. Leave meta.inception.
--
-- Touches only these two entity_ids, and only while meta.inception::date is still after valid_to.
-- A second run matches nothing and writes nothing. No id changes and no redirects.
-- Do not apply to production from this file alone; apply on a local copy first.

\set ON_ERROR_STOP 1
BEGIN;

DO $m$
DECLARE
  sky_inception text;
  sky_valid_to date;
  yago_inception text;
  yago_valid_to date;
  n int;
  n_upd int := 0;
BEGIN
  SELECT meta->>'inception', valid_to
    INTO sky_inception, sky_valid_to
    FROM dex.org
   WHERE entity_id = 'wikidata:Q7537634'
     AND valid_to IS NOT NULL
     AND meta->>'inception' IS NOT NULL
     AND (meta->>'inception')::date > valid_to;

  SELECT meta->>'inception', valid_to
    INTO yago_inception, yago_valid_to
    FROM dex.org
   WHERE entity_id = 'wikidata:Q8045809'
     AND valid_to IS NOT NULL
     AND meta->>'inception' IS NOT NULL
     AND (meta->>'inception')::date > valid_to;

  IF sky_inception IS NULL AND yago_inception IS NULL THEN
    RAISE NOTICE '0018: 0 orgs with inception > valid_to; no-op';
    RETURN;
  END IF;

  INSERT INTO dex.source (source_id, title, publisher, url, retrieved_at, notes)
  VALUES (
    'wikidata-p571-p576-2026-11-27',
    'Wikidata P571 inception and P576 dissolved for Q7537634 and Q8045809',
    'Wikimedia Foundation',
    'https://www.wikidata.org/',
    DATE '2026-11-27',
    'Entity JSON retrieved 2026-11-27. Q7537634 P571 +2004 (year) contradicts P576 +1994 (year) and the cited English Wikipedia article (commenced 1979, ceased 1994); meta.inception removed. Q8045809 P576 +1990 precision 8 is a decade with no reference, not a dissolution day; valid_to cleared.'
  )
  ON CONFLICT (source_id) DO NOTHING;

  IF sky_inception IS NOT NULL THEN
    UPDATE dex.org
       SET meta = NULLIF(meta - 'inception', '{}'::jsonb)
     WHERE entity_id = 'wikidata:Q7537634'
       AND valid_to IS NOT NULL
       AND meta->>'inception' IS NOT NULL
       AND (meta->>'inception')::date > valid_to;
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n <> 1 THEN
      RAISE EXCEPTION '0018: expected to clear inception on wikidata:Q7537634, updated %', n;
    END IF;
    INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
    VALUES (
      'org', 'wikidata:Q7537634', 'update',
      jsonb_build_object('inception', sky_inception),
      jsonb_build_object('inception', NULL),
      'wikidata-p571-p576-2026-11-27',
      'https://www.wikidata.org/wiki/Special:EntityData/Q7537634.json',
      '0018: P571 +2004 contradicts P576 +1994 and the cited enwiki dates (1979-1994); null meta.inception'
    );
    n_upd := n_upd + 1;
  END IF;

  IF yago_inception IS NOT NULL THEN
    UPDATE dex.org
       SET valid_to = NULL
     WHERE entity_id = 'wikidata:Q8045809'
       AND valid_to IS NOT NULL
       AND meta->>'inception' IS NOT NULL
       AND (meta->>'inception')::date > valid_to;
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n <> 1 THEN
      RAISE EXCEPTION '0018: expected to clear valid_to on wikidata:Q8045809, updated %', n;
    END IF;
    INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
    VALUES (
      'org', 'wikidata:Q8045809', 'update',
      jsonb_build_object('valid_to', yago_valid_to),
      jsonb_build_object('valid_to', NULL),
      'wikidata-p571-p576-2026-11-27',
      'https://www.wikidata.org/wiki/Special:EntityData/Q8045809.json',
      '0018: P576 +1990 precision 8 is a decade, not a dissolution day; null valid_to'
    );
    n_upd := n_upd + 1;
  END IF;

  IF EXISTS (
    SELECT 1 FROM dex.org
     WHERE entity_id IN ('wikidata:Q7537634', 'wikidata:Q8045809')
       AND meta->>'inception' IS NOT NULL
       AND valid_to IS NOT NULL
       AND (meta->>'inception')::date > valid_to
  ) THEN
    RAISE EXCEPTION '0018: inception is still after valid_to';
  END IF;

  RAISE NOTICE '0018: updated % orgs', n_upd;
END
$m$;

COMMIT;
