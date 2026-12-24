"""export_snapshot.py emits /valid-to.json in the shape vc() parses.

The run uses a fixture and does not open Postgres. The output path is gitignored.
"""
import json
import os
import stat
import subprocess
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

TOOLS = Path(__file__).resolve().parent
REPO = TOOLS.parents[1]
EXPORTER = TOOLS / "export_snapshot.py"
sys.path.insert(0, str(TOOLS))
import valid_to  # noqa: E402

# Skycraft Air Transport keeps valid_to 1994-01-01 (migration 0018). YAGO's
# end date was cleared and must not appear. Q1 is a future date: vc() stores
# it, and the dissolved-year helper does not.
FIXTURE = {
    "dataset_version": "udx046",
    "profiles": {
        "wikidata:Q7537634": {"name": "Skycraft Air Transport", "valid_to": "1994-01-01"},
        "wikidata:Q8045809": {"name": "YAGO", "valid_to": None},
        "wikidata:Q1": {"valid_to": "2099-01-01"},
        "wikidata:Qbad": {"valid_to": "not-a-date"},
        "wikidata:Qtime": {"valid_to": "2001-02-03T00:00:00Z"},
        "county:42101": {"valid_to": None},
    },
    "county_members": {
        "09": {"09001": [4]},
        "42": {"42101": [0, 1, 2]},
        "06": {"06037": []},
    },
}
EXPECTED = (
    b'{"dataset_version":"udx046","valid_to":{"wikidata:Q1":"2099-01-01",'
    b'"wikidata:Q7537634":"1994-01-01","wikidata:Qtime":"2001-02-03"},'
    b'"county_n":{"09001":1,"42101":3}}'
)


def _dissolved_year(day, today):
    """uo() in app.js: the year when YYYY-MM-DD is before today, else ''."""
    if not isinstance(day, str) or len(day) < 10:
        return ""
    day = day[:10]
    if day >= today:
        return ""
    return day[:4]


def _run_exporter(fixture_path, out_path, trap):
    env = os.environ.copy()
    env["UDX_VALID_TO_FIXTURE"] = str(fixture_path)
    env["UDX_VALID_TO_OUT"] = str(out_path)
    env["UDX_PG_BIN"] = str(trap)
    env["DATABASE_URL"] = "postgres://fixture:fixture@127.0.0.1:1/not-neon"
    env.pop("PGHOST", None)
    return subprocess.run(
        [sys.executable, str(EXPORTER)],
        env=env,
        cwd=str(TOOLS),
        capture_output=True,
        text=True,
        timeout=60,
    )


def _stage(root, profiles, members, px=None, dv="udx046"):
    snap = root / "snap" / dv
    (snap / "p").mkdir(parents=True, exist_ok=True)
    (snap / "members").mkdir(exist_ok=True)
    (snap / "p" / "aa.json").write_text(json.dumps(profiles), encoding="utf-8")
    rels = {}
    for state, dex in members.items():
        name = f"members/{state}.json"
        (snap / "members" / f"{state}.json").write_text(
            json.dumps({"dex": dex, "people": {"42101": [0, 1, 2, 3, 4]}}),
            encoding="utf-8",
        )
        rels[state] = name
    man = {"dataset_version": dv, "shards": {"aa": "p/aa.json"}, "members": rels}
    if px:
        (snap / "px").mkdir(exist_ok=True)
        (snap / "gx").mkdir(exist_ok=True)
        (snap / "px" / "ab.json").write_text(json.dumps(px), encoding="utf-8")
        (snap / "gx" / "index.json").write_text(json.dumps({"px": {"ab": "px/ab.json"}}), encoding="utf-8")
        man["gx"] = {"index": "gx/index.json"}
    (snap / "manifest.json").write_text(json.dumps(man), encoding="utf-8")
    (root / "current.json").write_text(
        json.dumps({"v": 1, "dv": dv, "manifest": f"/snap/{dv}/manifest.json"}),
        encoding="utf-8",
    )


