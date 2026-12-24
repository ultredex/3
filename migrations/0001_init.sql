-- Ultredex 0001_init.sql  (local draft, Oct 28 2026 ET; not applied to any Neon)
-- Global-first directory schema: orgs (Dex), geo (plan-versioned areas), topics/tags,
-- people + roles/candidacies (NO votes, NO results), images, sources, dated history.
-- Private tables live in schema `dex`; the Ultrevote read contract is `dex_api.v1_*`
-- (docs/v3/ULTREDEX-READ-INTERFACE.md); app-only reads (people, profile map) are `dex_web.*`.
-- Requires: postgis, pg_trgm.  Additive-only after first publish.

begin;
create extension if not exists postgis;
create extension if not exists pg_trgm;
create schema if not exists dex;
create schema if not exists dex_api;
create schema if not exists dex_web;

-- ---------------------------------------------------------------- provenance
create table dex.license (
  license_id    text primary key,                 -- 'cc0','cc-by-4.0','cc-by-sa-4.0','pd-usgov','ogl-uk-3','etalab-2','dl-de-by-2','fair-use'
  name          text not null,
  url           text,
  commercial_ok bool not null default true,
  attribution_required bool not null default false,
  share_alike   bool not null default false
);

create table dex.source (
  source_id     text primary key,                 -- stable slug or 'github-<sha8>'
  title         text,
  publisher     text,
  url           text,
  retrieved_at  date,
  license_id    text references dex.license,
  sha256        text,
  notes         text
);

create table dex.dataset (                        -- one row per published snapshot
  dataset_version int4 primary key,
  built_at      timestamptz not null default now(),
  sha256        text,
  phase         int2 not null default 1,
  coverage_id   text,
  verified_lists text[] not null default '{}'
);

-- ---------------------------------------------------------------- reference
create table dex.country (                        -- ISO 3166-1; every org/unit/location carries one
  iso2          char(2) primary key check (iso2 ~ '^[a-z]{2}$'),   -- lowercase, matches v3 entity.country
  iso3          char(3),
  name          text not null,
  sovereign_iso2 char(2),                         -- 'us' for pr/gu/vi/as/mp/um; null when sovereign
  wikidata_q    int4,
  fh_status     text,                             -- Freedom House (Phase 1 coverage, G to confirm)
  fh_edition    int2,
  in_coverage   bool not null default false,
  historic      bool not null default false       -- e.g. 'dd' (East Germany), 'su', 'yu'
);

create table dex.kind (                           -- org kinds; extensible without migrations
  kind          text primary key,
  family        text not null check (family in ('government','institution','company','place','other')),
  label         text not null,
  id_prefix     text                              -- documented entity_id prefix, null = wikidata:/usd:
);

create table dex.id_scheme (                      -- external identifier schemes (global)
  scheme        text primary key,                 -- 'wikidata','lei','iso3166_1','iso3166_2','gss','insee_com','ars','siren','cog_pid6','nces_leaid','ipeds','ein','cik','opencorporates','fec_cand','fec_cmte','bioguide','ocd_division','ocd_person','geonames','osm'
  label         text not null,
  pattern       text,                             -- regex the value must match (checked by validator)
  url_template  text                              -- e.g. 'https://www.wikidata.org/wiki/{v}'
);

-- ---------------------------------------------------------------- geo (plan-versioned)
create table dex.geo_unit_type (
  unit_type     text primary key,                 -- 'nation','state','county','place','cousub','ushouse','sldu','sldl','school_unified',..,'admin1','admin2','admin3'(foreign),'service_area'
  category      text not null,                    -- 'admin','legislative','school','statistical','service'
  label         text not null
);

create table dex.geo_plan (                       -- a boundary plan/vintage: 'us-cd-118','us-cd-119','us-county-2024','fr-commune-2025'
  plan_id       int2 generated always as identity primary key,
  slug          text not null unique,
  unit_type     text not null references dex.geo_unit_type,
  country       char(2) not null references dex.country,
  admin1        text,                             -- ISO 3166-2 when plan is sub-national (state legislature plans)
  vintage_year  int2 not null,
  congress      int2,                             -- 118, 119 ... for US House/Senate plans
  valid_from    date,
  valid_to      date,
  is_current    bool not null default false,
  legacy_slug   text,                             -- v3 boundary_set slug, e.g. 'v2-2024'
  tiles_url     text,                             -- static vector tiles / topojson for this plan
  source_id     text references dex.source
);
create unique index geo_plan_one_current on dex.geo_plan(unit_type, country, coalesce(admin1,'')) where is_current;

