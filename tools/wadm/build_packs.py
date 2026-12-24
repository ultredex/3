#!/usr/bin/env python3
"""Build simplified per-country ADM1/ADM2 packs (gz GeoJSON, props k/n[/p/o]) like us-county-2024.
Usage: PYTHONPATH=src python3 src/build_packs.py   (reads build/norm, meta/dir_rows.tsv; writes out/)"""
import json, os, gzip, hashlib, subprocess, re, unicodedata, collections, tempfile, io
from shapely.geometry import shape
from shapely.validation import make_valid
from countries import ALL
MS = os.environ.get("MAPSHAPER", "tools/node_modules/.bin/mapshaper")
IV = {"adm1": 500, "adm2": 250}
IVX = {("ru", "adm1"): 2000, ("ru", "adm2"): 600, ("gl", "adm1"): 2000, ("no", "adm1"): 1000, ("cl", "adm1"): 1000, ("cl", "adm2"): 500, ("br", "adm2"): 400}  # big Arctic/fjord coastlines
SPLIT_GZ = 450_000
OUT = "out"; os.makedirs(OUT + "/geo/world-adm1-2026", exist_ok=True); os.makedirs(OUT + "/geo/world-adm2-2026", exist_ok=True)
def simplify(cc, lvl):
    src = f"build/norm/{cc}_{lvl}.geojson"
    if not os.path.exists(src): return None
    with tempfile.NamedTemporaryFile(suffix=".json", delete=False) as t: tmp = t.name
    subprocess.run([MS, "-i", src, "-clean", "-simplify", f"interval={IVX.get((cc, lvl), IV[lvl])}", "keep-shapes", "-o", tmp, "precision=0.0001", "format=geojson"], check=True, capture_output=True)
    d = json.load(open(tmp)); os.unlink(tmp)
    return [f for f in d["features"] if f.get("geometry")]
# ---------- directory
DIR = collections.defaultdict(list)  # cc -> rows
if os.path.exists("meta/dir_rows.tsv"):
    for line in open("meta/dir_rows.tsv", encoding="utf-8"):
        p = line.rstrip("\n").split("\t")
        if len(p) < 2: continue
        eid, name, code = p[0], p[1], (p[2] if len(p) > 2 else "")
        kind, rest = eid.split(":", 1); cc = rest[:2]
        DIR[cc].append({"id": eid, "n": name, "code": code, "kind": kind})
GENERIC = r"\b(province|provincia|departamento|department|departement|département|region|región|regiao|região|county|district|distrito|oblast|krai|kraj|maakond|municipality|municipio|município|municipal|parish|län|lan|fylke|voivodeship|canton|cantón|kanton|state|estado|governorate|republic|autonomous|okrug|city|of|de|del|la|el|do|da|dos|das|the|di|du|des|le|and|y|e|council|borough|district council|novads|savivaldybė|rajono|apskritis|županija|megye|okres|judetul|județul|kreis|landkreis|stadt|kreisfreie|conseil|departemental|départemental|collectivite|territoriale|l|d|metropole|ville)\b"
def norm(s):
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower()
    s = s.replace("saint", "st").replace("sainte", "ste").replace("-", " ").replace("'", " ")
    s = re.sub(GENERIC, " ", s); s = re.sub(r"[^a-z0-9]+", " ", s)
    return " ".join(s.split())
def link(cc, lvl, feats, skip=frozenset()):
    rows = DIR.get(cc, []); stats = collections.Counter()
    byid = {r["id"]: r for r in rows}
    if lvl == "adm1": cand = [r for r in rows if r["kind"] == "subdivision"]
    else:
        cand = [r for r in rows if r["kind"] in ("county", "local_authority", "municipality") or (r["kind"] == "subdivision" and r["id"] not in skip)]
    byname = collections.defaultdict(list)
    for r in cand: byname[norm(r["n"])].append(r)
    bycode = {r["code"].upper(): r for r in cand if r["code"]}
    used = set()
    for f in feats:
        pr = f["properties"]; hit = None; how = ""
        if pr.get("code") and pr["code"].upper() in bycode: hit, how = bycode[pr["code"].upper()], "code"
        elif cc == "de" and pr.get("code"):
            for k in ("county", "municipality"):
                r = byid.get(f"{k}:de-{pr['code']}0000000")
                if r: hit, how = r, "code"; break
        if not hit and pr.get("iso"):
            r = byid.get("subdivision:" + pr["iso"].lower())
            if r and (lvl == "adm1" or r["id"] not in used): hit, how = r, "iso"
        if not hit:
            c = [r for r in byname.get(norm(pr["n"]), []) if r["id"] not in used]
            if len(c) == 1: hit, how = c[0], "name"
        if hit:
            pr["o"] = hit["id"]; used.add(hit["id"]); stats[how] += 1
        else: stats["none"] += 1
    elig = len(cand)
    return dict(stats), elig
