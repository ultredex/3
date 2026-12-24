#!/usr/bin/env python3
"""Add the 2026 (120th Congress) House lines for nine states to an Ultredex deploy stage.

v3b draws AL, CA, FL, LA, NC, OH, TN, TX and UT on Census TIGER/Line 2026 cd120
rings, encoded in ge0r9b/v3 v3/app/public/data/uscd2026.js. udx046 only has
us-cd-119. This writes those rings, decoded and pinned in
data/congress/uscd2026-cd120.json.gz, as geo/us-cd-120/<fips>.<sha8>.json.gz in
the snapshot's own shape (FeatureCollection, properties k = GEOID, n = the
cd119 name), adds manifest geo keys "us-cd-120/<fips>", and points the stage
index.html and current.json at the new manifest. The source is the committed
gzip only. Nothing is fetched at deploy time. us-cd-119 files, cd119.json,
profile shards and app.js are not touched. Derived output stays on the stage.
A second run changes nothing.

  python3 app/tools/patch_cd120.py <stage-dir> [--replace-119]

--replace-119 (NOT the default; needs a decision, see SPEC.md): instead point
the existing "us-cd-119/<fips>" keys of the nine states at the new packs, so the
unchanged app draws the 2026 lines. Ids stay cd119:.
"""
import gzip
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "data" / "congress" / "uscd2026-cd120.json.gz"
# ge0r9b/v3 branch app, v3/app/public/data/uscd2026.js. Also stored in the gzip.
SOURCE_COMMIT = "585ae2852f212e9d8df37dd07030eb40b1925a1f"
SOURCE_SHA256 = "6219f6e9fc61dee4b4aca43b020922d9885d2ae0ae980a6a2b9bfc4fd84c3f22"
STATES = {
    "Alabama": "01", "California": "06", "Florida": "12", "Louisiana": "22",
    "North Carolina": "37", "Ohio": "39", "Tennessee": "47", "Texas": "48", "Utah": "49",
}
EXPECT = {"01": 7, "06": 52, "12": 28, "22": 6, "37": 14, "39": 15, "47": 9, "48": 38, "49": 4}
NEW_PLAN = "us-cd-120"
OLD_PLAN = "us-cd-119"


def sha(data, n):
    return hashlib.sha256(data).hexdigest()[:n]


def dump(obj):
    return json.dumps(obj, separators=(",", ":"), ensure_ascii=False).encode()


def read_gz(path):
    return gzip.decompress(path.read_bytes())


def decode_ring(flat):
    pts, x, y = [], 0, 0
    for i in range(0, len(flat), 2):
        x += flat[i]
        y += flat[i + 1]
        pts.append([x / 1000, y / 1000])
    if pts and pts[0] != pts[-1]:
        pts.append(list(pts[0]))  # v3b leaves some rings open; GeoJSON rings are closed
    return pts


def geometry(polys):
    out = []
    for poly in polys:
        rings = [decode_ring(r) for r in poly]
        rings = [r for r in rings if len(r) >= 4]
        if rings:
            out.append(rings)
    if not out:
        raise SystemExit("district with no ring")
    if len(out) == 1:
        return {"type": "Polygon", "coordinates": out[0]}
    return {"type": "MultiPolygon", "coordinates": out}


def load_rows():
    doc = json.loads(gzip.decompress(SOURCE.read_bytes()))
    if doc.get("source_sha256") != SOURCE_SHA256:
        raise SystemExit("pinned uscd2026 source hash is not the reviewed one")
    if SOURCE_COMMIT not in str(doc.get("source") or ""):
        raise SystemExit("pinned uscd2026 source commit is not the reviewed one")
    by_state = {}
    for name, dist, polys in doc["rows"]:
        fips = STATES.get(name)
        if not fips:
            raise SystemExit(f"unexpected state {name}")
        by_state.setdefault(fips, {})[fips + str(dist).zfill(2)] = polys
    for fips, n in EXPECT.items():
        if len(by_state.get(fips, {})) != n:
            raise SystemExit(f"state {fips} has {len(by_state.get(fips, {}))} districts, expected {n}")
    if sum(len(v) for v in by_state.values()) != 173:
        raise SystemExit("expected 173 districts")
    return by_state