create table dex.geo_unit (
  unit_id       int4 generated always as identity primary key,
  plan_id       int2 not null references dex.geo_plan,
  unit_key      text not null,                    -- GEOID / foreign code; stable inside a plan
  name          text not null,
  country       char(2) not null references dex.country,
  admin1        text,                             -- ISO 3166-2 ('us-ny','fr-idf')
  state_fips    char(2),
  parent_unit_id int4 references dex.geo_unit,
  area_m2       float8,
  label_pt      geometry(Point,4326),
  bbox          box2d,                            -- cheap profile-map framing without the polygon
  has_geom      bool not null default false,      -- polygon present in dex.geo_geom (else static tiles only)
  unique (plan_id, unit_key)
);
create index geo_unit_key on dex.geo_unit(unit_key);
-- no trigram index: name search runs from the static search pack, not SQL (saves ~9 MB)

create table dex.geo_geom (                       -- simplified polygons only; full-res stays in static tiles
  unit_id       int4 not null references dex.geo_unit on delete cascade,
  lod           int2 not null check (lod between 0 and 3),
  geom          geometry(MultiPolygon,4326) not null,
  primary key (unit_id, lod)
);
create index geo_geom_gist on dex.geo_geom using gist(geom) where lod = 0;

-- ---------------------------------------------------------------- topics / tags
create table dex.topic (                          -- Ultredex topic tree (filter field); NOT v3's election-office topic
  topic_id      int2 generated always as identity primary key,
  slug          text not null unique,             -- 'government/legislature', 'company/airline', 'education/higher'
  parent_id     int2 references dex.topic,
  label         text not null,
  sort          int2,
  isic          text, naics text, ntee text,      -- optional crosswalks (global ISIC first)
  wikidata_q    int4
);

-- ---------------------------------------------------------------- orgs (Dex)
create table dex.org (
  nid           int4 generated always as identity primary key,   -- internal key (int4, Size layout)
  entity_id     text not null unique,             -- PUBLIC id, never reused: nation:us, state:36, county:36061, muni:place:3651000, school:3620580, wikidata:Q95, usd:<uuid>, municipality:fr-75056 ...
  kind          text not null references dex.kind,
  name          text not null check (length(btrim(name)) >= 1),
  name_local    text,                             -- native-script name when different
  brand_name    bool not null default false,
  country       char(2) not null references dex.country,          -- REQUIRED (v3 left 66k null)
  admin1        text,                             -- ISO 3166-2, lowercase ('us-ny')
  state_fips    char(2),                          -- US only, kept for v3 contract
  parent_nid    int4 references dex.org,          -- primary parent (acyclic, unbounded depth); extra parents in org_relation
  level         text,                             -- national/state/county/local/...
  gov_status    text check (gov_status in ('government','area_only','dependent','administrative','unknown')),
  gov_type      text,
  wikidata_q    int4 unique,                      -- Q-number as int (max seen 141,767,411 < 2^31)
  lei           char(20) unique,                  -- GLEIF LEI
  iso_3166_2    text unique,
  code_scheme   text references dex.id_scheme,    -- primary native code (insee_com, ars, gss, nces_leaid ...)
  code          text,
  website       text check (website is null or website ~* '^https?://'),
  thumb_image_id int4,                            -- FK added after dex.image
  description   text,
  valid_from    date,
  valid_to      date check (valid_to is null or valid_from is null or valid_to >= valid_from),
  flags         text[],
  meta          jsonb,                            -- null when empty (Size: '{}' cost 1.2 MB)
  source_id     text references dex.source,
  -- profile-map summary, maintained by tools/refresh_profile_map.sql
  n_points      int4 not null default 0,
  n_areas       int2 not null default 0,
  map_bbox      box2d,
  updated_at    timestamptz not null default now(),
  check (code is null or code_scheme is not null),
  check (kind not in ('company','brand','nonprofit','organization','fund','institution')
         or entity_id ~ '^(wikidata:Q[0-9]+|usd:[0-9a-f-]{36}|ipeds:[0-9]{6}|lei:[0-9A-Z]{20})$')
);
create index org_kind on dex.org(kind, country);
create index org_parent on dex.org(parent_nid);
-- no trigram index on org.name: Dex search runs in memory from the static pack (saves ~22 MB)
create index org_code on dex.org(country, code_scheme, code);

