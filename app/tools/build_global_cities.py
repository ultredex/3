#!/usr/bin/env python3
"""Build the global-city search index from the udx046 municipality shards.

The shipped search index does not include places that live only in a per-state
municipality shard. This reads those shards (the same files the app loads for a
state) and keeps incorporated municipalities whose bounding-box area is at or
above the 99th percentile of that set. The area is computed from each row's
bbox; nothing here is a hand-written city list or a population number.

  area_km2 = |Δlon| * 111.32 * cos(mid-latitude) * |Δlat| * 111.32

111.32 km is the mean length of one degree of latitude. The percentile cut is
taken on that area (linear percentile, inclusive), so the threshold is a
property of the shard rows.

TODO(v3/v4 population): the size signal stays bbox area. Switch the
ranking to the Ultrevote v3/v4 population stat when it is documented
(source, vintage, key), keyed by the TIGER 2024 GEOID. That key is the
shard row's "g" field: a 7-digit place or a 10-digit county subdivision,
stored as-is next to the entity id so a population file joins the same way
as the v4 Directory tab.

Usage:
  python3 tools/build_global_cities.py
  UDX_MUNI_DIR=/path/to/shards python3 tools/build_global_cities.py

Without UDX_MUNI_DIR the shards are read from the live udx046 snapshot named
by public/current.json.
"""
import gzip, json, math, os, sys, urllib.request
from pathlib import Path

APP = Path(__file__).resolve().parents[1]
OUT = APP / "public" / "gcities.json"
KM_PER_DEG = 111.32  # mean meridional kilometre per degree
PCT = 0.99
SNAP = os.environ.get("UDX_SNAP", "https://ultredex.ultredex.workers.dev")
UA = "ultredex-build-global-cities"


def area_km2(b):
    w, s, e, n = b
    mid = (s + n) / 2.0
    return abs(e - w) * KM_PER_DEG * math.cos(math.radians(mid)) * abs(n - s) * KM_PER_DEG


def percentile(sorted_vals, p):
    if not sorted_vals:
        return 0.0
    k = (len(sorted_vals) - 1) * p
    lo = math.floor(k)
    hi = math.ceil(k)
    if lo == hi:
        return sorted_vals[int(k)]
    return sorted_vals[lo] * (hi - k) + sorted_vals[hi] * (k - lo)


def load_shards():
    local = os.environ.get("UDX_MUNI_DIR")
    if local:
        rows = []
        for name in sorted(os.listdir(local)):
            if not name.endswith(".json.gz"):
                continue
            with gzip.open(os.path.join(local, name), "rt", encoding="utf-8") as fh:
                doc = json.load(fh)
            rows.extend(doc["rows"])
        return rows
    cur = json.loads((APP / "public" / "current.json").read_text())
    man_url = SNAP + cur["manifest"]
    req = urllib.request.Request(man_url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req) as resp:
        manifest = json.loads(resp.read().decode())
    rows = []
    for key, rel in sorted(manifest["lazy_muni"].items()):
        if not (len(key) == 2 and key.isdigit()):
            continue
        req = urllib.request.Request(SNAP + "/snap/udx046/" + rel, headers={"User-Agent": UA})
        with urllib.request.urlopen(req) as resp:
            doc = json.loads(gzip.decompress(resp.read()).decode())
        rows.extend(doc["rows"])
    return rows


def main():
    munis = []
    for row in load_shards():
        if row.get("k") != "municipality" or not row.get("b"):
            continue
        km = area_km2(row["b"])
        if km <= 0:
            continue
        munis.append((km, row))
    munis.sort(key=lambda item: item[0])
    areas = [km for km, _ in munis]
    cut = percentile(areas, PCT)
    kept = [(km, row) for km, row in munis if km >= cut]
    kept.sort(key=lambda item: (-item[0], item[1]["i"]))
    # entity id, GEOID (row "g": 7-digit place or 10-digit cousub), name, place, state, rounded km2.
    out_rows = []
    for km, row in kept:
        state = row["s"][0] if row.get("s") else row.get("lz") or ""
        geoid = str(row.get("g") or str(row["i"]).rsplit(":", 1)[-1])
        out_rows.append([row["i"], geoid, row["n"], row.get("p") or "", state, int(round(km))])
    doc = {
        "v": 2,
        "src": "udx046 lazy_muni rows with kind municipality",
        "rule": "bbox area_km2 >= the 99th percentile of incorporated municipalities; area_km2 = |dlon|*111.32*cos(midlat)*|dlat|*111.32",
        "pop_field": None,
        "area_todo": "bbox area until Ultrevote v3/v4 population (source, vintage, key) is documented; then rank by that, keyed by TIGER 2024 GEOID",
        "n_muni": len(munis),
        "pct": PCT,
        "km_per_deg": KM_PER_DEG,
        "min_km2": round(cut, 2),
        "rows": out_rows,
    }
    text = json.dumps(doc, separators=(",", ":"), ensure_ascii=False)
    OUT.write_text(text)
    chi = [r for r in out_rows if r[1].lower().startswith("chi")]
    print(json.dumps({
        "out": str(OUT),
        "bytes": OUT.stat().st_size,
        "n_muni": len(munis),
        "kept": len(out_rows),
        "min_km2": doc["min_km2"],
        "largest": out_rows[0][:2] + [out_rows[0][4]],
        "chi": [[r[1], r[4]] for r in chi],
    }, indent=2))


if __name__ == "__main__":
    sys.exit(main())
