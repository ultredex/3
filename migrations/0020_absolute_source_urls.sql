-- 0020_absolute_source_urls.sql
-- Dater item 5 (handoff/09-db-cleanup-queue.md, from handoff/08-db-findings.md):
-- three dex.source.url values are relative paths:
--   static/postal/NOTICE
--   geo/world/adm1/gbmix_20261101/world_adm1_gbmix_20261101_index.csv
--   geo/world/adm2/gbmix_20261031/world_adm2_gbmix_20261031_index.csv
--
-- The inserts are not in migrations/ or tools/. handoff/08 names the urls and
-- not the source_ids, and there is no local dump. Each of those urls is one
-- row. This file reads that row's source_id, then updates only that id, and
-- only while url is still the relative value. A second run matches nothing
-- and writes nothing. Other urls, including other relative paths, stay.
-- dex.change is the 0005 editor ledger. One 'update' row per url actually
-- changed. Do not apply to production from this file alone; apply on a local
-- copy first.
--
-- static/postal/NOTICE
--   Local attribution file for the postal pack (reports/postal-2026-10-31.md).
--   It is not on the site: /snap/udx046/postal/NOTICE and /snap/udx045/postal/NOTICE
--   return 404. The notice leads with GeoNames. The repo already cites that
--   export as https://download.geonames.org/export/zip/ (migrations/0004_postal.sql
--   source geonames-postal-2026-10-31, and app/src/web/main.ts). That page
--   answers 200. Royal Mail, Census, StatCan, ABS and GISCO stay on their own
--   0004 source rows.
--
-- geo/world/adm1/gbmix_20261101/world_adm1_gbmix_20261101_index.csv
--   Local index of the 2026-11-01 gbmix ADM1 build (reports/world-adm1-fixes-2026-11-01.md).
--   Not published under /snap or on ultredex-geo. Default source is geoBoundaries
--   gbOpen, 193 of 204 countries (reports/world-adm1-2026-10-31.md). The repo
--   NOTICE cites www.geoboundaries.org. Canonical page https://www.geoboundaries.org/
--   answers 200. IT (ISTAT) and BR (IBGE) are official swaps and are not that page.
--
-- geo/world/adm2/gbmix_20261031/world_adm2_gbmix_20261031_index.csv
--   Local index of the 2026-10-31 gbmix ADM2 build (reports/world-adm2-2026-10-31.md).
--   Same publisher page. Default source is geoBoundaries gbOpen, 171 of 180
--   countries. DE (BKG), IT (ISTAT) and BR (IBGE) are official swaps and are
--   not that page.

\set ON_ERROR_STOP 1
BEGIN;

DO $m$
DECLARE
  v_old text;
  v_new text;
  v_id text;
  n int;
  n_upd int := 0;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM dex.source
     WHERE url IN (
       'static/postal/NOTICE',
       'geo/world/adm1/gbmix_20261101/world_adm1_gbmix_20261101_index.csv',
       'geo/world/adm2/gbmix_20261031/world_adm2_gbmix_20261031_index.csv'
     )
  ) THEN
    RAISE NOTICE '0020: 0 relative source urls left; no-op';
    RETURN;
  END IF;

  FOR v_old, v_new IN
    SELECT * FROM (VALUES
      ('static/postal/NOTICE'::text,
       'https://download.geonames.org/export/zip/'::text),
      ('geo/world/adm1/gbmix_20261101/world_adm1_gbmix_20261101_index.csv',
       'https://www.geoboundaries.org/'),
      ('geo/world/adm2/gbmix_20261031/world_adm2_gbmix_20261031_index.csv',
       'https://www.geoboundaries.org/')
    ) AS v(old_url, new_url)
  LOOP
    SELECT count(*) INTO n FROM dex.source WHERE url = v_old;
    IF n = 0 THEN
      CONTINUE;
    END IF;
    IF n <> 1 THEN
      RAISE EXCEPTION '0020: % rows still have url %', n, v_old;
    END IF;

    SELECT source_id INTO v_id FROM dex.source WHERE url = v_old;

    UPDATE dex.source
       SET url = v_new
     WHERE source_id = v_id
       AND url = v_old;
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n <> 1 THEN
      RAISE EXCEPTION '0020: expected to update source %, updated %', v_id, n;
    END IF;

    INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
    VALUES (
      'source',
      v_id,
      'update',
      jsonb_build_object('url', v_old),
      jsonb_build_object('url', v_new),
      v_id,
      v_new,
      '0020: relative source url replaced with the publisher page'
    );
    n_upd := n_upd + 1;
  END LOOP;

  IF EXISTS (
    SELECT 1 FROM dex.source
     WHERE url IN (
       'static/postal/NOTICE',
       'geo/world/adm1/gbmix_20261101/world_adm1_gbmix_20261101_index.csv',
       'geo/world/adm2/gbmix_20261031/world_adm2_gbmix_20261031_index.csv'
     )
  ) THEN
    RAISE EXCEPTION '0020: a relative source url is still set';
  END IF;

  RAISE NOTICE '0020: updated % source urls', n_upd;
END
$m$;

COMMIT;
