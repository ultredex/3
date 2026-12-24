#!/usr/bin/env python3
"""Episcopal Church (TEC) congregations in the United States.

  TEC_WORK=<dir> CHURCHES_ALL=<churches_all.csv> python3 tools/churches/build_tec_us.py
writes parishes_tec_us.csv.gz (gzip -n -9 pin), review_tec_us.csv, dioceses_tec_us_added.csv in TEC_WORK.

Inputs in TEC_WORK (see data/churches/anglican/README.md):
  osm_tec_US.tsv            QLever osm-planet result of queries/osm_episcopal_anglican_us.rq (ODbL)
  dioceses-counties.xml     marnanel/dioceses county->TEC diocese list (public domain)
  navajo.geojson            Census TIGERweb Navajo Nation Reservation (public domain)
  bmf_tec.csv, geo_out.csv  IRS EO BMF rows (public domain) + Census batch geocoder output
  2024_Gaz_zcta_national.txt, 2024_Gaz_place_national.txt, cty/cb_2024_us_county_500k.*  (Census, public domain)
"""
import csv, json, re, math, collections, sys, os
import xml.etree.ElementTree as ET
import shapefile
from shapely.geometry import shape, Point
from shapely.strtree import STRtree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from parse_ql import load
W = os.environ.get('TEC_WORK', '.'); os.chdir(W)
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
base = {x['church_id']: x for x in csv.DictReader(open(os.environ.get('CHURCHES_ALL', '/workspace/churches/churches_all.csv'))) if x['denomination'] == 'episcopal'}
# dioceses that TEC lists in its 2023 table but churches_all.csv lacks
ADDED = [
  {'church_id': 'church:tec-bethlehem', 'level': 'diocese', 'denomination': 'episcopal', 'name': 'Episcopal Diocese of Bethlehem', 'parent_id': 'church:tec-province-iii',
   'country': 'US', 'state': 'PA', 'city': 'Bethlehem', 'states_covered': 'PA', 'website': 'https://www.diobeth.org/', 'source_url': 'https://www.episcopalassetmap.org/dioceses'},
]
for a in ADDED: base[a['church_id']] = a
# marnanel ids -> churches_all ids (mergers: Great Lakes 2025, Wisconsin 2024, Susquehanna = Central PA renamed 2024,
# Quincy merged into Chicago 2013, Fort Worth reunited with Northwest Texas 2022, Oregon renamed Western Oregon)
ALIAS = {'easternmichigan': 'great-lakes', 'westernmichigan': 'great-lakes', 'eauclaire': 'wisconsin', 'fonddulac': 'wisconsin', 'milwaukee': 'wisconsin',
         'centralpennsylvania': 'susquehanna', 'quincy': 'chicago', 'fortworth': 'northwest-texas', 'oregon': 'western-oregon'}
def did_of(mid):
    if mid in ALIAS: return 'church:tec-' + ALIAS[mid]
    for k in base:
        if k.replace('church:tec-', '').replace('-', '') == mid: return k
    return None
x2d = {}; unm = []
for d in ET.parse('dioceses-counties.xml').getroot().iter('diocese'):
    k = did_of(d.get('id'))
    if not k: unm.append(d.get('id')); continue
    for c in d.iter('county'):
        if k not in x2d.setdefault(c.get('fips'), []): x2d[c.get('fips')].append(k)
# the marnanel list puts Lafayette Parish, LA in both Louisiana dioceses; it is in Western Louisiana
x2d['22055'] = ['church:tec-western-louisiana']
print('unmapped marnanel dioceses:', unm, 'multi-diocese counties:', {k: v for k, v in x2d.items() if len(v) > 1}, file=sys.stderr)
nav = shape(json.load(open('navajo.geojson'))['features'][0]['geometry']).buffer(0)
sf = shapefile.Reader('cty/cb_2024_us_county_500k'); flds = [f[0] for f in sf.fields[1:]]
cpolys = []; cmeta = []
for sr in sf.iterShapeRecords(): cpolys.append(shape(sr.shape.__geo_interface__)); cmeta.append(dict(zip(flds, sr.record)))
ctree = STRtree(cpolys)
def county(lon, lat):
    p = Point(lon, lat); ci = [i for i in ctree.query(p) if cpolys[i].contains(p)]
    if ci: return cmeta[ci[0]]
    i = ctree.nearest(p)
    return cmeta[i] if cpolys[i].distance(p) < 0.05 else None
