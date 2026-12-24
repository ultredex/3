-- 0046_brand_parent_nid_verified_pass2.sql
-- Verified brand -> parent links (Pass 2, audited 2026-12-19 against prod Neon br-sparkling-river-b445pvqb).
--
-- Scope:
--   * Links 77 current unlinked brands (kind = 'brand', parent_nid IS NULL) to their verified wholly-owned
--     parent org already present in dex.org, backed by live 2026 SEC EDGAR 10-K/20-F/40-F/Exhibit 21 filings
--     or official corporate websites retrieved 2026-12-19.
--   * Excludes ALL Marriott brands (handled by draft PR #272 / 0033), ALL 38 brands in PR #296 / 0036,
--     all licensing-only / spun-off brands (e.g., Hilton Grand Vacations), JVs, divestitures (e.g., Asda,
--     DirecTV Colombia, Northwestel pending disposition), pending mergers (Cox Communications), third-party
--     MVNOs wrongly edged by companies-bot, and brands whose parent org does not yet exist in dex.org
--     (Choice Hotels International, IHG plc, Ahold Delhaize, SpartanNash).
--   * Inserts missing dex.org_relation (relation = 'parent_org', method = 'sourced') rows for the 45 pairs
--     without an existing exact edge (32 already carry one) and sets dex.org.parent_nid on all 77 brands.
--   * Nothing deleted, no public ID changes, no redirects needed. Every write is logged in dex.change with
--     its source_id and citation_url. Idempotent rerun is a strict no-op.
--   * Numbering: 0046 (independent of 0031-0045; cleanly composable on top of 0036; Fixer may renumber).

\set ON_ERROR_STOP 1
BEGIN;

DO $$
BEGIN
  IF to_regclass('dex.source') IS NULL OR to_regclass('dex.change') IS NULL
     OR to_regclass('dex.org') IS NULL OR to_regclass('dex.org_relation') IS NULL THEN
    RAISE EXCEPTION '0046: not an Ultredex dex schema';
  END IF;
END $$;

INSERT INTO dex.source (source_id, title, publisher, url, retrieved_at, license_id, notes) VALUES
  ('sec-hlt-10k-fy2025-2026-12-19', 'Hilton Worldwide Holdings Inc. Form 10-K for FY2025 (filed 2026-02-11)', 'U.S. Securities and Exchange Commission (EDGAR)', 'https://www.sec.gov/Archives/edgar/data/1585689/000158568926000007/hlt-20251231.htm', '2026-12-19', NULL, 'Item 1 brand portfolio table confirming 18 Hilton hotel brands (excludes separately traded Hilton Grand Vacations Inc., NYSE: HGV).'),
  ('sec-aci-10k-fy2025-2026-12-19', 'Albertsons Companies, Inc. Form 10-K for FY2025 (filed 2026-04-27)', 'U.S. Securities and Exchange Commission (EDGAR)', 'https://www.sec.gov/Archives/edgar/data/1646972/000164697226000032/aci-20260228.htm', '2026-12-19', NULL, 'Item 1 banner list confirming Carrs, Pavilions, Randalls, Star Market, Tom Thumb, and Kings Food Markets.'),
  ('official-andronicos-albertsons-2026-12-19', 'Andronico''s Community Markets Official Website', 'Albertsons Companies, Inc.', 'https://www.andronicos.com/', '2026-12-19', NULL, 'Official banner website confirming Andronico''s is owned and operated by Albertsons Companies, Inc.'),
  ('sec-kr-10k-ex21-fy2025-2026-12-19', 'The Kroger Co. Form 10-K Exhibit 21.1 for FY2025 (filed 2026-03-31)', 'U.S. Securities and Exchange Commission (EDGAR)', 'https://www.sec.gov/Archives/edgar/data/56873/000110465926037723/kr-20260131xex21d1.htm', '2026-12-19', NULL, 'Subsidiaries and DBAs list confirming JayC Food Stores and Mariano''s (Roundy''s Supermarkets, Inc.).'),
  ('sec-wmt-10k-fy2026-2026-12-19', 'Walmart Inc. Form 10-K for FY2026 (filed 2026-03-13)', 'U.S. Securities and Exchange Commission (EDGAR)', 'https://www.sec.gov/Archives/edgar/data/104169/000010416926000055/wmt-20260131.htm', '2026-12-19', NULL, 'Item 1 confirming Walmart Neighborhood Market as a wholly-owned Walmart U.S. retail format.'),
  ('official-wfm-amazon-2026-12-19', 'Whole Foods Market Company Information', 'Whole Foods Market / Amazon.com, Inc.', 'https://www.wholefoodsmarket.com/company-info', '2026-12-19', NULL, 'Official Whole Foods Market company info page confirming ownership by Amazon.com, Inc.'),
  ('official-pillpack-amazon-2026-12-19', 'PillPack by Amazon Pharmacy Official Website', 'Amazon.com, Inc.', 'https://www.pillpack.com/', '2026-12-19', NULL, 'Official PillPack website confirming ownership and operation by Amazon.'),
  ('official-7eleven-about-2026-12-19', '7-Eleven, Inc. Corporate About Page', '7-Eleven, Inc.', 'https://corp.7-eleven.com/corp/about', '2026-12-19', NULL, 'Official 7-Eleven, Inc. corporate About page listing Speedway and Stripes banners.'),
  ('sec-bp-20f-fy2025-2026-12-19', 'BP p.l.c. Form 20-F for FY2025 (filed 2026-03-06)', 'U.S. Securities and Exchange Commission (EDGAR)', 'https://www.sec.gov/Archives/edgar/data/313807/000031380726000006/bp-20251231.htm', '2026-12-19', NULL, 'Confirming TravelCenters of America as BP''s wholly-owned retail business.'),
  ('official-ampm-bp-2026-12-19', 'ampm Official Website', 'BP p.l.c.', 'https://www.ampm.com/', '2026-12-19', NULL, 'Official ampm convenience store website confirming ownership by bp.'),
  ('official-thomsonreuters-about-2026-12-19', 'Thomson Reuters About Us', 'Thomson Reuters Corporation', 'https://www.thomsonreuters.com/en/about-us', '2026-12-19', NULL, 'Official Thomson Reuters corporate About page confirming Reuters news division.'),
  ('official-googlefi-tos-2026-12-19', 'Google Fi Wireless Terms of Service', 'Google LLC (Alphabet Inc.)', 'https://fi.google.com/about/tos', '2026-12-19', NULL, 'Official Terms of Service confirming Google Fi is operated by a wholly-owned subsidiary of Google LLC (Alphabet Inc.).'),
  ('official-googlevoice-2026-12-19', 'Google Voice Official Product Page', 'Google LLC (Alphabet Inc.)', 'https://workspace.google.com/products/voice/', '2026-12-19', NULL, 'Official Google Workspace product page confirming Google Voice is operated by Google LLC (Alphabet Inc.).'),
  ('sec-att-10k-ex21-fy2025-2026-12-19', 'AT&T Inc. Form 10-K Exhibit 21 for FY2025 (filed 2026-02-09)', 'U.S. Securities and Exchange Commission (EDGAR)', 'https://www.sec.gov/Archives/edgar/data/732717/000073271726000120/ex-21ye2025.htm', '2026-12-19', NULL, 'Subsidiaries list confirming AT&T Mobility, Cricket Wireless, AT&T Mexico (AT&T Comunicaciones Digitales), BellSouth, Illinois Bell, Indiana Bell, Michigan Bell, Pacific Bell, and Southwestern Bell.'),
  ('sec-vz-10k-fy2025-2026-12-19', 'Verizon Communications Inc. Form 10-K for FY2025 (filed 2026-02-17)', 'U.S. Securities and Exchange Commission (EDGAR)', 'https://www.sec.gov/Archives/edgar/data/732712/000073271226000007/vz-20251231.htm', '2026-12-19', NULL, 'Confirming Verizon consumer brand, wholly-owned subsidiary TracFone Wireless, Inc., and SafeLink prepaid brand.'),
  ('sec-vz-10k-ex21-fy2025-2026-12-19', 'Verizon Communications Inc. Form 10-K Exhibit 21 for FY2025 (filed 2026-02-17)', 'U.S. Securities and Exchange Commission (EDGAR)', 'https://www.sec.gov/Archives/edgar/data/732712/000073271226000007/a2025q410-kxexhibit21.htm', '2026-12-19', NULL, 'Subsidiaries list confirming Verizon Pennsylvania LLC and Verizon Virginia LLC.'),
  ('official-visible-verizon-2026-12-19', 'Visible by Verizon About Us', 'Verizon Communications Inc.', 'https://www.visible.com/about-us', '2026-12-19', NULL, 'Official Visible About page confirming Visible is owned by Verizon.'),
  ('official-straighttalk-tracfone-2026-12-19', 'Straight Talk Wireless Official Website', 'TracFone Wireless, Inc. (Verizon)', 'https://www.straighttalk.com/', '2026-12-19', NULL, 'Official Straight Talk website confirming operation by TracFone Wireless, Inc.'),
  ('official-totalwireless-tracfone-2026-12-19', 'Total Wireless Official Website', 'TracFone Wireless, Inc. (Verizon)', 'https://www.totalwireless.com/', '2026-12-19', NULL, 'Official Total Wireless website confirming operation as a Verizon/TracFone brand.'),
  ('sec-tmus-10k-fy2025-2026-12-19', 'T-Mobile US, Inc. Form 10-K for FY2025 (filed 2026-02-11)', 'U.S. Securities and Exchange Commission (EDGAR)', 'https://www.sec.gov/Archives/edgar/data/1283699/000128369926000010/tmus-20251231.htm', '2026-12-19', NULL, 'Item 1 confirming Metro by T-Mobile and Ultra Mobile among T-Mobile US owned brands.'),
  ('sec-cmcsa-10k-fy2025-2026-12-19', 'Comcast Corporation Form 10-K for FY2025 (filed 2026-02-03)', 'U.S. Securities and Exchange Commission (EDGAR)', 'https://www.sec.gov/Archives/edgar/data/1166691/000162828026004994/cmcsa-20251231.htm', '2026-12-19', NULL, 'Item 1 confirming Comcast Business, Xfinity Mobile, and NBC brands.'),
  ('sec-cmcsa-10k-ex21-fy2025-2026-12-19', 'Comcast Corporation Form 10-K Exhibit 21 for FY2025 (filed 2026-02-03)', 'U.S. Securities and Exchange Commission (EDGAR)', 'https://www.sec.gov/Archives/edgar/data/1166691/000162828026004994/ex21-12312025.htm', '2026-12-19', NULL, 'Subsidiaries list confirming Sky UK Limited and Sky Italia S.r.l.'),
  ('sec-chtr-10k-fy2025-2026-12-19', 'Charter Communications, Inc. Form 10-K for FY2025 (filed 2026-01-30)', 'U.S. Securities and Exchange Commission (EDGAR)', 'https://www.sec.gov/Archives/edgar/data/1091667/000109166726000017/chtr-20251231.htm', '2026-12-19', NULL, 'Item 1 confirming Spectrum and Spectrum Mobile brands (excludes pending Cox Communications transaction).'),
  ('sec-sats-10k-fy2025-2026-12-19', 'EchoStar Corporation Form 10-K for FY2025 (filed 2026-03-02)', 'U.S. Securities and Exchange Commission (EDGAR)', 'https://www.sec.gov/Archives/edgar/data/1415404/000110465926021817/tmb-20251231x10k.htm', '2026-12-19', NULL, 'Item 1 confirming Gen Mobile as an EchoStar retail wireless brand.'),
  ('official-btgroup-ourcompany-2026-12-19', 'BT Group Our Company', 'BT Group plc', 'https://www.bt.com/about/bt/our-company', '2026-12-19', NULL, 'Official BT Group corporate page confirming EE, Openreach, and BT Wholesale.'),
  ('sec-bce-40f-aif-fy2025-2026-12-19', 'BCE Inc. Annual Information Form for FY2025 (Form 40-F Ex. 99.1, filed 2026-03-06)', 'U.S. Securities and Exchange Commission (EDGAR)', 'https://www.sec.gov/Archives/edgar/data/718940/000119312526095004/d86374dex991.htm', '2026-12-19', NULL, 'Confirming Bell Canada, Bell Mobility, Bell MTS, and Lucky Mobile (excludes Northwestel pending disposition).'),
  ('sec-rci-40f-aif-fy2025-2026-12-19', 'Rogers Communications Inc. Annual Information Form for FY2025 (Form 40-F, filed 2026-03-06)', 'U.S. Securities and Exchange Commission (EDGAR)', 'https://www.sec.gov/Archives/edgar/data/733099/000073309926000009/rci-12312025xaif.htm', '2026-12-19', NULL, 'Confirming Fido and chatr wireless brands.'),
  ('sec-tu-40f-aif-fy2025-2026-12-19', 'TELUS Corporation Annual Information Form for FY2025 (Form 40-F Ex. 99.3, filed 2026-02-12)', 'U.S. Securities and Exchange Commission (EDGAR)', 'https://www.sec.gov/Archives/edgar/data/868675/000110465926013854/tu-20251231xex99d3.htm', '2026-12-19', NULL, 'Confirming TELUS Communications and TELUS Mobility.'),
  ('official-quebecor-telecom-2026-12-19', 'Quebecor Telecommunications Official Page', 'Quebecor Inc. / Videotron', 'https://www.quebecor.com/en/telecommunications', '2026-12-19', NULL, 'Official Quebecor Telecommunications page confirming Fizz and Freedom Mobile under Videotron.')
ON CONFLICT (source_id) DO NOTHING;

DROP TABLE IF EXISTS pg_temp.bp2_map;
CREATE TEMP TABLE bp2_map (
  child_eid text PRIMARY KEY,
  parent_eid text NOT NULL,
  source_id text NOT NULL,
  citation_url text NOT NULL,
  evidence_note text NOT NULL,
  child_nid int,
  parent_nid int,
  old_parent int
) ON COMMIT DROP;

INSERT INTO bp2_map (child_eid, parent_eid, source_id, citation_url, evidence_note) VALUES
  ('wikidata:Q3239392', 'wikidata:Q1057464', 'sec-hlt-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/1585689/000158568926000007/hlt-20251231.htm', 'Listed in Hilton Worldwide Holdings Inc. FY2025 Form 10-K Item 1 brand portfolio table (39 properties).'),
  ('wikidata:Q64605184', 'wikidata:Q1057464', 'sec-hlt-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/1585689/000158568926000007/hlt-20251231.htm', 'Listed in Hilton Worldwide Holdings Inc. FY2025 Form 10-K Item 1 brand portfolio table (18 properties).'),
  ('wikidata:Q855525', 'wikidata:Q1057464', 'sec-hlt-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/1585689/000158568926000007/hlt-20251231.htm', 'Listed in Hilton Worldwide Holdings Inc. FY2025 Form 10-K Item 1 brand portfolio table (50 properties).'),
  ('wikidata:Q30632909', 'wikidata:Q1057464', 'sec-hlt-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/1585689/000158568926000007/hlt-20251231.htm', 'Listed in Hilton Worldwide Holdings Inc. FY2025 Form 10-K Item 1 brand portfolio table (48 properties).'),
  ('wikidata:Q112144335', 'wikidata:Q1057464', 'sec-hlt-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/1585689/000158568926000007/hlt-20251231.htm', 'Listed in Hilton Worldwide Holdings Inc. FY2025 Form 10-K Item 1 brand portfolio table (5 properties).'),
  ('wikidata:Q598884', 'wikidata:Q1057464', 'sec-hlt-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/1585689/000158568926000007/hlt-20251231.htm', 'Listed in Hilton Worldwide Holdings Inc. FY2025 Form 10-K Item 1 brand portfolio table (622 properties).'),
  ('wikidata:Q19903229', 'wikidata:Q1057464', 'sec-hlt-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/1585689/000158568926000007/hlt-20251231.htm', 'Listed in Hilton Worldwide Holdings Inc. FY2025 Form 10-K Item 1 brand portfolio table (196 properties).'),
  ('wikidata:Q85846030', 'wikidata:Q1057464', 'sec-hlt-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/1585689/000158568926000007/hlt-20251231.htm', 'Listed in Hilton Worldwide Holdings Inc. FY2025 Form 10-K Item 1 brand portfolio table (35 properties).'),
  ('wikidata:Q2504643', 'wikidata:Q1057464', 'sec-hlt-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/1585689/000158568926000007/hlt-20251231.htm', 'Listed in Hilton Worldwide Holdings Inc. FY2025 Form 10-K Item 1 brand portfolio table (715 properties).'),
  ('wikidata:Q109275422', 'wikidata:Q1057464', 'sec-hlt-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/1585689/000158568926000007/hlt-20251231.htm', 'Listed in Hilton Worldwide Holdings Inc. FY2025 Form 10-K Item 1 brand portfolio table (192 properties).'),
  ('wikidata:Q5369524', 'wikidata:Q1057464', 'sec-hlt-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/1585689/000158568926000007/hlt-20251231.htm', 'Listed as Embassy Suites by Hilton in Hilton Worldwide Holdings Inc. FY2025 Form 10-K Item 1 brand portfolio table (270 properties).'),
  ('wikidata:Q112144357', 'wikidata:Q1057464', 'sec-hlt-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/1585689/000158568926000007/hlt-20251231.htm', 'Listed in Hilton Worldwide Holdings Inc. FY2025 Form 10-K Item 1 brand portfolio table (6 properties).'),
  ('wikidata:Q112144350', 'wikidata:Q1057464', 'sec-hlt-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/1585689/000158568926000007/hlt-20251231.htm', 'Listed in Hilton Worldwide Holdings Inc. FY2025 Form 10-K Item 1 brand portfolio table (10 properties).'),
  ('wikidata:Q1162859', 'wikidata:Q1057464', 'sec-hlt-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/1585689/000158568926000007/hlt-20251231.htm', 'Listed in Hilton Worldwide Holdings Inc. FY2025 Form 10-K Item 1 brand portfolio table (1,124 properties).'),
  ('wikidata:Q5646230', 'wikidata:Q1057464', 'sec-hlt-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/1585689/000158568926000007/hlt-20251231.htm', 'Listed in Hilton Worldwide Holdings Inc. FY2025 Form 10-K Item 1 brand portfolio table (3,195 properties).'),
  ('wikidata:Q24907770', 'wikidata:Q1057464', 'sec-hlt-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/1585689/000158568926000007/hlt-20251231.htm', 'Listed in Hilton Worldwide Holdings Inc. FY2025 Form 10-K Item 1 brand portfolio table (338 properties).'),
  ('wikidata:Q5890701', 'wikidata:Q1057464', 'sec-hlt-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/1585689/000158568926000007/hlt-20251231.htm', 'Listed in Hilton Worldwide Holdings Inc. FY2025 Form 10-K Item 1 brand portfolio table (559 properties).'),
  ('wikidata:Q5887912', 'wikidata:Q1057464', 'sec-hlt-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/1585689/000158568926000007/hlt-20251231.htm', 'Listed in Hilton Worldwide Holdings Inc. FY2025 Form 10-K Item 1 brand portfolio table (865 properties).'),
  ('wikidata:Q5046735', 'wikidata:Q2831861', 'sec-aci-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/1646972/000164697226000032/aci-20260228.htm', 'Listed as Carrs among Albertsons Companies, Inc. banners in FY2025 Form 10-K Item 1.'),
  ('wikidata:Q7155886', 'wikidata:Q2831861', 'sec-aci-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/1646972/000164697226000032/aci-20260228.htm', 'Listed among Albertsons Companies, Inc. banners in FY2025 Form 10-K Item 1.'),
  ('wikidata:Q7291489', 'wikidata:Q2831861', 'sec-aci-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/1646972/000164697226000032/aci-20260228.htm', 'Listed as Randalls among Albertsons Companies, Inc. banners in FY2025 Form 10-K Item 1.'),
  ('wikidata:Q7600795', 'wikidata:Q2831861', 'sec-aci-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/1646972/000164697226000032/aci-20260228.htm', 'Listed among Albertsons Companies, Inc. banners in FY2025 Form 10-K Item 1.'),
  ('wikidata:Q7817826', 'wikidata:Q2831861', 'sec-aci-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/1646972/000164697226000032/aci-20260228.htm', 'Listed as Tom Thumb among Albertsons Companies, Inc. banners in FY2025 Form 10-K Item 1.'),
  ('wikidata:Q6412914', 'wikidata:Q2831861', 'sec-aci-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/1646972/000164697226000032/aci-20260228.htm', 'Listed among Albertsons Companies, Inc. banners in FY2025 Form 10-K Item 1.'),
  ('wikidata:Q4759491', 'wikidata:Q2831861', 'official-andronicos-albertsons-2026-12-19', 'https://www.andronicos.com/', 'Official Andronico''s Community Markets site (andronicos.com) operated by Albertsons Companies, Inc.'),
  ('wikidata:Q6166302', 'wikidata:Q153417', 'sec-kr-10k-ex21-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/56873/000110465926037723/kr-20260131xex21d1.htm', 'Listed as DBA JayC Food Stores in The Kroger Co. FY2025 Form 10-K Exhibit 21.1.'),
  ('wikidata:Q55622168', 'wikidata:Q153417', 'sec-kr-10k-ex21-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/56873/000110465926037723/kr-20260131xex21d1.htm', 'Listed as DBA Mariano''s under Roundy''s Supermarkets, Inc. in The Kroger Co. FY2025 Form 10-K Exhibit 21.1.'),
  ('wikidata:Q7963529', 'wikidata:Q483551', 'sec-wmt-10k-fy2026-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/104169/000010416926000055/wmt-20260131.htm', 'Wholly-owned Walmart U.S. store format listed in Walmart Inc. FY2026 Form 10-K Item 1.'),
  ('wikidata:Q1809448', 'wikidata:Q3884', 'official-wfm-amazon-2026-12-19', 'https://www.wholefoodsmarket.com/company-info', 'Official Whole Foods Market company info page confirms ownership by Amazon.com, Inc.'),
  ('wikidata:Q84909844', 'wikidata:Q3884', 'official-pillpack-amazon-2026-12-19', 'https://www.pillpack.com/', 'Official PillPack site confirms PillPack by Amazon Pharmacy is owned and operated by Amazon.'),
  ('wikidata:Q7575683', 'usd:9641187a-18cd-53f7-aa89-8662bd79cbc3', 'official-7eleven-about-2026-12-19', 'https://corp.7-eleven.com/corp/about', 'Official 7-Eleven, Inc. corporate About page lists Speedway as a 7-Eleven, Inc. banner.'),
  ('wikidata:Q7624135', 'usd:9641187a-18cd-53f7-aa89-8662bd79cbc3', 'official-7eleven-about-2026-12-19', 'https://corp.7-eleven.com/corp/about', 'Official 7-Eleven, Inc. corporate About page lists Stripes as a 7-Eleven, Inc. banner.'),
  ('wikidata:Q7835892', 'wikidata:Q152057', 'sec-bp-20f-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/313807/000031380726000006/bp-20251231.htm', 'Confirmed as BP''s TravelCenters of America retail business in BP p.l.c. FY2025 Form 20-F.'),
  ('wikidata:Q306960', 'wikidata:Q152057', 'official-ampm-bp-2026-12-19', 'https://www.ampm.com/', 'Official ampm website (ampm.com) confirms ampm convenience store brand is owned by bp.'),
  ('wikidata:Q130879', 'wikidata:Q1141267', 'official-thomsonreuters-about-2026-12-19', 'https://www.thomsonreuters.com/en/about-us', 'Official Thomson Reuters About page confirms Reuters as Thomson Reuters'' news division.'),
  ('wikidata:Q21614062', 'wikidata:Q20800404', 'official-googlefi-tos-2026-12-19', 'https://fi.google.com/about/tos', 'Official Google Fi Terms of Service confirm operation by a wholly-owned subsidiary of Google LLC (Alphabet Inc.).'),
  ('wikidata:Q51712', 'wikidata:Q20800404', 'official-googlevoice-2026-12-19', 'https://workspace.google.com/products/voice/', 'Official Google Workspace Voice product page confirms Google Voice is operated by Google LLC (Alphabet Inc.).'),
  ('wikidata:Q298594', 'wikidata:Q35476', 'sec-att-10k-ex21-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/732717/000073271726000120/ex-21ye2025.htm', 'Listed as AT&T Mobility LLC (Delaware) in AT&T Inc. FY2025 Form 10-K Exhibit 21.'),
  ('wikidata:Q5184987', 'wikidata:Q35476', 'sec-att-10k-ex21-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/732717/000073271726000120/ex-21ye2025.htm', 'Listed as Cricket Wireless LLC (Delaware) in AT&T Inc. FY2025 Form 10-K Exhibit 21.'),
  ('wikidata:Q2880934', 'wikidata:Q35476', 'sec-att-10k-ex21-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/732717/000073271726000120/ex-21ye2025.htm', 'Listed as AT&T Comunicaciones Digitales, S. de R.L. de C.V. (Mexico City) in AT&T Inc. FY2025 Form 10-K Exhibit 21.'),
  ('wikidata:Q815668', 'wikidata:Q35476', 'sec-att-10k-ex21-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/732717/000073271726000120/ex-21ye2025.htm', 'Listed as BellSouth Telecommunications, LLC (Georgia) in AT&T Inc. FY2025 Form 10-K Exhibit 21.'),
  ('wikidata:Q5999344', 'wikidata:Q35476', 'sec-att-10k-ex21-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/732717/000073271726000120/ex-21ye2025.htm', 'Listed as Illinois Bell Telephone Company, LLC (Illinois) in AT&T Inc. FY2025 Form 10-K Exhibit 21.'),
  ('wikidata:Q6023068', 'wikidata:Q35476', 'sec-att-10k-ex21-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/732717/000073271726000120/ex-21ye2025.htm', 'Listed as Indiana Bell Telephone Company, LLC (Indiana) in AT&T Inc. FY2025 Form 10-K Exhibit 21.'),
  ('wikidata:Q6837460', 'wikidata:Q35476', 'sec-att-10k-ex21-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/732717/000073271726000120/ex-21ye2025.htm', 'Listed as Michigan Bell Telephone Company, LLC (Michigan) in AT&T Inc. FY2025 Form 10-K Exhibit 21.'),
  ('wikidata:Q7122309', 'wikidata:Q35476', 'sec-att-10k-ex21-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/732717/000073271726000120/ex-21ye2025.htm', 'Listed as Pacific Bell Telephone Company (California) in AT&T Inc. FY2025 Form 10-K Exhibit 21.'),
  ('wikidata:Q3301294', 'wikidata:Q35476', 'sec-att-10k-ex21-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/732717/000073271726000120/ex-21ye2025.htm', 'Listed as Southwestern Bell Telephone Company, LLC (Delaware) in AT&T Inc. FY2025 Form 10-K Exhibit 21.'),
  ('wikidata:Q919641', 'wikidata:Q467752', 'sec-vz-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/732712/000073271226000007/vz-20251231.htm', 'Verizon Wireless / consumer brand operated by Verizon Communications Inc. (FY2025 Form 10-K).'),
  ('wikidata:Q17088539', 'wikidata:Q467752', 'sec-vz-10k-ex21-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/732712/000073271226000007/a2025q410-kxexhibit21.htm', 'Listed as Verizon Pennsylvania LLC (Delaware) in Verizon Communications Inc. FY2025 Form 10-K Exhibit 21.'),
  ('wikidata:Q24060823', 'wikidata:Q467752', 'sec-vz-10k-ex21-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/732712/000073271226000007/a2025q410-kxexhibit21.htm', 'Listed as Verizon Virginia LLC (Virginia) in Verizon Communications Inc. FY2025 Form 10-K Exhibit 21.'),
  ('wikidata:Q9089355', 'wikidata:Q467752', 'sec-vz-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/732712/000073271226000007/vz-20251231.htm', 'Confirmed wholly-owned subsidiary TracFone Wireless, Inc. (acquired Nov 23, 2021) in Verizon FY2025 Form 10-K.'),
  ('wikidata:Q98686778', 'wikidata:Q467752', 'official-visible-verizon-2026-12-19', 'https://www.visible.com/about-us', 'Official Visible About page confirms Visible is an all-digital wireless brand owned by Verizon.'),
  ('wikidata:Q64590617', 'wikidata:Q9089355', 'sec-vz-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/732712/000073271226000007/vz-20251231.htm', 'Confirmed as Verizon/TracFone''s SafeLink prepaid brand in Verizon Communications Inc. FY2025 Form 10-K.'),
  ('wikidata:Q53046716', 'wikidata:Q9089355', 'official-straighttalk-tracfone-2026-12-19', 'https://www.straighttalk.com/', 'Official Straight Talk site confirms Straight Talk is a TracFone Wireless, Inc. (Verizon) brand.'),
  ('wikidata:Q64590606', 'wikidata:Q9089355', 'official-totalwireless-tracfone-2026-12-19', 'https://www.totalwireless.com/', 'Official Total Wireless site confirms Total Wireless is a Verizon/TracFone brand.'),
  ('wikidata:Q1925685', 'wikidata:Q3511885', 'sec-tmus-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/1283699/000128369926000010/tmus-20251231.htm', 'Listed as a T-Mobile US flagship brand in T-Mobile US, Inc. FY2025 Form 10-K Item 1.'),
  ('wikidata:Q105702054', 'wikidata:Q3511885', 'sec-tmus-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/1283699/000128369926000010/tmus-20251231.htm', 'Listed among T-Mobile US owned brands (T-Mobile, Metro by T-Mobile, Mint Mobile, Ultra Mobile) in FY2025 Form 10-K Item 1.'),
  ('wikidata:Q16829921', 'wikidata:Q1113804', 'sec-cmcsa-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/1166691/000162828026004994/cmcsa-20251231.htm', 'Listed as a primary Comcast brand in Comcast Corporation FY2025 Form 10-K Item 1.'),
  ('wikidata:Q61889291', 'wikidata:Q1113804', 'sec-cmcsa-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/1166691/000162828026004994/cmcsa-20251231.htm', 'Xfinity brand and Xfinity Mobile service operated by Comcast Corporation (FY2025 Form 10-K Item 1).'),
  ('wikidata:Q13974', 'wikidata:Q1113804', 'sec-cmcsa-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/1166691/000162828026004994/cmcsa-20251231.htm', 'Listed among Comcast''s primary media brands in Comcast Corporation FY2025 Form 10-K Item 1.'),
  ('wikidata:Q2033167', 'wikidata:Q1113804', 'sec-cmcsa-10k-ex21-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/1166691/000162828026004994/ex21-12312025.htm', 'Listed as Sky UK Limited (United Kingdom) in Comcast Corporation FY2025 Form 10-K Exhibit 21.'),
  ('wikidata:Q16606776', 'wikidata:Q1113804', 'sec-cmcsa-10k-ex21-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/1166691/000162828026004994/ex21-12312025.htm', 'Listed as Sky Italia S.r.l. (Italy) in Comcast Corporation FY2025 Form 10-K Exhibit 21.'),
  ('wikidata:Q7805197', 'wikidata:Q2961234', 'sec-chtr-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/1091667/000109166726000017/chtr-20251231.htm', 'Charter Communications'' primary consumer/business brand in FY2025 Form 10-K Item 1.'),
  ('wikidata:Q136655445', 'wikidata:Q2961234', 'sec-chtr-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/1091667/000109166726000017/chtr-20251231.htm', 'Charter Communications'' Spectrum Mobile service in FY2025 Form 10-K Item 1.'),
  ('wikidata:Q110482254', 'wikidata:Q1280748', 'sec-sats-10k-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/1415404/000110465926021817/tmb-20251231x10k.htm', 'Listed as EchoStar''s retail wireless brand (Boost Mobile and Gen Mobile) in EchoStar Corporation FY2025 Form 10-K Item 1.'),
  ('wikidata:Q5322942', 'wikidata:Q593786', 'official-btgroup-ourcompany-2026-12-19', 'https://www.bt.com/about/bt/our-company', 'Official BT Group Our Company page lists EE as BT Group''s UK consumer mobile/broadband brand.'),
  ('wikidata:Q7096543', 'wikidata:Q593786', 'official-btgroup-ourcompany-2026-12-19', 'https://www.bt.com/about/bt/our-company', 'Official BT Group Our Company page lists Openreach as a wholly-owned BT Group business.'),
  ('wikidata:Q4836774', 'wikidata:Q593786', 'official-btgroup-ourcompany-2026-12-19', 'https://www.bt.com/about/bt/our-company', 'Official BT Group Our Company page lists BT Wholesale as a BT Group division.'),
  ('wikidata:Q815694', 'wikidata:Q24525746', 'sec-bce-40f-aif-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/718940/000119312526095004/d86374dex991.htm', 'Principal wholly-owned operating subsidiary of BCE Inc. per FY2025 Annual Information Form (Form 40-F Ex. 99.1).'),
  ('wikidata:Q2894594', 'wikidata:Q24525746', 'sec-bce-40f-aif-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/718940/000119312526095004/d86374dex991.htm', 'Wholly-owned subsidiary Bell Mobility Inc. per BCE Inc. FY2025 Annual Information Form (Form 40-F Ex. 99.1).'),
  ('wikidata:Q1890462', 'wikidata:Q24525746', 'sec-bce-40f-aif-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/718940/000119312526095004/d86374dex991.htm', 'Wholly-owned subsidiary Bell MTS Inc. per BCE Inc. FY2025 Annual Information Form (Form 40-F Ex. 99.1).'),
  ('wikidata:Q44631188', 'wikidata:Q24525746', 'sec-bce-40f-aif-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/718940/000119312526095004/d86374dex991.htm', 'Listed as BCE/Bell''s Lucky Mobile wireless brand in FY2025 Annual Information Form (Form 40-F Ex. 99.1).'),
  ('wikidata:Q3071471', 'wikidata:Q165684', 'sec-rci-40f-aif-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/733099/000073309926000009/rci-12312025xaif.htm', 'Listed as Rogers Communications'' Fido wireless brand in FY2025 Annual Information Form (Form 40-F).'),
  ('wikidata:Q5087766', 'wikidata:Q165684', 'sec-rci-40f-aif-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/733099/000073309926000009/rci-12312025xaif.htm', 'Listed as Rogers Communications'' chatr prepaid wireless brand in FY2025 Annual Information Form (Form 40-F).'),
  ('wikidata:Q165858', 'wikidata:Q96407933', 'sec-tu-40f-aif-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/868675/000110465926013854/tu-20251231xex99d3.htm', 'Wholly-owned operating subsidiary TELUS Communications Inc. per TELUS Corp FY2025 AIF (Form 40-F Ex. 99.3).'),
  ('wikidata:Q7697925', 'wikidata:Q96407933', 'sec-tu-40f-aif-fy2025-2026-12-19', 'https://www.sec.gov/Archives/edgar/data/868675/000110465926013854/tu-20251231xex99d3.htm', 'TELUS Mobility wireless brand per TELUS Corp FY2025 AIF (Form 40-F Ex. 99.3).'),
  ('wikidata:Q56648967', 'wikidata:Q2396830', 'official-quebecor-telecom-2026-12-19', 'https://www.quebecor.com/en/telecommunications', 'Official Quebecor Telecommunications page lists Fizz as a Videotron wireless/internet brand.'),
  ('wikidata:Q8023931', 'wikidata:Q2396830', 'official-quebecor-telecom-2026-12-19', 'https://www.quebecor.com/en/telecommunications', 'Official Quebecor Telecommunications page lists Freedom Mobile as a Videotron subsidiary/brand.');

DO $$
DECLARE
  n_found int;
  n_bad int;
  n_edges_added int := 0;
  n_updated int := 0;
  v_sid smallint;
  r record;
BEGIN
  UPDATE bp2_map m SET child_nid = o.nid, old_parent = o.parent_nid
    FROM dex.org o JOIN dex.kind k ON k.kid = o.kid
   WHERE o.entity_id = m.child_eid AND k.kind = 'brand' AND o.valid_to IS NULL;

  UPDATE bp2_map m SET parent_nid = p.nid
    FROM dex.org p
   WHERE p.entity_id = m.parent_eid AND p.valid_to IS NULL;

  SELECT count(*) INTO n_found FROM bp2_map WHERE child_nid IS NOT NULL AND parent_nid IS NOT NULL;
  IF n_found <> 77 THEN
    RAISE EXCEPTION '0046: matched % of 77 verified brand->parent pairs; wrong database?', n_found;
  END IF;

  SELECT count(*) INTO n_bad FROM bp2_map WHERE old_parent IS NOT NULL AND old_parent <> parent_nid;
  IF n_bad > 0 THEN
    RAISE EXCEPTION '0046: % brands already have a different parent_nid; not overwritten', n_bad;
  END IF;

  -- 1. Insert missing active parent_org edges in dex.org_relation
  FOR r IN SELECT * FROM bp2_map ORDER BY child_eid LOOP
    IF NOT EXISTS (
      SELECT 1 FROM dex.org_relation x
       WHERE x.child_nid = r.child_nid AND x.parent_nid = r.parent_nid AND x.relation::text = 'parent_org'
    ) THEN
      SELECT sid INTO v_sid FROM dex.source WHERE source_id = r.source_id;
      INSERT INTO dex.org_relation (child_nid, parent_nid, relation, method, src)
      VALUES (r.child_nid, r.parent_nid, 'parent_org', 'sourced', v_sid);

      INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
      VALUES (
        'org_relation',
        r.child_eid || '|parent_org|' || r.parent_eid,
        'insert',
        NULL,
        jsonb_build_object('relation', 'parent_org', 'parent_entity_id', r.parent_eid),
        r.source_id,
        r.citation_url,
        '0046: add verified parent_org edge -> ' || r.parent_eid || '. ' || r.evidence_note
      );
      n_edges_added := n_edges_added + 1;
    END IF;
  END LOOP;

  -- 2. Set dex.org.parent_nid on all unlinked brands in bp2_map
  FOR r IN SELECT * FROM bp2_map WHERE old_parent IS NULL ORDER BY child_eid LOOP
    UPDATE dex.org SET parent_nid = r.parent_nid WHERE nid = r.child_nid AND parent_nid IS NULL;
    INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
    VALUES (
      'org',
      r.child_eid,
      'update',
      jsonb_build_object('parent_entity_id', NULL),
      jsonb_build_object('parent_entity_id', r.parent_eid),
      r.source_id,
      r.citation_url,
      '0046: set parent_nid -> ' || r.parent_eid || '. ' || r.evidence_note
    );
    n_updated := n_updated + 1;
  END LOOP;

  -- 3. Post-checks
  SELECT count(*) INTO n_found
    FROM bp2_map m JOIN dex.org o ON o.nid = m.child_nid
   WHERE o.parent_nid = m.parent_nid;
  IF n_found <> 77 THEN
    RAISE EXCEPTION '0046: after-check failed: % of 77 brands linked', n_found;
  END IF;

  SELECT count(*) INTO n_found
    FROM bp2_map m
   WHERE EXISTS (
     SELECT 1 FROM dex.org_relation x
      WHERE x.child_nid = m.child_nid AND x.parent_nid = m.parent_nid AND x.relation::text = 'parent_org'
   );
  IF n_found <> 77 THEN
    RAISE EXCEPTION '0046: after-check failed: % of 77 brands have parent_org edge', n_found;
  END IF;

  -- Guard against accidentally linking excluded Hilton Grand Vacations (spun off 2017, NYSE: HGV)
  IF EXISTS (
    SELECT 1 FROM dex.org c JOIN dex.org p ON p.nid = c.parent_nid
     WHERE c.entity_id = 'wikidata:Q13636126' AND p.entity_id = 'wikidata:Q1057464'
  ) THEN
    RAISE EXCEPTION '0046: excluded brand Hilton Grand Vacations got linked to Hilton Worldwide';
  END IF;

  RAISE NOTICE '0046: updated % brands, added % parent_org edges (total 77 verified brands linked)', n_updated, n_edges_added;
END $$;

COMMIT;