create table dex.org_ident (                      -- SECONDARY external ids only (cog_pid6, ipeds, lei extras, ein, cik, opencorporates, geonames ...).
                                                  -- Not duplicated here: wikidata_q, iso_3166_2, code_scheme/code (inline on org), NCES LEAID (in entity_id), Census GEOIDs (org_area)
  scheme        text not null references dex.id_scheme,
  value         text not null,
  nid           int4 not null references dex.org on delete cascade,
  primary key (scheme, value)
);
create index org_ident_nid on dex.org_ident(nid);

create table dex.org_alias (
  nid           int4 not null references dex.org on delete cascade,
  alias         text not null,
  kind          text not null default 'alt' check (kind in ('abbr','alt','historic','postal','merged_id','former_qid','local')),
  lang          text,
  source_id     text references dex.source,
  primary key (nid, alias)
);
create index org_alias_trgm on dex.org_alias using gin (lower(alias) gin_trgm_ops);

create table dex.org_relation (                   -- subsidiaries, brands, memberships, succession
  child_nid     int4 not null references dex.org,
  parent_nid    int4 not null references dex.org,
  relation      text not null check (relation in ('parent_org','owned_by','subsidiary_of','brand_of','member_of','parent','in_county','area','predecessor','consolidated_with','operates')),
  ownership_pct numeric(5,2),
  valid_from    date,
  valid_to      date,
  method        text check (method in ('sourced','overlay','point_in_polygon','manual')),
  source_id     text references dex.source,
  check (child_nid <> parent_nid),
  unique nulls not distinct (parent_nid, child_nid, relation, valid_from)
);
create index org_relation_child on dex.org_relation(child_nid);

create table dex.org_topic (                      -- tags: org -> topic. Kind-derived topic is implicit (topic slug family/kind); store only extra tags
  nid           int4 not null references dex.org on delete cascade,
  topic_id      int2 not null references dex.topic,
  is_primary    bool not null default false,
  method        text,                             -- 'kind_rule','wikidata_p31','manual'
  primary key (nid, topic_id)
);
create index org_topic_topic on dex.org_topic(topic_id);

-- points (addresses, establishments, HQs); global
create table dex.org_location (
  loc_id        int4 generated always as identity primary key,
  location_key  text not null unique,             -- v3 key kept ('starbucks:cn-1257', 'colleges_us:...')
  nid           int4 not null references dex.org on delete cascade,
  role          text not null check (role in ('hq_in','establishment_at','office','mailing','seat')),
  name          text,                             -- null when equal to org name
  address       text,
  geom          geometry(Point,4326) not null,
  country       char(2) not null references dex.country,
  admin1        text,
  county_geoid  char(5),                          -- US only, stable FIPS (inline per Size layout)
  state_fips    char(2),
  precision     text check (precision in ('rooftop','street','postal','city','admin')),  -- 'city' explains CN/JP shared addresses
  valid_from    date, valid_to date,
  retrieved_at  date,
  retracted     bool not null default false,
  source_id     text references dex.source
);
create index org_location_nid on dex.org_location(nid) where not retracted;
create index org_location_geom on dex.org_location using gist(geom);

create table dex.location_unit (                  -- plan-versioned districts of a point (ushouse cd118/cd119, sldu ...)
  loc_id        int4 not null references dex.org_location on delete cascade,
  unit_id       int4 not null references dex.geo_unit on delete cascade,
  primary key (loc_id, unit_id)
);
create index location_unit_unit on dex.location_unit(unit_id);

