#!/usr/bin/env python3
"""Splice five v3b school districts into an Ultredex deploy stage.

udx046 packed 13,301 school features. v3b's ussch.js has five more, and
their vertex sets are not in the snapshot. The rings are pinned in
data/schools/v3b-missing-districts.json (milli-degree, closed). This
writes them in the snapshot's own shape: a feature on
geo/us-school-unified-2024/<fips>.*.json.gz with properties k, n, t, and
a row on the school name index [school:GEOID, name, fips, type].

The patched gzip files and the new manifest are derived. They are written
only onto the stage and are not committed. A second run adds nothing.

  python3 app/tools/patch_school_districts.py <stage-dir>

<stage-dir> is the asset root prepare-worker-assets.sh already checks:
index.html, current.json, and snap/<dv>/ including the school packs.
"""
import gzip
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "data" / "schools" / "v3b-missing-districts.json"
PLAN = "us-school-unified-2024"


def load_districts():
    doc = json.loads(SOURCE.read_text(encoding="utf-8"))
    rows = doc["districts"]
    if len(rows) != 5:
        raise SystemExit(f"expected 5 pinned districts, found {len(rows)}")
    seen = set()
    for d in rows:
        for key in ("v3b_name", "geoid", "fips", "t", "polygons"):
            if key not in d:
                raise SystemExit(f"pinned district missing {key}")
        if d["geoid"] in seen:
            raise SystemExit(f"duplicate pinned geoid {d['geoid']}")
        seen.add(d["geoid"])
        if not (len(d["fips"]) == 2 and d["fips"].isdigit() and d["geoid"].startswith(d["fips"])):
            raise SystemExit(f"geoid {d['geoid']} is not in state {d['fips']}")
    return rows


def feature_of(d):
    coords = []
    for poly in d["polygons"]:
        rings = [[[p[0] / 1000, p[1] / 1000] for p in ring] for ring in poly]
        if not rings or rings[0][0] != rings[0][-1]:
            raise SystemExit(f"{d['geoid']} ring is not closed")
        coords.append(rings)
    if len(coords) == 1:
        geom = {"type": "Polygon", "coordinates": coords[0]}
    else:
        geom = {"type": "MultiPolygon", "coordinates": coords}
    return {
        "type": "Feature",
        "properties": {"k": d["geoid"], "n": d["v3b_name"], "t": d["t"]},
        "geometry": geom,
    }


def name_row(d):
    return ["school:" + d["geoid"], d["v3b_name"], d["fips"], d["t"]]


def sha32(data):
    return hashlib.sha256(data).hexdigest()[:32]


def dump_geo(fc):
    # ensure_ascii False matches the packed state files that round-trip.
    return json.dumps(fc, separators=(",", ":"), ensure_ascii=False).encode()


def dump_names(rows):
    # The name index escapes non-ASCII as \\uXXXX. Default ensure_ascii does that.
    return json.dumps(rows, separators=(",", ":")).encode()


def dump_json(obj):
    return json.dumps(obj, separators=(",", ":"), ensure_ascii=False).encode()


def read_gz_json(path):
    return json.loads(gzip.decompress(path.read_bytes()))


def write_gz(path, raw):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(gzip.compress(raw, 9, mtime=0))


