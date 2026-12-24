#!/usr/bin/env python3
"""ZIP1 and ZIP2 outlines for the postal layer. No database.

  python3 tools/postal/build_zip_tiers.py [OUT_DIR] [--clean-cache]

Fetches the pinned simplified Census ZCTA and checks its sha256, then dissolves
it with app/public/uv-usstates.js. The file is not in git. If
data/postal/cache/uszcta.js is already there and its sha256 matches the pin,
that copy is reused and nothing is downloaded. --clean-cache, or
POSTAL_CLEAN_CACHE=1, deletes the cache after the tiers are written. The cache
directory is gitignored.

Pin: ge0r9b/v3 commit c0051babdc9a834bf593f3c387d4e837a6646f5f
     path v3/app/public/data/uszcta.js
     git blob cc3c7b0662a7614f518d5c42b772c815a8166947
     8,061,300 bytes, sha256 8d8163d18b3a29cc09a23a63d49152be74348f811a06243f79436f5408cb34e9
That is the simplified topo file (public domain Census TIGER/Line 2020 ZCTA520).
The national shapefile is 528 MB and is not this input. The dissolve is
tools/postal/encode-zip-regions.mjs, ported from ge0r9b/v3
v3/topo/encode-zip-regions.mjs on cursor/all-postal-state-zoom-033b.

Needs `gh` authenticated as an account that can read ge0r9b/v3.

Writes OUT_DIR/uszip1.<sha8>.json.gz, uszip2.<sha8>.json.gz, and postal.json.
The 8 hex digits are sha256 of the gzip body (gzip-9, mtime 0, OS byte 3). A rebuild from
the same pin is byte-identical. The .json.gz files are gitignored; postal.json
is the manifest the app fetches.
"""
import gzip, hashlib, json, os, subprocess, sys, tempfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
PIN_REPO = "ge0r9b/v3"
PIN_COMMIT = "c0051babdc9a834bf593f3c387d4e837a6646f5f"
PIN_PATH = "v3/app/public/data/uszcta.js"
PIN_SHA = "8d8163d18b3a29cc09a23a63d49152be74348f811a06243f79436f5408cb34e9"
PIN_BYTES = 8061300
CACHE = os.path.join(ROOT, "data", "postal", "cache", "uszcta.js")
STATES = os.path.join(ROOT, "app", "public", "uv-usstates.js")
ENCODE = os.path.join(ROOT, "tools", "postal", "encode-zip-regions.mjs")

def fetch_zcta():
    if os.path.isfile(CACHE):
        raw = open(CACHE, "rb").read()
        if len(raw) == PIN_BYTES and hashlib.sha256(raw).hexdigest() == PIN_SHA:
            return raw
    endpoint = f"repos/{PIN_REPO}/contents/{PIN_PATH}?ref={PIN_COMMIT}"
    proc = subprocess.run(
        ["gh", "api", endpoint, "-H", "Accept: application/vnd.github.raw"],
        capture_output=True,
    )
    if proc.returncode != 0:
        err = proc.stderr.decode("utf-8", "replace").strip() or proc.stdout.decode("utf-8", "replace")[:200]
        sys.exit(f"could not fetch {PIN_REPO}@{PIN_COMMIT}:{PIN_PATH}\n{err}")
    raw = proc.stdout
    got = hashlib.sha256(raw).hexdigest()
    if got != PIN_SHA or len(raw) != PIN_BYTES:
        sys.exit(f"uszcta pin sha256 {got} size {len(raw)} != {PIN_SHA} {PIN_BYTES}")
    os.makedirs(os.path.dirname(CACHE), exist_ok=True)
    tmp = CACHE + ".tmp"
    open(tmp, "wb").write(raw)
    os.replace(tmp, CACHE)
    return raw

def ring(flat):
    pts = []
    x = y = 0
    for i in range(0, len(flat), 2):
        x += flat[i]
        y += flat[i + 1]
        lon, lat = x / 1000, y / 1000
        if lon > 0 and lat > 50:
            lon -= 360
        if pts and pts[-1][0] == lon and pts[-1][1] == lat:
            continue
        pts.append([lon, lat])
    if len(pts) >= 3 and pts[0] != pts[-1]:
        pts.append(pts[0])
    return pts if len(pts) >= 4 else None

