-- Ultredex 0002_slim.sql  (local draft, Oct 29 2026 ET; not applied to any Neon)
-- Goal: same data, far fewer bytes. Every contract view (dex_api.v1_*, dex_web.v1_*) returns byte-identical rows
-- (checked by tools/fingerprint.sql), except that brand/store establishment points now live in a static pack.
-- PREREQ: tools/export_cold.sh has written static packs for store points + v3 polygons and recorded them in dex.static_pack.
--  1. cold data out of Postgres: 216,779 store points (+ their 115k ushouse links) and 7,262 v3 polygons -> static/*.tsv.gz
--  2. text keys -> int2 lookups (kind, source, id scheme); fixed vocabularies -> enums (4 bytes, ordered, validated)
--  3. drop derivable/duplicated columns: org.state_fips, org.updated_at, geo_unit.state_fips, org_location.admin1/state_fips,
--     meta.v3_origin (derivable from source), meta.label -> enum column, image.url when = Commons FilePath(file),
--     org_ident ipeds rows that repeat the entity_id
--  4. numeric(5,4) shares -> int2 basis points (exact; scale 4 => x10000 is an integer <= 10000)
--  5. indexes: unique indexes on mostly-null columns become partial; drop unused trigram + duplicate geo_unit_key
\set ON_ERROR_STOP 1
begin;
set constraints all immediate;   -- org.thumb_image_id FK is deferrable; ALTER TABLE needs no pending trigger events

do $$ begin
  if not exists (select 1 from dex.static_pack where name='org_location_establishment'
                 and rows=(select count(*) from dex.org_location where role='establishment_at')) then
    raise exception '0002: run tools/export_cold.sh first (store-point pack missing or row count differs)'; end if;
  if not exists (select 1 from dex.static_pack where name='geo_geom' and rows=(select count(*) from dex.geo_geom)) then
    raise exception '0002: run tools/export_cold.sh first (polygon pack missing or row count differs)'; end if;
end $$;

drop schema dex_api cascade; drop schema dex_web cascade;      -- recreated below with identical output
create schema dex_api; create schema dex_web;

-- ---------------------------------------------------------------- lookups / enums
alter table dex.source    add column sid int2 generated always as identity, add constraint source_sid_key unique (sid),
                          add column v3_origin text;            -- 'inst' / 'companies_bot' (was repeated in 137k org.meta)
update dex.source set v3_origin = case when source_id like 'v3set:%' then 'inst' when source_id='v3-neon-2026-10-20' then 'companies_bot' end;
alter table dex.kind      add column kid int2 generated always as identity, add constraint kind_kid_key unique (kid);
alter table dex.id_scheme add column sch int2 generated always as identity, add constraint id_scheme_sch_key unique (sch);

create type dex.org_label    as enum ('incorporated','sovereign','unincorporated');
create type dex.area_role    as enum ('primary','coextensive','also_cousub','independent_city_county_equivalent','consolidated_city_county',
                                      'consolidated_town_city','federal_district_city','jurisdiction','service_area','seat_district','contains','part_of');
create type dex.relation_t   as enum ('parent_org','owned_by','subsidiary_of','brand_of','member_of','parent','in_county','area','predecessor','consolidated_with','operates');
create type dex.rel_method   as enum ('sourced','overlay','point_in_polygon','manual');
create type dex.loc_role     as enum ('hq_in','establishment_at','office','mailing','seat');
create type dex.alias_kind   as enum ('abbr','alt','historic','postal','merged_id','former_qid','local');
create type dex.image_role   as enum ('seal','flag','logo','photo','icon');

create table dex.admin1_fips (admin1 text primary key, state_fips char(2) not null unique);   -- US state/territory ISO 3166-2 <-> FIPS
insert into dex.admin1_fips select distinct admin1, state_fips from dex.geo_unit where admin1 is not null and state_fips is not null
  union select distinct admin1, state_fips from dex.org where admin1 is not null and state_fips is not null;

-- ---------------------------------------------------------------- cold data out
create table dex.org_point_pack (nid int4 primary key references dex.org on delete cascade, n int4 not null, bbox box2d not null);  -- summary of static store points
insert into dex.org_point_pack select nid, count(*), st_extent(geom)::box2d from dex.org_location where role='establishment_at' and not retracted group by nid;
delete from dex.location_unit lu using dex.org_location l where l.loc_id=lu.loc_id and l.role='establishment_at';
delete from dex.org_location where role='establishment_at';     -- exported losslessly: static_pack 'org_location_establishment'
drop table dex.geo_geom;                                         -- exported losslessly: static_pack 'geo_geom' (Geo's TIGER packs supersede it)

-- ---------------------------------------------------------------- org
alter table dex.org add column kid int2, add column src int2, add column label dex.org_label;
update dex.org o set kid=k.kid, src=s.sid, label=(o.meta->>'label')::dex.org_label,
       meta = nullif(o.meta - 'v3_origin' - 'label', '{}'::jsonb)
  from dex.kind k, dex.source s where k.kind=o.kind and s.source_id=o.source_id;
do $$ begin
  if exists (select 1 from dex.org where kid is null or src is null) then raise exception '0002: org kind/source not mapped'; end if;
  if exists (select 1 from dex.org o join dex.source s on s.sid=o.src where s.v3_origin is null) then raise exception '0002: v3_origin not derivable'; end if;
  if exists (select 1 from dex.org o left join dex.admin1_fips f using(admin1) where o.state_fips is distinct from f.state_fips and o.state_fips is not null) then raise exception '0002: org.state_fips not derivable'; end if;
end $$;
drop index dex.org_kind; drop index dex.org_code;
alter table dex.org drop constraint org_check2;   -- id-pattern check moves to a trigger (needs kind family)
alter table dex.org drop column kind, drop column source_id, drop column state_fips, drop column updated_at;
alter table dex.org alter column kid set not null, alter column src set not null,
  add constraint org_kid_fkey foreign key (kid) references dex.kind(kid), add constraint org_src_fkey foreign key (src) references dex.source(sid);
alter table dex.org drop constraint org_wikidata_q_key, drop constraint org_lei_key, drop constraint org_iso_3166_2_key;
create unique index org_wikidata_q_key on dex.org(wikidata_q) where wikidata_q is not null;
create unique index org_lei_key on dex.org(lei) where lei is not null;
create unique index org_iso_3166_2_key on dex.org(iso_3166_2) where iso_3166_2 is not null;
create index org_kind on dex.org(kid, country);
create index org_code on dex.org(code_scheme, code) where code is not null;
create function dex.org_id_check() returns trigger language plpgsql as $f$ begin
  if exists (select 1 from dex.kind k where k.kid=new.kid and k.kind in ('company','brand','nonprofit','organization','fund','institution'))
     and new.entity_id !~ '^(wikidata:Q[0-9]+|usd:[0-9a-f-]{36}|ipeds:[0-9]{6}|lei:[0-9A-Z]{20})$' then
    raise exception 'org %: company-like kinds need a wikidata:/usd:/ipeds:/lei: id', new.entity_id; end if;
  return new; end $f$;
create trigger org_id_check before insert or update of entity_id, kid on dex.org for each row execute function dex.org_id_check();

-- org: repeated low-cardinality text -> int2 lookups (227 level/status/type combos, 902 flag sets); cog_pid6 inline;
-- profile-map counters null when 0
create table dex.org_class (cid int2 generated always as identity primary key, level text, gov_status text
  check (gov_status in ('government','area_only','dependent','administrative','unknown')), gov_type text,
  unique nulls not distinct (level, gov_status, gov_type));
insert into dex.org_class(level,gov_status,gov_type) select distinct level, gov_status, gov_type from dex.org where coalesce(level,gov_status,gov_type) is not null;
create table dex.flagset (fs int2 generated always as identity primary key, flags text[] not null unique);
insert into dex.flagset(flags) select distinct flags from dex.org where flags is not null;
alter table dex.org add column cid int2 references dex.org_class, add column fs int2 references dex.flagset,
  add column csch int2 references dex.id_scheme(sch), add column cog_pid6 text;
update dex.org o set cid=c.cid from dex.org_class c
  where (o.level,o.gov_status,o.gov_type) is not distinct from (c.level,c.gov_status,c.gov_type);
update dex.org o set fs=f.fs from dex.flagset f where f.flags=o.flags;
update dex.org o set csch=s.sch from dex.id_scheme s where s.scheme=o.code_scheme;
update dex.org o set cog_pid6=i.value from dex.org_ident i join dex.id_scheme s using(scheme) where s.scheme='cog_pid6' and i.nid=o.nid;
do $$ begin
  if exists (select 1 from dex.org where (cid is null) <> (coalesce(level,gov_status,gov_type) is null) or (fs is null) <> (flags is null)
             or (csch is null) <> (code_scheme is null)) then raise exception '0002: org lookups incomplete'; end if;
  if (select count(*) from dex.org_ident where scheme='cog_pid6') <> (select count(distinct nid) from dex.org_ident where scheme='cog_pid6') then
    raise exception '0002: an org has >1 cog_pid6'; end if;
end $$;
delete from dex.org_ident where scheme='cog_pid6';
drop index dex.org_code;                                          -- 2 MB, 9 scans; code lookups go through entity_id / org_area
alter table dex.org drop constraint org_check1, drop column level, drop column gov_status, drop column gov_type, drop column flags, drop column code_scheme,
  add constraint org_code_check check (code is null or csch is not null);
create unique index org_cog_pid6_key on dex.org(cog_pid6) where cog_pid6 is not null;
alter table dex.org alter column n_points drop not null, alter column n_points drop default,
                    alter column n_areas drop not null, alter column n_areas drop default;
update dex.org set n_points=nullif(n_points,0), n_areas=nullif(n_areas,0);

-- ---------------------------------------------------------------- org_ident / alias / relation / topic
alter table dex.org_ident add column sch int2;
update dex.org_ident i set sch=s.sch from dex.id_scheme s where s.scheme=i.scheme;
delete from dex.org_ident i using dex.org o where o.nid=i.nid and i.scheme='ipeds' and o.entity_id='ipeds:'||i.value;   -- derivable from entity_id
alter table dex.org_ident drop constraint org_ident_pkey, drop column scheme;
alter table dex.org_ident alter column sch set not null, add primary key (sch, value),
  add constraint org_ident_sch_fkey foreign key (sch) references dex.id_scheme(sch);

drop index dex.org_alias_trgm;                                   -- name search runs from the static pack (same as org.name)
alter table dex.org_alias drop constraint org_alias_kind_check, alter column kind drop default,
  alter column kind type dex.alias_kind using kind::dex.alias_kind, alter column kind set default 'alt',
  add column src int2 references dex.source(sid);
alter table dex.org_alias drop column source_id;                 -- 100% null in the load; src replaces it

alter table dex.org_relation add column src int2;
update dex.org_relation r set src=s.sid from dex.source s where s.source_id=r.source_id;
alter table dex.org_relation drop constraint org_relation_relation_check, drop constraint org_relation_method_check,
  alter column relation type dex.relation_t using relation::dex.relation_t,
  alter column method type dex.rel_method using method::dex.rel_method,
  drop column source_id, add constraint org_relation_src_fkey foreign key (src) references dex.source(sid);

-- ---------------------------------------------------------------- areas (shares as exact basis points)
alter table dex.org_area add column src int2, add column unit_in_org_bp int2, add column org_in_unit_bp int2;
update dex.org_area a set src=s.sid, unit_in_org_bp=(a.share_of_unit_in_org*10000)::int2, org_in_unit_bp=(a.share_of_org_in_unit*10000)::int2
  from dex.source s where s.source_id=a.source_id;
do $$ begin if exists (select 1 from dex.org_area where src is null or unit_in_org_bp::numeric/10000 is distinct from share_of_unit_in_org
                       or org_in_unit_bp::numeric/10000 is distinct from share_of_org_in_unit) then raise exception '0002: org_area not exact'; end if; end $$;
alter table dex.org_area drop constraint org_area_pkey, drop constraint org_area_role_check,
  alter column role type dex.area_role using role::dex.area_role,
  drop column source_id, drop column share_of_unit_in_org, drop column share_of_org_in_unit,
  alter column src set not null, add constraint org_area_src_fkey foreign key (src) references dex.source(sid),
  add constraint org_area_bp check (unit_in_org_bp between 0 and 10000 and org_in_unit_bp between 0 and 10000);
alter table dex.org_area add primary key (nid, unit_id, role);

-- ---------------------------------------------------------------- geo_unit
do $$ begin if exists (select 1 from dex.geo_unit u left join dex.admin1_fips f using(admin1) where u.state_fips is distinct from f.state_fips) then
  raise exception '0002: geo_unit.state_fips not derivable'; end if; end $$;
alter table dex.geo_unit drop column state_fips;
drop index dex.geo_unit_key;                                     -- (plan_id, unit_key) unique index serves plan lookups

-- ---------------------------------------------------------------- org_location (HQ / office points only)
alter table dex.org_location add column src int2;
update dex.org_location l set src=s.sid from dex.source s where s.source_id=l.source_id;
do $$ begin if exists (select 1 from dex.org_location l left join dex.admin1_fips f on f.state_fips=left(l.county_geoid,2)
                       where l.state_fips is distinct from f.state_fips or l.admin1 is distinct from f.admin1 or l.src is null) then
  raise exception '0002: org_location admin1/state_fips not derivable from county_geoid'; end if; end $$;
alter table dex.org_location drop constraint org_location_role_check,
  alter column role type dex.loc_role using role::dex.loc_role,
  drop column admin1, drop column state_fips, drop column source_id,
  alter column src set not null, add constraint org_location_src_fkey foreign key (src) references dex.source(sid);

-- ---------------------------------------------------------------- image
update dex.image set url=null where url = 'https://commons.wikimedia.org/wiki/Special:FilePath/'||replace(file,' ','_');
alter table dex.image drop constraint image_role_check, alter column role type dex.image_role using role::dex.image_role;

-- ---------------------------------------------------------------- index packing
-- Dex is a dated snapshot with rare in-place updates: pack b-tree leaves full (default 90). Takes effect on the next
-- REINDEX / VACUUM FULL (tools/compact.sql). Write-heavy tables can be set back to 90 later.
do $$ declare r record; begin
  for r in select i.oid::regclass as ix from pg_index x join pg_class i on i.oid=x.indexrelid join pg_am a on a.oid=i.relam
           where i.relnamespace='dex'::regnamespace and a.amname='btree' loop
    execute format('alter index %s set (fillfactor = 100)', r.ix); end loop; end $$;

-- ================================================================ views (same output as 0001)
create view dex.org_x as                                          -- internal convenience: 0001 column names
  select o.nid, o.entity_id, k.kind, o.name, o.name_local, o.brand_name, o.country, o.admin1, f.state_fips, o.parent_nid,
         c.level, c.gov_status, c.gov_type, o.wikidata_q, o.lei, o.iso_3166_2, sc.scheme as code_scheme, o.code, o.website,
         o.thumb_image_id, o.description, o.valid_from, o.valid_to, fl.flags,
         nullif(coalesce(o.meta,'{}'::jsonb) || jsonb_strip_nulls(jsonb_build_object('v3_origin',s.v3_origin,'label',o.label::text)),'{}'::jsonb) as meta,
         s.source_id, coalesce(o.n_points,0) as n_points, coalesce(o.n_areas,0)::int2 as n_areas, o.map_bbox, o.cog_pid6, o.kid, o.src, o.label
  from dex.org o join dex.kind k using(kid) join dex.source s on s.sid=o.src left join dex.admin1_fips f using(admin1)
  left join dex.org_class c using(cid) left join dex.flagset fl using(fs) left join dex.id_scheme sc on sc.sch=o.csch;

create view dex_api.v1_dataset as
  select dataset_version, built_at, sha256, phase, coverage_id, verified_lists from dex.dataset order by dataset_version desc limit 1;
create view dex_api.v1_country as
  select iso2::char(2), name, fh_status, fh_edition, in_coverage from dex.country;
create view dex_api.v1_node as
  select o.entity_id as node_id, o.country::char(2) as iso2,
         case when o.kind='nation' then 'country' when o.kind='branch' then 'branch' else 'institution' end as kind,
         o.meta->>'branch' as branch, o.name, o.name_local, p.entity_id as parent_id,
         (o.meta->>'sort')::int2 as sort, o.valid_from, o.valid_to,
         case when o.wikidata_q is not null then 'Q'||o.wikidata_q end as wikidata, o.source_id
  from dex.org_x o left join dex.org p on p.nid=o.parent_nid
  where o.kind in ('nation','branch','head_of_state','executive','chamber','court','independent_body');
create view dex_api.v1_org as
  select o.entity_id, o.kind, o.level, t.slug as category, p.entity_id as parent_entity_id, o.name,
         o.brand_name, o.country::char(2), o.state_fips::char(2),
         case when o.wikidata_q is not null then 'wikidata:Q'||o.wikidata_q end as wikidata,
         o.code_scheme, o.code,
         o.cog_pid6,
         o.iso_3166_2, o.gov_status, o.gov_type, o.valid_from, o.valid_to, o.flags, o.meta
  from dex.org_x o
  left join dex.org p on p.nid=o.parent_nid
  join dex.kind k on k.kid=o.kid
  left join dex.org_topic ot on ot.nid=o.nid and ot.is_primary
  left join dex.topic t on t.topic_id=coalesce(ot.topic_id,(select topic_id from dex.topic where slug=k.family||'/'||k.kind));
create view dex_api.v1_org_relation as
  select c.entity_id as child_entity_id, p.entity_id as parent_entity_id, r.relation::text as relation, r.valid_from, r.valid_to, s.source_id
  from dex.org_relation r join dex.org c on c.nid=r.child_nid join dex.org p on p.nid=r.parent_nid left join dex.source s on s.sid=r.src;
create view dex_api.v1_org_location as                            -- HQ/office points; store points: static pack (dex.static_pack)
  select l.location_key, o.entity_id, l.role::text as role, coalesce(l.name,o.name) as name, l.address,
         st_x(l.geom) as lon, st_y(l.geom) as lat, upper(l.country)::char(2) as country_code,
         null::text as geoid, l.county_geoid::text, f.state_fips::char(2),
         (select u.unit_key from dex.location_unit lu join dex.geo_unit u using(unit_id) join dex.geo_plan g using(plan_id)
           where lu.loc_id=l.loc_id and g.unit_type='ushouse' and g.is_current limit 1) as ushouse_geoid,
         l.retracted, l.retrieved_at
  from dex.org_location l join dex.org o using(nid) left join dex.admin1_fips f on f.state_fips=left(l.county_geoid,2);
create view dex_api.v1_org_geoid as
  select o.entity_id, u.unit_key as geoid, g.unit_type as unit_layer, a.role::text as relation,
         coalesce(g.legacy_slug,g.slug) as boundary_set,
         (a.unit_in_org_bp/10000.0)::numeric(5,4) as share_of_geoid_in_org, (a.org_in_unit_bp/10000.0)::numeric(5,4) as share_of_org_in_geoid,
         g.vintage_year::text as vintage
  from dex.org_area a join dex.org o using(nid) join dex.geo_unit u using(unit_id) join dex.geo_plan g using(plan_id)
  where g.country='us';
create view dex_api.v1_alias as
  select o.entity_id, a.alias, a.kind::text as scheme, a.lang from dex.org_alias a join dex.org o using(nid)
  union all
  select o.entity_id, i.value, s.scheme, null from dex.org_ident i join dex.id_scheme s using(sch) join dex.org o using(nid)
  union all select entity_id, substr(entity_id,7), 'ipeds', null from dex.org where entity_id like 'ipeds:%'
  union all select entity_id, 'Q'||wikidata_q, 'wikidata', null from dex.org where wikidata_q is not null
  union all select entity_id, iso_3166_2, 'iso3166_2', null from dex.org where iso_3166_2 is not null
  union all select entity_id, cog_pid6, 'cog_pid6', null from dex.org where cog_pid6 is not null
  union all select entity_id, code, code_scheme, null from dex.org_x where code is not null
  union all select entity_id, lei, 'lei', null from dex.org where lei is not null;
create view dex.image_x as
  select i.*, coalesce(i.url, 'https://commons.wikimedia.org/wiki/Special:FilePath/'||replace(i.file,' ','_')) as url_full from dex.image i;
create view dex_api.v1_image as
  select o.entity_id, i.role::text as role, coalesce(i.file,i.url_full) as file, i.license_id as license, i.attribution, i.source_url, i.sha256
  from dex.image_x i join dex.org o using(nid)
  where i.public and i.license_id is not null;
create view dex_api.v1_source as
  select source_id, title, publisher, url, retrieved_at, license_id as license from dex.source;

create view dex_web.v1_person as
  select p.person_id, p.name, p.given_name, p.family_name, p.country, p.website,
         i.url_full as thumbnail_url, i.license_id as thumbnail_license, i.attribution as thumbnail_attribution,
         case when p.wikidata_q is not null then 'wikidata:Q'||p.wikidata_q end as wikidata
  from dex.person p left join dex.image_x i on i.image_id=p.thumb_image_id and i.public;
create view dex_web.v1_person_role as
  select p.person_id, r.role_type, r.office, o.entity_id as org_entity_id, g.slug as plan, u.unit_key,
         r.state_fips, r.party, r.cycle, r.status, r.incumbent_challenge, r.valid_from, r.valid_to, r.source_id
  from dex.person_role r join dex.person p using(pid)
  left join dex.org o on o.nid=r.org_nid
  left join dex.geo_unit u on u.unit_id=r.unit_id left join dex.geo_plan g on g.plan_id=u.plan_id;
create view dex_web.v1_profile as
  select o.entity_id as id, 'org'::text as type, o.kind, o.name, o.country, o.website,
         i.url_full as thumbnail_url, o.n_points, o.n_areas, o.map_bbox::text as bbox
  from dex.org_x o left join dex.image_x i on i.image_id=o.thumb_image_id and i.public;
create view dex_web.v1_profile_areas as
  select o.entity_id as id, g.slug as plan, u.unit_key, u.name, a.role::text as role, u.bbox::text as bbox
  from dex.org_area a join dex.org o using(nid) join dex.geo_unit u using(unit_id) join dex.geo_plan g using(plan_id)
  union all
  select p.person_id, g.slug, u.unit_key, u.name, 'seat_district'::text, u.bbox::text
  from dex.person_role r join dex.person p using(pid) join dex.geo_unit u using(unit_id) join dex.geo_plan g using(plan_id);
create view dex_web.v1_profile_points as                         -- HQ/office points; store points: static pack
  select o.entity_id as id, l.location_key, l.role::text as role, coalesce(l.name,o.name) as name, l.address,
         round(st_x(l.geom)::numeric,5) as lon, round(st_y(l.geom)::numeric,5) as lat
  from dex.org_location l join dex.org o using(nid) where not l.retracted
  union all
  select p.person_id, 'p'||pl.ploc_id, pl.role, p.name, pl.address,
         round(st_x(pl.geom)::numeric,5), round(st_y(pl.geom)::numeric,5)
  from dex.person_location pl join dex.person p using(pid) where pl.geom is not null;
commit;
