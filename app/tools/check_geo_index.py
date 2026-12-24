"""udx.009: does the exported snapshot still match Geo's current indexes? (read-only; local files only)"""
import csv, glob, gzip, json, sys
D = sys.argv[1] if len(sys.argv) > 1 else "public/snap/udx009"
G = "/workspace/ultredex/geo"
man = json.load(open(glob.glob(f"{D}/manifest.*.json")[0]))
if "meta" in man: man = {**json.load(open(f"{D}/" + man["meta"])), **man}  # udx.035: blocks moved to meta.<h>.json
def keys(plan):
    out = set()
    for k, p in man["geo"].items():
        if k.split("/")[0] == plan:
            out |= {f["properties"]["k"] for f in json.load(gzip.open(f"{D}/{p}"))["features"]}
    return out
def idx(path):
    return list(csv.DictReader(open(f"{G}/{path}")))
res, ok = {}, True
for plan, path, pre in [("us-county-2024", "counties/tiger2024/county_2024_index.csv", "county:"),
                        ("us-cd-118", "cd/cd118/ushouse_cd118_index.csv", "cd118:"),
                        ("us-cd-119", "cd/cd119/ushouse_cd119_index.csv", "cd119:"),
                        ("us-sldl-2024", "sldl/tiger2024/sld_sldl_2024_index.csv", "sldl:"),
                        ("us-sldu-2024", "sldu/tiger2024/sld_sldu_2024_index.csv", "sldu:"),
                        ("us-place-2024", "places/tiger2024/place_2024_index.csv", "muni:place:"),
                        ("us-cousub-2024", "cousub/tiger2024/cousub_2024_index.csv", "muni:cousub:")]:
    rows = idx(path)
    gk = {r["geoid"] for r in rows if not (plan == "us-cousub-2024" and r["geoid"].endswith("00000"))}
    assert all(r["id"] == pre + r["geoid"] for r in rows), plan
    ek = keys(plan)
    r = {"geo_index": len(gk), "snapshot": len(ek), "missing": sorted(gk - ek)[:5], "extra": sorted(ek - gk)[:5]}
    if plan == "us-cd-119":
        r["alias_cd"] = all(x["alias"] == "cd:" + x["geoid"] for x in rows) and man["id_aliases"].get("cd:") == "cd119:"
    if plan == "us-cd-118":
        r["no_alias"] = all(not x.get("alias") for x in rows)
    if plan == "us-sldl-2024":
        r["ne_dc_rows"] = sum(x["state_usps"] in ("NE", "DC") for x in rows)
        r["sldu_ids_in_sldl"] = sum(x["id"].startswith("sldu:") for x in rows)
    if plan == "us-county-2024":
        r["ct_regions"] = sorted(k for k in ek if k.startswith("09"))
    ok &= not r["missing"] and not r["extra"] and r.get("alias_cd", True) and r.get("ne_dc_rows", 0) == 0
    res[plan] = r
note = json.load(open(f"{G}/counties/tiger2024/MANIFEST.json")).get("note_connecticut")
res["ct_note_in_geo"] = bool(note)
res["geo_issues"] = man["geo_issues"]
res["PASS"] = bool(ok and not man["geo_issues"])
print(json.dumps(res, indent=1))
