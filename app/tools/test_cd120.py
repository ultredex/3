#!/usr/bin/env python3
"""patch_cd120.py adds the nine v3b 2026 House packs to a stage once."""
import gzip
import hashlib
import json
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import patch_cd120 as p

ST = sorted(p.EXPECT)


def square(k):
    return {"type": "Feature", "properties": {"k": k, "n": "Congressional District " + str(int(k[2:]))},
            "geometry": {"type": "Polygon", "coordinates": [[[0, 0], [1, 0], [1, 1], [0, 0]]]}}


def build_stage(root):
    snap = root / "snap" / "udx046"
    geo = {}
    rows = p.load_rows()
    for fips in ST + ["36"]:
        keys = sorted(rows[fips]) if fips in rows else ["3601"]
        raw = p.dump({"type": "FeatureCollection", "features": [square(k) for k in keys]})
        rel = f"geo/us-cd-119/{fips}.{p.sha(raw, 8)}.json.gz"
        (snap / rel).parent.mkdir(parents=True, exist_ok=True)
        (snap / rel).write_bytes(gzip.compress(raw, 9, mtime=0))
        geo[f"us-cd-119/{fips}"] = rel
    mraw = p.dump({"dataset_version": "udx046", "geo": geo, "id_aliases": {"cd:": "cd119:"}})
    name = f"manifest.{p.sha(mraw, 32)}.json"
    (snap / name).write_bytes(mraw)
    (root / "current.json").write_text(json.dumps({"v": 1, "dv": "udx046", "manifest": f"/snap/udx046/{name}"}))
    (root / "index.html").write_text(f'<link rel="preload" href="/snap/udx046/{name}">\n')
    return geo


def manifest(root):
    cur = json.loads((root / "current.json").read_text())
    return cur["manifest"], json.loads((root / cur["manifest"].lstrip("/")).read_text())


def main():
    assert p.SOURCE == p.ROOT / "data" / "congress" / "uscd2026-cd120.json.gz"
    assert p.SOURCE.is_file()
    assert not (p.ROOT / "data" / "congress" / "uscd2026-cd120.json").exists()
    doc = json.loads(gzip.decompress(p.SOURCE.read_bytes()))
    assert doc["source_sha256"] == p.SOURCE_SHA256 == "6219f6e9fc61dee4b4aca43b020922d9885d2ae0ae980a6a2b9bfc4fd84c3f22"
    assert p.SOURCE_COMMIT == "585ae2852f212e9d8df37dd07030eb40b1925a1f"
    assert p.SOURCE_COMMIT in doc["source"]
    with tempfile.TemporaryDirectory() as d:
        root = Path(d)
        before = build_stage(root)
        r = p.patch(root)
        assert r["changed"], "first run adds nothing"
        rel, m = manifest(root)
        assert Path(rel).name in (root / "index.html").read_text(), "index.html not repointed"
        assert m["id_aliases"] == {"cd:": "cd119:"}, "alias changed"
        for fips in ST:
            assert m["geo"][f"us-cd-119/{fips}"] == before[f"us-cd-119/{fips}"], "cd119 moved"
            new = m["geo"][f"us-cd-120/{fips}"]
            raw = gzip.decompress((root / "snap" / "udx046" / new).read_bytes())
            assert p.sha(raw, 8) == new.split(".")[1], "hash name mismatch"
            fc = json.loads(raw)
            assert len(fc["features"]) == p.EXPECT[fips], fips
            for f in fc["features"]:
                assert set(f["properties"]) == {"k", "n"}
                g = f["geometry"]
                polys = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
                for poly in polys:
                    for ring in poly:
                        assert ring[0] == ring[-1], "open ring"
        assert m["geo"]["us-cd-119/36"] == before["us-cd-119/36"]
        assert "us-cd-120/36" not in m["geo"], "a state outside the nine got cd120"
        snap1 = sorted(str(x) for x in root.rglob("*"))
        assert not p.patch(root)["changed"], "second run changed the stage"
        assert sorted(str(x) for x in root.rglob("*")) == snap1
    print("test_cd120 ok")


if __name__ == "__main__":
    main()
