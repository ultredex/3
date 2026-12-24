-- 0035_zz_country_wikidata_9.sql
-- Cleanup queue item #9: resolve country = 'zz' to unambiguous non-historic ISO 3166-1 alpha-2 country
-- for 99 organizations using Wikidata P17 (country) / P159 (headquarters location -> country).
--
-- Scope (audited 2026-12-18 against production Neon br-sparkling-river-b445pvqb + Wikidata SPARQL):
--   * Production has 621 orgs with country = 'zz' (620 with wikidata_q).
--   * 100 orgs have a single unambiguous current non-historic ISO2 country in Wikidata P17/P159
--     (91 in 'nl' stuck in 'zz' because Wikidata uses Q55 Netherlands rather than Q29999 Kingdom of the Netherlands).
--   * wikidata:Q1141173 (Marriott -> 'us') is excluded here because it is already handled by draft PR #272 (0033).
--   * Remaining 521 orgs (496 missing P17/P159 in Wikidata, 21 historical-only states, 4 multi-country/conflict)
--     are left untouched as 'zz' (never guess).
--   * Verified 0 new (name, country) duplicate collisions among current orgs.
--   * Nothing deleted, no public ID changes, no redirects needed. Idempotent rerun is a no-op.
--   * Numbering: 0035 (independent of 0031, 0032, 0033, 0034).

\set ON_ERROR_STOP 1
BEGIN;

DO $$
BEGIN
  IF to_regclass('dex.source') IS NULL OR to_regclass('dex.change') IS NULL
     OR to_regclass('dex.org') IS NULL OR to_regclass('dex.country') IS NULL THEN
    RAISE EXCEPTION '0035: not an Ultredex dex schema';
  END IF;
END $$;

DROP TABLE IF EXISTS pg_temp.zz_fix;
CREATE TEMP TABLE zz_fix (
  entity_id text PRIMARY KEY,
  new_country char(2) NOT NULL,
  method text NOT NULL,
  citation_url text NOT NULL,
  nid int
) ON COMMIT DROP;

