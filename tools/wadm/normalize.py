#!/usr/bin/env python3
"""Normalize ADM1/ADM2 sources into build/norm/<cc>_<lvl>.geojson (WGS84, raw precision).
Feature properties: k (unit key), n (name), iso (ISO 3166-2 if genuine), code (national code), src (source id).
Sources: geoBoundaries gbOpen (current, Nov 2026 snapshot) by default; official swaps for GB (ONS), DE (BKG VG2500), IT (ISTAT), NO ADM1 (Kartverket fylker 2024)."""
import json, re, os, sys, shapefile, zipfile
from pyproj import Transformer
from shapely.geometry import shape, mapping
from shapely.ops import transform
from countries import ALL
os.makedirs("build/norm", exist_ok=True)
MOJI = re.compile("[\u00c2-\u00f4][\u0080-\u00bf]")
def demoji(s):
    if not isinstance(s, str) or not MOJI.search(s): return s
    try: return s.encode("latin-1").decode("utf-8")
    except Exception: return s
def iso_ok(cc, v):
    v = (v or "").strip().upper()
    return v if re.fullmatch(rf"{cc}-[A-Z0-9]{{1,3}}", v) else ""
def write(cc, lvl, feats, src):
    for f in feats: f["properties"]["src"] = src
    json.dump({"type": "FeatureCollection", "features": feats}, open(f"build/norm/{cc}_{lvl}.geojson", "w"), ensure_ascii=False)
def gb_default(cc, lvl):
    p = f"raw/gb/{cc}_{lvl}_simplified.geojson"
    if not os.path.exists(p): return None
    d = json.load(open(p)); out = []
    for f in d["features"]:
        pr = f["properties"]; sid = pr["shapeID"]
        iso = iso_ok(cc, pr.get("shapeISO"))
        out.append({"type": "Feature", "properties": {"k": iso.lower() if iso else sid.split("B")[-1][:10], "n": demoji(pr.get("shapeName") or ""), "iso": iso, "code": "", "gbid": sid}, "geometry": f["geometry"]})
    # duplicate ISO codes -> fall back to shape ids
    seen = {}
    for f in out: seen.setdefault(f["properties"]["k"], []).append(f)
    for k, fs in seen.items():
        if len(fs) > 1:
            for f in fs: f["properties"]["k"] = f["properties"]["gbid"].split("B")[-1][:10]; f["properties"]["iso"] = ""
    return out
def shp(path, prj_from, keyf):
    r = shapefile.Reader(path, encoding="utf-8")
    tf = Transformer.from_crs(prj_from, "EPSG:4326", always_xy=True).transform if prj_from else None
    out = []
    for sr in r.iterShapeRecords():
        g = shape(sr.shape.__geo_interface__)
        if tf: g = transform(tf, g)
        props = keyf(sr.record.as_dict())
        if props is None: continue
        out.append({"type": "Feature", "properties": props, "geometry": mapping(g)})
    return out
DE_ISO = {"01":"SH","02":"HH","03":"NI","04":"HB","05":"NW","06":"HE","07":"RP","08":"BW","09":"BY","10":"SL","11":"BE","12":"BB","13":"MV","14":"SN","15":"ST","16":"TH"}
IT_ISO = {1:"21",2:"23",3:"25",4:"32",5:"34",6:"36",7:"42",8:"45",9:"52",10:"55",11:"57",12:"62",13:"65",14:"67",15:"72",16:"75",17:"77",18:"78",19:"82",20:"88"}
def no_fylker():
    # Kartverket "Administrative enheter fylker", historiske data 2024.
    # datauttaksdato 2024-03-04. The 15 fylker in force from 2024-01-01.
    z = zipfile.ZipFile("raw/official/no_fylker_2024.zip")
    name = next(n for n in z.namelist() if n.endswith(".geojson"))
    d = json.load(z.open(name))
    tf = Transformer.from_crs("EPSG:4258", "EPSG:4326", always_xy=True).transform
    out = []
    for f in d["Fylke"]["features"]:
        p = f["properties"]
        num = str(p["fylkesnummer"]).zfill(2)
        nor = next((x["navn"] for x in (p.get("administrativenhetnavn") or []) if x.get("sprak") == "nor"), p["fylkesnavn"])
        g = transform(tf, shape(f["geometry"]))
        out.append({"type": "Feature", "properties": {"k": "no-" + num, "n": nor, "iso": "NO-" + num, "code": num}, "geometry": mapping(g)})
    out.sort(key=lambda f: f["properties"]["code"])
    return out
