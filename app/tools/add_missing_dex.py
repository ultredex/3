#!/usr/bin/env python3
"""dex088 (export layer, local DB read-only, no Neon, no web): add the US nonprofits (colleges, universities and other
IPEDS/Wikidata nonprofits) that the udx045 export's SUBSET left out to the snapshot's search index and profile shards.

An id that is already in the search index but missing from its profile shard is packed too (any country).
It is not appended to the index a second time. The publish stops if an index id still has no profile.

Cause (export_snapshot.py SUBSET): nonprofits were only exported when they had a location in DEFAULT_STATE (42, the
Pennsylvania mockup subset), so 3,386 of 3,585 US nonprofits (Harvard, MIT, Stanford ...) were never in search/dex.json.

This script writes NEW content-hashed files only (never through a hard link): search/dex, search/dex-head, topics,
p/<hh> shards it changes, members/<st> it changes, pts/<h> if any, then a new manifest; current.json and index.html are
replaced (unlink + write). Rows are appended at the end of the listing so every existing members index stays valid.
Usage: UDX_DB=udx_refine_20261109 python3 tools/add_missing_dex.py <public dir>
"""
import collections, gzip, csv, hashlib, io, json, os, re, subprocess, sys
from decimal import Decimal as _Dec, ROUND_HALF_UP as _HALF_UP
from pathlib import Path
from profile_shards import index_ids_missing_from_shards, missing_index_ids, shard_prefix

PUB = Path(sys.argv[1]).resolve()
DB = os.environ.get("UDX_DB", "udx_refine_20261109")
PG = os.environ.get("UDX_PG_BIN", "/workspace/ultredex/.mamba/envs/pg/bin/psql")
PACK = Path("/workspace/ultredex/static/points/org_location-establishment-main-20261029.tsv.gz")
KINDS = tuple(os.environ.get("UDX_KINDS", "nonprofit").split(","))
LABEL = os.environ.get("UDX_LABEL", "dex088")
NOTE = os.environ.get("UDX_NOTE", "dex088 US nonprofits (colleges) in search")

def q(sql):
    cmd = [PG, "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-qAt", "-v", "ON_ERROR_STOP=1", "-f", "-"]
    env = {k: v for k, v in os.environ.items() if not k.startswith("PG") and k != "DATABASE_URL"}
    r = subprocess.run(cmd, capture_output=True, text=True, env=env, input=f"begin transaction read only;\nselect row_to_json(t) from ({sql}) t;\ncommit;\n")
    if r.returncode: sys.exit("psql failed: " + r.stderr[:2000])
    return [json.loads(l) for l in r.stdout.splitlines() if l.strip()]

cur = json.loads((PUB / "current.json").read_text())
SNAP = PUB / cur["manifest"].lstrip("/").rsplit("/", 1)[0]
M = json.loads((PUB / cur["manifest"].lstrip("/")).read_text())

def rd(rel): return json.loads((SNAP / rel).read_bytes())

_WS = re.compile(r"\s{2,}|^\s|\s$|[\t\n\r\u00a0]")
def ws(v): return " ".join(v.split()) if isinstance(v, str) and _WS.search(v) else v
_MOJI = re.compile("[\u00c2-\u00f4][\u0080-\u00bf]")
def demoji(v):
    if not isinstance(v, str) or not _MOJI.search(v): return v
    try: return v.encode("latin-1").decode("utf-8")
    except (UnicodeEncodeError, UnicodeDecodeError): return v

def write(logical, obj):
    data = json.dumps(obj, separators=(",", ":"), ensure_ascii=False).encode()
    base, ext = os.path.splitext(logical)
    rel = f"{base}.{hashlib.sha256(data).hexdigest()[:8]}{ext or '.json'}"
    p = SNAP / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    if p.exists(): assert p.read_bytes() == data, rel
    else: p.write_bytes(data)
    return rel

def replace(path, data):
    if path.exists(): path.unlink()   # break any hard link to the source stage
    path.write_bytes(data)

def r5(v):
    d = _Dec(f"{float(v):.15g}").quantize(_Dec("0.00001"), rounding=_HALF_UP)
    return int(d) if d == d.to_integral_value() else float(d)

dex = rd(M["files_lazy"]["dex"])
have = {r["i"] for r in dex}
# Index membership is not a profile. udx046 has wikidata:Q2836957 in search/dex and not in p/fd.
_shard_keys = {}
for _hh, _rel in M["shards"].items():
    _shard_keys[_hh] = set(rd(_rel))
repair_ids = index_ids_missing_from_shards(dex, _shard_keys)
repair_set = set(repair_ids)
if repair_ids:
    print(f"index ids missing from profile shards: {len(repair_ids)} e.g. {', '.join(repair_ids[:8])}", file=sys.stderr)
