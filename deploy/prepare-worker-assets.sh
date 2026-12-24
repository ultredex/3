#!/usr/bin/env bash
# Prepare an existing full site directory for `npx wrangler deploy` from wr/.
# Does not deploy and does not talk to Cloudflare.
#
#   deploy/prepare-worker-assets.sh <stage-dir>
#
# <stage-dir> must already contain the live snapshot (snap/**, including every
# .pmtiles) plus index.html. This repo's public/ tree has no snapshot. Copying
# index.html out of the repo onto a dex088 stage would point the app at the
# older manifest (254a0e76) and drop the dex088 nonprofit search data, so this
# script does not touch index.html.
#
# It does copy app.js, app.css, _headers, img/flags/c, and img/logos from the repo
# (dex089 global search, the boundary warning, no false Accept-Ranges on
# /snap/*, and the dex145 country-flag PNGs), then writes .pmtiles.r
# sidecars beside each archive. app.js built from this repo labels itself
# dex091.
#
# The live host may still be the interim Worker, which is not in git. That
# Worker stored 256 KiB chunks under rc/<path>/NNNN, kept sizes in
# src/sizes.json, and set run_worker_first on /snap/*. This script deletes
# a leftover rc/ directory instead of ignoring it. Wrangler uploads every
# file in the stage, the Worker in wr/ never reads those chunks (it uses
# the 64 KiB *.pmtiles.r sidecars and runs first only for /snap/*.pmtiles),
# and the extra files count toward the 20,000-file limit. src/sizes.json
# is not used here and is left in place if the stage still has it.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
STAGE=${1:?usage: deploy/prepare-worker-assets.sh <stage-dir>}
if [ ! -f "$STAGE/index.html" ]; then
  echo "stage is missing index.html: $STAGE" >&2
  echo "Point this at the full deployed tree (snap data included), not app/public." >&2
  exit 1
fi
if [ -e "$STAGE/rc" ]; then
  echo "removing stale interim chunk tree: $STAGE/rc" >&2
  rm -rf "$STAGE/rc"
fi
pm=$(find "$STAGE" -name '*.pmtiles' -type f | wc -l)
if [ "$pm" = 0 ]; then
  echo "no .pmtiles under $STAGE — refusing to prepare a stage that cannot serve boundaries" >&2
  exit 1
fi
cp "$ROOT/app/public/app.js" "$STAGE/app.js"
cp "$ROOT/app/public/app.css" "$STAGE/app.css"
cp "$ROOT/app/public/wadm.js" "$STAGE/wadm.js"
cp "$ROOT/app/public/_headers" "$STAGE/_headers"
# Minified boot bundles are derived and stay out of git. Write the hashed
# files into this stage and point the stage index at them.
node "$ROOT/app/tools/minify_boot.mjs" --stage "$STAGE"
# dex145 requests /img/flags/c/{iso}.png for every non-US country in the world
# pack (including pr, gu, as, mp, vi). The stage is not rebuilt from app/public,
# so copy that directory only. Leave other img/ files (logos, shapes) alone.
if [ ! -d "$ROOT/app/public/img/flags/c" ]; then
  echo "missing country flags: $ROOT/app/public/img/flags/c" >&2
  exit 1
fi
mkdir -p "$STAGE/img/flags/c"
cp -a "$ROOT/app/public/img/flags/c/." "$STAGE/img/flags/c/"
nflags=$(find "$STAGE/img/flags/c" -name '*.png' -type f | wc -l)
if [ "$nflags" -lt 246 ]; then
  echo "country flag copy looks short: $nflags pngs" >&2
  exit 1
fi
# dex185 brand marks. Additive: a stage can already hold a logo this tree
# does not (the Starbucks siren) and that file stays.
if [ ! -d "$ROOT/app/public/img/logos" ]; then
  echo "missing brand logos: $ROOT/app/public/img/logos" >&2
  exit 1
