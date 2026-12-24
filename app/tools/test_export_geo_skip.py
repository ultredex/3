"""Missing geo inputs are skipped; --require-geo and a missing database still fail.

The skip check runs against a temp directory. UDX_GEO_SKIP_ONLY stops after the
warnings so this does not need Postgres. A normal run still dies when psql or
the database is absent.
"""
import os
import subprocess
import sys
import tempfile
from pathlib import Path

EXPORTER = Path(__file__).resolve().parent / "export_snapshot.py"

# step -> path under the temp root (directory when the whole tree is absent)
STEPS = (
    ("geo", "geo"),
    ("tiles", "tiles"),
    ("tiger", "tiger"),
    ("store points", "static/points/org_location-establishment-main-20261029.tsv.gz"),
    ("geo_geom", "static/geo/geo_geom-v3-20261020.tsv.gz"),
    ("churches", "r2s/churches_all.csv"),
    ("people", "people/raw/legislators-current.yaml"),
)


def _env(root, **extra):
    env = os.environ.copy()
    env["UDX_GEO"] = str(root / "geo")
    env["UDX_TILES"] = str(root / "tiles")
    env["UDX_TIGER"] = str(root / "tiger")
    env["UDX_STATIC"] = str(root / "static")
    env["UDX_PEOPLE"] = str(root / "people")
    env["UDX_R2S"] = str(root / "r2s")
    env["UDX_NO_CURRENT"] = "1"
    env["PYTHONUNBUFFERED"] = "1"
    env.pop("UDX_GEO_SKIP_ONLY", None)
    env.update(extra)
    return env


def _run(root, args=(), **extra):
    return subprocess.run(
        [sys.executable, str(EXPORTER), *args],
        env=_env(root, **extra),
        cwd=str(EXPORTER.parent),
        capture_output=True,
        text=True,
        timeout=60,
    )


def _lines(root):
    return [f"skip: {step} (missing {root / rel})" for step, rel in STEPS]


def test_skip_warns_and_exits_0():
    with tempfile.TemporaryDirectory() as d:
        root = Path(d)
        r = _run(root, UDX_GEO_SKIP_ONLY="1")
        assert r.returncode == 0, r.stderr
        out = r.stdout
        for line in _lines(root):
            assert line in out, line


def test_require_geo_fails():
    with tempfile.TemporaryDirectory() as d:
        root = Path(d)
        r = _run(root, ("--require-geo",))
        assert r.returncode != 0
        blob = r.stdout + r.stderr
        assert f"skip: geo (missing {root / 'geo'})" in blob
        assert "psql" not in blob


def test_missing_db_still_fails():
    with tempfile.TemporaryDirectory() as d:
        root = Path(d)
        r = _run(root)
        assert r.returncode != 0
        for line in _lines(root):
            assert line in r.stdout, line
        assert "psql" in r.stderr


if __name__ == "__main__":
    test_skip_warns_and_exits_0()
    test_require_geo_fails()
    test_missing_db_still_fails()
    print("ok")
