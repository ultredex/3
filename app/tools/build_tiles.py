#!/usr/bin/env python3
"""Build per-state school and ZCTA GeoJSON tiles from Ultrevote ussch/uszcta + Census GEOIDs."""
import csv, gzip, io, json, re, hashlib
from collections import defaultdict, Counter
from pathlib import Path

ROOT = Path("/tmp/dex145/geo")
ROOT.mkdir(parents=True, exist_ok=True)
UV_SCH = Path("/tmp/uv-data/ussch.decoded.js")
UV_ZCTA = Path("/tmp/uv-data/uszcta.decoded.js")
BOOT = Path("/tmp/udx-geo/boot.json")
COUNTIES = Path("/tmp/udx-geo/geo-index.json")
PA_TILE = Path("/tmp/udx-geo/school42.json.gz")
GAZ = Path("/tmp/census-gaz")
SCALE = 1000.0

def load_wrapped(path):
    s = path.read_text()
    start = s.find("[")
    end = s.rfind("]")
    return json.loads(s[start:end+1])

def norm(s):
    s = (s or "").lower()
    s = re.sub(r"['’]", "", s)
    s = re.sub(r"[^a-z0-9]+", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    for suf in [
        " school district", " public schools", " public school district",
        " schools", " school", " sd", " psd", " csd", " usd", " isd",
        " elementary district", " union high school district",
        " union elementary school district",
    ]:
        if s.endswith(suf):
            s = s[: -len(suf)].strip()
            break
    return s

def decode_ring(flat):
    o = []
    x = y = 0
    for i in range(0, len(flat), 2):
        x += flat[i]
        y += flat[i + 1]
        o.append([x / SCALE, y / SCALE])
    if len(o) >= 2 and o[0] != o[-1]:
        o.append(o[0])
    return o

def enc_to_geom(enc):
    # enc: polygons -> rings -> flat deltas
    polys = []
    for poly in enc:
        rings = []
        for ring in poly:
            if not ring or not isinstance(ring, list):
                continue
            if ring and isinstance(ring[0], (int, float)):
                coords = decode_ring(ring)
            else:
                continue
            if len(coords) >= 4:
                rings.append(coords)
        if rings:
            polys.append(rings)
    if not polys:
        return None
    if len(polys) == 1:
        return {"type": "Polygon", "coordinates": polys[0]}
    return {"type": "MultiPolygon", "coordinates": polys}

def centroid(geom):
    # average of first ring vertices
    rings = []
    if geom["type"] == "Polygon":
        rings = [geom["coordinates"][0]]
    else:
        rings = [p[0] for p in geom["coordinates"]]
    pts = [pt for r in rings for pt in r]
    if not pts:
        return None
    return (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts))

def load_gaz():
    rows = []
    for fn, kind in [
        ("2024_Gaz_unsd_national.txt", "unified"),
        ("2024_Gaz_elsd_national.txt", "elementary"),
        ("2024_Gaz_scsd_national.txt", "secondary"),
    ]:
        raw = (GAZ / fn).read_bytes()
        s = raw.decode("utf-8")
        if s.startswith("\ufeff"):
            s = s[1:]
        rdr = csv.DictReader(io.StringIO(s), dialect="excel-tab")
        for row in rdr:
            keys = {k.strip(): (v.strip() if isinstance(v, str) else v) for k, v in row.items() if k}
            lat = keys.get("INTPTLAT")
            lon = keys.get("INTPTLONG")
            rows.append({
                "geoid": keys["GEOID"],
                "n": keys["NAME"],
                "st": keys["USPS"],
                "kind": kind,
                "lat": float(lat) if lat else None,
                "lon": float(lon) if lon else None,
            })
    return rows

