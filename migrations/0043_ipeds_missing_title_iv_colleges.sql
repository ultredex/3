-- 0043_ipeds_missing_title_iv_colleges.sql
-- Add the Title IV institutions in the IPEDS HD2024 directory that are active but missing
-- from dex: 52 colleges, as ipeds:<UNITID>, kind institution, with their ipeds identifier
-- (dex.org_ident sch 8). After this, ipeds: orgs go 2,450 -> 2,502 and IPEDS college
-- rows counted from dex.org / dex.org_ident go 5,731 -> 5,783. The after-check does
-- not read dex.org_education, which 0011 creates later.
--
-- Count note: the task expected 51. The rule used is HD2024 CYACTIVE=1, OPEFLAG in (1,3)
-- (Title IV participating), SECTOR <> 0, and no existing org with that ipeds identifier
-- (entity_id or org_ident sch 8). That gives 52 (29 OPEFLAG 1, 23 OPEFLAG 3). None was
-- dropped to reach 51.
--
-- Source: IPEDS 2024 Institutional Characteristics directory (HD2024),
--   https://nces.ed.gov/ipeds/datacenter/data/HD2024.zip (retrieved 2026-12-17),
--   dex.source ipeds-hd2024-2026-12-17.
-- Conventions copied from existing ipeds: college rows: kid institution, country us,
-- admin1 us-<STABBR>, name = INSTNM with repeated spaces collapsed, n_points 1, map bbox =
-- HD LONGITUD/LATITUDE in degrees x 1e5 (floor .. ceil), meta built from HD fields the same
-- way as existing rows. website is normalized as in the college website backfill (0039,
-- PR #327): trim, lowercase an existing scheme, otherwise prefix https://. One of the 52
-- (219338 Avera Sacred Heart Hospital) has an empty HD WEBADDR and gets website NULL.
-- org.src = ipeds-hd2024-2026-12-17, the source these rows come from.
--
-- Duplicate guards: no existing org with the ipeds: id, no org_ident sch 8 value, and no
-- existing org or alias with the same name (case/punctuation-insensitive) in the same state.
-- Ledger: one 'insert' row per org and one per identifier (per-row, as 0041).
-- Adds rows only; nothing is deleted. Idempotent: when all 52 already exist it returns
-- without writing; a partial state raises.

\set ON_ERROR_STOP 1
BEGIN;

DO $$
DECLARE
  v_src text := 'ipeds-hd2024-2026-12-17';
  v_url text := 'https://nces.ed.gov/ipeds/datacenter/data/HD2024.zip';
  v_kid smallint;
  v_sid smallint;
  v_sch smallint;
  n_exist int;
  n int;
  n_ipeds int;
  n_col int;
BEGIN
  SELECT kid INTO v_kid FROM dex.kind WHERE kind = 'institution';
  SELECT sch INTO v_sch FROM dex.id_scheme WHERE scheme = 'ipeds';
  INSERT INTO dex.source (source_id, title, publisher, url, retrieved_at, notes)
  VALUES (v_src, 'IPEDS 2024 Institutional Characteristics Directory (HD2024)',
          'National Center for Education Statistics (NCES)', v_url, DATE '2026-12-17',
          'WEBADDR for IPEDS colleges whose dex.org.website was NULL (0038)')
  ON CONFLICT (source_id) DO NOTHING;
  SELECT sid INTO v_sid FROM dex.source WHERE source_id = v_src;
  IF v_kid IS NULL OR v_sid IS NULL OR v_sch IS NULL THEN
    RAISE EXCEPTION '0043: kind institution, source %, or id_scheme ipeds is missing', v_src;
  END IF;

  CREATE TEMP TABLE newc (unitid text PRIMARY KEY, name text, admin1 text, website text,
                          x0 int, y0 int, x1 int, y1 int, meta text) ON COMMIT DROP;
  INSERT INTO newc (unitid, name, admin1, website, x0, y0, x1, y1, meta) VALUES
('119678','Naval Postgraduate School','us-ca','https://www.nps.edu/',-12187425,3659715,-12187424,3659716,'{"level": "four_year", "control": "public", "sector": "1", "sector_label": "Public, 4-year or above", "degree_granting": "yes", "hbcu": "no", "tribal": "no", "land_grant": "no", "carnegie_basic": "18", "carnegie_basic_label": "Master''s Colleges & Universities: Larger Programs", "highest_offering": "Doctor''s degree", "website": "https://www.nps.edu/"}'),
('148016','Principia College','us-il','https://www.principiacollege.edu/',-9035029,3894883,-9035028,3894884,'{"level": "four_year", "control": "private_nonprofit", "sector": "2", "sector_label": "Private not-for-profit, 4-year or above", "degree_granting": "yes", "hbcu": "no", "tribal": "no", "land_grant": "no", "carnegie_basic": "21", "carnegie_basic_label": "Baccalaureate Colleges: Arts & Sciences Focus", "highest_offering": "Bachelor''s degree", "website": "www.principiacollege.edu/"}'),
('157748','The Southern Baptist Theological Seminary','us-ky','https://www.sbts.edu/',-8568765,3824821,-8568764,3824822,'{"level": "four_year", "control": "private_nonprofit", "sector": "2", "sector_label": "Private not-for-profit, 4-year or above", "degree_granting": "yes", "hbcu": "no", "tribal": "no", "land_grant": "no", "carnegie_basic": "24", "carnegie_basic_label": "Special Focus Four-Year: Faith-Related Institutions", "highest_offering": "Doctor''s degree", "website": "www.sbts.edu/"}'),
('164535','Assabet Valley Regional Technical School','us-ma','https://www.assabet.org/',-7156729,4236775,-7156728,4236775,'{"level": "less_than_two_year", "control": "public", "sector": "7", "sector_label": "Public, less-than 2-year", "degree_granting": "no", "hbcu": "no", "tribal": "no", "land_grant": "no", "highest_offering": "At least 1, but less than 2 academic yrs", "website": "www.assabet.org/"}'),
('177816','Kenrick Glennon Seminary','us-mo','https://www.kenrick.edu/',-9032403,3858460,-9032402,3858461,'{"level": "four_year", "control": "private_nonprofit", "sector": "2", "sector_label": "Private not-for-profit, 4-year or above", "degree_granting": "yes", "hbcu": "no", "tribal": "no", "land_grant": "no", "carnegie_basic": "24", "carnegie_basic_label": "Special Focus Four-Year: Faith-Related Institutions", "highest_offering": "Master''s degree", "website": "www.kenrick.edu/"}'),
('195049','The Rockefeller University','us-ny','https://www.rockefeller.edu/',-7395520,4076248,-7395519,4076249,'{"level": "four_year", "control": "private_nonprofit", "sector": "2", "sector_label": "Private not-for-profit, 4-year or above", "degree_granting": "yes", "hbcu": "no", "tribal": "no", "land_grant": "no", "carnegie_basic": "27", "carnegie_basic_label": "Special Focus Four-Year: Research Institutions", "highest_offering": "Doctor''s degree", "website": "www.rockefeller.edu/"}'),
('200697','Air Force Institute of Technology-Graduate School of Engineering & Management','us-oh','https://www.afit.edu/',-8408262,3978222,-8408261,3978223,'{"level": "four_year", "control": "public", "sector": "1", "sector_label": "Public, 4-year or above", "degree_granting": "yes", "hbcu": "no", "tribal": "no", "land_grant": "no", "carnegie_basic": "16", "carnegie_basic_label": "Doctoral Universities: Higher Research Activity", "highest_offering": "Doctor''s degree", "website": "www.afit.edu/"}'),
('201098','Ashland County-West Holmes Career Center','us-oh','https://www.acwhcc.org/',-8226681,4080101,-8226680,4080102,'{"level": "less_than_two_year", "control": "public", "sector": "7", "sector_label": "Public, less-than 2-year", "degree_granting": "no", "hbcu": "no", "tribal": "no", "land_grant": "no", "highest_offering": "At least 1, but less than 2 academic yrs", "website": "www.acwhcc.org/"}'),
('201140','Athenaeum of Ohio','us-oh','https://www.athenaeum.edu/',-8437193,3908292,-8437192,3908293,'{"level": "four_year", "control": "private_nonprofit", "sector": "2", "sector_label": "Private not-for-profit, 4-year or above", "degree_granting": "yes", "hbcu": "no", "tribal": "no", "land_grant": "no", "carnegie_basic": "24", "carnegie_basic_label": "Special Focus Four-Year: Faith-Related Institutions", "highest_offering": "Master''s degree", "website": "https://www.athenaeum.edu/"}'),
('202949','Great Oaks Career Campuses','us-oh','https://www.greatoaks.com/',-8441356,3928995,-8441355,3928996,'{"level": "less_than_two_year", "control": "public", "sector": "7", "sector_label": "Public, less-than 2-year", "degree_granting": "no", "hbcu": "no", "tribal": "no", "land_grant": "no", "highest_offering": "At least 1, but less than 2 academic yrs", "website": "www.greatoaks.com/"}'),
('204158','Miami Valley Career Technology Center','us-oh','https://www.mvctc.com/ae',-8432896,3984537,-8432895,3984538,'{"level": "less_than_two_year", "control": "public", "sector": "7", "sector_label": "Public, less-than 2-year", "degree_granting": "no", "hbcu": "no", "tribal": "no", "land_grant": "no", "highest_offering": "Award of less than one academic year", "website": "www.mvctc.com/ae"}'),
('210508','Academy of Vocal Arts','us-pa','https://www.avaopera.org/',-7517374,3994796,-7517373,3994796,'{"level": "four_year", "control": "private_nonprofit", "sector": "2", "sector_label": "Private not-for-profit, 4-year or above", "degree_granting": "no", "hbcu": "no", "tribal": "no", "land_grant": "no", "highest_offering": "Postbaccalaureate certificate", "website": "www.avaopera.org/"}'),
('212805','Grove City College','us-pa','https://www.gcc.edu/',-8008149,4115580,-8008148,4115580,'{"level": "four_year", "control": "private_nonprofit", "sector": "2", "sector_label": "Private not-for-profit, 4-year or above", "degree_granting": "yes", "hbcu": "no", "tribal": "no", "land_grant": "no", "carnegie_basic": "22", "carnegie_basic_label": "Baccalaureate Colleges: Diverse Fields", "highest_offering": "Master''s degree", "website": "www.gcc.edu/"}'),
('216551','Valley Forge Military College','us-pa','https://www.vfmac.edu/',-7538210,4005369,-7538209,4005370,'{"level": "two_year", "control": "private_nonprofit", "sector": "5", "sector_label": "Private not-for-profit, 2-year", "degree_granting": "yes", "hbcu": "no", "tribal": "no", "land_grant": "no", "carnegie_basic": "1", "carnegie_basic_label": "Associate''s Colleges: High Transfer-High Traditional", "highest_offering": "Associate''s degree", "website": "https://www.vfmac.edu/"}'),
('219338','Avera Sacred Heart Hospital','us-sd',NULL,-9740787,4287235,-9740786,4287236,'{"level": "two_year", "control": "private_nonprofit", "sector": "5", "sector_label": "Private not-for-profit, 2-year", "degree_granting": "no", "hbcu": "no", "tribal": "no", "land_grant": "no", "highest_offering": "At least 2, but less than 4 academic yrs"}'),
('219392','Sanford Medical Center','us-sd','https://www.sanfordhealth.org/',-9674341,4353559,-9674341,4353560,'{"level": "two_year", "control": "private_nonprofit", "sector": "5", "sector_label": "Private not-for-profit, 2-year", "degree_granting": "no", "hbcu": "no", "tribal": "no", "land_grant": "no", "highest_offering": "At least 2, but less than 4 academic yrs", "website": "www.sanfordhealth.org/", "system_name": "Sanford Health"}'),
('237543','Mercer County Technical Education Center','us-wv','https://mercercountyschools.sites.thrillshare.com/o/mctec',-8110465,3736002,-8110464,3736003,'{"level": "two_year", "control": "public", "sector": "4", "sector_label": "Public, 2-year", "degree_granting": "no", "hbcu": "no", "tribal": "no", "land_grant": "no", "highest_offering": "At least 2, but less than 4 academic yrs", "website": "https://mercercountyschools.sites.thrillshare.com/o/mctec", "system_name": "Mercer County Schools"}'),
('262165','Montana Bible College','us-mt','https://montanabiblecollege.edu/',-10861568,4574178,-10861567,4574179,'{"level": "four_year", "control": "private_nonprofit", "sector": "2", "sector_label": "Private not-for-profit, 4-year or above", "degree_granting": "yes", "hbcu": "no", "tribal": "no", "land_grant": "no", "highest_offering": "Bachelor''s degree", "website": "https://montanabiblecollege.edu/"}'),
('364575','Roane-Jackson Technical Center','us-wv','https://www.rjtcwv.com/',-8156115,3882254,-8156114,3882254,'{"level": "two_year", "control": "public", "sector": "4", "sector_label": "Public, 2-year", "degree_granting": "no", "hbcu": "no", "tribal": "no", "land_grant": "no", "highest_offering": "At least 2, but less than 4 academic yrs", "website": "www.rjtcwv.com/"}'),
('365240','Greene County Career Center','us-oh','https://www.greeneccc.com/',-8391566,3966238,-8391565,3966239,'{"level": "less_than_two_year", "control": "public", "sector": "7", "sector_label": "Public, less-than 2-year", "degree_granting": "no", "hbcu": "no", "tribal": "no", "land_grant": "no", "highest_offering": "Award of less than one academic year", "website": "www.greeneccc.com/"}'),
('365383','Wilkes-Barre Area Career and Technical Center Practical Nursing','us-pa','https://www.wbpracnsg.com/',-7581013,4126215,-7581012,4126216,'{"level": "less_than_two_year", "control": "public", "sector": "7", "sector_label": "Public, less-than 2-year", "degree_granting": "no", "hbcu": "no", "tribal": "no", "land_grant": "no", "highest_offering": "At least 1, but less than 2 academic yrs", "website": "https://www.wbpracnsg.com/"}'),
('365763','Morris County Vocational School District','us-nj','https://www.mcvts.org/',-7447927,4087753,-7447926,4087754,'{"level": "less_than_two_year", "control": "public", "sector": "7", "sector_label": "Public, less-than 2-year", "degree_granting": "no", "hbcu": "no", "tribal": "no", "land_grant": "no", "highest_offering": "At least 1, but less than 2 academic yrs", "website": "www.mcvts.org/"}'),
('368647','Mineral County Vocational Technical Center','us-wv','https://www.boe.mine.k12.wv.us/o/mctc',-7898747,3942797,-7898746,3942798,'{"level": "less_than_two_year", "control": "public", "sector": "7", "sector_label": "Public, less-than 2-year", "degree_granting": "no", "hbcu": "no", "tribal": "no", "land_grant": "no", "highest_offering": "At least 1, but less than 2 academic yrs", "website": "www.boe.mine.k12.wv.us/o/mctc", "system_name": "Mineral County Schools"}'),
('371690','Downey Adult School','us-ca','https://www.das.edu/',-11811573,3391965,-11811572,3391965,'{"level": "two_year", "control": "public", "sector": "4", "sector_label": "Public, 2-year", "degree_granting": "no", "hbcu": "no", "tribal": "no", "land_grant": "no", "highest_offering": "At least 2, but less than 4 academic yrs", "website": "www.das.edu/", "system_name": "Downey Unified School District"}'),
('381459','Phoenix Seminary','us-az','https://www.ps.edu/',-11191067,3358164,-11191066,3358165,'{"level": "four_year", "control": "private_nonprofit", "sector": "2", "sector_label": "Private not-for-profit, 4-year or above", "degree_granting": "yes", "hbcu": "no", "tribal": "no", "land_grant": "no", "carnegie_basic": "24", "carnegie_basic_label": "Special Focus Four-Year: Faith-Related Institutions", "highest_offering": "Doctor''s degree", "website": "www.ps.edu/"}'),
('382416','Greater Lowell Technical School','us-ma','https://www.gltech.org/',-7138618,4265390,-7138618,4265391,'{"level": "less_than_two_year", "control": "public", "sector": "7", "sector_label": "Public, less-than 2-year", "degree_granting": "no", "hbcu": "no", "tribal": "no", "land_grant": "no", "highest_offering": "At least 1, but less than 2 academic yrs", "website": "https://www.gltech.org/"}'),
('395690','Diversified Vocational College','us-ca','https://www.dvcla.edu/',-11827237,3405610,-11827236,3405611,'{"level": "less_than_two_year", "control": "private_for_profit", "sector": "9", "sector_label": "Private for-profit, less-than 2-year", "degree_granting": "no", "hbcu": "no", "tribal": "no", "land_grant": "no", "highest_offering": "Award of less than one academic year", "website": "www.dvcla.edu/", "system_name": "Diversified Education Company"}'),
('413176','Fayette Institute of Technology','us-wv','https://fit.faye.tec.wv.us/',-8114679,3798880,-8114678,3798881,'{"level": "less_than_two_year", "control": "public", "sector": "7", "sector_label": "Public, less-than 2-year", "degree_granting": "no", "hbcu": "no", "tribal": "no", "land_grant": "no", "highest_offering": "At least 1, but less than 2 academic yrs", "website": "fit.faye.tec.wv.us/", "system_name": "West Virginia Department of Education, Fayette County Schools"}'),
('417105','Baldwin Park Adult & Community Education','us-ca','https://bpace.bpusd.net/',-11795949,3409673,-11795948,3409673,'{"level": "less_than_two_year", "control": "public", "sector": "7", "sector_label": "Public, less-than 2-year", "degree_granting": "no", "hbcu": "no", "tribal": "no", "land_grant": "no", "highest_offering": "At least 1, but less than 2 academic yrs", "website": "https://bpace.bpusd.net/"}'),
('417655','Warrensburg Area Career Center','us-mo','https://wacc.warrensburgr6.org/',-9370714,3876164,-9370714,3876165,'{"level": "less_than_two_year", "control": "public", "sector": "7", "sector_label": "Public, less-than 2-year", "degree_granting": "no", "hbcu": "no", "tribal": "no", "land_grant": "no", "highest_offering": "At least 1, but less than 2 academic yrs", "website": "https://wacc.warrensburgr6.org/", "system_name": "Warrensburg School District"}'),
('417682','Cass Career Center','us-mo','https://casscareercenter.com/',-9433378,3866024,-9433377,3866025,'{"level": "less_than_two_year", "control": "public", "sector": "7", "sector_label": "Public, less-than 2-year", "degree_granting": "no", "hbcu": "no", "tribal": "no", "land_grant": "no", "highest_offering": "At least 1, but less than 2 academic yrs", "website": "casscareercenter.com/", "system_name": "Harrisonville Cass R-IX School District"}'),
('417716','Applied Tech','us-mo','https://www.appliedtech.edu/',-9041324,3854228,-9041323,3854229,'{"level": "less_than_two_year", "control": "public", "sector": "7", "sector_label": "Public, less-than 2-year", "degree_granting": "no", "hbcu": "no", "tribal": "no", "land_grant": "no", "highest_offering": "At least 1, but less than 2 academic yrs", "website": "www.appliedtech.edu/"}'),
('417831','Union County Vocational Technical School','us-nj','https://aps.ucvts.org/',-7435821,4061649,-7435820,4061650,'{"level": "less_than_two_year", "control": "public", "sector": "7", "sector_label": "Public, less-than 2-year", "degree_granting": "no", "hbcu": "no", "tribal": "no", "land_grant": "no", "highest_offering": "At least 1, but less than 2 academic yrs", "website": "https://aps.ucvts.org/"}'),
('418454','Greater Johnstown Career and Technology Center','us-pa','https://www.gjctc.org/',-7883114,4027273,-7883114,4027274,'{"level": "less_than_two_year", "control": "public", "sector": "7", "sector_label": "Public, less-than 2-year", "degree_granting": "no", "hbcu": "no", "tribal": "no", "land_grant": "no", "highest_offering": "At least 1, but less than 2 academic yrs", "website": "www.gjctc.org/"}'),
('418560','Indiana County Technology Center','us-pa','https://www.ictc.edu/',-7912186,4064607,-7912185,4064608,'{"level": "less_than_two_year", "control": "public", "sector": "7", "sector_label": "Public, less-than 2-year", "degree_granting": "no", "hbcu": "no", "tribal": "no", "land_grant": "no", "highest_offering": "At least 1, but less than 2 academic yrs", "website": "www.ictc.edu/", "system_name": "Joint Operating Committee for the ICTC"}'),
('419031','United Technical Center','us-wv','https://unitedtechnicalcenterwv.com/',-8035840,3931065,-8035839,3931066,'{"level": "less_than_two_year", "control": "public", "sector": "7", "sector_label": "Public, less-than 2-year", "degree_granting": "no", "hbcu": "no", "tribal": "no", "land_grant": "no", "highest_offering": "At least 1, but less than 2 academic yrs", "website": "unitedtechnicalcenterwv.com/"}'),
('419095','Charles H McCann Technical School','us-ma','https://www.mccanntech.org/',-7310149,4266457,-7310149,4266458,'{"level": "less_than_two_year", "control": "public", "sector": "7", "sector_label": "Public, less-than 2-year", "degree_granting": "no", "hbcu": "no", "tribal": "no", "land_grant": "no", "highest_offering": "At least 1, but less than 2 academic yrs", "website": "www.mccanntech.org/"}'),
('427991','Osceola Technical College','us-fl','https://osceolaschools.net/otech',-8134970,2829864,-8134969,2829865,'{"level": "less_than_two_year", "control": "public", "sector": "7", "sector_label": "Public, less-than 2-year", "degree_granting": "no", "hbcu": "no", "tribal": "no", "land_grant": "no", "highest_offering": "At least 1, but less than 2 academic yrs", "website": "osceolaschools.net/otech"}'),
('433040','Monty Tech','us-ma','https://www.montytech.net/',-7186083,4256064,-7186082,4256065,'{"level": "less_than_two_year", "control": "public", "sector": "7", "sector_label": "Public, less-than 2-year", "degree_granting": "no", "hbcu": "no", "tribal": "no", "land_grant": "no", "highest_offering": "At least 1, but less than 2 academic yrs", "website": "www.montytech.net/"}'),
('433138','Wayne County Schools Career Center','us-oh','https://www.wayne-jvs.k12.oh.us/',-8186893,4086378,-8186892,4086379,'{"level": "less_than_two_year", "control": "public", "sector": "7", "sector_label": "Public, less-than 2-year", "degree_granting": "no", "hbcu": "no", "tribal": "no", "land_grant": "no", "highest_offering": "At least 1, but less than 2 academic yrs", "website": "www.wayne-jvs.k12.oh.us/", "system_name": "Wayne County Joint Vocational School District"}'),
('440396','New Saint Andrews College','us-id','https://nsa.edu/',-11700181,4673142,-11700180,4673143,'{"level": "four_year", "control": "private_nonprofit", "sector": "2", "sector_label": "Private not-for-profit, 4-year or above", "degree_granting": "yes", "hbcu": "no", "tribal": "no", "land_grant": "no", "carnegie_basic": "21", "carnegie_basic_label": "Baccalaureate Colleges: Arts & Sciences Focus", "highest_offering": "Master''s degree", "website": "nsa.edu/"}'),
('441672','Susquehanna County Career and Technology Center','us-pa','https://www.scctc-school.org/',-7595580,4173860,-7595580,4173860,'{"level": "less_than_two_year", "control": "public", "sector": "7", "sector_label": "Public, less-than 2-year", "degree_granting": "no", "hbcu": "no", "tribal": "no", "land_grant": "no", "highest_offering": "At least 1, but less than 2 academic yrs", "website": "www.scctc-school.org/"}'),
('444510','CES College','us-ca','https://www.cescollege.edu/',-11830330,3418040,-11830329,3418041,'{"level": "less_than_two_year", "control": "private_nonprofit", "sector": "8", "sector_label": "Private not-for-profit, less-than 2-year", "degree_granting": "no", "hbcu": "no", "tribal": "no", "land_grant": "no", "highest_offering": "At least 1, but less than 2 academic yrs", "website": "www.cescollege.edu/"}'),
('445054','Toyota Technological Institute at Chicago','us-il','https://www.ttic.edu/',-8759269,4178472,-8759268,4178473,'{"level": "four_year", "control": "private_nonprofit", "sector": "2", "sector_label": "Private not-for-profit, 4-year or above", "degree_granting": "yes", "hbcu": "no", "tribal": "no", "land_grant": "no", "carnegie_basic": "28", "carnegie_basic_label": "Special Focus Four-Year: Engineering and Other Technology-Related Schools", "highest_offering": "Doctor''s degree", "website": "www.ttic.edu/"}'),
('448691','International Institute for Restorative Practices','us-pa','https://iirp.edu/',-7538221,4062132,-7538220,4062133,'{"level": "four_year", "control": "private_nonprofit", "sector": "2", "sector_label": "Private not-for-profit, 4-year or above", "degree_granting": "yes", "hbcu": "no", "tribal": "no", "land_grant": "no", "carnegie_basic": "32", "carnegie_basic_label": "Special Focus Four-Year: Other Special Focus Institutions", "highest_offering": "Master''s degree", "website": "iirp.edu/"}'),
('449889','American College of Education','us-in','https://www.ace.edu/',-8616017,3976975,-8616016,3976975,'{"level": "four_year", "control": "private_for_profit", "sector": "3", "sector_label": "Private for-profit, 4-year or above", "degree_granting": "yes", "hbcu": "no", "tribal": "no", "land_grant": "no", "carnegie_basic": "32", "carnegie_basic_label": "Special Focus Four-Year: Other Special Focus Institutions", "highest_offering": "Doctor''s degree", "website": "www.ace.edu/"}'),
('451927','Patrick Henry College','us-va','https://www.phc.edu/',-7769094,3913868,-7769093,3913869,'{"level": "four_year", "control": "private_nonprofit", "sector": "2", "sector_label": "Private not-for-profit, 4-year or above", "degree_granting": "yes", "hbcu": "no", "tribal": "no", "land_grant": "no", "carnegie_basic": "21", "carnegie_basic_label": "Baccalaureate Colleges: Arts & Sciences Focus", "highest_offering": "Bachelor''s degree", "website": "https://www.phc.edu/"}'),
('481535','Sanford Burnham Prebys Medical Discovery Institute','us-ca','https://www.sbpdiscovery.org/education/graduate-school',-11724175,3290005,-11724174,3290006,'{"level": "four_year", "control": "private_nonprofit", "sector": "2", "sector_label": "Private not-for-profit, 4-year or above", "degree_granting": "yes", "hbcu": "no", "tribal": "no", "land_grant": "no", "carnegie_basic": "26", "carnegie_basic_label": "Special Focus Four-Year: Other Health Professions Schools", "highest_offering": "Doctor''s degree", "website": "https://www.sbpdiscovery.org/education/graduate-school"}'),
('486080','Elmezzi Graduate School of Molecular Medicine','us-ny','https://www.northwell.edu/education-and-resources/elmezzi-graduate-school-of-molecular-medicine',-7370226,4077558,-7370225,4077559,'{"level": "four_year", "control": "private_nonprofit", "sector": "2", "sector_label": "Private not-for-profit, 4-year or above", "degree_granting": "yes", "hbcu": "no", "tribal": "no", "land_grant": "no", "carnegie_basic": "26", "carnegie_basic_label": "Special Focus Four-Year: Other Health Professions Schools", "highest_offering": "Doctor''s degree", "website": "www.northwell.edu/education-and-resources/elmezzi-graduate-school-of-molecular-medicine"}'),
('488800','Teachers College of San Joaquin','us-ca','https://www.teacherscollegesj.edu/',-12123151,3790869,-12123150,3790870,'{"level": "four_year", "control": "public", "sector": "1", "sector_label": "Public, 4-year or above", "degree_granting": "yes", "hbcu": "no", "tribal": "no", "land_grant": "no", "carnegie_basic": "32", "carnegie_basic_label": "Special Focus Four-Year: Other Special Focus Institutions", "highest_offering": "Master''s degree", "website": "www.teacherscollegesj.edu/"}'),
('493895','SANS Technology Institute','us-md','https://www.sans.edu/',-7711076,3904081,-7711075,3904082,'{"level": "four_year", "control": "private_for_profit", "sector": "3", "sector_label": "Private for-profit, 4-year or above", "degree_granting": "yes", "hbcu": "no", "tribal": "no", "land_grant": "no", "carnegie_basic": "28", "carnegie_basic_label": "Special Focus Four-Year: Engineering and Other Technology-Related Schools", "highest_offering": "Master''s degree", "website": "www.sans.edu/"}'),
('496627','California Northstate University','us-ca','https://www.cnsu.edu/',-12148155,3840594,-12148154,3840595,'{"level": "four_year", "control": "private_for_profit", "sector": "3", "sector_label": "Private for-profit, 4-year or above", "degree_granting": "yes", "hbcu": "no", "tribal": "no", "land_grant": "no", "highest_offering": "Doctor''s degree", "website": "www.cnsu.edu/"}');
  SELECT count(*) INTO n FROM newc;
  IF n <> 52 THEN RAISE EXCEPTION '0043: expected 52 listed colleges, found %', n; END IF;

  SELECT count(*) INTO n_exist FROM newc c
   WHERE EXISTS (SELECT 1 FROM dex.org o WHERE o.entity_id = 'ipeds:' || c.unitid);
  IF n_exist = 52 THEN
    RAISE NOTICE '0043: all 52 colleges already present; no-op';
    RETURN;
  END IF;
  IF n_exist <> 0 THEN
    RAISE EXCEPTION '0043: % of the 52 colleges already exist; partial state', n_exist;
  END IF;
  IF EXISTS (SELECT 1 FROM newc c JOIN dex.org_ident i ON i.sch = v_sch AND i.value = c.unitid) THEN
    RAISE EXCEPTION '0043: an ipeds identifier of the 52 is already attached to an org';
  END IF;
  IF EXISTS (SELECT 1 FROM newc c JOIN dex.org o
              ON regexp_replace(lower(o.name), '[^a-z0-9]', '', 'g') = regexp_replace(lower(c.name), '[^a-z0-9]', '', 'g')
             AND o.admin1 = c.admin1) THEN
    RAISE EXCEPTION '0043: an existing org has the same name and state as one of the 52';
  END IF;
  IF EXISTS (SELECT 1 FROM newc c JOIN dex.org_alias a
              ON regexp_replace(lower(a.alias), '[^a-z0-9]', '', 'g') = regexp_replace(lower(c.name), '[^a-z0-9]', '', 'g')
              JOIN dex.org o ON o.nid = a.nid AND o.admin1 = c.admin1) THEN
    RAISE EXCEPTION '0043: an existing alias has the same name and state as one of the 52';
  END IF;
  SELECT count(*) INTO n_ipeds FROM dex.org WHERE entity_id LIKE 'ipeds:%';
  IF n_ipeds <> 2450 THEN
    RAISE EXCEPTION '0043: expected 2450 ipeds: orgs before insert, found %', n_ipeds;
  END IF;

  INSERT INTO dex.org (entity_id, name, kid, country, admin1, website, meta, n_points,
                       map_bbox_xmin, map_bbox_ymin, map_bbox_xmax, map_bbox_ymax, src)
  SELECT 'ipeds:' || unitid, name, v_kid, 'us', admin1, website, meta::jsonb, 1, x0, y0, x1, y1, v_sid
    FROM newc ORDER BY unitid;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 52 THEN RAISE EXCEPTION '0043: expected 52 org rows, inserted %', n; END IF;

  INSERT INTO dex.org_ident (sch, value, nid)
  SELECT v_sch, c.unitid, o.nid FROM newc c JOIN dex.org o ON o.entity_id = 'ipeds:' || c.unitid
   ORDER BY c.unitid;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 52 THEN RAISE EXCEPTION '0043: expected 52 org_ident rows, inserted %', n; END IF;

  INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
  SELECT 'org', 'ipeds:' || c.unitid, 'insert', NULL,
         jsonb_build_object('kind', 'institution', 'name', c.name, 'admin1', c.admin1, 'website', c.website),
         v_src, v_url,
         'Missing Title IV college (0043): IPEDS HD2024 UNITID ' || c.unitid || ', retrieved 2026-12-17'
    FROM newc c ORDER BY c.unitid;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 52 THEN RAISE EXCEPTION '0043: expected 52 org ledger rows, inserted %', n; END IF;

  INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
  SELECT 'org_ident', 'ipeds:' || c.unitid, 'insert', NULL,
         jsonb_build_object('scheme', 'ipeds', 'value', c.unitid),
         v_src, v_url,
         'Missing Title IV college (0043): ipeds identifier from HD2024 UNITID ' || c.unitid
    FROM newc c ORDER BY c.unitid;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 52 THEN RAISE EXCEPTION '0043: expected 52 org_ident ledger rows, inserted %', n; END IF;

  SELECT count(*) INTO n_ipeds FROM dex.org WHERE entity_id LIKE 'ipeds:%';
  SELECT count(*) INTO n_col
    FROM dex.org o
    JOIN dex.kind k ON k.kid = o.kid
   WHERE k.kind NOT IN ('school_unified', 'school_elementary', 'school_secondary')
     AND (o.entity_id LIKE 'ipeds:%'
          OR EXISTS (SELECT 1 FROM dex.org_ident i WHERE i.nid = o.nid AND i.sch = v_sch));
  IF n_ipeds <> 2502 OR n_col <> 5783 THEN
    RAISE EXCEPTION '0043 after-check failed: % ipeds: orgs, % colleges', n_ipeds, n_col;
  END IF;
  IF EXISTS (SELECT 1 FROM newc c JOIN dex.org o ON o.entity_id = 'ipeds:' || c.unitid
              WHERE o.kid <> v_kid OR NOT EXISTS (SELECT 1 FROM dex.org_ident i WHERE i.nid = o.nid AND i.sch = v_sch AND i.value = c.unitid)) THEN
    RAISE EXCEPTION '0043 after-check failed: a new college lacks kind institution or its ipeds identifier';
  END IF;
END $$;

COMMIT;
