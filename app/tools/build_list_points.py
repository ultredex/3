#!/usr/bin/env python3
"""udx.055: derived static "list points" pack for map/list sync and the CD filter.

Reads ONLY the snapshot's own points (inline profile map.points + pts/ packs) and
assigns state / county / 119th-Congress district to each point by point-in-polygon
against the TIGER 2024 boundary files already on the box. Writes lp/ inside the
snapshot dir given (fix22's own copy). No geometry is written; no DB is touched.
"""
import gzip, glob, hashlib, json, os, sys, csv, collections
import numpy as np, shapely
from shapely.geometry import shape

SNAP = sys.argv[1] if len(sys.argv) > 1 else "public/snap/udx045"
GEO = "/workspace/ultredex/geo"
OUT = os.path.join(SNAP, "lp")
os.makedirs(OUT, exist_ok=True)
NEAR = 0.01  # deg; coastal fallback for points just outside simplified shapes

def jl(p):
    return json.load(gzip.open(p) if p.endswith(".gz") else open(p))

def tree_of(path, keyf):
    feats = jl(path)["features"]
    geoms = [shape(f["geometry"]) for f in feats]
    keys = [keyf(f["properties"]) for f in feats]
    return shapely.STRtree(geoms), geoms, keys

def assign(tree, keys, pts):
    """first polygon containing each point; nearest within NEAR otherwise; '' if none."""
    out = np.full(len(pts), -1, dtype=np.int64)
    if len(pts) == 0: return out
    pi, gi = tree.query(pts, predicate="intersects")
    out[pi[::-1]] = gi[::-1]  # first hit wins
    miss = np.where(out < 0)[0]
    if len(miss):
        mi, mg = tree.query_nearest(pts[miss], max_distance=NEAR, all_matches=False)
        out[miss[mi]] = mg
    return out

man = jl(glob.glob(os.path.join(SNAP, "manifest.*.json"))[0])
dex_path = [p for p in glob.glob(os.path.join(SNAP, "search", "dex.*.json")) if "head" not in p and not p.endswith((".br", ".gz"))][0]
dex = jl(dex_path)
dex = dex["rows"] if isinstance(dex, dict) else dex
want = {r["i"] for r in dex if r.get("np")}
print("rows with points", len(want), file=sys.stderr)

# ---- collect points per org (exact snapshot coordinates)
org_pts = {}
for f in sorted(glob.glob(os.path.join(SNAP, "p", "*.json"))):
    sh = jl(f)
    for k, v in sh.items():
        if k not in want: continue
        m = v.get("map") or {}
        if m.get("points"):
            org_pts[k] = [(p[0], p[1]) for p in m["points"]]
        elif m.get("points_ref"):
            ref = m["points_ref"]
            pk = jl(os.path.join(SNAP, ref))
            sc = pk["scale"]; x = np.cumsum(pk["dx"]) / sc; y = np.cumsum(pk["dy"]) / sc
            org_pts[k] = list(zip(x.tolist(), y.tolist()))
    del sh
miss = want - set(org_pts)
print("orgs with points", len(org_pts), "missing", len(miss), list(miss)[:5], file=sys.stderr)

ids = sorted(org_pts)
allp = np.array([p for k in ids for p in org_pts[k]], dtype=np.float64)
own = np.repeat(np.arange(len(ids)), [len(org_pts[k]) for k in ids])
P = shapely.points(allp)
print("points", len(allp), file=sys.stderr)

st_tree, _, st_keys = tree_of(f"{GEO}/states/tiger2024/states_2024.geojson.gz", lambda p: p.get("STATEFP") or p.get("statefp") or p.get("GEOID"))
si = assign(st_tree, st_keys, P); del st_tree
co_tree, _, co_keys = tree_of(f"{GEO}/counties/tiger2024/county_2024.geojson.gz", lambda p: p.get("GEOID") or p.get("geoid"))
ci = assign(co_tree, co_keys, P); del co_tree
cd_tree, cd_geoms, cd_keys = tree_of(f"{GEO}/cd/cd119/ushouse_cd119.geojson.gz", lambda p: p.get("GEOID") or p.get("geoid") or p.get("id", "").split(":")[-1])
di = assign(cd_tree, cd_keys, P)

stv = np.array([st_keys[i] if i >= 0 else "" for i in si])
cov = np.array([co_keys[i] if i >= 0 else "" for i in ci])
cdv = np.array([cd_keys[i] if i >= 0 else "" for i in di])
# consistency: county / cd must lie in the point's state (else drop that level)
cov = np.where(np.char.startswith(cov, stv) & (stv != ""), cov, "")
cdv = np.where(np.char.startswith(cdv, stv) & (stv != ""), cdv, "")
stats = {"points": int(len(allp)), "no_state": int((stv == "").sum()), "no_county": int(((cov == "") & (stv != "")).sum()),
         "no_cd": int(((cdv == "") & (stv != "")).sum())}
print(stats, file=sys.stderr)

files = {}
PACK = {}  # udx.055: one content hash for the whole pack (lp/<hash>/<name>.json), so the boot manifest lists only states
def write(name, obj):
    PACK[name] = json.dumps(obj, separators=(",", ":")).encode()
    return f"{name}.json"

