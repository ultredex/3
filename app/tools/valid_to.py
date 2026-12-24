"""Build /valid-to.json for vc() in app/public/app.js.

The file is generated, not committed. vc() keeps a date only when
dataset_version matches the snapshot manifest, the value matches
/^\\d{4}-\\d{2}-\\d{2}/, and it stores the first 10 characters. It keeps
county_n only when the value is a JSON number. br() then looks up the
geoid, the id with the "county:" prefix removed.

migration 0018: dex.org.valid_to is the end date this file exports.
county_n is the number of Dex listing rows in each county (the members
file's dex array), which is what the county sort uses. Keys are sorted.
The bytes are compact JSON with no trailing newline, the same encoding
as JSON.stringify of that object.

Nothing here opens a database connection.
"""
import json
import os
import re
import sys
from pathlib import Path

DATE = re.compile(r"^\d{4}-\d{2}-\d{2}")
DEFAULT_OUT = Path(__file__).resolve().parent.parent / "public" / "valid-to.json"


def _dates(profiles):
    out = {}
    for id_, rec in profiles.items():
        if not isinstance(id_, str) or not isinstance(rec, dict):
            continue
        vt = rec.get("valid_to")
        if isinstance(vt, str) and DATE.match(vt):
            out[id_] = vt[:10]
    return {k: out[k] for k in sorted(out)}


def _counts(county_members):
    out = {}
    for state in sorted(county_members):
        counties = county_members[state]
        if not isinstance(counties, dict):
            continue
        for key, idxs in counties.items():
            if not isinstance(idxs, (list, tuple, set)) or len(idxs) == 0:
                continue
            out[str(key)] = len(idxs)
    return {k: out[k] for k in sorted(out)}


def valid_to_bytes(dataset_version, profiles, county_members):
    """Exact document vc() parses. Stable key order, compact UTF-8 JSON."""
    doc = {
        "dataset_version": dataset_version,
        "valid_to": _dates(profiles),
        "county_n": _counts(county_members),
    }
    return json.dumps(doc, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


def emit_valid_to(dest, dataset_version, profiles, county_members):
    data = valid_to_bytes(dataset_version, profiles, county_members)
    dest = Path(dest)
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(data)
    return data


def run_fixture():
    """UDX_VALID_TO_FIXTURE is a JSON file of profiles and county_members.

    Used by the exporter test. Exits before export_snapshot.py opens Postgres.
    """
    spec = json.loads(Path(os.environ["UDX_VALID_TO_FIXTURE"]).read_text(encoding="utf-8"))
    dest = os.environ.get("UDX_VALID_TO_OUT") or str(DEFAULT_OUT)
    data = emit_valid_to(dest, spec["dataset_version"], spec.get("profiles") or {}, spec.get("county_members") or {})
    print(f"valid-to.json {len(data)} bytes", file=sys.stderr)
    return data


def _load_json(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def _take_profiles(profiles, path):
    doc = _load_json(path)
    if not isinstance(doc, dict):
        raise SystemExit(f"valid-to: profile shard is not an object: {path}")
    for id_, rec in doc.items():
        if isinstance(id_, str) and isinstance(rec, dict):
            profiles.setdefault(id_, rec)


def from_stage(stage):
    """Rebuild the file from a deploy stage's snapshot.

    Profile shards (p/) and gx px shards supply valid_to. members/*.json
    dex arrays supply county_n. dataset_version comes from the manifest,
    which is the value vc() compares.
    """
    stage = Path(stage)
    cur_path = stage / "current.json"
    if not cur_path.is_file():
        raise SystemExit(f"valid-to: stage has no current.json: {stage}")
    cur = _load_json(cur_path)
    man_rel = str(cur.get("manifest") or "").lstrip("/")
    if not man_rel:
        raise SystemExit("valid-to: current.json has no manifest")
    man_path = stage / man_rel
    if not man_path.is_file():
        raise SystemExit(f"valid-to: manifest missing: {man_path}")
    man = _load_json(man_path)
    dv = man.get("dataset_version")
    if not isinstance(dv, str) or not dv:
        raise SystemExit("valid-to: manifest has no dataset_version")
    snap = man_path.parent
    profiles = {}
    for rel in (man.get("shards") or {}).values():
        if not isinstance(rel, str):
            raise SystemExit("valid-to: shard path is not a string")
        _take_profiles(profiles, snap / rel)
    gx = man.get("gx") or {}
    index = gx.get("index") if isinstance(gx, dict) else None
    if isinstance(index, str) and index:
        gxi = _load_json(snap / index)
        for rel in (gxi.get("px") or {}).values():
            if isinstance(rel, str):
                _take_profiles(profiles, snap / rel)
    county_members = {}
    for rel in (man.get("members") or {}).values():
        if not isinstance(rel, str):
            raise SystemExit("valid-to: members path is not a string")
        body = _load_json(snap / rel)
        dex = body.get("dex") if isinstance(body, dict) else None
        if isinstance(dex, dict):
            county_members.setdefault("dex", {}).update(dex)
    return valid_to_bytes(dv, profiles, county_members)


def write_stage(stage, out):
    """Rebuild /valid-to.json from the snapshot on the stage and write it."""
    data = from_stage(stage)
    out = Path(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(data)
    return data


def main(argv):
    if os.environ.get("UDX_VALID_TO_FIXTURE"):
        run_fixture()
        return 0
    if len(argv) == 4 and argv[0] == "--stage" and argv[2] == "--out":
        data = write_stage(argv[1], argv[3])
        print(f"valid-to.json {len(data)} bytes", file=sys.stderr)
        return 0
    sys.exit("usage: valid_to.py --stage <stage-dir> --out <file>")


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
