import os
import csv, json, re, math, collections, sys
import shapefile
from shapely.geometry import shape, Point
from shapely.strtree import STRtree
from shapely import wkt as swkt
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); os.chdir(os.environ.get('RCC_WORK','.')); from parse_ql import load
csv.field_size_limit(10**9)
RET='2026-11-26'
def nweb(u):
    u=(u or '').split(';')[0].split(' ')[0].strip()
    if u and not re.match(r'^https?://',u,re.I): u='https://'+u.lstrip('/')
    return u
base=[x for x in csv.DictReader(open(os.environ.get('CHURCHES_ALL','churches_all.csv'))) if x['denomination']=='catholic' and x['level']=='diocese']
def nk(s):
    s=s.lower().replace('–','-').replace('saint ','st. ').replace('st ','st. ')
    s=re.sub(r'^(arch)?diocese (of|for) (the )?','',s); return re.sub(r'[^a-z]','',s)
bymk={}
for x in base:
    if x['rite']=='latin': bymk[nk(x['name'])]=x
fix={'Bismark':'Bismarck','Portland in Maine':'Portland','Portland in Oregon':'Portland in Oregon','St. Paul and Minneapolis':'Saint Paul and Minneapolis'}
def find_base(dname):
    if dname=='Springfield in Massachusetts': return [x for x in base if x['church_id']=='church:rcc-us-diocese-of-springfield-in-massachusetts'][0]
    for cand in [dname, fix.get(dname,dname), dname.replace(' in Texas','').replace(' in Louisiana','').replace(' in Indiana',''), dname.replace(' in Massachusetts','').replace(' in Illinois','').replace(' in Maine','')]:
        k=nk(cand)
        if k in bymk: return bymk[k]
        hits=[v for kk,v in bymk.items() if kk.startswith(k)]
        if len(hits)==1: return hits[0]
    return None
# diocese polygons
dg=json.load(open('diocese_boundaries_revised.geojson'))
dpolys=[];dmeta=[]
missing=[]
for f in dg['features']:
    b=find_base(f['properties']['Diocese'])
    if not b: missing.append(f['properties']['Diocese'])
    dpolys.append(shape(f['geometry']).buffer(0)); dmeta.append(b)
print('unmapped kburchfiel dioceses:',missing,file=sys.stderr)
# disambiguate duplicate-name matches by state
dtree=STRtree(dpolys)
# county crosswalk
xw={}
for r in csv.DictReader(open('counties_by_diocese.csv')):
    xw[r['GEOID']]=r['Diocese']
dname2base={f['properties']['Diocese']:m for f,m in zip(dg['features'],dmeta)}
# counties
sf=shapefile.Reader('cty/cb_2024_us_county_500k')
flds=[f[0] for f in sf.fields[1:]]
cpolys=[];cmeta=[]
for sr in sf.iterShapeRecords():
    cpolys.append(shape(sr.shape.__geo_interface__)); cmeta.append(dict(zip(flds,sr.record)))
ctree=STRtree(cpolys)
# places
places=collections.defaultdict(list)
for r in csv.DictReader(open('2024_Gaz_place_national.txt'),delimiter='\t'):
    r={k.strip():v.strip() for k,v in r.items()}
    nm=re.sub(r' (city|town|village|CDP|borough|municipality|city and borough|consolidated government.*|metro government.*|unified government.*|urban county|plantation|comunidad|zona urbana)$','',r['NAME'])
    places[r['USPS']].append((float(r['INTPTLAT']),float(r['INTPTLONG']),nm))
def nearest_place(st,lat,lon):
    best=None
    for a,b,n in places.get(st,[]):
        d=(a-lat)**2+((b-lon)*math.cos(math.radians(lat)))**2
        if best is None or d<best[0]: best=(d,n)
    return best[1] if best else ''
