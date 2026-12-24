#!/usr/bin/env python3
"""udx.020: antimeridian check for every bbox in a snapshot.

A bbox is [west, south, east, north] in the app's unwrapped form: west <= east, width <= 360, and the centre in
[-180, 180] (Alaska is about -187.7..-130; Russia 19.6..191.0). Failures:
  naive     width > 180 for a single area whose own geometry/index says it crosses 180 (e.g. -179.2..179.9)
  rfc7946   west > east (RFC 7946 form; Leaflet would fit the wrong side of the world)
  range     centre outside [-180, 180] or width > 360
fb (udx.024 fit box of a world row) must also lie inside that row's b and be smaller.
-180..180 exactly (an area that circles the globe, i.e. Antarctica) is allowed.
Wide boxes (> 180) that belong to point sets (brands, chains) are listed separately with the narrowest
wrap-aware extent of their points, for review; they are not failures (profile fits use the 2nd-98th percentile).
Geo cross-check (udx.024): Geo's indexes are RFC 7946 (MANIFEST bbox_convention; crosses_antimeridian column, CSV
"true"/"false" or JSON bool). Every Geo row that crosses 180 (flag true or west > east) and is in the snapshot must have
a continuous snapshot bbox with the same edges modulo 360 (failure "geo-crosser").
Usage: tools/check_bbox.py public/snap/<dv> [--json out] [--geo /workspace/ultredex/geo]"""
import gzip, json, sys, glob, os, collections
import os as _os
def is_variant(p):
    """udx.033: a precompressed copy next to its original (x.json.br, or x.json.gz when x.json exists)."""
    p = str(p)
    return p.endswith(".br") or (p.endswith(".gz") and _os.path.exists(p[:-3]))
snap = sys.argv[1].rstrip("/")
out_json = sys.argv[sys.argv.index("--json") + 1] if "--json" in sys.argv else None
M = json.load(open(glob.glob(f"{snap}/manifest.*.json")[0]))
if "meta" in M: M = {**json.load(open(f"{snap}/" + M["meta"])), **M}  # udx.035: blocks moved to meta.<h>.json
fails, wide_points, n = [], [], collections.Counter()
SNAP_B = collections.defaultdict(list)  # id -> every b/bbox seen (Geo cross-check; country:us also has the national view)

def isb(v):
    return isinstance(v, list) and len(v) == 4 and all(isinstance(x, (int, float)) and not isinstance(x, bool) for x in v)

def load(rel):
    p = f"{snap}/{rel}"
    return json.loads(gzip.open(p).read() if p.endswith(".gz") else open(p, "rb").read())

def circ_extent(lons):
    """narrowest arc (degrees) holding all longitudes, and its [west, east] (east may exceed 180)."""
    xs = sorted(((x + 180) % 360) - 180 for x in lons)
    if len(xs) < 2: return 0.0, [xs[0], xs[0]] if xs else [0, 0]
    gaps = [(xs[i + 1] - xs[i], i) for i in range(len(xs) - 1)] + [(xs[0] + 360 - xs[-1], len(xs) - 1)]
    g, i = max(gaps)
    w = xs[(i + 1) % len(xs)]; e = xs[i] if i != len(xs) - 1 else xs[-1]
    if i == len(xs) - 1: return 360 - g, [xs[0], xs[-1]]
    return 360 - g, [w, e + 360]

def check(f, idv, key, b, prof=None):
    n["bboxes"] += 1
    w, s, e, nn = b
    c = (w + e) / 2
    if w > e: fails.append({"file": f, "id": idv, "key": key, "bbox": b, "why": "rfc7946 (west > east)"}); return
    if e - w > 360 or c < -180 or c > 180: fails.append({"file": f, "id": idv, "key": key, "bbox": b, "why": "range"}); return
    if w == -180 and e == 180:   # goes round the world (Antarctica): allowed
        n["global"] += 1; return
    if e - w > 180:
        pts = None
        if prof is not None and (prof.get("map", {}).get("n_points") or 0) > 0:
            m = prof["map"]
            if m.get("points"): pts = [p[0] for p in m["points"]]
            elif m.get("points_ref"):
                j = load(m["points_ref"]); x = 0; pts = []
                for d in j["dx"]: x += d; pts.append(x / j["scale"])
        if pts:
            ext, wb = circ_extent(pts)
            wide_points.append({"id": idv, "bbox": b, "n_points": len(pts), "narrowest_lon_extent": round(ext, 2), "narrowest_west_east": [round(wb[0], 3), round(wb[1], 3)], "naive_width": round(e - w, 2)})
        else:
            fails.append({"file": f, "id": idv, "key": key, "bbox": b, "why": "naive (width > 180, no point set)"})

