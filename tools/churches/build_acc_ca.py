#!/usr/bin/env python3
"""Anglican Church of Canada parishes.

  ACC_WORK=<dir> python3 tools/churches/build_acc_ca.py
reads ident_2024.csv, ident_2025.csv (CRA charities, OGL-Canada), osm_acc_CA.tsv (OSM, ODbL),
CA_full.txt (GeoNames postal codes, CC BY 4.0); writes parishes_acc_ca.csv.gz (gzip -n -9 pin), jurisdictions_acc.csv, dioceses_acc_ca.csv,
review_acc_ca.csv in ACC_WORK.
"""
import csv, json, re, math, collections, sys, os, unicodedata
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from parse_ql import load
from acc_dioceses_seed import PROVINCES, DIOCESES, SINGLE
os.chdir(os.environ.get('ACC_WORK', '.'))
RET = '2026-11-26'
def write_pin(path, fields, rows):
    """Write a CSV as a deterministic gzip pin (same as `gzip -n -9`, PR #106)."""
    import subprocess
    plain = path[:-3]
    with open(plain, 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=fields, lineterminator='\n'); w.writeheader(); w.writerows(rows)
    subprocess.run(['gzip', '-n', '-9', '-f', plain], check=True)
def nweb(u):
    u = (u or '').split(';')[0].split(' ')[0].strip()
    if u and not re.match(r'^https?://', u, re.I): u = 'https://' + u.lstrip('/')
    return u
def U(s): return unicodedata.normalize('NFKD', s or '').encode('ascii', 'ignore').decode().upper()
pc = {}; cityc = collections.defaultdict(list)
for ln in open('CA_full.txt', encoding='utf-8'):
    p = ln.rstrip('\n').split('\t')
    if len(p) < 11 or not p[9]: continue
    lat, lon = float(p[9]), float(p[10]); pc[p[1].replace(' ', '')] = (lat, lon, p[2]); cityc[(U(p[2]), p[4])].append((lat, lon))
cityc = {k: (sum(a for a, b in v) / len(v), sum(b for a, b in v) / len(v)) for k, v in cityc.items()}
def city_ll(city, prov):
    c = U(city)
    for k in (c, c.replace('ST. ', 'SAINT-').replace('ST ', 'SAINT-'), c.replace('ST. ', 'ST '), c.replace('SAINT-', 'ST-'), c.replace('-', ' '), c.replace(' ', '-')):
        if (k, prov) in cityc: return cityc[(k, prov)]
    hits = [v for (n, p), v in cityc.items() if p == prov and n.startswith(c + ' ')]
    return hits[0] if len(hits) == 1 else None
def tc(s):
    if s and s.upper() == s:
        s = s.title(); s = re.sub(r"'S\b", "'s", s); s = re.sub(r"\b(De|Du|Des|La|Le|Les|Of|The|And|Et|D')\b", lambda m: m.group(1).lower(), s); s = s[0].upper() + s[1:]
    return s
# jurisdictions
jur = [{'church_id': 'church:acc', 'level': 'denomination', 'denomination': 'anglican', 'jurisdiction_kind': '', 'rite': '', 'name': 'Anglican Church of Canada', 'parent_id': '', 'country': 'CA', 'address': '', 'city': '', 'admin1': '', 'lat': '', 'lon': '', 'website': 'https://www.anglican.ca/', 'source_url': 'https://www.anglican.ca/about/ccc/'},
       {'church_id': 'church:acc-gs', 'level': 'national_body', 'denomination': 'anglican', 'jurisdiction_kind': 'national_body', 'rite': '', 'name': 'General Synod of the Anglican Church of Canada', 'parent_id': 'church:acc', 'country': 'CA', 'address': '80 Hayden Street', 'city': 'Toronto', 'admin1': 'ON', 'lat': 43.6703, 'lon': -79.3832, 'website': 'https://www.anglican.ca/', 'source_url': 'https://www.anglican.ca/about/ccc/'}]
for s, n in PROVINCES:
    jur.append({'church_id': 'church:acc-province-' + s, 'level': 'province', 'denomination': 'anglican', 'jurisdiction_kind': 'ecclesiastical_province', 'rite': '', 'name': n, 'parent_id': 'church:acc-gs', 'country': 'CA', 'address': '', 'city': '', 'admin1': '', 'lat': '', 'lon': '', 'website': '', 'source_url': 'https://www.anglican.ca/about/ccc/'})
