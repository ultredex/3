#!/bin/sh
# Fill the ultredex-geo sidecar's public directory with derived ADM packs.
# The packs are not in git. This does not touch the ultredex Worker stage.
# Usage, from the repo root, after tools/wadm has written out/:
#   sh geo-worker/stage.sh && cd geo-worker && npx wrangler deploy
# Or build from the pinned sources first: WADM_BUILD=1 sh geo-worker/stage.sh
set -e
ROOT=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
cd "$ROOT"
if [ "${WADM_BUILD:-}" = 1 ]; then
  PYTHONPATH=tools/wadm python3 tools/wadm/fetch_sources.py
  PYTHONPATH=tools/wadm python3 tools/wadm/normalize.py
  PYTHONPATH=tools/wadm python3 tools/wadm/build_packs.py
fi
if [ ! -d out/geo ] || [ ! -f out/wadm/current.json ]; then
  echo "wadm out/ is missing. Run the tools/wadm pipeline (tools/wadm/README.md), then re-run this script." >&2
  exit 1
fi
dest=geo-worker/public/wadm-2026
mkdir -p "$dest/geo/world-adm1-2026" "$dest/geo/world-adm2-2026" "$dest/wadm"
# Add this build's packs. Packs already staged for another region stay.
if [ -d out/geo/world-adm1-2026 ]; then cp -a out/geo/world-adm1-2026/. "$dest/geo/world-adm1-2026/"; fi
if [ -d out/geo/world-adm2-2026 ]; then cp -a out/geo/world-adm2-2026/. "$dest/geo/world-adm2-2026/"; fi
# Replace the index pointer when this build wrote one. Other regions' packs stay.
if [ -f out/wadm/current.json ]; then
  rm -f "$dest/wadm"/index.*.json
  cp -a out/wadm/current.json "$dest/wadm/current.json"
  cp -a out/wadm/index.*.json "$dest/wadm/"
fi
echo "staged $(find "$dest/geo" -type f | wc -l) packs into $dest"
