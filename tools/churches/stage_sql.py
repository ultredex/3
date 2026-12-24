#!/usr/bin/env python3
"""Emit SQL that (re)creates and fills the dex_stage tables read by migrations 0014/0015.

  python3 tools/churches/stage_sql.py jurisdictions | psql "$NONPROD_URL"
  python3 tools/churches/stage_sql.py parishes      | psql "$NONPROD_URL"
  python3 tools/churches/stage_sql.py parishes --chunks DIR   # one statement per file (for one-statement runners)

Only stages data; the migrations do the dex.* writes. Drop dex_stage after the migration is verified.
"""
import csv, gzip, os, sys
D = os.path.join(os.path.dirname(__file__), '..', '..', 'data', 'churches', 'rcc')
def text(p):
    """Pinned inputs are deterministic gzip (gzip -n -9, PR #106); plain CSV still works."""
    return gzip.open(p, 'rt', encoding='utf-8', newline='') if p.endswith('.gz') else open(p, encoding='utf-8', newline='')
def q(v):
    return "'" + str(v or '').replace("'", "''") + "'"
def num(v):
    return 'NULL' if v in (None, '') else str(float(v))
JUR_COLS = ['church_id','level','denomination','jurisdiction_kind','rite','name','parent_id','country','address','city','admin1','lat','lon','website','source_url']
PAR_COLS = ['parish_id','name','site_type','rite','address_1','address_2','city','admin1','postal_code','country','lat','lon','county_fips','diocese_id','diocese_method','website','confidence','flags','source_url','source_license','osm_url','cra_bn']
DDL = {
 'jurisdictions': "DO $d$ BEGIN CREATE SCHEMA IF NOT EXISTS dex_stage; DROP TABLE IF EXISTS dex_stage.church_jurisdiction; CREATE TABLE dex_stage.church_jurisdiction (" + ", ".join(c + (' float8' if c in ('lat','lon') else " text NOT NULL DEFAULT ''") for c in JUR_COLS) + "); END $d$;",
 'parishes': "DO $d$ BEGIN CREATE SCHEMA IF NOT EXISTS dex_stage; DROP TABLE IF EXISTS dex_stage.rcc_parish; CREATE TABLE dex_stage.rcc_parish (" + ", ".join(c + (' float8 NOT NULL' if c in ('lat','lon') else " text NOT NULL DEFAULT ''") for c in PAR_COLS) + "); END $d$;",
}
def jur_rows():
    for r in csv.DictReader(text(os.path.join(D, 'jurisdictions_rcc.csv'))):
        yield [r.get(c, '') for c in JUR_COLS]
def par_rows():
    for f, cc in (('parishes_rcc_us.csv.gz', 'US'), ('parishes_rcc_ca.csv.gz', 'CA')):
        for r in csv.DictReader(text(os.path.join(D, f))):
            if r['lat'] == '' or r['lon'] == '': continue
            yield [r['parish_id'], r['name'], r['site_type'], r['rite'], r.get('address_1',''), r.get('address_2',''), r['city'],
                   r.get('state') or r.get('province',''), r['postal_code'], cc, r['lat'], r['lon'], r.get('county_fips',''), r['diocese_id'],
                   r['diocese_method'], r['website'], r.get('confidence',''), r['flags'], r['source_url'], r['source_license'],
                   r.get('osm_match','') or (r['source_url'] if 'openstreetmap' in r['source_url'] else ''), r.get('cra_bn','')]
def stmts(kind, size=2500):
    table, cols, rows = (('dex_stage.church_jurisdiction', JUR_COLS, list(jur_rows())) if kind == 'jurisdictions'
                         else ('dex_stage.rcc_parish', PAR_COLS, list(par_rows())))
    yield DDL[kind]
    for i in range(0, len(rows), size):
        vals = ",\n".join("(" + ",".join(num(v) if c in ('lat','lon') else q(v) for c, v in zip(cols, r)) + ")" for r in rows[i:i+size])
        yield f"INSERT INTO {table} ({','.join(cols)}) VALUES\n{vals};"
if __name__ == '__main__':
    kind = sys.argv[1]
    if '--chunks' in sys.argv:
        out = sys.argv[sys.argv.index('--chunks') + 1]; os.makedirs(out, exist_ok=True)
        for i, s in enumerate(stmts(kind)):
            open(os.path.join(out, f'{kind}_{i:03d}.sql'), 'w', encoding='utf-8').write(s)
    else:
        for s in stmts(kind): print(s)