dioc = {}; anchors = []; miss = []
for slug, name, prov_s, see, sp, cov, keys, anc in DIOCESES:
    did = 'church:acc-' + slug; ll = city_ll(see, sp)
    dioc[did] = {'name': name, 'keys': keys, 'cov': cov.split()}
    jur.append({'church_id': did, 'level': 'diocese', 'denomination': 'anglican', 'jurisdiction_kind': 'indigenous_ministry' if slug == 'mishamikoweesh' else 'diocese', 'rite': '', 'name': name, 'parent_id': 'church:acc-province-' + prov_s, 'country': 'CA', 'address': '', 'city': see, 'admin1': sp,
                'lat': round(ll[0], 5) if ll else '', 'lon': round(ll[1], 5) if ll else '', 'website': '', 'source_url': 'https://www.anglican.ca/about/ccc/'})
    for a in anc:
        c, p = a.rsplit('/', 1); l2 = city_ll(c, p)
        if l2: anchors.append((l2[0], l2[1], p, did))
        else: miss.append(a)
print('anchor towns not found in GeoNames:', miss, file=sys.stderr)
NOTPAR = re.compile(r'FOUNDATION|FONDATION|WOMEN|\bACW\b|SCHOOL|ECOLE|COLLEGE|UNIVERSIT|ACADEMY|SOCIETY OF|SISTERS|BROTHERS|ORDER OF|CEMETER|HOSPITAL|HOME\b|HOMES|MANOR|HOUSING|SEMINAR|RETREAT|CAMP\b|ASSOCIATION|COUNCIL|CENTRE\b|CENTER\b|SERVICES|MINISTRY|MINISTRIES|FUND\b|TRUST|ARCHIVES|MUSEUM|BOOK|PRESS|THRIFT|FOOD|MISSION TO SEAFARERS|SEAFARERS|PRIMATE|PENSION|GUILD|FELLOWSHIP|MOTHERS|CHOIR|MUSIC|ENDOWMENT|BURSARY|PWRDF|DEVELOPMENT|RELIEF|CHAPLAINCY|WYCLIFFE|TRINITY COLLEGE|HURON UNIVERSITY|DAYCARE|DAY CARE|NURSERY|PRESCHOOL')
NOTACC = re.compile(r'ANGLICAN NETWORK IN CANADA|\bANIC\b|ANGLICAN CHURCH IN NORTH AMERICA|\bACNA\b|ANGLICAN CATHOLIC|TRADITIONAL ANGLICAN|REFORMED EPISCOPAL|\bREC\b|CHARISMATIC EPISCOPAL|CONTINUING ANGLICAN|ANGLICAN PROVINCE OF AMERICA|ANGLICAN COALITION|ANGLICAN MISSION IN (THE )?AMERICA|THE ANGLICAN DIOCESE OF CANADA|ANGLICAN DIOCESE OF THE TRINITY|ANGLICAN EXARCHATE|ORTHODOX ANGLICAN')
OTHERDEN = re.compile(r'ORTHODOX|ROMAN CATHOLIC|LUTHERAN|UNITED CHURCH|(?<!JOHN )(?<!JOHN THE )(?<!JOHN THE\s)\bBAPTIST\b|PENTECOST|PRESBYTER|METHODIST|COMMUNITY CHURCH')
PARISHY = re.compile(r'ALL SAINTS|^STE?-|^SAINTE?-|COMMUNAUTE|COMMUNITY|JULIAN|EMMAUS|PARISH|PAROISSE|CHURCH|EGLISE|CHAPEL|CHAPELLE|MISSION|CATHEDRAL|CONGREGATION|^ST[ .]|^SAINT|^STS?\.? |HOLY |CHRIST |TRINITY|INCUMBENT|CHURCHWARDENS|WARDENS|RECTOR')
def diocese_for(t, prov):
    hits = []
    for did, d in dioc.items():
        for k in d['keys']:
            if re.search(r'(DIOCES|SYNOD|BISHOP|DIOCESAN|ANGLICAN|EVEQUE|CHURCH SOCIETY)[^|]{0,60}?\b' + re.escape(k) + r'\b', t):
                hits.append((len(k), did)); break
    if hits:
        hits.sort(reverse=True); return hits[0][1], 'name_of_diocesan_corporation'
    if prov in SINGLE: return 'church:acc-' + SINGLE[prov], 'single_diocese_province'
    return None, ''