fi
mkdir -p "$STAGE/img/logos"
cp -a "$ROOT/app/public/img/logos/." "$STAGE/img/logos/"
# dex180 silhouettes. The geo bar draws them from this file. A stage that
# never received it falls back to the globe disc. Copy the file; do not
# rebuild the rest of the stage from app/public.
if [ ! -f "$ROOT/app/public/uv-usstates.js" ]; then
  echo "missing state silhouettes: $ROOT/app/public/uv-usstates.js" >&2
  exit 1
fi
cp "$ROOT/app/public/uv-usstates.js" "$STAGE/uv-usstates.js"
# /img/shapes/{State}.svg for the 51 names ze() requests. Not in git.
# ge0r9b svgOf over uv-usstates.js, plus the DC ring. A US.svg already on
# the stage is left in place; this only writes the 51 state files.
mkdir -p "$STAGE/img/shapes"
node "$ROOT/app/tools/build_state_shapes.mjs" "$STAGE/img/shapes"
# Europe ADM packs stay off this Worker. geo-worker/stage.sh fills the
# ultredex-geo sidecar from the wadm builder. Do not copy them into $STAGE.
# dex202 parish pack. The hashed file is not in git. Build it from the gzip pins
# into this asset stage. Do not import it into the Worker: a module counts toward
# the 3 MB script cap. The app still fetches /packs/parishes.json, then the hashed
# file that manifest names, only when the Church layer is on.
if [ ! -f "$ROOT/app/public/packs/parishes.json" ]; then
  echo "missing parish pack manifest: $ROOT/app/public/packs/parishes.json" >&2
  exit 1
fi
want=$(node -e 'process.stdout.write(JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).file)' "$ROOT/app/public/packs/parishes.json")
pk=$(mktemp -d)
python3 "$ROOT/tools/churches/build_parish_pack.py" "$pk"
pp=$(node -e 'process.stdout.write(JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).file)' "$pk/parishes.json")
if [ "$pp" != "$want" ] || [ ! -f "$pk/$pp" ]; then
  echo "parish pack name does not match the manifest: built $pp, manifest $want" >&2
  rm -rf "$pk"
  exit 1
fi
if ! cmp -s "$pk/parishes.json" "$ROOT/app/public/packs/parishes.json"; then
  echo "generated parish manifest does not match app/public/packs/parishes.json" >&2
  rm -rf "$pk"
  exit 1