def patch(stage, replace=False):
    stage = Path(stage)
    rows = load_rows()
    current_path, index_path = stage / "current.json", stage / "index.html"
    current = json.loads(current_path.read_text(encoding="utf-8"))
    rel = str(current.get("manifest") or "").lstrip("/")
    if not rel.startswith("snap/") or not rel.endswith(".json"):
        raise SystemExit(f"current.json manifest is not a snapshot path: {current.get('manifest')}")
    manifest_path = stage / rel
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    if dump(manifest) != manifest_path.read_bytes():
        raise SystemExit("manifest JSON does not round-trip; not rewriting it")
    snap = manifest_path.parent
    geo = manifest["geo"]

    payloads, updates, olds = {}, {}, {}
    for fips in sorted(EXPECT):
        old_key = f"{OLD_PLAN}/{fips}"
        old_rel = geo.get(old_key)
        if not old_rel:
            raise SystemExit(f"manifest has no {old_key}")
        old_fc = json.loads(read_gz(snap / old_rel))
        names = {str(f["properties"]["k"]): f["properties"] for f in old_fc["features"]}
        if set(names) != set(rows[fips]):
            raise SystemExit(f"{fips}: cd119 GEOIDs and cd120 GEOIDs differ")
        feats = [
            {"type": "Feature", "properties": names[k], "geometry": geometry(rows[fips][k])}
            for k in [str(f["properties"]["k"]) for f in old_fc["features"]]
        ]
        raw = dump({"type": "FeatureCollection", "features": feats})
        new_rel = f"geo/{NEW_PLAN}/{fips}.{sha(raw, 8)}.json.gz"
        key = old_key if replace else f"{NEW_PLAN}/{fips}"
        if geo.get(key) == new_rel and (snap / new_rel).is_file():
            continue
        payloads[new_rel] = raw
        if replace and geo.get(key) != new_rel:
            olds[key] = geo.get(key)
        updates[key] = new_rel

    if not updates:
        return {"changed": False}
    geo.update(updates)
    manifest_raw = dump(manifest)
    manifest_name = f"manifest.{sha(manifest_raw, 32)}.json"
    for new_rel, raw in payloads.items():
        (snap / new_rel).parent.mkdir(parents=True, exist_ok=True)
        (snap / new_rel).write_bytes(gzip.compress(raw, 9, mtime=0))
    (snap / manifest_name).write_bytes(manifest_raw)
    old_base = Path(rel).name
    if old_base != manifest_name:
        index = index_path.read_text(encoding="utf-8")
        if old_base not in index:
            raise SystemExit(f"index.html does not name {old_base}")
        index_path.write_text(index.replace(old_base, manifest_name), encoding="utf-8")
        ct = current_path.read_text(encoding="utf-8")
        if old_base not in ct:
            raise SystemExit(f"current.json does not name {old_base}")
        current_path.write_text(ct.replace(old_base, manifest_name), encoding="utf-8")
        manifest_path.unlink()
    if replace:
        for key, old_rel in olds.items():
            p = snap / old_rel
            if old_rel and p.is_file() and old_rel != updates[key]:
                p.unlink()
    return {"changed": True, "manifest": manifest_name, "keys": updates}


def main(argv):
    args = [a for a in argv[1:] if a != "--replace-119"]
    if len(args) != 1:
        raise SystemExit("usage: patch_cd120.py <stage-dir> [--replace-119]")
    r = patch(Path(args[0]), replace="--replace-119" in argv)
    print("cd120:", "manifest " + r["manifest"] if r["changed"] else "already present")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