def ll_dist(a, b, c, d): return math.hypot((a - c) * 111, (b - d) * 111 * math.cos(math.radians(a)))
def knn(lat, lon, prov, known):
    pts = [(ll_dist(lat, lon, a, b), did) for a, b, p, did in known if prov in dioc[did]['cov']]
    pts.sort()
    if not pts: return None, ''
    if pts[0][0] < 3: return pts[0][1], 'nearest_anchor_town_approx'
    v = collections.Counter(d for _, d in pts[:5]).most_common(1)[0]
    return (v[0] if v[1] >= 3 else pts[0][1]), 'knn_anchor_towns_and_named_parishes_approx'
# OSM
osm = load('osm_acc_CA.tsv')
def nrm(n):
    s = U(n).replace("'", ''); s = re.sub(r"\b(THE|ANGLICAN|EPISCOPAL|CHURCH|PARISH|PAROISSE|EGLISE|LA|LE|DE|DU|DES|OF|ST|STE|SAINT|SAINTE|S|STS|AND|ET|CHAPEL|CHAPELLE|MISSION|INC|CATHEDRAL|IN|CANADA|CONGREGATION|MEMORIAL|INCUMBENT|CHURCHWARDENS|WARDENS)\b", ' ', s)
    return re.sub(r'[^A-Z0-9]', '', s)
og = collections.defaultdict(list); osm_ok = []
for r in osm:
    m = re.match(r'POINT\(([-\d.]+) ([-\d.]+)\)', r['c'])
    if not m or not r['name']: continue
    den = (r['den'] or '').lower(); nmU = U(r['official'] or r['name'])
    if 'anglican_catholic' in den or 'methodist' in den or 'reformed' in den or NOTACC.search(nmU): continue
    if den and 'anglican' not in den and 'episcopal' not in den: continue
    r['lon'], r['lat'] = float(m.group(1)), float(m.group(2)); r['nk'] = nrm(r['official'] or r['name']); osm_ok.append(r)
    og[(int(r['lat'] * 4), int(r['lon'] * 4))].append(r)
used = set()
def match_osm(name, lat, lon, radius_km):
    k = nrm(name); best = None
    if not k: return None
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for r in og[(int(lat * 4) + dx, int(lon * 4) + dy)]:
                if r['o'] in used: continue
                if r['nk'] != k and not (len(k) > 4 and (k in r['nk'] or r['nk'] in k)): continue
                d = ll_dist(lat, lon, r['lat'], r['lon'])
                if d <= radius_km and (best is None or d < best[0]): best = (d, r)
    return best[1] if best else None
cra = {}
for f in ['ident_2024.csv', 'ident_2025.csv']:
    for x in csv.DictReader(open(f, encoding='utf-8', errors='replace')):
        if x['Category'] == '0030' and x['Sub Category'] == '0002': cra[x['BN']] = x
out = []; rej = collections.Counter(); review = []
def disp(acct, legal):
    n = re.sub(r'\s+', ' ', (acct or legal).strip())
    n = re.sub(r"^(THE )?(INCORPORATED )?(SYNOD OF THE DIOCESE OF [A-Z' ]+?|DIOCESAN SYNOD OF [A-Z' ]+?)\s*[-,:]\s*", '', n, flags=re.I)
    n = re.sub(r"^(THE )?(RECTOR AND )?(INCUMBENT AND )?CHURCHWARDENS (OF|AT) (THE )?", '', n, flags=re.I)
    n = re.sub(r"^The Anglican Parish of:? ", 'Anglican Parish of ', n, flags=re.I)
    n = n.strip(' ,-/:')
    up = sum(c.isupper() for c in n); lo = sum(c.islower() for c in n)
    return tc(n.upper()) if (lo == 0 or up > 2 * lo) else n
