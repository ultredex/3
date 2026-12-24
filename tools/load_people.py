#!/usr/bin/env python3
"""Load the app's people directory (2,933 people, no votes) into dex.person / person_ident / person_role (+ dex.image thumbs).

Reuses tools/export_snapshot.py's people block verbatim (exec'd from the main app copy) with the same source files in
/workspace/people, so the DB holds exactly the people that search/people.json lists. Emits SQL on stdout:
    python3 tools/load_people.py | psql -d ultredex_main -v ON_ERROR_STOP=1 -qf -
Idempotent: one transaction replaces only person-owned rows (dex.person cascade + dex.image where pid is not null) with
explicit, deterministic ids. Thumbnails only where the licence is public domain / US-gov / CC0 (others null).
person_location is left empty: the sources hold no addresses or points for people.
"""
import collections, csv, gzip, io, json, os, re, sys
from pathlib import Path

EXPORTER = Path(os.environ.get("UDX_EXPORTER", "/workspace/ultredex/app/tools/export_snapshot.py"))
PEOPLE = Path("/workspace/people")
R2S = Path("/workspace/ultredex/r2s-copy")
GEO = Path("/workspace/ultredex/geo")
TILES = Path("/workspace/deploy/assets-v3027/tiles")
src = EXPORTER.read_text()

# constants the people block needs, taken from the exporter itself
g = {"__name__": "people_block", "Path": Path, "PEOPLE": PEOPLE, "R2S": R2S, "csv": csv, "re": re, "collections": collections}
for name in ("ABBR", "CYCLE_PLAN", "CD_PLANS"):
    m = re.search("^" + name + r" = .*?(?=^[^\s}])", src, re.S | re.M)
    exec(m.group(0), g)
g["FIPS_BY_ABBR"] = {v: k for k, v in g["ABBR"].items()}

# CD_KEYS exactly as the exporter derives them (Geo s002 features with an index row; older plans from the v3 tiles copy)
def geo_keys(d, stem, pres):
    idx = set()
    for r in csv.DictReader(open(GEO / d / f"{stem}_index.csv", encoding="utf-8")):
        pm = next((x for x in pres if r["id"].startswith(x)), None)
        if pm:
            idx.add(r["id"][len(pm):])
    gj = json.load(gzip.open(GEO / d / f"{stem}_s002.geojson.gz", "rt"))
    return {f["properties"].get("geoid") for f in gj["features"]} & idx
CD_KEYS = {"us-cd-118": geo_keys("cd/cd118", "ushouse_cd118", ("cd118:", "cd:")),
           "us-cd-119": geo_keys("cd/cd119", "ushouse_cd119", ("cd119:", "cd:"))}
for plan, fn in g["CD_PLANS"].items():
    CD_KEYS[plan] = {f["properties"]["geoid"] for f in json.load(open(TILES / fn))["features"]}
g["CD_KEYS"] = CD_KEYS

block = re.search(r"^# -+ People \(no vote data\).*?(?=^# person <-> county overlap)", src, re.S | re.M).group(0)
exec(block, g)
persons = g["persons"]
print(f"people {len(persons)}", file=sys.stderr)

# same order as people.json (surname key), so pid = position + 1 is stable
def surname_key(name):
    w = [x for x in name.replace(",", " ").split() if x.lower().rstrip(".") not in ("jr", "sr", "ii", "iii", "iv", "v")]
    return (w[-1] if w else name).lower() + " " + name.lower()
order = sorted(persons.items(), key=lambda kv: surname_key(kv[1]["name"]))
for _, p in order:
    p["roles"].sort(key=lambda r: (r.get("cycle") or int((r.get("from") or "0")[:4])), reverse=True)

LEG_NAME = {p["id"]["bioguide"]: p["name"] for p in g["leg"] if p["id"].get("bioguide")}
SRC_ID = {"terms": "congress-legislators-812cc507", "house_cands": "fec-86d24783", "senate_cands": None}
SRC_BY_NAME = {v["name"]: SRC_ID[k] for k, v in g["PEOPLE_SRC"].items()}
FREE = ("pd", "cc0-1.0")  # public domain (incl. US-government works) or CC0

def lic_of(t):
    l = (t or {}).get("license", "").lower()
    return "pd" if l in ("pd", "us-gov", "public domain") else ("cc0-1.0" if l.startswith("cc0") else None)

def c(v):
    if v is None:
        return r"\N"
    return str(v).replace("\\", "\\\\").replace("\t", "\\t").replace("\n", "\\n").replace("\r", "\\r")

def row(*vals):
    return "\t".join(c(v) for v in vals) + "\n"

