#!/usr/bin/env python3
"""dex089 (export layer, local DB read-only, box data only, no Neon, no web): global name search beyond the Dex index.

Writes, into the current snapshot (NEW content-hashed files only, never through a hard link):
  gx/<b>.<h>.json  64 name-only search buckets. A row is listed under the first 2 normalized characters of its name and of
                   every word in it (the only strings a real search match can start with), so a query loads one bucket
                   (~tens of KB) on its 2nd character. Row: [id, name, kind#, place#, big, aliases?]; rows are in importance
                   order (population from GeoNames cities1000 on the box, matched by code or name+bbox).
  px/<hh>.<h>.json  profiles of the DB orgs that had none (US school districts outside PA, non-US orgs), sha1(id)[:2]
                   shards like p/, read only when a profile is not in p/ or a lazy file.
Rows covered: every lazy_muni row (US places/county subdivisions, Canada, world) not already a Dex row, plus the px orgs.
Then a NEW manifest (M.gx) and current.json. Usage: UDX_DB=udx_refine_20261109 python3 tools/gx_build.py <public dir>
"""
import collections, gzip, csv, hashlib, json, os, re, subprocess, sys, unicodedata
from decimal import Decimal as _Dec, ROUND_HALF_UP as _HALF_UP
from pathlib import Path

PUB = Path(sys.argv[1]).resolve()
DB = os.environ.get("UDX_DB", "udx_refine_20261109")
PG = os.environ.get("UDX_PG_BIN", "/workspace/ultredex/.mamba/envs/pg/bin/psql")
PACK = Path("/workspace/ultredex/static/points/org_location-establishment-main-20261029.tsv.gz")
GN = Path("/workspace/ultredex/raw/geonames-2026-11-01/cities1000.txt")
NB = 256; BIG = 100000; PXB = 10  # px shard = first PXB bits of sha1(id)
SKIP_KINDS = ("nation", "territory", "province")  # countries/territories/provinces: world + Canada lazy files already have them

def q(sql):
    cmd = [PG, "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-qAt", "-v", "ON_ERROR_STOP=1", "-f", "-"]
    env = {k: v for k, v in os.environ.items() if not k.startswith("PG") and k != "DATABASE_URL"}
    r = subprocess.run(cmd, capture_output=True, text=True, env=env, input=f"begin transaction read only;\nselect row_to_json(t) from ({sql}) t;\ncommit;\n")
    if r.returncode: sys.exit("psql failed: " + r.stderr[:2000])
    return [json.loads(l) for l in r.stdout.splitlines() if l.strip()]

cur = json.loads((PUB / "current.json").read_text())
SNAP = PUB / cur["manifest"].lstrip("/").rsplit("/", 1)[0]
M = json.loads((PUB / cur["manifest"].lstrip("/")).read_text())
def rd(rel):
    b = (SNAP / rel).read_bytes()
    return json.loads(gzip.decompress(b) if rel.endswith(".gz") else b)
def write(logical, obj):
    data = json.dumps(obj, separators=(",", ":"), ensure_ascii=False).encode()
    base, ext = os.path.splitext(logical)
    rel = f"{base}.{hashlib.sha256(data).hexdigest()[:8]}{ext or '.json'}"
    p = SNAP / rel; p.parent.mkdir(parents=True, exist_ok=True)
    if p.exists(): assert p.read_bytes() == data, rel
    else: p.write_bytes(data)
    return rel
def replace(path, data):
    if path.exists(): path.unlink()
    path.write_bytes(data)
def r5(v):
    d = _Dec(f"{float(v):.15g}").quantize(_Dec("0.00001"), rounding=_HALF_UP)
    return int(d) if d == d.to_integral_value() else float(d)
_WS = re.compile(r"\s{2,}|^\s|\s$|[\t\n\r\u00a0]")
def ws(v): return " ".join(v.split()) if isinstance(v, str) and _WS.search(v) else v
_MOJI = re.compile("[\u00c2-\u00f4][\u0080-\u00bf]")
def demoji(v):
    if not isinstance(v, str) or not _MOJI.search(v): return v
    try: return v.encode("latin-1").decode("utf-8")
    except (UnicodeEncodeError, UnicodeDecodeError): return v

