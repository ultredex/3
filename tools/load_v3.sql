-- Load the frozen v3 Dex+Geo tables (staged in schema v3import from the 2026-10-20 dump) into dex.*
-- Local test only. Run after migrations/0001_init.sql on an empty dex schema.
\set ON_ERROR_STOP 1
begin;

-- ---------- provenance
insert into dex.source(source_id,title,publisher,url,retrieved_at,notes) values
 ('v3-neon-2026-10-20','Ultrevote v3 Neon production dump (Dex+Geo tables)','Ultrevote v3 (Account A)',null,'2026-10-20','frozen v3 lists; imported locally for the Ultredex load test'),
 ('iso-codes','ISO 3166-1/-3 code lists (Debian iso-codes package)','Debian iso-codes','https://salsa.debian.org/iso-codes-team/iso-codes',current_date,'LGPL-2.1 package; codes are ISO 3166');
insert into dex.source(source_id,title,publisher,url,retrieved_at,notes)
  select source_id,title,publisher,url,retrieved_at::date, nullif(concat_ws('; ',license,notes),'') from v3import.source;
insert into dex.source(source_id,title,publisher,notes)
  select distinct 'v3set:'||s, 'v3 source_set '||s, 'Ultrevote v3', 'members in v3 usd.source_set_member (not imported)'
  from (select source_set s from v3import.entity union select source_set from v3import.entity_relation
        union select source_set from v3import.entity_geoid union select source_set from v3import.entity_image) x where s is not null;

-- ---------- licences (Commons free text -> normalised id)
create temp table lic_map as
select raw, case
  when raw in ('fair-use') then 'fair-use'
  when raw = 'unknown' then 'unknown'
  when raw ilike 'Public domain%' or raw='LicenseRef-PublicDomain' then 'pd'
  when raw ilike 'CC0%' then 'cc0-1.0'
  when raw ~* '^CC[- ]BY-SA[- ]([0-9.]+)' then 'cc-by-sa-'||substring(raw from '(?i)^CC[- ]BY-SA[- ]([0-9.]+)')
  when raw ~* '^CC[- ]BY[- ]([0-9.]+)' then 'cc-by-'||substring(raw from '(?i)^CC[- ]BY[- ]([0-9.]+)')
  when raw ilike 'GFDL%' or raw='LicenseRef-GFDL' then 'gfdl'
  when raw like 'LicenseRef-%' then lower(substr(raw,12))
  else 'other' end as license_id
from (select distinct license raw from v3import.entity_image) x;
insert into dex.license(license_id,name,commercial_ok,attribution_required,share_alike)
select distinct license_id, license_id, license_id not in ('fair-use','unknown','other'),
       license_id ~ '^cc-by' or license_id in ('attribution','gfdl','fal','ogl-om-1.0'),
       license_id ~ '-sa-' or license_id in ('gfdl','fal','gpl') from lic_map;

-- ---------- countries
create temp table seed_country(iso2 text, iso3 text, name text, historic bool);
\copy seed_country from 'seed/country.csv' csv header
insert into dex.country(iso2,iso3,name,historic) select iso2,iso3,name,historic from seed_country;
insert into dex.country(iso2,name) select 'xk', coalesce((select name from v3import.entity where entity_id='nation:xk'),'Kosovo') where not exists (select 1 from dex.country where iso2='xk');
insert into dex.country(iso2,name) values ('zz','Unknown (country not yet sourced)');
update dex.country c set sovereign_iso2 = substr(e.parent_id,8,2)
  from v3import.entity e where e.kind='territory' and e.entity_id ~ '^territory:[a-z]{2}$' and substr(e.entity_id,11,2)=c.iso2 and e.parent_id like 'nation:%';
update dex.country set sovereign_iso2='us' where iso2 in ('as','gu','mp','pr','vi','um');
update dex.country c set wikidata_q = substring(e.wikidata from 'Q([0-9]+)')::int
  from v3import.entity e where e.kind='nation' and substr(e.entity_id,8,2)=c.iso2 and e.wikidata is not null;

