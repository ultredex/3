-- Apply high + medium rows of fixes/companies-20261029.tsv to a LOCAL master DB (slim schema 0002 + 0003).
-- Every applied row is logged in dex.change (at = applied_at, after.source_url, source_id, batch fixes-20261029).
-- A row is applied only if the DB still holds the 'old' value; anything else is counted as skipped.
\set ON_ERROR_STOP 1
begin;
insert into dex.source(source_id,title,publisher,url,retrieved_at,notes) values
 ('wikidata-verify-2026-10-29','Wikidata SPARQL (P17, P159, P625, P749, P127, P856, P1278, P131)','Wikimedia Foundation','https://query.wikidata.org/','2026-10-29','Per-item URL in dex.change.after.source_url; GLEIF LEI records used as corroboration'),
 ('ipeds-hd2024-2026-10-29','IPEDS Institutional Characteristics HD2024','NCES, US Dept of Education','https://nces.ed.gov/ipeds/datacenter/data/HD2024.zip','2026-10-29',null),
 ('ipeds-hd2023-2026-10-29','IPEDS Institutional Characteristics HD2023','NCES, US Dept of Education','https://nces.ed.gov/ipeds/datacenter/data/HD2023.zip','2026-10-29',null),
 ('webcheck-2026-10-29','Website liveness check (HEAD, then GET)','Ultredex','https://github.com/ultredex','2026-10-29','Checked URL in dex.change.after.source_url')
on conflict (source_id) do nothing;

create temp table fx(id text, field text, old text, new text, source_url text, retrieved text, type text, confidence text, evidence text);
\copy fx from 'fixes/companies-20261029.tsv' with (format csv, delimiter E'\t', header true, quote E'\x01')
delete from fx where confidence not in ('high','medium') or field in ('kind','merge_candidate','meta.website');
update fx set old=coalesce(old,''), new=coalesce(new,'');
alter table fx add column n serial, add column nid int, add column src_id text, add column applied bool not null default false;
update fx set nid=o.nid from dex.org o where o.entity_id=fx.id;
update fx set src_id = case when source_url like 'https://nces.ed.gov/%HD2024%' then 'ipeds-hd2024-2026-10-29'
                            when source_url like 'https://nces.ed.gov/%HD2023%' then 'ipeds-hd2023-2026-10-29'
                            when source_url like 'https://www.wikidata.org/%' then 'wikidata-verify-2026-10-29'
                            else 'webcheck-2026-10-29' end;

-- country / admin1 / website / wikidata_q (guarded by the old value)
with u as (update dex.org o set country=f.new from fx f where f.field='country' and f.new<>'' and o.nid=f.nid and o.country=f.old returning f.n)
update fx set applied=true from u where u.n=fx.n;
with u as (update dex.org o set admin1=f.new from fx f where f.field='admin1' and o.nid=f.nid and coalesce(o.admin1,'')=f.old returning f.n)
update fx set applied=true from u where u.n=fx.n;
with u as (update dex.org o set website=nullif(f.new,'') from fx f where f.field='website' and o.nid=f.nid and coalesce(o.website,'')=f.old returning f.n)
update fx set applied=true from u where u.n=fx.n;
with u as (update dex.org o set wikidata_q=substr(f.new,2)::int from fx f where f.field='wikidata_q' and o.nid=f.nid and o.wikidata_q=substr(f.old,2)::int
             and not exists (select 1 from dex.org x where x.wikidata_q=substr(f.new,2)::int) returning f.n)
update fx set applied=true from u where u.n=fx.n;

-- parents: add the Wikidata parent edge (relation-only, like the other companies-bot parents)
with u as (insert into dex.org_relation(child_nid,parent_nid,relation,method,src)
  select f.nid, p.nid, 'parent_org', 'sourced', (select sid from dex.source where source_id=f.src_id)
  from fx f join dex.org p on p.entity_id=f.new where f.field='parent_entity_id'
    and not exists (select 1 from dex.org_relation r where r.child_nid=f.nid and r.parent_nid=p.nid)
  on conflict do nothing returning child_nid, parent_nid)
update fx set applied=true from u, dex.org p where fx.field='parent_entity_id' and fx.nid=u.child_nid and p.nid=u.parent_nid and p.entity_id=fx.new;

-- transitive parent edges: remove (the full row is kept in dex.change.before)
create temp table rel_del as
  select f.n, r.*, p.entity_id as parent_entity_id from fx f join dex.org p on p.entity_id=split_part(f.old,' -> ',2)
  join dex.org_relation r on r.child_nid=f.nid and r.parent_nid=p.nid and r.relation::text=split_part(f.old,' -> ',1)
  where f.type='relation_transitive';
delete from dex.org_relation r using rel_del d where r.child_nid=d.child_nid and r.parent_nid=d.parent_nid and r.relation=d.relation;
update fx set applied=true from rel_del d where d.n=fx.n;

-- HQ point from Wikidata P159 (+ P625 of that place)
with u as (insert into dex.org_location(location_key,nid,role,address,geom,country,retrieved_at,retracted,src)
  select 'wikidata-p159:'||split_part(f.source_url,'/wiki/',2), f.nid, 'hq_in', split_part(f.new,'|',2)||coalesce(', '||(select c.name from dex.country c where c.iso2=split_part(f.new,'|',3)),''),
         st_setsrid(st_makepoint(split_part(split_part(f.new,'|',1),' ',1)::float8, split_part(split_part(f.new,'|',1),' ',2)::float8),4326),
         split_part(f.new,'|',3), date '2026-10-29', false, (select sid from dex.source where source_id=f.src_id)
  from fx f where f.field='hq_in' and not exists (select 1 from dex.org_location l where l.nid=f.nid and l.role='hq_in')
  returning nid)
update fx set applied=true from u where fx.field='hq_in' and fx.nid=u.nid;

-- ledger
insert into dex.change(at,effective,subject,op,before,after,source_id,batch)
select now(), f.retrieved::date, f.id,
       case when f.type='relation_transitive' then 'retract' when f.field='parent_entity_id' then 'reparent' when f.field='hq_in' then 'insert' else 'update' end,
       case when f.type='relation_transitive' then (select to_jsonb(d) - 'n' from rel_del d where d.n=f.n) else jsonb_build_object(f.field, nullif(f.old,'')) end,
       jsonb_build_object(f.field, nullif(f.new,''), 'source_url', f.source_url, 'type', f.type, 'confidence', f.confidence),  -- evidence text stays in the fixes TSV
       f.src_id, 'fixes-20261029'
from fx f where f.applied order by f.n;

select type, confidence, count(*) filter (where applied) applied, count(*) filter (where not applied) skipped from fx group by 1,2 order by 1,2;
create temp table fx_skipped as select id, field, old, new, type from fx where not applied;
\copy fx_skipped to 'fixes/skipped-main-20261029.tsv.new' with (format csv, delimiter E'\t', header true)
commit;
