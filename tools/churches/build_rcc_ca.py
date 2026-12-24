import os
import csv, json, re, math, collections, sys, unicodedata
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); os.chdir(os.environ.get('RCC_WORK','.')); from parse_ql import load; from ca_dioceses_seed import LATIN, EASTERN
RET='2026-11-26'
def nweb(u):
    u=(u or '').split(';')[0].split(' ')[0].strip()
    if u and not re.match(r'^https?://',u,re.I): u='https://'+u.lstrip('/')
    return u
def U(s): return unicodedata.normalize('NFKD',s or '').encode('ascii','ignore').decode().upper()
# --- GeoNames postal centroids
pc={}; cityc=collections.defaultdict(list)
for ln in open('CA_full.txt',encoding='utf-8'):
    p=ln.rstrip('\n').split('\t')
    if len(p)<11 or not p[9]: continue
    lat,lon=float(p[9]),float(p[10]); pc[p[1].replace(' ','')]=(lat,lon,p[2]); cityc[(U(p[2]),p[4])].append((lat,lon))
cityc={k:(sum(a for a,b in v)/len(v),sum(b for a,b in v)/len(v)) for k,v in cityc.items()}
def city_ll(city,prov):
    k=(U(city),prov)
    if k in cityc: return cityc[k]
    k2=(U(city).replace('ST ','SAINT-').replace('STE ','SAINTE-'),prov)
    return cityc.get(k2)
# --- dioceses table
dioc=[]
wd={}
for r in csv.DictReader(open('wd_ca_dioceses.csv')):
    wd.setdefault(U(r['dLabel']).replace('ROMAN CATHOLIC ',''),r)
for slug,name,kind,city,prov,cov,keys in LATIN:
    w=wd.get(U(name).replace('–','-')) or next((v for k,v in wd.items() if U(name.split(' of ',1)[1]).replace('-',' ') in k.replace('-',' ').replace('–',' ')),None)
    ll=city_ll(city,prov) or {'Saguenay':(48.4280,-71.0680),'St. Paul':(53.9920,-111.2970),'St. Catharines':(43.1594,-79.2469)}.get(city)
    dioc.append({'church_id':'church:rcc-ca-'+slug,'level':'diocese','denomination':'catholic','jurisdiction_kind':kind,'rite':'latin','name':name,
      'parent_id':'church:rcc-ca-cccb','country':'CA','see_city':city,'province':prov,'provinces_covered':cov,'lat':round(ll[0],5) if ll else '','lon':round(ll[1],5) if ll else '',
      'coord_note':'see-city centroid (GeoNames postal codes, CC BY 4.0)' if ll else '','wikidata':(w['d'].rsplit('/',1)[1] if w else ''),'website':(w['web'] if w else ''),
      'source_name':'CCCB Dioceses in Canada','source_url':'https://www.cccb.ca/the-church-in-canada/dioceses/','retrieved_at':RET,'_keys':keys})
for slug,name,kind,city,prov,cov in EASTERN:
    ll=city_ll(city,prov)
    dioc.append({'church_id':'church:rcc-ca-'+slug,'level':'diocese','denomination':'catholic','jurisdiction_kind':kind,'rite':'latin' if 'military' in slug else 'eastern','name':name,
      'parent_id':'church:rcc-ca-cccb','country':'CA','see_city':city,'province':prov,'provinces_covered':cov,'lat':round(ll[0],5) if ll else '','lon':round(ll[1],5) if ll else '',
      'coord_note':'see-city centroid (GeoNames postal codes, CC BY 4.0)' if ll else '','wikidata':'','website':'','source_name':'Wikipedia/Annuario-derived list of Eastern Catholic jurisdictions in Canada (verify)','source_url':'https://en.wikipedia.org/wiki/List_of_Catholic_dioceses_in_Canada','retrieved_at':RET,'_keys':[]})
byid={d['church_id']:d for d in dioc}
# --- CRA ident 2024 + 2025
cra={}
for f in ['ident_2024.csv','ident_2025.csv']:
    for x in csv.DictReader(open(f,encoding='utf-8')):
        if x['Category']=='0030' and x['Sub Category']=='0005': cra[x['BN']]=x  # 2025 overrides 2024
