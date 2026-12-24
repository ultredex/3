#!/usr/bin/env python3
"""dex088: extend the udx.055 list-points pack (lp/) with the points of Dex rows that the current pack does not cover
(the nonprofits tools/add_missing_dex.py adds). Same point-in-polygon rules as build_list_points.py (TIGER 2024 states,
counties, cd119 on the box; nearest <= 0.01 deg fallback), but incremental: existing entries are decoded and kept as is,
the new points are merged in, and a NEW lp/<hash>/ dir + a NEW manifest (all other blocks kept) are written.
Usage: python3 tools/lp_extend.py <public dir>"""
import collections, gzip, hashlib, json, os, sys
import numpy as np
PUB = sys.argv[1]; GEO = "/workspace/ultredex/geo"; NEAR = 0.01; SC = 100000
cur_p = os.path.join(PUB, "current.json"); cur = json.load(open(cur_p))
SNAP = os.path.join(PUB, os.path.dirname(cur["manifest"]).lstrip("/"))
M = json.load(open(os.path.join(PUB, cur["manifest"].lstrip("/"))))
LPD = os.path.join(SNAP, M["lp"]["b"]); idx = json.load(open(os.path.join(LPD, "index.json")))
jl = lambda p: json.load(gzip.open(p) if p.endswith(".gz") else open(p))
# existing pack -> per-state point lists
pts = collections.defaultdict(list); have = set()
for st, fn in idx["states"].items():
    s = jl(os.path.join(LPD, fn)); x = np.cumsum(s["dx"]); y = np.cumsum(s["dy"]); i = 0
    for oid, n in zip(s["o"], s["n"]):
        have.add(oid)
        for _ in range(n):
            pts[st].append((oid, int(x[i]), int(y[i]), s["cl"][s["c"][i]] if s["c"][i] >= 0 else "", s["d"][i])); i += 1
nat = jl(os.path.join(LPD, idx["nat"])); have |= set(nat["o"]) | set(nat["out"])
dex = jl(os.path.join(SNAP, M["files_lazy"]["dex"]))
want = {r["i"] for r in dex if r.get("np") and r["i"] not in have}
new = []
import hashlib as _h
for hh, rel in M["shards"].items():
    for k, v in jl(os.path.join(SNAP, rel)).items():
        if k in want:
            m = v.get("map") or {}
            if m.get("points_ref"):
                pk = jl(os.path.join(SNAP, m["points_ref"])); xs = np.cumsum(pk["dx"]) / pk["scale"]; ys = np.cumsum(pk["dy"]) / pk["scale"]
                new += [(k, a, b) for a, b in zip(xs.tolist(), ys.tolist())]
            else: new += [(k, p[0], p[1]) for p in m.get("points") or []]
print("new rows with points", len(want), "points", len(new), file=sys.stderr)
P = np.array([(a, b) for _, a, b in new], dtype=np.float64)
# numpy point-in-polygon (even-odd per polygon, holes included), first feature in file order wins like the STRtree
# "first hit" rule; misses fall back to the nearest boundary within NEAR degrees (shapely is not installed on the box)
def polys(g):
    return [g["coordinates"]] if g["type"] == "Polygon" else (g["coordinates"] if g["type"] == "MultiPolygon" else [])
def assign(path, keyf):
    feats = jl(path)["features"]; out = np.full(len(P), -1, dtype=np.int64); best = np.full(len(P), np.inf)
    x, y = P[:, 0], P[:, 1]
    for fi, f in enumerate(feats):
        for poly in polys(f["geometry"]):
            ring0 = np.asarray(poly[0], dtype=np.float64)
            bx0, by0 = ring0[:, 0].min() - NEAR, ring0[:, 1].min() - NEAR; bx1, by1 = ring0[:, 0].max() + NEAR, ring0[:, 1].max() + NEAR
            cand = np.where((x >= bx0) & (x <= bx1) & (y >= by0) & (y <= by1))[0]
            if not len(cand): continue
            px, py = x[cand][:, None], y[cand][:, None]; inside = np.zeros(len(cand), bool); dmin = np.full(len(cand), np.inf)
            for ring in poly:
                r = np.asarray(ring, dtype=np.float64); ax, ay = r[:-1, 0][None], r[:-1, 1][None]; bx, by = r[1:, 0][None], r[1:, 1][None]
                cr = ((ay > py) != (by > py)) & (px < (bx - ax) * (py - ay) / np.where(by - ay == 0, 1e-300, by - ay) + ax)
                inside ^= (cr.sum(1) % 2).astype(bool)
                dx, dy = bx - ax, by - ay; L2 = np.where(dx * dx + dy * dy == 0, 1e-300, dx * dx + dy * dy)
                t = np.clip(((px - ax) * dx + (py - ay) * dy) / L2, 0, 1)
                dmin = np.minimum(dmin, np.sqrt((px - ax - t * dx) ** 2 + (py - ay - t * dy) ** 2).min(1))
            hit = cand[inside & (out[cand] < 0)]; out[hit] = fi
            near = cand[(dmin < best[cand]) & (dmin <= NEAR)]; best[near] = np.minimum(best[near], dmin[np.isin(cand, near)])
            nb = cand[(dmin <= NEAR)]; 
            for j, c in enumerate(cand):
                if dmin[j] <= NEAR and dmin[j] <= best[c] and out[c] < 0: NEAREST[c] = fi
    for c, fi in list(NEAREST.items()):
        if out[c] < 0: out[c] = fi
    NEAREST.clear()
    keys = [keyf(f["properties"]) for f in feats]
    return np.array([keys[i] if i >= 0 else "" for i in out])