for bn, x in cra.items():
    if x['Country'] and x['Country'] != 'CA': rej['not_canada'] += 1; continue
    t = U(x['Legal Name']) + ' | ' + U(x['Account Name']); acctU = U(x['Account Name']) or U(x['Legal Name'])
    if NOTACC.search(t) or (OTHERDEN.search(t) and 'ANGLICAN' not in t and 'SYNOD' not in t and 'DIOCES' not in t): rej['not_anglican_church_of_canada'] += 1; review.append(('not_anglican_church_of_canada', bn, x['Legal Name'], x['Account Name'], x['City'], x['Province'])); continue
    if NOTPAR.search(acctU) and not re.search(r'PARISH|PAROISSE|CHURCH|EGLISE|CONGREGATION', acctU): rej['not_a_parish_by_name'] += 1; review.append(('not_a_parish_by_name', bn, x['Legal Name'], x['Account Name'], x['City'], x['Province'])); continue
    bodyish = re.match(r"^(THE )?(LE )?(ANGLICAN )?(INCORPORATED )?(SYNOD|SYNODE|DIOCESAN SYNOD|BISHOP|DIOCESE|ANGLICAN DIOCESE|ECCLESIASTICAL PROVINCE)\b", acctU)
    if bodyish or not PARISHY.search(acctU) or re.search(r'FRIENDS OF|SODALITY|SOCIETY$|ARCHDEACONRY|DEACONS|COMMUNION PARTNERS|FARM', acctU):
        rej['diocesan_body_or_no_parish_words'] += 1; review.append(('diocesan_body_or_no_parish_words', bn, x['Legal Name'], x['Account Name'], x['City'], x['Province'])); continue
    prov = x['Province']; name = disp(x['Account Name'], x['Legal Name'])
    did, meth = diocese_for(t, prov)
    p = (x['Postal Code'] or '').replace(' ', '').upper()
    approx = (pc[p][0], pc[p][1]) if p in pc else city_ll(x['City'], prov)
    lat = lon = None; gq = ''; flags = []; web = ''; osmurl = ''
    if approx:
        o = match_osm(name, approx[0], approx[1], 15)
        if o: lat, lon = o['lat'], o['lon']; gq = 'osm_building_name_match'; used.add(o['o']); web = nweb(o['web'] or o['cweb']); osmurl = o['o']
        elif p in pc: lat, lon = pc[p][0], pc[p][1]; gq = 'postal_code_centroid'
        else: lat, lon = approx; gq = 'city_centroid'
    else: flags.append('not_geocoded')
    if re.search(r'P\.?\s*O\.?\s*BOX|C\.?P\.?\s*\d|CASE POSTALE|BOX \d|RR ?\d|R\.R\.', U(x['Address Line 1'])): flags.append('mailing_address_po_box')
    st = 'parish'
    if re.search(r'CATHEDRAL|CATHEDRALE', acctU): st = 'cathedral'
    elif re.search(r'\bMISSION', acctU) and not re.search(r'PARISH|PAROISSE', acctU): st = 'mission'
    elif re.search(r'CHAPEL|CHAPELLE', acctU) and not re.search(r'PARISH|PAROISSE', acctU): st = 'chapel'
    out.append({'parish_id': 'church:acc-ca-parish-cra-' + bn[:9] + '-' + bn[-4:], 'name': name, 'legal_name': x['Legal Name'].strip(), 'account_name': x['Account Name'].strip(), 'site_type': st,
      'address_1': tc(x['Address Line 1'].strip()), 'address_2': tc(x['Address Line 2'].strip()), 'city': tc(x['City'].strip()), 'province': prov, 'postal_code': (p[:3] + ' ' + p[3:]) if len(p) == 6 else p, 'country': 'CA',
      'lat': round(lat, 6) if lat is not None else '', 'lon': round(lon, 6) if lon is not None else '', 'geocode_quality': gq, 'diocese_id': did or '', 'diocese_method': meth, 'website': web, 'cra_bn': bn, 'osm_match': osmurl,
      'source_name': 'CRA List of charities (T3010 identification, 2024+2025), category 0030 Christianity / 0002 Anglican', 'source_url': 'https://open.canada.ca/data/en/dataset/4b60228a-2b78-45d3-8e05-f7150b8fe8d8',
      'source_license': 'Open Government Licence - Canada' + (' ; coordinates ODbL-1.0 (c) OpenStreetMap contributors' if gq.startswith('osm') else ' ; coordinates GeoNames CC BY 4.0' if gq else ''), 'retrieved_at': RET, 'flags': ';'.join(flags)})
