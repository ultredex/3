#!/usr/bin/env python3
"""Refresh geo_unit area/label/bbox from the current packs for given countries (NON-PROD branch only).
usage: resync_units.py ru gl no cl br"""
import json, gzip, sys
from pyproj import Geod
from shapely.geometry import shape
from shapely.validation import make_valid
import neonhttp as n
assert "br-sparkling-river-b445pvqb" not in n.URL and "ep-cool-brook-b4gnngn3" in n.URL, "non-prod branch only"
G = Geod(ellps="WGS84")
idx = json.load(open("out/" + json.load(open("out/wadm/current.json"))["index"]))
tot = 0
for cc in sys.argv[1:]:
    c = idx["c"][cc]
    for lvl, files in (("adm1", [c["a1"]] if "a1" in c else []), ("adm2", [c["a2"]] if "a2" in c else list(c.get("a2p", {}).values()))):
        rows = []
        for path in files:
            for f in json.loads(gzip.decompress(open("out/" + path, "rb").read()))["features"]:
                g = make_valid(shape(f["geometry"])); a = abs(G.geometry_area_perimeter(g)[0]); lp = g.representative_point(); b = g.bounds
                rows.append({"k": f["properties"]["k"], "a": round(a), "lx": round(lp.x * 1e5), "ly": round(lp.y * 1e5), "x0": round(b[0] * 1e5), "y0": round(b[1] * 1e5), "x1": round(b[2] * 1e5), "y1": round(b[3] * 1e5)})
        for i in range(0, len(rows), 2000):
            r = n.q("""update dex.geo_unit u set area_m2=x.a, label_lon=x.lx, label_lat=x.ly, bbox_xmin=x.x0, bbox_ymin=x.y0, bbox_xmax=x.x1, bbox_ymax=x.y1
                     from json_to_recordset($1::json) as x(k text, a float8, lx int, ly int, x0 int, y0 int, x1 int, y1 int), dex.geo_plan p
                     where p.slug=$2 and u.plan_id=p.plan_id and u.unit_key=x.k returning u.unit_id""", [json.dumps(rows[i:i + 2000]), f"wadm-2026-{lvl}-{cc}"])
            tot += len(r["rows"])
        print(cc, lvl, len(rows))
print("updated", tot)
