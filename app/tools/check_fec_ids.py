"""udx.013 (UDX-005/UDX-006) FEC id check (data check, local files only). Exit 1 on any failure.
  1. A person's extra FEC ids (fec_2, fec_3, ...) all come from that person's own split multi-ID cell
     (a row joined by id or unjoined, never a name_state row).
  2. No FEC id sits on more than one person, unless every such person is listed in review/duplicate-people.csv.
Usage: python3 tools/check_fec_ids.py [DV]   (default: dataset_version in public/current.json)"""
import collections, csv, glob, hashlib, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DV = sys.argv[1] if len(sys.argv) > 1 else json.load(open(f"{ROOT}/public/current.json"))["dv"]
D = f"{ROOT}/public/snap/{DV}/"
M = json.load(open(glob.glob(D + "manifest.*.json")[0]))
cache = {}


def prof(i):
    h = hashlib.sha1(i.encode()).hexdigest()[:2]
    if h not in cache:
        cache[h] = json.load(open(D + M["shards"][h]))
    return cache[h][i]


split = lambda c: [x for x in re.split(r"[\s,;/]+", c or "") if x]
rows = list(csv.DictReader(open("/workspace/people/congress_candidates_source.csv")))
own_cell_ids = collections.defaultdict(set)  # bioguide or fec-cell id -> ids from own multi-ID cells
for r in rows:
    f = split(r["fec_id"])
    if len(f) > 1 and r["bioguide_match_method"] != "name_state":
        for k in ([f"bioguide:{r['bioguide_id']}"] if r["bioguide_id"] else [f"fec:{x}" for x in f]):
            own_cell_ids[k] |= set(f)

people = [prof(e["i"]) for e in json.load(open(glob.glob(D + "search/people.*.json")[0]))]
fails, holders = [], collections.defaultdict(list)
for p in people:
    fec = {k: v for k, v in p["ids"].items() if re.fullmatch(r"fec(_\d+)?", k)}
    for k, v in fec.items():
        holders[v].append(p["id"])
        if k != "fec" and v not in own_cell_ids.get(p["id"], set()):
            fails.append(f"{p['id']} {p['name']}: {k}={v} is not from the person's own split multi-ID cell")
review = set()
rp = f"{ROOT}/review/duplicate-people.csv"
if os.path.exists(rp):
    review = {r["person_id"] for r in csv.DictReader(open(rp))}
shared = {v: ids for v, ids in holders.items() if len(set(ids)) > 1}
for v, ids in sorted(shared.items()):
    if not set(ids) <= review:
        fails.append(f"FEC id {v} is on {len(set(ids))} people ({', '.join(sorted(set(ids)))}) and not in the duplicate review")
print(f"{DV}: people {len(people)}, people with extra FEC ids {sum(1 for p in people if any(re.fullmatch(r'fec_\d+', k) for k in p['ids']))}, "
      f"FEC ids on >1 person {len(shared)} (all in review: {all(set(i) <= review for i in shared.values())}), failures {len(fails)}")
for f in fails:
    print("FAIL", f)
sys.exit(1 if fails else 0)
