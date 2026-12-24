#!/usr/bin/env python3
"""Select Episcopal congregations from the IRS EO BMF extract (public domain).

  python3 tools/churches/extract_tec_bmf.py eo1.csv eo2.csv eo3.csv eo4.csv > bmf_tec.csv
  (https://www.irs.gov/pub/irs-soi/eo1.csv ... eo4.csv)

Rule: 501(c)(3) (SUBSECTION 03) and either the name says EPISCOPAL (not Methodist/AME/Reformed/
Charismatic Episcopal), or the org sits under a TEC diocesan group exemption (GROUP in TEC_GROUPS,
learned as groups where most members are named Episcopal) with a congregation-like name.
Then geocode STREET/CITY/STATE/ZIP with the Census batch geocoder (geocoding.geo.census.gov,
geographies/addressbatch, Public_AR_Current) -> geo_out.csv. build_tec_us.py does the rest.

NOTE: the 2026-11-26 build used an interactive selection of 2,036 rows (pinned raw input bmf_tec.csv.gz,
see data/churches/anglican/README.md "Raw inputs"). This script is the written-down rule; on the same
BMF it returns 2,268 rows, 1,958 of them shared. Re-runs should use it and review the diff.
"""
import csv, re, sys, collections
NOT = re.compile(r'METHODIST|\bA\s*M\s*E\b|\bC\s*M\s*E\b|AFRICAN|REFORMED EPISCOPAL|CHARISMATIC EPISCOPAL|ZION EPISCOPAL METH', re.I)
CONG = re.compile(r'\b(CHURCH|PARISH|CHAPEL|CATHEDRAL|MISSION|ST|SAINT|SAINTS|TRINITY|CHRIST|GRACE|EPIPHANY|ADVENT|ASCENSION|REDEEMER|GOOD SHEPHERD|HOLY|EMMANUEL|IMMANUEL|CALVARY|MESSIAH|INCARNATION|TRANSFIGURATION|RESURRECTION|NATIVITY|ATONEMENT)\b')
NONCONG = re.compile(r'\b(SCHOOL|ACADEMY|FOUNDATION|ENDOWMENT|TRUST|HOUSING|HOMES?|DAY CARE|PRESCHOOL|NURSERY|CEMETERY|CAMP|CONFERENCE CENTER|AUXILIARY|GUILD|ALUMNI|FUND|SOCIETY|DIOCESE|DIOCESAN|COMMUNITY SERVICES)\b')
rows = []
for f in sys.argv[1:]:
    rows += [r for r in csv.DictReader(open(f, encoding='latin-1')) if r['SUBSECTION'] == '03']
ep = lambda r: 'EPISCOPAL' in (r['NAME'] + ' ' + r['SORT_NAME']).upper() and not NOT.search(r['NAME'] + ' ' + r['SORT_NAME'])
g_all = collections.Counter(r['GROUP'] for r in rows if r['GROUP'] != '0000')
g_ep = collections.Counter(r['GROUP'] for r in rows if r['GROUP'] != '0000' and ep(r))
TEC_GROUPS = {g for g, n in g_ep.items() if n >= 5 and n / g_all[g] >= 0.5}
out = [r for r in rows if (ep(r) and not NONCONG.search(r['NAME'])) or
       (r['GROUP'] in TEC_GROUPS and r['FOUNDATION'] in ('10', '11') and CONG.search(r['NAME']) and not NONCONG.search(r['NAME']) and not NOT.search(r['NAME']))]
w = csv.DictWriter(sys.stdout, fieldnames=list(out[0].keys()), lineterminator='\n'); w.writeheader(); w.writerows(out)
print(f'{len(out)} rows; TEC groups: {sorted(TEC_GROUPS)}', file=sys.stderr)