n0 = len(dex)
STATES = {s["k"]: s["n"] for s in rd(M["files"]["geo_index"].replace(".json", ".boot.json"))["states"]} if (SNAP / M["files"]["geo_index"].replace(".json", ".boot.json")).exists() else {}
if not STATES:
    STATES = {s["k"]: s["n"] for s in rd(M["files"]["geo_index"])["states"]}
COUNTRY = {r["iso2"]: r["name"] for r in q("select iso2, name from dex.country")}

kl = ",".join(f"'{k}'" for k in KINDS)
def _sql_ids(ids):
    out = []
    for i in ids:
        if not isinstance(i, str) or not i or any(c in i for c in "'\\\0") or len(i) > 200:
            sys.exit(f"refusing unsafe entity id {i!r}")
        out.append("'" + i.replace("'", "''") + "'")
    return ",".join(out)
_org_from = """select o.nid, o.entity_id id, o.kind, k.label kind_label, k.family, o.name, o.name_local, o.country, o.admin1, o.state_fips,
   o.website, o.description, o.valid_from, o.valid_to, o.wikidata_q, o.lei, o.code_scheme, o.code, o.source_id, o.map_bbox::text bbox,
   o.meta->>'website' meta_website, par.entity_id parent_id, par.name parent_name, par.kind parent_kind,
   i.url_full thumb_url, i.license_id thumb_license, i.attribution thumb_attr, i.source_url thumb_src
 from dex.org_x o join dex.kind k on k.kind=o.kind left join dex.org_x par on par.nid=o.parent_nid
 left join dex.image_x i on i.image_id=o.thumb_image_id and i.public and coalesce(i.license_id,'')<>'fair-use' and i.url_full ~ '^https://' """
cand = q(_org_from + f"where o.country='us' and o.kind in ({kl}) order by o.nid")
if repair_set:
    seen = {o["id"] for o in cand}
    for i0 in range(0, len(repair_ids), 2000):
        for o in q(_org_from + f"where o.entity_id in ({_sql_ids(repair_ids[i0:i0+2000])}) order by o.nid"):
            if o["id"] not in seen:
                cand.append(o); seen.add(o["id"])
    still = [i for i in repair_ids if i not in seen]
    if still:
        sys.exit(f"index ids missing from profile shards and not in the local DB: {', '.join(still[:20])}")
orgs = [o for o in cand if o["id"] not in have or o["id"] in repair_set]
if not orgs:
    print("nothing to add"); sys.exit(0)
for o in orgs:
    for f in ("name", "description", "parent_name"): o[f] = demoji(o[f])
NID = {o["nid"]: o for o in orgs}
NEW_IDS = {o["id"] for o in orgs}
IN_SNAP = have | NEW_IDS
nl = ",".join(str(n) for n in NID)

REL = collections.defaultdict(list)
for r in q(f"""select r.child_nid c, r.parent_nid p, r.relation rel, r.ownership_pct pct, oc.entity_id cid, oc.name cname, op.entity_id pid, op.name pname
   from dex.org_relation r join dex.org oc on oc.nid=r.child_nid join dex.org op on op.nid=r.parent_nid
   where r.child_nid in ({nl}) or r.parent_nid in ({nl}) order by r.child_nid, r.ctid"""):
    if r["c"] in NID: REL[r["c"]].append({"rel": r["rel"], "dir": "up", "id": r["pid"], "name": demoji(r["pname"]), "pct": r["pct"], "from": None, "to": None})
    if r["p"] in NID: REL[r["p"]].append({"rel": r["rel"], "dir": "down", "id": r["cid"], "name": demoji(r["cname"]), "pct": r["pct"], "from": None, "to": None})
IDENT = collections.defaultdict(dict)
for r in q(f"""select i.nid, s.scheme, i.value from dex.org_ident i join dex.id_scheme s using(sch) where i.nid in ({nl})
  union all select nid, 'ipeds', substr(entity_id, 7) from dex.org where entity_id like 'ipeds:%' and nid in ({nl})
  union all select nid, 'cog_pid6', cog_pid6 from dex.org where cog_pid6 is not null and nid in ({nl})"""):
    IDENT[r["nid"]].setdefault(r["scheme"], r["value"])
ALIAS = collections.defaultdict(list)
for r in q(f"select nid, alias from dex.org_alias where nid in ({nl})"): ALIAS[r["nid"]].append(r["alias"])
TAGS = collections.defaultdict(set)
for r in q(f"select ot.nid, t.slug from dex.org_topic ot join dex.topic t using(topic_id) where ot.nid in ({nl})"):
    s = r["slug"].split("/", 1)[1] if "/" in r["slug"] else r["slug"]
    for tok in s.split(";"):
        tok = tok.strip().lower()
        if tok and not re.match(r"^q\d+$", tok): TAGS[r["nid"]].add(tok)