# ---- per-state files
nat = collections.defaultdict(lambda: collections.Counter())
SC = 100000
for st in sorted(set(stv) - {""}):
    sel = np.where(stv == st)[0]
    sel = sel[np.lexsort((allp[sel, 1], allp[sel, 0], own[sel]))]
    o_idx = own[sel]
    uniq, start, cnt = np.unique(o_idx, return_index=True, return_counts=True)
    xs = np.round(allp[sel, 0] * SC).astype(np.int64); ys = np.round(allp[sel, 1] * SC).astype(np.int64)
    cl = sorted(set(cov[sel]) - {""})
    cmap = {c: i for i, c in enumerate(cl)}
    obj = {"st": st, "sc": SC, "o": [ids[u] for u in uniq], "n": cnt.tolist(),
           "dx": np.diff(xs, prepend=0).tolist(), "dy": np.diff(ys, prepend=0).tolist(),
           "cl": cl, "c": [cmap.get(c, -1) for c in cov[sel]],
           "d": [int(d[2:]) if d else -1 for d in cdv[sel]]}
    files[st] = write(f"s{st}", obj)
    for u, n in zip(uniq, cnt): nat[ids[u]][st] += int(n)

# ---- national counts + state label points
sts = sorted({s for c in nat.values() for s in c})
smap = {s: i for i, s in enumerate(sts)}
lab = {}
with open(f"{GEO}/states/tiger2024/states_2024_index.csv") as fh:
    for r in csv.DictReader(fh):
        k = r.get("geoid") or r["id"].split(":")[-1]
        if r.get("label_x"): lab[k] = [round(float(r["label_x"]), 4), round(float(r["label_y"]), 4)]
natobj = {"st": sts, "lp": [lab.get(s) for s in sts], "o": list(nat), "c": [[x for s, n in sorted(c.items()) for x in (smap[s], n)] for c in nat.values()],
          "out": {k: int(v) for k, v in collections.Counter(ids[o] for o in own[stv == ""]).items()}}
nat_url = write("nat", natobj)

# ---- cd119 index: names, bbox, overlapping counties (>1% of county area), people
rows = list(csv.DictReader(open(f"{GEO}/cd/cd119/ushouse_cd119_index.csv")))
co_feats = jl(f"{GEO}/counties/tiger2024/county_2024.geojson.gz")["features"]
co_g = {(f["properties"].get("GEOID") or f["properties"].get("geoid")): shape(f["geometry"]) for f in co_feats}
del co_feats
cdg = dict(zip(cd_keys, cd_geoms))
people = [p for p in jl([p for p in glob.glob(os.path.join(SNAP, "search", "people.*.json")) if not p.endswith((".br", ".gz"))][0])]
pidx = {p["i"]: i for i, p in enumerate(people)}
cd_people = collections.defaultdict(set)
for f in sorted(glob.glob(os.path.join(SNAP, "p", "*.json"))):
    for k, v in jl(f).items():
        if v.get("type") != "person" or k not in pidx: continue
        for r in v["roles"]:
            if r.get("plan") == "us-cd-119" and r.get("key"): cd_people[r["key"]].add(pidx[k])
cds = []
for r in rows:
    g = r.get("geoid") or r["id"].split(":")[-1]
    geom = cdg.get(g)
    cc = []
    if geom is not None:
        for cg, cgeom in co_g.items():
            if cg[:2] != g[:2]: continue
            if not geom.intersects(cgeom): continue
            if geom.intersection(cgeom).area > 0.01 * cgeom.area: cc.append(cg)
    cds.append({"k": g, "n": r["name"], "a": r.get("state_usps"), "b": [round(float(r[x]), 4) for x in ("minx", "miny", "maxx", "maxy")],
                "c": sorted(cc), "p": sorted(cd_people.get(g, ()))})
cd_url = write("cd119", cds)

idx = {"build": "udx.055", "states": files, "nat": nat_url, "cd119": cd_url, "stats": stats,
       "source": "snapshot points; point-in-polygon vs TIGER 2024 states/counties/cd119 on box (nearest <=0.01 deg fallback)"}
hh = hashlib.sha1()
for k in sorted(PACK): hh.update(k.encode()); hh.update(PACK[k])
ph = hh.hexdigest()[:8]
PD = os.path.join(OUT, ph); os.makedirs(PD, exist_ok=True)
for k, b in PACK.items(): open(os.path.join(PD, k + ".json"), "wb").write(b)
open(os.path.join(PD, "index.json"), "w").write(json.dumps(idx, indent=1))
print(json.dumps(idx["stats"]), len(files), file=sys.stderr)

# ---- new manifest (old one kept) with an "lp" block; current.json points at it (fix22's public only)
APP = os.path.abspath(os.path.join(SNAP, "..", ".."))
cur_p = os.path.join(APP, "current.json")
cur = json.load(open(cur_p))
base_man = os.path.join(APP, cur.get("manifest_base", cur["manifest"]).lstrip("/"))
mj = json.load(open(base_man))
mj["lp"] = {"b": f"lp/{ph}/", "st": " ".join(sorted(files)), "v": "udx.055"}
b = json.dumps(mj, separators=(",", ":")).encode()
h = hashlib.sha1(b).hexdigest()[:8]
mfn = f"manifest.{h}.json"
open(os.path.join(SNAP, mfn), "wb").write(b)
snap_rel = "/" + os.path.relpath(os.path.join(SNAP, mfn), APP)
cur.setdefault("manifest_base", cur["manifest"])
cur["manifest"] = snap_rel
open(cur_p, "w").write(json.dumps(cur))
print("manifest", snap_rel, file=sys.stderr)
