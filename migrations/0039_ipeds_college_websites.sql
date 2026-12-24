-- 0039_ipeds_college_websites.sql
-- Backfill dex.org.website for the 132 IPEDS colleges whose website is NULL,
-- from the official IPEDS HD2024 WEBADDR.
-- Source: NCES IPEDS 2024 Institutional Characteristics Directory (HD2024),
--   https://nces.ed.gov/ipeds/datacenter/data/HD2024.zip (retrieved 2026-12-17).
-- Targets Neon production's 0005 dex.change ledger (table_name, record_id, action,
-- before, after, source_id, citation_url, note).
--
-- Normalization (matches existing dex.org.website values: 5,597 of 5,599 college
-- websites use https://, and 5,450 of them equal 'https://' + HD2024 WEBADDR exactly):
--   1. trim surrounding spaces;
--   2. if the value starts with http:// or https://, lowercase only the scheme;
--   3. otherwise prefix 'https://'.
--   Path, letter case, and trailing slash are kept as HD2024 gives them.
--   One HD2024 value is not a single URL: UNITID 158325 (Baton Rouge General Medical
--   Center School of Nursing & School of Radiologic Technology) has WEBADDR
--   'www.brgeneral.org/medical-education/school-of-nursing/ OR school of radiologic technology'.
--   Only its leading URL token is used: 'https://www.brgeneral.org/medical-education/school-of-nursing/'.
--   That page answered 404 on 2026-12-17, but it is the official HD2024 value; no
--   replacement URL is guessed.
-- Only rows whose website is still NULL or '' are updated. Nothing is deleted.
-- Guards: each target entity_id must exist and carry the listed IPEDS UNITID; the
-- target set must be 132 rows. When no target row still has an empty website, the
-- file returns without writing (rerun = no-op).
-- Tested on Neon copy branch br-orange-brook-b4nobtr9 (copy-schools-audit-2026-12-18).

\set ON_ERROR_STOP 1
BEGIN;

DO $$
DECLARE
  v_src text := 'ipeds-hd2024-2026-12-17';
  v_url text := 'https://nces.ed.gov/ipeds/datacenter/data/HD2024.zip';
  n_target int;
  n_todo int;
  n_upd int;
  n_chg int;
  n_left int;
BEGIN
  INSERT INTO dex.source (source_id, title, publisher, url, retrieved_at, notes)
  VALUES (v_src, 'IPEDS 2024 Institutional Characteristics Directory (HD2024)',
          'National Center for Education Statistics (NCES)', v_url, DATE '2026-12-17',
          'WEBADDR for IPEDS colleges whose dex.org.website was NULL (0038)')
  ON CONFLICT (source_id) DO NOTHING;

  CREATE TEMP TABLE fix_web (
    entity_id text PRIMARY KEY,
    ipeds_unitid text NOT NULL,
    hd_webaddr text NOT NULL,
    new_website text NOT NULL
  ) ON COMMIT DROP;

  INSERT INTO fix_web (entity_id, ipeds_unitid, hd_webaddr, new_website) VALUES
    ('ipeds:103954', '103954', 'www.arizonaacademy.com/', 'https://www.arizonaacademy.com/'),
    ('ipeds:106315', '106315', 'arbs.edu/', 'https://arbs.edu/'),
    ('ipeds:106351', '106351', 'www.arktech.edu/', 'https://www.arktech.edu/'),
    ('ipeds:114354', '114354', 'www.fidm.edu/', 'https://www.fidm.edu/'),
    ('ipeds:118958', '118958', 'www.modernbeautyacademy.org/', 'https://www.modernbeautyacademy.org/'),
    ('ipeds:118994', '118994', 'moler.org/', 'https://moler.org/'),
    ('ipeds:120069', '120069', 'www.north-westcollege.edu/', 'https://www.north-westcollege.edu/'),
    ('ipeds:120087', '120087', 'www.north-westcollege.edu/', 'https://www.north-westcollege.edu/'),
    ('ipeds:123493', '123493', 'www.caj.scusd.edu/', 'https://www.caj.scusd.edu/'),
    ('ipeds:132675', '132675', 'www.nftc.edu/', 'https://www.nftc.edu/'),
    ('ipeds:132976', '132976', 'www.charlottetechcollege.net/ctc', 'https://www.charlottetechcollege.net/ctc'),
    ('ipeds:135522', '135522', 'www.traviss.edu/', 'https://www.traviss.edu/'),
    ('ipeds:138497', '138497', 'www.wtcollege.org/', 'https://www.wtcollege.org/'),
    ('ipeds:145309', '145309', 'www.gemcitycollege.com/', 'https://www.gemcitycollege.com/'),
    ('ipeds:147819', '147819', 'oehrleinschool.com/', 'https://oehrleinschool.com/'),
    ('ipeds:152044', '152044', 'westmichigancollegeofbarberingandbeauty.com/', 'https://westmichigancollegeofbarberingandbeauty.com/'),
    ('ipeds:154545', '154545', 'tspacedarfalls.com/', 'https://tspacedarfalls.com/'),
    ('ipeds:158325', '158325', 'www.brgeneral.org/medical-education/school-of-nursing/ OR school of radiologic technology', 'https://www.brgeneral.org/medical-education/school-of-nursing/'),
    ('ipeds:174321', '174321', 'www.modelcollegeofhairdesign.com/', 'https://www.modelcollegeofhairdesign.com/'),
    ('ipeds:181145', '181145', 'www.chihealth.com/school-of-radiologic-technology', 'https://www.chihealth.com/school-of-radiologic-technology'),
    ('ipeds:183248', '183248', 'www.sjson.edu/', 'https://www.sjson.edu/'),
    ('ipeds:183983', '183983', 'www.bergen.org/site/Default.aspx?PageID=4343', 'https://www.bergen.org/site/Default.aspx?PageID=4343'),
    ('ipeds:190707', '190707', 'www.cvph.org/Residency-and-Education/School-of-Radiology/', 'https://www.cvph.org/Residency-and-Education/School-of-Radiology/'),
    ('ipeds:210748', '210748', 'www.altoonabeautyschool.com/', 'https://www.altoonabeautyschool.com/'),
    ('ipeds:220321', '220321', 'www.tcathohenwald.edu/', 'https://www.tcathohenwald.edu/'),
    ('ipeds:220491', '220491', 'www.paulmitchelltheschool.com/', 'https://www.paulmitchelltheschool.com/'),
    ('ipeds:220756', '220756', 'www.tcatmckenzie.edu/', 'https://www.tcatmckenzie.edu/'),
    ('ipeds:228185', '228185', 'www.southtexasbarbercollege.net/', 'https://www.southtexasbarbercollege.net/'),
    ('ipeds:230205', '230205', 'evanscollege.com/', 'https://evanscollege.com/'),
    ('ipeds:237127', '237127', 'appalachianbeautyschool.com/', 'https://appalachianbeautyschool.com/'),
    ('ipeds:237303', '237303', 'wvcsbc.net/', 'https://wvcsbc.net/'),
    ('ipeds:238175', '238175', 'www.vicibeautyschool.com/', 'https://www.vicibeautyschool.com/'),
    ('ipeds:241906', '241906', 'www.emmasbeautyacademy.net/', 'https://www.emmasbeautyacademy.net/'),
    ('ipeds:242042', '242042', 'itec.pr/ITPR-Joomla/', 'https://itec.pr/ITPR-Joomla/'),
    ('ipeds:242556', '242556', 'www.de.gov/itec-2/', 'https://www.de.gov/itec-2/'),
    ('ipeds:242723', '242723', 'www.derecho.inter.edu/', 'https://www.derecho.inter.edu/'),
    ('ipeds:245281', '245281', 'traxlerschoolofhair.com/', 'https://traxlerschoolofhair.com/'),
    ('ipeds:248660', '248660', 'knoxville.paulmitchell.edu/', 'https://knoxville.paulmitchell.edu/'),
    ('ipeds:383330', '383330', 'www.sanduskycareercenter.org/', 'https://www.sanduskycareercenter.org/'),
    ('ipeds:406486', '406486', 'myotherapycollege.com/', 'https://myotherapycollege.com/'),
    ('ipeds:416458', '416458', 'www.premierecollege.edu/', 'https://www.premierecollege.edu/'),
    ('ipeds:418913', '418913', 'www.pipoacademy.com/', 'https://www.pipoacademy.com/'),
    ('ipeds:420255', '420255', 'www.escueladeperitospr.com/', 'https://www.escueladeperitospr.com/'),
    ('ipeds:421665', '421665', 'instituteofcos.com/', 'https://instituteofcos.com/'),
    ('ipeds:430795', '430795', 'www.carvercareercenter.edu/', 'https://www.carvercareercenter.edu/'),
    ('ipeds:431266', '431266', 'cte.henricoschools.us/o/hwcd/page/practical-nursing', 'https://cte.henricoschools.us/o/hwcd/page/practical-nursing'),
    ('ipeds:431284', '431284', 'www.ibc3.edu/', 'https://www.ibc3.edu/'),
    ('ipeds:437608', '437608', 'abcrgv.com/', 'https://abcrgv.com/'),
    ('ipeds:440271', '440271', 'www.remingtoncollege.edu/baton-rouge-career-college', 'https://www.remingtoncollege.edu/baton-rouge-career-college'),
    ('ipeds:440819', '440819', 'miamiadschool.com/locations/san-francisco/', 'https://miamiadschool.com/locations/san-francisco/'),
    ('ipeds:441380', '441380', 'www.floridabarberacademy.edu/', 'https://www.floridabarberacademy.edu/'),
    ('ipeds:443021', '443021', 'www.dallasbarberandstylistcollege.com/', 'https://www.dallasbarberandstylistcollege.com/'),
    ('ipeds:444732', '444732', 'www.lestoncollege.com/', 'https://www.lestoncollege.com/'),
    ('ipeds:445364', '445364', 'www.north-westcollege.edu/', 'https://www.north-westcollege.edu/'),
    ('ipeds:446516', '446516', 'rosslyntraining.edu/', 'https://rosslyntraining.edu/'),
    ('ipeds:447847', '447847', 'www.aviator.edu/', 'https://www.aviator.edu/'),
    ('ipeds:447971', '447971', 'www.paulmitchell.edu/rockville', 'https://www.paulmitchell.edu/rockville'),
    ('ipeds:447999', '447999', 'www.wellspring.edu/', 'https://www.wellspring.edu/'),
    ('ipeds:449490', '449490', 'www.pbacademy.net/', 'https://www.pbacademy.net/'),
    ('ipeds:451501', '451501', 'premierponce.net/', 'https://premierponce.net/'),
    ('ipeds:452009', '452009', 'thehairacademynd.com/', 'https://thehairacademynd.com/'),
    ('ipeds:452106', '452106', 'escuelatroqueleria.jimdo.com/', 'https://escuelatroqueleria.jimdo.com/'),
    ('ipeds:455725', '455725', 'www.tsaob.com/', 'https://www.tsaob.com/'),
    ('ipeds:457387', '457387', 'www.itech.edu/', 'https://www.itech.edu/'),
    ('ipeds:457606', '457606', 'mylebeautycollegellc.com/', 'https://mylebeautycollegellc.com/'),
    ('ipeds:457925', '457925', 'pac.edu/', 'https://pac.edu/'),
    ('ipeds:457989', '457989', 'www.mcact.org/', 'https://www.mcact.org/'),
    ('ipeds:459523', '459523', 'www.abcbeautyacademy.webs.com/', 'https://www.abcbeautyacademy.webs.com/'),
    ('ipeds:459541', '459541', 'www.americanbeauty.edu/', 'https://www.americanbeauty.edu/'),
    ('ipeds:461175', '461175', 'www.icoc.edu/sp/', 'https://www.icoc.edu/sp/'),
    ('ipeds:461810', '461810', 'ubcdenver.edu/', 'https://ubcdenver.edu/'),
    ('ipeds:461953', '461953', 'www.cavt.edu/', 'https://www.cavt.edu/'),
    ('ipeds:470047', '470047', 'www.wellspring.edu/', 'https://www.wellspring.edu/'),
    ('ipeds:476498', '476498', 'www.futuracareerinstitute.net/', 'https://www.futuracareerinstitute.net/'),
    ('ipeds:480161', '480161', 'idealbeautyacademy.net/', 'https://idealbeautyacademy.net/'),
    ('ipeds:480930', '480930', 'paulmitchell.edu/woodbridge', 'https://paulmitchell.edu/woodbridge'),
    ('ipeds:481094', '481094', 'www.sothebysinstitute.com/Programmes/PNewyork.aspx', 'https://www.sothebysinstitute.com/Programmes/PNewyork.aspx'),
    ('ipeds:481128', '481128', 'www.savcusa.com/', 'https://www.savcusa.com/'),
    ('ipeds:481146', '481146', 'www.woodruffmedical.edu/', 'https://www.woodruffmedical.edu/'),
    ('ipeds:481207', '481207', 'www.iohs.org/', 'https://www.iohs.org/'),
    ('ipeds:481465', '481465', 'healthcaretraininginstitutenola.net/', 'https://healthcaretraininginstitutenola.net/'),
    ('ipeds:481526', '481526', 'chrysm.edu/', 'https://chrysm.edu/'),
    ('ipeds:482194', '482194', 'www.arrojocosmetology.com/', 'https://www.arrojocosmetology.com/'),
    ('ipeds:483841', '483841', 'www.gibs.edu/', 'https://www.gibs.edu/'),
    ('ipeds:484057', '484057', 'www.jba.edu/', 'https://www.jba.edu/'),
    ('ipeds:485166', '485166', 'www.beaumondeacademy.com/', 'https://www.beaumondeacademy.com/'),
    ('ipeds:485591', '485591', 'nbbacosmetology.com/', 'https://nbbacosmetology.com/'),
    ('ipeds:486123', '486123', 'www.toa.edu/', 'https://www.toa.edu/'),
    ('ipeds:486442', '486442', 'www.sandraacademy.edu/', 'https://www.sandraacademy.edu/'),
    ('ipeds:486512', '486512', 'www.fitischools.com/', 'https://www.fitischools.com/'),
    ('ipeds:486983', '486983', 'paulmitchell.edu/madison', 'https://paulmitchell.edu/madison'),
    ('ipeds:488110', '488110', 'natural-images-bc.com/', 'https://natural-images-bc.com/'),
    ('ipeds:488299', '488299', 'missionbeautyinstitute.wordpress.com/', 'https://missionbeautyinstitute.wordpress.com/'),
    ('ipeds:489247', '489247', 'americanbeautyutah.com/', 'https://americanbeautyutah.com/'),
    ('ipeds:490045', '490045', 'ptsa.edu/', 'https://ptsa.edu/'),
    ('ipeds:490081', '490081', 'www.aeu.edu/', 'https://www.aeu.edu/'),
    ('ipeds:490124', '490124', 'laafa.edu/', 'https://laafa.edu/'),
    ('ipeds:490276', '490276', 'shaarephraim.org/', 'https://shaarephraim.org/'),
    ('ipeds:490300', '490300', 'www.cuttingedgeacademynj.com/', 'https://www.cuttingedgeacademynj.com/'),
    ('ipeds:490498', '490498', 'www.dmi.edu/', 'https://www.dmi.edu/'),
    ('ipeds:491181', '491181', 'www.galencollege.edu/nursing-programs/hazard/', 'https://www.galencollege.edu/nursing-programs/hazard/'),
    ('ipeds:491677', '491677', 'www.lehighvalleybarberschool.com/', 'https://www.lehighvalleybarberschool.com/'),
    ('ipeds:491871', '491871', 'www.vogueinternationalacademy.com/', 'https://www.vogueinternationalacademy.com/'),
    ('ipeds:491923', '491923', 'https://www.seestheticsinstitute.com/', 'https://www.seestheticsinstitute.com/'),
    ('ipeds:493451', '493451', 'www.wellspring.edu/', 'https://www.wellspring.edu/'),
    ('ipeds:494700', '494700', 'www.xtylocollege.com/', 'https://www.xtylocollege.com/'),
    ('ipeds:494898', '494898', 'www.wellspring.edu/', 'https://www.wellspring.edu/'),
    ('ipeds:496663', '496663', 'www.rigginsurbanbarbercollege.edu/', 'https://www.rigginsurbanbarbercollege.edu/'),
    ('wikidata:Q1474157', '159939', 'new.uno.edu/', 'https://new.uno.edu/'),
    ('wikidata:Q15051638', '136765', 'www.ridge.edu/', 'https://www.ridge.edu/'),
    ('wikidata:Q15060585', '243647', 'palau.edu/', 'https://palau.edu/'),
    ('wikidata:Q16892571', '237437', 'www.hjc.edu/', 'https://www.hjc.edu/'),
    ('wikidata:Q30263383', '173683', 'www.hazeldenbettyford.org/education/graduate-school-addiction-studies', 'https://www.hazeldenbettyford.org/education/graduate-school-addiction-studies'),
    ('wikidata:Q3296302', '192864', 'www.mmm.edu/', 'https://www.mmm.edu/'),
    ('wikidata:Q500154', '106245', 'ualr.edu/www/', 'https://ualr.edu/www/'),
    ('wikidata:Q5044931', '433174', 'www.carolinascollege.edu/', 'https://www.carolinascollege.edu/'),
    ('wikidata:Q5071217', '364025', 'www.cgc.maricopa.edu/', 'https://www.cgc.maricopa.edu/'),
    ('wikidata:Q5277151', '165608', 'www.dimanregional.org/lpn', 'https://www.dimanregional.org/lpn'),
    ('wikidata:Q5373192', '139630', 'www.ec.edu/', 'https://www.ec.edu/'),
    ('wikidata:Q5909476', '190585', 'www.hostos.cuny.edu/', 'https://www.hostos.cuny.edu/'),
    ('wikidata:Q6168471', '486488', 'www.cjc.edu/', 'https://www.cjc.edu/'),
    ('wikidata:Q6460759', '190628', 'www.lagcc.cuny.edu/', 'https://www.lagcc.cuny.edu/'),
    ('wikidata:Q6483254', '213446', 'www.lancasterseminary.edu/', 'https://www.lancasterseminary.edu/'),
    ('wikidata:Q6649089', '180328', 'www.lbhc.edu/', 'https://www.lbhc.edu/'),
    ('wikidata:Q6715708', '166869', 'www.mghihp.edu/', 'https://www.mghihp.edu/'),
    ('wikidata:Q6843988', '418481', 'www.academynursing.com/', 'https://www.academynursing.com/'),
    ('wikidata:Q7073984', '152099', 'www.oak.edu/', 'https://www.oak.edu/'),
    ('wikidata:Q7101137', '423652', 'www.oregoncoastcc.org/', 'https://www.oregoncoastcc.org/'),
    ('wikidata:Q7304449', '491844', 'www.rlnc.education/', 'https://www.rlnc.education/'),
    ('wikidata:Q7347800', '136826', 'www.robertmorgantech.net/', 'https://www.robertmorgantech.net/'),
    ('wikidata:Q7586947', '199698', 'www.sa.edu/', 'https://www.sa.edu/'),
    ('wikidata:Q7983772', '418357', 'www.wwtech.org/', 'https://www.wwtech.org/');

  SELECT count(*) INTO n_target FROM fix_web;
  IF n_target <> 132 THEN
    RAISE EXCEPTION '0039: expected 132 target rows, found %', n_target;
  END IF;

  IF (SELECT count(*) FROM fix_web f
        JOIN dex.org o ON o.entity_id = f.entity_id
       WHERE coalesce((SELECT i.value FROM dex.org_ident i
                        WHERE i.nid = o.nid AND i.sch = (SELECT sch FROM dex.id_scheme WHERE scheme = 'ipeds')),
                      CASE WHEN o.entity_id LIKE 'ipeds:%' THEN substr(o.entity_id, 7) END) = f.ipeds_unitid) <> 132 THEN
    RAISE EXCEPTION '0039: a target entity_id is missing or carries a different IPEDS UNITID';
  END IF;

  IF EXISTS (SELECT 1 FROM fix_web WHERE new_website !~ '^https?://[^[:space:]]+$') THEN
    RAISE EXCEPTION '0039: a normalized website is not a valid http(s) URL';
  END IF;

  SELECT count(*) INTO n_todo
    FROM fix_web f JOIN dex.org o ON o.entity_id = f.entity_id
   WHERE o.website IS NULL OR o.website = '';
  IF n_todo = 0 THEN
    RAISE NOTICE '0039: all target colleges already have a website; no-op';
    RETURN;
  END IF;
  IF n_todo <> 132 THEN
    RAISE EXCEPTION '0039: expected 132 colleges with empty website, found %', n_todo;
  END IF;

  INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
  SELECT 'org', o.entity_id, 'update',
         jsonb_build_object('website', o.website),
         jsonb_build_object('website', f.new_website),
         v_src, v_url,
         'IPEDS college website backfill (0038): HD2024 UNITID ' || f.ipeds_unitid || ' WEBADDR ' || quote_literal(f.hd_webaddr)
           || CASE WHEN f.ipeds_unitid = '158325' THEN '; leading URL token only (WEBADDR holds a URL followed by '' OR '' and text)' ELSE '' END
    FROM fix_web f JOIN dex.org o ON o.entity_id = f.entity_id
   WHERE o.website IS NULL OR o.website = ''
   ORDER BY o.entity_id;
  GET DIAGNOSTICS n_chg = ROW_COUNT;

  UPDATE dex.org o SET website = f.new_website
    FROM fix_web f
   WHERE o.entity_id = f.entity_id AND (o.website IS NULL OR o.website = '');
  GET DIAGNOSTICS n_upd = ROW_COUNT;

  IF n_upd <> 132 OR n_chg <> 132 THEN
    RAISE EXCEPTION '0039: expected 132 updates and 132 ledger rows, got % and %', n_upd, n_chg;
  END IF;

  SELECT count(*) INTO n_left
    FROM dex.org o
   WHERE (o.entity_id LIKE 'ipeds:%' OR EXISTS (SELECT 1 FROM dex.org_ident i WHERE i.nid = o.nid AND i.sch = 8))
     AND (o.website IS NULL OR o.website = '');
  IF n_left <> 0 THEN
    RAISE EXCEPTION '0038 after-check failed: % IPEDS colleges still have no website', n_left;
  END IF;
END $$;

COMMIT;