# same normalization as core/search.ts normRaw + splitNorm
FOLD_EXTRA = {"ø": "o", "æ": "ae", "œ": "oe", "ß": "ss", "ł": "l", "đ": "d", "ð": "d", "þ": "th", "ı": "i", "ħ": "h"}
def norm(s):
    s = s.strip().lower()
    if re.search(r"[^\x00-\x7f]", s):
        s = "".join(c for c in unicodedata.normalize("NFD", s) if not unicodedata.combining(c))
        s = "".join(FOLD_EXTRA.get(c, c) for c in s)
    s = s.replace(".", ""); s = re.sub(r"\s+", " ", s)
    return s
def words(n): return [w for w in re.split(r"[^a-z0-9]+", n) if w]
# generic type words are not word keys (a name that starts with one still has its name key)
STOP = set("saint sainte st ste stadt markt gemeinde landeshauptstadt hansestadt kreisfreie ccd city town township village borough cdp county school schools district unified elementary secondary union high public independent consolidated municipality parish council of the and de du la le les des sur sous en et am an der im bei ob upon".split())
def strs_of(name, aliases):  # every string a real match can start with (whole name, aliases, non-type words)
    out = set()
    for s in [name, *aliases]:
        n = norm(s)
        if n: out.add(n)
        for w in words(n):
            if w not in STOP: out.add(w)
    return out
SPLIT = set(); LIMIT = 1500
def key_of(s):  # q[:3], lengthened while that prefix is split (client: same loop over M.gx.split)
    k = s[:3]
    while k in SPLIT and len(s) > len(k): k = s[:len(k) + 1]
    return k
def keys_of(name, aliases): return {key_of(x) for x in strs_of(name, aliases)}
def bucket(k): return int(hashlib.sha1(k.encode()).hexdigest()[:8], 16) % NB

# ---------------------------------------------------------------- inputs
dex = rd(M["files_lazy"]["dex"]); DEXID = {r["i"] for r in dex}
LZ = []; LZID = set(); LZALIAS = {}
for k, rel in M["lazy_muni"].items():
    j = rd(rel)
    for r in j["rows"]:
        if r["i"] not in LZID: LZID.add(r["i"]); LZ.append(r)
    LZALIAS.update(j.get("alias", {}))
STATES = {s["k"]: s for s in rd(M["files"]["geo_index"].replace(".json", ".boot.json"))["states"]}
COUNTRY = {r["iso2"]: r["name"] for r in q("select iso2, name from dex.country")}
WORLD = {r["i"].split(":")[1]: r for r in LZ if r["i"].startswith("country:")}
print("dex", len(DEXID), "lazy rows", len(LZ), "world", len(WORLD), file=sys.stderr)

# ---------------------------------------------------------------- px orgs (profiles that do not exist yet)
cand = q(f"""select o.nid, o.entity_id id, o.kind, k.label kind_label, k.family, o.name, o.name_local, o.country, o.admin1, o.state_fips,
   o.website, o.description, o.valid_from, o.valid_to, o.wikidata_q, o.lei, o.code_scheme, o.code, o.source_id, o.map_bbox::text bbox,
   o.meta->>'website' meta_website, par.entity_id parent_id, par.name parent_name, par.kind parent_kind, par.country parent_country,
   i.url_full thumb_url, i.license_id thumb_license, i.attribution thumb_attr, i.source_url thumb_src
 from dex.org_x o join dex.kind k on k.kind=o.kind left join dex.org_x par on par.nid=o.parent_nid
 left join dex.image_x i on i.image_id=o.thumb_image_id and i.public and coalesce(i.license_id,'')<>'fair-use' and i.url_full ~ '^https://'
 where o.kind not in ({",".join(f"'{k}'" for k in SKIP_KINDS)}) order by o.nid""")
orgs = [o for o in cand if o["id"] not in DEXID and o["id"] not in LZID and o["id"] not in LZALIAS
        and (o["country"] != "us" or o["kind"].startswith("school_") or o["kind"] in ("municipality", "township", "subdivision", "company", "brand", "nonprofit"))]
for o in orgs:
    for f in ("name", "description", "parent_name"): o[f] = demoji(o[f])
NID = {o["nid"]: o for o in orgs}; NEW_IDS = {o["id"] for o in orgs}
print("px orgs", len(orgs), collections.Counter((o["country"] == "us", o["kind"]) for o in orgs).most_common(), file=sys.stderr)
def pid_map(i):  # parent/relation ids: DB nation:xx -> world country:xx row
    m = re.match(r"^nation:([a-z]{2})$", i or "")
    if m and m.group(1) in WORLD: return f"country:{m.group(1)}"
    if i == "nation:us": return "country:us"
    return LZALIAS.get(i, i)
