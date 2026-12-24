#!/usr/bin/env python3
"""Load wadm-2026 ADM1/ADM2 index rows into a NON-PROD Neon branch (dex.source, dex.geo_plan, dex.geo_unit, dex.org_area).
Refuses the production branch. Geometry stays in the static packs (has_geom=true, tiles_url = pack path)."""
import json, gzip, glob, os, sys
from pyproj import Geod
from shapely.geometry import shape
from shapely.validation import make_valid
import neonhttp as n
PROD = "br-sparkling-river-b445pvqb"
assert PROD not in n.URL and "ep-cool-brook-b4gnngn3" in n.URL, "non-prod branch only"
G = Geod(ellps="WGS84")
idx = json.load(open("out/" + json.load(open("out/wadm/current.json"))["index"]))
LINK = {(c, l, k): o for c, l, k, o in (x.rstrip("\n").split("\t") for x in open("out/links.tsv", encoding="utf-8"))}
rep = json.load(open("out/build-report.json"))
q = lambda s, p=None: n.q(s, p)
if q("select count(*) from dex.geo_plan where slug like 'wadm-2026-%'")["rows"][0][0] != "0": sys.exit("already loaded")
SRC = {"adm1": ["world-adm1-wadm-20261126", 0], "adm2": ["world-adm2-wadm-20261126", 0]}
for lvl, v in SRC.items():
    r = q("select sid from dex.source where source_id=$1", [v[0]])["rows"]
    if r: v[1] = int(r[0][0]); continue
    v[1] = int(q("insert into dex.source(source_id,title,publisher,url,retrieved_at,notes) values($1,$2,$3,$4,'2026-11-26',$5) returning sid",
      [v[0], f"World {lvl.upper()} wadm 2026-11-26 (Europe + Americas outside US/CA; index ids, bboxes, labels; geometry in static packs)",
       "Ultredex build from geoBoundaries gbOpen (Nov 2026 snapshot), ONS (GB), BKG VG2500 (DE), ISTAT (IT); per-country licence in reports/world-adm-2026-11-26.md",
       "geo/world-adm1-2026/ and geo/world-adm2-2026/ (snapshot packs)", "see reports/world-adm-2026-11-26.md and NOTICE"])["rows"][0][0])
def feats(path): return json.loads(gzip.decompress(open("out/" + path, "rb").read()))["features"]
plans = []
for cc, c in idx["c"].items():
    for lvl in ("adm1", "adm2"):
        files = ([c["a1"]] if "a1" in c else []) if lvl == "adm1" else ([c["a2"]] if "a2" in c else list(c.get("a2p", {}).values()))
        if files: plans.append({"slug": f"wadm-2026-{lvl}-{cc}", "unit_type": "admin1" if lvl == "adm1" else "admin2", "country": cc, "vintage_year": 2026, "is_current": True, "tiles_url": files[0].rsplit("/", 1)[0] + "/", "source_id": SRC[lvl][0], "_files": files, "_lvl": lvl})
# one current plan per (unit_type, country): the wadm-2026 packs supersede gbmix-2026 for these countries (non-prod branch)
q("update dex.geo_plan g set is_current=false from json_to_recordset($1::json) as x(unit_type text, country text) where g.unit_type=x.unit_type and g.country=x.country and g.is_current and g.slug like 'gbmix-2026-%'", [json.dumps([{"unit_type": p["unit_type"], "country": p["country"]} for p in plans])])
r = q("insert into dex.geo_plan(slug,unit_type,country,vintage_year,is_current,tiles_url,source_id) select slug,unit_type,country,vintage_year,is_current,tiles_url,source_id from json_populate_recordset(null::dex.geo_plan, $1::json) returning plan_id, slug", [json.dumps([{k: v for k, v in p.items() if not k.startswith("_")} for p in plans])])
pid = {s: int(i) for i, s in r["rows"]}
tot = {"units": 0, "areas": 0}
for lvl in ("adm1", "adm2"):
    units, areas = [], []
    for p in plans:
        if p["_lvl"] != lvl: continue
        for path in p["_files"]:
            for f in feats(path):
                pr = f["properties"]; g = make_valid(shape(f["geometry"]))
                a = abs(G.geometry_area_perimeter(g)[0]); lp = g.representative_point(); b = g.bounds
                units.append({"plan_id": pid[p["slug"]], "unit_key": pr["k"], "name": pr["n"] or pr["k"], "country": p["country"], "pk": pr.get("p"), "o": LINK.get((p["country"], lvl, pr["k"])),
                              "area_m2": round(a), "label_lon": round(lp.x * 1e5), "label_lat": round(lp.y * 1e5), "bbox_xmin": round(b[0] * 1e5), "bbox_ymin": round(b[1] * 1e5), "bbox_xmax": round(b[2] * 1e5), "bbox_ymax": round(b[3] * 1e5)})
    for i in range(0, len(units), 2000):
        q("""insert into dex.geo_unit(plan_id,unit_key,name,country,parent_unit_id,area_m2,label_lon,label_lat,bbox_xmin,bbox_ymin,bbox_xmax,bbox_ymax,has_geom)
             select x.plan_id,x.unit_key,x.name,x.country,par.unit_id,x.area_m2,x.label_lon,x.label_lat,x.bbox_xmin,x.bbox_ymin,x.bbox_xmax,x.bbox_ymax,true
             from json_to_recordset($1::json) as x(plan_id smallint, unit_key text, name text, country text, pk text, area_m2 float8, label_lon int, label_lat int, bbox_xmin int, bbox_ymin int, bbox_xmax int, bbox_ymax int)
             left join dex.geo_plan pp on pp.slug = 'wadm-2026-adm1-' || x.country left join dex.geo_unit par on par.plan_id = pp.plan_id and par.unit_key = x.pk""", [json.dumps(units[i:i + 2000])])
        ar = [{"eid": u["o"], "plan_id": u["plan_id"], "k": u["unit_key"]} for u in units[i:i + 2000] if u["o"]]
        if ar:
            rr = q("insert into dex.org_area(nid,unit_id,role,src) select o.nid, u.unit_id, 'primary', $2::smallint from json_to_recordset($1::json) as x(eid text, plan_id smallint, k text) join dex.org o on o.entity_id=x.eid join dex.geo_unit u on u.plan_id=x.plan_id and u.unit_key=x.k on conflict do nothing returning nid", [json.dumps(ar), str(SRC[lvl][1])])
            tot["areas"] += len(rr["rows"])
    tot["units"] += len(units)
print(tot)
print(q("select p.unit_type, count(distinct p.plan_id), count(u.*), count(u.parent_unit_id) from dex.geo_plan p join dex.geo_unit u using(plan_id) where p.slug like 'wadm-2026-%' group by 1")["rows"])
