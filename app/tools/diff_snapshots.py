#!/usr/bin/env python3
"""udx.018: compare two snapshots file by file (logical name = path without the content hash).
JSON / JSON.gz files are diffed structurally: every differing leaf is classified as a string change (old -> new) or as
anything else (number, type, added/removed key or list item). Binary files (PMTiles) are compared by bytes only.
Usage: tools/diff_snapshots.py <old_dv> <new_dv> [--only-common] [--json out.json]"""
import gzip, json, re, sys, collections
import os as _os
def is_variant(p):
    """udx.033: a precompressed copy next to its original (x.json.br, or x.json.gz when x.json exists)."""
    p = str(p)
    return p.endswith(".br") or (p.endswith(".gz") and _os.path.exists(p[:-3]))
from pathlib import Path
APP = Path(__file__).resolve().parent.parent
a_dv, b_dv = [x for x in sys.argv[1:] if not x.startswith("--") and not x.endswith(".json")][:2]
A, B = APP / "public/snap" / a_dv, APP / "public/snap" / b_dv
HASH = re.compile(r"\.[0-9a-f]{8}(?=\.(json|json\.gz|pmtiles)$)")
def index(root):
    return {HASH.sub("", str(p.relative_to(root))): p for p in root.rglob("*") if p.is_file() and not is_variant(str(p))}  # udx.033: skip .br/.gz copies
ia, ib = index(A), index(B)
def load(p):
    b = p.read_bytes()
    if p.name.endswith(".gz"): b = gzip.decompress(b)
    return json.loads(b) if p.name.endswith((".json", ".json.gz")) else None
str_changes = collections.Counter(); other = []; per_file = collections.Counter(); same = changed = 0; binary = []
def walk(x, y, path, f):
    if isinstance(x, dict) and isinstance(y, dict):
        for k in x.keys() | y.keys():
            if k not in x or k not in y: other.append((f, path + [k], "key only in " + ("new" if k in y else "old"))); continue
            walk(x[k], y[k], path + [k], f)
    elif isinstance(x, list) and isinstance(y, list):
        if len(x) != len(y): other.append((f, path, f"list length {len(x)} -> {len(y)}")); return
        for i, (u, v) in enumerate(zip(x, y)): walk(u, v, path + [i], f)
    elif x != y:
        if isinstance(x, str) and isinstance(y, str):
            str_changes[(x, y)] += 1; per_file[f] += 1
        else:
            other.append((f, path, f"{x!r} -> {y!r}"[:200]))
IGNORE = {"manifest.json"}  # paths/hashes/build label differ by construction; compared separately below
for k in sorted(ia.keys() & ib.keys()):
    if k in IGNORE: continue
    pa, pb = ia[k], ib[k]
    if pa.read_bytes() == pb.read_bytes(): same += 1; continue
    changed += 1
    x = load(pa)
    if x is None: binary.append(k); continue
    walk(x, load(pb), [], k)
only_a, only_b = sorted(ia.keys() - ib.keys()), sorted(ib.keys() - ia.keys())
# manifest: compare with hashes stripped from every path value
def norm(o):
    if isinstance(o, dict): return {k: norm(v) for k, v in o.items() if k not in ("sha256", "bytes", "built_at", "build", "dataset_version")}
    if isinstance(o, list): return [norm(v) for v in o]
    return HASH.sub("", o) if isinstance(o, str) else o
walk(norm(load(ia["manifest.json"])), norm(load(ib["manifest.json"])), [], "manifest.json")
# the manifest "files"/"geo"/... values are paths; their string changes are path renames (hash-stripped: none expected)
name_like = {(x, y): n for (x, y), n in str_changes.items()}
print(f"{a_dv} -> {b_dv}: {len(ia.keys() & ib.keys())} common files: {same} identical, {changed} changed; only in {a_dv}: {len(only_a)}, only in {b_dv}: {len(only_b)}")
print(f"string leaf changes: {sum(str_changes.values())} values, {len(str_changes)} unique old->new pairs, in {len(per_file)} files")
print(f"non-string differences: {len(other)}; binary files changed (bytes only): {binary}")
for o in other[:30]: print("  OTHER", o)
for (x, y), n in list(str_changes.items())[:12]: print(f"  {x!r} -> {y!r} x{n}")
if only_a[:5] or only_b[:5]: print("  only old:", only_a[:10], "\n  only new:", only_b[:10])
if "--json" in sys.argv:
    out = Path([x for x in sys.argv[1:] if x.endswith(".json")][-1])
    out.write_text(json.dumps({"old": a_dv, "new": b_dv, "identical": same, "changed": changed, "binary_changed": binary,
        "only_old": only_a, "only_new": only_b, "non_string_differences": [[f, p, d] for f, p, d in other],
        "string_changes": [{"old": x, "new": y, "values": n} for (x, y), n in sorted(str_changes.items())],
        "string_changes_by_file": dict(sorted(per_file.items()))}, ensure_ascii=False, indent=1) + "\n")