def point_in_ring(lon, lat, ring):
    """ring is closed [lon, lat] in degrees."""
    inside = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i]
        xj, yj = ring[j]
        if (yi > lat) != (yj > lat) and lon < (xj - xi) * (lat - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


def census_point_inside(d):
    pt = d.get("census_point")
    if not pt:
        return True
    ring = [[p[0] / 1000, p[1] / 1000] for p in d["polygons"][0][0]]
    return point_in_ring(pt[0], pt[1], ring)


def patch(stage):
    stage = Path(stage)
    districts = load_districts()
    current_path = stage / "current.json"
    index_path = stage / "index.html"
    if not current_path.is_file() or not index_path.is_file():
        raise SystemExit(f"stage is missing current.json or index.html: {stage}")
    current = json.loads(current_path.read_text(encoding="utf-8"))
    rel = str(current.get("manifest") or "").lstrip("/")
    if not rel.startswith("snap/") or not rel.endswith(".json"):
        raise SystemExit(f"current.json manifest is not a snapshot path: {current.get('manifest')}")
    manifest_path = stage / rel
    if not manifest_path.is_file():
        raise SystemExit(f"manifest missing: {manifest_path}")
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    geo = manifest.get("geo") or {}
    files = manifest.get("files") or {}
    names_rel = files.get("school_index")
    if not names_rel:
        raise SystemExit("manifest has no files.school_index")
    snap = manifest_path.parent
    names_path = snap / names_rel
    if not names_path.is_file():
        raise SystemExit(f"school name index missing: {names_path}")
    if dump_json(manifest) != manifest_path.read_bytes():
        raise SystemExit("manifest JSON does not round-trip; not rewriting it")

    names = read_gz_json(names_path)
    if not isinstance(names, list):
        raise SystemExit("school name index is not a list")
    if dump_names(names) != gzip.decompress(names_path.read_bytes()):
        raise SystemExit("school name index does not round-trip; not rewriting it")
    have_names = {row[0] for row in names if isinstance(row, list) and row}
    added = []
    geo_raw = {}
    geo_bytes = {}
    geo_old = {}
    names_changed = False

    for d in districts:
        key = f"{PLAN}/{d['fips']}"
        rel_geo = geo.get(key)
        if not rel_geo:
            raise SystemExit(f"manifest has no {key}")
        if key not in geo_raw:
            path = snap / rel_geo
            if not path.is_file():
                raise SystemExit(f"school pack missing: {path}")
            original = gzip.decompress(path.read_bytes())
            fc = json.loads(original)
            # Refuse to rewrite a pack whose JSON we cannot reproduce. California
            # and New Mexico keep a \\u escape json.dumps would turn into UTF-8;
            # those states are not in this pin, and a mismatch must not be written.
            if dump_geo(fc) != original:
                raise SystemExit(f"{key} JSON does not round-trip; not rewriting it")
            geo_raw[key] = fc
            geo_bytes[key] = original
            geo_old[key] = rel_geo
        fc = geo_raw[key]
        feats = fc.get("features")
        if not isinstance(feats, list):
            raise SystemExit(f"{key} is not a FeatureCollection")
        kid = "school:" + d["geoid"]
        in_geo = any(str((f.get("properties") or {}).get("k")) == d["geoid"] for f in feats)
        in_names = kid in have_names
        if in_geo and in_names:
            continue
        if not in_geo:
            feats.append(feature_of(d))
        if not in_names:
            names.append(name_row(d))
            have_names.add(kid)
            names_changed = True
        added.append(d["geoid"])

    if not added:
        return {"added": [], "changed": False}

    new_geo_rel = {}
    payloads = {}
    for d in districts:
        if d["geoid"] not in added:
            continue
        key = f"{PLAN}/{d['fips']}"
        if key in new_geo_rel:
            continue
        if dump_geo(geo_raw[key]) == geo_bytes[key]:
            continue
        raw = dump_geo(geo_raw[key])
        fips = key.rsplit("/", 1)[1]
        rel_new = f"geo/{PLAN}/{fips}.{sha32(raw)}.json.gz"
        new_geo_rel[key] = rel_new
        payloads[rel_new] = raw
        geo[key] = rel_new

    names_new = names_rel
    if names_changed:
        names_raw = dump_names(names)
        if names_raw != gzip.decompress(names_path.read_bytes()):
            names_new = f"geo/us-school-names.{sha32(names_raw)}.json.gz"
            files["school_index"] = names_new
            payloads[names_new] = names_raw

    if not payloads:
        raise SystemExit("districts were missing but no pack changed")

    manifest_raw = dump_json(manifest)
    manifest_name = f"manifest.{sha32(manifest_raw)}.json"
    manifest_rel = f"{snap.relative_to(stage).as_posix()}/{manifest_name}"

    # Write the new packs first, then the manifest, then retarget the page.
    for rel_new, raw in payloads.items():
        write_gz(snap / rel_new, raw)
    (snap / manifest_name).write_bytes(manifest_raw)
    old_manifest_rel = rel
    index = index_path.read_text(encoding="utf-8")
    old_base = Path(old_manifest_rel).name
    new_base = manifest_name
    if old_base not in index and old_base != new_base:
        raise SystemExit(f"index.html does not name {old_base}")
    if old_base != new_base:
        index_path.write_text(index.replace(old_base, new_base), encoding="utf-8")
        current_text = current_path.read_text(encoding="utf-8")
        if old_base not in current_text:
            raise SystemExit(f"current.json does not name {old_base}")
        current_path.write_text(current_text.replace(old_base, new_base), encoding="utf-8")
        if manifest_path.is_file() and manifest_path.resolve() != (snap / manifest_name).resolve():
            manifest_path.unlink()
    for key, rel_old in geo_old.items():
        rel_new = new_geo_rel.get(key)
        if rel_new and rel_new != rel_old:
            oldp = snap / rel_old
            if oldp.is_file() and oldp.resolve() != (snap / rel_new).resolve():
                oldp.unlink()
    old_names = snap / names_rel
    if names_new != names_rel and old_names.is_file() and old_names.resolve() != (snap / names_new).resolve():
        old_names.unlink()
    return {"added": added, "changed": True, "manifest": "/" + manifest_rel}


def main(argv):
    if len(argv) != 2:
        raise SystemExit("usage: patch_school_districts.py <stage-dir>")
    result = patch(Path(argv[1]))
    if result["changed"]:
        print("school districts added:", ", ".join(result["added"]))
    else:
        print("school districts already present")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
