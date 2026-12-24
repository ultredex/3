#!/usr/bin/env python3
"""udx.044 (UDX-020) review: brand country, udx035 vs this build, one row per brand whose country is inherited from a
parent or changed. Adds what ultredex_main holds of the brand's own: hq_in rows (dex.org_location, role hq_in) and the
dex.change rows that set its dex.org.country (source_id, confidence, source_url). Read-only SELECTs on local Postgres
5544; never Neon. Usage: tools/own_hq_review.py OLD_DV NEW_DV"""
import csv, json, os, subprocess, sys
from pathlib import Path
APP = Path(__file__).resolve().parent.parent
old_dv, new_dv = sys.argv[1], sys.argv[2]
DB = os.environ.get("UDX_DB", "ultredex_main")
PG = os.environ.get("UDX_PG_BIN", "/workspace/ultredex/.mamba/envs/pg/bin/psql")
def q(sql):
    env = {k: v for k, v in os.environ.items() if not k.startswith("PG") and "DATABASE_URL" not in k}
    out = subprocess.run([PG, "-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", DB, "-qAt", "-v", "ON_ERROR_STOP=1", "-c",
        f"begin transaction read only; select coalesce(jsonb_agg(t),'[]') from ({sql}) t; commit;"], capture_output=True, text=True, env=env, check=True).stdout
    return json.loads([l for l in out.splitlines() if l.startswith("[")][0])
rd = lambda dv: {r["id"]: r for r in csv.DictReader(open(APP / "review" / f"{dv}-brand-country.csv", encoding="utf-8"))}
old, new = rd(old_dv), rd(new_dv)
ids = [i for i in new if new[i]["reason"].startswith("parent") or new[i]["new_country"] != old.get(i, {}).get("new_country")]
inl = ",".join("'" + i.replace("'", "''") + "'" for i in ids) or "''"
hq = {r["id"]: r["c"] for r in q(f"""select o.entity_id id, string_agg(distinct l.country, '|') c from dex.org o join dex.org_location l using(nid)
    where l.role='hq_in' and not l.retracted and o.entity_id in ({inl}) group by 1""")}
db = {r["id"]: r for r in q(f"select entity_id id, country from dex.org where entity_id in ({inl})")}
ch = {}
for r in q(f"""select subject id, after->>'type' ty, after->>'confidence' cf, source_id, after->>'source_url' url from dex.change
    where subject in ({inl}) and after ? 'country' order by change_id"""):
    ch.setdefault(r["id"], []).append(f'{r["ty"]} ({r["cf"]}, {r["source_id"]}, {r["url"]})')
cols = ["id", "name", "old_country", "new_country", "new_source", "changed", "own_hq_in", "db_country", "db_country_source"]
w = csv.DictWriter(open(APP / "review" / f"{new_dv}-own-hq.csv", "w", encoding="utf-8", newline=""), fieldnames=cols, lineterminator="\n")
w.writeheader()
for i in sorted(ids, key=lambda i: new[i]["name"]):
    n = new[i]; o = old.get(i, {})
    w.writerow({"id": i, "name": n["name"], "old_country": o.get("new_country", ""), "new_country": n["new_country"],
        "new_source": n["reason"] + (f' via {n["via_parent_brand"]}' if n.get("via_parent_brand") else f' ({n["parents"]})' if n["reason"].startswith("parent") else ""),
        "changed": "yes" if n["new_country"] != o.get("new_country") else "no", "own_hq_in": hq.get(i, ""),
        "db_country": db.get(i, {}).get("country", ""), "db_country_source": "; ".join(ch.get(i, []))})
print(len(ids), "rows;", sum(new[i]["new_country"] != old.get(i, {}).get("new_country") for i in ids), "changed;",
      sum(1 for i in ids if hq.get(i)), "with own hq_in")
