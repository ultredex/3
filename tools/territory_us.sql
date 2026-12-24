-- US territories (G, 2026-10-29): orgs, units and points in PR, GU, VI, AS, MP and UM get country 'us'; the territory is kept
-- as the subdivision: admin1 'us-pr', 'us-gu', 'us-vi', 'us-as', 'us-mp', 'us-um' (ISO 3166-2:US; state FIPS 72/66/78/60/69/74 via
-- dex.admin1_fips or the state_fips column). dex.country keeps its territory rows (world map layer, sovereign_iso2 = 'us').
-- Idempotent; works on the 0001 and the slim (0002/0003) schema. Every org change is logged in dex.change (batch territory-us).
\set ON_ERROR_STOP 1
begin;
insert into dex.source(source_id,title,publisher,url,retrieved_at,notes)
values ('iso3166-2-us-2026-10-29','ISO 3166-2:US subdivision codes (outlying areas US-AS, US-GU, US-MP, US-PR, US-UM, US-VI)','ISO',
        'https://www.iso.org/obp/ui/#iso:code:3166:US','2026-10-29','Territories coded as country us + admin1 us-xx (decision by G, 2026-10-29)')
on conflict (source_id) do nothing;
create temp table usterr(iso2 char(2) primary key) on commit drop;
insert into usterr values ('pr'),('gu'),('vi'),('as'),('mp'),('um');
insert into dex.change(at,effective,subject,op,before,after,source_id,batch)
select now(), date '2026-10-29', o.entity_id, 'update', jsonb_build_object('country',o.country,'admin1',o.admin1),
       jsonb_build_object('country','us','admin1',case when o.admin1 like 'us-%' then o.admin1 else 'us-'||o.country end,
                          'source_url','https://www.iso.org/obp/ui/#iso:code:3166:US','type','territory_us','confidence','high'),
       'iso3166-2-us-2026-10-29','territory-us-20261029'
from dex.org o join usterr t on t.iso2=o.country;
update dex.org o set admin1 = case when o.admin1 like 'us-%' then o.admin1 else 'us-'||o.country end, country='us'
from usterr t where t.iso2=o.country;            -- e.g. subdivision:um-67 keeps 'um-67' in iso_3166_2 (and in its id)
update dex.geo_unit u set admin1 = coalesce(case when u.admin1 like 'us-%' then u.admin1 end,'us-'||u.country), country='us'
from usterr t where t.iso2=u.country;
update dex.org_location l set country='us' from usterr t where t.iso2=l.country;
select 'orgs still on a territory code', count(*) from dex.org where country in (select iso2 from usterr);
commit;