IN_SNAP = DEXID | LZID | NEW_IDS | {"country:us"}
nl_all = list(NID)
def chunks(a, n=20000):
    for i in range(0, len(a), n): yield a[i:i + n]
REL = collections.defaultdict(list); IDENT = collections.defaultdict(dict); ALIAS = collections.defaultdict(list); TAGS = collections.defaultdict(set); PTS = collections.defaultdict(list)
for part in chunks(nl_all):
    nl = ",".join(map(str, part))
    for r in q(f"""select r.child_nid c, r.parent_nid p, r.relation rel, r.ownership_pct pct, oc.entity_id cid, oc.name cname, op.entity_id pid, op.name pname
       from dex.org_relation r join dex.org oc on oc.nid=r.child_nid join dex.org op on op.nid=r.parent_nid
       where r.child_nid in ({nl}) or r.parent_nid in ({nl}) order by r.child_nid, r.ctid"""):
        if r["c"] in NID: REL[r["c"]].append({"rel": r["rel"], "dir": "up", "id": r["pid"], "name": demoji(r["pname"]), "pct": r["pct"]})
        if r["p"] in NID: REL[r["p"]].append({"rel": r["rel"], "dir": "down", "id": r["cid"], "name": demoji(r["cname"]), "pct": r["pct"]})
    for r in q(f"""select i.nid, s.scheme, i.value from dex.org_ident i join dex.id_scheme s using(sch) where i.nid in ({nl})
      union all select nid, 'cog_pid6', cog_pid6 from dex.org where cog_pid6 is not null and nid in ({nl})"""):
        IDENT[r["nid"]].setdefault(r["scheme"], r["value"])
    for r in q(f"select nid, alias from dex.org_alias where nid in ({nl})"): ALIAS[r["nid"]].append(r["alias"])
    for r in q(f"select ot.nid, t.slug from dex.org_topic ot join dex.topic t using(topic_id) where ot.nid in ({nl})"):
        s = r["slug"].split("/", 1)[1] if "/" in r["slug"] else r["slug"]
        for tok in s.split(";"):
            tok = tok.strip().lower()
            if tok and not re.match(r"^q\d+$", tok): TAGS[r["nid"]].add(tok)
    for r in q(f"""select l.nid, l.loc_id, l.lon, l.lat, l.name n from dex.org_location l where not l.retracted and l.nid in ({nl})"""):
        PTS[r["nid"]].append({"loc_id": r["loc_id"], "x": r5(r["lon"] / 1e5), "y": r5(r["lat"] / 1e5), "n": r["n"]})
E2N = {o["id"]: o["nid"] for o in orgs}
with gzip.open(PACK, "rt", encoding="utf-8", newline="") as fh:
    for r in csv.DictReader(fh, delimiter="\t"):
        n = E2N.get(r["entity_id"])
        if n is None or r["retracted"] == "t": continue
        PTS[n].append({"loc_id": int(r["loc_id"]), "x": r5(r["lon"]), "y": r5(r["lat"]), "n": r["name"] or None})
for v in PTS.values(): v.sort(key=lambda p: p["loc_id"])
SOURCES = {r["source_id"]: r for r in q("select source_id, coalesce(title, publisher, source_id) as name, url from dex.source")}
AREAS = collections.defaultdict(list)
for part in chunks(nl_all):
    for r in q(f"""select a.nid, a.role, u.unit_key, p.slug plan, u.name from dex.org_area a join dex.geo_unit u using(unit_id) join dex.geo_plan p on p.plan_id=u.plan_id where a.nid in ({",".join(map(str, part))})"""):
        AREAS[r["nid"]].append(r)

def bbox_of(t):
    if not t: return None
    m = re.findall(r"-?\d+\.?\d*", t); return [round(float(x), 5) for x in m[:4]]

def prune(d):  # drop empty optional keys (the app treats a missing key like null)
    return {k: v for k, v in d.items() if v not in (None, [], {}, "") or k in ("id", "name", "map")}