EASTERN=['ukrainian','ruthenian','byzantine','greek','melkite','maronite','chaldean','syro','syriac','armenian','romanian','knanaya','coptic_catholic','slovak']
NONCOMM=['old_catholic','polish_national','anglican_catholic','traditionalist','american_orthodox','universal_catholic','progressive_catholic','lutheran','episcopal','liberal_catholic','independent_catholic','ecumenical_catholic','reformed_catholic','national_catholic','evangelical_catholic']
BADNAME=re.compile(r'\b(baptist|bautista|cristiana|christian center|lutheran|methodist|episcopal|orthodox|pentecost|assembly of god|asamblea|kingdom hall|presbyterian|adventist|nazarene|apostolic|evangelical|evang[eé]lica|church of god|iglesia de dios|ministerio|ministries|mormon|latter[- ]day|bible church|full gospel|non-?denominational|old catholic|national catholic|anglican|sspx|society of st\.? pius x|sspv|cmri|mount st\.? michael|congregation of mary immaculate queen)\b',re.I)
def site_type(n,bld,pow_):
    s=n.lower()
    if re.search(r'\bco-?cathedral\b|\bcathedral\b|\bcatedral\b',s) or bld=='cathedral': return 'cathedral'
    if re.search(r'\b(hospital|medical|health|nursing|hospice|retirement|senior|manor|villa\b|care center)',s): return 'institutional_chapel'
    if re.search(r'\b(school|academy|university|college|newman|campus|seminary|high school|prep\b|preparatory)',s): return 'institutional_chapel'
    if re.search(r'\b(abbey|monastery|monastic|convent|priory|friary|carmel\b|carmelite|novitiate|motherhouse|poor clares|benedictine|franciscan|sisters|retreat)',s): return 'religious_house'
    if re.search(r'\bcemetery|mausoleum|cementerio',s): return 'cemetery_chapel'
    if re.search(r'\b(shrine|grotto|santuario|sanctuary)\b',s): return 'shrine'
    if re.search(r'\bmission\b|\bmisi[oó]n\b',s): return 'mission'
    if bld=='chapel' or pow_=='chapel' or re.search(r'\b(chapel|capilla|oratory|oratorio)\b',s): return 'chapel'
    return 'parish_church'
def norm(n):
    s=n.lower(); s=re.sub(r'\b(the|roman|catholic|church|parish|of|iglesia|católica|catolica|catholique|église|eglise|paroisse|parroquia|community|chapel|and|&)\b',' ',s)
    s=re.sub(r'\b(saint|san|santa|santo|st|ste|sainte|s)\b\.?','st',s); return re.sub(r'[^a-z0-9]','',s)
def eparchy(den,st):
    d=den.lower()
    E={x['church_id']:x for x in base if x['rite']!='latin'}
    W=set('AK AZ CA CO HI ID MT NM NV OR UT WA WY'.split())
    if 'ukrainian' in d:
        if st in set('CT MA ME NH NY RI VT'.split()): k='church:rcc-us-eparchy-of-stamford'
        elif st in set('PA NJ DE MD DC VA WV'.split()): k='church:rcc-us-archeparchy-of-philadelphia'
        elif st in set('OH MI IN KY TN NC SC GA FL AL MS'.split()): k='church:rcc-us-eparchy-of-saint-josaphat-in-parma'
        else: k='church:rcc-us-eparchy-of-saint-nicholas-in-chicago'
    elif 'ruthen' in d or 'byzantine' in d or d in ('greek_catholic','slovak_catholic'):
        if st in W: k='church:rcc-us-eparchy-of-holy-protection-of-mary-of-phoenix'
        elif st in set('NJ NY CT MA RI NH VT ME VA FL MD DC DE NC SC GA'.split()): k='church:rcc-us-eparchy-of-passaic'
        elif st in set('OH MI IN IL WI MN IA MO KS NE ND SD KY TN TX OK AR LA MS AL'.split()): k='church:rcc-us-eparchy-of-parma'
        else: k='church:rcc-us-archeparchy-of-pittsburgh'
    elif 'melkite' in d: k='church:rcc-us-melkite-eparchy-of-newton-our-lady-of-annunciation-in-boston'
    elif 'maronite' in d: k='church:rcc-us-maronite-eparchy-of-our-lady-of-lebanon-of-los-angeles' if st in W|set('TX OK KS NE MO IA MN ND SD AR LA'.split()) else 'church:rcc-us-maronite-eparchy-of-saint-maron-of-brooklyn'
    elif 'chaldean' in d: k='church:rcc-us-chaldean-eparchy-of-saint-peter-apostle-of-san-diego' if st in W else 'church:rcc-us-chaldean-eparchy-of-saint-thomas-apostle-of-detroit'
    elif 'malankara' in d: k='church:rcc-us-syro-malankara-eparchy-of-saint-mary-queen-of-peace-in-usa-and-canada'
    elif 'syro' in d or 'knanaya' in d: k='church:rcc-us-syro-malabar-eparchy-of-saint-thomas-apostle-of-chicago'
    elif 'syriac' in d: k='church:rcc-us-syrian-eparchy-of-our-lady-of-deliverance-of-newark'
    elif 'armenian' in d: k='church:rcc-us-armenian-eparchy-of-our-lady-of-nareg-in-glendale'
    elif 'romanian' in d: k='church:rcc-us-romanian-eparchy-of-saint-george-s-in-canton'
    else: return None
    return E.get(k)