STATE_DIO = {'PR': 'church:tec-puerto-rico', 'VI': 'church:tec-virgin-islands'}
def diocese(lon, lat, cm, st):
    if nav.contains(Point(lon, lat)): return 'church:tec-navajoland', 'navajo_nation_polygon'
    g = cm['GEOID'] if cm else ''
    c = x2d.get(g, [])
    if len(c) == 1: return c[0], 'county_crosswalk'
    if g == '06085': return ('church:tec-california' if lat > 37.36 and lon < -122.02 else 'church:tec-el-camino-real'), 'split_county_rule_approx'
    if g == '06065': return ('church:tec-san-diego' if lon > -116.75 else 'church:tec-los-angeles'), 'split_county_rule_approx'
    if st in STATE_DIO: return STATE_DIO[st], 'territory'
    one = [k for k, v in base.items() if v.get('level') == 'diocese' and v.get('states_covered') == st]
    if len(one) == 1: return one[0], 'single_diocese_state'
    return '', ''
places = collections.defaultdict(list)
for r in csv.DictReader(open('2024_Gaz_place_national.txt'), delimiter='\t'):
    r = {k.strip(): v.strip() for k, v in r.items()}
    nm = re.sub(r' (city|town|village|CDP|borough|municipality|city and borough|consolidated government.*|metro government.*|unified government.*|urban county|plantation|comunidad|zona urbana)$', '', r['NAME'])
    places[r['USPS']].append((float(r['INTPTLAT']), float(r['INTPTLONG']), nm))
def nearest_place(st, lat, lon):
    best = None
    for a, b, n in places.get(st, []):
        d = (a - lat) ** 2 + ((b - lon) * math.cos(math.radians(lat))) ** 2
        if best is None or d < best[0]: best = (d, n)
    return best[1] if best else ''
zcta = {}
for r in csv.DictReader(open('2024_Gaz_zcta_national.txt'), delimiter='\t'):
    r = {k.strip(): v.strip() for k, v in r.items()}; zcta[r['GEOID']] = (float(r['INTPTLAT']), float(r['INTPTLONG']))
NOTDEN = re.compile(r'methodist|zion|reformed|union_american|unitarian|anglican_catholic|charismatic|polish|old_catholic|orthodox', re.I)
NOTNAME = re.compile(r'methodist|\bA\.?\s?M\.?\s?E\.?\b|\bC\.?\s?M\.?\s?E\.?\b|reformed episcopal|charismatic episcopal|anglican church in north america|\bACNA\b|anglican catholic|anglican province of america|orthodox anglican|traditional anglican|continuing anglican|united episcopal church|church of england in america|evangelical episcopal|free church of england|holiness|(?<!the )baptist\b|presbyterian|lutheran|(?<!anglo-)catholic church|pentecost|church of god|kingdom hall|apostolic', re.I)
def site_type(n, bld='', pow_=''):
    s = n.lower()
    if re.search(r'\bcathedral\b', s) or bld == 'cathedral': return 'cathedral'
    if re.search(r'\b(hospital|medical|nursing|hospice|retirement|senior|manor|care center|home\b)', s): return 'institutional_chapel'
    if re.search(r'\b(school|academy|university|college|campus|seminary|prep\b|preparatory|canterbury)', s): return 'institutional_chapel'
    if re.search(r'\b(abbey|monastery|convent|priory|friary|sisters|brothers|community of|order of|retreat|conference center|camp\b)', s): return 'religious_house'
    if re.search(r'\bcemetery|mausoleum', s): return 'cemetery_chapel'
    if re.search(r'\bmission\b|\bmisi[oó]n\b', s): return 'mission'
    if bld == 'chapel' or pow_ == 'chapel' or re.search(r'\b(chapel|capilla|oratory)\b', s): return 'chapel'
    return 'parish_church'
STOP = r'the|protestant|episcopal|episcopalian|church|parish|of|in|inc|incorporated|and|at|on|iglesia|episcopal|episcopalia|la|el|de|del|mission|chapel|memorial|congregation|vestry|wardens|rector|corporation'
def norm(n):
    s = n.lower().replace("'", '').replace('’', '')
    s = re.sub(r'\b(saint|san|santa|santo|st|sts|ste)\b\.?', 'st', s)
    s = re.sub(r'\b(' + STOP + r')\b', ' ', s)
    return re.sub(r'[^a-z0-9]', '', s)
def nice(n):
    t = ' '.join(w.capitalize() if not re.match(r'^(of|the|and|in|by|on|at)$', w.lower()) else w.lower() for w in n.split())
    t = re.sub(r'\bSt\b\.?', 'St.', t); t = re.sub(r"\bSt\. (\w+)s\b(?! )", lambda m: m.group(0), t)
    return t[0].upper() + t[1:] if t else t