profiles = {}; pts_files = 0; GEOM = M.get("geo", {})
for o in orgs:
    nid = o["nid"]; plist = PTS[nid]
    raw = {}
    for i, p in enumerate(plist):
        t = ws(p["n"])
        if t != p["n"]: raw[str(i)] = p["n"]; p["n"] = t
    if len(plist) <= 200:
        mp = {"points": [[p["x"], p["y"], p["n"] or ""] for p in plist], **({"points_raw": raw} if raw else {})}
    else:
        xs = [int(round(p["x"] * 1e5)) for p in plist]; ys = [int(round(p["y"] * 1e5)) for p in plist]
        h = hashlib.sha1(o["id"].encode()).hexdigest()[:12]
        rel = write(f"pts/{h}.json", {"id": o["id"], "scale": 1e5, "n": len(plist), "dx": [xs[0]] + [xs[i] - xs[i-1] for i in range(1, len(xs))], "dy": [ys[0]] + [ys[i] - ys[i-1] for i in range(1, len(ys))]})
        mp = {"points": [], "points_ref": rel}; pts_files += 1
    bbox = bbox_of(o["bbox"])
    if not bbox and plist:
        xs = [p["x"] for p in plist]; ys = [p["y"] for p in plist]; bbox = [min(xs), min(ys), max(xs), max(ys)]
    areas = []
    for a in AREAS[nid]:
        shp = f'{a["plan"]}/{o["state_fips"]}' if o["state_fips"] and f'{a["plan"]}/{o["state_fips"]}' in GEOM else None
        areas.append({"plan": a["plan"], "key": a["unit_key"], "role": a["role"], "name": a["name"], **({"shape": shp} if shp else {}), "bbox": None})
    tags = sorted(TAGS[nid]); ids = {}
    if o["wikidata_q"]: ids["wikidata"] = f"Q{o['wikidata_q']}"
    if o["lei"]: ids["lei"] = o["lei"]
    if o["code_scheme"]: ids[o["code_scheme"]] = o["code"]
    ids.update(IDENT[nid])
    thumb = {"url": o["thumb_url"], "license": o["thumb_license"], "attribution": o["thumb_attr"], "source_url": o["thumb_src"]} if o["thumb_url"] else None
    st = STATES.get(o["state_fips"]) if o["state_fips"] else None
    loc = st["n"] if st else ("United States" if o["country"] == "us" else COUNTRY.get(o["country"], "") or "")
    if o["country"] != "us" and o.get("parent_name") and o.get("parent_kind") not in ("nation",) and o["parent_name"] != loc:
        loc = f'{o["parent_name"]}, {loc}' if loc else o["parent_name"]
    src = SOURCES.get(o["source_id"]) if o["source_id"] else None
    name = ws(o["name"]); par = pid_map(o["parent_id"]) if o["parent_id"] else None
    RELS, seenr = [], set()
    for r in REL[nid]:
        k = (r["rel"], r["dir"], r["id"])
        if k in seenr: continue
        seenr.add(k); x = dict(r, id=pid_map(r["id"]), in_snapshot=pid_map(r["id"]) in IN_SNAP)
        if x["pct"] is None: del x["pct"]
        RELS.append(x)
    rec = {"id": o["id"], "kind": o["kind"], "kind_label": o["kind_label"], "family": o["family"], "name": name,
           "name_raw": o["name"] if name != o["name"] else None, "name_local": o["name_local"], "country": o["country"],
           "country_name": COUNTRY.get(o["country"]) or ("World" if o["country"] == "zz" else None), "admin1": o["admin1"], "place": loc,
           "website": o["website"], "website_unverified": None if o["website"] else o["meta_website"], "description": o["description"], "thumb": thumb,
           "parent": {"id": par, "name": o["parent_name"], "in_snapshot": par in IN_SNAP} if par else None,
           "relations": RELS[:60], "n_relations": len(RELS) or None,
           "aliases": ALIAS[nid][:20], "topics": [o["family"], f'{o["family"]}/{o["kind"]}'] + [f"tag:{t}" for t in tags],
           "ids": ids, "valid_from": o["valid_from"], "valid_to": o["valid_to"],
           "sources": [{"id": o["source_id"], "name": (src or {}).get("name"), "url": (src or {}).get("url")}] if o["source_id"] else [],
           "map": dict({"bbox": bbox, "n_points": len(plist), "areas": areas}, **mp)}
    profiles[o["id"]] = prune(rec)
    o["_loc"] = loc; o["_np"] = len(plist); o["_bbox"] = bbox; o["_th"] = thumb["url"] if thumb else None