def main():
    boot = json.loads(BOOT.read_text())
    states = boot["states"]
    name2 = {s["n"]: s for s in states}
    usps2 = {s["a"]: s for s in states}
    fips2 = {s["k"]: s for s in states}
    counties = json.loads(COUNTIES.read_text())["counties"]
    # county name index by state fips
    cty_ix = defaultdict(list)
    for c in counties:
        cty_ix[c["s"]].append(c)

    gaz = load_gaz()
    gaz_ix = defaultdict(list)
    gaz_exact = defaultdict(list)
    for r in gaz:
        st = usps2.get(r["st"])
        if not st:
            continue
        gaz_ix[(st["a"], norm(r["n"]))].append(r)
        gaz_exact[(st["a"], (r["n"] or "").lower())].append(r)

    uv = load_wrapped(UV_SCH)
    print("uv schools", len(uv), "gaz", len(gaz))

    def uniq(hits):
        seen, out = set(), []
        for h in hits:
            if h["geoid"] not in seen:
                seen.add(h["geoid"])
                out.append(h)
        return out

    def in_bbox(lon, lat, b):
        return b and lon >= b[0] and lon <= b[2] and lat >= b[1] and lat <= b[3]

    def pick(st, nm, geom):
        key = (st["a"], norm(nm))
        hits = uniq(gaz_ix.get(key) or gaz_exact.get((st["a"], nm.lower())) or [])
        # parenthetical county disambiguator
        m = re.search(r"\(([^)]+)\)\s*$", nm)
        county_hint = m.group(1).strip() if m else None
        if county_hint:
            base = re.sub(r"\s*\([^)]+\)\s*$", "", nm).strip()
            hits2 = uniq(gaz_ix.get((st["a"], norm(base))) or gaz_exact.get((st["a"], base.lower())) or [])
            # filter by county bbox
            cands_cty = [c for c in cty_ix[st["k"]] if county_hint.lower() in (c["n"] or "").lower() or (c["n"] or "").lower().startswith(county_hint.lower())]
            if hits2 and cands_cty:
                boxed = []
                for h in hits2:
                    if h["lon"] is None:
                        continue
                    if any(in_bbox(h["lon"], h["lat"], c.get("b")) for c in cands_cty):
                        boxed.append(h)
                if boxed:
                    hits2 = boxed
            if len(hits2) == 1:
                return hits2[0], "paren"
            if not hits:
                hits = hits2
        if len(hits) == 1:
            return hits[0], "exact"
        if len(hits) > 1 and geom:
            cen = centroid(geom)
            if cen:
                best, bd = None, 1e18
                for h in hits:
                    if h["lon"] is None:
                        continue
                    d = (h["lon"] - cen[0]) ** 2 + (h["lat"] - cen[1]) ** 2
                    if d < bd:
                        bd, best = d, h
                if best:
                    return best, "nearest"
        return None, "miss"

    by_state = defaultdict(list)
    miss, howc = [], Counter()
    for row in uv:
        stname, nm, enc = row[0], row[1], row[2]
        st = name2.get(stname)
        if not st:
            miss.append((stname, nm, "no state"))
            continue
        geom = enc_to_geom(enc)
        if not geom:
            miss.append((stname, nm, "no geom"))
            continue
        g, how = pick(st, nm, geom)
        howc[how] += 1
        if not g:
            miss.append((stname, nm, "no name"))
            continue
        feat = {
            "type": "Feature",
            "properties": {"k": g["geoid"], "n": nm, "t": g["kind"][0]},
            "geometry": geom,
        }
        by_state[st["k"]].append(feat)

    print("match how", dict(howc), "miss", len(miss), "states", len(by_state))
    if miss:
        print("miss sample", miss[:8])

    # PA validation
    if PA_TILE.exists() and "42" in by_state:
        pa = json.loads(gzip.decompress(PA_TILE.read_bytes()))
        old = {f["properties"]["k"]: f["properties"]["n"] for f in pa["features"]}
        new = {f["properties"]["k"]: f["properties"]["n"] for f in by_state["42"]}
        print("PA old", len(old), "new", len(new), "shared", len(set(old)&set(new)), "only_old", list(set(old)-set(new))[:5], "only_new", list(set(new)-set(old))[:5])
        # keep any old-only feature so PA does not regress
        have = {f["properties"]["k"] for f in by_state["42"]}
        for f in pa["features"]:
            if f["properties"]["k"] not in have:
                by_state["42"].append(f)
                print("kept leftover PA", f["properties"])

    # write school tiles
    school_manifest = {}
    names = []
    total = 0
    for fips, feats in sorted(by_state.items()):
        fc = {"type": "FeatureCollection", "features": feats}
        raw = json.dumps(fc, separators=(",", ":")).encode()
        gz = gzip.compress(raw, compresslevel=9)
        tmp = ROOT / f"school-{fips}.json.gz"
        tmp.write_bytes(gz)
        school_manifest[fips] = {"bytes": len(gz), "raw": len(raw), "n": len(feats)}
        total += len(feats)
        st = fips2[fips]
        for f in feats:
            names.append({"k": "school:" + f["properties"]["k"], "n": f["properties"]["n"], "s": fips, "sub": "School district · " + (st["a"] if st else fips), "t": f["properties"].get("t", "u")})
        print(f"  school {fips} {st['a'] if st else '?'} n={len(feats)} gz={len(gz)}")
    Path("/tmp/dex145/school-stats.json").write_text(json.dumps({"total": total, "states": school_manifest, "miss": miss}, indent=2))
    Path("/tmp/dex145/school-names.json").write_text(json.dumps(names, separators=(",", ":")))
    print("school features", total, "names", len(names), "index bytes", Path("/tmp/dex145/school-names.json").stat().st_size)

    # ZCTA
    zrows = load_wrapped(UV_ZCTA)
    print("uv zcta", len(zrows))
    # state bboxes
    boxes = [(s, s["b"]) for s in states if s.get("b") and re.fullmatch(r"\d{2}", s["k"])]
    z_by = defaultdict(list)
    unassigned = 0
    for row in zrows:
        code = str(row[1])
        enc = row[2]
        geom = enc_to_geom(enc)
        if not geom or not re.fullmatch(r"\d{5}", code):
            continue
        cen = centroid(geom)
        if not cen:
            unassigned += 1
            continue
        lon, lat = cen
        hits = [s for s, b in boxes if in_bbox(lon, lat, b)]
        if not hits:
            unassigned += 1
            continue
        if len(hits) == 1:
            st = hits[0]
        else:
            # pick nearest bbox center
            def d(s):
                b = s["b"]
                return (lon - (b[0]+b[2])/2)**2 + (lat - (b[1]+b[3])/2)**2
            st = min(hits, key=d)
        z_by[st["k"]].append({
            "type": "Feature",
            "properties": {"k": code, "n": code},
            "geometry": geom,
        })
    print("zcta assigned", sum(len(v) for v in z_by.values()), "unassigned", unassigned, "states", len(z_by))
    z_manifest = {}
    for fips, feats in sorted(z_by.items()):
        fc = {"type": "FeatureCollection", "features": feats}
        raw = json.dumps(fc, separators=(",", ":")).encode()
        gz = gzip.compress(raw, compresslevel=9)
        (ROOT / f"zcta-{fips}.json.gz").write_bytes(gz)
        z_manifest[fips] = {"bytes": len(gz), "raw": len(raw), "n": len(feats)}
        st = fips2.get(fips, {})
        print(f"  zcta {fips} {st.get('a','?')} n={len(feats)} gz={len(gz)}")
    Path("/tmp/dex145/zcta-stats.json").write_text(json.dumps(z_manifest, indent=2))
    print("done. school gz", sum(v["bytes"] for v in school_manifest.values()), "zcta gz", sum(v["bytes"] for v in z_manifest.values()))

if __name__ == "__main__":
    main()
