# wadm: world ADM1/ADM2 packs (Europe, North America outside US/CA, South America)
Run from a scratch dir (never commit raw/ or build/):
    pip install shapely pyproj pyshp && npm i mapshaper
    PYTHONPATH=tools/wadm python3 tools/wadm/fetch_sources.py      # pinned URLs + sha256
    PYTHONPATH=tools/wadm python3 tools/wadm/normalize.py          # build/norm/<cc>_<lvl>.geojson
    MAPSHAPER=node_modules/.bin/mapshaper PYTHONPATH=tools/wadm python3 tools/wadm/build_packs.py   # out/ packs + index + links
Directory links need meta/dir_rows.tsv (entity_id, name, code, admin1 of in-scope government rows, read-only export);
without it the packs are identical and only out/links.tsv is empty. load_neon.py writes a NON-PROD branch only.
Copy out/geo and out/wadm into geo-worker/public/wadm-2026/ for the regions a build ships.