# OSM-only Anglican church buildings (multi-point parishes, or parishes filed under the diocesan synod)
osm_only = 0
for r in osm_ok:
    if r['o'] in used: continue
    nm = r['official'] or r['name']; s = nm.lower()
    if re.match(r'(rectory|hall\b|parish hall|cemetery|church hall)', s): continue
    prov = (r['prov'] or r['state'] or '').upper()[:2]
    if prov not in {'ON', 'QC', 'BC', 'AB', 'SK', 'MB', 'NB', 'NS', 'PE', 'NL', 'YT', 'NT', 'NU'}:
        best = min(((a - r['lat']) ** 2 + (b - r['lon']) ** 2, pv) for (c, pv), (a, b) in cityc.items()); prov = best[1]
    did, meth = diocese_for('ANGLICAN ' + U(nm) + ' ' + U(r['operator'] or '') + ' ' + U(r['diocese'] or ''), prov)
    if meth != 'name_of_diocesan_corporation' and r['diocese']: pass
    st = 'cathedral' if 'cathedral' in s else 'chapel' if re.search(r'\bchap', s) else 'mission' if re.search(r'\bmission', s) else 'parish_church'
    typ, oid = r['o'].split('.org/')[1].split('/'); osm_only += 1
    out.append({'parish_id': f'church:acc-ca-parish-osm-{typ[0]}{oid}', 'name': nm, 'legal_name': '', 'account_name': '', 'site_type': st, 'address_1': ' '.join(v for v in [r['hn'], r['street']] if v), 'address_2': '',
      'city': r['city'], 'province': prov, 'postal_code': r['pc'], 'country': 'CA', 'lat': round(r['lat'], 6), 'lon': round(r['lon'], 6), 'geocode_quality': 'osm_feature', 'diocese_id': did or '', 'diocese_method': meth,
      'website': nweb(r['web'] or r['cweb']), 'cra_bn': '', 'osm_match': r['o'], 'source_name': 'OpenStreetMap (osm2rdf / QLever osm-planet)', 'source_url': r['o'], 'source_license': 'ODbL-1.0 (c) OpenStreetMap contributors', 'retrieved_at': RET,
      'flags': ';'.join(['osm_only_no_cra_parish_match'] + (['denomination_inferred_from_name'] if not r['den'] else []))})
# approximate dioceses: k-nearest among anchor towns and parishes named for their diocese
known = anchors + [(x['lat'], x['lon'], x['province'], x['diocese_id']) for x in out if x['diocese_method'] == 'name_of_diocesan_corporation' and x['lat'] != '']
for x in out:
    if x['diocese_id'] or x['lat'] == '': continue
    x['diocese_id'], x['diocese_method'] = knn(x['lat'], x['lon'], x['province'], known)
for x in out:
    x['diocese_name'] = dioc[x['diocese_id']]['name'] if x['diocese_id'] else ''
    if not x['city'] and x['lat'] != '':
        best = min(((a - x['lat']) ** 2 + ((b - x['lon']) * math.cos(math.radians(x['lat']))) ** 2, c) for (c, pv), (a, b) in cityc.items() if pv == x['province']) if any(pv == x['province'] for (c, pv) in cityc) else None
        if best: x['city'] = tc(best[1]); x['flags'] = ';'.join(filter(None, [x['flags'], 'city_from_nearest_postal_place']))
F = ['parish_id', 'name', 'legal_name', 'account_name', 'site_type', 'address_1', 'address_2', 'city', 'province', 'postal_code', 'country', 'lat', 'lon', 'geocode_quality', 'diocese_id', 'diocese_name', 'diocese_method', 'website', 'cra_bn', 'osm_match', 'source_name', 'source_url', 'source_license', 'retrieved_at', 'flags']
out.sort(key=lambda x: (x['province'], x['diocese_id'], x['city'], x['name'], x['parish_id']))
write_pin('parishes_acc_ca.csv.gz', F, out)
w = csv.DictWriter(open('jurisdictions_acc.csv', 'w', newline=''), fieldnames=list(jur[0].keys()), lineterminator='\n'); w.writeheader(); w.writerows(jur)
with open('review_acc_ca.csv', 'w', newline='') as f:
    ww = csv.writer(f, lineterminator='\n'); ww.writerow(['reason', 'cra_bn', 'legal_name', 'account_name', 'city', 'province']); ww.writerows(review)
print(json.dumps({'cra_entities': len(cra), 'rejected': rej, 'rows': len(out), 'osm_only': osm_only, 'geocode': collections.Counter(x['geocode_quality'] for x in out),
  'method': collections.Counter(x['diocese_method'] for x in out), 'no_diocese': sum(1 for x in out if not x['diocese_id']), 'site_type': collections.Counter(x['site_type'] for x in out),
  'by_prov': collections.Counter(x['province'] for x in out)}, indent=0, default=str))
