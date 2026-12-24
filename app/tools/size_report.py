#!/usr/bin/env python3
"""udx.018: boot and lazy-load sizes of a snapshot plus the app bundle (raw bytes and gzip -9 bytes).
Boot = what the home view fetches before data-ready (HTML, app.js/css; udx.037: Leaflet loads after it, current.json, manifest, dex head,
topics, geo-index; udx.049: people loads right after ready, so it is lazy). Lazy = files fetched only on demand (per-state shapes, lazy muni/Canada files, PMTiles by Range).
Usage: tools/size_report.py [dv] [--json out.json]"""
import gzip, json, sys, collections
from pathlib import Path
APP = Path(__file__).resolve().parent.parent
PUB = APP / "public"
args = [a for a in sys.argv[1:] if not a.startswith("--")]
dv = args[0] if args else json.load(open(PUB / "current.json"))["dv"]
snap = PUB / "snap" / dv
man = next(snap.glob("manifest.*.json"))
M = json.load(open(man))
def sz(p):
    b = Path(p).read_bytes()
    return len(b), len(gzip.compress(b, 9)) if not str(p).endswith((".gz", ".pmtiles")) else len(b)
boot = {"index.html": PUB / "index.html", "app.js": PUB / "app.js", "app.css": PUB / "app.css", "current.json": PUB / "current.json", "manifest": man}
for k, rel in M["files"].items():
    if k in ("dex", "dex_head", "topics", "geo_index"):  # udx.034: dex_head at boot, full dex in files_lazy; udx.049: people lazy
        boot[k] = snap / rel
rows = {k: sz(p) for k, p in boot.items()}
tot = [sum(v[0] for v in rows.values()), sum(v[1] for v in rows.values())]
out = {"dv": dv, "boot": {k: {"raw": a, "gz": b} for k, (a, b) in rows.items()}, "boot_total": {"raw": tot[0], "gz": tot[1]}}
lazy = collections.defaultdict(lambda: [0, 0, 0])  # group -> files, bytes, max
def add(g, p):
    n = sz(p)[1]  # bytes on the wire: .gz/.pmtiles as stored, plain JSON as gzip -9
    x = lazy[g]; x[0] += 1; x[1] += n; x[2] = max(x[2], n)
if "people" in M["files"]: add("people (after ready, udx.049)", snap / M["files"]["people"])
for k, rel in M.get("geo", {}).items():
    add("geo/" + k.split("/")[0], snap / rel)
for k, rel in (M.get("lazy_muni") or {}).items():
    add("lazy/" + ("ca" if k.startswith("ca-") else "world" if k == "world" else "muni"), snap / rel)
for k, rel in (M.get("ca") or {}).get("files", {}).items():
    add("ca/" + k, snap / rel)
for k, rel in (M.get("world") or {}).get("files", {}).items():
    add("world/" + k.split("/")[0], snap / rel)
def tiles(t, pre="tiles/"):
    for k, v in t.items():
        if isinstance(v, dict): tiles(v, pre + k + "/")
        else: add(pre + k, snap / v)
tiles(M.get("tiles", {}))
tiles((M.get("ca") or {}).get("tiles", {}), "ca/tiles/")
tiles((M.get("world") or {}).get("tiles", {}), "world/tiles/")
for k, rel in M.get("shards", {}).items():
    add("profile shards p/", snap / rel)
for k, rel in M.get("members", {}).items():
    add("members/", snap / rel)
# udx.054 (folded into udx.051): postal search files, on demand only (index on the first code-like keystroke, then one chunk)
pd = snap / "postal" / "points"
if (pd / "index.json").exists():
    add("postal/index (first code query)", pd / "index.json")
    for f in sorted(pd.glob("*/*.tsv.gz")): add("postal/chunks", f)
    for f in sorted((snap / "postal" / "tiles").glob("*.pmtiles")): add("postal/boundary pmtiles (range reads only)", f)  # udx.052
    if (snap / "postal" / "NOTICE").exists(): add("postal/NOTICE", snap / "postal" / "NOTICE")
out["lazy"] = {g: {"files": a, "bytes": b, "max_file": c} for g, (a, b, c) in sorted(lazy.items())}
if "--json" in sys.argv:
    Path(sys.argv[sys.argv.index("--json") + 1]).write_text(json.dumps(out, indent=1) + "\n")
print(f"snapshot {dv}")
print(f"{'boot file':<16}{'raw':>12}{'gzip':>10}")
for k, (a, b) in rows.items():
    print(f"{k:<16}{a:>12,}{b:>10,}")
print(f"{'BOOT TOTAL':<16}{tot[0]:>12,}{tot[1]:>10,}")
print(f"\n{'lazy group':<34}{'files':>6}{'bytes (wire)':>14}{'max file':>12}")
for g, v in out["lazy"].items():
    print(f"{g:<34}{v['files']:>6}{v['bytes']:>14,}{v['max_file']:>12,}")