print('CRA catholic entities',len(cra),file=sys.stderr)
PARISHY=re.compile(r'PAROISSE|PARISH|CHURCH|EGLISE|CHAPEL|CHAPELLE|FABRIQUE|MISSION|CATHEDRAL|BASILICA|BASILIQUE|SANCTUAIRE|SHRINE|OUR LADY|NOTRE[- ]DAME|SACRED HEART|SACRE[- ]C|^ST[ .]|^STE?-|^SAINT|^SS\.? |HOLY |CONGREGATION OF ST|CONGREGATION OF OUR')
NOTPARISH=re.compile(r'FOUNDATION|FONDATION|KNIGHTS OF COLUMBUS|CHEVALIERS DE COLOMB|WOMEN.?S LEAGUE|CWL\b|SCHOOL|ECOLE|COLLEGE|UNIVERSIT|ACADEMY|SOCIETY|SOCIETE|SISTERS|SOEURS|RELIGIEUSES|FRERES|BROTHERS|FATHERS|PERES|OBLATS|OBLATES|JESUIT|CAPUCHIN|FRANCISCAN|FRANCISCAINS|DOMINICAIN|DOMINICAN|BENEDICTIN|CARMEL|REDEMPTOR|BASILIAN|PASSIONIST|SALESIAN|CONGREGATION DE NOTRE|CONGREGATION DES|INSTITUT|INSTITUTE|PROVINCE OF|PROVINCE DU|PROVINCE DES|CEMETER|CIMETIERE|CHARIT|HOSPITAL|HOPITAL|SEMINAR|RETREAT|RESSOURCEMENT|CAMP\b|MEDIA|RADIO|TELEVISION|PRESS|DEVELOPMENT AND PEACE|DEVELOPPEMENT ET PAIX|CATHOLIC MISSIONS IN CANADA|MISSIONARY|MISSIONNAIRE|ORDER OF|ORDRE |MONASTER|ABBAYE|ABBEY|CONVENT|COUVENT|PRIORY|PRIEURE|OEUVRE|LEGION OF MARY|ST\.? VINCENT DE PAUL|SAINT-VINCENT-DE-PAUL|SSVP|ASSOCIATION|COUNCIL|CONSEIL|CENTRE\b|CENTER\b|SERVICES|MINISTRY|MINISTRIES|PASTORAL CENTRE|FAMILY LIFE|FUND\b|FONDS|TRUST|ARCHIVES|MUSEUM|MUSEE|OFFICE|BUREAU|CORPORATION OF THE SISTERS|ORTHODOX|OLD CATHOLIC|POLISH NATIONAL|ANGLICAN|LUTHERAN|PROTESTANT')
EASTERN_KEYS=[('UKRAIN','ukr'),('UKRAN','ukr'),('SLOVAK','church:rcc-ca-slovak-eparchy-of-saints-cyril-and-methodius-of-toronto'),('MARONIT','church:rcc-ca-maronite-eparchy-of-saint-maron-of-montreal'),('MELKITE','church:rcc-ca-melkite-eparchy-of-saint-sauveur-de-montreal'),('MELKIT','church:rcc-ca-melkite-eparchy-of-saint-sauveur-de-montreal'),('SYRO-MALABAR','church:rcc-ca-syro-malabar-eparchy-of-mississauga'),('SYRO MALABAR','church:rcc-ca-syro-malabar-eparchy-of-mississauga'),('CHALDEAN','church:rcc-ca-chaldean-eparchy-of-mar-addai-of-toronto'),('ARMENIAN','church:rcc-us-armenian-eparchy-of-our-lady-of-nareg-in-glendale'),('MALANKARA','church:rcc-us-syro-malankara-eparchy-of-saint-mary-queen-of-peace-in-usa-and-canada'),('ORDINARIATE','church:rcc-us-personal-ordinariate-of-chair-of-saint-peter'),('MILITARY','church:rcc-ca-military-ordinariate-of-canada'),('CFB ','church:rcc-ca-military-ordinariate-of-canada'),('BYZANTINE','church:rcc-ca-slovak-eparchy-of-saints-cyril-and-methodius-of-toronto'),('RUTHENIAN','church:rcc-ca-slovak-eparchy-of-saints-cyril-and-methodius-of-toronto')]
UKR={'MB':'ukrainian-archeparchy-of-winnipeg','AB':'ukrainian-eparchy-of-edmonton','NT':'ukrainian-eparchy-of-edmonton','BC':'ukrainian-eparchy-of-new-westminster','YT':'ukrainian-eparchy-of-new-westminster','SK':'ukrainian-eparchy-of-saskatoon'}
TRIG=r'(DIOCES|DIOCESE|BISHOP|EVEQUE|ARCHBISHOP|ARCHEVEQUE|EPISCOPAL|EPISCOPALE|ARCHIEPISCOPAL|ARCHIDIOCESE|ARCHDIOCESE|R\.?C\.? DIOCESE|CORPORATION)'
def diocese_for(legal,acct,prov):
    t=U(legal)+' | '+U(acct)
    for k,v in EASTERN_KEYS:
        if k in t:
            if v=='ukr': return 'church:rcc-ca-'+UKR.get(prov,'ukrainian-eparchy-of-toronto-and-eastern-canada'),'eastern_rite_by_name'+('' if k!='UKRAIN' else '_and_province')
            return v,'eastern_or_special_by_name'
    hits=[]
    for d in dioc:
        if d['rite']!='latin' or not d['_keys']: continue
        if prov not in d['provinces_covered'].split(): continue
        for key in d['_keys']:
            if re.search(TRIG+r'[^|]{0,90}?\b'+re.escape(key)+r'\b',t): hits.append(d['church_id']); break
    hits=list(dict.fromkeys(hits))
    if len(hits)==1: return hits[0],'name_of_episcopal_corporation'
    if len(hits)>1:
        # prefer the longest key match (e.g. SAINT JOHN vs ST. JOHN'S)
        return hits[0],'name_of_episcopal_corporation_ambiguous'
    return None,''
