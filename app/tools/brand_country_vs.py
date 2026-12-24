#!/usr/bin/env python3
"""udx.028+: brand countries in two snapshots (listing field c), with the new snapshot's reason from review/<new>-brand-country.csv.
Usage: tools/brand_country_vs.py <old_dv> <new_dv>  -> review/<new>-brand-country-vs-<old>.csv + summary JSON on stdout"""
import csv, glob, json, sys, collections
from pathlib import Path
APP = Path(__file__).resolve().parent.parent
a, b = sys.argv[1:3]
def rows(dv):
    D = APP / "public/snap" / dv
    m = json.load(open(glob.glob(f"{D}/manifest.*.json")[0]))
    return {r["i"]: r for r in json.load(open(D / (m.get("files_lazy") or m["files"])["dex"])) if r["k"] == "brand"}
ra, rb = rows(a), rows(b)
why = {r["id"]: r for r in csv.DictReader(open(APP / "review" / f"{b}-brand-country.csv", encoding="utf-8"))}
out = []
for i in sorted(ra.keys() | rb.keys(), key=lambda i: (rb.get(i) or ra[i])["n"]):
    x, y = ra.get(i), rb.get(i)
    oc, nc = (x or {}).get("c") or "", (y or {}).get("c") or ""
    st = ("new brand in subset" if x is None else "left subset" if y is None else
          "gained a country" if not oc and nc else "lost its country" if oc and not nc else "country changed" if oc != nc else
          "unchanged (country)" if nc else "unchanged (no country)")
    w = why.get(i, {})
    out.append({"id": i, "name": (y or x)["n"], f"{a}_country": oc, f"{b}_country": nc, "status": st, "reason": w.get("reason", ""),
                "db_country": w.get("old_country", ""), "parents": w.get("parents", "")})
f = APP / "review" / f"{b}-brand-country-vs-{a}.csv"
with open(f, "w", encoding="utf-8", newline="") as fh:
    wr = csv.DictWriter(fh, fieldnames=list(out[0]), lineterminator="\n"); wr.writeheader(); wr.writerows(out)
blank_a = [r for r in out if r["status"] != "new brand in subset" and not r[f"{a}_country"]]
summ = {"file": str(f.relative_to(APP)), "brands_old": len(ra), "brands_new": len(rb),
    "status": dict(collections.Counter(r["status"] for r in out)), f"{a}_blanks": len(blank_a),
    f"{a}_blanks_now": {f"{s_} | {w}": n for (s_, w), n in collections.Counter((r["status"], r["reason"]) for r in blank_a).most_common()},
    "new_brands": dict(collections.Counter(("country " + r[f"{b}_country"] if r[f"{b}_country"] else "no country") + " | " + r["reason"] for r in out if r["status"] == "new brand in subset").most_common()),
    "with_country_new": sum(1 for r in out if r[f"{b}_country"])}
print(json.dumps(summ, indent=1))
if "--json" in sys.argv: Path(sys.argv[sys.argv.index("--json") + 1]).write_text(json.dumps(summ, indent=1) + "\n")
