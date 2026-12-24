#!/usr/bin/env python3
"""udx.001 static snapshot exporter (LOCAL ONLY).

Reads:
  * local Postgres on the box (socket /tmp, port 5544, db ultredex_main) -- udx.028: the local master DB built by
    /workspace/ultredex/tools/build_main.sh: the Oct 20 v3 dump in the DESIGN.md schema with migrations 0002_slim and
    0003_drop_planned, G-approved high/medium company corrections (ledger dex.change) and US territories coded as
    country us + admin1 us-xx. (udx.026: ultredex_t3s, 0002 only.)
    Read-only SELECTs in read-only transactions. Never Neon.
  * /workspace/ultredex/static/ packs (udx.026): store points (org_location establishment_at) and v3 polygons
    (geo_geom) that 0002 moved out of Postgres; each verified against static/SHA256SUMS and dex.static_pack first.
  * /workspace/people/*.csv + raw/legislators-current.yaml (People's Oct 20 build)
  * /workspace/ultredex/r2s-copy/churches_all.csv (verified Oct 22)
  * /workspace/deploy/assets-v3027/tiles/ushouse_cd1xx_s01.geojson (Geo's TIGER House lines)
  * data-src/tiger2024/tl_2024_42_unsd.zip (Census TIGER/Line 2024, public domain; PA school districts)
  * Geo layer 4: places/tiger2024 + cousub/tiger2024 (udx.009; national, per-state lazy files)
Writes public/snap/<DV>/..., public/current.json, and public/valid-to.json
(the boot file vc() fetches; generated, not committed). No vote, result, outcome or rank field anywhere.
A missing geo, tiles, TIGER, store-point, geo_geom, churches, or people file is skipped
(`skip: <step> (missing <path>)`) unless --require-geo is set. The database is required.
"""
import csv, hashlib, io, json, os, re, subprocess, sys, zipfile, collections, time
from pathlib import Path
from church_kind import CHURCH_KIND, church_fields, church_topic
from institution_parent import institution_parent_link, institution_parent_sql
from profile_shards import assign_shards, missing_index_ids
from valid_to import emit_valid_to, run_fixture

# Fixture mode is the app/tools test. It must exit before any Postgres connection.
if os.environ.get("UDX_VALID_TO_FIXTURE"):
    run_fixture()
    sys.exit(0)

APP = Path(__file__).resolve().parent.parent
DV = os.environ.get("UDX_DV", "udx009")
BUILD = os.environ.get("UDX_BUILD", "udx.009")
OUT = APP / "public" / "snap" / DV
PG = os.environ.get("UDX_PG_BIN", "/workspace/ultredex/.mamba/envs/pg/bin/psql")
DB = os.environ.get("UDX_DB", "ultredex_main")
STATIC = Path(os.environ.get("UDX_STATIC", "/workspace/ultredex/static"))
PEOPLE = Path(os.environ.get("UDX_PEOPLE", "/workspace/people"))
R2S = Path(os.environ.get("UDX_R2S", "/workspace/ultredex/r2s-copy"))
TILES = Path(os.environ.get("UDX_TILES", "/workspace/deploy/assets-v3027/tiles"))
TIGER = Path(os.environ.get("UDX_TIGER", str(APP / "data-src" / "tiger2024")))
DEFAULT_STATE = "42"  # Pennsylvania: the detail state of this mockup subset

assert "DATABASE_URL" not in os.environ or True  # never read; we only use the local socket below


def q(sql):
    """Local socket only (-h /tmp). Returns a list of dicts."""
    # udx.026: SQL goes in on stdin (long id lists from the static packs exceed one argv string) inside a read-only transaction
    cmd = [PG, "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-qAt", "-v", "ON_ERROR_STOP=1", "-f", "-"]
    env = {k: v for k, v in os.environ.items() if not k.startswith("PG") and k != "DATABASE_URL"}
    script = f"begin transaction read only;\nselect row_to_json(t) from ({sql}) t;\ncommit;\n"
    res = subprocess.run(cmd, capture_output=True, text=True, env=env, input=script)
    if res.returncode:
        sys.exit(f"psql failed ({res.returncode}): {res.stderr.strip()[:2000]}")
    out = res.stdout
    return [json.loads(l) for l in out.splitlines() if l.strip()]


files = {}  # logical name -> relative path


# udx.022 (UDX-014): display/search names are whitespace-normalized in every written file (all layers): runs of
# whitespace (incl. tabs, NBSP) become one space, ends trimmed. StatCan publishes "Division No.  1" with a double space;
# the published string is kept next to the name (n -> nr, name -> name_raw), so nothing is lost.
_WS_BAD = re.compile(r"\s{2,}|^\s|\s$|[\t\n\r\u00a0]")
WS_FIXED = {}   # (id, field) -> [raw, normalized]
WS_RAWKEY = {"n": "nr", "name": "name_raw", "p": None}   # p (place line, derived from a parent name): normalized, no raw copy


def ws_norm(o):
    if isinstance(o, dict):
        rid = o.get("i") or o.get("k") or o.get("id")
        if isinstance(rid, str):
            for key, rk in WS_RAWKEY.items():
                v = o.get(key)
                if isinstance(v, str) and _WS_BAD.search(v):
                    t = " ".join(v.split())
                    if t != v:
                        if rk:
                            o.setdefault(rk, v)
                        o[key] = t
                        WS_FIXED[(rid, key)] = [v, t]
        for v in o.values():
            if isinstance(v, (dict, list)):
                ws_norm(v)
    elif isinstance(o, list):
        for v in o:
            if isinstance(v, (dict, list)):
                ws_norm(v)
    return o


