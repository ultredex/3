#!/usr/bin/env python3
"""Municipal boundary layer: every county subdivision in the MCD states.

Writes public/muni-gov/<state FIPS>.json for the 21 states whose county
subdivisions are minor civil divisions (the same set as udxMG in app.js).
Each file lists every county subdivision in the Census 2024 Gazetteer, every
functional status, so the Municipal layer can stroke the subdivision that
tiles the state. Incorporated places that share a name and bounding box with
one of these subdivisions are dropped by the client (one stroke). CDPs are
not in this list. Source: Census 2024 Gazetteer, county subdivisions
(public domain):
    https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2024_Gazetteer/2024_Gaz_cousubs_national.zip
Usage: python3 tools/build_muni_gov.py <path to 2024_Gaz_cousubs_national.txt>
"""
import csv, json, sys
from collections import defaultdict
from pathlib import Path

# Same 21 state FIPS codes as udxMG in app.js.
MCD = {"09", "17", "18", "19", "20", "23", "25", "26", "27", "29", "31", "33", "34", "36", "38", "39", "42", "44", "46", "50", "55"}
src = Path(sys.argv[1])
out = Path(__file__).resolve().parent.parent / "public" / "muni-gov"
out.mkdir(parents=True, exist_ok=True)
by = defaultdict(list)
with src.open(encoding="utf-8", errors="replace") as fh:
    for r in csv.DictReader(fh, delimiter="\t"):
        r = {k.strip(): (v or "").strip() for k, v in r.items()}
        st = r["GEOID"][:2]
        if st in MCD:
            by[st].append(r["GEOID"])
for old in out.glob("*.json"):
    old.unlink()
for st, ids in sorted(by.items()):
    ids.sort()
    (out / f"{st}.json").write_text(json.dumps({"v": 1, "st": st, "funcstat": "all", "src": "Census 2024 Gazetteer county subdivisions", "ids": ids}, separators=(",", ":")) + "\n")
print(len(by), "states,", sum(map(len, by.values())), "county subdivisions")
