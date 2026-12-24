"""A cached uszcta.js whose sha256 matches the pin is reused.

The download is not started. A file with a different sha256 is not treated
as a hit. --clean-cache removes the cache after a successful build.
"""
import hashlib
import importlib.util
import os
import stat
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location(
    "build_zip_tiers", ROOT / "tools" / "postal" / "build_zip_tiers.py"
)
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)


def _restore(saved):
    mod.CACHE, mod.PIN_SHA, mod.PIN_BYTES = saved
    os.environ["PATH"] = saved_path[0]


saved_path = [os.environ.get("PATH", "")]


def test_sha_match_reuses_cache_and_skips_download(tmp=None):
    body = b"postal-pin-fixture"
    digest = hashlib.sha256(body).hexdigest()
    base = Path(tmp) if tmp else Path(os.environ.get("TMPDIR", "/tmp")) / "postal-cache-test"
    base.mkdir(parents=True, exist_ok=True)
    cache = base / "uszcta.js"
    cache.write_bytes(body)
    called = base / "gh-called"
    if called.exists():
        called.unlink()
    bindir = base / "bin"
    bindir.mkdir(exist_ok=True)
    gh = bindir / "gh"
    gh.write_text("#!/bin/sh\necho called > '%s'\nexit 1\n" % called)
    gh.chmod(gh.stat().st_mode | stat.S_IEXEC)

    saved = (mod.CACHE, mod.PIN_SHA, mod.PIN_BYTES)
    saved_path[0] = os.environ.get("PATH", "")
    mod.CACHE = str(cache)
    mod.PIN_SHA = digest
    mod.PIN_BYTES = len(body)
    os.environ["PATH"] = str(bindir) + os.pathsep + saved_path[0]
    try:
        got = mod.fetch_zcta()
        assert got == body
        assert not called.exists(), "a matching cache must not call gh"
        cache.write_bytes(b"not-the-pin")
        try:
            mod.fetch_zcta()
        except SystemExit:
            pass
        else:
            raise AssertionError("a mismatched cache must not be reused")
        assert called.exists(), "a mismatched cache must try the download"
    finally:
        _restore(saved)
    print("postal cache: sha256 match reuses the file and skips the download")


def test_clean_cache_deletes_the_source(tmp=None):
    base = Path(tmp) if tmp else Path(os.environ.get("TMPDIR", "/tmp")) / "postal-clean-test"
    base.mkdir(parents=True, exist_ok=True)
    cache = base / "uszcta.js"
    cache.write_bytes(b"pin")
    saved = mod.CACHE
    mod.CACHE = str(cache)
    old = os.environ.get("POSTAL_CLEAN_CACHE")
    try:
        assert mod.want_clean(["build_zip_tiers.py", "/tmp/out", "--clean-cache"])
        os.environ["POSTAL_CLEAN_CACHE"] = "1"
        assert mod.want_clean(["build_zip_tiers.py", "/tmp/out"])
        os.environ.pop("POSTAL_CLEAN_CACHE", None)
        assert not mod.want_clean(["build_zip_tiers.py", "/tmp/out"])
        mod.drop_cache()
        assert not cache.exists()
    finally:
        mod.CACHE = saved
        if old is None:
            os.environ.pop("POSTAL_CLEAN_CACHE", None)
        else:
            os.environ["POSTAL_CLEAN_CACHE"] = old
    print("postal cache: --clean-cache deletes the cached source")


def test_gzip_os_byte_is_unix():
    import gzip
    raw = b"postal-gzip-os" * 40
    gz = mod.gzip9(raw)
    assert gz[9] == 3
    assert gzip.decompress(gz) == raw
    other = bytearray(gz)
    other[9] = 255
    assert len(other) == len(gz)
    assert hashlib.sha256(bytes(other)).digest() != hashlib.sha256(gz).digest()
    print("postal gzip: OS byte pinned to 3, payload and length unchanged")


if __name__ == "__main__":
    test_sha_match_reuses_cache_and_skips_download(sys.argv[1] if len(sys.argv) > 1 else None)
    test_clean_cache_deletes_the_source()
    test_gzip_os_byte_is_unix()