def write(logical, obj, sub=""):
    ws_norm(obj)
    data = json.dumps(obj, separators=(",", ":"), ensure_ascii=False).encode()
    h = hashlib.sha256(data).hexdigest()[:8]
    base, ext = os.path.splitext(logical)
    rel = f"{base}.{h}{ext or '.json'}"
    p = OUT / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_bytes(data)
    files[logical] = {"path": rel, "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}
    return rel


def r5(x):
    return round(x, 5)


def round_geom(g, nd=5):
    def rc(c):
        if isinstance(c[0], (int, float)):
            return [round(c[0], nd), round(c[1], nd)]
        return [rc(x) for x in c]
    return {"type": g["type"], "coordinates": rc(g["coordinates"])}


STATES = {}  # fips -> {name, abbr, bbox}
COUNTRY = {}
t0 = time.time()

# ---------------------------------------------------------------- geo units (udx.002: Geo's national layers)
# /workspace/ultredex/geo/<layer>: <x>_index.csv (ids), <x>.pmtiles (z0-10, national map), <x>_s002.geojson.gz (profiles).
GEO = Path(os.environ.get("UDX_GEO", "/workspace/ultredex/geo"))
GEO_LAYERS = {  # plan slug -> (dir, file stem, Geo id prefix, unit_type kept)
    "us-state-2024": ("states/tiger2024", "states_2024", "state:", None),
    "us-county-2024": ("counties/tiger2024", "county_2024", "county:", None),
    "us-cd-118": ("cd/cd118", "ushouse_cd118", ("cd118:", "cd:"), None),  # Geo versioned its cd ids at 20:41 ET Oct 28 (was cd: in both)
    "us-cd-119": ("cd/cd119", "ushouse_cd119", ("cd119:", "cd:"), None),
    "us-sldl-2024": ("sldl/tiger2024", "sld_sldl_2024", "sldl:", {"sldl"}),   # NE/DC rows in this layer are sldu: copies -> dropped
    "us-sldu-2024": ("sldu/tiger2024", "sld_sldu_2024", "sldu:", {"sldu", "ne_legislative_district", "dc_ward"}),
    "nh-floterial-2024": ("sldl_floterial/nh2024", "nh_floterial_2024", "floterial:", None),
}
ABBR = {"01":"AL","02":"AK","04":"AZ","05":"AR","06":"CA","08":"CO","09":"CT","10":"DE","11":"DC","12":"FL","13":"GA","15":"HI","16":"ID","17":"IL","18":"IN","19":"IA","20":"KS","21":"KY","22":"LA","23":"ME","24":"MD","25":"MA","26":"MI","27":"MN","28":"MS","29":"MO","30":"MT","31":"NE","32":"NV","33":"NH","34":"NJ","35":"NM","36":"NY","37":"NC","38":"ND","39":"OH","40":"OK","41":"OR","42":"PA","44":"RI","45":"SC","46":"SD","47":"TN","48":"TX","49":"UT","50":"VT","51":"VA","53":"WA","54":"WV","55":"WI","56":"WY","60":"AS","66":"GU","69":"MP","72":"PR","78":"VI"}
FIPS_BY_ABBR = {v: k for k, v in ABBR.items()}
geo_files = {}
GEO_ISSUES = []

# udx.015 (UDX-009): Geo's TIGER 2024 indexes and GeoJSON for counties, places and county subdivisions hold UTF-8 names
# that were decoded as Latin-1 and re-encoded ("DoÃ±a Ana", "AÃ±asco"). The files themselves are valid UTF-8, so the
# mix-up is upstream, in Geo's build. Geo's files are never edited: every string read from a Geo file goes through
# demojibake(), which repairs it only if it round-trips cleanly (encode latin-1, then strict decode utf-8).
_MOJI = re.compile("[\u00c2-\u00f4][\u0080-\u00bf]")
MOJI_FIXED = {}                      # bad -> repaired (unique strings)
MOJI_HITS = collections.Counter()    # source file -> repaired values read


def demojibake(v, src=""):
    if not isinstance(v, str) or not _MOJI.search(v):
        return v
    try:
        t = v.encode("latin-1").decode("utf-8")
    except (UnicodeEncodeError, UnicodeDecodeError):
        return v
    if t != v:
        MOJI_FIXED[v] = t
        MOJI_HITS[src] += 1
    return t


_NEED_WARNED = set()
REQUIRE_GEO = "--require-geo" in sys.argv


def need(path, step):
    """True when `path` exists. Otherwise one warning, or exit 1 with --require-geo."""
    path = Path(path)
    if path.exists():
        return True
    if step not in _NEED_WARNED:
        _NEED_WARNED.add(step)
        line = f"skip: {step} (missing {path})"
        if REQUIRE_GEO:
            sys.exit(line)
        print(line, flush=True)
    return False


def _absent_input(root, sentinel):
    """The directory when the tree is absent, otherwise the file the step opens first."""
    root = Path(root)
    return root if not root.exists() else Path(sentinel)


def warn_optional_inputs():
    """One warning per missing optional input. UDX_GEO_SKIP_ONLY exits after that (tests)."""
    people = [
        PEOPLE / "raw" / "legislators-current.yaml",
        PEOPLE / "congress_member_terms.csv",
        PEOPLE / "congress_candidates_source.csv",
        R2S / "senate_photos_manifest.csv",
    ]
    people_path = next((p for p in people if not p.exists()), people[0])
    for step, path in (
        ("geo", _absent_input(GEO, GEO / "states/tiger2024/states_2024_index.csv")),
        ("tiles", _absent_input(TILES, TILES / "ushouse_cd115_s01.geojson")),
        ("tiger", _absent_input(TIGER, TIGER / "tl_2024_42_unsd.zip")),
        ("store points", STATIC / "points/org_location-establishment-main-20261029.tsv.gz"),
        ("geo_geom", STATIC / "geo/geo_geom-v3-20261020.tsv.gz"),
        ("churches", R2S / "churches_all.csv"),
        ("people", people_path),
    ):
        need(path, step)
    if os.environ.get("UDX_GEO_SKIP_ONLY") == "1":
        sys.exit(0)


def geo_csv(path):
    """csv.DictReader over a Geo index, with mojibake repaired (UDX-009)."""
    if not need(path, "geo"):
        return
    src = str(Path(path).relative_to(GEO)) if str(path).startswith(str(GEO)) else str(path)
    for r in csv.DictReader(open(path, encoding="utf-8")):
        yield {k: demojibake(v, src) for k, v in r.items()}


def geo_geojson(path):
    """json.load of a Geo (gzipped) GeoJSON, with mojibake in feature properties repaired (UDX-009)."""
    if not need(path, "geo"):
        return {"type": "FeatureCollection", "features": []}
    import gzip
    src = str(Path(path).relative_to(GEO)) if str(path).startswith(str(GEO)) else str(path)
    gj = json.load(gzip.open(path, "rt", encoding="utf-8") if str(path).endswith(".gz") else open(path, encoding="utf-8"))
    for f in gj.get("features", []):
        f["properties"] = {k: demojibake(v, src) for k, v in (f.get("properties") or {}).items()}
    return gj


def write_gz(logical, obj):
    """Shapes are stored gzip-compressed (.json.gz) and gunzipped in the browser (DecompressionStream)."""
    import gzip
    ws_norm(obj)
    data = json.dumps(obj, separators=(",", ":"), ensure_ascii=False).encode()
    gz = gzip.compress(data, 9, mtime=0)
    h = hashlib.sha256(data).hexdigest()[:8]
    rel = f"{logical[:-5]}.{h}.json.gz"
    p = OUT / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_bytes(gz)
    files[logical] = {"path": rel, "bytes": len(gz), "sha256": hashlib.sha256(gz).hexdigest()}
    return rel


def copy_hashed(src, logical):
    if not need(src, "geo"):
        return None
    data = Path(src).read_bytes()
    h = hashlib.sha256(data).hexdigest()
    base, ext = os.path.splitext(logical)
    rel = f"{base}.{h[:8]}{ext}"
    p = OUT / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_bytes(data)
    files[logical] = {"path": rel, "bytes": len(data), "sha256": h}
    return rel


def _lons(c):
    if isinstance(c[0], (int, float)):
        yield c[0]
    else:
        for x in c:
            yield from _lons(x)


def lon_interval(lons):
    """udx.020: the narrowest longitude interval holding every vertex (largest-gap rule on the circle).
    Returns (west, east, shift) with west <= east, east - west <= 360 and the centre in [-180, 180]:
    shift = 0 (no change), -360 (move longitudes > 0 west, e.g. Alaska -187.6..-130) or +360 (move longitudes < 0 east,
    e.g. Russia 19.6..191.0). Areas that really go round the world (Antarctica) keep -180..180."""
    xs = sorted(set(((x + 180.0) % 360.0) - 180.0 if (x < -180 or x > 180) else x for x in lons))
    lo, hi = xs[0], xs[-1]
    g, i = max(((xs[j + 1] - xs[j], j) for j in range(len(xs) - 1)), default=(0.0, 0))
    if max(g, 360 - (hi - lo)) < 10:  # no real gap anywhere: the area circles the globe (Antarctica)
        return -180.0, 180.0, 0
    if g <= 360 - (hi - lo):          # the widest gap is the one across 180 (or no better split): plain interval
        return lo, hi, 0
    w, e = xs[i + 1], xs[i] + 360     # interval runs from xs[i+1] east across 180 to xs[i]
    if (w + e) / 2 > 180:
        return w - 360, e - 360, -360
    return w, e, 360


def unwrap_antimeridian(g):
    """udx.020: geometry-based date-line rule (replaces the udx.002 'min < -100 and max > 100' heuristic).
    lon_interval() finds the widest empty arc of longitude; if it is not the one across 180, longitudes on the far
    side are shifted by 360 so outlines and fitBounds stay continuous (Alaska -187.7..-130, Russia 19.6..191.0)."""
    L = list(_lons(g["coordinates"]))
    w, e, shift = lon_interval(L)
    if not shift:
        return g, False
    if shift < 0:
        cut = w + 360   # vertices at or east of the interval's west end move west
        f = lambda x: x - 360 if x >= cut else x
    else:
        cut = e - 360   # vertices at or west of the interval's east end move east
        f = lambda x: x + 360 if x <= cut else x
    def sh(c):
        if isinstance(c[0], (int, float)):
            return [f(c[0]), c[1]]
        return [sh(x) for x in c]
    return {"type": g["type"], "coordinates": sh(g["coordinates"])}, True


def geo_crosses(v):
    """udx.024: Geo's crosses_antimeridian (JSON bool, CSV "true"/"false"; older indexes have no column)."""
    return v is True or str(v).strip().lower() in ("true", "1", "t", "yes")


def idx_bbox(r):
    """udx.024: bbox from a Geo index row (minx/miny/maxx/maxy). Geo's indexes follow RFC 7946 (MANIFEST bbox_convention):
    west > east on rows that cross 180. Such rows (or crosses_antimeridian = true) become the app's continuous form,
    east past 180 or west past -180, centre in [-180, 180]. Others are returned as published."""
    W, S_, E, N_ = (float(r[c]) for c in ("minx", "miny", "maxx", "maxy"))
    if W > E or (geo_crosses(r.get("crosses_antimeridian")) and not (W == -180 and E == 180)):
        if W > E: E += 360
        if (W + E) / 2 > 180: W, E = W - 360, E - 360
    return [r5(W), r5(S_), r5(E), r5(N_)]


BBOX_FIXES = []  # udx.020: every bbox we changed from the one Geo publishes, with the rule and source


def note_bbox_fix(eid, geo_b, ours, rule, source):
    if geo_b and [round(float(x), 5) for x in geo_b] != [round(float(x), 5) for x in ours]:
        BBOX_FIXES.append({"id": eid, "geo": [float(x) for x in geo_b], "ours": ours, "rule": rule, "source": source})


def bbox_of(txt):
    if not txt:
        return None
    m = re.findall(r"-?\d+\.?\d*", txt)
    x1, y1, x2, y2 = map(float, m[:4])
    return [r5(x1), r5(y1), r5(x2), r5(y2)]


def geom_bbox(g):
    xs, ys = [], []
    def walk(c):
        if isinstance(c[0], (int, float)):
            xs.append(c[0]); ys.append(c[1])
        else:
            for x in c:
                walk(x)
    walk(g["coordinates"])
    return [r5(min(xs)), r5(min(ys)), r5(max(xs)), r5(max(ys))]


GEO_INDEX = {}   # plan -> key -> index row (+ bbox from unwrapped s002 geometry)
GEO_SHAPES = {}  # plan -> key -> unwrapped geometry (rounded)
UNWRAPPED = []
warn_optional_inputs()
for plan, (d, stem, pre, keep) in GEO_LAYERS.items():
    if not need(GEO / d / f"{stem}_index.csv", "geo"):
        GEO_INDEX[plan] = {}
        GEO_SHAPES[plan] = {}
        continue
    idx_rows = list(geo_csv(GEO / d / f"{stem}_index.csv"))
    GEO_INDEX[plan] = {}
    foreign = collections.Counter()
    pres = pre if isinstance(pre, tuple) else (pre,)
    for r in idx_rows:
        pm = next((x for x in pres if r["id"].startswith(x)), None)
        if not pm:
            foreign[r["id"].split(":")[0]] += 1
            continue
        GEO_INDEX[plan][r["id"][len(pm):]] = r
    for fp, n in foreign.items():
        GEO_ISSUES.append(f"{plan}: {n} index rows use prefix {fp}: instead of {pre!r} (dropped from this plan; they exist in their own layer)")
    import gzip as _gz
    gj = geo_geojson(GEO / d / f"{stem}_s002.geojson.gz")
    GEO_SHAPES[plan] = {}
    per = collections.defaultdict(list)
    for f in gj["features"]:
        p = f["properties"]
        if keep is not None and p.get("unit_type") not in keep:
            continue
        k = p.get("floterial_key") if plan == "nh-floterial-2024" else p.get("geoid")
        if plan == "nh-floterial-2024" and k and k not in GEO_INDEX[plan]:
            k = next((kk for kk, rr in GEO_INDEX[plan].items() if rr.get("name") == p.get("name")), k)
        if k not in GEO_INDEX[plan]:
            GEO_ISSUES.append(f"{plan}: s002 feature {k} has no index row")
            continue
        g, sh = unwrap_antimeridian(round_geom(f["geometry"], 4))
        if sh:
            UNWRAPPED.append(f"{plan}:{k}")
        if "crosses_antimeridian" in GEO_INDEX[plan][k] and geo_crosses(GEO_INDEX[plan][k]["crosses_antimeridian"]) != bool(sh):
            GEO_ISSUES.append(f"{plan}:{k}: index crosses_antimeridian={GEO_INDEX[plan][k]['crosses_antimeridian']} but s002 geometry unwrap={bool(sh)}")
        GEO_SHAPES[plan][k] = g
        _gi = GEO_INDEX[plan][k]
        _geo_b = [_gi.get(c) for c in ("minx", "miny", "maxx", "maxy")]
        GEO_INDEX[plan][k]["bbox"] = geom_bbox(g)
        if sh and all(x not in (None, "") for x in _geo_b):
            note_bbox_fix(_gi["id"], _geo_b, GEO_INDEX[plan][k]["bbox"], "date line: widest-gap rule on the s002 geometry",
                          f"geo/{d}/{stem}_s002.geojson.gz (Geo's index bbox: naive minx/maxx before Geo's 2026-10-29 RFC 7946 rewrite, west > east after)")
        GEO_INDEX[plan][k]["label"] = p.get("namelsad") or p.get("name")
        GEO_INDEX[plan][k]["props"] = {kk: vv for kk, vv in p.items() if kk not in ("aland", "awater")}
        st = p.get("statefp") or GEO_INDEX[plan][k].get("state_fips") or "33"
        per[st].append({"type": "Feature", "properties": {"k": k, "n": p.get("namelsad") or p.get("name")}, "geometry": g})
    missing = [k for k in GEO_INDEX[plan] if k not in GEO_SHAPES[plan]]
    if missing:
        GEO_ISSUES.append(f"{plan}: {len(missing)} index rows without an s002 shape: {missing[:5]}")
    if plan == "us-state-2024":
        geo_files[f"{plan}/us"] = write_gz(f"geo/{plan}/us.json", {"type": "FeatureCollection", "features": [x for v in per.values() for x in v]})
    for s, fs in per.items():
        if plan != "us-state-2024":
            geo_files[f"{plan}/{s}"] = write_gz(f"geo/{plan}/{s}.json", {"type": "FeatureCollection", "features": fs})
print("geo layers", {p: len(v) for p, v in GEO_SHAPES.items()}, "unwrapped", UNWRAPPED, f"{time.time()-t0:.1f}s")

# national map tiles (PMTiles v3, MVT, gzip; z0-10) -- read client-side with HTTP Range
tiles = {"states": copy_hashed(GEO / "states/tiger2024/states_2024.pmtiles", "tiles/states_2024.pmtiles"),
         "counties": copy_hashed(GEO / "counties/tiger2024/county_2024.pmtiles", "tiles/county_2024.pmtiles")}

for k, r in GEO_INDEX["us-state-2024"].items():
    STATES[k] = {"name": r["name"], "abbr": r["state_usps"] or ABBR.get(k, ""), "bbox": r.get("bbox")}
# udx.030: US territories (Geo 2026-10-29, G's coding choice): TIGER state:72/66/78/60/69 carry iso3166_2 (US-PR ..),
# also_id (subdiv:us-pr ..), subdiv_parent_id (country:us) and us_territory. They stay state filters, but are labelled
# as US territories and are not part of the country:us outline (50 states + DC).
for k, r in GEO_INDEX["us-state-2024"].items():
    if geo_crosses(r.get("us_territory")):
        STATES[k]["ter"] = {"iso": r["iso3166_2"], "sd": r["also_id"], "par": r["subdiv_parent_id"]}
COUNTIES = {}
for k, r in GEO_INDEX["us-county-2024"].items():
    COUNTIES[k] = {"name": r.get("label") or r["name"], "s": k[:2], "bbox": r.get("bbox")}
print("states", len(STATES), "counties", len(COUNTIES), f"{time.time()-t0:.1f}s")

# Older House plans (115th-117th) are not in Geo's layer set: keep the v3 tiles copy (Geo's TIGER House lines, 0.01 deg).
CD_PLANS = {
    "us-cd-115": "ushouse_cd115_s01.geojson",        # 2016 elections (115th Congress)
    "us-cd-116": "ushouse_cd116_2018_s01.geojson",   # 2018 elections (116th)
    "us-cd-116-2020": "ushouse_cd116_s01.geojson",   # 2020 elections (117th; NC = NCGA 2019 plan)
}
CYCLE_PLAN = {2016: "us-cd-115", 2018: "us-cd-116", 2020: "us-cd-116-2020", 2022: "us-cd-118", 2024: "us-cd-119"}
CD_KEYS = {p: set(GEO_SHAPES[p]) for p in ("us-cd-118", "us-cd-119")}
cd_shapes = {p: GEO_SHAPES[p] for p in ("us-cd-118", "us-cd-119")}
for plan, fn in CD_PLANS.items():
    if not need(TILES / fn, "tiles"):
        CD_KEYS[plan] = set()
        cd_shapes[plan] = {}
        continue
    gj = json.load(open(TILES / fn))
    per = collections.defaultdict(list)
    CD_KEYS[plan] = set()
    cd_shapes[plan] = {}
    for f in gj["features"]:
        p = f["properties"]
        k = p["geoid"]
        CD_KEYS[plan].add(k)
        g, _ = unwrap_antimeridian(round_geom(f["geometry"], 4))
        cd_shapes[plan][k] = g
        nm = f'{p["usps"]}-{p["district"]}' if p["district"] not in ("00", "98") else f'{p["usps"]} at-large'
        per[p["statefp"]].append({"type": "Feature", "properties": {"k": k, "n": nm}, "geometry": g})
    for s, fs in per.items():
        geo_files[f"{plan}/{s}"] = write_gz(f"geo/{plan}/{s}.json", {"type": "FeatureCollection", "features": fs})
print("cd plans", f"{time.time()-t0:.1f}s")

# PA unified school district shapes (TIGER 2024, data-src). Geo has no school-district layer yet, so these stay PA-only.
# udx.009: PA places and county subdivisions now come from Geo's layer 4 (national, below); the raw TIGER zips are no longer read for them.
TIGER_PLANS = {"unsd": "us-school-unified-2024"}
TIGER_KEYS = {}
for layer, plan in TIGER_PLANS.items():
    _tz = TIGER / f"tl_2024_42_{layer}.zip"
    if not need(_tz, "tiger"):
        TIGER_KEYS[plan] = set()
        continue
    sys.path.insert(0, str(APP / ".venv/lib/python3.13/site-packages"))
    import shapefile  # noqa
    from shapely.geometry import shape, mapping  # noqa
    from shapely import STRtree  # noqa
    z = zipfile.ZipFile(_tz)
    base = [n[:-4] for n in z.namelist() if n.endswith(".shp")][0]
    rd = shapefile.Reader(shp=io.BytesIO(z.read(base + ".shp")), dbf=io.BytesIO(z.read(base + ".dbf")), shx=io.BytesIO(z.read(base + ".shx")))
    fields = [f[0] for f in rd.fields[1:]]
    fs = []
    TIGER_KEYS[plan] = set()
    for sr in rd.iterShapeRecords():
        rec = dict(zip(fields, sr.record))
        g = shape(sr.shape.__geo_interface__).simplify(0.0006, preserve_topology=True)
        if g.is_empty:
            continue
        k = rec["GEOID"]
        TIGER_KEYS[plan].add(k)
        fs.append({"type": "Feature", "properties": {"k": k, "n": rec.get("NAMELSAD") or rec.get("NAME")}, "geometry": round_geom(mapping(g), 4)})
    geo_files[f"{plan}/42"] = write_gz(f"geo/{plan}/42.json", {"type": "FeatureCollection", "features": fs})

# udx.009: Geo layer 4 -- places (muni:place:{GEOID}) and county subdivisions (muni:cousub:{GEOID}), TIGER/Line 2024, national.
# Shapes: Geo's load geometry (coverage-simplified, tolerance 0.0005 deg), written per state as geo/<plan>/<st>.json.gz and
# fetched only when a profile in that state is drawn. COUSUBFP 00000 ("undefined", water) units are skipped.
import gzip as _gz4
L4 = {"us-place-2024": ("places/tiger2024", "place", "muni:place:"), "us-cousub-2024": ("cousub/tiger2024", "cousub", "muni:cousub:")}
L4_INDEX = {}
L4_SKIPPED = collections.Counter()
for plan, (d, stem, pre) in L4.items():
    L4_INDEX[plan] = {}
    for r in geo_csv(GEO / d / f"{stem}_2024_index.csv"):
        if plan == "us-cousub-2024" and r["geoid"].endswith("00000"):
            L4_SKIPPED["cousub_undefined_00000"] += 1
            continue
        assert r["id"] == pre + r["geoid"], r["id"]
        r["bbox"] = idx_bbox(r)  # udx.024: RFC 7946 rows (west > east) made continuous
        L4_INDEX[plan][r["geoid"]] = r
    TIGER_KEYS[plan] = set()
    per = collections.defaultdict(list)
    srcs = ([GEO / d / f"{stem}_2024.geojson.gz"] if plan == "us-place-2024"
            else sorted((GEO / d / "by_state").glob(f"{stem}_2024_[0-9][0-9].geojson.gz")))
    for src in srcs:
        for f in geo_geojson(src)["features"]:
            p = f["properties"]
            k = p["geoid"]
            if k not in L4_INDEX[plan]:
                continue
            g, sh = unwrap_antimeridian(round_geom(f["geometry"], 4))
            if sh:
                UNWRAPPED.append(f"{plan}:{k}")
                L4_INDEX[plan][k]["bbox"] = geom_bbox(g)
                _r = L4_INDEX[plan][k]
                note_bbox_fix(_r["id"], [_r["minx"], _r["miny"], _r["maxx"], _r["maxy"]], _r["bbox"],
                              "date line: widest-gap rule on the load geometry", f"geo/{src.relative_to(GEO)} (Geo's index bbox: naive minx/maxx before Geo's 2026-10-29 RFC 7946 rewrite, west > east after)")
            TIGER_KEYS[plan].add(k)
            per[k[:2]].append({"type": "Feature", "properties": {"k": k, "n": p.get("namelsad") or p.get("name")}, "geometry": g})
    for st_, fs in per.items():
        geo_files[f"{plan}/{st_}"] = write_gz(f"geo/{plan}/{st_}.json", {"type": "FeatureCollection", "features": fs})
    miss = [k for k in L4_INDEX[plan] if k not in TIGER_KEYS[plan]]
    if miss:
        GEO_ISSUES.append(f"{plan}: {len(miss)} index rows without a shape: {miss[:5]}")
    del per
print("tiger PA unsd + Geo layer 4", {k: len(v) for k, v in TIGER_KEYS.items()}, dict(L4_SKIPPED), f"{time.time()-t0:.1f}s")


# ---------------------------------------------------------------- udx.026: slim schema (migrations/0002_slim.sql)
# 0002 drops dex.org kind/state_fips/level/gov_*/flags/code_scheme/source_id (rebuilt by the dex.org_x view),
# geo_unit.state_fips (-> dex.admin1_fips), org_ident ipeds rows that repeat the entity_id and cog_pid6 rows (-> org.cog_pid6),
# image.url when it equals the Commons FilePath (-> dex.image_x.url_full), and moves the 216,779 store points
# (org_location role=establishment_at) and dex.geo_geom into gzip'd TSV packs under static/. Nothing is read from a
# dropped column. Every pack is checked against static/SHA256SUMS and the dex.static_pack row (rows + sha256) before use.
import gzip as _gzip, struct as _struct
from decimal import Decimal as _Dec, ROUND_HALF_UP as _HALF_UP
if not q("select to_regclass('dex.org_x') is not null and to_regclass('dex.admin1_fips') is not null ok")[0]["ok"]:
    sys.exit(f"udx.026: {DB} has no 0002 slim schema (dex.org_x / dex.admin1_fips); use a 0002 copy such as ultredex_t3s")
# udx.028: 0003 drops dex.org_relation.valid_from/valid_to, dex.org.lei/name_local (org_x emits NULL) and the planned
# org_location/geo_plan columns. Nothing below reads a dropped column; relation dates are typed NULLs (they were all NULL).
_COLS = {(r["tn"], r["cn"]) for r in q("""select table_name::text tn, column_name::text cn from information_schema.columns where table_schema='dex'
  and table_name in ('org','org_relation','org_location','geo_unit','change')""")}
HAS_POSTGIS = q("select exists(select 1 from pg_extension where extname='postgis') ok")[0]["ok"]
DB_0003 = ("org_relation", "valid_from") not in _COLS and ("org", "lei") not in _COLS
if q("select to_regclass('dex.change') is not null ok")[0]["ok"]:
    if ("change", "batch") in _COLS:
        DB_CHANGES = {r["batch"]: r["n"] for r in q("select coalesce(batch,'') batch, count(*) n from dex.change group by 1 order by 1")}
    elif ("change", "table_name") in _COLS and ("change", "action") in _COLS:
        DB_CHANGES = {r["batch"]: r["n"] for r in q("select coalesce(table_name,'') || ':' || coalesce(action,'') batch, count(*) n from dex.change group by 1 order by 1")}
    else:
        DB_CHANGES = {}
else:
    DB_CHANGES = {}
print("udx.028 db", DB, "0003", DB_0003, "dex.change", DB_CHANGES, flush=True)
_SUMS = {}
_points_pack = STATIC / "points/org_location-establishment-main-20261029.tsv.gz"
_geom_pack = STATIC / "geo/geo_geom-v3-20261020.tsv.gz"
if need(_points_pack, "store points") or need(_geom_pack, "geo_geom"):
    for _l in (STATIC / "SHA256SUMS").read_text().splitlines():
        if _l.strip():
            _h, _f = _l.split(None, 1); _SUMS[_f.strip().lstrip("*").removeprefix("static/")] = _h
_DBPACK = {r["name"]: r for r in q("select name, path, rows, sha256 from dex.static_pack")} \
    if q("select to_regclass('dex.static_pack') is not null ok")[0]["ok"] else {}
STATIC_PACKS = {}


def _read_pack(f):
    csv.field_size_limit(1 << 30)
    with _gzip.open(f, "rt", encoding="utf-8", newline="") as fh:
        return list(csv.DictReader(fh, delimiter="\t"))


US_TERR = ("pr", "gu", "vi", "as", "mp", "um")


def _territory_recode(row):
    """The documented recode of tools/pack_territory_us.py (country pr/gu/vi/as/mp/um -> us; admin1 us-xx unless already us-)."""
    r = dict(row)
    if r["country"] in US_TERR:
        if not r["admin1"].startswith("us-"): r["admin1"] = "us-" + r["country"]
        r["country"] = "us"
    return r


def static_pack(name, rel, derived=None):
    """Rows of one static pack (list of dicts, CSV/TSV with header) after checking its sha256 and row count.
    udx.028: a pack that static/SHA256SUMS does not list yet (the main points pack) is accepted only when it matches
    dex.static_pack (path, sha256, rows) AND it is reproduced row for row by applying its documented recode to a pack
    that SHA256SUMS does list (derived = (rel, function))."""
    f = STATIC / rel
    h = hashlib.sha256(f.read_bytes()).hexdigest()
    if not _DBPACK:
        if _SUMS.get(rel) != h:
            sys.exit(f"udx.026: {f} sha256 {h} does not match static/SHA256SUMS ({_SUMS.get(rel)})")
        rows = _read_pack(f)
        info = {"path": f"static/{rel}", "rows": len(rows), "sha256": h, "checked": "static/SHA256SUMS (no dex.static_pack)"}
        STATIC_PACKS[name] = info
        return rows
    d = _DBPACK.get(name)
    if not d or d["sha256"] != h or d["path"].removeprefix("static/") != rel:
        sys.exit(f"udx.026: {f} does not match dex.static_pack '{name}' in {DB} ({d})")
    rows = _read_pack(f)
    if len(rows) != d["rows"]:
        sys.exit(f"udx.026: {f} has {len(rows)} rows, dex.static_pack says {d['rows']}")
    info = {"path": f"static/{rel}", "rows": len(rows), "sha256": h}
    if _SUMS.get(rel) == h:
        info["checked"] = "static/SHA256SUMS + dex.static_pack"
    elif rel not in _SUMS and derived:
        brel, fn = derived
        bf = STATIC / brel
        bh = hashlib.sha256(bf.read_bytes()).hexdigest()
        if _SUMS.get(brel) != bh:
            sys.exit(f"udx.028: base pack {bf} sha256 {bh} does not match static/SHA256SUMS ({_SUMS.get(brel)})")
        base = _read_pack(bf)
        if len(base) != len(rows) or any(fn(b) != r for b, r in zip(base, rows)):
            sys.exit(f"udx.028: {f} is not its documented recode of {bf}")
        info |= {"checked": "dex.static_pack (path, sha256, rows) + row-for-row recode of a SHA256SUMS-listed pack; static/SHA256SUMS has no entry for this file",
                 "derived_from": {"path": f"static/{brel}", "sha256": bh, "rows_recoded": sum(1 for b, r in zip(base, rows) if b != r)}}
        print(f"udx.028: {rel} not in static/SHA256SUMS; verified via dex.static_pack and recode of {brel}:", info["derived_from"], flush=True)
    else:
        sys.exit(f"udx.026: {f} sha256 {h} does not match static/SHA256SUMS ({_SUMS.get(rel)})")
    STATIC_PACKS[name] = info
    return rows


def _ewkb_to_geojson(hex_str, digits=4):
    """GeoJSON of a 2D EWKB hex Polygon or MultiPolygon, coordinates rounded like ST_AsGeoJSON(geom, digits)."""
    import struct
    data = bytes.fromhex(hex_str)

    def read(off):
        endian = "<" if data[off] == 1 else ">"
        typ = struct.unpack_from(endian + "I", data, off + 1)[0]
        off += 5
        if typ & 0x20000000:
            off += 4
        kind = typ & 0xFFFF
        if kind == 3:
            return poly(off, endian)
        if kind == 6:
            return multi(off, endian)
        raise ValueError(f"EWKB type {kind} is not a polygon")

    def coord(off, endian):
        x, y = struct.unpack_from(endian + "dd", data, off)
        return [round(x, digits), round(y, digits)], off + 16

    def ring(off, endian):
        n = struct.unpack_from(endian + "I", data, off)[0]
        off += 4
        pts = []
        for _ in range(n):
            p, off = coord(off, endian)
            pts.append(p)
        return pts, off

    def poly(off, endian):
        n = struct.unpack_from(endian + "I", data, off)[0]
        off += 4
        rings = []
        for _ in range(n):
            pts, off = ring(off, endian)
            rings.append(pts)
        return {"type": "Polygon", "coordinates": rings}, off

    def multi(off, endian):
        n = struct.unpack_from(endian + "I", data, off)[0]
        off += 4
        parts = []
        for _ in range(n):
            geom, off = read(off)
            parts.append(geom["coordinates"])
        return {"type": "MultiPolygon", "coordinates": parts}, off

    geom, _ = read(0)
    return geom


def ewkb_point(hx):
    """x, y of an EWKB hex point (SRID 4326), bit-exact."""
    b = bytes.fromhex(hx)
    e = "<" if b[0] == 1 else ">"
    t = _struct.unpack(e + "I", b[1:5])[0]
    off = 9 if t & 0x20000000 else 5
    assert t & 0xFFFF == 1, hx
    return _struct.unpack(e + "dd", b[off:off + 16])


def pg_round5(v):
    """Same value as Postgres round(v::numeric, 5)::float (float8 -> numeric keeps 15 significant digits, half away from 0)."""
    d = _Dec(f"{v:.15g}").quantize(_Dec("0.00001"), rounding=_HALF_UP)
    # a whole number comes back from the 0001 query (numeric -> JSON) as an int, e.g. -77 not -77.0; keep the same JSON text
    return int(d) if d == d.to_integral_value() else float(d)


# Store points: the static pack replaces dex.org_location rows with role establishment_at (HQ/office rows stay in the DB).
STORE_PTS = []
_point_rows = []
if need(_points_pack, "store points"):
    _ORG_NID = {r["e"]: r["nid"] for r in q("select entity_id e, nid from dex.org")}
    # udx.028: the main pack (ultredex_main): the v3 pack with US-territory points recoded (country us, admin1 us-xx)
    _point_rows = static_pack("org_location_establishment", "points/org_location-establishment-main-20261029.tsv.gz",
                         derived=("points/org_location-establishment-v3-20261020.tsv.gz", _territory_recode))
for r in _point_rows:
    x, y = ewkb_point(r["ewkb"])
    assert x == float(r["lon"]) and y == float(r["lat"]), r["loc_id"]
    STORE_PTS.append({"nid": _ORG_NID[r["entity_id"]], "loc_id": int(r["loc_id"]), "x": pg_round5(x), "y": pg_round5(y),
                      "n": r["name"] or None, "r": r["role"], "s": r["state_fips"] or None, "c": r["county_geoid"] or None,
                      "a": r["address"] or None, "country": r["country"] or None, "retracted": r["retracted"] == "t"})
STORE_LIVE = [p for p in STORE_PTS if not p["retracted"]]
print("udx.026 static store points", len(STORE_PTS), "live", len(STORE_LIVE), f"{time.time()-t0:.1f}s", flush=True)

# Connecticut's 8 legacy counties (Dex areas use plan us-county-2020) are not in Geo's 2024 county
# layer (which has the 9 planning regions). Fallback: v3 LOD2 geometry for that plan only (udx.026: from the
# geo_geom static pack, converted by PostGIS from the pack's EWKB so the GeoJSON is the same as ST_AsGeoJSON(geom,4)).
LEGACY = {}
if need(_geom_pack, "geo_geom"):
    _area2020 = {r["k"] for r in q("""select distinct u2.unit_key k from dex.org_area a join dex.geo_unit u2 using(unit_id)
      join dex.geo_plan p2 using(plan_id) where p2.slug='us-county-2020'""")}
    _geo_rows = [r for r in static_pack("geo_geom", "geo/geo_geom-v3-20261020.tsv.gz")
                 if r["slug"] == "us-county-2020" and r["lod"] == "2" and r["unit_key"] in _area2020]
else:
    _geo_rows = []
if _geo_rows:
    assert all(re.fullmatch(r"[0-9a-f]+", r["ewkb"]) for r in _geo_rows)
    _ids = ",".join(str(int(r["unit_id"])) for r in _geo_rows)
    if HAS_POSTGIS:
        _vals = ",".join(f"({int(r['unit_id'])}, '{r['ewkb']}')" for r in _geo_rows)
        assert _vals.count("(") == len(_geo_rows)
        _legacy_rows = q(f"""select u.unit_key k, u.name n, f.state_fips s, ST_AsGeoJSON(ST_GeomFromEWKB(decode(g.hx,'hex')),4)::json g
          from (values {_vals}) g(unit_id, hx) join dex.geo_unit u using(unit_id) left join dex.admin1_fips f on f.admin1=u.admin1""")
    else:
        _meta = {r["unit_id"]: r for r in q(f"""select u.unit_id, u.unit_key, u.name, f.state_fips
          from dex.geo_unit u left join dex.admin1_fips f on f.admin1=u.admin1 where u.unit_id in ({_ids})""")}
        _legacy_rows = []
        for _r in _geo_rows:
            _m = _meta[int(_r["unit_id"])]
            _legacy_rows.append({"k": _m["unit_key"], "n": _m["name"], "s": _m["state_fips"], "g": _ewkb_to_geojson(_r["ewkb"], 4)})
else:
    _legacy_rows = []
print("udx.026 geo_geom pack: us-county-2020 lod2 rows used", len(_geo_rows), flush=True)
for r in _legacy_rows:
    LEGACY.setdefault(r["s"], []).append({"type": "Feature", "properties": {"k": r["k"], "n": r["n"]}, "geometry": r["g"]})
GEO_SHAPES["us-county-2020"] = {}
GEO_INDEX["us-county-2020"] = {}
for st_, fs in LEGACY.items():
    geo_files[f"us-county-2020/{st_}"] = write_gz(f"geo/us-county-2020/{st_}.json", {"type": "FeatureCollection", "features": fs})
    for f in fs:
        GEO_SHAPES["us-county-2020"][f["properties"]["k"]] = f["geometry"]
        GEO_INDEX["us-county-2020"][f["properties"]["k"]] = {"bbox": geom_bbox(f["geometry"]), "name": f["properties"]["n"]}
print("legacy county-2020 shapes", sum(len(v) for v in LEGACY.values()))


def shape_ok(plan, key):
    if plan in GEO_SHAPES:
        return key in GEO_SHAPES[plan]
    if plan in CD_KEYS:
        return key in CD_KEYS[plan]
    if plan in TIGER_KEYS:
        return key in TIGER_KEYS[plan]
    return False


def shape_file(plan, key):
    if plan == "us-state-2024":
        return "us-state-2024/us"
    if plan == "nh-floterial-2024":
        return f"{plan}/33"
    return f"{plan}/{key[:2]}"


def area_bbox(plan, key):
    if plan in GEO_INDEX and key in GEO_INDEX[plan]:
        return GEO_INDEX[plan][key].get("bbox")
    if plan in L4_INDEX and key in L4_INDEX[plan]:
        return L4_INDEX[plan][key]["bbox"]
    return None

COUNTRY.update({r["iso2"]: r["name"] for r in q("select iso2, name from dex.country")})
# ---------------------------------------------------------------- Dex subset
# udx.026: kind / state_fips from dex.org_x; a location's state from dex.admin1_fips (left(county_geoid, 2), as 0002 checks)
# for DB rows and from the pack's own state_fips column for store points.
_store_pa = sorted({p["nid"] for p in STORE_LIVE if p["s"] == DEFAULT_STATE})
SUBSET = f"""
  select nid from dex.org_x where country='us' and kind in ('nation','state','county','chamber','court','company','brand','special_district','dc_council')
  union select nid from dex.org_x where country='us' and kind in ('nonprofit','institution')  -- dex088 + 0006: every US nonprofit and IPEDS institution (colleges: Harvard, MIT ...), not only PA-located ones
  union select nid from dex.org_x where country in ('us','ca') and kind in ('league','club')  -- every league and club, not only PA-located ones
  union select nid from dex.org_x where state_fips='{DEFAULT_STATE}' and kind in ('municipality','township','school_unified','school_elementary','school_secondary')
  union select distinct l.nid from dex.org_location l join dex.org_x o using(nid) join dex.admin1_fips f on f.state_fips=left(l.county_geoid,2)
        where f.state_fips='{DEFAULT_STATE}' and not l.retracted and o.kind in ('company','brand','nonprofit','institution','league','club')
  union select nid from dex.org_x where nid in ({",".join(map(str, _store_pa)) or "null"}) and kind in ('company','brand','nonprofit','institution','league','club')"""
if q("select to_regclass('dex.org_education') is not null ok")[0]["ok"]:
    _edu_col, _edu_join = "edu.icon_key education_icon", "left join dex.org_education edu on edu.nid=o.nid"
else:
    _edu_col, _edu_join = "null::text education_icon", ""
orgs = q(f"""select o.nid, o.entity_id id, o.kind, k.label kind_label, k.family, o.name, o.name_local, o.country, o.admin1, o.state_fips,
   o.website, o.description, o.valid_from, o.valid_to, o.wikidata_q, o.lei, o.code_scheme, o.code, o.source_id, o.n_points, o.n_areas,
   o.map_bbox::text bbox, o.meta->>'website' meta_website, par.entity_id parent_id, par.name parent_name, par.kind parent_kind,
   i.url_full thumb_url, i.license_id thumb_license, i.attribution thumb_attr, i.source_url thumb_src,
   {_edu_col}
 from dex.org_x o join ({SUBSET}) s using(nid) join dex.kind k on k.kind=o.kind
 {_edu_join}
 left join dex.org_x par on par.nid=o.parent_nid
 left join dex.image_x i on i.image_id=o.thumb_image_id and i.public and coalesce(i.license_id,'')<>'fair-use' and i.url_full ~ '^https://'""")
# udx.026: keep the 0001 row order (it is the Dex list order and the tie order of search results). The 0001 query had no
# ORDER BY and returned dex.org heap order, which 0002 rewrites; that order is frozen in data-ref (orgs not in it go last, by nid).
_ORDER_REF = [l.strip() for l in (APP / "data-ref" / "dex-org-order-v3-20261020.txt").read_text().splitlines() if l.strip() and not l.startswith("#")]
_ORANK = {e: i for i, e in enumerate(_ORDER_REF)}
orgs.sort(key=lambda o: (_ORANK.get(o["id"], len(_ORANK)), o["nid"]))
ORG_ORDER = {"ref": "data-ref/dex-org-order-v3-20261020.txt", "in_ref": sum(1 for o in orgs if o["id"] in _ORANK),
             "not_in_ref": sum(1 for o in orgs if o["id"] not in _ORANK), "ref_not_in_db": len(set(_ORANK) - {o["id"] for o in orgs})}
# udx.028: ultredex_main adds US IPEDS institutions whose DB names are UTF-8 read as Latin-1 ("CinematografÃ­a"); the
# same round-trip-only repair as for Geo strings (UDX-009), listed in review/<DV>-mojibake.json under db:dex.org.*. The DB is not edited.
for o in orgs:
    for _k in ("name", "description", "parent_name"):
        o[_k] = demojibake(o[_k], f"db:dex.org.{_k}")
NID = {o["nid"]: o for o in orgs}
print("orgs", len(orgs), "order", ORG_ORDER, f"{time.time()-t0:.1f}s")
SUBSET_IDS = {o["id"] for o in orgs}

# udx.026: explicit order = the 0001 output order (no ORDER BY there; the plan returned rows by child org, then in
# dex.org_relation load order). r.ctid is that load order: 0002 keeps it (same md5 of the ctid-ordered keys in ultredex_t2,
# _t3 and _t3s) and the table has no id column. Checked: this order equals the udx.025 query on ultredex_t2 row for row (873).
# udx.028: 0003 dropped org_relation.valid_from/valid_to (every row was NULL; dex_api.v1_org_relation emits typed NULLs too,
# but has no nid/ownership_pct/ctid), so the dates are null::date here.
rels = q(f"""select r.child_nid c, r.parent_nid p, r.relation rel, r.ownership_pct pct, null::date vf, null::date vt,
   oc.entity_id cid, oc.name cname, op.entity_id pid, op.name pname
 from dex.org_relation r join dex.org oc on oc.nid=r.child_nid join dex.org op on op.nid=r.parent_nid
 where r.child_nid in ({SUBSET}) or r.parent_nid in ({SUBSET}) order by r.child_nid, r.ctid""")
for r in rels:
    r["cname"], r["pname"] = demojibake(r["cname"], "db:dex.org.name"), demojibake(r["pname"], "db:dex.org.name")
REL = collections.defaultdict(list)
for r in rels:
    if r["c"] in NID:
        REL[r["c"]].append({"rel": r["rel"], "dir": "up", "id": r["pid"], "name": r["pname"], "pct": r["pct"], "from": r["vf"], "to": r["vt"]})
    if r["p"] in NID:
        REL[r["p"]].append({"rel": r["rel"], "dir": "down", "id": r["cid"], "name": r["cname"], "pct": r["pct"], "from": r["vf"], "to": r["vt"]})
# udx.026: within a profile, relations keep the order published in udx025 (data-ref/dex-relation-order-udx025.tsv; the
# 0001 query had no ORDER BY and its old plan's order cannot be reproduced from ultredex_t2 today). Entries not in the
# file follow in (child_nid, ctid) order. Order only: every entry still comes from dex.org_relation.
_RORD = collections.defaultdict(dict)
for _ln in (APP / "data-ref" / "dex-relation-order-udx025.tsv").read_text().splitlines():
    if _ln and not _ln.startswith("#"):
        _pid, _dir, _rel, _oid = _ln.split("\t")
        _RORD[_pid].setdefault((_dir, _rel, _oid), len(_RORD[_pid]))
_cid = lambda x: "country:us" if x == "nation:us" else x
REL_ORDER = {"profiles_in_ref": 0, "entries_ranked": 0, "entries_unranked": 0}
for _nid, _lst in REL.items():
    _rk = _RORD.get(_cid(NID[_nid]["id"]))
    if not _rk:
        REL_ORDER["entries_unranked"] += len(_lst) if len(_lst) > 1 else 0
        continue
    REL_ORDER["profiles_in_ref"] += 1
    _keys = [_rk.get((e["dir"], e["rel"], _cid(e["id"]))) for e in _lst]
    REL_ORDER["entries_ranked"] += sum(k is not None for k in _keys)
    REL_ORDER["entries_unranked"] += sum(k is None for k in _keys)
    _lst[:] = [e for _, _, e in sorted(((k if k is not None else len(_rk), i, e) for i, (k, e) in enumerate(zip(_keys, _lst))), key=lambda t: (t[0], t[1]))]
print("relation order", REL_ORDER)

# udx.025 (UDX-013): a brand's dex.org.country is the country of its first-loaded store location (true for every brand
# in the subset without an hq_in location: Starbucks = ae, Walgreens = pr, Holiday Inn = sa), not where the brand is
# based. Rule: the brand's own hq_in location country; else a parent company's (dex.org_relation parent_org/brand_of/
# owned_by/subsidiary_of) hq_in country, if its parents agree; else (udx.029) a parent brand's country by the same rule; else no country. Never guessed. Listed in review/<DV>-brand-country.csv.
_bnids = [o["nid"] for o in orgs if o["kind"] == "brand"]
BRAND_COUNTRY = []
BRAND_ALL = []
BRAND_OWN_CC = []   # udx.045: brands whose own country is a sourced dex.change correction
if _bnids:
    _bl = ",".join(str(n) for n in _bnids)
    _hq = {r["nid"]: r["c"] for r in q(f"""select nid, array_agg(distinct country::text) c from dex.org_location
        where role='hq_in' and not retracted group by nid""")}
    # udx.045 (G ruling): a sourced high/medium-confidence country correction in dex.change (after ? 'country', e.g.
    # country_from_zz) counts as the org's own country, the same tier as an own hq_in, and beats any parent. Low-confidence
    # corrections are ignored here (they still lose to a parent). Per brand the latest such row (by change_id) is used.
    # udx.045 hold list (G ruling via Grok Bot, 2026-10-30): these dex.change rows are NOT counted as the brand's own country.
    # The brand keeps whatever the other rules give (both are blank today) and is marked needs-source in
    # review/udx045-country-corrections.csv. Data is not edited; the hold is only here.
    CC_HOLD = {
        73: "Holiday Inn Express: brand of IHG; a us correction conflicts with Crowne Plaza (also IHG) at gb. needs-source",
        80: "Park Plaza Hotels & Resorts: PPHE (gb/nl) brand; Radisson only licenses it in the Americas. needs-source",
    }
    BRAND_CC_HELD = []
    _cc = {}
    if ("change", "subject") in _COLS and ("change", "op") in _COLS:
        _cc_sql = f"""select o.nid, c.change_id, c.after->>'type' ty, c.after->>'country' c, c.after->>'confidence' cf,
            c.source_id src, c.after->>'source_url' url from dex.change c join dex.org o on o.entity_id=c.subject
            where o.nid in ({_bl}) and c.op='update' and c.after ? 'country' and c.after->>'confidence' in ('high','medium')
            and coalesce(c.after->>'country','') not in ('','zz') order by o.nid, c.change_id"""
    elif ("change", "record_id") in _COLS and ("change", "action") in _COLS:
        _cc_sql = f"""select o.nid, c.change_id, c.after->>'type' ty, c.after->>'country' c, c.after->>'confidence' cf,
            c.source_id src, coalesce(c.citation_url, c.after->>'source_url') url from dex.change c join dex.org o on o.entity_id=c.record_id
            where o.nid in ({_bl}) and c.table_name='org' and c.action='update' and c.after ? 'country' and c.after->>'confidence' in ('high','medium')
            and coalesce(c.after->>'country','') not in ('','zz') order by o.nid, c.change_id"""
    else:
        _cc_sql = None
    if _cc_sql:
        for r in q(_cc_sql):
            if r["change_id"] in CC_HOLD:
                BRAND_CC_HELD.append({"nid": r["nid"], "change_id": r["change_id"], "field": "country", "type": r["ty"], "country": r["c"],
                    "confidence": r["cf"], "source_id": r["src"], "source_url": r["url"], "status": "needs-source", "reason": CC_HOLD[r["change_id"]]})
                continue
            _cc[r["nid"]] = r
    _byn = {o["nid"]: o for o in orgs}
    for h in BRAND_CC_HELD: h.update(id=_byn.get(h["nid"], {}).get("id"), name=_byn.get(h["nid"], {}).get("name"))
    # udx.029: parents may be companies or brands (City Market -> Kroger). Every such edge is loaded (any child), so a parent
    # brand outside the subset (KDDI, NTT DoCoMo) resolves by the same rule; cycles end as "no country".
    # p.kind stays company/brand here on purpose. An institution or school-district parent is not brand-country
    # input; putting it in this walk would change brand output. Institution profiles load those edges below.
    _par = collections.defaultdict(list)
    for r in q("""select r.child_nid c, r.relation rel, p.nid pn, p.entity_id pid, p.name pname, p.kind pkind from dex.org_relation r
        join dex.org_x p on p.nid=r.parent_nid where r.relation in ('parent_org','brand_of','owned_by','subsidiary_of')
        and p.kind in ('company','brand') order by r.child_nid, p.nid, r.relation"""):
        _par[r["c"]].append(r)
    # udx.026: store points come from the static pack; same as the 0001 query (array_agg order by loc_id)[1], mode() (ties ->
    # smallest; nulls ignored), count(*)
    _bset = set(_bnids); _sp = collections.defaultdict(list)
    for p in STORE_LIVE:
        if p["nid"] in _bset: _sp[p["nid"]].append(p)
    _st = {}
    for nid, ps in _sp.items():
        ps.sort(key=lambda p: p["loc_id"])
        cc = collections.Counter(p["country"] for p in ps if p["country"] is not None)
        top = min((c for c in cc if cc[c] == max(cc.values())), default=None)
        _st[nid] = {"nid": nid, "first_c": ps[0]["country"], "top_c": top, "n": len(ps)}
    def _brand_country(nid, seen=()):
        """(country, reason, via): own hq_in; else parent companies' hq_in (must agree); else (udx.029) parent brands'
        countries by this same rule (must agree)."""
        own = sorted({c for c in _hq.get(nid, []) if c and c != "zz"} | ({_cc[nid]["c"]} if nid in _cc else set()))
        pc = sorted({c for r in _par[nid] if r["pkind"] == "company" for c in _hq.get(r["pn"], []) if c and c != "zz"})
        # udx.044 (UDX-020): an org's own sourced hq_in always wins; parents are used only when it has none (a brand with
        # hq_in rows in several countries gets none rather than a parent's country).
        if len(own) == 1:
            return own[0], ("own hq_in location" if own[0] in (_hq.get(nid) or []) else "own sourced country correction (dex.change high/medium)"), ""
        if len(own) > 1: return None, "own countries disagree (hq_in / sourced correction)", ""
        if len(pc) == 1: return pc[0], "parent company hq_in location", ""
        if len(pc) > 1: return None, "parents' hq_in countries disagree", ""
        bp = [(r, _brand_country(r["pn"], seen + (nid,))) for r in _par[nid] if r["pkind"] == "brand" and r["pn"] not in seen and r["pn"] != nid]
        bc = sorted({x[0] for _, x in bp if x[0]})
        if len(bc) == 1:
            return bc[0], "parent brand's country", "; ".join(f'{r["pid"]} {r["pname"]} ({x[0]}: {x[1]})' for r, x in bp if x[0])
        if len(bc) > 1: return None, "parent brands' countries disagree", ""
        return None, "no hq_in location for the brand or a parent company or brand in our data", ""
    for o in orgs:
        if o["kind"] != "brand": continue
        nid, old = o["nid"], o["country"]
        if nid in _cc and _brand_country(nid)[1].startswith("own sourced"):
            _r = _cc[nid]; BRAND_OWN_CC.append({"id": o["id"], "name": o["name"], "country": _r["c"], "change_id": _r["change_id"],
                "field": "country", "type": _r["ty"], "confidence": _r["cf"], "source_id": _r["src"], "source_url": _r["url"]})
        new, why, via = _brand_country(nid)
        st = _st.get(nid, {})
        _row = {"id": o["id"], "name": o["name"], "old_country": old or "", "new_country": new or "", "reason": why,
                "first_store_country": st.get("first_c") or "", "top_store_country": st.get("top_c") or "", "n_stores": st.get("n") or 0,
                "parents": "; ".join(f'{r["rel"]}:{r["pid"]} {r["pname"]} ({r["pkind"]})' for r in _par[nid]), "via_parent_brand": via}
        BRAND_ALL.append(_row | {"changed": "yes" if new != old else "no"})
        if new != old:
            BRAND_COUNTRY.append(_row)
            o["country"] = new
    import csv as _csv, io as _io
    _b = _io.StringIO()
    # udx.028: every brand in the subset, one row each (changed = published country differs from dex.org.country)
    _w = _csv.DictWriter(_b, fieldnames=list(BRAND_ALL[0]), lineterminator="\n")
    _w.writeheader(); _w.writerows(sorted(BRAND_ALL, key=lambda r: (r["new_country"] == "", r["old_country"] == "us", r["name"])))
    (APP / "review" / f"{DV}-brand-country.csv").write_text(_b.getvalue(), encoding="utf-8")
print("udx.025 brand country:", len(_bnids), "brands,", len(BRAND_COUNTRY), "changed,", collections.Counter(r["reason"] for r in BRAND_COUNTRY), flush=True)

# Institution parent links. The brand-country query above drops a parent whose kind is not company or brand,
# and it never writes a profile parent. A campus then loses its system (institution) or district (school_*).
# parent_nid is still the primary link. When it is null, one org_relation parent fills the same
# {id, name, in_snapshot} object, including a parent that is outside the exported set (in_snapshot false).
INST_PARENT = collections.defaultdict(list)
for r in q(institution_parent_sql()):
    r["pname"] = demojibake(r["pname"], "db:dex.org.name")
    INST_PARENT[r["c"]].append(r)

_bbox_sql = "u.bbox::text b" if ("geo_unit", "bbox") in _COLS else "dex.bbox_text(u.bbox_xmin, u.bbox_ymin, u.bbox_xmax, u.bbox_ymax) b"
areas = q(f"""select a.nid, a.role, p.slug plan, u.unit_key k, u.name n, f.state_fips s, {_bbox_sql}
 from dex.org_area a join dex.geo_unit u using(unit_id) join dex.geo_plan p using(plan_id) left join dex.admin1_fips f on f.admin1=u.admin1
 where a.nid in ({SUBSET})""")
AREA = collections.defaultdict(list)
for a in areas:
    AREA[a["nid"]].append(a)

# udx.026: 0002 keeps org_ident rows by scheme id (sch), removes ipeds rows equal to the entity_id and moves cog_pid6 onto
# dex.org; all three are read back here (every org had at most one ident row in 0001, so the order is unchanged).
idents = q(f"""select i.nid, s.scheme, i.value from dex.org_ident i join dex.id_scheme s using(sch) where i.nid in ({SUBSET})
  union all select nid, 'ipeds', substr(entity_id, 7) from dex.org where entity_id like 'ipeds:%' and nid in ({SUBSET})
  union all select nid, 'cog_pid6', cog_pid6 from dex.org where cog_pid6 is not null and nid in ({SUBSET})""")
IDENT = collections.defaultdict(dict)
for r in idents:
    IDENT[r["nid"]].setdefault(r["scheme"], r["value"])

aliases = q(f"select nid, alias from dex.org_alias where nid in ({SUBSET})")
ALIAS = collections.defaultdict(list)
for r in aliases:
    ALIAS[r["nid"]].append(r["alias"])

tops = q(f"select ot.nid, t.slug from dex.org_topic ot join dex.topic t using(topic_id) where ot.nid in ({SUBSET})")
TAGS = collections.defaultdict(set)
for r in tops:
    s = r["slug"].split("/", 1)[1] if "/" in r["slug"] else r["slug"]
    for tok in s.split(";"):
        tok = tok.strip().lower()
        if tok and not re.match(r"^q\d+$", tok):
            TAGS[r["nid"]].add(tok)

# udx.026: DB rows (HQ/office; state via dex.admin1_fips) + store points from the static pack, in the 0001 order (nid, loc_id)
_xy_sql = "round(ST_X(l.geom)::numeric,5)::float x, round(ST_Y(l.geom)::numeric,5)::float y" if ("org_location", "geom") in _COLS and HAS_POSTGIS else "round((l.lon / 100000.0)::numeric,5)::float x, round((l.lat / 100000.0)::numeric,5)::float y"
pts = q(f"""select l.nid, l.loc_id, {_xy_sql}, l.name n, l.role r,
   f.state_fips s, l.county_geoid c, l.address a
 from dex.org_location l left join dex.admin1_fips f on f.state_fips=left(l.county_geoid,2) where not l.retracted and l.nid in ({SUBSET})""")
_sub_nids = {o["nid"] for o in orgs}
pts += [{k: p[k] for k in ("nid", "loc_id", "x", "y", "n", "r", "s", "c", "a")} for p in STORE_LIVE if p["nid"] in _sub_nids]
pts.sort(key=lambda p: (p["nid"], p["loc_id"]))
for p in pts:
    del p["loc_id"]
# udx.032 (UDX-017): point labels get the udx.022 whitespace rule too (runs -> one space, ends trimmed); the published
# label is kept in p["nr"] and written next to the inline points as map.points_raw {index: raw}
PT_WS = collections.Counter()
def pt_ws(p):
    v = p.get("n")
    if isinstance(v, str) and _WS_BAD.search(v):
        t = " ".join(v.split())
        if t != v:
            p["nr"] = v; p["n"] = t; PT_WS["labels"] += 1
for p in pts:
    pt_ws(p)
PTS = collections.defaultdict(list)
for p in pts:
    PTS[p["nid"]].append(p)
print("rels", len(rels), "areas", len(areas), "points", len(pts), f"{time.time()-t0:.1f}s")

sources = {r["source_id"]: r for r in q("select source_id, coalesce(title, publisher, source_id) as name, url from dex.source")}

# ---------------------------------------------------------------- build Dex records
profiles = {}
listing = []
county_members = collections.defaultdict(lambda: collections.defaultdict(set))  # st -> county -> listing idx
tag_count = collections.Counter()


def add_tagcount(tags):
    for t in tags:
        tag_count[t] += 1


PT_WS_OUT = []   # udx.032: inline point labels changed by the whitespace rule, for review/<dv>-whitespace.json
def pts_raw(id_, plist):
    raw = {str(i): p["nr"] for i, p in enumerate(plist) if p.get("nr")}
    for i, v in raw.items():
        PT_WS_OUT.append({"id": id_, "point": int(i), "raw": v, "name": plist[int(i)]["n"]})
    return {"points_raw": raw} if raw else {}


def pts_payload(id_, plist):
    if len(plist) <= 200:
        return {"points": [[p["x"], p["y"], p.get("n") or ""] for p in plist], **pts_raw(id_, plist)}, None
    xs = [int(round(p["x"] * 1e5)) for p in plist]
    ys = [int(round(p["y"] * 1e5)) for p in plist]
    dx = [xs[0]] + [xs[i] - xs[i - 1] for i in range(1, len(xs))]
    dy = [ys[0]] + [ys[i] - ys[i - 1] for i in range(1, len(ys))]
    h = hashlib.sha1(id_.encode()).hexdigest()[:12]
    rel = write(f"pts/{h}.json", {"id": id_, "scale": 1e5, "n": len(plist), "dx": dx, "dy": dy})
    return {"points": [], "points_ref": rel}, rel


for o in orgs:
    nid = o["nid"]
    states, counties = set(), set()
    if o["state_fips"]:
        states.add(o["state_fips"])
    if o["kind"] == "county" and o["id"].startswith("county:"):
        counties.add(o["id"].split(":")[1])
    if o.get("parent_kind") == "county" and (o.get("parent_id") or "").startswith("county:"):
        counties.add(o["parent_id"].split(":")[1])
    area_out = []
    for a in AREA[nid]:
        if a["s"]:
            states.add(a["s"])
        if a["plan"] == "us-county-2024":
            counties.add(a["k"])
        if a["plan"] == "us-cousub-2024" and len(a["k"]) == 10:
            counties.add(a["k"][:5])
        ok = shape_ok(a["plan"], a["k"])
        area_out.append({"plan": a["plan"], "key": a["k"], "role": a["role"], "name": a["n"] if not a["n"].startswith(("cousub ", "place ")) else None,
                         "shape": shape_file(a["plan"], a["k"]) if ok else None, "bbox": area_bbox(a["plan"], a["k"]) or bbox_of(a["b"])})
    plist = PTS[nid]
    for p in plist:
        if p["s"]:
            states.add(p["s"])
        if p["c"]:
            counties.add(p["c"])
    mp, _ = pts_payload(o["id"], plist)
    bbox = bbox_of(o["bbox"])
    if not bbox and plist:
        xs = [p["x"] for p in plist]; ys = [p["y"] for p in plist]
        bbox = [min(xs), min(ys), max(xs), max(ys)]
    if not bbox:
        bs = [a["bbox"] for a in area_out if a["bbox"]]
        if bs:
            bbox = [min(b[0] for b in bs), min(b[1] for b in bs), max(b[2] for b in bs), max(b[3] for b in bs)]
    geo_bs = [x["bbox"] for x in area_out if x["role"] == "primary" and x["plan"] in GEO_SHAPES and x["bbox"]]
    if geo_bs and (o["kind"] in ("state", "county") or not bbox or bbox[2] - bbox[0] > 180):
        bbox = [min(b[0] for b in geo_bs), min(b[1] for b in geo_bs), max(b[2] for b in geo_bs), max(b[3] for b in geo_bs)]
    if o["kind"] == "nation":
        bbox = [-125.0, 24.4, -66.9, 49.4]
        # udx.030: the US outline is the 50 states + DC; territories are listed as related areas, not outlined
        area_out = [{"plan": "us-state-2024", "key": k, "role": "contains", "name": v["name"], "shape": "us-state-2024/us", "bbox": v["bbox"]} for k, v in STATES.items() if not v.get("ter")]
    tags = sorted(TAGS[nid])
    add_tagcount(tags)
    ids = {}
    if o["wikidata_q"]:
        ids["wikidata"] = f"Q{o['wikidata_q']}"
    if o["lei"]:
        ids["lei"] = o["lei"]
    if o["code_scheme"]:
        ids[o["code_scheme"]] = o["code"]
    ids.update(IDENT[nid])
    website = o["website"]
    thumb = {"url": o["thumb_url"], "license": o["thumb_license"], "attribution": o["thumb_attr"], "source_url": o["thumb_src"]} if o["thumb_url"] else None
    loc_label = ""
    if o["state_fips"] and o["state_fips"] in STATES:
        loc_label = STATES[o["state_fips"]]["name"]
    elif o["country"] == "us":
        loc_label = "United States"
    elif o["country"] and o["country"] != "zz":
        loc_label = COUNTRY.get(o["country"], o["country"].upper())
    if not loc_label and plist and plist[0]["s"] in STATES and len(plist) == 1:
        loc_label = STATES[plist[0]["s"]]["name"]
    src = sources.get(o["source_id"]) if o["source_id"] else None
    rec = {"id": o["id"], "type": "org", "kind": o["kind"], "kind_label": o["kind_label"], "family": o["family"], "name": o["name"],
           "name_local": o["name_local"], "country": o["country"], "country_name": COUNTRY.get(o["country"]), "admin1": o["admin1"], "place": loc_label, "website": website,
           "website_unverified": None if website else o["meta_website"], "description": o["description"], "thumb": thumb,
           "education_icon": o["education_icon"],
           "parent": institution_parent_link(o, INST_PARENT.get(nid), SUBSET_IDS),
           "relations": [dict(r, in_snapshot=r["id"] in SUBSET_IDS) for r in REL[nid]][:60], "n_relations": len(REL[nid]),
           "aliases": ALIAS[nid][:20], "topics": [o["family"], f'{o["family"]}/{o["kind"]}'] + [f"tag:{t}" for t in tags],
           "ids": ids, "valid_from": o["valid_from"], "valid_to": o["valid_to"],
           "sources": [{"id": o["source_id"], "name": (src or {}).get("name"), "url": (src or {}).get("url")}] if o["source_id"] else [],
           "map": dict({"bbox": bbox, "n_points": len(plist), "areas": area_out}, **mp)}
    profiles[o["id"]] = rec
    idx = len(listing)
    listing.append({"i": o["id"], "n": o["name"], "k": o["kind"], "f": o["family"], "c": o["country"], "s": sorted(states) if len(states) < 60 else ["*"],
                    "t": [f"tag:{t}" for t in tags], "th": thumb["url"] if thumb else None, "p": loc_label, "np": len(plist), "na": len(area_out),
                    "al": ALIAS[nid][:3]})
    if o["education_icon"]: listing[idx]["ed"] = o["education_icon"]  # icon key only on college/district rows (pack bytes)
    for c in counties:
        county_members[c[:2]][c].add(idx)

# r2s churches (verified Oct 22, USCCB + Episcopal official lists)
_churches = R2S / "churches_all.csv"
church_rows = list(csv.DictReader(open(_churches))) if need(_churches, "churches") else []
CH = {r["church_id"]: r for r in church_rows}
CHILD = collections.defaultdict(list)
for r in church_rows:
    if r["parent_id"]:
        CHILD[r["parent_id"]].append(r)
for r in church_rows:
    tags = ["religious", r["denomination"]] + ([r["level"].replace("_", " ")] if r["level"] else []) + ([r["jurisdiction_kind"]] if r["jurisdiction_kind"] else [])
    tags = sorted({t.lower() for t in tags if t})
    add_tagcount(tags)
    plist = []
    if r["lat"] and r["lon"]:
        plist = [{"x": r5(float(r["lon"])), "y": r5(float(r["lat"])), "n": ", ".join(x for x in [r["address_1"], r["city"], r["state"]] if x)}]
        pt_ws(plist[0])
    st = r["state_fips"] or FIPS_BY_ABBR.get(r["state"], "")
    states = {st} if st else set()
    for a in (r["states_covered"] or "").replace(",", ";").split(";"):
        a = a.strip()
        if a in FIPS_BY_ABBR:
            states.add(FIPS_BY_ABBR[a])
    counties = {r["county_fips"]} if r["county_fips"] else set()
    rel_out = []
    if r["parent_id"] and r["parent_id"] in CH:
        rel_out.append({"rel": "parent", "dir": "up", "id": r["parent_id"], "name": CH[r["parent_id"]]["name"], "in_snapshot": True})
    for c in CHILD[r["church_id"]]:
        rel_out.append({"rel": "parent", "dir": "down", "id": c["church_id"], "name": c["name"], "in_snapshot": True})
    srcs = [{"id": None, "name": r["source_name"], "url": r["source_url"]}]
    for u in (r["office_source_url"], r["location_source_url"]):
        if u:
            srcs.append({"id": None, "name": "location source", "url": u})
    area_out = [{"plan": "us-state-2024", "key": s, "role": "service_area", "name": STATES[s]["name"], "shape": "us-state-2024/us", "bbox": STATES[s]["bbox"]}
                for s in sorted(states) if s in STATES and r["states_covered"]]
    bbox = None
    if plist:
        bbox = [plist[0]["x"] - 0.3, plist[0]["y"] - 0.2, plist[0]["x"] + 0.3, plist[0]["y"] + 0.2]
    if area_out:
        bs = [a["bbox"] for a in area_out] + ([bbox] if bbox else [])
        bbox = [min(b[0] for b in bs), min(b[1] for b in bs), max(b[2] for b in bs), max(b[3] for b in bs)]
    place = STATES[st]["name"] if st in STATES else ("United States" if r["country"] in ("US", "") else r["country"])
    ck = church_fields(r)
    rec = {"id": r["church_id"], "type": "org", "kind": ck["kind"], "kind_label": ck["kind_label"],
           "family": ck["family"], "name": r["name"], "name_local": None, "country": "us", "admin1": f"us-{r['state'].lower()}" if r["state"] else None,
           "place": place, "website": r["website"] or None, "description": None, "thumb": None,
           "parent": {"id": r["parent_id"], "name": CH[r["parent_id"]]["name"], "in_snapshot": True} if r["parent_id"] in CH else None,
           "relations": rel_out, "n_relations": len(rel_out), "aliases": [], "topics": ck["topics"] + [f"tag:{t}" for t in tags],
           "ids": {}, "leaders": r["leaders"] or None, "valid_from": None, "valid_to": None, "sources": srcs, "retrieved_at": r["retrieved_at"],
           "map": {"bbox": bbox, "n_points": len(plist), "areas": area_out, "points": [[p["x"], p["y"], p["n"]] for p in plist], **pts_raw(r["church_id"], plist),
                   "precision": r["geocode_quality"] or None}}
    profiles[r["church_id"]] = rec
    idx = len(listing)
    listing.append({"i": r["church_id"], "n": r["name"], "k": ck["kind"], "f": ck["family"], "c": "us", "s": sorted(states), "t": [f"tag:{t}" for t in tags],
                    "th": None, "p": place, "np": len(plist), "na": len(area_out), "al": []})
    for c in counties:
        county_members[c[:2]][c].add(idx)
print("dex listing", len(listing), f"{time.time()-t0:.1f}s")

# ---------------------------------------------------------------- People (no vote data)
import yaml  # noqa
_people_files_ok = (
    (PEOPLE / "raw" / "legislators-current.yaml").exists()
    and (PEOPLE / "congress_member_terms.csv").exists()
    and (PEOPLE / "congress_candidates_source.csv").exists()
    and (R2S / "senate_photos_manifest.csv").exists()
)
if _people_files_ok:
    leg = yaml.safe_load(open(PEOPLE / "raw" / "legislators-current.yaml"))
else:
    leg = []
LEG_URL = {}
for p in leg:
    b = p["id"].get("bioguide")
    u = (p.get("terms") or [{}])[-1].get("url")
    if b and u:
        LEG_URL[b] = u
PEOPLE_SRC = {
    "terms": {"name": "congress-legislators via People (congress_member_terms.csv, Oct 20)", "url": "https://github.com/unitedstates/congress-legislators"},
    "house_cands": {"name": "FEC Federal Elections candidate lists (congress_candidates_source.csv, Oct 20)", "url": "https://www.fec.gov/introduction-campaign-finance/election-results-and-voting-information/"},
    "senate_cands": {"name": "Senate candidate manifest (r2s senate_photos_manifest.csv)", "url": None},
}
PARTY = {"dem": "D", "rep": "R", "ind": "I", "lib": "L", "grn": "G", "DEM": "D", "REP": "R", "Democrat": "D", "Republican": "R", "Independent": "I"}
PARTY_LABEL = {"D": "Democratic", "R": "Republican", "I": "Independent", "L": "Libertarian", "G": "Green"}
persons = {}


SUFFIX_RE = re.compile(r"^(.*?),(\")?\s*(Jr\.?|Sr\.?|II|III|IV|V)\s+(.+)$", re.I)


def clean_name(name):
    # FEC list form "First, Jr. Last" -> "First Last Jr." (reorder only; no new text).
    m = SUFFIX_RE.match((name or "").strip())
    return f"{m.group(1)}{m.group(2) or ''} {m.group(4)} {m.group(3)}" if m else (name or "").strip()


def person(pid, name):
    name = clean_name(name)
    if pid not in persons:
        persons[pid] = {"id": pid, "type": "person", "name": name, "party": None, "roles": [], "thumb": None, "website": None,
                        "ids": {}, "sources": [], "states": set()}
    return persons[pid]


def add_src(p, key):
    s = PEOPLE_SRC[key]
    if s not in p["sources"]:
        p["sources"].append(s)


def term_plan(start):
    y = int(start[:4])
    if y <= 2017:
        return "us-cd-115", y < 2017
    if y <= 2019:
        return "us-cd-116", False
    if y <= 2021:
        return "us-cd-116-2020", False
    if y <= 2023:
        return "us-cd-118", False
    return "us-cd-119", False


def dist_key(st, d):
    fips = FIPS_BY_ABBR.get(st)
    if not fips:
        return None
    d = (d or "").strip()
    if d in ("AL", "00", "0", ""):
        d = "00"
    elif d.isdigit():
        d = d.zfill(2)
    return fips + d


def house_area(plan, key):
    if not key:
        return None
    k = key
    if plan in CD_KEYS and k not in CD_KEYS[plan] and k.endswith("00"):
        alt = k[:2] + "98"
        if alt in CD_KEYS[plan]:
            k = alt
    return k if plan in CD_KEYS and k in CD_KEYS[plan] else None


_term_rows = csv.DictReader(open(PEOPLE / "congress_member_terms.csv")) if _people_files_ok else []
for r in _term_rows:
    b = r["bioguide_id"]
    p = person(f"bioguide:{b}", r["name_common"] or r["name_official"])
    p["ids"]["bioguide"] = b
    pc = PARTY.get(r["party_code"]) or PARTY.get(r["party"])
    st = r["state"]
    chamber = r["chamber"]
    role = {"role": "office_term", "office": "us_house" if chamber == "house" else "us_senate", "state": st,
            "district": r["district"] if chamber == "house" else None, "from": r["term_start"], "to": r["term_end"] or None,
            "current": r["is_current"] == "1", "party": pc}
    if chamber == "house":
        plan, approx = term_plan(r["term_start"])
        role["plan"], role["key"], role["approx_plan"] = plan, house_area(plan, dist_key(st, r["district"])), approx
    else:
        role["plan"], role["key"] = "us-state-2024", FIPS_BY_ABBR.get(st)
    p["roles"].append(role)
    p["states"].add(FIPS_BY_ABBR.get(st))
    if r["term_start"] >= max([x.get("from") or "" for x in p["roles"]]):
        p["party"] = pc
    if r["photo_license_status"] == "public domain" and r["photo_url"].startswith("https://"):
        p["thumb"] = {"url": r["photo_url"].replace("/original/", "/225x275/"), "license": "pd",
                      "attribution": r["photo_source"], "source_url": r["photo_url"]}
    if b in LEG_URL:
        p["website"] = LEG_URL[b]
    add_src(p, "terms")

# udx.008 FIX-003: 25 rows of congress_candidates_source.csv hold 2-3 FEC candidate ids in one fec_id cell
# ("H2RI01202, H4RI01141"), which made person ids like "fec:H2RI01202, H4RI01141". The export splits the cell
# (the CSV is not edited): every id becomes its own fec identifier on the person (fec, fec_2, fec_3), and the role
# keeps all of them (fec_ids). Person id: bioguide when known; else the first id in the cell that is already a
# single-id candidate in another row (an id match stated by the source row itself, not a name match); else the first id.
def split_fec(cell):
    return [x for x in re.split(r"[\s,;/]+", cell or "") if x]


CAND_ROWS = list(csv.DictReader(open(PEOPLE / "congress_candidates_source.csv"))) if _people_files_ok else []
SINGLE_FEC = {split_fec(r["fec_id"])[0] for r in CAND_ROWS if len(split_fec(r["fec_id"])) == 1 and not r["bioguide_id"]}
FIX3 = collections.Counter()


# udx.013 (UDX-005): a person's FEC identifiers come only from that person's own source rows. `fec` is the first id of
# the first own row; extra ids (fec_2, fec_3) come ONLY from the person's own split multi-ID cell (FIX-003). An "own" row
# is one whose bioguide join the source states by id (bioguide_match_method fec_id) or one with no bioguide join at all
# (the person is keyed by that row's own id). A row joined by name_state never adds an extra id; its id becomes `fec` only
# when the person has no own row and no other person's own row carries that id. (udx.008 gathered every id from every
# joined row, so name_state rows put other candidates' ids on four member profiles.) The candidacy role keeps the row's
# id as source data (fec_id), plus fec_match "name_state" when the join was by name.
def own_row(r):
    return r["bioguide_match_method"] != "name_state"


OWN_FEC = collections.defaultdict(set)  # fec id -> person ids whose own rows carry it
FEC_PID = []
for r in CAND_ROWS:
    fids = split_fec(r["fec_id"])
    if r["bioguide_id"]:
        pid = f"bioguide:{r['bioguide_id']}"
    elif len(fids) > 1:
        pid = "fec:" + next((x for x in fids if x in SINGLE_FEC), fids[0])
    else:
        pid = f"fec:{r['fec_id']}"
    FEC_PID.append(pid)
    if own_row(r):
        for x in fids:
            OWN_FEC[x].add(pid)


def add_fec_ids(p, ids):
    have = [v for k, v in sorted(p["ids"].items(), key=lambda kv: (len(kv[0]), kv[0])) if k == "fec" or k.startswith("fec_")]
    for x in ids:
        if x not in have:
            have.append(x)
            p["ids"]["fec" if len(have) == 1 else f"fec_{len(have)}"] = x


NAME_STATE_FALLBACK = []
for r, pid in zip(CAND_ROWS, FEC_PID):
    fids = split_fec(r["fec_id"])
    if len(fids) > 1:
        FIX3["rows"] += 1
        FIX3["ids"] += len(fids)
        if not r["bioguide_id"]:
            FIX3["joined_existing" if any(x in SINGLE_FEC for x in fids) else "new_person"] += 1
    p = person(pid, r["name"])
    if fids and own_row(r):
        has_fec = "fec" in p["ids"]
        if len(fids) > 1:
            add_fec_ids(p, fids)          # own split cell: every id (fec, fec_2, fec_3)
        elif not has_fec:
            add_fec_ids(p, fids)          # own single-id row: only as the primary id
        else:
            FIX3["own_single_not_added"] += 1
    elif fids:
        NAME_STATE_FALLBACK.append((pid, fids))
    if r["bioguide_id"]:
        p["ids"]["bioguide"] = r["bioguide_id"]
    y = int(r["year"])
    plan = CYCLE_PLAN[y]
    pc = PARTY.get(r["party"].split("/")[0])
    role = {"role": "candidacy", "office": "us_house", "state": r["state"], "district": r["district"], "cycle": y,
            "party": pc, "party_raw": r["party"], "fec_id": fids[0] if len(fids) == 1 else None, "fec_ids": fids if len(fids) > 1 else None,
            "plan": plan, "key": house_area(plan, dist_key(r["state"], r["district"]))}
    if not own_row(r):
        role["fec_match"] = "name_state"
    p["roles"].append(role)
    p["states"].add(FIPS_BY_ABBR.get(r["state"]))
    if not p["party"]:
        p["party"] = pc
    add_src(p, "house_cands")

for pid, fids in NAME_STATE_FALLBACK:
    p = persons[pid]
    if "fec" in p["ids"]:
        FIX3["name_state_dropped"] += 1
    elif any(OWN_FEC.get(fids[0], set()) - {pid}):
        FIX3["name_state_conflict"] += 1
    else:
        p["ids"]["fec"] = fids[0]
        FIX3["name_state_primary"] += 1

_senate_rows = csv.DictReader(open(R2S / "senate_photos_manifest.csv")) if _people_files_ok else []
for r in _senate_rows:
    if r["role"] not in ("candidate", "both"):
        continue
    pid = f"bioguide:{r['bioguide_id']}" if r["bioguide_id"] else f"cand:{r['candidate_id']}"
    p = person(pid, r["name"])
    if r["bioguide_id"]:
        p["ids"]["bioguide"] = r["bioguide_id"]
    pc = PARTY.get(r["party"])
    for y in [x for x in re.split(r"[;, ]+", r["election_years"]) if x.isdigit()]:
        p["roles"].append({"role": "candidacy", "office": "us_senate", "state": r["state"], "district": None, "cycle": int(y),
                           "party": pc, "special": r["special"] == "yes", "plan": "us-state-2024", "key": FIPS_BY_ABBR.get(r["state"])})
    p["states"].add(FIPS_BY_ABBR.get(r["state"]))
    if not p["party"]:
        p["party"] = pc
    lic = (r["license"] or "").lower()
    if not p["thumb"] and r["photo_source_url"].startswith("https://") and (lic.startswith("public domain") or lic.startswith("cc by")):
        p["thumb"] = {"url": r["photo_source_url"], "license": "pd" if lic.startswith("public domain") else r["license"].split(" http")[0],
                      "attribution": r["credit_line"], "source_url": r["photo_page_url"] or r["photo_source_url"]}
    add_src(p, "senate_cands")

# person <-> county overlap (≈, from 0.01 deg House lines vs county LOD2) for the County filter
if GEO_SHAPES.get("us-county-2024"):
    from shapely.geometry import shape
    from shapely import STRtree
    county_geoms = {k: shape(g) for k, g in GEO_SHAPES["us-county-2024"].items()}
    ckeys = list(county_geoms)
    tree = STRtree([county_geoms[k] for k in ckeys])
    overlap_cache = {}
else:
    county_geoms = {}


def counties_for(plan, key):
    if not county_geoms:
        return set()
    if (plan, key) in overlap_cache:
        return overlap_cache[(plan, key)]
    out = set()
    g = cd_shapes.get(plan, {}).get(key)
    if g is not None:
        dg = shape(g)
        if not dg.is_valid:
            dg = dg.buffer(0)
        for i in tree.query(dg):
            cg = county_geoms[ckeys[i]]
            try:
                inter = dg.intersection(cg).area
            except Exception:
                continue
            if cg.area > 0 and inter / cg.area > 0.01:
                out.add(ckeys[i])
    overlap_cache[(plan, key)] = out
    return out


people_listing = []
people_county = collections.defaultdict(lambda: collections.defaultdict(set))
OFFICE = {"us_house": "U.S. House", "us_senate": "U.S. Senate"}
def surname_key(name):
    w = [x for x in name.replace(",", " ").split() if x.lower().rstrip(".") not in ("jr", "sr", "ii", "iii", "iv", "v")]
    return (w[-1] if w else name).lower() + " " + name.lower()


for pid, p in sorted(persons.items(), key=lambda kv: surname_key(kv[1]["name"])):
    p["roles"].sort(key=lambda r: (r.get("cycle") or int((r.get("from") or "0")[:4])), reverse=True)
    states = sorted(s for s in p["states"] if s)
    areas, seen = [], set()
    cnty = set()
    for r in p["roles"]:
        if r.get("key") and (r["plan"], r["key"]) not in seen:
            seen.add((r["plan"], r["key"]))
            label = (f"{r['state']}-{r['district']}" if r["office"] == "us_house" else STATES.get(r["key"], {}).get("name", r["state"]))
            areas.append({"plan": r["plan"], "key": r["key"], "role": "seat_district", "name": label, "shape": shape_file(r["plan"], r["key"]),
                          "approx": bool(r.get("approx_plan"))})
        if r["office"] == "us_house" and r.get("key"):
            cnty |= counties_for(r["plan"], r["key"])
    latest = p["roles"][0] if p["roles"] else None
    summary = ""
    if latest:
        where = f"{latest['state']}-{latest['district']}" if latest["office"] == "us_house" else latest["state"]
        yr = latest.get("cycle") or (latest.get("from") or "")[:4]
        summary = f"{OFFICE[latest['office']]} {where} · {'Candidate' if latest['role']=='candidacy' else ('Member' if latest.get('current') else 'Former member')} {yr}"
    has_term = any(r["role"] == "office_term" for r in p["roles"])
    has_cand = any(r["role"] == "candidacy" for r in p["roles"])
    rec = {"id": pid, "type": "person", "name": p["name"], "party": p["party"], "party_label": PARTY_LABEL.get(p["party"]),
           "website": p["website"], "thumb": p["thumb"], "ids": p["ids"], "roles": p["roles"], "sources": p["sources"],
           "orgs": [{"id": o, "name": n, "in_snapshot": o in SUBSET_IDS} for o, n in
                    ([("us-house", "United States House of Representatives")] if any(r["office"] == "us_house" for r in p["roles"]) else []) +
                    ([("us-senate", "United States Senate")] if any(r["office"] == "us_senate" for r in p["roles"]) else [])],
           "map": {"areas": areas, "points": [], "n_points": 0, "bbox": None}}
    profiles[pid] = rec
    idx = len(people_listing)
    people_listing.append({"i": pid, "n": p["name"], "pa": p["party"], "s": states, "th": p["thumb"]["url"] if p["thumb"] else None,
                           "r": summary, "m": 1 if has_term else 0, "cd": 1 if has_cand else 0,
                           "o": sorted({r["office"] for r in p["roles"]})})
    for c in cnty:
        people_county[c[:2]][c].add(idx)
print("people", len(people_listing), f"{time.time()-t0:.1f}s", "FIX-003", dict(FIX3))

# Ultrevote top-2 directory shard. A full export refreshes public/candidates.json
# from the committed crosswalk. It does not read Neon and it copies no images.
import importlib.util as _uv_util
_uv_path = Path(__file__).with_name("build_candidates.py")
_uv_spec = _uv_util.spec_from_file_location("build_candidates", _uv_path)
_uv_mod = _uv_util.module_from_spec(_uv_spec)
_uv_spec.loader.exec_module(_uv_mod)
_uv_mod.build()

# ensure org ids referenced by people exist (us-house / us-senate)
for oid in ("us-house", "us-senate"):
    if oid not in profiles:
        print("WARN missing", oid)

# ---------------------------------------------------------------- districts (udx.002; ids from Geo's index)
# udx.005: every House district plan is versioned explicitly: cd118:{statefp}{dd} and cd119:{statefp}{dd}.
# Geo's index uses cd:{geoid} for BOTH layers (id collision), so Geo's id is kept only as geo_id. The bare
# cd:{statefp}{dd} is an alias that resolves to cd119 (manifest "id_aliases"; search, URLs and links accept it).
ID_ALIASES = {"cd:": "cd119:"}
DIST_LAYERS = [  # plan, Dex id prefix, kind, layer dir
    ("us-cd-119", "cd119:", "us_house_district", "cd/cd119"),
    ("us-cd-118", "cd118:", "us_house_district", "cd/cd118"),
    ("us-sldu-2024", "sldu:", "state_senate_district", "sldu/tiger2024"),
    ("us-sldl-2024", "sldl:", "state_house_district", "sldl/tiger2024"),
    ("nh-floterial-2024", "floterial:", "floterial_district", "sldl_floterial/nh2024"),
]
DIST_KIND_LABEL = {"us_house_district": "U.S. House district", "state_senate_district": "State legislative district (upper)",
                   "state_house_district": "State legislative district (lower)", "floterial_district": "Floterial district (NH House)"}
KIND_LABEL_EXTRA = {"government/" + k: v for k, v in DIST_KIND_LABEL.items()}
SEAT_PEOPLE = collections.defaultdict(list)  # (plan, key) -> people
for pid, p in persons.items():
    seen = set()
    for r in p["roles"]:
        if r["office"] == "us_house" and r.get("key") and (r["plan"], r["key"], r["role"]) not in seen:
            seen.add((r["plan"], r["key"], r["role"]))
            yrs = sorted({str(x.get("cycle") or (x.get("from") or "")[:4]) for x in p["roles"] if x.get("plan") == r["plan"] and x.get("key") == r["key"] and x["role"] == r["role"]})
            SEAT_PEOPLE[(r["plan"], r["key"])].append({"id": pid, "name": p["name"], "party": p["party"],
                                                        "rel": ("Member " if r["role"] == "office_term" else "Candidate ") + ", ".join(y for y in yrs if y),
                                                        "in_snapshot": True})


def layer_sources(d, st):
    try:
        man = json.load(open(GEO / d / "MANIFEST.json"))
    except Exception:
        return []
    out = []
    for s in man.get("sources", []):
        u = s.get("url") or ""
        if f"_{st}_" in u or (st == "33" and "floterial" in d):
            out.append({"id": None, "name": s.get("name") or s.get("title") or u.rsplit("/", 1)[-1], "url": u})
    return out[:4]


DIST_IDS = {}
n_dist = collections.Counter()
for plan, pre, kind, d in DIST_LAYERS:
    for key, r in sorted(GEO_INDEX[plan].items()):
        if key not in GEO_SHAPES[plan]:
            continue
        pr = r.get("props", {})
        st = (r.get("parent_id") or "state:")[6:8] or pr.get("statefp") or ""
        usps = r.get("state_usps") or ABBR.get(st, "")
        if plan.startswith("us-cd"):
            dd = key[2:]
            nm = f"{usps} at-large" if dd == "00" else (f"{usps} delegate district" if dd == "98" else f"{usps}-{dd}")
            nm += f" ({'119th' if plan == 'us-cd-119' else '118th'} Congress)"
        else:
            nm = f"{usps} {r['name']}"
        did = pre + key
        DIST_IDS[(plan, key)] = did
        rel = []
        if plan == "nh-floterial-2024":
            for b in (r.get("base_ids") or "").split():
                bk = b.split(":", 1)[1]
                rel.append({"rel": "base_district", "dir": "down", "id": b, "name": f"NH {GEO_INDEX['us-sldl-2024'].get(bk, {}).get('name', b)}", "in_snapshot": True})
        desc = "; ".join(x for x in [pr.get("plan"), f"Election year {pr['election_year']}" if pr.get("election_year") else None,
                                      f"{r['seats']} seat(s)" if r.get("seats") else None, pr.get("vintage")] if x)
        area = {"plan": plan, "key": key, "role": "primary", "name": r.get("label") or r["name"], "shape": shape_file(plan, key), "bbox": r.get("bbox")}
        ppl = SEAT_PEOPLE.get((plan, key), [])
        rec = {"id": did, "type": "org", "kind": kind, "kind_label": DIST_KIND_LABEL[kind] + (" · 118th Congress" if plan == "us-cd-118" else (" · 119th Congress" if plan == "us-cd-119" else "")),
               "family": "government", "name": nm, "name_local": None, "country": "us", "country_name": "United States", "admin1": f"us-{usps.lower()}",
               "place": STATES.get(st, {}).get("name", ""), "website": None, "website_unverified": None, "description": desc or None, "thumb": None,
               "parent": {"id": f"state:{st}", "name": STATES.get(st, {}).get("name", st), "in_snapshot": f"state:{st}" in SUBSET_IDS},
               "relations": rel, "n_relations": len(rel), "aliases": [], "topics": ["government", f"government/{kind}"],
               "ids": ({"geoid": r["geoid"]} if r.get("geoid") else {}) | ({"alias": "cd:" + key} if plan == "us-cd-119" else {}), "geo_id": r["id"], "valid_from": None, "valid_to": None,
               "sources": [{"id": None, "name": f"Geo layer {r.get('boundary_set') or plan} (Census TIGER/Line)", "url": None}] + layer_sources(d, st),
               "people": ppl,
               "map": {"bbox": r.get("bbox"), "n_points": 0, "areas": [area], "points": []}}
        profiles[did] = rec
        listing.append({"i": did, "n": nm, "k": kind, "f": "government", "c": "us", "s": [st], "t": [], "th": None, "p": rec["place"], "np": 0, "na": 1, "al": []})
        n_dist[kind] += 1
# floterial base districts: back-links
for (plan, key), did in DIST_IDS.items():
    if plan == "nh-floterial-2024":
        for rr in profiles[did]["relations"]:
            if rr["id"] in profiles:
                profiles[rr["id"]]["relations"].append({"rel": "floterial_district", "dir": "up", "id": did, "name": profiles[did]["name"], "in_snapshot": True})
                profiles[rr["id"]]["n_relations"] += 1
            else:
                GEO_ISSUES.append(f"floterial {did}: base {rr['id']} not in sldl layer")
for pid, p in persons.items():
    for r in p["roles"]:
        if r.get("key") and (r["plan"], r["key"]) in DIST_IDS:
            r["dist_id"] = DIST_IDS[(r["plan"], r["key"])]
print("districts", dict(n_dist), f"{time.time()-t0:.1f}s")

# ---------------------------------------------------------------- export-layer fixes (see FIXES.md)
# udx.004 FIX-001: Philadelphia County (GEOID 42101). The Oct 20 dump stores 42101 only as the city of
# Philadelphia (muni:place:4260000, area role consolidated_city_county), so PA had 66 counties. The city and
# county are coterminous (consolidated 1854). The source rows are left untouched; the export adds a separate
# county entity keyed by the Census county GEOID and links the two. Only facts from local sources are used:
# name/geoid/shape from Geo's county layer (TIGER/Line 2024), parent state from Dex. No invented identifiers.
def fix_philadelphia_county():
    cid, city_id, key = "county:42101", "muni:place:4260000", "42101"
    if cid in profiles:
        print("FIX-001 skipped: county:42101 already in source")
        return
    r = GEO_INDEX["us-county-2024"].get(key)
    city = profiles.get(city_id)
    if not r or key not in GEO_SHAPES["us-county-2024"]:
        GEO_ISSUES.append("FIX-001: Geo county layer has no 42101")
        return
    rel = [{"rel": "coextensive_with", "dir": "side", "id": city_id, "name": city["name"] if city else "Philadelphia city", "in_snapshot": bool(city)}]
    rec = {"id": cid, "type": "org", "kind": "county", "kind_label": "County", "family": "government", "name": r.get("label") or "Philadelphia County",
           "name_local": None, "country": "us", "country_name": "United States", "admin1": "us-pa", "place": STATES["42"]["name"],
           "website": None, "website_unverified": None,
           "description": "Coterminous with the City of Philadelphia (consolidated city-county). Added in the Ultredex export layer (FIX-001); the source dump stores 42101 only as the city.",
           "thumb": None, "parent": {"id": "state:42", "name": STATES["42"]["name"], "in_snapshot": "state:42" in SUBSET_IDS},
           "relations": rel, "n_relations": len(rel), "aliases": [], "topics": ["government", "government/county"],
           "ids": {"geoid": key}, "valid_from": None, "valid_to": None, "export_fix": "FIX-001",
           "sources": [{"id": None, "name": f"Geo layer {r.get('boundary_set') or 'tiger-2024-counties'} (Census TIGER/Line 2024)", "url": None}] + layer_sources("counties/tiger2024", "42"),
           "map": {"bbox": r.get("bbox"), "n_points": 0, "points": [],
                   "areas": [{"plan": "us-county-2024", "key": key, "role": "primary", "name": r.get("label"), "shape": shape_file("us-county-2024", key), "bbox": r.get("bbox")}]}}
    profiles[cid] = rec
    SUBSET_IDS.add(cid)
    idx = len(listing)
    listing.append({"i": cid, "n": rec["name"], "k": "county", "f": "government", "c": "us", "s": ["42"], "t": [], "th": None, "p": rec["place"], "np": 0, "na": 1, "al": []})
    county_members["42"][key].add(idx)
    if city:
        city["relations"].insert(0, {"rel": "coextensive_with", "dir": "side", "id": cid, "name": rec["name"], "in_snapshot": True})
        city["n_relations"] += 1
    print("FIX-001 added county:42101")


fix_philadelphia_county()

# udx.006 FIX-004: Connecticut planning regions. Since the 2022 TIGER vintage the Census county-equivalents in CT
# are the 9 planning regions (county:091x0, Geo's 2024 county layer, with outlines). The dump also keeps the 8 old
# counties (county:09001-09015, plan us-county-2020, no geometry anywhere locally). The export marks the regions
# as current and the old counties as historic, and links them through the official Census crosswalk
# (tools/data/ct_cou_to_cousub_crosswalk.csv, from www2.census.gov/geo/docs/reference/ct_change/): every town
# (county subdivision) is listed with its old county and its planning region, so towns nest in both. The land
# share is computed (≈) by summing TIGER 2024 town ALAND (Geo cousub index) per old-county x region pair.
CT_XWALK_URL = "https://www2.census.gov/geo/docs/reference/ct_change/ct_cou_to_cousub_crosswalk.xlsx"
def fix_ct_planning_regions():
    rows = list(csv.reader(open(APP / "tools" / "data" / "ct_cou_to_cousub_crosswalk.csv")))[1:]
    aland = {}
    for r in geo_csv(GEO / "cousub" / "tiger2024" / "cousub_2024_index.csv"):
        if r["statefp"] == "09":
            aland[r["geoid"]] = int(r["aland"] or 0)
    pair = collections.defaultdict(lambda: {"towns": [], "aland": 0})
    for r in rows:
        if not r or r[0] != "09":
            continue
        old, new, town = "09" + r[1], "09" + r[3], r[8]
        pr = pair[(old, new)]
        pr["towns"].append(town)
        pr["aland"] += aland.get("09" + r[3] + r[5], 0)
    old_tot = collections.Counter(); new_tot = collections.Counter()
    for (o, n), v in pair.items():
        old_tot[o] += v["aland"]; new_tot[n] += v["aland"]
    src = {"id": None, "name": "U.S. Census Bureau, Connecticut county to county subdivision crosswalk (planning regions)", "url": CT_XWALK_URL}
    pct = lambda a, b: f"≈{round(100 * a / b)}%" if b else "≈?"
    li = {r["i"]: r for r in listing}
    n_old = n_new = 0
    for (o, n), v in sorted(pair.items()):
        oid, nid = f"county:{o}", f"county:{n}"
        if oid not in profiles or nid not in profiles:
            GEO_ISSUES.append(f"FIX-004: {oid} or {nid} missing from Dex")
            continue
        nt = len(v["towns"])
        profiles[nid]["relations"].append({"rel": "overlaps_historic_county", "dir": "side", "id": oid, "in_snapshot": True,
            "name": f"{profiles[oid]['name']} (historic) · {nt} town{'s' if nt > 1 else ''}, {pct(v['aland'], new_tot[n])} of this region's land"})
        profiles[oid]["relations"].append({"rel": "overlaps_planning_region", "dir": "side", "id": nid, "in_snapshot": True,
            "name": f"{profiles[nid]['name']} · {nt} town{'s' if nt > 1 else ''}, {pct(v['aland'], old_tot[o])} of this county's land"})
    for o in sorted(old_tot):
        p = profiles.get(f"county:{o}")
        if not p:
            continue
        p["kind_label"] = "County (historic)"
        p["description"] = ("One of Connecticut's 8 historic counties. Census now uses the 9 planning regions as CT's county-equivalents "
                            "(TIGER 2022 and later), so this entry has no current outline. Overlaps: Census CT crosswalk; land shares ≈, "
                            "summed from TIGER 2024 town land area.")
        p["export_fix"] = "FIX-004"; p["historic"] = True
        p["sources"].append(src)
        p["n_relations"] = len(p["relations"])
        p["ids"].setdefault("geoid", o)
        # frame the overlapping regions on the map; no outline of its own
        bbs = [profiles[r["id"]]["map"]["bbox"] for r in p["relations"] if r["rel"] == "overlaps_planning_region" and profiles[r["id"]]["map"].get("bbox")]
        if bbs:
            p["map"]["bbox"] = [min(b[0] for b in bbs), min(b[1] for b in bbs), max(b[2] for b in bbs), max(b[3] for b in bbs)]
        for a in p["map"]["areas"]:
            a["shape"] = None
            a["role"] = "historic"
        if p["id"] in li:
            li[p["id"]]["x"] = "historic"
        n_old += 1
    for n in sorted(new_tot):
        p = profiles.get(f"county:{n}")
        if not p:
            continue
        p["kind_label"] = "Planning region (county-equivalent)"
        p["description"] = ("Connecticut planning region; Census county-equivalent since the 2022 TIGER vintage (replacing the 8 historic counties). "
                            "Overlaps: Census CT crosswalk; land shares ≈, summed from TIGER 2024 town land area.")
        p["export_fix"] = "FIX-004"
        p["sources"].append(src)
        p["n_relations"] = len(p["relations"])
        p["ids"].setdefault("geoid", n)
        if p["id"] in li:
            li[p["id"]]["x"] = "planning region"
        n_new += 1
    print(f"FIX-004 CT: {n_new} planning regions current, {n_old} historic counties, {len(pair)} overlaps")


fix_ct_planning_regions()

# udx.007 FIX-002: county-equivalents with no Dex entry. Geo's 2024 county layer (TIGER/Line 2024) has 3,235 units;
# 162 had no county:{GEOID} entry in the dump (PR municipios, VA independent cities, island areas, consolidated or
# independent cities stored only as a municipality, DC). The export adds them from TIGER names and GEOIDs (no other
# ids, no websites), with Geo's outline. If the dump already holds the county area on another entity (role
# consolidated_city_county or independent_city_county_equivalent), that entity is NOT duplicated: the new county
# entry links to it. The link type is computed from TIGER 2024 land area (place vs county ALAND, Geo indexes):
# within 1% -> coextensive_with; city larger (NYC boroughs) -> part_of; otherwise consolidated_with (≈ share shown).
def fix_missing_county_equivalents():
    cplan = "us-county-2024"
    missing = sorted(k for k in GEO_INDEX[cplan] if f"county:{k}" not in profiles and k in GEO_SHAPES[cplan])
    if not missing:
        return
    holders = collections.defaultdict(list)
    for r in q(f"""select u.unit_key k, o.entity_id id, o.name n, a.role from dex.org_area a join dex.org o using(nid)
                  join dex.geo_unit u using(unit_id) join dex.geo_plan p using(plan_id)
                  where p.slug='{cplan}' and u.unit_key in ({",".join("'" + k + "'" for k in missing)})"""):
        holders[r["k"]].append(r)
    place_aland = {}
    for r in geo_csv(GEO / "places" / "tiger2024" / "place_2024_index.csv"):
        place_aland[r["id"]] = int(r["aland"] or 0)
    state_aland = {r["geoid"]: int(r["aland"] or 0) for r in geo_csv(GEO / "states" / "tiger2024" / "states_2024_index.csv")}
    li = {r["i"]: r for r in listing}
    n_new, n_link = 0, collections.Counter()
    for k in missing:
        r = GEO_INDEX[cplan][k]
        st = k[:2]
        nm = r.get("label") or r["name"]
        cal = int(r.get("aland") or 0)
        kl = "County" if nm.endswith(" County") else ("Parish" if nm.endswith(" Parish") else "County-equivalent")
        cid = f"county:{k}"
        rels = []
        targets = list(holders.get(k, []))
        if not targets and st in state_aland and cal and abs(state_aland[st] - cal) <= 0.01 * cal:
            targets.append({"id": f"state:{st}", "n": STATES[st]["name"], "role": "same_land_area"})
        for h in targets:
            oal = state_aland.get(st) if h["id"].startswith("state:") else place_aland.get(h["id"])
            if h["role"] == "independent_city_county_equivalent" or (oal and cal and abs(oal - cal) <= 0.01 * cal):
                rel, back, note = "coextensive_with", "coextensive_with", ""
            elif oal and cal and oal > cal * 1.01:
                rel, back, note = "part_of", "county_equivalent", ""
            else:
                share = f" (city ≈{round(100 * oal / cal)}% of the county's land)" if oal and cal else ""
                rel, back, note = "consolidated_with", "consolidated_with", share
            n_link[rel] += 1
            tgt = profiles.get(h["id"])
            rels.append({"rel": rel, "dir": "up" if rel == "part_of" else "side", "id": h["id"], "name": (tgt["name"] if tgt else h["n"]) + note, "in_snapshot": bool(tgt)})
            if tgt:
                tgt["relations"].insert(0, {"rel": back, "dir": "down" if back == "county_equivalent" else "side", "id": cid, "name": nm + note, "in_snapshot": True})
                tgt["n_relations"] = len(tgt["relations"])
        desc = (f"{kl} (GEOID {k}) from Census TIGER/Line 2024 via Geo's county layer. Added in the Ultredex export layer (FIX-002); "
                "the source dump has no county entry for it" + ("; the area is held by " + ", ".join(h["n"] for h in holders[k]) + " (" + ", ".join(sorted({h["role"] for h in holders[k]})) + ")." if holders.get(k) else "."))
        rec = {"id": cid, "type": "org", "kind": "county", "kind_label": kl, "family": "government", "name": nm, "name_local": None,
               "country": "us", "country_name": "United States", "admin1": f"us-{ABBR.get(st, st).lower()}", "place": STATES.get(st, {}).get("name", ""),
               "website": None, "website_unverified": None, "description": desc, "thumb": None,
               "parent": {"id": f"state:{st}", "name": STATES.get(st, {}).get("name", st), "in_snapshot": f"state:{st}" in SUBSET_IDS},
               "relations": rels, "n_relations": len(rels), "aliases": [], "topics": ["government", "government/county"],
               "ids": {"geoid": k}, "valid_from": None, "valid_to": None, "export_fix": "FIX-002",
               "sources": [{"id": None, "name": f"Geo layer {r.get('boundary_set') or 'tiger-2024-counties'} (Census TIGER/Line 2024)", "url": None}] + layer_sources("counties/tiger2024", st),
               "map": {"bbox": r.get("bbox"), "n_points": 0, "points": [],
                       "areas": [{"plan": cplan, "key": k, "role": "primary", "name": nm, "shape": shape_file(cplan, k), "bbox": r.get("bbox")}]}}
        profiles[cid] = rec
        SUBSET_IDS.add(cid)
        idx = len(listing)
        listing.append({"i": cid, "n": nm, "k": "county", "f": "government", "c": "us", "s": [st], "t": [], "th": None, "p": rec["place"], "np": 0, "na": 1, "al": []})
        county_members[st][k].add(idx)
        n_new += 1
    print(f"FIX-002 added {n_new} county-equivalents; links {dict(n_link)}")


fix_missing_county_equivalents()

# ---------------------------------------------------------------- udx.009: national places + county subdivisions (Geo layer 4)
# * Existing Dex muni entries map onto Geo ids: muni:place:{GEOID} is the same id in Dex and Geo; the Dex township id
#   town:cousub:{GEOID} maps to Geo's muni:cousub:{GEOID} (kept as the Dex id; Geo's id becomes geo_id plus an alias).
# * Governments: Census functional status (FUNCSTAT) A, B, C or G. Every other unit is not a government (S statistical,
#   e.g. CDPs and CCDs; F fictitious; I inactive; N nonfunctioning) and is listed under "Census areas (not governments)".
# * A non-government cousub that Geo marks coextensive_place (e.g. a PA borough's or NH/VA city's cousub, FUNCSTAT F)
#   is the same unit as that place: it gets no entry of its own; its id resolves to the place.
# * Places and cousubs not in the base snapshot are written per state (muni/<st>.json.gz) and loaded only when that
#   state is selected or one of its ids is opened. The base snapshot keeps only the PA detail-state Dex entries.
GOV_FS = {"A", "B", "C", "G"}
FS_LABEL = {"A": "active government", "B": "partially consolidated government", "C": "consolidated government",
            "G": "subordinate government", "E": "special-purpose government", "F": "fictitious entity", "I": "inactive",
            "N": "nonfunctioning", "S": "statistical"}
FS_WORD = {"S": "statistical", "F": "fictitious", "I": "inactive", "N": "nonfunctioning", "E": "special-purpose"}
L4_KIND = {("us-place-2024", True): ("municipality", "government"), ("us-cousub-2024", True): ("township", "government"),
           ("us-place-2024", False): ("census_place", "census"), ("us-cousub-2024", False): ("census_cousub", "census")}
L4_KIND_LABEL = {"census/census_place": "Census place, not a government (CDP etc.)",
                 "census/census_cousub": "County subdivision, not a government (CCD etc.)"}
TIGER_URL = {"us-place-2024": "https://www2.census.gov/geo/tiger/TIGER2024/PLACE/tl_2024_{st}_place.zip",
             "us-cousub-2024": "https://www2.census.gov/geo/tiger/TIGER2024/COUSUB/tl_2024_{st}_cousub.zip"}
DEX_MUNI = {r["entity_id"]: r["name"] for r in q("select entity_id, name from dex.org where country='us' and (entity_id like 'muni:place:%' or entity_id like 'town:cousub:%')")}
LISTING_BY_ID = {r["i"]: r for r in listing}


def l4_status(r):
    fs = r["funcstat"]
    word = "government" if fs in GOV_FS else FS_WORD.get(fs, "not a government")
    return fs in GOV_FS, word


def l4_counties(plan, r):
    if plan == "us-place-2024":
        return [c.split(":")[1] for c in (r["county_ids"] or "").split() if c.startswith("county:")]
    return [r["parent_id"].split(":")[1]] if r["parent_id"].startswith("county:") else []


lazy = collections.defaultdict(lambda: {"rows": [], "alias": {}})
L4_STATS = collections.Counter()
folded = collections.defaultdict(list)  # place id -> [cousub label]
L4_IDS = set()
for plan in ("us-cousub-2024", "us-place-2024"):  # cousubs first, so folded ones are known when places are written
    for geoid, r in L4_INDEX[plan].items():
        st = r["statefp"]
        gid = L4[plan][2] + geoid
        gov, word = l4_status(r)
        dex_id = gid if plan == "us-place-2024" else "town:cousub:" + geoid
        cty = l4_counties(plan, r)
        census = {"funcstat": r["funcstat"], "funcstat_label": FS_LABEL.get(r["funcstat"], r["funcstat"]), "government": gov,
                  "classfp": r["classfp"], "lsad": r["lsad"], "geo_kind": r["kind"]}
        if dex_id in profiles:  # base Dex entry (PA detail state): map onto Geo, show the status
            rec = profiles[dex_id]
            rec["geo_id"] = gid
            rec["census"] = census
            if dex_id != gid:
                lazy[st]["alias"][gid] = dex_id
                rec["ids"].setdefault("geo", gid)
            LISTING_BY_ID[dex_id]["x"] = word
            L4_STATS[f"{plan}: mapped base Dex entry"] += 1
            L4_IDS.add(gid)
            continue
        if plan == "us-cousub-2024" and dex_id not in DEX_MUNI and not gov and r["coextensive_place"]:
            lazy[st]["alias"][gid] = r["coextensive_place"]
            folded[r["coextensive_place"]].append(f"{r['namelsad']} (GEOID {geoid})")
            L4_STATS[f"{plan}: folded into coextensive place"] += 1
            L4_IDS.add(gid)
            continue
        in_dex = dex_id in DEX_MUNI
        rid = dex_id if in_dex else gid
        if rid != gid:
            lazy[st]["alias"][gid] = rid
        k, f = L4_KIND[(plan, gov)]
        cname = COUNTIES.get(cty[0], {}).get("name") if cty else None
        row = {"i": rid, "n": r["namelsad"], "k": k, "f": f, "c": "us", "s": [st], "t": [], "th": None,
               "p": ", ".join(x for x in [cname, STATES.get(st, {}).get("abbr")] if x), "np": 0, "na": 1,
               "al": [DEX_MUNI[rid]] if in_dex and DEX_MUNI[rid] != r["namelsad"] else [], "x": word, "lz": st,
               "cty": cty, "g": geoid, "pl": plan, "fs": r["funcstat"], "cf": r["classfp"], "b": r["bbox"]}
        if in_dex:
            row["dx"] = 1
        if plan == "us-cousub-2024" and r["coextensive_place"]:
            row["co"] = r["coextensive_place"]
        if folded.get(rid):
            row["cs"] = folded[rid]
        lazy[st]["rows"].append(row)
        L4_IDS.add(gid)
        L4_IDS.add(rid)
        L4_STATS[f"{plan}: lazy {'government' if gov else 'non-government'}{' (Dex entity)' if in_dex else ''}"] += 1
# base PA places: note the folded cousubs on the profile
for pid, labels in folded.items():
    if pid in profiles:
        profiles[pid]["census_cousubs"] = labels
# Dex muni entities that Geo's 2024 layers do not have (kept as they are, reported)
l4_geo_ids = {L4[pl][2] + g for pl in L4_INDEX for g in L4_INDEX[pl]}
dex_not_geo = [i for i in DEX_MUNI if ("muni:cousub:" + i.split(":")[2] if i.startswith("town:") else i) not in l4_geo_ids]
L4_STATS["Dex muni entities with no Geo 2024 unit"] = len(dex_not_geo)
L4_STATS["Dex muni entities (national, DB)"] = len(DEX_MUNI)
LAZY_FILES = {}
for st_ in sorted(lazy):
    LAZY_FILES[st_] = write_gz(f"muni/{st_}.json", {"st": st_, "rows": lazy[st_]["rows"], "alias": lazy[st_]["alias"]})
# links into lazy entries are now openable
lazy_targets = L4_IDS | {a for v in lazy.values() for a in v["alias"].values()}
n_flip = 0
for rec in profiles.values():
    for r in rec.get("relations") or []:
        if not r.get("in_snapshot") and r.get("id") in lazy_targets:
            r["in_snapshot"] = True
            n_flip += 1
    par = rec.get("parent")
    if par and not par.get("in_snapshot") and par.get("id") in lazy_targets:
        par["in_snapshot"] = True
        n_flip += 1
print("udx.009 layer 4", dict(L4_STATS), "lazy states", len(LAZY_FILES), "rows", sum(len(v["rows"]) for v in lazy.values()),
      "links now openable", n_flip, "dex-not-geo sample", dex_not_geo[:5])

# ---------------------------------------------------------------- udx.018: Canada (Geo canada/, read from its MANIFESTs)
# Provinces/territories subdiv:ca-xx, census divisions ca-cd:{CDUID}, census subdivisions ca-csd:{CSDUID} (Statistics
# Canada 2021 Census cartographic boundary files) and federal electoral districts ca-fed2023:{FEDNUM} (Elections Canada,
# 2023 Representation Order). Their GeoJSON is large (Nunavut alone is 2.8 MB gzipped at s002), so the app draws every
# Canadian outline from Geo's PMTiles (HTTP Range, only the tiles in view) and never downloads a shape file:
#   * ca/geo-index.json: names, ids and bboxes of the 13 PTs, 293 CDs and 343 FEDs for the Geo search (fetched on demand)
#   * ca/<pt>.json.gz: one lazy file per PT with its Dex-style rows (PT, CDs, CSDs, FEDs), like muni/<st>.json.gz
#   * PMTiles copied as published: pt, cd, fed (national, z0-10) and csd by PT (z12; Nunavut z11)
# Type labels (CD and CSD type codes) come from Statistics Canada's 2021 Census Dictionary tables 1.4 and 1.5
# (data-ref/statcan_geo_types_2021.json). Bboxes are Geo's index bboxes; no Canadian unit crosses 180 deg.
CA_DIR = GEO / "canada"
CA_LAYERS = {  # plan -> (dir, stem, id prefix, kind)
    "ca-pt-2021": ("pt/2021cbf", "ca_pt_2021cbf", "subdiv:ca-", "province_territory"),
    "ca-cd-2021": ("cd/2021cbf", "ca_cd_2021cbf", "ca-cd:", "census_division"),
    "ca-csd-2021": ("csd/2021cbf", "ca_csd_2021cbf", "ca-csd:", "census_subdivision"),
    "ca-fed-2023": ("fed/2023ro", "ca_fed_2023ro", "ca-fed2023:", "federal_electoral_district"),
}
CA_KIND_LABEL = {"canada/province_territory": "Province or territory (Canada)", "canada/census_division": "Census division (Canada)",
                 "canada/census_subdivision": "Census subdivision (Canada)", "canada/federal_electoral_district": "Federal electoral district (Canada, 2023)"}
CA_TYPES = json.load(open(APP / "data-ref" / "statcan_geo_types_2021.json", encoding="utf-8"))
CA_MAN, CA_IDX, CA_ISSUES = {}, {}, []
for plan, (d, stem, pre, kind) in CA_LAYERS.items():
    if not need(CA_DIR / d / "MANIFEST.json", "geo"):
        CA_MAN[plan] = {}
        CA_IDX[plan] = {}
        continue
    CA_MAN[plan] = json.load(open(CA_DIR / d / "MANIFEST.json", encoding="utf-8"))
    rows = list(geo_csv(CA_DIR / d / f"{stem}_index.csv"))
    pub = CA_MAN[plan]["published_count"]["count"]
    if len(rows) != pub:
        CA_ISSUES.append(f"{plan}: {len(rows)} index rows, MANIFEST published_count {pub}")
    bad = [r["id"] for r in rows if not r["id"].startswith(pre)]
    if bad:
        CA_ISSUES.append(f"{plan}: {len(bad)} ids without prefix {pre}: {bad[:3]}")
    for r in rows:
        r["bbox"] = idx_bbox(r)  # udx.024: RFC 7946 rows (west > east) made continuous
    CA_IDX[plan] = {r["id"]: r for r in rows}
CA_PT = {}      # "ca-on" -> pt row
CA_PRUID = {}   # "35" -> "ca-on"
for r in CA_IDX["ca-pt-2021"].values():
    k = r["id"][len("subdiv:"):]
    CA_PT[k] = r
    CA_PRUID[r["uid"]] = k
CA_PT_TYPE = lambda uid: "Territory" if int(uid) >= 60 else "Province"  # StatCan: 10 provinces (PRUID 10-59) + 3 territories (60-62)
def ca_pt_of(r):
    return "ca-" + r["pt_code"].split("-")[1].lower()
for plan in ("ca-cd-2021", "ca-csd-2021", "ca-fed-2023"):
    for r in CA_IDX[plan].values():
        par = r["parent_id"]
        ok = par in CA_IDX["ca-pt-2021"] if plan != "ca-csd-2021" else par in CA_IDX["ca-cd-2021"]
        if not ok:
            CA_ISSUES.append(f"{plan}: {r['id']} parent {par} not in the parent layer")
        if CA_PRUID.get(r["uid"][:2]) != ca_pt_of(r):
            CA_ISSUES.append(f"{plan}: {r['id']} uid prefix {r['uid'][:2]} does not match pt_code {r['pt_code']}")
def ca_src(plan):
    m = CA_MAN[plan]
    if not m:
        return []
    out = []
    for s in m["sources"]:
        url = s.get("download_page") or s.get("dataset_page") or s.get("url")
        out.append({"name": f'{s["publisher"]}: {s["product"]}', "url": url})
    return out
def ca_licence(plan):
    if not CA_MAN.get(plan):
        return []
    lic = CA_MAN[plan]["licence"]
    parts = [lic] if "attribution" in lic else list(lic.values())
    return [{"licence": x["licence"], "url": x["url"], "attribution": x["attribution"]} for x in parts]
ca_lazy = collections.defaultdict(list)
CA_STATS = collections.Counter()
def ca_row(plan, r, pt, extra):
    d, stem, pre, kind = CA_LAYERS[plan]
    fr = r.get("name_fr") or ""
    row = {"i": r["id"], "n": r["name"], "k": kind, "f": "canada", "c": "ca", "s": [pt], "t": [], "th": None, "p": "", "np": 0,
           "na": 1, "al": [fr] if fr and fr != r["name"] else [], "lz": pt, "cty": [], "g": r["uid"], "pl": plan, "b": r["bbox"]}
    if r.get("landarea_km2"):
        row["ar"] = round(float(r["landarea_km2"]), 1)
    if r.get("dguid"):
        row["dg"] = r["dguid"]
    row.update(extra)
    ca_lazy[pt].append(row)
    CA_STATS[plan] += 1
for k, r in CA_PT.items():
    ab = r["code"].split("-")[1]
    ca_row("ca-pt-2021", r, k, {"p": "Canada", "x": CA_PT_TYPE(r["uid"]), "al": sorted({x for x in (r["name_fr"], ab) if x and x != r["name"]}), "ab": ab})
for r in CA_IDX["ca-cd-2021"].values():
    pt = ca_pt_of(r)
    ca_row("ca-cd-2021", r, pt, {"p": CA_PT[pt]["name"], "x": CA_TYPES["cd"].get(r["cdtype"], r["cdtype"]), "ty": r["cdtype"], "cty": [r["id"]]})
for r in CA_IDX["ca-csd-2021"].values():
    pt = ca_pt_of(r)
    cd = CA_IDX["ca-cd-2021"].get(r["parent_id"])
    ca_row("ca-csd-2021", r, pt, {"p": ", ".join(x for x in [cd["name"] if cd else None, r["pt_code"].split("-")[1]] if x),
                                   "x": CA_TYPES["csd"].get(r["csdtype"], r["csdtype"]), "ty": r["csdtype"], "cty": [r["parent_id"]], "par": r["parent_id"]})
for r in CA_IDX["ca-fed-2023"].values():
    pt = ca_pt_of(r)
    ca_row("ca-fed-2023", r, pt, {"p": CA_PT[pt]["name"], "x": f'{r["rep_order"]} Representation Order'})
CA_FILES = {}
for pt in sorted(ca_lazy):
    LAZY_FILES[pt] = write_gz(f"ca/{pt}.json", {"st": pt, "rows": ca_lazy[pt], "alias": {}})
ca_geo_index = {
    "pt": [{"k": k, "n": r["name"], "a": r["code"].split("-")[1], "fr": r["name_fr"], "t": CA_PT_TYPE(r["uid"]), "u": r["uid"], "b": r["bbox"]}
           for k, r in sorted(CA_PT.items(), key=lambda kv: kv[1]["name"])],
    "cd": [{"k": r["id"], "n": r["name"], "s": ca_pt_of(r), "t": CA_TYPES["cd"].get(r["cdtype"], r["cdtype"]), "b": r["bbox"]} for r in CA_IDX["ca-cd-2021"].values()],
    "fed": [{"k": r["id"], "n": r["name"], "fr": r["name_fr"] if r["name_fr"] != r["name"] else "", "s": ca_pt_of(r), "b": r["bbox"]} for r in CA_IDX["ca-fed-2023"].values()],
}
CA_FILES["geo_index"] = write("ca/geo-index.json", ca_geo_index)
CA_TILES = {"pt": copy_hashed(CA_DIR / "pt/2021cbf/ca_pt_2021cbf.pmtiles", "tiles/ca/ca_pt_2021cbf.pmtiles"),
            "cd": copy_hashed(CA_DIR / "cd/2021cbf/ca_cd_2021cbf.pmtiles", "tiles/ca/ca_cd_2021cbf.pmtiles"),
            "fed": copy_hashed(CA_DIR / "fed/2023ro/ca_fed_2023ro.pmtiles", "tiles/ca/ca_fed_2023ro.pmtiles"),
            "csd": {}}
_csd_man = CA_MAN.get("ca-csd-2021") or {}
csd_mz = (_csd_man.get("note_pmtiles_maxzoom") or {}).get("maxzoom_by_file") or {}
CA_MAXZOOM = {"pt": 10, "cd": 10, "fed": 10, "csd": {}}
for pt in sorted(CA_PT):
    fn = f"by_pt/ca_csd_2021cbf_{pt[3:]}.pmtiles"
    CA_TILES["csd"][pt] = copy_hashed(CA_DIR / "csd/2021cbf" / fn, f"tiles/ca/{Path(fn).name}")
    CA_MAXZOOM["csd"][pt] = csd_mz[fn]
# Dex entities with country 'ca' (the snapshot's Dex subset is US kinds, so none of them is listed): reported, not mapped
CA_DEX = q("select split_part(entity_id, ':', 1) p, count(*)::int n, (array_agg(entity_id order by entity_id))[1:4] sample from dex.org where country='ca' group by 1 order by 2 desc")
CA_MANIFEST = {
    "pruid": CA_PRUID, "files": CA_FILES, "tiles": CA_TILES, "maxzoom": CA_MAXZOOM,
    "sources": {plan: ca_src(plan) for plan in CA_LAYERS}, "licence": {plan: ca_licence(plan) for plan in CA_LAYERS},
    "counts": {plan: len(CA_IDX[plan]) for plan in CA_LAYERS}, "issues": CA_ISSUES,
    "dex_orgs_country_ca": CA_DEX,
}
print("udx.018 canada", dict(CA_STATS), "lazy PT files", len(ca_lazy), "issues", CA_ISSUES, "dex country=ca", CA_DEX, f"{time.time()-t0:.1f}s")

# ---------------------------------------------------------------- udx.019: world countries (DoS LSIB / World Polygons 11.4)
# Geo's world/countries/lsib11_4: 247 entities, id country:{iso2}; country:us carries alias nation:us. Rows go into one
# lazy file (lazy_muni["world"], loaded on Geo focus or for a country id); shapes are Range reads from Geo's PMTiles.
t0 = time.time()
WORLD_DIR = GEO / "world" / "countries" / "lsib11_4"
_wman = WORLD_DIR / "MANIFEST.json"
_widx = WORLD_DIR / "world_countries_lsib11_4_index.json"
if need(_wman, "geo") and need(_widx, "geo"):
    WORLD_MAN = json.load(open(_wman, encoding="utf-8"))
    WORLD_IDX = json.load(open(_widx, encoding="utf-8"))
else:
    WORLD_MAN = {"published_count": {"count": 0}, "sources": [{}], "method": {"pmtiles": {"maxzoom": None}},
                 "licence": None, "policy_and_disputes": {"not_separate": None},
                 "verification": {"antimeridian": {"crossing_entities": None}},
                 "us_territories": {"decision": "", "set_at": None, "um_note": None}}
    WORLD_IDX = []
WORLD_ISSUES = []
if len(WORLD_IDX) != WORLD_MAN["published_count"]["count"]:
    WORLD_ISSUES.append(f"count {len(WORLD_IDX)} != published_count {WORLD_MAN['published_count']['count']}")
_ids = [r["id"] for r in WORLD_IDX]
if len(set(_ids)) != len(_ids): WORLD_ISSUES.append("duplicate ids")
for r in WORLD_IDX:
    if r["id"] != "country:" + r["iso2"].lower(): WORLD_ISSUES.append(f"{r['id']}: id != country:+iso2")
    for v in r.values():
        if isinstance(v, str) and demojibake(v) != v: WORLD_ISSUES.append(f"{r['id']}: mojibake in {v!r}")
WORLD_BY_ISO = {r["iso2"]: r for r in WORLD_IDX}
if WORLD_BY_ISO.get("US") and "nation:us" not in WORLD_BY_ISO["US"]["aliases"]: WORLD_ISSUES.append("country:us has no nation:us alias")
WORLD_PLAN = "world-lsib-11.4"
# udx.020: Geo's world index follows RFC 7946 (west > east for the 6 areas that cross 180). Leaflet needs west <= east,
# so those rows get a continuous bbox from their own s002 geometry (same widest-gap rule as the TIGER layers).
WORLD_BBOX = {}
_wx = [r for r in WORLD_IDX if r["bbox_west"] > r["bbox_east"] or geo_crosses(r["crosses_antimeridian"]) or r["bbox_east"] - r["bbox_west"] > 180]
if _wx:
    _need = {r["id"] for r in _wx}
    for f in geo_geojson(WORLD_DIR / "world_countries_lsib11_4_s002.geojson.gz")["features"]:
        fid = f["properties"].get("id")
        if fid not in _need: continue
        r = next(x for x in _wx if x["id"] == fid)
        w, e, shift = lon_interval(list(_lons(f["geometry"]["coordinates"])))
        geo_b = [r["bbox_west"], r["bbox_south"], r["bbox_east"], r["bbox_north"]]
        W, S_, E, N_ = geo_b
        if shift == 0 and e - w >= 359:      # really goes round the world (Antarctica): keep Geo's -180..180
            b = geo_b
        else:                                # Geo's own edge values, written continuously (east past 180 or west past -180)
            if W > E: E += 360
            if (W + E) / 2 > 180: W, E = W - 360, E - 360
            b = [r5(W), S_, r5(E), N_]
            if abs(b[0] - w) > 0.05 or abs(b[2] - e) > 0.05:
                WORLD_ISSUES.append(f"{fid}: bbox {geo_b} does not match its s002 geometry extent {[round(w, 5), round(e, 5)]}")
        if b != geo_b:
            WORLD_BBOX[r["iso2"]] = b
            note_bbox_fix(fid, geo_b, b, "date line: RFC 7946 west>east converted to a continuous bbox from the s002 geometry (widest-gap rule)",
                          "geo/world/countries/lsib11_4/world_countries_lsib11_4_s002.geojson.gz")
    if len(WORLD_BBOX) + sum(1 for r in _wx if r["iso2"] not in WORLD_BBOX) != len(_wx):
        WORLD_ISSUES.append("antimeridian rows not all matched to s002 features")
# udx.024 (UDX-015): fit box from the main landmass. Geo's bbox spans every part of a country (France reaches Clipperton
# in the Pacific, Chile Easter Island, Ecuador Galapagos), so the map fits to mostly ocean. For each country we take the
# parts of its s002 geometry linked to its largest part (gap <= max(250 km, 0.5 * sqrt(largest part area))), and if
# those parts hold >= 90% of its land area and their box is < 90% of the full box's area, the row gets "fb" (fit box).
# "b" stays Geo's full box (date-line fixed); the client fits with fb ?? b. The US is excluded (national view).
WORLD_FIT = {}
FIT_RULE = "main landmass: parts within max(250 km, 0.5*sqrt(area of largest part)) of the largest part; used if they hold >= 90% of land area and their box is < 90% of the full box"
def _world_fit_boxes():
    import numpy as np, shapely, math as _m
    from shapely.geometry import MultiPolygon
    for f in geo_geojson(WORLD_DIR / "world_countries_lsib11_4_s002.geojson.gz")["features"]:
        iso = (f["properties"].get("iso2") or "").upper(); fid = f["properties"].get("id")
        if iso == "US" or iso not in WORLD_BY_ISO: continue
        g = shape(f["geometry"])
        parts = list(g.geoms) if isinstance(g, MultiPolygon) else [g]
        if len(parts) < 2: continue
        w, e, shift = lon_interval(list(_lons(f["geometry"]["coordinates"])))
        cut = (w + 360) if shift < 0 else (e - 360)
        def unw(c):
            x = c[:, 0].copy()
            if shift < 0: x = np.where(x >= cut, x - 360, x)
            elif shift > 0: x = np.where(x <= cut, x + 360, x)
            return np.column_stack([x, c[:, 1]])
        Pu = shapely.transform(np.array(parts, dtype=object), unw)
        lon0 = (w + e) / 2
        proj = lambda c: np.column_stack([(c[:, 0] - lon0) * 111.32 * np.cos(np.radians(c[:, 1])), c[:, 1] * 110.57])
        Pk = shapely.transform(Pu, proj)
        A = shapely.area(Pk); tot = float(A.sum()); m = int(A.argmax())
        link = max(250.0, 0.5 * _m.sqrt(float(A[m])))
        Ps = shapely.simplify(Pk, 2.0)
        U = shapely.union_all(shapely.buffer(Ps, link / 2, quad_segs=2))
        comps = list(U.geoms) if hasattr(U, "geoms") else [U]
        rp = Ps[m].representative_point()
        comp = next(c for c in comps if c.contains(rp))
        keep = np.nonzero(shapely.intersects(Ps, comp))[0]
        if len(keep) == len(parts): continue
        share = float(A[keep].sum()) / tot
        bx = shapely.bounds(Pu[keep])
        fit = [r5(float(bx[:, 0].min())), r5(float(bx[:, 1].min())), r5(float(bx[:, 2].max())), r5(float(bx[:, 3].max()))]
        r = WORLD_BY_ISO[iso]
        full = WORLD_BBOX.get(iso) or [r["bbox_west"], r["bbox_south"], r["bbox_east"], r["bbox_north"]]
        ba = lambda b: (b[2] - b[0]) * (b[3] - b[1])
        if share < 0.9 or ba(fit) >= 0.9 * ba(full): continue
        WORLD_FIT[iso] = fit
        BBOX_FIXES.append({"id": fid, "field": "fb", "geo": [float(x) for x in full], "ours": fit, "rule": "main-landmass",  # rule text: manifest bbox_rules
                           "parts": len(parts), "kept": int(len(keep)), "land_share": round(share, 4), "link_km": round(link, 1),
                           "source": "geo/world/countries/lsib11_4/world_countries_lsib11_4_s002.geojson.gz"})
if WORLD_IDX:
    _world_fit_boxes()
print(f"udx.024 world fit boxes: {len(WORLD_FIT)} ({', '.join(sorted(WORLD_FIT))}) {time.time() - t0:.0f}s", flush=True)
# udx.030: US territories in the world layer (parent_id country:us, iso3166_2, also_id, us_territory). De-duplicated on
# also_id with the TIGER rows: subdiv:us-pr is both country:pr (world) and state:72 (TIGER). UM is world-only.
US_TER_W = {}   # world id -> {iso, sd, par, st (TIGER fips or None)}
_ter_tiger = {v["ter"]["sd"]: k for k, v in STATES.items() if v.get("ter")}
for r in WORLD_IDX:
    if r.get("us_territory") is True or geo_crosses(r.get("us_territory")):
        US_TER_W[r["id"]] = {"iso": r["iso3166_2"], "sd": r["also_id"], "par": r["parent_id"], "st": _ter_tiger.get(r["also_id"])}
for sd, k in _ter_tiger.items():
    if not any(t["sd"] == sd for t in US_TER_W.values()): WORLD_ISSUES.append(f"udx.030: TIGER state:{k} also_id {sd} has no world row")
    if STATES[k]["ter"]["par"] != "country:us": WORLD_ISSUES.append(f"udx.030: state:{k} subdiv_parent_id {STATES[k]['ter']['par']}")
for wid, t in US_TER_W.items():
    if t["par"] != "country:us": WORLD_ISSUES.append(f"udx.030: {wid} parent_id {t['par']}")
    if t["st"]: STATES[t["st"]]["ter"]["w"] = wid
# Dex rows for the same territories (territory:72 .. territory:74, admin1 us-xx, country us): exact aliases of the world row
_ter_dex = q("""select entity_id, admin1 from dex.org_x where entity_id like 'territory:%' and country='us' and admin1 like 'us-%' order by entity_id""")
US_TER_DEX = {}
for r in _ter_dex:
    wid = next((w for w, t in US_TER_W.items() if t["sd"] == "subdiv:" + r["admin1"]), None)
    if wid: US_TER_DEX[r["entity_id"]] = wid
print("udx.030 US territories: world", sorted(US_TER_W), "tiger", sorted(_ter_tiger.values()), "dex", US_TER_DEX, flush=True)
def world_row(r):
    al = []
    for v in (r["official_name"], r["dos_short_name"], r["dos_wp_name"], r["iso3"]):
        if v and v != r["name"] and v not in al: al.append(v)
    sv = r["sovereign_iso2"] or ""
    return {"i": r["id"], "n": r["name"], "k": "country", "f": "world", "c": r["iso2"].lower(), "s": [], "t": [], "th": None,
            "p": "", "np": 0, "na": 1, "al": al, "lz": "world", "g": r["iso2"], "pl": WORLD_PLAN,
            "b": WORLD_BBOX.get(r["iso2"]) or [r["bbox_west"], r["bbox_south"], r["bbox_east"], r["bbox_north"]], "ar": r["area_km2"],
            **({"fb": WORLD_FIT[r["iso2"]]} if r["iso2"] in WORLD_FIT else {}),
            **({"ter": US_TER_W[r["id"]]} if r["id"] in US_TER_W else {}),
            "w": {"a3": r["iso3"], "num": r["numeric"], "g2": r["genc_2"], "g3": r["genc_3"], "st": r["status"],
                  "rec": r["dos_us_recognition"], "sv": sv.lower() if sv and sv != r["iso2"] else "",
                  "of": r["official_name"] or "", "sh": r["dos_short_name"] or "", "am": geo_crosses(r["crosses_antimeridian"]),
                  "dp": [p["wp_name"] for p in r["disputed_parts"]]}}
world_rows = [world_row(r) for r in sorted(WORLD_IDX, key=lambda r: r["name"]) if r["iso2"] != "US"]  # the US is the Dex row country:us
LAZY_FILES["world"] = write_gz("world/countries.json", {"st": "world", "rows": world_rows, "alias": {}})
WORLD_SRC = WORLD_MAN["sources"][0]
WORLD_MANIFEST = {
    "plan": WORLD_PLAN, "tiles": {"countries": copy_hashed(WORLD_DIR / "world_countries_lsib11_4.pmtiles", "tiles/world/world_countries_lsib11_4.pmtiles")},
    "maxzoom": {"countries": WORLD_MAN["method"]["pmtiles"]["maxzoom"]},
    "source": {"name": WORLD_SRC.get("name"), "version": WORLD_SRC.get("version"), "date": WORLD_SRC.get("date"), "url": WORLD_SRC.get("url")},
    "row_source": WORLD_BY_ISO["FR"]["source"] if "FR" in WORLD_BY_ISO else None,
    "licence": WORLD_MAN["licence"], "not_separate": WORLD_MAN["policy_and_disputes"]["not_separate"],
    "crossing_antimeridian": WORLD_MAN["verification"]["antimeridian"]["crossing_entities"],
    "counts": dict(collections.Counter(r["status"] for r in WORLD_IDX), total=len(WORLD_IDX)),
    "us": {"id": "country:us", "alias": "nation:us", "row": world_row(WORLD_BY_ISO["US"]) if "US" in WORLD_BY_ISO else None}, "issues": WORLD_ISSUES,
}
print("udx.019 world", WORLD_MANIFEST["counts"], "issues", WORLD_ISSUES, f"{time.time()-t0:.1f}s")

# ---------------------------------------------------------------- topics
# G 2026-11-06: Topic holds only topics G gives. Refuse auto company tags / company/* subtopics.
_topic_guard = q("select (select count(*) from dex.topic where slug like 'company/%')::int as company_star, (select count(*) from dex.org_topic)::int as org_topic")
if _topic_guard and (_topic_guard[0]["company_star"] or _topic_guard[0]["org_topic"]):
    sys.exit(f"export refused: dex.topic has { _topic_guard[0]['company_star'] } company/* rows and dex.org_topic has { _topic_guard[0]['org_topic'] } rows (G 2026-11-06: no auto company tags). Use the wiped DB or restore from backup/topics_20261106.dump only under G direction.")
topic_rows = q("select t.slug, t.label, p.slug parent from dex.topic t left join dex.topic p on p.topic_id=t.parent_id where t.parent_id is null or p.parent_id is null")
fam_count = collections.Counter(r["f"] for r in listing)
kind_count = collections.Counter(f'{r["f"]}/{r["k"]}' for r in listing)
topics = []
for t in topic_rows:
    if t["parent"] is None:
        if fam_count[t["slug"]]:
            topics.append({"slug": t["slug"], "label": t["label"], "level": 1, "n": fam_count[t["slug"]]})
for t in topic_rows:
    if t["parent"] is not None and kind_count[t["slug"]]:
        topics.append({"slug": t["slug"], "label": t["label"], "level": 2, "parent": t["parent"], "n": kind_count[t["slug"]]})
for slug, lab in KIND_LABEL_EXTRA.items():
    if kind_count[slug]:
        topics.append({"slug": slug, "label": lab, "level": 2, "parent": "government", "n": kind_count[slug]})
_church_topic = church_topic(kind_count)
if _church_topic:
    topics.append(_church_topic)
# udx.009: lazily loaded places/cousubs (counts are national; the list shows them per selected state)
lz_kind = collections.Counter(f'{r["f"]}/{r["k"]}' for v in lazy.values() for r in v["rows"])
lz_fam = collections.Counter(r["f"] for v in lazy.values() for r in v["rows"])
if lz_fam["census"]:
    topics.append({"slug": "census", "label": "Census areas (not governments)", "level": 1, "n": lz_fam["census"], "lazy": True})
for slug, lab in L4_KIND_LABEL.items():
    if lz_kind[slug]:
        topics.append({"slug": slug, "label": lab, "level": 2, "parent": "census", "n": lz_kind[slug], "lazy": True})
for slug in ("government/municipality", "government/township"):
    if lz_kind[slug] and not any(t["slug"] == slug for t in topics):
        par = "government"
        topics.append({"slug": slug, "label": {"government/municipality": "Municipality", "government/township": "Township / town"}[slug], "level": 2, "parent": par, "n": lz_kind[slug], "lazy": True})
# udx.018: Canada (lazy per province/territory)
ca_kind = collections.Counter(f'canada/{r["k"]}' for v in ca_lazy.values() for r in v)
if ca_kind:
    topics.append({"slug": "canada", "label": "Canada: census and electoral areas", "level": 1, "n": sum(ca_kind.values()), "lazy": True})
    for slug, lab in CA_KIND_LABEL.items():
        if ca_kind[slug]:
            topics.append({"slug": slug, "label": lab, "level": 2, "parent": "canada", "n": ca_kind[slug], "lazy": True})
for tag, n in sorted(tag_count.items(), key=lambda kv: -kv[1]):
    if n >= 3:
        # G 2026-11-06: no auto-derived tag: topics (company instance_of tags removed)
        continue

# udx.019: the Dex nation:us becomes country:us (Geo's world id); nation:us stays an exact alias (manifest id_alias_exact)
ALIAS_EXACT = {"nation:us": "country:us"}
# udx.030: subdiv:us-pr (Geo also_id) and the Dex territory:72 row open the world row country:pr (one entity, one profile)
ALIAS_EXACT.update({t["sd"]: wid for wid, t in US_TER_W.items()}); ALIAS_EXACT.update(US_TER_DEX)
REN_N = collections.Counter()
def _ren(o, where):
    if isinstance(o, dict): return {_ren(k, where + ":key") if isinstance(k, str) else k: _ren(v, where) for k, v in o.items()}
    if isinstance(o, list): return [_ren(v, where) for v in o]
    if isinstance(o, str) and o in ALIAS_EXACT: REN_N[where] += 1; return ALIAS_EXACT[o]
    return o
listing = _ren(listing, "listing"); people_listing = _ren(people_listing, "people"); profiles = _ren(profiles, "profiles")
if WORLD_BY_ISO.get("US"):
    _us = profiles["country:us"]
    _us["ids"] = {**_us["ids"], "dex": "nation:us", "iso2": "US", "iso3": WORLD_BY_ISO["US"]["iso3"], "numeric": WORLD_BY_ISO["US"]["numeric"]}
    _us["sources"] = _us["sources"] + [{"id": WORLD_PLAN, "name": WORLD_BY_ISO["US"]["source"], "url": WORLD_SRC["url"]}]
    for r in listing:
        if r["i"] == "country:us": r["al"] = r["al"] + ["nation:us"]
    # udx.030: the US profile lists its territories once each (de-duplicated on also_id: Dex territory:74 is country:um)
    _wname = {r["id"]: r["name"] for r in WORLD_IDX}
    for x in _us["relations"]:
        if x["id"] in US_TER_W: x["in_snapshot"] = True; x["name"] = _wname[x["id"]]
    _have = {x["id"] for x in _us["relations"]}
    for wid in sorted(US_TER_W, key=lambda w: _wname[w]):
        if wid not in _have:
            _us["relations"].append({"rel": "territory", "dir": "down", "id": wid, "name": _wname[wid], "pct": None, "from": None, "to": None, "in_snapshot": True, "src": "geo"})
    _us["n_relations"] = len(_us["relations"])
    US_TER_MANIFEST = {"rule": WORLD_MAN["us_territories"]["decision"] + "; TIGER rows stay state filters (labelled US territory), world rows open the profile; listed once per also_id; country:us outline is the 50 states + DC (territories excluded)",
        "rows": [{"subdiv": t["sd"], "iso3166_2": t["iso"], "world": wid, "tiger": f"state:{t['st']}" if t["st"] else None, "dex": next((d for d, w in US_TER_DEX.items() if w == wid), None)} for wid, t in sorted(US_TER_W.items(), key=lambda kv: kv[1]["sd"])],
        "geo_set_at": WORLD_MAN["us_territories"]["set_at"], "um_note": WORLD_MAN["us_territories"]["um_note"]}
    print("udx.019 nation:us -> country:us", dict(REN_N))
else:
    US_TER_MANIFEST = {"rule": "", "rows": [], "geo_set_at": None, "um_note": None}

# ---------------------------------------------------------------- profile shards
# Every search/dex and search/people id is a key in p/<sha1(id)[:2]>. An index row with no
# profile (udx046 wikidata:Q2836957) opens nothing. Refuse the snapshot instead of publishing it.
_miss = missing_index_ids(listing, profiles) + missing_index_ids(people_listing, profiles)
if _miss:
    sys.exit(f"export refused: {len(_miss)} index ids have no profile: {', '.join(_miss[:12])}")
shards = assign_shards(profiles)
shard_files = {hh: write(f"p/{hh}.json", recs) for hh, recs in shards.items()}

members = {}
for st in sorted(set(county_members) | set(people_county)):
    members[st] = write(f"members/{st}.json", {"dex": {c: sorted(v) for c, v in county_members[st].items()},
                                               "people": {c: sorted(v) for c, v in people_county[st].items()}})

# BUG-018 / migration 0018. vc() reads /valid-to.json at boot: dataset_version,
# valid_to (id -> YYYY-MM-DD), and county_n (county geoid -> Dex row count).
# Dates come from dex.org.valid_to (every org, not only this subset; px orgs
# live in the same column). A profile date wins when both exist. Published ids
# already went through ALIAS_EXACT above, so the SQL ids are renamed the same way.
# county_n is the members dex count br() sorts on. The file is not committed.
_vt_profiles = {}
for _id, _rec in profiles.items():
    if isinstance(_id, str) and isinstance(_rec, dict) and isinstance(_rec.get("valid_to"), str):
        _vt_profiles[_id] = {"valid_to": _rec["valid_to"]}
for _r in q("select entity_id id, valid_to from dex.org where valid_to is not null"):
    _pid = ALIAS_EXACT.get(_r["id"], _r["id"])
    _vt_profiles.setdefault(_pid, {"valid_to": _r["valid_to"]})
_vt_path = Path(os.environ.get("UDX_VALID_TO_OUT", str(APP / "public" / "valid-to.json")))
_vt = emit_valid_to(_vt_path, DV, _vt_profiles, county_members)
_vt_doc = json.loads(_vt)
print(f"valid-to.json {len(_vt)} bytes valid_to {len(_vt_doc['valid_to'])} county_n {len(_vt_doc['county_n'])}", flush=True)

geo_index = {"default": {"entity_id": "country:us", "alias": "nation:us", "plan": "us-state-2024"},
             "nation": {"id": "country:us", "name": "United States", "bbox": [-125.0, 24.4, -66.9, 49.4]},
             "states": [{"k": k, "n": v["name"], "a": v["abbr"], "b": v["bbox"], **({"ter": v["ter"]} if v.get("ter") else {})} for k, v in sorted(STATES.items(), key=lambda kv: kv[1]["name"])],
             "counties": [{"k": k, "n": v["name"], "s": v["s"], "b": v["bbox"]} for k, v in sorted(COUNTIES.items())]}

# udx.015 (UDX-009): repair log (Geo files are untouched)
print("mojibake repaired (UDX-009):", len(MOJI_FIXED), "unique strings;", dict(MOJI_HITS))
(APP / "review").mkdir(exist_ok=True)
(APP / "review" / f"{DV}-mojibake.json").write_text(json.dumps(
    {"rule": "encode latin-1 then strict decode utf-8; only strings that round-trip are changed",
     "unique_strings": len(MOJI_FIXED), "values_by_source": dict(sorted(MOJI_HITS.items())),
     "repairs": dict(sorted(MOJI_FIXED.items(), key=lambda kv: kv[1]))}, ensure_ascii=False, indent=1) + "\n")

# udx.022: whitespace-normalized names, by id (written before the manifest so its counts are final)
_ws_listing = [*listing, *people_listing]
ws_norm(_ws_listing); ws_norm(geo_index)
(APP / "review" / f"{DV}-whitespace.json").write_text(json.dumps(
    {"rule": "runs of whitespace -> one space, ends trimmed; published string kept in nr / name_raw",
     "ids": len({k[0] for k in WS_FIXED}), "fields": len(WS_FIXED),
     "by_prefix": dict(collections.Counter(k[0].split(":")[0] for k in WS_FIXED)),
     "unique_raw": len({v[0] for v in WS_FIXED.values()}),
     "changes": [{"id": k[0], "field": k[1], "raw": v[0], "name": v[1]} for k, v in sorted(WS_FIXED.items())],
     "point_labels": {"rule": "udx.032: same rule for map point labels; raw kept in map.points_raw {index: raw}", "labels_all": PT_WS["labels"], "inline": len(PT_WS_OUT), "changes": PT_WS_OUT}},
    ensure_ascii=False, indent=1) + "\n")
# udx.034: lazy Dex search index. The client's default list (no filter, no query) is every non-lazy row sorted by
# DEX_ORDER (src/web/main.ts: KIND_RANK, then non-historic first, then -np, then localeCompare(name)), 120 rows a page.
# dex-head holds every row whose (rank, historic, -np) key is <= the 120th row's key, so the client's own sort of the head
# gives exactly the first page whatever the name collation; n = the full default count. Keep KIND_RANK in step with main.ts
# (bugs.mjs 034 checks the head's first page against the full index).
KIND_RANK = {"nation": 0, "state": 1, "chamber": 2, "court": 3, "dc_council": 3, "county": 4, "brand": 5, "company": 5, "institution": 6, CHURCH_KIND: 6, "nonprofit": 6, "municipality": 7, "township": 8, "school_unified": 9, "special_district": 10, "census_place": 15, "census_cousub": 16, "us_house_district": 11, "state_senate_district": 12, "state_house_district": 13, "floterial_district": 14, "country": 0, "province_territory": 1, "census_division": 4, "census_subdivision": 7, "federal_electoral_district": 11}
DEX_HEAD_PAGE = 120
DEX_HEAD_RULE = f"search/dex-head = rows with (KIND_RANK, historic, -np) <= the {DEX_HEAD_PAGE}th default-order row's key, n = default list size; the full index is files_lazy.dex"
def dex_head(rows):
    base = [r for r in rows if not r.get("lz")]
    key = lambda r: (KIND_RANK.get(r["k"], 20), r.get("x") == "historic", -(r.get("np") or 0))
    srt = sorted(base, key=key)
    if len(srt) <= DEX_HEAD_PAGE: return {"n": len(base), "page": DEX_HEAD_PAGE, "rows": srt}
    cut = key(srt[DEX_HEAD_PAGE - 1])
    head = [r for r in srt if key(r) <= cut]
    print(f"udx.034 dex head: {len(head)} of {len(base)} rows (cut {cut})", flush=True)
    return {"n": len(base), "page": DEX_HEAD_PAGE, "rows": head}
manifest = {"dataset_version": DV, "build": BUILD, "built_at": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
            "subset": {"detail_state": DEFAULT_STATE, "dex": len(listing), "people": len(people_listing)},
            "default_geo": geo_index["default"],
            "files": {
                "dex_head": write("search/dex-head.json", dex_head(listing)),
                "people": write("search/people.json", people_listing),
                "topics": write("topics.json", topics),
                "geo_index": write("geo-index.json", geo_index),
            },
            "files_lazy": {"dex": write("search/dex.json", listing)},
            "dex_head_rule": DEX_HEAD_RULE,
            "geo": geo_files, "tiles": tiles, "id_aliases": ID_ALIASES, "id_alias_exact": ALIAS_EXACT, "world": WORLD_MANIFEST, "us_territories": US_TER_MANIFEST, "bbox_fixes": BBOX_FIXES, "bbox_rules": {"main-landmass": FIT_RULE + "; sets the world row's fb (fit box), b stays the full box"}, "brand_country": {"rule": "brand country = own country: its own hq_in location country or (udx.045) its own sourced high/medium-confidence dex.change country correction, same tier (udx.044: always wins; several own countries -> none; low-confidence corrections are not own and lose to a parent), else a parent company's hq_in country, else a parent brand's country by this rule (udx.029), else none (dex.org.country for brands is the store-based country of udx.025)", "brands": len(_bnids), "changed": len(BRAND_COUNTRY), "with_country": sum(1 for r in BRAND_ALL if r["new_country"]), "by_reason": dict(collections.Counter(r["reason"] for r in BRAND_ALL)), "to_none": sum(1 for r in BRAND_COUNTRY if not r["new_country"]), "own_corrections": BRAND_OWN_CC, "held_corrections": BRAND_CC_HELD, "review": f"review/{DV}-brand-country.csv"}, "name_ws": {"rule": "display/search names: runs of whitespace -> one space, ends trimmed; published string in nr / name_raw", "ids": len({k[0] for k in WS_FIXED}), "by_prefix": dict(collections.Counter(k[0].split(":")[0] for k in WS_FIXED)), "point_labels": {"all": PT_WS["labels"], "inline": len(PT_WS_OUT), "raw_key": "map.points_raw"}}, "bbox_rule": "bboxes are [west, south, east, north] with west <= east and the centre in [-180, 180]; areas that cross 180 extend past it (Alaska -187.7..-130, Russia 19.6..191.0). Geo publishes naive minx/maxx for TIGER rows and RFC 7946 west>east for world rows; see bbox_fixes.", "lazy_muni": LAZY_FILES, "db_schema": {"db": DB, "migration": "0002_slim+0003_drop_planned" if DB_0003 else "0002_slim", "dex_change_batches": DB_CHANGES, "static_packs": STATIC_PACKS, "org_order": ORG_ORDER, "relation_order": REL_ORDER}, "ca": CA_MANIFEST, "gov_funcstat": sorted(GOV_FS), "geo_issues": GEO_ISSUES, "shards": shard_files, "members": members,
            "counts": {"orgs_db": len(orgs), "churches_r2s": len(church_rows), "people": len(people_listing), "points": len(pts),
                       "profiles": len(profiles)}}
# udx.035: slim boot manifest. The app fetches the manifest before first paint, so it keeps only what the client reads
# (files, files_lazy, geo, tiles, world, ca, lazy_muni, shards, members, id_aliases, id_alias_exact) plus a few tiny
# labels. The sha256 table (every file's full hash) and the review/provenance blocks the client never reads move,
# unchanged, to meta.<h>.json (manifest "meta"); the app never fetches it, tools and QA merge it back (meta keys + manifest).
META_KEYS = ["sha256", "bbox_fixes", "bbox_rules", "bbox_rule", "us_territories", "brand_country", "name_ws", "db_schema",
             "gov_funcstat", "geo_issues", "dex_head_rule"]
manifest["sha256"] = {v["path"]: v["sha256"] for v in files.values()}
_meta = {k: manifest.pop(k) for k in META_KEYS if k in manifest}
_meta["meta_rule"] = "udx.035: manifest blocks the app does not read; sha256 covers every snapshot file except this file and the manifest"
manifest["meta"] = write("meta.json", _meta)
mrel = write("manifest.json", manifest)
if not os.environ.get("UDX_NO_CURRENT"): (APP / "public" / "current.json").write_text(json.dumps({"v": 1, "dv": DV, "manifest": f"/snap/{DV}/{mrel}"}))
total = sum(v["bytes"] for v in files.values())
print("files", len(files), "bytes", total, f"{time.time()-t0:.1f}s")