rows=load('osm_US.tsv')
for _r in load('osmn_US.tsv'): _r['_inferred']=1; rows.append(_r)
out=[];rej=collections.Counter();review=[]
for r in rows:
    m=re.match(r'POINT\(([-\d.]+) ([-\d.]+)\)',r['c'])
    if not m: rej['no_geom']+=1; continue
    lon,lat=float(m.group(1)),float(m.group(2))
    den=(r['den'] or '').lower().strip()
    name=(r['official'] or r['name'] or '').strip()
    if not (r['name'] or r['official']): rej['no_name']+=1; continue
    if any(x in den for x in NONCOMM): rej['denomination_not_in_communion']+=1; review.append((r,'denomination_not_in_communion')); continue
    if BADNAME.search(name) and not re.search(r'catholic|cat[oó]lic',name,re.I): rej['name_conflicts_with_denomination']+=1; review.append((r,'name_conflicts_with_denomination')); continue
    rite='eastern' if any(x in den for x in EASTERN) and den not in ('catholic','roman_catholic') else 'latin'
    if rite=='latin' and re.search(r'ukrainian|byzantine|ruthenian|melkite|maronite|chaldean|syro-malabar|syro malabar|syriac|armenian catholic|romanian catholic',name,re.I):
        rite='eastern'; den=den or 'catholic'
        for x in ['ukrainian','byzantine','ruthenian','melkite','maronite','chaldean','syro','syriac','armenian','romanian']:
            if x in name.lower(): den=x+'_catholic'; break
    p=Point(lon,lat)
    ci=[i for i in ctree.query(p) if cpolys[i].contains(p)]
    cm=cmeta[ci[0]] if ci else None
    st=cm['STUSPS'] if cm else (r['state'] or '').upper()[:2]
    flags=['denomination_inferred_from_name'] if r.get('_inferred') else []
    dio=None; meth=''
    if rite=='eastern':
        dio=eparchy(den if den not in ('catholic','roman_catholic') else name.lower(),st); meth='eparchy_by_rite_and_state_approx'
    else:
        g=cm['GEOID'] if cm else ''
        if g in xw and dname2base.get(xw[g]):
            dio=dname2base[xw[g]]; meth='county_crosswalk'
        else:
            hits=[i for i in dtree.query(p) if dpolys[i].contains(p)]
            if hits and dmeta[hits[0]]: dio=dmeta[hits[0]]; meth='diocese_polygon'
            else:
                # nearest polygon within ~5km
                i=dtree.nearest(p)
                if dpolys[i].distance(p)<0.05 and dmeta[i]: dio=dmeta[i]; meth='diocese_polygon_nearest'
    if not cm: flags.append('outside_us_county_polygons')
    if st in ('PR','GU','MP','AS','VI') and not dio: flags.append('territory_diocese_not_in_churches_all')
    city=r['city']
    if not city and st:
        city=nearest_place(st,lat,lon); 
        if city: flags.append('city_from_nearest_census_place')
    addr=' '.join(x for x in [r['hn'],r['street']] if x)
    web=nweb(r['web'] or r['cweb'])
    t=site_type(name,r['bld'],r['pow'])
    osm=r['o'].replace('https://www.openstreetmap.org/','')
    typ,oid=osm.split('/')
    out.append({'parish_id':f'church:rcc-us-parish-osm-{typ[0]}{oid}','name':name,'osm_name':r['name'],'site_type':t,'rite':rite,
        'osm_denomination':r['den'],'address_1':addr,'city':city,'state':st,'postal_code':r['pc'][:10],'country':'US',
        'lat':round(lat,6),'lon':round(lon,6),'county_fips':cm['GEOID'] if cm else '','diocese_id':dio['church_id'] if dio else '',
        'diocese_name':dio['name'] if dio else '','diocese_method':meth,'website':web,'phone':r['phone'],'email':r['email'],'wikidata':r['wd'],
        'osm_diocese_tag':r['diocese'],'source_name':'OpenStreetMap (osm2rdf / QLever osm-planet)','source_url':'https://www.openstreetmap.org/'+osm,
        'source_license':'ODbL-1.0 (c) OpenStreetMap contributors','retrieved_at':RET,'confidence':'medium' if r.get('_inferred') else 'high','flags':';'.join(flags),'_n':sum(1 for v in r.values() if v)-(100 if r.get('_inferred') else 0)})