def official(cc, lvl):
    if cc == "GB":
        if lvl == "ADM1":
            d = json.load(open("raw/official/gb_ctry_2024.geojson")); m = {"E92000001":"GB-ENG","S92000003":"GB-SCT","W92000004":"GB-WLS","N92000002":"GB-NIR"}
            return [{"type":"Feature","properties":{"k":m[f["properties"]["CTRY24CD"]].lower(),"n":f["properties"]["CTRY24NM"],"iso":m[f["properties"]["CTRY24CD"]],"code":f["properties"]["CTRY24CD"]},"geometry":f["geometry"]} for f in d["features"]], "ons-ctry-2024-buc"
        d = json.load(open("raw/official/gb_ctyua_2025.geojson"))
        return [{"type":"Feature","properties":{"k":f["properties"]["CTYUA25CD"],"n":f["properties"]["CTYUA25NM"],"iso":"","code":f["properties"]["CTYUA25CD"]},"geometry":f["geometry"]} for f in d["features"]], "ons-ctyua-2025-buc"
    if cc == "DE":
        if lvl == "ADM1":
            fs = shp("raw/official/de/vg2500/VG2500_LAN", "EPSG:25832", lambda r: None if r["GF"] != 9 else {"k": "de-" + DE_ISO[r["ARS"]].lower(), "n": r["GEN"], "iso": "DE-" + DE_ISO[r["ARS"]], "code": r["ARS"]})
            return fs, "bkg-vg2500-2026-01-01"
        fs = shp("raw/official/de/vg2500/VG2500_KRS", "EPSG:25832", lambda r: None if r["GF"] != 9 else {"k": r["ARS"], "n": f'{r["GEN"]}' + ("" if r["BEZ"] in ("Kreis","Landkreis") else ""), "bez": r["BEZ"], "iso": "", "code": r["ARS"]})
        return fs, "bkg-vg2500-2026-01-01"
    if cc == "IT":
        base = "raw/official/it/"
        if lvl == "ADM1":
            return shp(base + "Reg01012026_g/Reg01012026_g_WGS84", "EPSG:32632", lambda r: {"k": "it-" + IT_ISO[r["COD_REG"]], "n": r["DEN_REG"], "iso": "IT-" + IT_ISO[r["COD_REG"]], "code": str(r["COD_REG"]).zfill(2)}), "istat-reg-2026-01-01-g"
        return shp(base + "ProvCM01012026_g/ProvCM01012026_g_WGS84", "EPSG:32632", lambda r: {"k": str(r["COD_UTS"]).zfill(3), "n": r["DEN_UTS"], "iso": "IT-" + r["SIGLA"], "code": str(r["COD_UTS"]).zfill(3), "tipo": r["TIPO_UTS"]}), "istat-provcm-2026-01-01-g"
    if cc == "NO" and lvl == "ADM1":
        return no_fylker(), "kartverket-fylker-2024-03-04"
    return None
def main():
    stats = {}
    run(stats)
    json.dump(stats, open("build/norm/stats.json", "w"), indent=0)
    print(len(stats), sum(v[0] for v in stats.values()))
def run(stats):
    for cc, i3, reg in ALL:
        for lvl in ("ADM1", "ADM2"):
            o = official(cc, lvl)
            if o: feats, src = o
            else:
                feats = gb_default(cc, lvl); src = f"geoboundaries-gbopen-{i3}-{lvl}"
            if not feats: continue
            write(cc.lower(), lvl.lower(), feats, src)
            stats[f"{cc}/{lvl}"] = (len(feats), src)
if __name__ == "__main__":
    main()