SOURCES = {r["source_id"]: r for r in q("select source_id, coalesce(title, publisher, source_id) as name, url from dex.source")}
AREAS = q(f"select nid from dex.org_area where nid in ({nl})")
assert not AREAS, "areas for added orgs are not handled (none expected)"

# points: DB rows (none for these orgs in the refine DB) + the static establishment pack the export reads
PTS = collections.defaultdict(list)
for r in q(f"""select l.nid, l.loc_id, l.lon, l.lat, l.name n, l.role r, f.state_fips s, l.county_geoid c, l.address a from dex.org_location l
   left join dex.admin1_fips f on f.state_fips=left(l.county_geoid,2) where not l.retracted and l.nid in ({nl})"""):
    PTS[r["nid"]].append({"loc_id": r["loc_id"], "x": r5(r["lon"] / 1e5), "y": r5(r["lat"] / 1e5), "n": r["n"], "s": r["s"], "c": r["c"]})
E2N = {o["id"]: o["nid"] for o in orgs}
with gzip.open(PACK, "rt", encoding="utf-8", newline="") as fh:
    for r in csv.DictReader(fh, delimiter="\t"):
        n = E2N.get(r["entity_id"])
        if n is None or r["retracted"] == "t": continue
        PTS[n].append({"loc_id": int(r["loc_id"]), "x": r5(r["lon"]), "y": r5(r["lat"]), "n": r["name"] or None, "s": r["state_fips"] or None, "c": r["county_geoid"] or None})
for v in PTS.values(): v.sort(key=lambda p: p["loc_id"])

def bbox_of(t):
    if not t: return None
    m = re.findall(r"-?\d+\.?\d*", t); return [round(float(x), 5) for x in m[:4]]

profiles, listing, county_add = {}, [], collections.defaultdict(lambda: collections.defaultdict(list))
pts_files = 0
for o in orgs:
    nid = o["nid"]; plist = PTS[nid]
    states, counties = set(), set()
    if o["state_fips"]: states.add(o["state_fips"])
    if o.get("parent_kind") == "county" and (o.get("parent_id") or "").startswith("county:"): counties.add(o["parent_id"].split(":")[1])
    for p in plist:
        if p["s"]: states.add(p["s"])
        if p["c"]: counties.add(p["c"])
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
    tags = sorted(TAGS[nid])
    ids = {}
    if o["wikidata_q"]: ids["wikidata"] = f"Q{o['wikidata_q']}"
    if o["lei"]: ids["lei"] = o["lei"]
    if o["code_scheme"]: ids[o["code_scheme"]] = o["code"]
    ids.update(IDENT[nid])
    thumb = {"url": o["thumb_url"], "license": o["thumb_license"], "attribution": o["thumb_attr"], "source_url": o["thumb_src"]} if o["thumb_url"] else None
    loc = STATES.get(o["state_fips"]) if o["state_fips"] else None
    if not loc: loc = "United States" if o["country"] == "us" else COUNTRY.get(o["country"], "")
    src = SOURCES.get(o["source_id"]) if o["source_id"] else None
    name = ws(o["name"])
    rec = {"id": o["id"], "type": "org", "kind": o["kind"], "kind_label": o["kind_label"], "family": o["family"], "name": name,
           **({"name_raw": o["name"]} if name != o["name"] else {}),
           "name_local": o["name_local"], "country": o["country"], "country_name": COUNTRY.get(o["country"]), "admin1": o["admin1"], "place": loc,
           "website": o["website"], "website_unverified": None if o["website"] else o["meta_website"], "description": o["description"], "thumb": thumb,
           "parent": {"id": o["parent_id"], "name": o["parent_name"], "in_snapshot": o["parent_id"] in IN_SNAP} if o["parent_id"] else None,
           "relations": [dict(r, in_snapshot=r["id"] in IN_SNAP) for r in REL[nid]][:60], "n_relations": len(REL[nid]),
           "aliases": ALIAS[nid][:20], "topics": [o["family"], f'{o["family"]}/{o["kind"]}'] + [f"tag:{t}" for t in tags],
           "ids": ids, "valid_from": o["valid_from"], "valid_to": o["valid_to"],
           "sources": [{"id": o["source_id"], "name": (src or {}).get("name"), "url": (src or {}).get("url")}] if o["source_id"] else [],
           "map": dict({"bbox": bbox, "n_points": len(plist), "areas": []}, **mp)}
    AX = M.get("id_alias_exact", {})
    for x in ([rec["parent"]] if rec["parent"] else []) + rec["relations"]:
        x["id"] = AX.get(x["id"], x["id"])
    profiles[o["id"]] = rec
    # Already in the search index: pack the missing profile only. A second index row would
    # still open nothing if this id is the one the shard lacked.
    if o["id"] in have:
        continue
    idx = n0 + len(listing)
    row = {"i": o["id"], "n": name, "k": o["kind"], "f": o["family"], "c": o["country"], "s": sorted(states) if len(states) < 60 else ["*"],
           "t": [f"tag:{t}" for t in tags], "th": thumb["url"] if thumb else None, "p": loc, "np": len(plist), "na": 0, "al": ALIAS[nid][:3]}
    if name != o["name"]: row["nr"] = o["name"]
    listing.append(row)
    for c in counties: county_add[c[:2]][c].append(idx)

