#!/usr/bin/env python3
"""jurisdictions_anglican.csv for migration 0016: every Episcopal Church row of churches_all.csv
(ge0r9b/v3 dex/churches-handoff @047bbe86), TEC dioceses missing there (build_tec_us.py ADDED),
and the Anglican Church of Canada rows written by build_acc_ca.py.
  CHURCHES_ALL=<churches_all.csv> python3 tools/churches/build_anglican_jurisdictions.py WORK_DIR"""
import csv, os, sys
W = sys.argv[1]
COLS = ['church_id', 'level', 'denomination', 'jurisdiction_kind', 'rite', 'name', 'parent_id', 'country', 'address', 'city', 'admin1', 'lat', 'lon', 'website', 'source_url']
out = []
for x in csv.DictReader(open(os.environ.get('CHURCHES_ALL', 'churches_all.csv'), encoding='utf-8')):
    if x['denomination'] != 'episcopal': continue
    out.append({'church_id': x['church_id'], 'level': x['level'], 'denomination': 'episcopal', 'jurisdiction_kind': x['jurisdiction_kind'], 'rite': '', 'name': ' '.join(x['name'].split()),
                'parent_id': x['parent_id'], 'country': x['country'], 'address': x['address_1'], 'city': x['city'], 'admin1': x['state'], 'lat': x['lat'], 'lon': x['lon'], 'website': x['website'], 'source_url': x['source_url']})
for x in csv.DictReader(open(os.path.join(W, 'dioceses_tec_us_added.csv'), encoding='utf-8')):
    out.append({'church_id': x['church_id'], 'level': 'diocese', 'denomination': 'episcopal', 'jurisdiction_kind': 'diocese', 'rite': '', 'name': x['name'], 'parent_id': x['parent_id'], 'country': 'US',
                'address': '', 'city': x['city'], 'admin1': x['state'], 'lat': '', 'lon': '', 'website': x['website'], 'source_url': x['source_url']})
for x in csv.DictReader(open(os.path.join(W, 'jurisdictions_acc.csv'), encoding='utf-8')):
    out.append({c: x.get(c, '') for c in COLS})
ids = [x['church_id'] for x in out]; assert len(ids) == len(set(ids)), 'duplicate church_id'
known = set(ids)
for x in out: assert not x['parent_id'] or x['parent_id'] in known, x
w = csv.DictWriter(open(os.path.join(W, 'jurisdictions_anglican.csv'), 'w', newline='', encoding='utf-8'), fieldnames=COLS, lineterminator='\n'); w.writeheader(); w.writerows(out)
print(len(out), 'jurisdictions')