-- ---------- id schemes / kinds / unit types
insert into dex.id_scheme(scheme,label,pattern,url_template) values
 ('wikidata','Wikidata item','^Q[0-9]+$','https://www.wikidata.org/wiki/{v}'),
 ('lei','GLEIF Legal Entity Identifier','^[0-9A-Z]{20}$','https://search.gleif.org/#/record/{v}'),
 ('iso3166_1','ISO 3166-1 alpha-2','^[a-z]{2}$',null),
 ('iso3166_2','ISO 3166-2 subdivision','^[a-z]{2}-[a-z0-9]{1,3}$',null),
 ('census_geoid','US Census GEOID (layer:geoid)',null,null),
 ('cog_pid6','US Census of Governments PID6',null,null),
 ('nces_leaid','NCES LEA id','^[0-9]{7}$',null),
 ('ipeds','IPEDS UNITID','^[0-9]{6}$',null),
 ('ein','US EIN',null,null), ('cik','SEC CIK',null,null),
 ('opencorporates','OpenCorporates jurisdiction/number',null,null),
 ('fec_cand','FEC candidate id','^[HSP][0-9A-Z]{8}$','https://www.fec.gov/data/candidate/{v}/'),
 ('fec_cmte','FEC committee id','^C[0-9]{8}$',null),
 ('bioguide','Congress Bioguide id','^[A-Z][0-9]{6}$','https://bioguide.congress.gov/search/bio/{v}'),
 ('ocd_division','Open Civic Data division id',null,null),
 ('ocd_person','Open Civic Data person id',null,null),
 ('geonames','GeoNames id',null,null), ('osm','OpenStreetMap relation',null,null);
insert into dex.id_scheme(scheme,label) select distinct code_scheme, code_scheme||' (from v3)' from v3import.entity where code_scheme is not null on conflict do nothing;

insert into dex.kind(kind,family,label,id_prefix) values
 ('nation','government','Country','nation:'),('territory','government','Territory','territory:'),('province','government','Province','province:'),
 ('state','government','State','state:'),('county','government','County','county:'),('municipality','government','Municipality','muni:place: / municipality:'),
 ('township','government','Township / town','town:cousub:'),('subdivision','government','Subdivision (ISO 3166-2)','subdivision:'),
 ('submunicipal','government','Sub-municipal unit','submunicipal:'),('intermunicipal','government','Inter-municipal body','intermunicipal:'),
 ('local_authority','government','Local authority','local_authority:'),('regional_authority','government','Regional authority','regional_authority:'),
 ('parish','government','Parish','parish:'),('special_district','government','Special district','special_district:'),
 ('indigenous_government','government','Indigenous government',null),('government_other','government','Other government',null),
 ('chamber','government','Legislative chamber','chamber:'),('dc_council','government','DC Council','chamber:'),('court','government','Court','court:'),
 ('branch','government','Branch of government (Phase 1)',null),('head_of_state','government','Head of state (Phase 1)',null),
 ('executive','government','Head of government and cabinet (Phase 1)',null),('independent_body','government','Independent top body (Phase 1)',null),
 ('agency','government','Government agency',null),
 ('school_unified','institution','Unified school district','school:'),('school_elementary','institution','Elementary school district','school:'),
 ('school_secondary','institution','Secondary school district','school:'),('institution','institution','Institution','wikidata: / usd: / ipeds:'),
 ('company','company','Company','wikidata: / usd: / lei:'),('brand','company','Brand','wikidata: / usd:'),
 ('nonprofit','institution','Nonprofit','wikidata: / usd: / ipeds:'),('fund','company','Fund','wikidata: / usd:'),
 ('organization','other','Organization','wikidata: / usd:'),('other','other','Other',null);

insert into dex.geo_unit_type(unit_type,category,label)
  select unit_type, category, label from v3import.unit_type_def;
insert into dex.geo_unit_type(unit_type,category,label) values
 ('place','admin','Census place'),('cousub','admin','County subdivision'),('service_area','service','Service area'),
 ('admin1','admin','First-level admin area (non-US)'),('admin2','admin','Second-level admin area (non-US)'),('admin3','admin','Third-level admin area (non-US)')
 on conflict do nothing;

-- ---------- geo plans (only plans that hold units) + units
create temp table plan_map(bs_id bigint, slug text, unit_type text, vintage int, congress int, legacy text);
insert into plan_map
select b.id, case when b.unit_type='ushouse' then 'us-cd-'||case when b.slug='v2-2024' then '119' else substring(b.slug from 'cd([0-9]+)') end
                  else 'us-'||replace(b.unit_type,'_','-')||'-'||b.vintage_year end,
       b.unit_type, b.vintage_year,
       case when b.unit_type='ushouse' then case when b.slug='v2-2024' then 119 else substring(b.slug from 'cd([0-9]+)')::int end end,
       b.slug
