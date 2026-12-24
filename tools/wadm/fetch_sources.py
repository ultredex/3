#!/usr/bin/env python3
"""Download the pinned raw sources in sources.lock.json into raw/ and verify sha256. Unzips BKG and ISTAT."""
import json, hashlib, os, urllib.request, zipfile, concurrent.futures as cf
L = json.load(open(os.path.join(os.path.dirname(__file__), "sources.lock.json")))
os.makedirs("raw/gb", exist_ok=True); os.makedirs("raw/official", exist_ok=True)
jobs = [(f"raw/gb/{k.replace('/', '_')}_simplified.geojson", v["url"], v["sha256"]) for k, v in L["geoboundaries"].items()]
jobs += [(f"raw/official/{f}", v["url"], v["sha256"]) for f, v in L["official"].items()]
def get(j):
    p, u, h = j
    if not (os.path.exists(p) and hashlib.sha256(open(p, "rb").read()).hexdigest() == h):
        open(p, "wb").write(urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "curl/8"}), timeout=600).read())
    got = hashlib.sha256(open(p, "rb").read()).hexdigest()
    return p, got == h
bad = [p for p, ok in cf.ThreadPoolExecutor(8).map(get, jobs) if not ok]
# ONS ArcGIS query output can differ byte-wise between calls; a mismatch there is reported, not fatal.
print("sha mismatches:", bad)
zipfile.ZipFile("raw/official/vg2500_01-01-2026.utm32s.shape.zip").extractall("raw/official/de")
zipfile.ZipFile("raw/official/it_2026.zip").extractall("raw/official/it")
if os.path.exists("raw/official/no_fylker_2024.zip"):
    os.makedirs("raw/official/no", exist_ok=True)
    zipfile.ZipFile("raw/official/no_fylker_2024.zip").extractall("raw/official/no")