def test_exporter_shape_year_county_and_gitignore():
    with tempfile.TemporaryDirectory() as d:
        root = Path(d)
        fixture = root / "fixture.json"
        fixture.write_text(json.dumps(FIXTURE), encoding="utf-8")
        out = root / "valid-to.json"
        marker = root / "psql-called"
        trap = root / "psql"
        trap.write_text(f"#!/bin/sh\necho called > {marker}\nexit 1\n", encoding="utf-8")
        trap.chmod(trap.stat().st_mode | stat.S_IEXEC)
        first = _run_exporter(fixture, out, trap)
        assert first.returncode == 0, first.stderr
        assert not marker.exists()
        assert "psql failed" not in first.stderr
        raw = out.read_bytes()
        second = _run_exporter(fixture, root / "again.json", trap)
        assert second.returncode == 0, second.stderr
        assert (root / "again.json").read_bytes() == raw
        assert raw == EXPECTED
        assert not any(c in raw for c in (b" ", b"\n", b"\t"))
        doc = json.loads(raw)
        assert list(doc) == ["dataset_version", "valid_to", "county_n"]
        assert doc["dataset_version"] == "udx046"
        assert "wikidata:Q8045809" not in doc["valid_to"]
        assert "wikidata:Qbad" not in doc["valid_to"]
        today = datetime.now(timezone.utc).date().isoformat()
        year = _dissolved_year(doc["valid_to"]["wikidata:Q7537634"], today)
        assert year == "1994"
        assert "Dissolved " + year == "Dissolved 1994"
        assert _dissolved_year(doc["valid_to"]["wikidata:Q1"], today) == ""
        assert doc["valid_to"]["wikidata:Qtime"] == "2001-02-03"
        assert doc["county_n"]["42101"] == 3
        assert isinstance(doc["county_n"]["42101"], int)
        assert doc["county_n"]["county:42101"[7:]] == 3
        assert "06037" not in doc["county_n"]
        assert b'"42101":3' in raw
        assert b'"42101":"3"' not in raw

        src = EXPORTER.read_text(encoding="utf-8")
        assert "where valid_to is not null" in src
        assert "emit_valid_to(" in src

        ignored = REPO / "app" / "public" / "valid-to.json"
        ignored.write_bytes(raw)
        try:
            check = subprocess.run(
                ["git", "check-ignore", "-q", "--", "app/public/valid-to.json"],
                cwd=str(REPO),
            )
            assert check.returncode == 0
            listed = subprocess.run(
                ["git", "ls-files", "--error-unmatch", "--", "app/public/valid-to.json"],
                cwd=str(REPO),
                capture_output=True,
            )
            assert listed.returncode != 0
            status = subprocess.run(
                ["git", "status", "--porcelain", "--", "app/public/valid-to.json"],
                cwd=str(REPO),
                capture_output=True,
                text=True,
            )
            assert status.stdout.strip() == ""
        finally:
            ignored.unlink(missing_ok=True)


def test_stage_rebuild_matches_snapshot():
    profiles = FIXTURE["profiles"]
    members = FIXTURE["county_members"]
    with tempfile.TemporaryDirectory() as d:
        root = Path(d)
        _stage(root, profiles, members)
        out = root / "valid-to.json"
        assert valid_to.write_stage(root, out) == EXPECTED
        assert out.read_bytes() == EXPECTED
        px = {"county:gb-e10000002": {"valid_to": "2020-03-31"}}
        _stage(root, profiles, members, px=px)
        with_px = json.loads(valid_to.from_stage(root))
        assert with_px["valid_to"]["county:gb-e10000002"] == "2020-03-31"
        assert with_px["dataset_version"] == "udx046"
        assert with_px["county_n"] == json.loads(EXPECTED)["county_n"]
        assert list(with_px) == ["dataset_version", "valid_to", "county_n"]


if __name__ == "__main__":
    test_exporter_shape_year_county_and_gitignore()
    test_stage_rebuild_matches_snapshot()
    print("ok")
