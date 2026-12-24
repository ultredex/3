"""Two wadm pack builds hash the same, including the gzip header.

Python 3.11+ gzip.compress(..., mtime=0) stores zlib's OS byte (3 on Linux).
GzipFile stores mtime 0, no filename, and OS 255, which is the header on every
shipped pack. The JSON is unchanged; only that byte moves the content hash.
"""
import ast
import gzip
import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SAMPLE = {
    "type": "FeatureCollection",
    "features": [{
        "type": "Feature",
        "properties": {"k": "no-03", "n": "Oslo"},
        "geometry": {"type": "Point", "coordinates": [10.752, 59.913]},
    }],
}


def load_gz():
    src = (ROOT / "tools/wadm/build_packs.py").read_text()
    fn = next(n for n in ast.parse(src).body if isinstance(n, ast.FunctionDef) and n.name == "gz")
    ns = {}
    exec("import json, gzip, io\n" + ast.unparse(fn), ns)
    return ns["gz"]


def test_header_and_repeat():
    gz = load_gz()
    a = gz(SAMPLE)
    b = gz(SAMPLE)
    assert a == b
    assert hashlib.sha256(a).digest() == hashlib.sha256(b).digest()
    assert a[3] == 0, "filename flag must stay off"
    assert a[4:8] == b"\x00\x00\x00\x00"
    assert a[8] == 2
    assert a[9] == 255, "OS byte must be 255, not zlib's platform code"
    assert json.loads(gzip.decompress(a)) == SAMPLE
    via_zlib = gzip.compress(json.dumps(SAMPLE, separators=(",", ":"), ensure_ascii=False).encode(), 9, mtime=0)
    if via_zlib[9] != 255:
        assert hashlib.sha256(a).digest() != hashlib.sha256(via_zlib).digest()
        assert via_zlib[:9] == a[:9] and via_zlib[10:] == a[10:]


def test_envs_match():
    code = r"""
import ast, hashlib, json, sys
from pathlib import Path
root = Path(sys.argv[1])
src = (root / "tools/wadm/build_packs.py").read_text()
fn = next(n for n in ast.parse(src).body if isinstance(n, ast.FunctionDef) and n.name == "gz")
ns = {}
exec("import json, gzip, io\n" + ast.unparse(fn), ns)
blob = ns["gz"](json.loads(sys.argv[2]))
sys.stdout.buffer.write(hashlib.sha256(blob).digest())
"""
    raw = json.dumps(SAMPLE)
    hashes = []
    for extra in (
        {"TZ": "UTC", "LANG": "C", "LC_ALL": "C", "PYTHONHASHSEED": "0"},
        {"TZ": "Pacific/Kiritimati", "LANG": "de_DE.UTF-8", "LC_ALL": "de_DE.UTF-8", "PYTHONHASHSEED": "12345"},
    ):
        env = os.environ.copy()
        env.update(extra)
        hashes.append(subprocess.check_output([sys.executable, "-c", code, str(ROOT), raw], env=env))
    assert hashes[0] == hashes[1]
    assert len(hashes[0]) == 32


if __name__ == "__main__":
    test_header_and_repeat()
    test_envs_match()
    print("ok wadm gz reproducible")