rows = load('osm_tec_US.tsv')
out = []; rej = collections.Counter(); review = []
for r in rows:
    m = re.match(r'POINT\(([-\d.]+) ([-\d.]+)\)', r['c'])
    if not m: rej['no_geom'] += 1; continue
    lon, lat = float(m.group(1)), float(m.group(2))
    den = (r['den'] or '').lower().strip(); name = (r['official'] or r['name'] or '').strip()
    if not name: rej['no_name'] += 1; continue
    txt = ' '.join([name, r['operator'] or '', r['diocese'] or ''])
    if NOTDEN.search(den) or NOTNAME.search(name): rej['other_denomination'] += 1; review.append(('other_denomination', r['o'], name, den, r['city'], r['state'])); continue
    if den in ('episcopal', 'episcopal;lutheran', 'episcopal;anglican'): conf = 'high'; flags = []
    elif 'anglican' in den:
        if re.search(r'episcopal', txt, re.I): conf = 'high'; flags = ['anglican_tag_episcopal_name']
        elif re.search(r'anglican', txt, re.I): rej['anglican_not_tec'] += 1; review.append(('anglican_name_likely_acna_or_continuing', r['o'], name, den, r['city'], r['state'])); continue
        else: conf = 'medium'; flags = ['anglican_tag_assumed_tec']
    elif den == '' and re.search(r'episcopal', name, re.I): conf = 'medium'; flags = ['denomination_inferred_from_name']
    else: rej['not_tec'] += 1; continue
    cm = county(lon, lat)
    st = cm['STUSPS'] if cm else (r['state'] or '').upper()[:2]
    if not cm: flags.append('outside_us_county_polygons')
    d, meth = diocese(lon, lat, cm, st)
    city = r['city']
    if not city and st:
        city = nearest_place(st, lat, lon)
        if city: flags.append('city_from_nearest_census_place')
    osm = r['o'].replace('https://www.openstreetmap.org/', ''); typ, oid = osm.split('/')
    out.append({'parish_id': f'church:tec-us-parish-osm-{typ[0]}{oid}', 'name': name, 'site_type': site_type(name, r['bld'], r['pow']), 'address_1': ' '.join(x for x in [r['hn'], r['street']] if x),
        'city': city, 'state': st, 'postal_code': r['pc'][:10], 'country': 'US', 'lat': round(lat, 6), 'lon': round(lon, 6), 'geocode_quality': 'osm_feature',
        'county_fips': cm['GEOID'] if cm else '', 'diocese_id': d, 'diocese_name': base[d]['name'] if d else '', 'diocese_method': meth,
        'website': nweb(r['web'] or r['cweb']), 'phone': r['phone'], 'wikidata': r['wd'], 'irs_ein': '', 'osm_url': 'https://www.openstreetmap.org/' + osm,
        'source_name': 'OpenStreetMap (osm2rdf / QLever osm-planet)', 'source_url': 'https://www.openstreetmap.org/' + osm,
        'source_license': 'ODbL-1.0 (c) OpenStreetMap contributors', 'retrieved_at': RET, 'confidence': conf, 'flags': ';'.join(flags),
        '_n': sum(1 for v in r.values() if v) - (100 if conf == 'medium' else 0), '_k': norm(name)})
# OSM self-dedupe: same normalized name within 300 m, or anything within 15 m
out.sort(key=lambda x: -x['_n'])
keep = []; grid = collections.defaultdict(list); dups = 0
def near(x, rad_cells=1):
    gx, gy = int(x['lat'] * 100), int(x['lon'] * 100)
    for dx in range(-rad_cells, rad_cells + 1):
        for dy in range(-rad_cells, rad_cells + 1):
            for y in grid[(gx + dx, gy + dy)]:
                yield y, math.hypot((y['lat'] - x['lat']) * 111000, (y['lon'] - x['lon']) * 111000 * math.cos(math.radians(x['lat'])))
for x in out:
    hit = next((y for y, dm in near(x) if (y['_k'] == x['_k'] and dm < 300) or dm < 15), None)
    if hit:
        dups += 1
        for f in ('address_1', 'city', 'postal_code', 'website', 'phone', 'wikidata'):
            if not hit[f] and x[f]: hit[f] = x[f]
        hit['flags'] = ';'.join(filter(None, [hit['flags'], 'merged:' + x['source_url'].split('.org/')[1]])); continue
    keep.append(x); grid[(int(x['lat'] * 100), int(x['lon'] * 100))].append(x)
