-- Apply fixes/companies-20261029.tsv (high+medium only) to a LOCAL TEST DB for measurement. Never run on a source DB.
\set ON_ERROR_STOP 1
begin;
create temp table fx(id text, field text, old text, new text, source_url text, retrieved text, type text, confidence text, evidence text);
\copy fx from 'fixes/companies-20261029.tsv' with (format csv, delimiter E'\t', header true, quote E'\x01')
delete from fx where confidence not in ('high','medium');
create temp table m0 as select count(*) filter (where country='zz') zz, count(*) filter (where website is null) nosite,
  (select count(*) from dex.org_relation) rels from dex.org;
update dex.org o set country=f.new from fx f where f.field='country' and f.new<>'' and o.entity_id=f.id and o.country=f.old;
update dex.org o set website=nullif(coalesce(f.new,''),'') from fx f where f.field='website' and o.entity_id=f.id and coalesce(o.website,'')=coalesce(f.old,'');
update dex.org o set wikidata_q=substr(f.new,2)::int from fx f where f.field='wikidata_q' and o.entity_id=f.id
  and not exists (select 1 from dex.org x where x.wikidata_q=substr(f.new,2)::int);
insert into dex.org_relation(child_nid,parent_nid,relation,method)
  select c.nid,p.nid,'parent_org','sourced' from fx f join dex.org c on c.entity_id=f.id join dex.org p on p.entity_id=f.new where f.field='parent_entity_id'
  on conflict do nothing;
delete from dex.org_relation r using fx f, dex.org c, dex.org p
  where f.type='relation_transitive' and c.entity_id=f.id and p.entity_id=split_part(f.old,' -> ',2)
    and r.child_nid=c.nid and r.parent_nid=p.nid and r.relation::text=split_part(f.old,' -> ',1);
select 'zz' m, zz before, (select count(*) from dex.org where country='zz') after from m0
union all select 'website null', nosite, (select count(*) from dex.org where website is null) from m0
union all select 'org_relation rows', rels, (select count(*) from dex.org_relation) from m0;
select type, confidence, count(*) from fx group by 1,2 order by 1,2;
commit;