def gz(obj):
    # Python 3.11+ gzip.compress(mtime=0) writes zlib's OS byte (3 on Linux).
    # GzipFile writes mtime 0, no name, and OS 255, matching packs already shipped.
    b = json.dumps(obj, separators=(",", ":"), ensure_ascii=False).encode()
    buf = io.BytesIO()
    with gzip.GzipFile(fileobj=buf, mode="wb", compresslevel=9, mtime=0, filename="") as f:
        f.write(b)
    return buf.getvalue()
def put(rel, data):
    h = hashlib.sha256(data).hexdigest()[:8]
    path = f"{rel}.{h}.json.gz"; open(f"{OUT}/{path}", "wb").write(data); return path
def bb(g):
    x0, y0, x1, y1 = g.bounds; return [round(x0, 3), round(y0, 3), round(x1, 3), round(y1, 3)]
idx = {"v": 1, "plans": {"adm1": "world-adm1-2026", "adm2": "world-adm2-2026"}, "c": {}}
report = {}
LINKS = []  # directory links stay out of the packs (packs depend on public sources only); loaded to Neon org_area
for cc2, i3, reg in ALL:
    cc = cc2.lower()
    a1 = simplify(cc, "adm1"); a2 = simplify(cc, "adm2")
    if not a1 and not a2: continue
    c = {"r": reg}; rep = {"region": reg}
    g1 = []
    if a1:
        rep["adm1"] = {"n": len(a1), "src": a1[0]["properties"]["src"]}
        rep["adm1"]["link"], rep["adm1"]["elig"] = link(cc, "adm1", a1)
        for f in a1:
            g = make_valid(shape(f["geometry"])); g1.append((f["properties"]["k"], g))
        feats = [{"type": "Feature", "properties": {k: v for k, v in (("k", f["properties"]["k"]), ("n", f["properties"]["n"])) if v}, "geometry": f["geometry"]} for f in a1]
        data = gz({"type": "FeatureCollection", "features": feats})
        c["a1"] = put(f"geo/world-adm1-2026/{cc}", data); rep["adm1"]["gz"] = len(data)
        c["u1"] = [[f["properties"]["k"], f["properties"]["n"], bb(g)] for f, (_, g) in zip(a1, g1)]
        LINKS.extend((cc, "adm1", f["properties"]["k"], f["properties"]["o"]) for f in a1 if f["properties"].get("o"))
    if a2:
        rep["adm2"] = {"n": len(a2), "src": a2[0]["properties"]["src"]}
        rep["adm2"]["link"], rep["adm2"]["elig"] = link(cc, "adm2", a2, frozenset(f["properties"].get("o") for f in (a1 or [])))
        par = collections.Counter(); low = 0
        for f in a2:
            g = make_valid(shape(f["geometry"])); best, share = None, 0.0
            if g1 and g.area > 0:
                for k, h in g1:
                    if not h.envelope.intersects(g): continue
                    s = h.intersection(g).area / g.area
                    if s > share: best, share = k, s
            if best and share >= 0.5: f["properties"]["p"] = best; par["ok"] += 1; low += share < 0.9
            else: par["none"] += 1
        LINKS.extend((cc, "adm2", f["properties"]["k"], f["properties"]["o"]) for f in a2 if f["properties"].get("o"))
        rep["adm2"]["parent"] = dict(par); rep["adm2"]["share_lt_0_9"] = low
        def fc(fs): return {"type": "FeatureCollection", "features": [{"type": "Feature", "properties": {k: v for k, v in (("k", f["properties"]["k"]), ("n", f["properties"]["n"]), ("p", f["properties"].get("p"))) if v}, "geometry": f["geometry"]} for f in fs]}
        data = gz(fc(a2))
        if len(data) <= SPLIT_GZ:
            c["a2"] = put(f"geo/world-adm2-2026/{cc}", data); rep["adm2"]["gz"] = len(data); rep["adm2"]["files"] = 1
        else:
            grp = collections.defaultdict(list)
            for f in a2: grp[f["properties"].get("p", "_")].append(f)
            c["a2p"] = {}; tot = 0
            for p, fs in sorted(grp.items()):
                d = gz(fc(fs)); tot += len(d); c["a2p"][p] = put(f"geo/world-adm2-2026/{cc}-{re.sub(r'[^a-z0-9]', '', p.lower())}", d)
            rep["adm2"]["gz"] = tot; rep["adm2"]["files"] = len(grp)
    idx["c"][cc] = c; report[cc] = rep
    print(cc, json.dumps(rep, ensure_ascii=False), flush=True)
json.dump(report, open(f"{OUT}/build-report.json", "w"), indent=1, ensure_ascii=False)
data = json.dumps(idx, separators=(",", ":"), ensure_ascii=False).encode()
p = f"wadm/index.{hashlib.sha256(data).hexdigest()[:8]}.json"; os.makedirs(f"{OUT}/wadm", exist_ok=True); open(f"{OUT}/{p}", "wb").write(data)
print("index", p, len(data))
open(f"{OUT}/wadm/current.json", "w").write(json.dumps({"index": p}))
open(f"{OUT}/links.tsv", "w").write("".join("\t".join(x) + "\n" for x in LINKS))