def nearest_city(lat,lon,prov):
    best=None
    for (c,pv),(a,b) in cityc.items():
        if pv!=prov: continue
        d=(a-lat)**2+((b-lon)*math.cos(math.radians(lat)))**2
        if best is None or d<best[0]: best=(d,c)
    return tc(best[1]) if best else ''
def nearest_see(lat,lon,prov):
    best=None
    for d in dioc:
        if d['rite']!='latin' or 'military' in d['church_id'] or d['lat']=='': continue
        if prov not in d['provinces_covered'].split(): continue
        dd=(d['lat']-lat)**2+((d['lon']-lon)*math.cos(math.radians(lat)))**2
        if best is None or dd<best[0]: best=(dd,d['church_id'])
    return best[1] if best else None
def tc(s):
    if s and s.upper()==s:
        s=s.title(); s=re.sub(r"'S\b","'s",s); s=re.sub(r"\b(De|Du|Des|La|Le|Les|Of|The|And|Et|D')\b",lambda m:m.group(1).lower(),s); s=s[0].upper()+s[1:]
    return s
CORP=re.compile(r"^(THE )?(ROMAN CATHOLIC |R\.? ?C\.? |CATHOLIC )?(ARCH)?(EPISCOPAL CORPORATION|ARCHIEPISCOPAL CORPORATION|BISHOP|DIOCESE|EPISCOPAL CORP\.?)( (OF|FOR) (THE )?((ARCH)?DIOCESE (OF )?)?)",re.I)
def disp(acct,legal):
    n=(acct or legal).strip()
    n=re.sub(r'\s+',' ',n)
    m=CORP.match(U(n))
    if m:
        rest=n[m.end():]
        # drop the diocese name words (up to 4 words) that follow, keep the parish part
        mm=re.search(r"\b(PARISH|PAROISSE|CHURCH|EGLISE|ÉGLISE|CHAPEL|CATHEDRAL|MISSION|SHRINE|BASILICA)\b",rest,re.I)
        words=rest.split(' ')
        for k in range(1,6):
            cand=' '.join(words[k:])
            if re.match(r"^(ST\.?|STE\.?|SAINT|SAINTE|OUR|NOTRE|HOLY|SACRED|BLESSED|IMMACULATE|CHRIST|CORPUS|ANNUNCIATION|ASSUMPTION|NATIVITY|RESURRECTION|TRANSFIGURATION|GOOD|PRECIOUS|MARY|QUEEN|DIVINE|MOST|SS\.?|SAINTS|LA|LE|PAROISSE|PARISH|CATHEDRAL|BASILICA)\b",U(cand)): n=cand; break
        else:
            if mm: n=rest
    n=re.sub(r"^(LA |THE )?FABRIQUE DE LA PAROISSE (DE |D')?",'PAROISSE ',n,flags=re.I)
    n=re.sub(r"\s+(ARCH?IDIO\w*|ARCHDIO\w*|DIOC\w*) (DE|OF) .*$",'',n,flags=re.I)
    n=n.strip(' ,-/')
    up=sum(c.isupper() for c in n); lo=sum(c.islower() for c in n)
    return tc(n.upper()) if (lo==0 or up>2*lo or U(n).startswith('PAROISSE ')) else n