from v3import.boundary_set b where exists (select 1 from v3import.unit u where u.boundary_set_id=b.id);
insert into dex.geo_plan(slug,unit_type,country,vintage_year,congress,is_current,legacy_slug,source_id,valid_from,valid_to)
select m.slug, m.unit_type, b.country, m.vintage, m.congress, b.is_current, m.legacy, 'v3-neon-2026-10-20', b.valid_from, b.valid_to
from plan_map m join v3import.boundary_set b on b.id=m.bs_id;
-- stub plans for layers linked from entity_geoid but with no v3 unit rows (polygons live in v3 git branches)
insert into dex.geo_plan(slug,unit_type,country,vintage_year,is_current,legacy_slug,source_id) values
 ('us-place-2024','place','us',2024,true,'v2-2024','v3-neon-2026-10-20'),
 ('us-cousub-2024','cousub','us',2024,true,'v2-2024','v3-neon-2026-10-20');

create temp table fips_abbr as select state_fips, lower(state_abbr) abbr from v3import.unit where unit_type='state'
  union all values ('60','as'),('66','gu'),('69','mp'),('72','pr'),('74','um'),('78','vi');
create temp table terr_iso(state_fips text, iso2 text);
insert into terr_iso values ('60','as'),('66','gu'),('69','mp'),('72','pr'),('74','um'),('78','vi');

insert into dex.geo_unit(unit_id,plan_id,unit_key,name,country,admin1,state_fips,area_m2,label_pt,bbox,has_geom)
overriding system value
select u.id, p.plan_id, u.unit_key, coalesce(u.display_name,u.name), coalesce(t.iso2, lower(u.country)),
       'us-'||f.abbr, u.state_fips, u.area_m2, coalesce(u.label_point,u.centroid), u.bbox,
       exists(select 1 from v3import.unit_geom g where g.unit_id=u.id)
from v3import.unit u join plan_map m on m.bs_id=u.boundary_set_id join dex.geo_plan p on p.slug=m.slug
left join fips_abbr f on f.state_fips=u.state_fips left join terr_iso t on t.state_fips=u.state_fips;
update dex.geo_unit c set parent_unit_id = u.parent_unit_id::int from v3import.unit u where u.id=c.unit_id and u.parent_unit_id is not null;
select setval(pg_get_serial_sequence('dex.geo_unit','unit_id'), (select max(unit_id) from dex.geo_unit));

insert into dex.geo_geom(unit_id,lod,geom) select unit_id::int, lod, geom from v3import.unit_geom;

-- ---------- orgs
create temp table hq_country as
  select entity_nid nid, min(lower(country_code)) c from v3import.entity_location where role='hq_in' and country_code is not null group by 1;
insert into dex.org(nid,entity_id,kind,name,brand_name,country,admin1,state_fips,level,gov_status,gov_type,
                    wikidata_q,iso_3166_2,code_scheme,code,website,description,valid_from,valid_to,flags,meta,source_id)
overriding system value
select e.nid, e.entity_id, e.kind, e.name, e.brand_name is not null,
  coalesce(t.iso2, e.country::text,
    case when e.kind='nation' then substr(e.entity_id,8,2)
         when e.entity_id ~ '^territory:[a-z]{2}$' then substr(e.entity_id,11,2)
         when e.entity_id ~ '^(territory|province):ca-' then 'ca'
         when e.entity_id ~ '^subdivision:[a-z]{2}-' then substr(e.entity_id,13,2)
         when e.state_fips is not null or e.entity_id in ('us-house','us-senate') then 'us'
         else h.c end, 'zz'),
  coalesce(lower(e.iso_3166_2), 'us-'||f.abbr),
  e.state_fips, e.level, e.gov_status, e.type,
  coalesce(substring(e.wikidata from 'Q([0-9]+)'), substring(e.entity_id from '^wikidata:Q([0-9]+)$'))::int,
  lower(e.iso_3166_2), e.code_scheme, e.code,
  case when e.meta->>'website' ~* '^https?://' then e.meta->>'website' end,
  e.meta->>'description',
  e.valid_from, e.valid_to, e.flags,
  nullif(jsonb_strip_nulls((e.meta - 'description' - (case when e.meta->>'website' ~* '^https?://' then 'website' else '' end))
     || jsonb_build_object('v3_origin',e.origin,'label',e.label,'legal_form',e.legal_form,'legal_form_code',e.legal_form_code,
          'brand_name_text',e.brand_name,'external_id',e.external_id,'constituent_qid',e.constituent_qid,
          'inception',e.inception,'inception_precision',e.inception_precision,'country_inferred', case when e.country is null and t.iso2 is null and e.state_fips is null and h.c is not null then 'hq_location' end)),'{}'::jsonb),
  case when e.source_set is not null then 'v3set:'||e.source_set else 'v3-neon-2026-10-20' end
