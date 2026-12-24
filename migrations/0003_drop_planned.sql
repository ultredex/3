-- 0003: drop always-empty planned columns (G, 2026-10-29). They come back (as in 0001) when we start filling them.
--   dex.org.lei, dex.org.name_local
--   dex.org_location.precision, valid_from, valid_to
--   dex.org_relation.valid_from, valid_to      (unique key becomes (parent_nid, child_nid, relation))
--   dex.geo_plan.valid_from, valid_to
-- Kept: dex.org.valid_from/valid_to (1,142 / 4,460 rows filled) and the empty person* tables (planned feature, not columns).
-- Public views keep the same columns, emitting typed NULLs, so API output is unchanged.
begin;
set constraints all immediate;
do $$ declare n bigint; begin
  select (select count(*) from dex.org where lei is not null or name_local is not null)
       + (select count(*) from dex.org_location where precision is not null or valid_from is not null or valid_to is not null)
       + (select count(*) from dex.org_relation where valid_from is not null or valid_to is not null)
       + (select count(*) from dex.geo_plan where valid_from is not null or valid_to is not null) into n;
  if n > 0 then raise exception '0003: % rows have data in a column to be dropped; aborting', n; end if;
  if exists (select 1 from dex.org_relation group by parent_nid, child_nid, relation having count(*) > 1)
    then raise exception '0003: duplicate (parent, child, relation) rows; aborting'; end if;
end $$;

drop schema dex_api cascade; drop schema dex_web cascade;
drop view dex.org_x;
create schema dex_api; create schema dex_web;

alter table dex.org drop column lei, drop column name_local;
alter table dex.org_location drop column precision, drop column valid_from, drop column valid_to;
alter table dex.org_relation drop column valid_from, drop column valid_to;
alter table dex.org_relation add constraint org_relation_key unique (parent_nid, child_nid, relation) with (fillfactor = 100);
alter table dex.geo_plan drop column valid_from, drop column valid_to;

-- ================================================================ views (same output as 0002)
create view dex.org_x as                                          -- internal convenience: 0001 column names
  select o.nid, o.entity_id, k.kind, o.name, null::text as name_local, o.brand_name, o.country, o.admin1, f.state_fips, o.parent_nid,
         c.level, c.gov_status, c.gov_type, o.wikidata_q, null::char(20) as lei, o.iso_3166_2, sc.scheme as code_scheme, o.code, o.website,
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
  select c.entity_id as child_entity_id, p.entity_id as parent_entity_id, r.relation::text as relation, null::date as valid_from, null::date as valid_to, s.source_id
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
  union all select entity_id, code, code_scheme, null from dex.org_x where code is not null;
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
