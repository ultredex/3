#!/usr/bin/env python3
"""Emit SQL that (re)creates and fills the dex_stage tables read by migrations 0016/0017.

  python3 tools/churches/stage_anglican_sql.py jurisdictions | psql "$NONPROD_URL"
  python3 tools/churches/stage_anglican_sql.py parishes      | psql "$NONPROD_URL"
  python3 tools/churches/stage_anglican_sql.py parishes --chunks DIR   # one statement per file

Reads data/churches/anglican/ (parish tables are gzip pins). Only stages data; the migrations do
the dex.* writes. Drop schema dex_stage after the migration is verified.
"""
import csv, gzip, os, sys
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'data', 'churches', 'anglican')
def text(p): return gzip.open(p, 'rt', newline='', encoding='utf-8') if p.endswith('.gz') else open(p, newline='', encoding='utf-8')
def q(v): return "'" + str(v or '').replace("'", "''") + "'"
def num(v): return 'NULL' if v in (None, '') else str(float(v))
JUR_COLS = ['church_id','level','denomination','jurisdiction_kind','rite','name','parent_id','country','address','city','admin1','lat','lon','website','source_url']
PAR_COLS = ['parish_id','denomination','name','site_type','address_1','address_2','city','admin1','postal_code','country','lat','lon','county_fips','diocese_id','diocese_method','website','confidence','flags','source_url','source_license','osm_url','cra_bn','irs_ein','geocode_quality']
def ddl(table, cols, ll_null):
    return ("DO $d$ BEGIN CREATE SCHEMA IF NOT EXISTS dex_stage; DROP TABLE IF EXISTS " + table + "; CREATE TABLE " + table + " (" +
            ", ".join(c + ((' float8' if ll_null else ' float8 NOT NULL') if c in ('lat','lon') else " text NOT NULL DEFAULT ''") for c in cols) + "); END $d$;")
def jur_rows():
    for r in csv.DictReader(text(os.path.join(D, 'jurisdictions_anglican.csv'))): yield [r.get(c, '') for c in JUR_COLS]
def par_rows():
    for f, cc, den in (('parishes_tec_us.csv.gz', 'US', 'episcopal'), ('parishes_acc_ca.csv.gz', 'CA', 'anglican')):
        for r in csv.DictReader(text(os.path.join(D, f))):
            if r['lat'] == '' or r['lon'] == '': continue
            yield [r['parish_id'], den, r['name'], r['site_type'], r.get('address_1',''), r.get('address_2',''), r['city'], r.get('state') or r.get('province',''), r['postal_code'], cc,
                   r['lat'], r['lon'], r.get('county_fips',''), r['diocese_id'], r['diocese_method'], r['website'], r.get('confidence',''), r['flags'], r['source_url'], r['source_license'],
                   r.get('osm_url') or r.get('osm_match',''), r.get('cra_bn',''), r.get('irs_ein',''), r.get('geocode_quality','')]
def stmts(kind, size=2000):
    if kind == 'jurisdictions': table, cols, rows, ln = 'dex_stage.anglican_jurisdiction', JUR_COLS, list(jur_rows()), True
    else: table, cols, rows, ln = 'dex_stage.anglican_parish', PAR_COLS, list(par_rows()), False
    yield ddl(table, cols, ln)
    for i in range(0, len(rows), size):
        vals = ",\n".join("(" + ",".join(num(v) if c in ('lat','lon') else q(v) for c, v in zip(cols, r)) + ")" for r in rows[i:i+size])
        yield f"INSERT INTO {table} ({','.join(cols)}) VALUES\n{vals};"
if __name__ == '__main__':
    kind = sys.argv[1]
    if '--chunks' in sys.argv:
        out = sys.argv[sys.argv.index('--chunks') + 1]; os.makedirs(out, exist_ok=True)
        for i, s in enumerate(stmts(kind)): open(os.path.join(out, f'{kind}_{i:03d}.sql'), 'w', encoding='utf-8').write(s)
    else:
        for s in stmts(kind): print(s)