from v3import.entity e
left join fips_abbr f on f.state_fips=e.state_fips
left join terr_iso t on t.state_fips=e.state_fips
left join hq_country h on h.nid=e.nid and e.kind in ('company','brand','nonprofit','organization','fund');
update dex.org o set parent_nid=p.nid from v3import.entity e join dex.org p on p.entity_id=e.parent_id where e.entity_id=o.entity_id;
select setval(pg_get_serial_sequence('dex.org','nid'), (select max(nid) from dex.org));

-- external ids
insert into dex.org_ident(scheme,value,nid) select 'cog_pid6',cog_pid6,nid from v3import.entity where cog_pid6 is not null on conflict do nothing;
insert into dex.org_ident(scheme,value,nid) select 'ipeds',a.alias,e.nid from v3import.entity_alias a join v3import.entity e using(entity_id) where a.scheme='ipeds' on conflict do nothing;
insert into dex.org_ident(scheme,value,nid) select 'ipeds',substr(entity_id,7),nid from v3import.entity where entity_id ~ '^ipeds:' on conflict do nothing;
insert into dex.org_alias(nid,alias,kind,source_id)
  select e.nid, a.alias, a.kind, a.source_id from v3import.entity_alias a join v3import.entity e using(entity_id)
  where a.kind <> 'external_id' on conflict do nothing;

insert into dex.org_relation(child_nid,parent_nid,relation,valid_from,valid_to,method,source_id)
  select child_nid, parent_nid, relation, valid_from, valid_to, method,
         coalesce(source_id, case when source_set is not null then 'v3set:'||source_set end, 'v3-neon-2026-10-20')
  from v3import.entity_relation;

-- ---------- points
insert into dex.org_location(loc_id,location_key,nid,role,name,address,geom,country,admin1,county_geoid,state_fips,valid_from,valid_to,retrieved_at,retracted,source_id)
overriding system value
select l.location_id, coalesce(l.location_key,'v3loc:'||l.location_id), coalesce(l.sub_entity_nid,l.entity_nid), l.role,
       case when l.name is distinct from coalesce(se.name,e.name) then l.name end, l.address, l.geom,
       coalesce(lower(l.country_code), o.country), 
       case when lower(l.country_code)='us' or l.geoid is not null then 'us-'||f.abbr end,
       coalesce(l.geoid, cu.unit_key), coalesce(su.unit_key, substr(l.geoid,1,2)),
       l.valid_from, l.valid_to, l.retrieved_at::date, l.retracted, 'v3-neon-2026-10-20'
from v3import.entity_location l
join v3import.entity e on e.nid=l.entity_nid
left join v3import.entity se on se.nid=l.sub_entity_nid
join dex.org o on o.nid=l.entity_nid
left join v3import.entity_location_unit lcu on lcu.location_id=l.location_id and lcu.unit_type='county'
left join v3import.unit cu on cu.id=lcu.unit_id
left join v3import.entity_location_unit lsu on lsu.location_id=l.location_id and lsu.unit_type='state'
left join v3import.unit su on su.id=lsu.unit_id
left join fips_abbr f on f.state_fips=coalesce(su.unit_key, substr(l.geoid,1,2));
select setval(pg_get_serial_sequence('dex.org_location','loc_id'), (select max(loc_id) from dex.org_location));
insert into dex.location_unit(loc_id,unit_id) select location_id, unit_id from v3import.entity_location_unit where unit_type='ushouse';

-- ---------- areas (entity_geoid -> org_area); stub units for place/cousub/old county/territory states
create temp table eg as
select g.*, e.nid, e.name ename, e.state_fips efips,
  case g.unit_layer when 'unsd' then 'school_unified' when 'elsd' then 'school_elementary' when 'scsd' then 'school_secondary' else g.unit_layer end ut
from v3import.entity_geoid g join v3import.entity e using(entity_id);
insert into dex.geo_plan(slug,unit_type,country,vintage_year,is_current,legacy_slug,source_id)
  select distinct 'us-'||ut||'-'||vintage, ut, 'us', vintage, false, boundary_set, 'v3-neon-2026-10-20' from eg
  where not exists (select 1 from dex.geo_plan p where p.slug='us-'||replace(eg.ut,'_','-')||'-'||eg.vintage) and ut not in ('place','cousub');
create temp table eg_plan as
  select distinct ut, vintage, p.plan_id from eg join dex.geo_plan p
    on p.slug = case when ut in ('place','cousub') then 'us-'||ut||'-2024' else 'us-'||replace(ut,'_','-')||'-'||vintage end
    or p.slug = 'us-'||ut||'-'||vintage;
