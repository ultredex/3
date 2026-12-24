#!/usr/bin/env python3
"""udx.015 (UDX-009): scan every JSON / JSON.gz file of a snapshot for UTF-8-read-as-Latin-1 mojibake.

A string is mojibake if it contains a Latin-1 lead char (U+00C2..U+00F4, e.g. 'Ã', 'Â') followed by a continuation-range
char (U+0080..U+00BF) AND it round-trips (encode latin-1, strict decode utf-8). Also reports every string containing
'Ã' or 'Â' at all. Exit 1 if any mojibake is found.
Usage: python3 tools/check_mojibake.py [public/snap/<dv>]
       python3 tools/check_mojibake.py --src <dir-or-file> [...]   (udx.018: Geo's source files before the export repair:
       *.csv, *.json, *.geojson and their .gz; PMTiles are binary and not scanned)
"""
import csv, gzip, io, json, re, sys
import os as _os
def is_variant(p):
    """udx.033: a precompressed copy next to its original (x.json.br, or x.json.gz when x.json exists)."""
    p = str(p)
    return p.endswith(".br") or (p.endswith(".gz") and _os.path.exists(p[:-3]))
from pathlib import Path

APP = Path(__file__).resolve().parent.parent
SRC = "--src" in sys.argv
srcs = [Path(a) for a in sys.argv[1:] if a != "--src"]
snap = srcs[0] if srcs else APP / "public" / "snap" / json.loads((APP / "public" / "current.json").read_text())["dv"]
MOJI = re.compile("[\u00c2-\u00f4][\u0080-\u00bf]")
moji, any_ac, files, strings = {}, {}, 0, 0


def walk(o, f):
    global strings
    if isinstance(o, str):
        strings += 1
        if "Ã" in o or "Â" in o:
            any_ac.setdefault(o, f)
        if MOJI.search(o):
            try:
                if o.encode("latin-1").decode("utf-8") != o:
                    moji.setdefault(o, f)
            except (UnicodeEncodeError, UnicodeDecodeError):
                pass
    elif isinstance(o, dict):
        for k, v in o.items():
            walk(k, f); walk(v, f)
    elif isinstance(o, list):
        for v in o:
            walk(v, f)


def load(p):
    n = p.name
    raw = gzip.decompress(p.read_bytes()).decode("utf-8") if n.endswith(".gz") else None
    base = n[:-3] if n.endswith(".gz") else n
    if base.endswith((".json", ".geojson")):
        return json.loads(raw if raw is not None else p.read_text(encoding="utf-8"))
    if SRC and base.endswith(".csv"):
        return list(csv.reader(io.StringIO(raw if raw is not None else p.read_text(encoding="utf-8"))))
    return None


roots = srcs if SRC else [snap]
for root in roots:
    for p in sorted(root.rglob("*") if root.is_dir() else [root]):
        if not p.is_file():
            continue
        if is_variant(str(p)):  # udx.033: .br/.gz copies made by tools/precompress.mjs
            continue
        data = load(p)
        if data is None:
            continue
        files += 1
        walk(data, str(p.relative_to(root.parent if SRC else snap)))

label = " + ".join(str(r) for r in roots) if SRC else snap.name
print(f"{label}: {files} files, {strings:,} strings; mojibake strings: {len(moji)}; strings with 'Ã'/'Â' at all: {len(any_ac)}")
for s, f in list(moji.items())[:20]:
    print(f"  MOJIBAKE {s!r} in {f}")
for s, f in list(any_ac.items())[:20]:
    if s not in moji:
        print(f"  note: {s!r} in {f}")
sys.exit(1 if moji else 0)