out = io.StringIO()
w = out.write
w("\\set ON_ERROR_STOP on\nbegin;\nset constraints all deferred;\n")
w("delete from dex.image where pid is not null;\ndelete from dex.person;\n")
w("create temp table _ppl(pid int, person_id text, name text, given text, middle text, family text, suffix text, nick text,"
  " website text, img int, source_id text) on commit drop;\n")
w("create temp table _img(img int, pid int, url text, license_id text, attribution text, source_url text) on commit drop;\n")
w("create temp table _role(role_id int, pid int, role_type text, office text, org text, plan text, unit_key text, state_fips text,"
  " party text, cycle int, status text, valid_from date, valid_to date, source_id text) on commit drop;\n")
w("create temp table _ident(scheme text, value text, pid int) on commit drop;\n")

ppl, img, roles, idents = [], [], [], []
lic = collections.Counter()
rid = 0
for n, (pid_s, p) in enumerate(order, 1):
    nm = LEG_NAME.get(p["ids"].get("bioguide"), {})
    t = p["thumb"]; L = lic_of(t)
    lic[L or ("none" if not t else "excluded:" + t["license"])] += 1
    imgn = None
    if t and L in FREE:
        imgn = len(img) + 1
        img.append(row(imgn, n, t["url"], L, t.get("attribution"), t.get("source_url")))
    srcs = [SRC_BY_NAME.get(s["name"]) for s in p["sources"]]
    ppl.append(row(n, pid_s, " ".join(p["name"].split()),  # exporter ws_norm rule
                   nm.get("first"), nm.get("middle"), nm.get("last"), nm.get("suffix"), nm.get("nickname"),
                   p["website"], imgn, next((s for s in srcs if s), None)))
    for k, v in sorted(p["ids"].items()):
        idents.append(row("bioguide" if k == "bioguide" else "fec_cand", v, n))
    for r in p["roles"]:
        rid += 1
        office = r["office"]
        src = SRC_ID["terms"] if r["role"] == "office_term" else (SRC_ID["house_cands"] if office == "us_house" else None)
        status = ("current" if r.get("current") else "former") if r["role"] == "office_term" else None
        roles.append(row(rid, n, r["role"], office, "us-house" if office == "us_house" else "us-senate", r.get("plan"), r.get("key"),
                         g["FIPS_BY_ABBR"].get(r["state"]), r.get("party"), r.get("cycle"), status, r.get("from"), r.get("to"), src))

for tbl, rows in (("_ppl", ppl), ("_img", img), ("_role", roles), ("_ident", idents)):
    w(f"copy {tbl} from stdin;\n"); w("".join(rows)); w("\\.\n")

w("""
create temp table _base on commit drop as select coalesce(max(image_id),0) b from dex.image;
insert into dex.person (pid, person_id, name, given_name, middle_name, family_name, suffix, nickname, country, website, thumb_image_id, source_id, updated_at)
  overriding system value
  select pid, person_id, name, given, middle, family, suffix, nick, 'us', website, img + (select b from _base), source_id, '2026-10-20' from _ppl order by pid;
insert into dex.image (image_id, pid, role, url, license_id, attribution, source_url, public, is_trademark, retrieved_at)
  overriding system value
  select img + (select b from _base), pid, 'photo', url, license_id, attribution, source_url, true, false, '2026-10-20' from _img order by img;
insert into dex.person_ident (scheme, value, pid) select scheme, value, pid from _ident on conflict (scheme, value) do nothing;
insert into dex.person_role (role_id, pid, role_type, office, org_nid, unit_id, state_fips, party, cycle, status, valid_from, valid_to, source_id)
  overriding system value
  select r.role_id, r.pid, r.role_type, r.office, o.nid, u.unit_id, r.state_fips, r.party, r.cycle, r.status, r.valid_from, r.valid_to, r.source_id
  from _role r left join dex.org o on o.entity_id = r.org
  left join dex.geo_plan gp on gp.slug = r.plan left join dex.geo_unit u on u.plan_id = gp.plan_id and u.unit_key = r.unit_key
  order by r.role_id;
select setval(pg_get_serial_sequence('dex.person','pid'), greatest((select max(pid) from dex.person), 1));
select setval(pg_get_serial_sequence('dex.person_role','role_id'), greatest((select max(role_id) from dex.person_role), 1));
select setval(pg_get_serial_sequence('dex.image','image_id'), greatest((select max(image_id) from dex.image), 1));
commit;
""")
sys.stdout.write(out.getvalue())
print(f"persons {len(ppl)} idents {len(idents)} roles {len(roles)} thumbs {len(img)} licences {dict(lic)}", file=sys.stderr)