-- areas (jurisdiction, service area, seat district, same_as) per org, per plan
create table dex.org_area (
  nid           int4 not null references dex.org on delete cascade,
  unit_id       int4 not null references dex.geo_unit on delete cascade,
  role          text not null check (role in ('primary','coextensive','also_cousub','independent_city_county_equivalent','consolidated_city_county','consolidated_town_city','federal_district_city',  -- v3 entity_geoid.relation values kept verbatim
                                            'jurisdiction','service_area','seat_district','contains','part_of')),
  share_of_unit_in_org numeric(5,4),
  share_of_org_in_unit numeric(5,4),
  source_id     text references dex.source,
  primary key (nid, unit_id, role)
);
create index org_area_unit on dex.org_area(unit_id);

-- ---------------------------------------------------------------- people (no votes, no results)
create table dex.person (
  pid           int4 generated always as identity primary key,
  person_id     text not null unique,             -- 'bioguide:S000148' | 'fec:H8NY15148' | 'wikidata:Q..' | 'usd:<uuid>'  (open decision: cand: scheme)
  name          text not null,                    -- display name
  given_name    text, middle_name text, family_name text, suffix text, nickname text,
  country       char(2) not null default 'us' references dex.country,
  wikidata_q    int4 unique,
  website       text check (website is null or website ~* '^https?://'),
  thumb_image_id int4,
  valid_from    date, valid_to date,              -- record validity (not birth/death)
  flags         text[],
  source_id     text references dex.source,
  updated_at    timestamptz not null default now()
);
create index person_name_trgm on dex.person using gin (lower(name) gin_trgm_ops);

create table dex.person_ident (
  scheme        text not null references dex.id_scheme,     -- fec_cand (one person : many FEC ids), bioguide, ocd_person, wikidata
  value         text not null,
  pid           int4 not null references dex.person on delete cascade,
  primary key (scheme, value)
);
create index person_ident_pid on dex.person_ident(pid);

create table dex.person_role (                    -- candidacies, office terms, org affiliations. NO vote counts, NO outcomes.
  role_id       int4 generated always as identity primary key,
  pid           int4 not null references dex.person on delete cascade,
  role_type     text not null check (role_type in ('candidacy','office_term','affiliation')),
  office        text,                             -- 'us_house','us_senate','us_president'
  org_nid       int4 references dex.org,          -- body/office org (us-house chamber, company)
  unit_id       int4 references dex.geo_unit,     -- district in the plan in force for that cycle
  state_fips    char(2),
  party         text,                             -- FEC party code as filed (label, not a result)
  cycle         int2,                             -- election cycle year for candidacies
  status        text,                             -- FEC candidate status as filed ('C','F','N','P'); not a result
  incumbent_challenge text,                       -- FEC I/C/O as filed
  website       text,
  valid_from    date, valid_to date,
  source_id     text references dex.source
);
create index person_role_pid on dex.person_role(pid);
create index person_role_unit on dex.person_role(unit_id);
create index person_role_org on dex.person_role(org_nid);

create table dex.person_location (                -- campaign/office addresses (points on the profile map)
  ploc_id       int4 generated always as identity primary key,
  pid           int4 not null references dex.person on delete cascade,
  role          text not null check (role in ('campaign_office','district_office','capitol_office','mailing')),
  address       text,
  geom          geometry(Point,4326),
  country       char(2) not null default 'us' references dex.country,
  valid_from    date, valid_to date,
  source_id     text references dex.source
);
create index person_location_pid on dex.person_location(pid);

-- ---------------------------------------------------------------- images (thumbnails)
create table dex.image (
  image_id      int4 generated always as identity primary key,
  nid           int4 references dex.org on delete cascade,
  pid           int4 references dex.person on delete cascade,
  role          text not null check (role in ('seal','flag','logo','photo','icon')),
  url           text,                             -- served/canonical URL (Commons, bioguide, own CDN path)
  file          text,                             -- Commons file name when applicable
  license_id    text references dex.license,
  license_raw   text,                             -- licence text as found (Commons), normalised into license_id
  attribution   text,
  source_url    text,
  sha256        text,
  public        bool not null default true,       -- false = fair-use, never exported
  is_trademark  bool not null default false,
  retrieved_at  date,
  check ((nid is null) <> (pid is null)),
  check (public = false or license_id is distinct from 'fair-use')
);
create index image_nid on dex.image(nid);
create index image_pid on dex.image(pid);
alter table dex.org    add foreign key (thumb_image_id) references dex.image deferrable initially deferred;
alter table dex.person add foreign key (thumb_image_id) references dex.image deferrable initially deferred;

