-- Recompute the per-profile map summary (n_points, n_areas, map_bbox) used by profile shards.
\set ON_ERROR_STOP 1
begin;
create temp table pm on commit drop as
select nid, sum(np)::int np, sum(na)::int na, st_extent(g)::box2d b from (
  select nid, 1 np, 0 na, geom g from dex.org_location where not retracted
  union all
  select a.nid, 0, 1, u.bbox::geometry from dex.org_area a join dex.geo_unit u using(unit_id)
) x group by nid;
update dex.org o set n_points=pm.np, n_areas=least(pm.na,32767), map_bbox=pm.b from pm where pm.nid=o.nid;
commit;