byshard = collections.defaultdict(dict)
def pxkey(i): return f"{int(hashlib.sha1(i.encode()).hexdigest()[:3], 16) >> (12 - PXB):03x}"
for pid, rec in profiles.items(): byshard[pxkey(pid)][pid] = rec
PX = {hh: write(f"px/{hh}.json", recs) for hh, recs in sorted(byshard.items())}

# ---------------------------------------------------------------- importance (GeoNames cities1000 population, box copy)
GNBY = collections.defaultdict(list); GNCODE = {}
with open(GN, encoding="utf-8") as fh:
    for line in fh:
        c = line.rstrip("\n").split("\t")
        if c[6] != "P": continue
        pop = int(c[14] or 0); cc = c[8].lower(); rec = (float(c[4]), float(c[5]), pop, norm(c[1]), norm(c[2]))
        GNBY[cc].append(rec)
        if cc in ("fr", "de") and c[13]: GNCODE[(cc, c[13])] = max(GNCODE.get((cc, c[13]), 0), pop)
# grid per country for bbox lookups
GRID = collections.defaultdict(list)
for cc, lst in GNBY.items():
    for r in lst: GRID[(cc, int(r[0] // 1), int(r[1] // 1))].append(r)
def contains_word(hay, needle):
    return needle and re.search(r"(^| )" + re.escape(needle) + r"( |$)", hay) is not None
def pop_bbox(cc, b, name):
    if not b: return 0
    w, s, e, n = b; nn = " ".join(words(norm(name))); best = 0
    for la in range(int(s // 1), int(n // 1) + 1):
        for lo in range(int(w // 1), int(e // 1) + 1):
            for r in GRID.get((cc, la, lo), ()):
                if s <= r[0] <= n and w <= r[1] <= e and r[2] > best:
                    if contains_word(nn, " ".join(words(r[3]))) or contains_word(nn, " ".join(words(r[4]))): best = r[2]
    return best
def pop_name(cc, name):
    nn = norm(name); return max((r[2] for r in GNBY.get(cc, ()) if r[3] == nn or r[4] == nn), default=0)
GN_NAME = collections.defaultdict(int)
for cc in ("gb",):
    for r in GNBY[cc]: GN_NAME[(cc, r[4])] = max(GN_NAME[(cc, r[4])], r[2])

KIND_RANK = {"country": 9, "province_territory": 8, "subdivision": 7, "municipality": 5, "census_place": 4, "township": 4, "census_subdivision": 4,
             "census_cousub": 3, "census_division": 3, "local_authority": 3, "county": 3, "intermunicipal": 2, "parish": 2, "school_unified": 2,
             "school_elementary": 1, "school_secondary": 1, "company": 1, "brand": 1, "federal_electoral_district": 1}
rows = []  # (sortkey, row, keys)
for r in LZ:
    if r["i"] in DEXID: continue
    cc = "us" if not r["lz"].startswith("ca-") and r["lz"] != "world" else ("ca" if r["lz"].startswith("ca-") else None)
    pop = 0; big = 0
    if r["lz"] == "world" or r["k"] == "province_territory": pop = 10**9; big = 1  # countries, provinces: "big" by kind
    elif cc and r["k"] in ("municipality", "township", "census_place", "census_cousub", "census_subdivision") and r.get("b"):
        pop = pop_bbox(cc, r["b"], r["n"]); big = int(pop >= BIG and r["k"] != "census_cousub")
    rows.append(((-big, -KIND_RANK.get(r["k"], 0) * (pop == 0), -pop, len(r["n"]), r["n"]), dict(i=r["i"], n=r["n"], k=r["k"], f=r["f"], p=r.get("p") or "", x=r.get("x") or "", al=r.get("al") or [], big=big, pop=pop)))
for o in orgs:
    pop = 0; big = 0; cc = o["country"]
    m = re.match(r"^municipality:fr-(\w+)$", o["id"]) or re.match(r"^municipality:de-(\d{12})$", o["id"])
    if m:
        code = m.group(1) if cc == "fr" else m.group(1)[:5] + m.group(1)[9:]
        pop = GNCODE.get((cc, code), 0); big = int(pop >= BIG)
    elif o["kind"] in ("municipality", "township") and o["_bbox"]:
        pop = pop_bbox(cc, o["_bbox"], o["name"]); big = int(pop >= BIG)
    elif o["kind"] == "subdivision": big = 1  # ISO 3166-2 first-level subdivisions (Tokyo, Bayern, Scotland): "big" by kind
    elif cc == "gb" and o["kind"] in ("parish", "local_authority"):
        pop = GN_NAME.get((cc, norm(o["name"])), 0)  # name-only match: ordering only, never "big"
    rows.append(((-big, -KIND_RANK.get(o["kind"], 0) * (pop == 0), -pop, len(o["name"]), o["name"]),
                 dict(i=o["id"], n=ws(o["name"]), k=o["kind"], f=o["family"], p=o["_loc"], x="", al=[a for a in ALIAS[o["nid"]][:3] if a], big=big, pop=pop)))
rows.sort(key=lambda t: t[0])
print("gx rows", len(rows), "big", sum(r[1]["big"] for r in rows), file=sys.stderr)

# ---------------------------------------------------------------- buckets
STRS = [strs_of(r["n"], r["al"]) for _, r in rows]
for _ in range(8):
    cnt = collections.Counter(k for ss in STRS for k in {key_of(x) for x in ss})
    big_keys = {k for k, c in cnt.items() if c > LIMIT and k not in SPLIT}
    if not big_keys: break
    SPLIT |= big_keys
print("split prefixes", len(SPLIT), sorted(SPLIT)[:40], file=sys.stderr)
B = [dict(k=[], kx={}, p=[], px={}, r=[], x=collections.defaultdict(list)) for _ in range(NB)]
for _, r in rows:
    for key in sorted(keys_of(r["n"], r["al"])):
        b = B[bucket(key)]
        if not b["r"] or b["r"][-1][0] != r["i"]:
            kk = (r["k"], r["f"], r["x"])
            if kk not in b["kx"]: b["kx"][kk] = len(b["k"]); b["k"].append(list(kk))
            if r["p"] not in b["px"]: b["px"][r["p"]] = len(b["p"]); b["p"].append(r["p"])
            row = [r["i"], r["n"], b["kx"][kk], b["px"][r["p"]], r["big"]]
            if r["al"]: row.append(r["al"])
            b["r"].append(row)
        b["x"][key].append(len(b["r"]) - 1)
files = []
for n, b in enumerate(B):
    files.append(write(f"gx/{n:02x}.json", {"k": b["k"], "p": b["p"], "r": b["r"], "x": {k: v for k, v in sorted(b["x"].items())}}))
labels = {r["kind"]: r["label"] for r in q("select kind, label from dex.kind")}
GXI = write("gx/index.json", {"b": files, "px": PX})  # bucket + px file names: loaded on search focus, not at boot
M["gx"] = {"v": 1, "nb": NB, "key": "sha1(first 3 normalized chars of the name or a non-type word)[:8] mod nb", "pxb": PXB, "index": GXI, "split": sorted(SPLIT),
           "labels": {f'{o["family"]}/{o["kind"]}': labels.get(o["kind"], o["kind"]) for o in orgs},
           "rows": len(rows), "px_profiles": len(profiles), "pts_files": pts_files,
           "by": dict(collections.Counter(("us/" if r[1]["i"].startswith(("muni:", "town:", "school:")) else "") + r[1]["k"] for r in rows)),
           "rule": "dex089: lazy_muni rows not in the Dex index + DB orgs with no profile (US school districts outside PA, non-US); importance = GeoNames cities1000 population (box copy 2026-11-01)"}
M["build"] = M["build"] + " + dex089 global name search (gx) + px profiles"
mb = json.dumps(M, separators=(",", ":"), ensure_ascii=False).encode()
mfn = f"manifest.{hashlib.sha256(mb).hexdigest()[:8]}.json"; (SNAP / mfn).write_bytes(mb)
cur["manifest_dex089_base"] = cur["manifest"]; cur["manifest"] = "/" + str((SNAP / mfn).relative_to(PUB))
replace(PUB / "current.json", json.dumps(cur, separators=(",", ":")).encode())
tot = sum((SNAP / f).stat().st_size for f in files); pxt = sum((SNAP / f).stat().st_size for f in PX.values())
print(json.dumps({"gx_rows": len(rows), "big": sum(r[1]["big"] for r in rows), "gx_bytes": tot, "gx_max": max((SNAP / f).stat().st_size for f in files), "px_profiles": len(profiles), "px_bytes": pxt, "pts_files": pts_files, "manifest": cur["manifest"]}))
json.dump([[r[1]["i"], r[1]["n"], r[1]["k"], r[1]["p"], r[1]["pop"], r[1]["big"]] for r in rows], open("/tmp/gx/rows.json", "w"))