-- ---------------------------------------------------------------- dated, sourced change log
create table dex.change (
  change_id     int8 generated always as identity primary key,
  at            timestamptz not null default now(),
  effective     date,                             -- when the real-world change happened
  subject       text not null,                    -- entity_id or person_id
  op            text not null check (op in ('insert','update','merge','retract','restore','rename','reparent')),
  before        jsonb, after jsonb,
  source_id     text references dex.source,
  batch         text
);
create index change_subject on dex.change(subject, at);

create table dex.redirect (                       -- merged / renamed public ids stay valid forever
  old_id        text primary key,
  new_id        text not null,
  at            date not null default current_date,
  reason        text
);

create table dex.setting (key text primary key, value jsonb not null);   -- e.g. default_geo
insert into dex.setting values ('default_geo', '{"entity_id":"nation:us","plan":"us-state-2024"}');

-- ================================================================ dex_api.v1 (Ultrevote read contract)
create view dex_api.v1_dataset as
  select dataset_version, built_at, sha256, phase, coverage_id, verified_lists
  from dex.dataset order by dataset_version desc limit 1;

create view dex_api.v1_country as
  select iso2::char(2), name, fh_status, fh_edition, in_coverage from dex.country;

create view dex_api.v1_node as                    -- Phase 1 sovereign structure is stored as orgs
  select o.entity_id as node_id, o.country::char(2) as iso2,
         case when o.kind='nation' then 'country' when o.kind='branch' then 'branch' else 'institution' end as kind,
         o.meta->>'branch' as branch, o.name, o.name_local, p.entity_id as parent_id,
         (o.meta->>'sort')::int2 as sort, o.valid_from, o.valid_to,
         case when o.wikidata_q is not null then 'Q'||o.wikidata_q end as wikidata, o.source_id
  from dex.org o left join dex.org p on p.nid=o.parent_nid
  where o.kind in ('nation','branch','head_of_state','executive','chamber','court','independent_body');

create view dex_api.v1_org as
  select o.entity_id, o.kind, o.level, t.slug as category, p.entity_id as parent_entity_id, o.name,
         o.brand_name, o.country::char(2), o.state_fips::char(2),
         case when o.wikidata_q is not null then 'wikidata:Q'||o.wikidata_q end as wikidata,
         o.code_scheme, o.code,
         (select value from dex.org_ident i where i.nid=o.nid and i.scheme='cog_pid6' limit 1) as cog_pid6,
         o.iso_3166_2, o.gov_status, o.gov_type, o.valid_from, o.valid_to, o.flags, o.meta
  from dex.org o
  left join dex.org p on p.nid=o.parent_nid
  join dex.kind k on k.kind=o.kind
  left join dex.org_topic ot on ot.nid=o.nid and ot.is_primary
  left join dex.topic t on t.topic_id=coalesce(ot.topic_id,(select topic_id from dex.topic where slug=k.family||'/'||k.kind));

create view dex_api.v1_org_relation as
  select c.entity_id as child_entity_id, p.entity_id as parent_entity_id, r.relation, r.valid_from, r.valid_to, r.source_id
  from dex.org_relation r join dex.org c on c.nid=r.child_nid join dex.org p on p.nid=r.parent_nid;

create view dex_api.v1_org_location as
  select l.location_key, o.entity_id, l.role, coalesce(l.name,o.name) as name, l.address,
         st_x(l.geom) as lon, st_y(l.geom) as lat, upper(l.country)::char(2) as country_code,
         null::text as geoid, l.county_geoid::text, l.state_fips::char(2),
         (select u.unit_key from dex.location_unit lu join dex.geo_unit u using(unit_id) join dex.geo_plan g using(plan_id)
           where lu.loc_id=l.loc_id and g.unit_type='ushouse' and g.is_current limit 1) as ushouse_geoid,
         l.retracted, l.retrieved_at
  from dex.org_location l join dex.org o using(nid);

