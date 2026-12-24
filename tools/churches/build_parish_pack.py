#!/usr/bin/env python3
"""Static parish pack for the Dex map (dex191 "Church" layer). No database or snapshot export needed.

  python3 tools/churches/build_parish_pack.py [OUT_DIR]      # default app/public/packs
writes OUT_DIR/parishes.<sha8>.json and the tiny manifest OUT_DIR/parishes.json from the gzip pins
  data/churches/rcc/parishes_rcc_{us,ca}.csv.gz           (Roman Catholic, PR #104/#106)
  data/churches/anglican/parishes_{tec_us,acc_ca}.csv.gz  (Episcopal / Anglican, phase 2)
A missing pin is an error: the pack must hold every denomination the manifest names.
Output is deterministic (sorted rows, no timestamps), so a rebuild from the same pins is byte-identical.

Pack v2, columnar, coordinates as integers (degrees * 1e5) delta-encoded in row order:
  {"v":2,"sc":100000,"attribution":[...],"den":[...],"gs":[geo keys],"dio":[diocese names],
   "n":[names],"c":[cities],"g":[gs idx],"e":[den idx],"d":[dio idx or -1],"dx":[...],"dy":[...],"w":[website or ""]}
gs keys match the app's geo filter i.gs: two-digit state FIPS for the US, "ca-xx" for Canada.
Manifest: {"v":2,"file":"parishes.<sha8>.json","n":rows,"by":{den:rows},"gs":{gs:rows},"skipped":[ids with no state]}.
The layer is ODbL (OpenStreetMap-derived); show "(c) OpenStreetMap contributors" with it.
"""
import csv, gzip, hashlib, json, os, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PINS = [('rcc', 'data/churches/rcc/parishes_rcc_us.csv.gz'), ('rcc', 'data/churches/rcc/parishes_rcc_ca.csv.gz'),
        ('episcopal', 'data/churches/anglican/parishes_tec_us.csv.gz'), ('anglican', 'data/churches/anglican/parishes_acc_ca.csv.gz')]
DEN = ['rcc', 'episcopal', 'anglican']
FIPS = {'AL': '01', 'AK': '02', 'AZ': '04', 'AR': '05', 'CA': '06', 'CO': '08', 'CT': '09', 'DE': '10', 'DC': '11', 'FL': '12', 'GA': '13',
        'HI': '15', 'ID': '16', 'IL': '17', 'IN': '18', 'IA': '19', 'KS': '20', 'KY': '21', 'LA': '22', 'ME': '23', 'MD': '24', 'MA': '25',
        'MI': '26', 'MN': '27', 'MS': '28', 'MO': '29', 'MT': '30', 'NE': '31', 'NV': '32', 'NH': '33', 'NJ': '34', 'NM': '35', 'NY': '36',
        'NC': '37', 'ND': '38', 'OH': '39', 'OK': '40', 'OR': '41', 'PA': '42', 'RI': '44', 'SC': '45', 'SD': '46', 'TN': '47', 'TX': '48',
        'UT': '49', 'VT': '50', 'VA': '51', 'WA': '53', 'WV': '54', 'WI': '55', 'WY': '56', 'AS': '60', 'GU': '66', 'MP': '69', 'PR': '72', 'VI': '78'}
ATTRIBUTION = ['(c) OpenStreetMap contributors, ODbL 1.0',
               'Contains information licensed under the Open Government Licence - Canada (CRA List of charities)',
               'GeoNames postal codes, CC BY 4.0', 'IRS Exempt Organizations Business Master File; U.S. Census Bureau (public domain)']
def text(p):
    return gzip.open(p, 'rt', encoding='utf-8', newline='') if p.endswith('.gz') else open(p, encoding='utf-8', newline='')
def build():
    rows = []; skipped = []
    for den, rel in PINS:
        for r in csv.DictReader(text(os.path.join(ROOT, rel))):
            if r['lat'] == '' or r['lon'] == '': continue
            a1 = (r.get('state') or r.get('province') or '').upper()
            gs = ('ca-' + a1.lower()) if r['country'] == 'CA' else FIPS.get(a1, '') or r.get('county_fips', '')[:2]
            if not gs:  # no state and no county (e.g. a point offshore): kept out of the pack, counted
                skipped.append(r['parish_id']); continue
            rows.append((gs, round(float(r['lon']) * 1e5), round(float(r['lat']) * 1e5), den, ' '.join(r['name'].split()),
                         ' '.join(r['city'].split()), ' '.join(r.get('diocese_name', '').split()), r['website'] if r['website'].startswith(('http://', 'https://')) else '', r['parish_id']))
    rows.sort()
    gsl = sorted({r[0] for r in rows}); gi = {s: i for i, s in enumerate(gsl)}
    dio = sorted({r[6] for r in rows if r[6]}); di = {s: i for i, s in enumerate(dio)}
    px = py = 0; dx = []; dy = []
    for r in rows:
        dx.append(r[1] - px); dy.append(r[2] - py); px, py = r[1], r[2]
    pack = {'v': 2, 'sc': 100000, 'attribution': ATTRIBUTION, 'den': DEN, 'gs': gsl, 'dio': dio,
            'n': [r[4] for r in rows], 'c': [r[5] for r in rows], 'g': [gi[r[0]] for r in rows], 'e': [DEN.index(r[3]) for r in rows],
            'd': [di.get(r[6], -1) for r in rows], 'dx': dx, 'dy': dy, 'w': [r[7] for r in rows]}
    body = json.dumps(pack, separators=(',', ':'), ensure_ascii=False).encode()
    by = {d: sum(1 for r in rows if r[3] == d) for d in DEN}
    per = {}
    for r in rows: per[r[0]] = per.get(r[0], 0) + 1
    name = f'parishes.{hashlib.sha256(body).hexdigest()[:8]}.json'
    man = {'v': 2, 'file': name, 'n': len(rows), 'by': by, 'gs': dict(sorted(per.items())), 'skipped': sorted(skipped)}
    return name, body, (json.dumps(man, separators=(',', ':')) + '\n').encode()
if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'app', 'public', 'packs')
    os.makedirs(out, exist_ok=True)
    name, body, man = build()
    for f in os.listdir(out):
        if f.startswith('parishes.') and f.endswith('.json') and f not in (name, 'parishes.json'): os.remove(os.path.join(out, f))
    open(os.path.join(out, name), 'wb').write(body); open(os.path.join(out, 'parishes.json'), 'wb').write(man)
    print(json.dumps({'file': name, 'bytes': len(body), 'gz_bytes': len(gzip.compress(body, 9, mtime=0)), **json.loads(man)}))