def walk(o, f, ctx, prof):
    if isinstance(o, dict):
        if "map" in o and isinstance(o.get("id"), str): prof = o
        idv = o.get("i") or o.get("k") or o.get("id") or o.get("key") or ctx
        if isb(o.get("fb")):   # udx.024: a fit box must lie inside the row's full box b and be smaller
            fb, b = o["fb"], o.get("b")
            n["fit_boxes"] += 1
            if not isb(b) or fb[0] < b[0] - 1e-4 or fb[1] < b[1] - 1e-4 or fb[2] > b[2] + 1e-4 or fb[3] > b[3] + 1e-4 or (fb[2] - fb[0]) * (fb[3] - fb[1]) >= (b[2] - b[0]) * (b[3] - b[1]):
                fails.append({"file": f, "id": idv, "key": "fb", "bbox": fb, "full": b, "why": "fit box not inside / not smaller than b"})
        for k, v in o.items():
            if k in ("b", "bbox") and isb(v) and isinstance(idv, str): SNAP_B[idv].append(v)
            if k in ("b", "bbox", "fb") and isb(v): check(f, idv, k, v, prof if k == "bbox" and prof is not None and prof.get("map", {}).get("bbox") is v else None)
            else: walk(v, f, idv, prof)
    elif isinstance(o, list):
        for x in o: walk(x, f, ctx, prof)

for p in sorted(glob.glob(f"{snap}/**/*.json*", recursive=True)):
    rel = os.path.relpath(p, snap)
    if rel.startswith("pts/"): continue
    if is_variant(p): continue  # udx.033: .br/.gz copies made by tools/precompress.mjs
    n["files"] += 1
    walk(load(rel), rel, None, None)
GEO = sys.argv[sys.argv.index("--geo") + 1] if "--geo" in sys.argv else "/workspace/ultredex/geo"
def crosses(v): return v is True or str(v).strip().lower() in ("true", "1", "t", "yes")
geo_x = []
if os.path.isdir(GEO):
    import csv
    for ip in sorted(glob.glob(f"{GEO}/**/*index*.csv", recursive=True) + glob.glob(f"{GEO}/**/*index*.json", recursive=True)):
        if "/raw/" in ip or "/build/" in ip: continue
        if ip.endswith(".json"):
            try: rows = json.load(open(ip))
            except Exception: continue
            if not isinstance(rows, list): continue
            rows = [{"id": r.get("id"), "w": r.get("bbox_west"), "e": r.get("bbox_east"), "x": r.get("crosses_antimeridian")} for r in rows if isinstance(r, dict)]
        else:
            rows = [{"id": r.get("id"), "w": r.get("minx"), "e": r.get("maxx"), "x": r.get("crosses_antimeridian")} for r in csv.DictReader(open(ip, encoding="utf-8"))]
        for r in rows:
            try: w, e = float(r["w"]), float(r["e"])
            except (TypeError, ValueError): continue
            if not (crosses(r["x"]) or w > e): continue
            n["geo_crossers"] += 1
            bs = SNAP_B.get(r["id"])
            if not bs: continue
            n["geo_crossers_in_snapshot"] += 1
            m = lambda b: b[0] <= b[2] and b[2] - b[0] < 360 and abs(((b[0] - w + 180) % 360) - 180) < 1e-3 and abs(((b[2] - e + 180) % 360) - 180) < 1e-3
            b = next((x for x in bs if m(x)), bs[0]); ok = m(b)
            geo_x.append({"id": r["id"], "geo": [w, e], "snap": [b[0], b[2]], "ok": ok, "index": os.path.relpath(ip, GEO)})
            if not ok: fails.append({"file": os.path.relpath(ip, GEO), "id": r["id"], "key": "geo", "bbox": b, "geo": [w, e], "why": "geo-crosser (snapshot bbox not the continuous form of Geo's RFC 7946 bbox)"})
res = {"snapshot": os.path.basename(snap), **n, "failures": fails, "wide_point_sets": len(wide_points),
       "wide_point_sets_narrower_across_180": [x for x in wide_points if x["narrowest_lon_extent"] < x["naive_width"] - 1],
       "fixes_in_manifest": M.get("bbox_fixes"), "geo_crossers": geo_x, "PASS": not fails}
print(f"{res['snapshot']}: {n['files']} files, {n['bboxes']} bboxes; failures {len(fails)}; wide point sets {len(wide_points)} "
      f"({len(res['wide_point_sets_narrower_across_180'])} would be narrower across 180); Geo crossers {n['geo_crossers']}, in snapshot {n['geo_crossers_in_snapshot']}, matching {sum(x['ok'] for x in geo_x)}")
for x in fails[:20]: print("  FAIL", x)
if out_json: open(out_json, "w").write(json.dumps({**res, "wide_point_set_list": wide_points}, indent=1) + "\n")
print(json.dumps({"PASS": res["PASS"]}))
sys.exit(0 if res["PASS"] else 1)