# --- OSM Canada
osm=load('osm_CA.tsv'); _seen={r['o'] for r in osm}
osm+=[dict(r,_inferred=1) for r in load('osmn_CA.tsv') if r['o'] not in _seen]
def nrm(n):
    s=U(n); s=re.sub(r"\b(THE|ROMAN|CATHOLIC|CATHOLIQUE|CHURCH|PARISH|PAROISSE|EGLISE|LA|LE|DE|DU|DES|OF|FABRIQUE|R\.?C\.?|ST|STE|SAINT|SAINTE|S|AND|ET|CHAPEL|CHAPELLE|MISSION|INC|CATHEDRAL|CATHEDRALE)\b",' ',s)
    return re.sub(r'[^A-Z0-9]','',s)
og=collections.defaultdict(list)
for r in osm:
    m=re.match(r'POINT\(([-\d.]+) ([-\d.]+)\)',r['c'])
    if not m or not r['name']: continue
    r['lon'],r['lat']=float(m.group(1)),float(m.group(2)); r['nk']=nrm(r['name'])
    og[(int(r['lat']*4),int(r['lon']*4))].append(r)
used=set()
def match_osm(name,lat,lon,radius_km):
    k=nrm(name); best=None
    if not k: return None
    for dx in (-1,0,1):
        for dy in (-1,0,1):
            for r in og[(int(lat*4)+dx,int(lon*4)+dy)]:
                if r['nk']!=k and not (len(k)>4 and (k in r['nk'] or r['nk'] in k)): continue
                d=math.hypot((r['lat']-lat)*111,(r['lon']-lon)*111*math.cos(math.radians(lat)))
                if d<=radius_km and (best is None or d<best[0]): best=(d,r)
    return best[1] if best else None
out=[];rej=collections.Counter();review=[]
for bn,x in cra.items():
    if x['Country'] and x['Country']!='CA': rej['not_canada']+=1; continue
    t=U(x['Legal Name'])+' | '+U(x['Account Name'])
    acctU=U(x['Account Name']) or U(x['Legal Name'])
    if NOTPARISH.search(acctU) and not re.search(r'PAROISSE|PARISH|FABRIQUE|EGLISE|CHURCH',acctU): rej['not_a_parish_by_name']+=1; review.append((x,'not_a_parish_by_name')); continue
    if re.search(r'ORTHODOX|OLD CATHOLIC|POLISH NATIONAL|EVANGELIQUE|EVANGELICAL|(?<!THE )\bBAPTIST\b|PENTECOSTAL|PENTECOTISTE|ADVENTIST|LUTHER|PRESBYT|UNITED CHURCH|EGLISE UNIE|ANGLICAN|MENNONITE|NAZARENE|SSPX|SOCIETY OF ST\.? PIUS X|SAINT-PIE X',t): rej['not_in_communion']+=1; review.append((x,'not_in_communion')); continue
    if not PARISHY.search(acctU):
        # diocesan corporation itself (account name = legal name, no parish words)
        rej['no_parish_words']+=1; review.append((x,'no_parish_words')); continue
    prov=x['Province']; name=disp(x['Account Name'],x['Legal Name'])
    did,meth=diocese_for(x['Legal Name'],x['Account Name'],prov)
    p=(x['Postal Code'] or '').replace(' ','').upper()
    lat=lon=None; gq=''; flags=[]; web=''; osmurl=''
    approx=pc.get(p) or (lambda c:(c[0],c[1],x['City']) if c else None)(city_ll(x['City'],prov))
    if approx:
        o=match_osm(name,approx[0],approx[1],15)
        if o and o['o'] not in used:
            lat,lon=o['lat'],o['lon']; gq='osm_building_name_match'; used.add(o['o']); web=nweb(o['web'] or o['cweb']); osmurl=o['o']
        elif p in pc: lat,lon=pc[p][0],pc[p][1]; gq='postal_code_centroid'
        else: lat,lon=approx[0],approx[1]; gq='city_centroid'
    else: rej['no_location']+=0; flags.append('not_geocoded')
    if not did and lat is not None and prov:
        did=nearest_see(lat,lon,prov); meth='nearest_see_city_in_province_approx' if did else ''
    if re.search(r'P\.?\s*O\.?\s*BOX|C\.?P\.?\s*\d|CASE POSTALE|BOX \d|RR ?\d|R\.R\.',U(x['Address Line 1'])): flags.append('mailing_address_po_box')
    st='parish'
    if re.search(r'CATHEDRAL|CATHEDRALE',acctU): st='cathedral'
    elif re.search(r'\bMISSION',acctU) and not re.search(r'PARISH|PAROISSE',acctU): st='mission'
    elif re.search(r'CHAPEL|CHAPELLE',acctU) and not re.search(r'PARISH|PAROISSE',acctU): st='chapel'
    elif re.search(r'SANCTUAIRE|SHRINE',acctU): st='shrine'
    rite='eastern' if meth.startswith('eastern') and 'military' not in (did or '') and 'ordinariate' not in (did or '') else 'latin'
    out.append({'parish_id':'church:rcc-ca-parish-cra-'+bn[:9]+'-'+bn[-4:],'name':name,'legal_name':x['Legal Name'].strip(),'account_name':x['Account Name'].strip(),'site_type':st,'rite':rite,
      'address_1':tc(x['Address Line 1'].strip()),'address_2':tc(x['Address Line 2'].strip()),'city':tc(x['City'].strip()),'province':prov,'postal_code':(p[:3]+' '+p[3:]) if len(p)==6 else p,'country':'CA',
      'lat':round(lat,6) if lat is not None else '','lon':round(lon,6) if lon is not None else '','geocode_quality':gq,'diocese_id':did or '','diocese_name':(byid[did]['name'] if did in byid else did or ''),'diocese_method':meth,
      'website':web,'cra_bn':bn,'osm_match':osmurl,'source_name':'CRA List of charities (T3010 identification, 2024+2025), category 0030 Christianity / 0005 Catholic','source_url':'https://open.canada.ca/data/en/dataset/4b60228a-2b78-45d3-8e05-f7150b8fe8d8',
      'source_license':'Open Government Licence - Canada'+(' ; coordinates ODbL-1.0 (c) OpenStreetMap contributors' if gq.startswith('osm') else ' ; coordinates GeoNames CC BY 4.0' if gq else ''),'retrieved_at':RET,'flags':';'.join(flags)})