insert into dex.geo_unit(plan_id,unit_key,name,country,admin1,state_fips,has_geom)
  select distinct on (ep.plan_id, eg.geoid) ep.plan_id, eg.geoid,
         case when eg.relation in ('primary','federal_district_city') then eg.ename else eg.ut||' '||eg.geoid end,
         coalesce(t.iso2,'us'), 'us-'||f.abbr, substr(eg.geoid,1,2), false
  from eg join eg_plan ep using(ut,vintage)
  left join fips_abbr f on f.state_fips=substr(eg.geoid,1,2) left join terr_iso t on t.state_fips=substr(eg.geoid,1,2)
  where not exists (select 1 from dex.geo_unit u where u.plan_id=ep.plan_id and u.unit_key=eg.geoid)
  order by ep.plan_id, eg.geoid, (eg.relation='primary') desc;
insert into dex.org_area(nid,unit_id,role,share_of_unit_in_org,share_of_org_in_unit,source_id)
  select eg.nid, u.unit_id, eg.relation, eg.share_of_geoid_in_entity, eg.share_of_entity_in_geoid,
         case when eg.source_set is not null then 'v3set:'||eg.source_set else 'v3-neon-2026-10-20' end
  from eg join eg_plan ep using(ut,vintage) join dex.geo_unit u on u.plan_id=ep.plan_id and u.unit_key=eg.geoid
  on conflict do nothing;

-- ---------- images
insert into dex.image(nid,role,url,file,license_id,license_raw,attribution,source_url,sha256,public,is_trademark,retrieved_at)
select e.nid, i.role,
       coalesce(i.file_url, i.served_path, case when i.file is not null then 'https://commons.wikimedia.org/wiki/Special:FilePath/'||replace(i.file,' ','_') end),
       i.file, m.license_id, i.license, i.attribution, i.source_url, i.sha256, i.public and not i.fair_use,
       i.is_trademark or i.license ilike '%trademarked%', i.retrieved_at::date
from v3import.entity_image i join v3import.entity e using(entity_id) join lic_map m on m.raw=i.license;
update dex.org o set thumb_image_id = x.image_id from (
  select distinct on (i.nid) i.nid, i.image_id from dex.image i join v3import.entity e on e.nid=i.nid
  left join v3import.entity_image vi on vi.entity_id=e.entity_id and vi.role=i.role
  where i.public order by i.nid, coalesce(vi.icon,false) desc, array_position(array['logo','seal','flag','icon'], i.role)) x
where x.nid=o.nid;

-- ---------- topics (structure only, from kind families + v3 instance_of; tags by rule)
insert into dex.topic(slug,label,sort) values ('government','Government',1),('institution','Institutions',2),('company','Companies',3),('other','Other',9);
insert into dex.topic(slug,parent_id,label)
  select k.family||'/'||k.kind, t.topic_id, k.label from dex.kind k join dex.topic t on t.slug=k.family;
insert into dex.topic(slug,parent_id,label)
  select distinct 'company/'||(meta->>'instance_of'), (select topic_id from dex.topic where slug='company'), initcap(replace(meta->>'instance_of','_',' '))
  from dex.org where kind in ('company','brand') and meta ? 'instance_of' and jsonb_typeof(meta->'instance_of')='string'
  on conflict do nothing;
insert into dex.org_topic(nid,topic_id,is_primary,method)
  select o.nid, t.topic_id, false, 'v3_instance_of' from dex.org o join dex.topic t on t.slug='company/'||(o.meta->>'instance_of')
  where jsonb_typeof(o.meta->'instance_of')='string' on conflict do nothing;

-- ---------- US territories (G, 2026-10-29): PR, GU, VI, AS, MP, UM are coded country 'us'; the territory stays as the
-- subdivision, admin1 'us-pr' etc. (ISO 3166-2:US; state FIPS via state_fips / dex.admin1_fips). dex.country keeps the
-- territory rows (seed/country.csv, sovereign_iso2='us') for the world map and roll-ups. UM subdivisions keep 'um-NN' in iso_3166_2.
-- Same rule as tools/territory_us.sql (which also logs it in dex.change when applied to an already built DB).
update dex.org set admin1 = case when admin1 like 'us-%' then admin1 else 'us-'||country end, country='us'
 where country in ('pr','gu','vi','as','mp','um');
update dex.geo_unit set admin1 = case when admin1 like 'us-%' then admin1 else 'us-'||country end, country='us'
 where country in ('pr','gu','vi','as','mp','um');
update dex.org_location set admin1 = case when admin1 like 'us-%' then admin1 else 'us-'||country end, country='us'
 where country in ('pr','gu','vi','as','mp','um');

-- ---------- dataset row (local test only)
insert into dex.dataset(dataset_version,phase,coverage_id,verified_lists) values (0,0,'local-load-test','{}');
commit;
