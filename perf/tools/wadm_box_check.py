# Proves the BUG-010 US_CA boxes in app/public/wadm.js never overlap a covered wadm admin-1 box.
# usage: curl -s --compressed https://ultredex-geo.ultredex.workers.dev/wadm-2026/wadm/index.<hash>.json > idx.json && python3 wadm_box_check.py idx.json
import json, sys
d = json.load(open(sys.argv[1]))
US_CA = [[-125,32.8,-67,49.6],[-168.5,49,-74,84],[-74,41,-59,59],[-88,24.4,-80,32.8],[-96.5,26,-88,32.8],[-161,18.5,-154,22.5]]
R = {"europe", "north_america", "south_america"}
ov = lambda a, b: not (a[2] < b[0] or a[0] > b[2] or a[3] < b[1] or a[1] > b[3])
n, bad = 0, []
for cc, c in d["c"].items():
    if c.get("r") not in R: continue
    for u in c.get("u1") or []:
        b = u[2]
        if b[2] - b[0] >= 180: continue
        n += 1
        bad += [(cc, u[0], b, i) for i, x in enumerate(US_CA) if ov(b, x)]
print("covered admin-1 boxes", n, "overlaps", len(bad), bad[:20]); sys.exit(1 if bad else 0)
