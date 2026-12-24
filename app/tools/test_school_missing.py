#!/usr/bin/env python3
"""The five v3b school districts missing from udx046 are pinned and get packed.

The patcher splices data/schools/v3b-missing-districts.json into a snapshot
stage. This builds a small stage in the same shape (per-state school packs,
the name index, the manifest, current.json, index.html), runs the patcher,
and checks those districts are present. A Pennsylvania placeholder and two
California rows that share a GEOID are left as they were.
"""
import hashlib
import json
import shutil
import tempfile
from pathlib import Path

import patch_school_districts as patcher

PINNED = (
    ("2306150", "23", "Grand Lake Stream Plantation", "u"),
    ("2623460", "26", "Melvindale-Northern Allen Park Schools", "u"),
    ("3307050", "33", "White Mountains Regional School District", "u"),
    ("3413560", "34", "Ramapo Indian Hills Regional High School District", "s"),
    ("4826220", "48", "LaPoynor Independent School District", "u"),
)


def sha32(data):
    return hashlib.sha256(data).hexdigest()[:32]


def square(k, name, kind, lon, lat):
    ring = [[lon, lat], [lon + 0.1, lat], [lon + 0.1, lat + 0.1], [lon, lat + 0.1], [lon, lat]]
    return {
        "type": "Feature",
        "properties": {"k": k, "n": name, "t": kind},
        "geometry": {"type": "Polygon", "coordinates": [ring]},
    }


def write_pack(snap, fips, features):
    fc = {"type": "FeatureCollection", "features": features}
    raw = patcher.dump_geo(fc)
    rel = f"geo/us-school-unified-2024/{fips}.{sha32(raw)}.json.gz"
    patcher.write_gz(snap / rel, raw)
    return rel


def stage_of(root):
    snap = root / "snap" / "udx046"
    geo = {}
    # One ordinary district in each state that gains a v3b district.
    for fips, lon in (("23", -70.0), ("26", -84.0), ("33", -71.5), ("34", -74.5), ("48", -97.0)):
        geo[f"us-school-unified-2024/{fips}"] = write_pack(
            snap, fips, [square(fips + "0001", f"Keep {fips}", "u", lon, 40.0)]
        )
    geo["us-school-unified-2024/42"] = write_pack(
        snap, "42", [square("4299997", "School District Not Defined", "u", -80.0, 41.0)]
    )
    geo["us-school-unified-2024/06"] = write_pack(
        snap,
        "06",
        [
            square("0600045", "Orland Joint Unified School District", "u", -122.2, 39.7),
            square("0600045", "Orland Joint Unified School District (9-12)", "u", -122.0, 39.6),
        ],
    )
    names = [
        ["school:0600045", "Orland Joint Unified School District", "06", "u"],
        ["school:0600045", "Orland Joint Unified School District (9-12)", "06", "u"],
        ["school:2300001", "Keep 23", "23", "u"],
        ["school:4299997", "School District Not Defined", "42", "u"],
    ]
    names_raw = patcher.dump_names(names)
    names_rel = f"geo/us-school-names.{sha32(names_raw)}.json.gz"
    patcher.write_gz(snap / names_rel, names_raw)
    manifest = {
        "dataset_version": "udx046",
        "files": {"school_index": names_rel},
        "geo": geo,
    }
    manifest_raw = patcher.dump_json(manifest)
    manifest_name = f"manifest.{sha32(manifest_raw)}.json"
    (snap / manifest_name).write_bytes(manifest_raw)
    pointer = f"/snap/udx046/{manifest_name}"
    (root / "current.json").write_text(
        json.dumps({"v": 1, "dv": "udx046", "manifest": pointer}, separators=(",", ":")),
        encoding="utf-8",
    )
    (root / "index.html").write_text(
        f"<!-- dex248 -->\n<script>{pointer}</script>\n<script>{pointer}</script>\n",
        encoding="utf-8",
    )
    return root


def features(path):
    return patcher.read_gz_json(path)["features"]


def main():
    districts = patcher.load_districts()
    by_id = {d["geoid"]: d for d in districts}
    assert list(by_id) == [row[0] for row in PINNED]
    for geoid, fips, name, kind in PINNED:
        d = by_id[geoid]
        assert d["fips"] == fips and d["v3b_name"] == name and d["t"] == kind
        assert d["geoid"].startswith(fips)
        assert patcher.census_point_inside(d), geoid
        feat = patcher.feature_of(d)
        assert feat["properties"] == {"k": geoid, "n": name, "t": kind}
        ring = feat["geometry"]["coordinates"][0]
        assert ring[0] == ring[-1]
        assert len(ring) >= 4

    root = Path(tempfile.mkdtemp(prefix="udx-schools-"))
    try:
        stage_of(root)
        untouched = {}
        snap = root / "snap" / "udx046"
        for rel in json.loads((snap / next(snap.glob("manifest.*.json")).name).read_text())["geo"].values():
            if "/42." in rel or "/06." in rel:
                untouched[rel] = (snap / rel).read_bytes()
        first = patcher.patch(root)
        assert first["changed"] is True
        assert first["added"] == [row[0] for row in PINNED]
        manifest_path = root / first["manifest"].lstrip("/")
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        names = patcher.read_gz_json(snap / manifest["files"]["school_index"])
        listed = {(row[0], row[1], row[2], row[3]) for row in names}
        for geoid, fips, name, kind in PINNED:
            assert ("school:" + geoid, name, fips, kind) in listed
            rel = manifest["geo"][f"us-school-unified-2024/{fips}"]
            feats = features(snap / rel)
            hit = [f for f in feats if f["properties"]["k"] == geoid]
            assert len(hit) == 1, geoid
            assert hit[0]["properties"]["n"] == name
            assert hit[0]["geometry"]["type"] == "Polygon"
            keep = [f for f in feats if f["properties"]["k"] == fips + "0001"]
            assert len(keep) == 1 and keep[0]["properties"]["n"] == f"Keep {fips}"
        # The extra placeholder and the repeated California id are unchanged.
        for rel, blob in untouched.items():
            assert (snap / rel).read_bytes() == blob, rel
        pa = features(snap / manifest["geo"]["us-school-unified-2024/42"])
        assert [f["properties"]["k"] for f in pa] == ["4299997"]
        ca = features(snap / manifest["geo"]["us-school-unified-2024/06"])
        assert [f["properties"]["n"] for f in ca] == [
            "Orland Joint Unified School District",
            "Orland Joint Unified School District (9-12)",
        ]
        assert ("school:4299997", "School District Not Defined", "42", "u") in listed
        assert sum(1 for row in names if row[0] == "school:0600045") == 2
        page = (root / "index.html").read_text(encoding="utf-8")
        current = json.loads((root / "current.json").read_text(encoding="utf-8"))
        assert current["manifest"] == first["manifest"]
        assert page.count(Path(first["manifest"]).name) == 2
        assert "dex248" in page
        before = {p.relative_to(root).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
                  for p in root.rglob("*") if p.is_file()}
        second = patcher.patch(root)
        assert second == {"added": [], "changed": False}
        after = {p.relative_to(root).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
                 for p in root.rglob("*") if p.is_file()}
        assert before == after
    finally:
        shutil.rmtree(root)
    print("school districts: 5 v3b districts pack into the snapshot; PA 4299997 and CA 0600045 stay")


if __name__ == "__main__":
    main()
