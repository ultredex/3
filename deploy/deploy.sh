#!/usr/bin/env bash
# Usage: deploy.sh <app-dir> <label>   e.g. deploy.sh /workspace/ultredex/app-fix39 dex065
# Stages <app-dir>/public (drops .br/.gz siblings that have an original; Cloudflare compresses itself;
# keeps gz-only files the app fetches directly), writes _headers, checks the 25 MiB limit, deploys to Pages "ultredex".
#
# Pages honors HTTP Range, which PMTiles needs. The live host is a Worker with
# static assets, and those assets ignore Range. Do not use this Pages script for
# that host. Stage with deploy/prepare-worker-assets.sh (it writes the .pmtiles.r
# sidecars) and deploy from wr/ with `npx wrangler deploy`.
# Do not put `Accept-Ranges: bytes` on /snap/* here: Workers assets do not
# honor Range, so the header would be a lie. The pmtiles Worker sets it only
# on archives it can actually slice.
set -euo pipefail
APP=$1; LABEL=$2; ST=/workspace/ultredex/deploy/stage-$LABEL
rm -rf "$ST"; mkdir -p "$ST"
cd "$APP/public"
find . -type f | while read -r f; do
  case "$f" in *.br|*.gz) [ -e "${f%.*}" ] && continue;; esac
  case "$f" in ./_headers|*.map) continue;; esac
  mkdir -p "$ST/$(dirname "$f")"; ln "$f" "$ST/$f" 2>/dev/null || cp "$f" "$ST/$f"
done
cat > "$ST/_headers" <<'H'
/snap/*
  Cache-Control: public, max-age=31536000, immutable
/*.gz
  Content-Type: application/gzip
/
  Cache-Control: no-cache
/index.html
  Cache-Control: no-cache
/current.json
  Cache-Control: no-cache
/app.js
  Cache-Control: no-cache
/app.css
  Cache-Control: no-cache
H
big=$(find "$ST" -type f -size +25165823c | wc -l); [ "$big" = 0 ] || { echo "files over 24 MiB: $big"; exit 1; }
echo "files: $(find "$ST" -type f | wc -l)  size: $(du -sh "$ST" | cut -f1)"
cd /workspace/ultredex/wr
env -u CLOUDFLARE_API_TOKEN -u CLOUDFLARE_ACCOUNT_ID CLOUDFLARE_ACCOUNT_ID=70fb78652c6b23388e9701fdc675342d npx --yes wrangler pages deploy "$ST" --project-name ultredex --branch main --commit-message "$LABEL" --commit-dirty=true