create view dex_api.v1_org_geoid as
  select o.entity_id, u.unit_key as geoid, g.unit_type as unit_layer, a.role as relation,
         coalesce(g.legacy_slug,g.slug) as boundary_set,
         a.share_of_unit_in_org as share_of_geoid_in_org, a.share_of_org_in_unit as share_of_org_in_geoid,
         g.vintage_year::text as vintage
  from dex.org_area a join dex.org o using(nid) join dex.geo_unit u using(unit_id) join dex.geo_plan g using(plan_id)
  where g.country='us';

create view dex_api.v1_alias as
  select o.entity_id, a.alias, a.kind as scheme, a.lang from dex.org_alias a join dex.org o using(nid)
  union all
  select o.entity_id, i.value, i.scheme, null from dex.org_ident i join dex.org o using(nid)
  union all select entity_id, 'Q'||wikidata_q, 'wikidata', null from dex.org where wikidata_q is not null
  union all select entity_id, iso_3166_2, 'iso3166_2', null from dex.org where iso_3166_2 is not null
  union all select entity_id, code, code_scheme, null from dex.org where code is not null
  union all select entity_id, lei, 'lei', null from dex.org where lei is not null;

create view dex_api.v1_image as
  select o.entity_id, i.role, coalesce(i.file,i.url) as file, i.license_id as license, i.attribution, i.source_url, i.sha256
  from dex.image i join dex.org o using(nid)
  where i.public and i.license_id is not null;

create view dex_api.v1_source as
  select source_id, title, publisher, url, retrieved_at, license_id as license from dex.source;

-- ================================================================ dex_web (Ultredex app only; not in v3 contract)
create view dex_web.v1_person as
  select p.person_id, p.name, p.given_name, p.family_name, p.country, p.website,
         i.url as thumbnail_url, i.license_id as thumbnail_license, i.attribution as thumbnail_attribution,
         case when p.wikidata_q is not null then 'wikidata:Q'||p.wikidata_q end as wikidata
  from dex.person p left join dex.image i on i.image_id=p.thumb_image_id and i.public;

create view dex_web.v1_person_role as
  select p.person_id, r.role_type, r.office, o.entity_id as org_entity_id, g.slug as plan, u.unit_key,
         r.state_fips, r.party, r.cycle, r.status, r.incumbent_challenge, r.valid_from, r.valid_to, r.source_id
  from dex.person_role r join dex.person p using(pid)
  left join dex.org o on o.nid=r.org_nid
  left join dex.geo_unit u on u.unit_id=r.unit_id left join dex.geo_plan g on g.plan_id=u.plan_id;

create view dex_web.v1_profile as                 -- listing + profile header
  select o.entity_id as id, 'org'::text as type, o.kind, o.name, o.country, o.website,
         i.url as thumbnail_url, o.n_points, o.n_areas, o.map_bbox::text as bbox
  from dex.org o left join dex.image i on i.image_id=o.thumb_image_id and i.public;

create view dex_web.v1_profile_areas as           -- area ids per profile; polygons come from static plan tiles
  select o.entity_id as id, g.slug as plan, u.unit_key, u.name, a.role, u.bbox::text as bbox
  from dex.org_area a join dex.org o using(nid) join dex.geo_unit u using(unit_id) join dex.geo_plan g using(plan_id)
  union all
  select p.person_id, g.slug, u.unit_key, u.name, 'seat_district'::text, u.bbox::text
  from dex.person_role r join dex.person p using(pid) join dex.geo_unit u using(unit_id) join dex.geo_plan g using(plan_id);

create view dex_web.v1_profile_points as
  select o.entity_id as id, l.location_key, l.role, coalesce(l.name,o.name) as name, l.address,
         round(st_x(l.geom)::numeric,5) as lon, round(st_y(l.geom)::numeric,5) as lat
  from dex.org_location l join dex.org o using(nid) where not l.retracted
  union all
  select p.person_id, 'p'||pl.ploc_id, pl.role, p.name, pl.address,
         round(st_x(pl.geom)::numeric,5), round(st_y(pl.geom)::numeric,5)
  from dex.person_location pl join dex.person p using(pid) where pl.geom is not null;

commit;