# OSM-only Catholic churches in Canada not matched to a CRA parish (multi-church parishes, missions, or parishes filed under the diocese)
osm_only=0
for r in osm:
    if 'lat' not in r or r['o'] in used: continue
    den=(r['den'] or '').lower()
    if any(k in den for k in ['old_catholic','polish_national','anglican','orthodox','traditionalist','independent']): continue
    nmU=U(r['name'])
    if re.search(r'ANGLICAN|UNITED CHURCH|BAPTIST|LUTHERAN|PRESBYTERIAN|PENTECOST|ORTHODOX|EVANGEL|ADVENTIST',nmU): continue
    prov=(r['prov'] or r['state'] or '').upper()[:2]
    if prov not in {'ON','QC','BC','AB','SK','MB','NB','NS','PE','NL','YT','NT','NU'}:
        # province from nearest postal centroid city (cheap): scan city centroids
        best=None
        for (c,pv),(a,b) in cityc.items():
            d=(a-r['lat'])**2+(b-r['lon'])**2
            if best is None or d<best[0]: best=(d,pv,c)
        prov=best[1]
    did,meth=None,''
    for k,v in EASTERN_KEYS:
        if k in nmU or k.lower() in den: did=('church:rcc-ca-'+UKR.get(prov,'ukrainian-eparchy-of-toronto-and-eastern-canada')) if v=='ukr' else v; meth='eastern_rite_by_name'; break
    if not did: did=nearest_see(r['lat'],r['lon'],prov); meth='nearest_see_city_in_province_approx'
    nm=r['official'] or r['name']; s=nm.lower()
    if re.match(r'(presbyt[eè]re|rectory|presbytery|salle |hall\b|cimeti|cemetery)',s): continue
    st='cathedral' if re.search('cathedral|cathédrale',s) else 'chapel' if re.search(r'\bchap',s) else 'shrine' if re.search('sanctuaire|shrine',s) else 'mission' if re.search(r'\bmission',s) else 'religious_house' if re.search('monast|abbaye|abbey|couvent|convent|carmel',s) else 'parish_church'
    osm_only+=1; typ,oid=r['o'].split('.org/')[1].split('/')
    out.append({'parish_id':f'church:rcc-ca-parish-osm-{typ[0]}{oid}','name':nm,'legal_name':'','account_name':'','site_type':st,'rite':'eastern' if meth.startswith('eastern') else 'latin',
      'address_1':' '.join(v for v in [r['hn'],r['street']] if v),'address_2':'','city':r['city'] or nearest_city(r['lat'],r['lon'],prov),'province':prov,'postal_code':r['pc'],'country':'CA','lat':round(r['lat'],6),'lon':round(r['lon'],6),
      'geocode_quality':'osm_feature','diocese_id':did or '','diocese_name':(byid[did]['name'] if did in byid else did or ''),'diocese_method':meth,'website':nweb(r['web'] or r['cweb']),'cra_bn':'','osm_match':r['o'],
      'source_name':'OpenStreetMap (osm2rdf / QLever osm-planet)','source_url':r['o'],'source_license':'ODbL-1.0 (c) OpenStreetMap contributors','retrieved_at':RET,
      'flags':';'.join(['osm_only_no_cra_parish_match']+(['denomination_inferred_from_name'] if r.get('_inferred') else []))})