def to_fc(rows, digits):
    cite = (
        "ge0r9b/v3 cursor/all-postal-state-zoom-033b v3/app/public/data/uszip%d.js, "
        "dissolved by v3/topo/encode-zip-regions.mjs from Census TIGER/Line 2020 ZCTA520 "
        "(public domain) onto state outlines. Prefix label is the v3 name padded to x0000 or xx000."
    ) % digits
    feats = []
    for name, polys in rows:
        coords = []
        minx = miny = 1e9
        maxx = maxy = -1e9
        for poly in polys:
            rings = []
            for flat in poly:
                r = ring(flat)
                if not r:
                    continue
                rings.append(r)
                for lon, lat in r:
                    minx, miny = min(minx, lon), min(miny, lat)
                    maxx, maxy = max(maxx, lon), max(maxy, lat)
            if rings:
                coords.append(rings)
        if not coords:
            continue
        label = f"{name}{'0000' if digits == 1 else '000'}"
        feats.append({
            "type": "Feature",
            "properties": {"k": name, "n": label, "tier": str(digits), "bb": [round(minx, 3), round(miny, 3), round(maxx, 3), round(maxy, 3)]},
            "geometry": {"type": "MultiPolygon" if len(coords) > 1 else "Polygon", "coordinates": coords if len(coords) > 1 else coords[0]},
        })
    return {"type": "FeatureCollection", "name": f"uszip{digits}", "source": cite, "features": feats}

def gzip9(body):
    # mtime 0 and OS byte 3 (Unix). CPython's zlib wrapper writes OS 3 on some
    # hosts and 255 on others. That byte is outside the deflate block, so the
    # payload and the gzip length stay the same and the sha256 does not.
    gz = bytearray(gzip.compress(body, 9, mtime=0))
    gz[9] = 3
    return bytes(gz)

def load_js(path):
    text = open(path, encoding="utf-8").read()
    return json.loads(text[text.index("["):text.rindex("]") + 1])

def want_clean(argv=None):
    argv = sys.argv if argv is None else argv
    if "--clean-cache" in argv:
        return True
    return os.environ.get("POSTAL_CLEAN_CACHE") == "1"

def out_dir(argv=None):
    argv = sys.argv if argv is None else argv
    args = [a for a in argv[1:] if a != "--clean-cache"]
    return args[0] if args else os.path.join(ROOT, "app", "public", "geo")

def drop_cache():
    if os.path.isfile(CACHE):
        os.remove(CACHE)

def main():
    out = out_dir()
    os.makedirs(out, exist_ok=True)
    raw = fetch_zcta()
    with tempfile.TemporaryDirectory() as tmp:
        zcta = os.path.join(tmp, "uszcta.js")
        open(zcta, "wb").write(raw)
        subprocess.check_call(["node", ENCODE, zcta, STATES, tmp], cwd=ROOT)
        built = {}
        for digits, kind in ((1, "zip1"), (2, "zip2")):
            fc = to_fc(load_js(os.path.join(tmp, f"uszip{digits}.js")), digits)
            body = json.dumps(fc, separators=(",", ":")).encode()
            gz = gzip9(body)
            digest = hashlib.sha256(gz).hexdigest()
            name = f"uszip{digits}.{digest[:8]}.json.gz"
            for old in os.listdir(out):
                if old.startswith(f"uszip{digits}.") and old.endswith(".json.gz") and old != name:
                    os.remove(os.path.join(out, old))
            open(os.path.join(out, name), "wb").write(gz)
            built[kind] = {"file": name, "gz": len(gz), "sha256": digest, "features": len(fc["features"])}
        man = {"v": 1, "zip1": built["zip1"]["file"], "zip2": built["zip2"]["file"],
               "gz": {"zip1": built["zip1"]["gz"], "zip2": built["zip2"]["gz"]}}
        text = json.dumps(man, separators=(",", ":")) + "\n"
        open(os.path.join(out, "postal.json"), "w", encoding="utf-8").write(text)
        print(json.dumps({"source": {"repo": PIN_REPO, "commit": PIN_COMMIT, "path": PIN_PATH, "bytes": len(raw), "sha256": PIN_SHA}, "manifest": man, "zip1": built["zip1"], "zip2": built["zip2"]}, indent=2))
    if want_clean():
        drop_cache()

if __name__ == "__main__":
    main()
