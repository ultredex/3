-- Recompute per-profile map summary for the 0002 (slim) schema: DB points (HQ/office) + static store-point pack summary + areas.
\set ON_ERROR_STOP 1
begin;
create temp table pm on commit drop as
select nid, sum(np)::int np, sum(na)::int na, st_extent(g)::box2d b from (
  select nid, 1 np, 0 na, geom g from dex.org_location where not retracted
  union all select nid, n, 0, bbox::geometry from dex.org_point_pack
  union all select a.nid, 0, 1, u.bbox::geometry from dex.org_area a join dex.geo_unit u using(unit_id)
) x group by nid;
update dex.org o set n_points=nullif(pm.np,0), n_areas=nullif(least(pm.na,32767),0), map_bbox=pm.b from pm where pm.nid=o.nid
  and (o.n_points, o.n_areas, o.map_bbox::text) is distinct from (nullif(pm.np,0), nullif(least(pm.na,32767),0)::int2, pm.b::text);
commit;