# Manitoba: Winnipeg and Saint-Boniface share a see city; split approx rows by language of the name
for x in out:
    if x['province']=='MB' and x['diocese_method']=='nearest_see_city_in_province_approx' and x['diocese_id'] in ('church:rcc-ca-archdiocese-of-saint-boniface','church:rcc-ca-archdiocese-of-winnipeg'):
        fr=re.search(r"PAROISSE|EGLISE|NOTRE[- ]DAME|SACRE|SAINTE?-|STE?-|^ST\.? [A-Z]+-|MARIE-|JEAN-|PIERRE",U(x['name']+' '+x['legal_name']))
        x['diocese_id']='church:rcc-ca-archdiocese-of-saint-boniface' if fr else 'church:rcc-ca-archdiocese-of-winnipeg'; x['diocese_name']=byid[x['diocese_id']]['name']; x['diocese_method']='mb_language_heuristic_approx'
# refine approximate dioceses: k-nearest parishes whose diocese is known from the episcopal-corporation name
known=[x for x in out if x['diocese_method'].startswith('name_of_episcopal') and x['lat']!='']
for x in out:
    if x['diocese_method']!='nearest_see_city_in_province_approx' or x['lat']=='': continue
    c=sorted(((k['lat']-x['lat'])**2+((k['lon']-x['lon'])*math.cos(math.radians(x['lat'])))**2,k['diocese_id']) for k in known if k['province']==x['province'])[:7]
    if len(c)>=3 and c[2][0]<0.25**2:
        v=collections.Counter(d for _,d in c[:5]).most_common(1)[0]
        if v[1]>=3: x['diocese_id']=v[0]; x['diocese_name']=byid[v[0]]['name'] if v[0] in byid else v[0]; x['diocese_method']='knn_named_parishes_approx'
out.sort(key=lambda x:(x['province'],x['diocese_id'],x['city'],x['name']))
w=csv.DictWriter(open('parishes_rcc_ca.csv','w',newline=''),fieldnames=list(out[0].keys())); w.writeheader(); w.writerows(out)
for d in dioc: d.pop('_keys')
w=csv.DictWriter(open('dioceses_rcc_ca.csv','w',newline=''),fieldnames=list(dioc[0].keys())); w.writeheader(); w.writerows(dioc)
with open('review_rcc_ca.csv','w',newline='') as f:
    ww=csv.writer(f); ww.writerow(['reason','cra_bn','legal_name','account_name','city','province'])
    for x,why in review: ww.writerow([why,x['BN'],x['Legal Name'],x['Account Name'],x['City'],x['Province']])
src=collections.Counter('cra' if x['cra_bn'] else 'osm_only' for x in out)
print(json.dumps({'cra_entities':len(cra),'rejected':rej,'rows':len(out),'by_source':src,'osm_only':osm_only,
 'geocode':collections.Counter(x['geocode_quality'] for x in out),'method':collections.Counter(x['diocese_method'] for x in out),
 'no_diocese':sum(1 for x in out if not x['diocese_id']),'site_type':collections.Counter(x['site_type'] for x in out),'by_prov':collections.Counter(x['province'] for x in out),'method_by_prov':{p:dict(collections.Counter(x['diocese_method'] for x in out if x['province']==p)) for p in ['QC','ON']}},indent=1))