# dedupe: same normalized name within 300 m
out.sort(key=lambda x:-x['_n'])
keep=[];grid=collections.defaultdict(list);dups=0
for x in out:
    k=norm(x['name']); gx,gy=int(x['lat']*100),int(x['lon']*100); dup=False
    for dx in (-1,0,1):
        for dy in (-1,0,1):
            for y in grid[(gx+dx,gy+dy)]:
                dm=math.hypot((y['lat']-x['lat'])*111000,(y['lon']-x['lon'])*111000*math.cos(math.radians(x['lat'])))
                if (norm(y['name'])==k and dm<300) or dm<15:
                    dup=True; 
                    for f in ('address_1','city','postal_code','website','phone','email','wikidata'):
                        if not y[f] and x[f]: y[f]=x[f]
                    y['flags']=';'.join(filter(None,[y['flags'],'merged:'+x['source_url'].split('.org/')[1]]))
                    break
            if dup: break
        if dup: break
    if dup: dups+=1; continue
    keep.append(x); grid[(gx,gy)].append(x)
for x in keep: x.pop('_n')
keep.sort(key=lambda x:(x['state'],x['diocese_id'],x['city'],x['name']))
F=list(keep[0].keys())
w=csv.DictWriter(open('parishes_rcc_us.csv','w',newline=''),fieldnames=F); w.writeheader(); w.writerows(keep)
with open('review_rcc_us.csv','w',newline='') as f:
    ww=csv.writer(f); ww.writerow(['reason','osm','name','denomination','city','state'])
    for r,why in review: ww.writerow([why,r['o'],r['name'],r['den'],r['city'],r['state']])
print(json.dumps({'osm_rows':len(rows),'rejected':rej,'duplicates_merged':dups,'kept':len(keep),
  'site_type':collections.Counter(x['site_type'] for x in keep),'rite':collections.Counter(x['rite'] for x in keep),
  'no_diocese':sum(1 for x in keep if not x['diocese_id']),'method':collections.Counter(x['diocese_method'] for x in keep),
  'with_address':sum(1 for x in keep if x['address_1']),'with_postal':sum(1 for x in keep if x['postal_code']),'with_web':sum(1 for x in keep if x['website'])},indent=1,default=str))
