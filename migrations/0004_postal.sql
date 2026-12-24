-- 0004: global postal codes (2026-10-31). LOCAL first; Neon only when G says the data is final.
-- One slim AREA-LEVEL table (lead decision 2026-10-31, ~53.6k rows): US ZIP/ZCTA, CA FSA, AU postcode/POA, GB outward code, NL 4-digit.
-- Every other country's codes (and GB/CA/NL full unit codes) are static only: static/postal/points/{cc}/*.tsv.gz.
--   * no geometry in Postgres. Shapes: static/postal/tiles/*.pmtiles (property id = postal id). Points for every source
--     row (incl. GB/CA/NL full unit codes, 5.0M rows): static/postal/points/{cc}/{first_key}.tsv.gz + index.json.
--   * lat/lon = int4 degrees*1e5 (~1 m). Label point = official internal point when a shape exists (ZCTA INTPTLAT/LON,
--     ST_PointOnSurface for FSA/POA), else the median of the GeoNames/GISCO points for that code.
--   * bbox = box2d from the full-resolution official shape (US ZCTA5 2024, CA FSA 2021, AU POA 2021), rounded outward
--     to 1e-5 deg; NULL where no official shape exists.
--   * admin1 = lowercase ISO 3166-2 (same convention as dex.org.admin1), joined to Dex entities by iso_3166_2.
--     US territories (pr, gu, vi, as, mp) are country 'us' with admin1 us-pr, us-gu, ...
--   * src = where the row's point/bbox came from. Codes and names come from GeoNames unless src is gisco-pcode-2025
--     (codes GeoNames lacks) or a shape source with a NULL name (shape-only codes).
--   * id (view) = 'postal:' || country || ':' || code without spaces, e.g. postal:us:02139, postal:gb:SW1A, postal:se:11122.
--     The only index is a unique index on that expression, so id lookups are an index probe. Country listings scan (fine: rare).
-- Excluded entirely: AE (GeoNames AE rows are Dubai Makani building numbers, not postal codes). Static only: SG (6-digit
-- building-level codes). PT is loaded at CP4 (4-digit) level; CP7 street-level codes are static only, like GB/CA/NL units.
begin;

insert into dex.license (license_id, name, url, commercial_ok, attribution_required, share_alike) values
  ('statcan-ol', 'Statistics Canada Open Licence', 'https://www.statcan.gc.ca/en/terms-conditions/open-licence', true, true, false)
on conflict (license_id) do nothing;

insert into dex.source (source_id, title, publisher, url, retrieved_at, license_id, sha256, notes) values
  ('geonames-postal-2026-10-31', 'GeoNames postal codes (allCountries + GB/CA/NL full)', 'GeoNames',
   'https://download.geonames.org/export/zip/', '2026-10-31', 'cc-by-4.0', 'ca38247706f6d80cdbbfa557690993783638bd511c668c1278510ec6b4558c8b',
   'Attribution: GeoNames (www.geonames.org). GB_full: "Contains Royal Mail data (c) Royal Mail copyright and database right 2022" (static points only). CL/IE/MT partial, BR major codes only (GeoNames readme).'),
  ('gisco-pcode-2025', 'GISCO postal code points 2025 (EU/EFTA)', 'European Commission, Eurostat (GISCO)',
   'https://gisco-services.ec.europa.eu/distribution/v2/pcode/', '2026-10-31', 'cc-by-sa-4.0', 'd33b20f6b939bcfbfd040b422712205c27efc58b734bf4fafd1dabe69ee6d19e',
   'Used only for codes GeoNames lacks. Attribution: (c) European Union - GISCO, 2024, postal code point dataset, Licence CC-BY-SA 4.0. Share-alike applies to these rows.'),
  ('census-zcta5-2024', 'TIGER/Line 2024 ZIP Code Tabulation Areas (ZCTA5) + 2024 Gazetteer', 'U.S. Census Bureau',
   'https://www2.census.gov/geo/tiger/TIGER2024/ZCTA520/', '2026-10-31', 'pd', 'd96229dd890f71ec0a534b4ead7fefa5e53916c0ae8779198f8f90787b400753',
   'ZCTAs approximate USPS ZIP delivery areas; PO-box/unique ZIPs have no ZCTA. ZCTA-county 2020 relationship file used to cross-check states.'),
  ('statcan-fsa-2021', '2021 Census Forward Sortation Areas, cartographic boundary file (lfsa000b21s_e)', 'Statistics Canada',
   'https://geo.statcan.gc.ca/geo_wa/rest/services/2021/Cartographic_boundary_files/MapServer/14', '2026-10-31', 'statcan-ol', null,
   'Fetched via the official StatCan REST service (bulk zip on www12 returned 403). 4 of 1,643 FSAs served generalised (maxAllowableOffset 5e-6..1e-4 deg). Attribution: Source: Statistics Canada, 2021 Census FSA boundary file.'),
  ('abs-poa-2021', 'ASGS Edition 3 Postal Areas (POA) 2021, GDA2020', 'Australian Bureau of Statistics',
   'https://www.abs.gov.au/statistics/standards/australian-statistical-geography-standard-asgs-edition-3/jul2021-jun2026/access-and-downloads/digital-boundary-files', '2026-10-31', 'cc-by-4.0', '92182d5e491a2dc0d49bd282283722701eef8a347ae072c04c344b4aeac2c49a',
   'POAs approximate Australia Post postcodes; 3 non-geographic records (9494, 9797, ZZZZ) skipped. Attribution: Australian Bureau of Statistics.'),
  ('canadapost-fsa-list-2026-10', 'Canada Post FSA listing (Lettermail & Non-Lettermail presort schematic, Nov 13 - Dec 17 2026)', 'Canada Post',
   'https://origin-www.canadapost.ca/cpc/doc/en/support/kb/nps/NONLETTERMAIL_FSA_LIST_OCT_2026.pdf', '2026-10-31', 'unknown', '77462c09c31d1fde20f62067767379d179e42c820f30178d442108ab2dfd1cc9',
   'Only the existence of 13 FSAs created after the 2021 census (code + province, facts). Names NULL. Also used to verify all FSAs.'),
  ('wikidata-iso3166-2-2026-10-31', 'Wikidata ISO 3166-2 / GeoNames / NUTS crosswalk and labels', 'Wikidata',
   'https://query.wikidata.org/', '2026-10-31', 'cc0-1.0', null, 'Used to map GeoNames admin1 and NUTS to ISO 3166-2 (postal_code.admin1).')
on conflict (source_id) do nothing;

create table dex.postal_code (
  country char(2) not null references dex.country(iso2),
  code    text    not null check (code ~ '^[A-Z0-9][A-Z0-9 -]*$'),
  name    text,
  admin1  text    check (admin1 ~ '^[a-z]{2}-[a-z0-9]{1,3}$'),
  lat     int4    check (lat between -9000000 and 9000000),
  lon     int4    check (lon between -18000000 and 18000000),
  bbox    box2d,
  src     int2    not null references dex.source(sid)
) with (fillfactor = 100);
-- the only index: unique on the public id, so `where id = 'postal:..'` on the view is an index probe (keep the expression identical)
create unique index postal_code_id on dex.postal_code ((('postal:' || country::text || ':' || replace(code, ' ', '')))) with (fillfactor = 100);
comment on table dex.postal_code is 'Postal codes worldwide (code level a person types). Shapes/points are static files, see migrations/0004_postal.sql.';

create view dex_api.v1_postal_code as
  select ('postal:' || p.country::text || ':' || replace(p.code, ' ', '')) as id, p.country::char(2), p.code, p.name, p.admin1,
         p.lat::float8 / 1e5 as lat, p.lon::float8 / 1e5 as lon, p.bbox, s.source_id as source
  from dex.postal_code p join dex.source s on s.sid = p.src;

commit;
