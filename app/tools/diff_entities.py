#!/usr/bin/env python3
"""udx.028: entity-level diff of two snapshots (Dex listing rows by id, profiles by id), each change attributed to the
DB corrections ledger (fixes/ledger-main-*.tsv = dex.change: subject, field, type, batch) where one exists.
Usage: tools/diff_entities.py <old_dv> <new_dv> <ledger.tsv> [--json out.json]"""
import csv, glob, gzip, json, sys, collections
from pathlib import Path
APP = Path(__file__).resolve().parent.parent
a, b, ledger = sys.argv[1:4]
def load(dv):
    D = APP / "public/snap" / dv
    m = json.load(open(glob.glob(f"{D}/manifest.*.json")[0]))
    rows = {r["i"]: r for r in json.load(open(D / (m.get("files_lazy") or m["files"])["dex"]))}
    prof = {}
    for p in m["shards"].values():
        prof.update(json.load(open(D / p)))
    return m, rows, prof
ma, ra, pa = load(a); mb, rb, pb = load(b)
L = collections.defaultdict(list)
csv.field_size_limit(1 << 30)
for r in csv.DictReader(open(ledger, encoding="utf-8"), delimiter="\t"):
    L[r["subject"]].append(r)
# changed field -> ledger fields that can cause it (listing keys and profile keys)
CAUSE = {"c": ("country", "hq_in"), "country": ("country", "hq_in"), "country_name": ("country", "hq_in"), "p": ("country", "admin1", "hq_in"),
         "place": ("country", "admin1", "hq_in"), "admin1": ("admin1",), "s": ("admin1", "hq_in"), "website": ("website",), "website_unverified": ("website",),
         "np": ("hq_in",), "map.n_points": ("hq_in",), "map.points": ("hq_in",), "map.points_ref": ("hq_in",), "map.bbox": ("hq_in",),
         "relations": ("relation", "parent_entity_id"), "n_relations": ("relation", "parent_entity_id"), "parent": ("relation", "parent_entity_id")}
def why(i, k=None, rel_ids=()):
    fs = CAUSE.get(k)
    t = sorted({f'{x["batch"]}:{x["field"]}:{x["type"]}' for x in L.get(i, []) if fs is None or x["field"] in fs})
    if not t and rel_ids:
        t = sorted({f'counterpart {x["batch"]}:{x["field"]}:{x["type"]}' for j in rel_ids for x in L.get(j, []) if fs is None or x["field"] in fs + ("country",)})
    if not t and k in ("c", "country", "country_name", "p", "place") and i in BRAND:
        t = ["exporter brand rule (" + BRAND[i] + ")"]
    return t or ["no ledger row"]
BRAND = {}
_bf = APP / "review" / f"{b}-brand-country.csv"
if _bf.exists():
    BRAND = {r["id"]: r["reason"] for r in csv.DictReader(open(_bf, encoding="utf-8"))}
out = {"old": a, "new": b, "ledger": ledger}
add, rem = sorted(rb.keys() - ra.keys()), sorted(ra.keys() - rb.keys())
def kindc(ids, R): return dict(collections.Counter(R[i]["k"] for i in ids).most_common())
out["listing_added"] = {"n": len(add), "by_kind": kindc(add, rb), "by_ledger_country": dict(collections.Counter(w for i in add for w in why(i, "country")).most_common()),
    "by_old_country": dict(collections.Counter((next((x["old"] for x in L.get(i, []) if x["field"] == "country"), "(no country change)") or "(empty)") for i in add).most_common())}
out["listing_removed"] = {"n": len(rem), "by_kind": kindc(rem, ra), "ids": rem[:200]}
fc = collections.Counter(); fw = collections.defaultdict(collections.Counter); ex = collections.defaultdict(list); ids_changed = set()
for i in sorted(ra.keys() & rb.keys()):
    x, y = ra[i], rb[i]
    for k in x.keys() | y.keys():
        if x.get(k) != y.get(k):
            fc[k] += 1; ids_changed.add(i)
            for w in why(i, k): fw[k][w] += 1
            if len(ex[k]) < 6: ex[k].append({"id": i, "old": x.get(k), "new": y.get(k)})
out["listing_changed"] = {"ids": len(ids_changed), "by_field": dict(fc.most_common()), "by_field_ledger": {k: dict(v.most_common()) for k, v in fw.items()}, "examples": ex}
padd, prem = sorted(pb.keys() - pa.keys()), sorted(pa.keys() - pb.keys())
pfc = collections.Counter(); pfw = collections.defaultdict(collections.Counter); pex = collections.defaultdict(list); pids = set()
def sub(x, y, k):
    if k == "map" and isinstance(x, dict) and isinstance(y, dict):
        return [f"map.{kk}" for kk in sorted(x.keys() | y.keys()) if x.get(kk) != y.get(kk)]
    return [k]
for i in sorted(pa.keys() & pb.keys()):
    x, y = pa[i], pb[i]
    for k in x.keys() | y.keys():
        if x.get(k) != y.get(k):
            for kk in sub(x.get(k), y.get(k), k):
                pfc[kk] += 1; pids.add(i)
                rid = [e.get("id") for e in (x.get("relations") or []) + (y.get("relations") or [])] if kk in ("relations", "n_relations") else ()
                for w in why(i, kk, rid): pfw[kk][w] += 1
                if len(pex[kk]) < 4: pex[kk].append({"id": i, "old": str(x.get(k))[:300], "new": str(y.get(k))[:300]})
out["profiles_added"] = {"n": len(padd)}; out["profiles_removed"] = {"n": len(prem), "ids": prem[:200]}
out["profiles_changed"] = {"ids": len(pids), "by_field": dict(pfc.most_common()), "by_field_ledger": {k: dict(v.most_common()) for k, v in pfw.items()}, "examples": pex}
out["changed_ids_without_ledger_row"] = sorted(i for i in (ids_changed | pids) if i not in L)
out["unexplained"] = {"listing": {k: v.get("no ledger row", 0) for k, v in fw.items() if v.get("no ledger row")}, "profiles": {k: v.get("no ledger row", 0) for k, v in pfw.items() if v.get("no ledger row")}}
print(json.dumps({k: (v if k not in ("listing_changed", "profiles_changed") else {kk: vv for kk, vv in v.items() if kk != "examples"}) for k, v in out.items() if k not in ("changed_ids_without_ledger_row",)}, indent=1, ensure_ascii=False)[:12000])
print("changed ids without a ledger row:", len(out["changed_ids_without_ledger_row"]), out["changed_ids_without_ledger_row"][:40])
if "--json" in sys.argv:
    Path(sys.argv[sys.argv.index("--json") + 1]).write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n")