NEAREST = {}
stv = assign(f"{GEO}/states/tiger2024/states_2024.geojson.gz", lambda p: p.get("STATEFP") or p.get("statefp") or p.get("GEOID"))
cov = assign(f"{GEO}/counties/tiger2024/county_2024.geojson.gz", lambda p: p.get("GEOID") or p.get("geoid"))
cdv = assign(f"{GEO}/cd/cd119/ushouse_cd119.geojson.gz", lambda p: p.get("GEOID") or p.get("geoid") or p.get("id", "").split(":")[-1])
cov = np.where(np.char.startswith(cov, stv) & (stv != ""), cov, ""); cdv = np.where(np.char.startswith(cdv, stv) & (stv != ""), cdv, "")
out_new = collections.Counter(); natc = collections.defaultdict(collections.Counter)
for (oid, a, b), st, co, cd in zip(new, stv, cov, cdv):
    if not st: out_new[oid] += 1; continue
    pts[st].append((oid, int(round(a * SC)), int(round(b * SC)), co, int(cd[2:]) if cd else -1)); natc[oid][st] += 1
stats = dict(idx["stats"]); stats["points"] += len(new); stats["no_state"] += int((stv == "").sum())
stats["no_county"] += int(((cov == "") & (stv != "")).sum()); stats["no_cd"] += int(((cdv == "") & (stv != "")).sum())
PACK, files = {}, {}
touched = set(stv) - {""}
for st in sorted(pts):
    if st not in touched:
        PACK[f"s{st}"] = open(os.path.join(LPD, idx["states"][st]), "rb").read(); files[st] = f"s{st}.json"; continue
    L = sorted(pts[st], key=lambda t: (t[0], t[1], t[2]))   # build_list_points order: owner id, then x, then y
    o, n = [], []
    for oid, *_ in L:
        if o and o[-1] == oid: n[-1] += 1
        else: o.append(oid); n.append(1)
    xs = np.array([t[1] for t in L], dtype=np.int64); ys = np.array([t[2] for t in L], dtype=np.int64)
    cl = sorted({t[3] for t in L} - {""}); cm = {c: i for i, c in enumerate(cl)}
    PACK[f"s{st}"] = json.dumps({"st": st, "sc": SC, "o": o, "n": n, "dx": np.diff(xs, prepend=0).tolist(), "dy": np.diff(ys, prepend=0).tolist(),
                                 "cl": cl, "c": [cm.get(t[3], -1) for t in L], "d": [t[4] for t in L]}, separators=(",", ":")).encode()
    files[st] = f"s{st}.json"
# nat: append new owners (states index list may grow)
sts = list(nat["st"]); lp_ = list(nat["lp"])
for c in natc.values():
    for s in c:
        if s not in sts: raise SystemExit(f"new state {s} in nat not handled")
smap = {s: i for i, s in enumerate(sts)}
nat2 = {"st": sts, "lp": lp_, "o": nat["o"] + list(natc), "c": nat["c"] + [[x for s, n in sorted(c.items()) for x in (smap[s], n)] for c in natc.values()],
        "out": {**nat["out"], **{k: int(v) for k, v in out_new.items()}}}
PACK["nat"] = json.dumps(nat2, separators=(",", ":")).encode()
PACK["cd119"] = open(os.path.join(LPD, idx["cd119"]), "rb").read()
hh = hashlib.sha1()
for k in sorted(PACK): hh.update(k.encode()); hh.update(PACK[k])
ph = hh.hexdigest()[:8]; PD = os.path.join(SNAP, "lp", ph); os.makedirs(PD, exist_ok=True)
for k, b in PACK.items(): open(os.path.join(PD, k + ".json"), "wb").write(b)
idx2 = {**idx, "states": files, "nat": "nat.json", "cd119": "cd119.json", "stats": stats, "build": idx["build"] + "+dex088",
        "dex088": f"incremental: {len(want)} rows / {len(new)} points added by tools/lp_extend.py; other entries unchanged"}
open(os.path.join(PD, "index.json"), "w").write(json.dumps(idx2, indent=1))
M["lp"] = {**M["lp"], "b": f"lp/{ph}/", "st": " ".join(sorted(files))}
b = json.dumps(M, separators=(",", ":"), ensure_ascii=False).encode(); mfn = f"manifest.{hashlib.sha256(b).hexdigest()[:8]}.json"
open(os.path.join(SNAP, mfn), "wb").write(b)
cur["manifest"] = "/" + os.path.relpath(os.path.join(SNAP, mfn), PUB)
os.unlink(cur_p); open(cur_p, "w").write(json.dumps(cur, separators=(",", ":")))
print(json.dumps({"lp": M["lp"]["b"], "states_touched": len(touched), "no_state_new": int((stv == "").sum()), "manifest": cur["manifest"]}), file=sys.stderr)