new_dex = dex + listing
_packed = set()
for _keys in _shard_keys.values():
    _packed |= _keys
_packed |= set(profiles)
_still = missing_index_ids(new_dex, _packed)
if _still:
    sys.exit(f"refusing to publish: {len(_still)} index ids have no profile: {', '.join(_still[:12])}")

# 1. full index + head (head rows unchanged: nonprofits rank below the 120th default row; n = default list size)
M["files_lazy"]["dex"] = write("search/dex.json", new_dex)
head = rd(M["files"]["dex_head"]); head["n"] = len(new_dex)
M["files"]["dex_head"] = write("search/dex-head.json", head)
# 2. topics counts
kc = collections.Counter(f'{r["f"]}/{r["k"]}' for r in listing); fc = collections.Counter(r["f"] for r in listing)
topics = rd(M["files"]["topics"])
for t in topics:
    if t["slug"] in kc: t["n"] += kc[t["slug"]]
    elif t.get("level") == 1 and t["slug"] in fc and not t.get("lazy"): t["n"] += fc[t["slug"]]
assert all(any(t["slug"] == s for t in topics) for s in kc), kc
M["files"]["topics"] = write("topics.json", topics)
# 3. profile shards: new records + in_snapshot flags of existing records that point at an added org
flipped = 0; byshard = collections.defaultdict(dict)
for pid, rec in profiles.items(): byshard[shard_prefix(pid)][pid] = rec
for hh, rel in list(M["shards"].items()):
    recs = rd(rel); ch = False
    for r in recs.values():
        for x in ([r["parent"]] if r.get("parent") else []) + list(r.get("relations") or []) + list(r.get("orgs") or []):
            if isinstance(x, dict) and x.get("id") in NEW_IDS and x.get("in_snapshot") is False: x["in_snapshot"] = True; flipped += 1; ch = True
    if hh in byshard: recs.update(byshard.pop(hh)); ch = True
    if ch: M["shards"][hh] = write(f"p/{hh}.json", recs)
for hh, recs in byshard.items(): M["shards"][hh] = write(f"p/{hh}.json", recs)
# 4. county members
mem_changed = 0
for st, cs in county_add.items():
    m = rd(M["members"][st]) if st in M["members"] else {"dex": {}, "people": {}}
    for c, ix in cs.items(): m["dex"][c] = sorted(set(m["dex"].get(c, [])) | set(ix))
    M["members"][st] = write(f"members/{st}.json", m); mem_changed += 1
# 5. manifest bookkeeping
M["subset"]["dex"] = len(new_dex); M["counts"]["profiles"] += len(profiles); M["counts"]["orgs_db"] += len(listing)
M["build"] = M["build"] + " + " + NOTE
M[LABEL] = {"rule": f"{LABEL} adds every US {'/'.join(KINDS)} row from the local DB (" + DB + ") not already listed, appended after the existing rows. An index id with no profile shard is packed from that id (any country) and is not appended again.",
               "added": len(listing), "repaired_profiles": len(repair_set), "by_kind": dict(kc), "points": sum(len(v) for v in PTS.values()), "pts_files": pts_files, "in_snapshot_flipped": flipped, "members_files": mem_changed}
mb = json.dumps(M, separators=(",", ":"), ensure_ascii=False).encode()
mfn = f"manifest.{hashlib.sha256(mb).hexdigest()[:8]}.json"
(SNAP / mfn).write_bytes(mb)
cur[f"manifest_{LABEL}_base"] = cur["manifest"]; cur["manifest"] = "/" + str((SNAP / mfn).relative_to(PUB))
replace(PUB / "current.json", json.dumps(cur, separators=(",", ":")).encode())
print(json.dumps(M[LABEL]), "manifest", cur["manifest"], "index rows", n0, "->", len(new_dex))
