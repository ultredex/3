-- Minimal synthetic fixtures for the brand-logo verifiers
-- (tools/verify/brand_logos_batch2_test.sh, brand_logos_batch3_test.sh and brand_logos_test.sh).
-- Not a copy of production rows. Enough for the shared schema in tools/verify/local_schema.sql
-- (views and foreign keys): the pd and fair-use licenses, one brand kind, one bootstrap source, the batch-1,
-- batch-2, batch-3, batch-4, batch-5 and batch-6 brand orgs, and one already-thumbed org.
BEGIN;

INSERT INTO dex.license (license_id, name, commercial_ok, attribution_required, share_alike)
  VALUES ('pd', 'Public domain', true, false, false),
         ('fair-use', 'fair-use', false, false, false);
INSERT INTO dex.kind (kind, family, label) VALUES ('brand', 'company', 'Brand');
INSERT INTO dex.source (source_id, title, retrieved_at) VALUES ('test-local', 'Synthetic test source', DATE '2026-11-27');

INSERT INTO dex.org (entity_id, name, country, wikidata_q, kid, src) VALUES
  -- batch 2, loaded
  ('wikidata:Q37158',  'Starbucks',              'us', 37158,     1, 1),
  ('wikidata:Q38076',  'McDonald''s',            'us', 38076,     1, 1),
  ('wikidata:Q2746220','Crowne Plaza',           'us', 2746220,   1, 1),
  ('wikidata:Q3929820','Ralphs',                 'us', 3929820,   1, 1),
  ('wikidata:Q5558336','Giant Food',             'us', 5558336,   1, 1),
  -- batch 2, held
  ('wikidata:Q69588194','Sleep Inn',             'us', 69588194,  1, 1),
  ('wikidata:Q5333330','Econo Lodge',            'us', 5333330,   1, 1),
  ('wikidata:Q5032010','Candlewood Suites',      'us', 5032010,   1, 1),
  ('wikidata:Q1825730','InterContinental',       'us', 1825730,   1, 1),
  ('wikidata:Q5648760','Hannaford Bros. Co.',    'us', 5648760,   1, 1),
  -- batch 1, loaded (so 0023 can be applied first)
  ('wikidata:Q41171672','Aldi Süd',              'us', 41171672,  1, 1),
  ('wikidata:Q672170', 'Publix',                 'us', 672170,    1, 1),
  ('wikidata:Q1508234','Safeway',                'us', 1508234,   1, 1),
  ('wikidata:Q1809448','Whole Foods Market',     'us', 1809448,   1, 1),
  ('wikidata:Q3658429','Stop & Shop',            'us', 3658429,   1, 1),
  ('wikidata:Q7501097','ShopRite',               'us', 7501097,   1, 1),
  ('wikidata:Q1264366','Winn-Dixie',             'us', 1264366,   1, 1),
  ('wikidata:Q1639719','Hy-Vee',                 'us', 1639719,   1, 1),
  ('wikidata:Q1917753','Meijer',                 'us', 1917753,   1, 1),
  -- batch 1, held
  ('wikidata:Q5936320','Wawa',                   'us', 5936320,   1, 1),
  ('wikidata:Q113152195','Quality Inn',          'us', 113152195, 1, 1),
  ('wikidata:Q113152349','Comfort Inn',          'us', 113152349, 1, 1),
  ('wikidata:Q2504643','DoubleTree by Hilton',   'us', 2504643,   1, 1),
  -- batch 3, loaded
  ('wikidata:Q5465282', 'Food 4 Less',                          'us', 5465282,   1, 1),
  ('wikidata:Q19868045','Family Fare',                          'us', 19868045,  1, 1),
  ('wikidata:Q19903424','Lunds and Byerlys',                    'us', 19903424,  1, 1),
  ('wikidata:Q85846030','Graduate by Hilton',                   'us', 85846030,  1, 1),
  ('wikidata:Q3239392', 'Waldorf Astoria Hotels and Resorts',   'us', 3239392,   1, 1),
  ('wikidata:Q5416522', 'Even Hotels',                          'us', 5416522,   1, 1),
  -- batch 3, a few held (enough to prove they are left alone)
  ('wikidata:Q113152464','Ascend Hotel Collection',             'us', 113152464, 1, 1),
  ('wikidata:Q782200',  'Ritz-Carlton',                         'us', 782200,    1, 1),
  ('wikidata:Q123028492','Martin''s',                           'us', 123028492, 1, 1),
  ('wikidata:Q7265425', 'QFC',                                  'us', 7265425,   1, 1),
  -- batch 4 (1-point brands), loaded
  ('wikidata:Q16829921','Comcast Business',                    'us', 16829921,  1, 1),
  ('wikidata:Q16997963','Juno Online Services',                'us', 16997963,  1, 1),
  ('wikidata:Q7124263', 'Page Plus Cellular',                  'us', 7124263,   1, 1),
  ('wikidata:Q3560641', 'Virgin Plus',                         'ca', 3560641,   1, 1),
  ('wikidata:Q5087766', 'Chatr',                               'ca', 5087766,   1, 1),
  ('wikidata:Q3410420', 'Public Mobile',                       'ca', 3410420,   1, 1),
  ('wikidata:Q5559900', 'giffgaff',                            'gb', 5559900,   1, 1),
  ('wikidata:Q2305438', 'Telkom Indonesia',                    'id', 2305438,   1, 1),
  ('wikidata:Q7939291', 'One NZ',                              'nz', 7939291,   1, 1),
  ('wikidata:Q2052550', 'Park Plaza Hotels & Resorts',         'us', 2052550,   1, 1),
  -- batch 4, a few held (enough to prove they are left alone)
  ('wikidata:Q28975931','Alcatel-Lucent USA',                  'us', 28975931,  1, 1),
  ('wikidata:Q1885099', 'Time Warner Cable',                   'us', 1885099,   1, 1),
  ('wikidata:Q7520717', 'Simple Mobile',                       'us', 7520717,   1, 1),
  ('wikidata:Q9089355', 'TracFone WirelessICR',                'us', 9089355,   1, 1),
  ('wikidata:Q1666806', 'T-Mobile Austria',                    'at', 1666806,   1, 1),
  ('wikidata:Q105319885','Route Mobile',                       'in', 105319885, 1, 1),
  -- batch 5 (fair-use policy), loaded by 0029; Food City is the K-VA-T chain, not the Arizona one below
  ('wikidata:Q16981107','Food City',                           'us', 16981107,  1, 1),
  ('wikidata:Q1067636', 'JW Marriott Hotels',                  'us', 1067636,   1, 1),
  ('wikidata:Q136125302','Garner Hotels',                      'de', 136125302, 1, 1),
  -- batch 5, a few held (enough to prove they are left alone): wrong entity / no current mark found (Hannaford, in batch 2 above, is held too: current mark unverified)
  ('wikidata:Q130253202','Food City (Arizona)',                'us', 130253202, 1, 1),
  ('wikidata:Q136695801','CVS Pharmacy y mas',                 'us', 136695801, 1, 1),
  ('wikidata:Q55525150','Comfort Suites',                      'us', 55525150,  1, 1),
  -- batch 6 (0030): the five Choice brands are Comfort Inn, Comfort Suites and Ascend above, MainStay and Suburban here
  ('wikidata:Q113152432','MainStay Suites',                    'us', 113152432, 1, 1),
  ('wikidata:Q113152401','Suburban Studios',                   'us', 113152401, 1, 1),
  -- already has a thumb (not a target of 0023, 0024, 0025 or 0026)
  ('wikidata:Q5430314','Already Logo',           'us', 5430314,   1, 1);

INSERT INTO dex.image (nid, role, url, file, license_id, license_raw, attribution, source_url, public, is_trademark, retrieved_at)
SELECT nid, 'logo', NULL, 'Already logo.svg', 'pd', 'Public domain ({{PD-textlogo}})', 'Test',
       'https://commons.wikimedia.org/wiki/File:Already_logo.svg', true, true, DATE '2026-11-01'
  FROM dex.org WHERE entity_id = 'wikidata:Q5430314';
UPDATE dex.org o SET thumb_image_id = i.image_id
  FROM dex.image i WHERE o.entity_id = 'wikidata:Q5430314' AND i.nid = o.nid;

COMMIT;
