#!/usr/bin/env python3
"""Found vs expected congregations per diocese.
  python3 tools/churches/coverage_anglican.py PARISHES.csv[.gz] EXPECTED.json OUT.csv
EXPECTED: {diocese_id: {parishes, source, source_url}}. Parish CSVs may be gzip pins."""
import csv, json, collections, sys, gzip
def text(p): return gzip.open(p, 'rt', newline='') if p.endswith('.gz') else open(p, newline='')
rows = list(csv.DictReader(text(sys.argv[1]))); exp = json.load(open(sys.argv[2]))
c = collections.defaultdict(collections.Counter); names = {}
for x in rows: c[x['diocese_id']][x['site_type']] += 1; names[x['diocese_id']] = x['diocese_name']
out = []
for did in sorted(set(exp) | set(c)):
    n = c[did]; par = n['parish_church'] + n['parish'] + n['cathedral'] + n['mission']; allp = sum(n.values()); e = exp.get(did, {})
    ex = e.get('parishes')
    out.append({'diocese_id': did or '(none)', 'diocese_name': names.get(did, ''), 'expected_congregations': ex if ex is not None else '', 'expected_source': e.get('source_url', ''),
                'found_parishes_and_missions': par, 'found_other_sites': allp - par, 'found_total': allp, 'coverage_pct': round(100 * par / ex, 1) if ex else ''})
out.sort(key=lambda x: (x['coverage_pct'] == '', x['coverage_pct'] if x['coverage_pct'] != '' else 0, x['diocese_id']))
w = csv.DictWriter(open(sys.argv[3], 'w', newline=''), fieldnames=list(out[0].keys()), lineterminator='\n'); w.writeheader(); w.writerows(out)
E = [x for x in out if x['expected_congregations'] != '']
te = sum(x['expected_congregations'] for x in E); tf = sum(x['found_parishes_and_missions'] for x in E)
b = collections.Counter('<50' if x['coverage_pct'] < 50 else '50-80' if x['coverage_pct'] < 80 else '80-100' if x['coverage_pct'] <= 100 else '>100' for x in E)
print(json.dumps({'dioceses_with_expected': len(E), 'expected': te, 'found': tf, 'pct': round(100 * tf / te, 1), 'buckets': b, 'lowest': [(x['diocese_id'].split(':')[1], x['expected_congregations'], x['found_parishes_and_missions']) for x in E[:10]], 'no_expected': [x['diocese_id'] for x in out if x['expected_congregations'] == '']}))