fi
got=$(sha256sum "$pk/$pp" | awk '{print $1}')
namehash=${pp#parishes.}
namehash=${namehash%.json}
if [ "${got:0:8}" != "$namehash" ]; then
  echo "parish pack hash name does not match content: $pp sha256=$got" >&2
  rm -rf "$pk"
  exit 1
fi
mkdir -p "$STAGE/packs"
find "$STAGE/packs" -maxdepth 1 -name 'parishes.*.json' ! -name "$pp" -delete
cp "$pk/parishes.json" "$pk/$pp" "$STAGE/packs/"
rm -rf "$pk"
# BUG-018. /valid-to.json is not in git. export_snapshot.py writes
# app/public/valid-to.json. This rebuilds the same document from the
# snapshot already on the stage (profile valid_to, including px, and the
# members dex counts) so dataset_version matches that snapshot. A copy of
# an older public file is not used: udx046 has kept its version while the
# dates changed. Does not deploy and does not open a database.
python3 "$ROOT/app/tools/valid_to.py" --stage "$STAGE" --out "$STAGE/valid-to.json"
# Five v3b school districts missing from udx046. Source rings are committed;
# the patched geo packs, name index, and manifest are written only onto this
# stage (same idea as the parish pack: derived output is not committed).
# Rewrites the stage's manifest pointer inside index.html and current.json.
# Does not replace the rest of index.html from the repo.
python3 "$ROOT/app/tools/patch_school_districts.py" "$STAGE"
# 2026 House lines (us-cd-120) for AL, CA, FL, LA, NC, OH, TN, TX, and UT.
# Source rings are committed in data/congress/uscd2026-cd120.json.gz. The
# patcher reads that file only and does not fetch. The nine geo packs and the
# rewritten manifest are written only onto this stage (same idea as the
# school-district packs: derived output is not committed). Adds
# us-cd-120/<fips> beside us-cd-119. Does not repoint us-cd-119. Rewrites the
# stage's manifest pointer inside index.html and current.json. Does not
# replace the rest of index.html.
python3 "$ROOT/app/tools/patch_cd120.py" "$STAGE"
if [ ! -s "$STAGE/valid-to.json" ]; then
  echo "valid-to.json was not written" >&2
  exit 1
fi
# dex232 postal tiers. The hashed gzip files are not in git, and neither is the
# ZCTA source. The builder reuses data/postal/cache/uszcta.js when its sha256
# matches the pin, and otherwise fetches ge0r9b/v3 uszcta.js at that commit.
# --clean-cache deletes that file after the tiers are written so the 8 MB
# source does not stay on the box. Then copy the manifest and the two files
# into the stage. The app fetches /geo/postal.json and the names it lists.
# Needs gh read access to ge0r9b/v3 when the cache misses.
if [ ! -f "$ROOT/app/public/geo/postal.json" ]; then
  echo "missing postal tier manifest: $ROOT/app/public/geo/postal.json" >&2
  exit 1
fi
zk=$(mktemp -d)
python3 "$ROOT/tools/postal/build_zip_tiers.py" "$zk" --clean-cache
if ! cmp -s "$zk/postal.json" "$ROOT/app/public/geo/postal.json"; then
  echo "generated postal manifest does not match app/public/geo/postal.json" >&2
  rm -rf "$zk"
  exit 1
fi
python3 - "$zk" << 'PY'
import hashlib, json, sys
man = json.load(open(sys.argv[1] + "/postal.json"))
for key in ("zip1", "zip2"):
    name = man[key]
    body = open(sys.argv[1] + "/" + name, "rb").read()
    digest = hashlib.sha256(body).hexdigest()
    if not name.startswith("uszip") or digest[:8] != name.split(".")[1]:
        sys.exit(f"postal tier hash name does not match content: {name} sha256={digest}")
    if len(body) != man["gz"][key]:
        sys.exit(f"postal tier size {name} is {len(body)}, manifest {man['gz'][key]}")
PY
mkdir -p "$STAGE/geo"
find "$STAGE/geo" -maxdepth 1 -name 'uszip*.json.gz' -delete
cp "$zk/postal.json" "$zk"/uszip*.json.gz "$STAGE/geo/"
rm -rf "$zk"
# dex267 candidate photos. The hashed files are not in git. Fetch them from the
# sha256 pins into app/public/img/cand, then copy that directory onto the stage.
# A failed fetch keeps that photo on its original URL and does not stop prepare.
if [ ! -f "$ROOT/app/public/cand-photos.json" ]; then
  echo "missing candidate photo pins: $ROOT/app/public/cand-photos.json" >&2
  exit 1
fi
node "$ROOT/app/tools/fetch_cand_photos.mjs"
if [ ! -f "$ROOT/app/public/img/cand/fallback.json" ]; then
  echo "candidate photo fetch did not write fallback.json" >&2
  exit 1
fi
mkdir -p "$STAGE/img/cand"
find "$STAGE/img/cand" -mindepth 1 -maxdepth 1 -exec rm -rf {} +
cp -a "$ROOT/app/public/img/cand/." "$STAGE/img/cand/"
cp "$ROOT/app/public/cand-photos.json" "$STAGE/cand-photos.json"
if grep -q 'Accept-Ranges:' "$STAGE/_headers"; then
  echo "_headers still advertises Accept-Ranges after copy" >&2
  exit 1
fi
node "$ROOT/app/tools/pmtiles_parts.mjs" "$STAGE"
big=$(find "$STAGE" -type f -size +25165823c | wc -l)
if [ "$big" != 0 ]; then
  echo "files over 24 MiB: $big" >&2
  exit 1
fi
files=$(find "$STAGE" -type f | wc -l)
echo "files: $files"
if [ "$files" -gt 19000 ]; then
  echo "warning: Workers Free allows 20,000 static files per version ($files now)" >&2
fi
echo "prepared $STAGE"
echo "next, from $ROOT/wr (after the gate passes against wrangler dev):"
echo "  npx wrangler deploy"
echo "do not deploy app/public by itself, and do not replace this stage's index.html from the repo"