INSERT INTO zz_fix (entity_id, new_country, method, citation_url) VALUES
  ('wikidata:Q141577630', 'dk', 'wd_p17_only', 'https://www.wikidata.org/wiki/Q141577630'),
  ('wikidata:Q2354839', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q2354839'),
  ('wikidata:Q4688142', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q4688142'),
  ('wikidata:Q367516', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q367516'),
  ('wikidata:Q407298', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q407298'),
  ('wikidata:Q478476', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q478476'),
  ('wikidata:Q3112416', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q3112416'),
  ('wikidata:Q113527768', 'nl', 'wd_p17_only', 'https://www.wikidata.org/wiki/Q113527768'),
  ('wikidata:Q5011075', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q5011075'),
  ('wikidata:Q1150325', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q1150325'),
  ('wikidata:Q1187202', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q1187202'),
  ('wikidata:Q940714', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q940714'),
  ('wikidata:Q5317241', 'nl', 'wd_p17_only', 'https://www.wikidata.org/wiki/Q5317241'),
  ('wikidata:Q5610212', 'nl', 'wd_p17_only', 'https://www.wikidata.org/wiki/Q5610212'),
  ('wikidata:Q4631310', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q4631310'),
  ('wikidata:Q4040709', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q4040709'),
  ('wikidata:Q1063314', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q1063314'),
  ('wikidata:Q6188850', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q6188850'),
  ('wikidata:Q181912', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q181912'),
  ('wikidata:Q7878880', 'nl', 'wd_p17_only', 'https://www.wikidata.org/wiki/Q7878880'),
  ('wikidata:Q1061296', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q1061296'),
  ('wikidata:Q25052889', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q25052889'),
  ('wikidata:Q2785910', 'nl', 'wd_p17_only', 'https://www.wikidata.org/wiki/Q2785910'),
  ('wikidata:Q3193881', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q3193881'),
  ('wikidata:Q16961343', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q16961343'),
  ('wikidata:Q2482723', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q2482723'),
  ('wikidata:Q426851', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q426851'),
  ('wikidata:Q76737829', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q76737829'),
  ('wikidata:Q2449781', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q2449781'),
  ('wikidata:Q133817100', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q133817100'),
  ('wikidata:Q2177161', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q2177161'),
  ('wikidata:Q97521248', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q97521248'),
  ('wikidata:Q2279702', 'nl', 'wd_p17_only', 'https://www.wikidata.org/wiki/Q2279702'),
  ('wikidata:Q7493634', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q7493634'),
  ('wikidata:Q2326259', 'nl', 'wd_p17_only', 'https://www.wikidata.org/wiki/Q2326259'),
  ('wikidata:Q520869', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q520869'),
  ('wikidata:Q19926543', 'nl', 'wd_p17_only', 'https://www.wikidata.org/wiki/Q19926543'),
  ('wikidata:Q246952', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q246952'),
  ('wikidata:Q4037864', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q4037864'),
  ('wikidata:Q135323292', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q135323292'),
  ('wikidata:Q55639052', 'us', 'wd_p17_only', 'https://www.wikidata.org/wiki/Q55639052'),
  ('wikidata:Q4778767', 'jp', 'wd_p17_only', 'https://www.wikidata.org/wiki/Q4778767'),
  ('wikidata:Q4697871', 'us', 'wd_p17_only', 'https://www.wikidata.org/wiki/Q4697871'),
  ('wikidata:Q10926935', 'cn', 'wd_p17_only', 'https://www.wikidata.org/wiki/Q10926935'),
  ('wikidata:Q3047750', 'cd', 'wd_p17_only', 'https://www.wikidata.org/wiki/Q3047750'),
  ('wikidata:Q136385866', 'nl', 'wd_p17_only', 'https://www.wikidata.org/wiki/Q136385866'),
  ('wikidata:Q4729088', 'nl', 'wd_p17_only', 'https://www.wikidata.org/wiki/Q4729088'),
  ('wikidata:Q2132680', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q2132680'),
  ('wikidata:Q60556093', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q60556093'),
  ('wikidata:Q101626870', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q101626870'),
  ('wikidata:Q2533302', 'nl', 'wd_p17_only', 'https://www.wikidata.org/wiki/Q2533302'),
  ('wikidata:Q106845206', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q106845206'),
  ('wikidata:Q52602203', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q52602203'),
  ('wikidata:Q28402421', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q28402421'),
  ('wikidata:Q952259', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q952259'),
  ('wikidata:Q124657088', 'nl', 'wd_p17_only', 'https://www.wikidata.org/wiki/Q124657088'),
  ('wikidata:Q110561681', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q110561681'),
  ('wikidata:Q140701246', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q140701246'),
  ('wikidata:Q4036791', 'nl', 'wd_p17_only', 'https://www.wikidata.org/wiki/Q4036791'),
  ('wikidata:Q89098384', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q89098384'),
  ('wikidata:Q2345560', 'nl', 'wd_p17_only', 'https://www.wikidata.org/wiki/Q2345560'),
  ('wikidata:Q5341345', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q5341345'),
  ('wikidata:Q2062962', 'nl', 'wd_p17_only', 'https://www.wikidata.org/wiki/Q2062962'),
  ('wikidata:Q1453594', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q1453594'),
  ('wikidata:Q74542290', 'nl', 'wd_p17_only', 'https://www.wikidata.org/wiki/Q74542290'),
  ('wikidata:Q2238559', 'nl', 'wd_p17_only', 'https://www.wikidata.org/wiki/Q2238559'),
  ('wikidata:Q2134391', 'nl', 'wd_p17_only', 'https://www.wikidata.org/wiki/Q2134391'),
  ('wikidata:Q338633', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q338633'),
  ('wikidata:Q1718924', 'nl', 'wd_p17_only', 'https://www.wikidata.org/wiki/Q1718924'),
  ('wikidata:Q1838704', 'nl', 'wd_p17_only', 'https://www.wikidata.org/wiki/Q1838704'),
  ('wikidata:Q109451256', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q109451256'),
  ('wikidata:Q5573512', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q5573512'),
  ('wikidata:Q126033203', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q126033203'),
  ('wikidata:Q28406140', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q28406140'),
  ('wikidata:Q4300550', 'nl', 'wd_p17_only', 'https://www.wikidata.org/wiki/Q4300550'),
  ('wikidata:Q122460465', 'nl', 'wd_p17_only', 'https://www.wikidata.org/wiki/Q122460465'),
  ('wikidata:Q62393564', 'nl', 'wd_p17_only', 'https://www.wikidata.org/wiki/Q62393564'),
  ('wikidata:Q2331980', 'nl', 'wd_p17_only', 'https://www.wikidata.org/wiki/Q2331980'),
  ('wikidata:Q141600815', 'nl', 'wd_p17_only', 'https://www.wikidata.org/wiki/Q141600815'),
  ('wikidata:Q106390300', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q106390300'),
  ('wikidata:Q951676', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q951676'),
  ('wikidata:Q50398605', 'nl', 'wd_p17_only', 'https://www.wikidata.org/wiki/Q50398605'),
  ('wikidata:Q25245404', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q25245404'),
  ('wikidata:Q27963467', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q27963467'),
  ('wikidata:Q17031826', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q17031826'),
  ('wikidata:Q55640416', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q55640416'),
  ('wikidata:Q136654590', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q136654590'),
  ('wikidata:Q851481', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q851481'),
  ('wikidata:Q58477605', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q58477605'),
  ('wikidata:Q2382166', 'nl', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q2382166'),
  ('wikidata:Q2818064', 'nl', 'wd_p159_hq_only', 'https://www.wikidata.org/wiki/Q2818064'),
  ('wikidata:Q4699029', 'nl', 'wd_p159_hq_only', 'https://www.wikidata.org/wiki/Q4699029'),
  ('wikidata:Q2042126', 'nl', 'wd_p159_hq_only', 'https://www.wikidata.org/wiki/Q2042126'),
  ('wikidata:Q16849675', 'nl', 'wd_p159_hq_only', 'https://www.wikidata.org/wiki/Q16849675'),
  ('wikidata:Q7245466', 'nl', 'wd_p159_hq_only', 'https://www.wikidata.org/wiki/Q7245466'),
  ('wikidata:Q131152000', 'fi', 'wd_p17_only', 'https://www.wikidata.org/wiki/Q131152000'),
  ('wikidata:Q7696136', 'nl', 'wd_p159_hq_only', 'https://www.wikidata.org/wiki/Q7696136'),
  ('wikidata:Q13550494', 'nl', 'wd_p159_hq_only', 'https://www.wikidata.org/wiki/Q13550494'),
  ('wikidata:Q141696489', 'ge', 'wd_p17_p159_agree', 'https://www.wikidata.org/wiki/Q141696489');

DO $$
DECLARE
  c_src constant text := 'zz-country-wikidata-9-2026-12-18';
  n_found int;
  n_bad int;
  n_updated int := 0;
  r record;
BEGIN
  UPDATE zz_fix z SET nid = o.nid FROM dex.org o WHERE o.entity_id = z.entity_id;
  SELECT count(*) INTO n_found FROM zz_fix WHERE nid IS NOT NULL;
  IF n_found <> 99 THEN
    RAISE EXCEPTION '0035: matched % of 99 target orgs; wrong database?', n_found;
  END IF;

  SELECT count(*) INTO n_bad
    FROM zz_fix z JOIN dex.org o ON o.nid = z.nid
   WHERE o.country <> 'zz' AND o.country <> z.new_country;
  IF n_bad > 0 THEN
    RAISE EXCEPTION '0035: % target orgs already have a different non-zz country; aborting', n_bad;
  END IF;

  INSERT INTO dex.source (source_id, title, publisher, url, retrieved_at, license_id, notes)
  VALUES (
    c_src,
    'Wikidata SPARQL P17/P159 country resolution for country=zz organizations (cleanup queue #9)',
    'Wikidata',
    'https://query.wikidata.org/sparql',
    '2026-12-18',
    'cc0-1.0',
    'Unambiguous single non-historic ISO 3166-1 alpha-2 country from Wikidata P17 (including Q55 Netherlands -> nl) and P159 HQ country. Excludes wikidata:Q1141173 (Marriott, handled by 0033) and all multi-country, conflicting, or historical-only items.'
  ) ON CONFLICT (source_id) DO NOTHING;

  FOR r IN
    SELECT z.nid, z.entity_id, z.new_country, z.method, z.citation_url
      FROM zz_fix z JOIN dex.org o ON o.nid = z.nid
     WHERE o.country = 'zz'
     ORDER BY z.nid
  LOOP
    UPDATE dex.org SET country = r.new_country WHERE nid = r.nid AND country = 'zz';
    INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
    VALUES ('org', r.entity_id, 'update',
            jsonb_build_object('country', 'zz'),
            jsonb_build_object('country', trim(r.new_country)),
            c_src, r.citation_url,
            '0035 (#9): resolved country zz -> ' || trim(r.new_country) || ' via ' || r.method || '.');
    n_updated := n_updated + 1;
  END LOOP;

  SELECT count(*) INTO n_found
    FROM zz_fix z JOIN dex.org o ON o.nid = z.nid
   WHERE o.country = z.new_country;
  IF n_found <> 99 THEN
    RAISE EXCEPTION '0035: after-check failed: % of 99 orgs have expected country', n_found;
  END IF;
  RAISE NOTICE '0035: updated % orgs (total 99 at target country)', n_updated;
END $$;

COMMIT;