# IRS BMF supplement
geo = {r[0]: r for r in csv.reader(open('geo_out.csv'))}
bmf_added = bmf_matched = 0; bmf_rej = collections.Counter()
byk = collections.defaultdict(list)
for y in keep: byk[y['_k']].append(y)
for b in csv.DictReader(open('bmf_tec.csv')):
    disp = b['_disp']; k = norm(disp)
    g = geo.get(b['EIN']); lat = lon = None; q = ''
    if g and g[2] in ('Match', 'Tie') and len(g) > 5 and g[5]:
        lon, lat = map(float, g[5].split(',')); q = 'census_address_match'
    elif b['ZIP'][:5] in zcta:
        lat, lon = zcta[b['ZIP'][:5]]; q = 'zcta_centroid'
    if lat is None: bmf_rej['no_geocode'] += 1; continue
    lim = 2500 if q == 'census_address_match' else 12000
    cand = [y for y in byk.get(k, []) if math.hypot((y['lat'] - lat) * 111000, (y['lon'] - lon) * 111000 * math.cos(math.radians(lat))) < lim]
    if not k: bmf_rej['empty_name_key'] += 1; continue
    if cand:
        y = cand[0]; bmf_matched += 1
        y['irs_ein'] = y['irs_ein'] or b['EIN']
        if y['confidence'] == 'medium': y['confidence'] = 'high'; y['flags'] = ';'.join(filter(None, [y['flags'], 'confirmed_by_irs_bmf_name']))
        if not y['address_1'] and q == 'census_address_match': y['address_1'] = b['STREET'].title(); y['postal_code'] = y['postal_code'] or b['ZIP'][:5]
        continue
    st = b['STATE']; cm = county(lon, lat)
    if cm: st = cm['STUSPS']
    d, meth = diocese(lon, lat, cm, st)
    fl = ['mailing_address_po_box'] if re.search(r'P\s?O BOX|\bBOX \d', b['STREET']) else []
    if q == 'zcta_centroid': fl.append('point_is_zip_centroid')
    if 'EPIS' not in (b['NAME'] + b['SORT_NAME']): fl.append('tec_by_irs_group_exemption')
    nm = nice(disp)
    x = {'parish_id': f"church:tec-us-parish-irs-{b['EIN']}", 'name': nm, 'site_type': site_type(nm), 'address_1': b['STREET'].title(), 'city': b['CITY'].title(), 'state': st,
         'postal_code': b['ZIP'][:5], 'country': 'US', 'lat': round(lat, 6), 'lon': round(lon, 6), 'geocode_quality': q, 'county_fips': cm['GEOID'] if cm else '',
         'diocese_id': d, 'diocese_name': base[d]['name'] if d else '', 'diocese_method': meth, 'website': '', 'phone': '', 'wikidata': '', 'irs_ein': b['EIN'], 'osm_url': '',
         'source_name': 'IRS Exempt Organizations Business Master File (eo1-eo4, 2026) + Census Geocoder', 'source_url': 'https://www.irs.gov/charities-non-profits/exempt-organizations-business-master-file-extract-eo-bmf',
         'source_license': 'Public domain (US Government work)', 'retrieved_at': RET, 'confidence': 'medium' if 'tec_by_irs_group_exemption' in fl else 'high', 'flags': ';'.join(fl), '_n': 0, '_k': k}
    keep.append(x); byk[k].append(x); bmf_added += 1
for x in keep: x.pop('_n'); x.pop('_k')
keep = [x for x in keep if x['state'] not in ('GU', 'MP', 'AS')]
keep.sort(key=lambda x: (x['state'], x['diocese_id'], x['city'], x['name']))
write_pin('parishes_tec_us.csv.gz', list(keep[0].keys()), keep)
with open('review_tec_us.csv', 'w', newline='') as f:
    ww = csv.writer(f, lineterminator='\n'); ww.writerow(['reason', 'osm', 'name', 'denomination', 'city', 'state']); ww.writerows(review)
w = csv.DictWriter(open('dioceses_tec_us_added.csv', 'w', newline=''), fieldnames=list(ADDED[0].keys()), lineterminator='\n'); w.writeheader(); w.writerows(ADDED)
print(json.dumps({'osm_rows': len(rows), 'rejected': rej, 'osm_duplicates_merged': dups, 'bmf_matched_to_osm': bmf_matched, 'bmf_added': bmf_added, 'bmf_rejected': bmf_rej,
  'rows': len(keep), 'site_type': collections.Counter(x['site_type'] for x in keep), 'no_diocese': sum(1 for x in keep if not x['diocese_id']),
  'method': collections.Counter(x['diocese_method'] for x in keep), 'geocode': collections.Counter(x['geocode_quality'] for x in keep),
  'no_diocese_states': collections.Counter(x['state'] for x in keep if not x['diocese_id']).most_common(10)}, indent=1, default=str))
