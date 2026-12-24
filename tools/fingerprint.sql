-- Row count + md5 of every contract view's full output (order-independent). Used to prove 0002 is lossless.
\pset footer off
select 'dex_api.v1_dataset' v, count(*), md5(string_agg(t::text, E'\n' order by t::text)) from (select dataset_version, phase, coverage_id, verified_lists, sha256 from dex_api.v1_dataset) t
union all select 'dex_api.v1_country', count(*), md5(string_agg(t::text, E'\n' order by t::text)) from dex_api.v1_country t
union all select 'dex_api.v1_node', count(*), md5(string_agg(t::text, E'\n' order by t::text)) from dex_api.v1_node t
union all select 'dex_api.v1_org', count(*), md5(string_agg(t::text, E'\n' order by t::text)) from dex_api.v1_org t
union all select 'dex_api.v1_org_relation', count(*), md5(string_agg(t::text, E'\n' order by t::text)) from dex_api.v1_org_relation t
union all select 'dex_api.v1_org_location(non-store)', count(*), md5(string_agg(t::text, E'\n' order by t::text)) from dex_api.v1_org_location t where role<>'establishment_at'
union all select 'dex_api.v1_org_geoid', count(*), md5(string_agg(t::text, E'\n' order by t::text)) from dex_api.v1_org_geoid t
union all select 'dex_api.v1_alias', count(*), md5(string_agg(t::text, E'\n' order by t::text)) from dex_api.v1_alias t
union all select 'dex_api.v1_image', count(*), md5(string_agg(t::text, E'\n' order by t::text)) from dex_api.v1_image t
union all select 'dex_api.v1_source', count(*), md5(string_agg(t::text, E'\n' order by t::text)) from dex_api.v1_source t
union all select 'dex_web.v1_person', count(*), md5(string_agg(t::text, E'\n' order by t::text)) from dex_web.v1_person t
union all select 'dex_web.v1_person_role', count(*), md5(string_agg(t::text, E'\n' order by t::text)) from dex_web.v1_person_role t
union all select 'dex_web.v1_profile', count(*), md5(string_agg(t::text, E'\n' order by t::text)) from dex_web.v1_profile t
union all select 'dex_web.v1_profile_areas', count(*), md5(string_agg(t::text, E'\n' order by t::text)) from dex_web.v1_profile_areas t
union all select 'dex_web.v1_profile_points(non-store)', count(*), md5(string_agg(t::text, E'\n' order by t::text)) from dex_web.v1_profile_points t where role<>'establishment_at'
union all select 'dex.org_topic', count(*), md5(string_agg(t::text, E'\n' order by t::text)) from (select o.entity_id, tp.slug, ot.is_primary, ot.method from dex.org_topic ot join dex.org o using(nid) join dex.topic tp using(topic_id)) t
union all select 'dex.org(core)', count(*), md5(string_agg(t::text, E'\n' order by t::text)) from (select nid, entity_id, name, name_local, brand_name, country, admin1, parent_nid, level, gov_status, gov_type, wikidata_q, lei, iso_3166_2, code_scheme, code, website, thumb_image_id, description, valid_from, valid_to, flags, n_points, n_areas, map_bbox::text from :orgrel) t
union all select 'dex.geo_unit(core)', count(*), md5(string_agg(t::text, E'\n' order by t::text)) from (select unit_id, plan_id, unit_key, name, country, admin1, parent_unit_id, area_m2, st_asewkb(label_pt), bbox::text, has_geom from dex.geo_unit) t
union all select 'dex.image(all)', count(*), md5(string_agg(t::text, E'\n' order by t::text)) from (select image_id, nid, pid, role::text, coalesce(url, 'https://commons.wikimedia.org/wiki/Special:FilePath/'||replace(file,' ','_')) url, file, license_id, license_raw, attribution, source_url, sha256, public, is_trademark, retrieved_at from dex.image) t
union all select 'dex.geo_plan', count(*), md5(string_agg(t::text, E'\n' order by t::text)) from dex.geo_plan t
order by 1;
