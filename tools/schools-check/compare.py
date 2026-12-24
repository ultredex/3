# Compare Ultredex school districts with Census Gazetteer (TIGER) 2024/2025/2026 and NCES CCD LEA 2023-24/2024-25.
import csv, re, json, collections, sys
R='/workspace/ultredex/raw/schools/'
W='/workspace/ultredex/work/schools-check/'
TYPES={'unsd':'school_unified','elsd':'school_elementary','scsd':'school_secondary'}
def gaz(y):
    d={}
    for t,k in TYPES.items():
        with open(f'{R}gaz{y}/{y}_Gaz_{t}_national.txt',encoding='utf-8') as f:
            rd=csv.reader(f,delimiter='\t' if y==2024 else '|')
            h=[c.strip() for c in next(rd)]
            for r in rd:
                r=dict(zip(h,[c.strip() for c in r]))
                g=r['GEOID']
                if g in d: d[g]['dup']=d[g].get('dup',[])+[k]
                d.setdefault(g,dict(usps=r['USPS'],name=r['NAME'],kind=k,lo=r['LOGRADE'],hi=r['HIGRADE'],aland=r['ALAND']))
                if d[g]['kind']!=k: d[g].setdefault('alsokinds',[]).append(k)
    return d
G={y:gaz(y) for y in (2024,2025,2026)}
def ccd(f):
    d={}
    with open(R+'ccd/'+f,encoding='utf-8') as fh:
        for r in csv.DictReader(fh):
            d[r['LEAID']]=dict(st=r['ST'],name=r['LEA_NAME'],status=r['SY_STATUS_TEXT'],ustatus=r['UPDATED_STATUS_TEXT'],type=r['LEA_TYPE_TEXT'],lo=r['GSLO'],hi=r['GSHI'],eff=r['EFFECTIVE_DATE'])
    return d
C={'2324':ccd('ccd_lea_029_2324_w_1a_073124.csv'),'2425':ccd('ccd_lea_029_2425_w_1a_073025.csv')}
U=list(csv.DictReader(open(W+'udx_schools.csv',encoding='utf-8')))
fips={}
for y in G:
    for g,r in G[y].items(): fips.setdefault(g[:2],r['usps'])
S24='https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2024_Gazetteer/2024_Gaz_{t}_national.zip'
S26='https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2026_Gazetteer/2026_Gaz_{t}_national.zip'
S25='https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2025_Gazetteer/2025_Gaz_{t}_national.zip'
CCD25='NCES CCD LEA directory 2024-25 https://nces.ed.gov/ccd/Data/zip/ccd_lea_029_2425_w_1a_073025.zip'
CCD24='NCES CCD LEA directory 2023-24 https://nces.ed.gov/ccd/Data/zip/ccd_lea_029_2324_w_1a_073124.zip'
inv={v:k for k,v in TYPES.items()}
def src(y,kind): return {2024:S24,2025:S25,2026:S26}[y].format(t=inv[kind])+f' (Census {y} Gazetteer, {inv[kind].upper()})'
out=[]; stats=collections.Counter(); lists=collections.defaultdict(list)
def add(i,field,cur,prop,conf,source,note):
    out.append(dict(id=i,field=field,current=cur,proposed=prop,confidence=conf,source=source,note=note)); stats[f'{field}:{conf}']+=1
moj=re.compile('Ã.|Â|â€|�')
ugeo=set()
namekey=collections.defaultdict(list)
for u in U:
    g=u['entity_id'].split(':')[1]; ugeo.add(g); eid=u['entity_id']
    namekey[(u['admin1'],u['name'].lower())].append(eid)
    if u['unit_key']!=g: add(eid,'geoid',u['unit_key'],g,'high','internal','entity_id LEAID differs from geo_unit unit_key')
    if u['name']!=u['gname']: stats['org_vs_unit_name_diff']+=1; lists['org_unit_diff'].append((eid,u['name'],u['gname']))
    for fld,val in (('name',u['name']),('unit_name',u['gname'])):
        if moj.search(val): stats[f'{fld}_mojibake']+=1; lists['moj'].append((eid,fld,val))
        if '  ' in val or val!=val.strip(): stats[f'{fld}_whitespace']+=1; lists['ws'].append((eid,fld,val))
    st=fips.get(g[:2])
    if u['admin1']!=u['gadmin1']: lists['admin_unit_diff'].append(eid)
    g24=G[2024].get(g); g26=G[2026].get(g); c25=C['2425'].get(g); c24=C['2324'].get(g)
    if not g24:
        stats['extra_vs_2024']+=1
        note=f"not in 2024 Gazetteer; 2025={'yes' if g in G[2025] else 'no'}; 2026={'yes' if g26 else 'no'}; CCD24-25={c25['status'] if c25 else 'absent'}"
        conf='high' if not g26 and (not c25 or c25['status']!='Open') else 'medium'
        add(eid,'existence','present','review: not in Census 2024 SD list',conf,src(2024,u['kind']),note)
        continue
    stats['match_2024_geoid']+=1
    exp_admin='us-'+g24['usps'].lower()
    if u['admin1']!=exp_admin: add(eid,'admin1',u['admin1'],exp_admin,'high',src(2024,g24['kind']),'state from Census USPS / GEOID state FIPS')
    if u['kind']!=g24['kind']: add(eid,'kind',u['kind'],g24['kind'],'high',src(2024,g24['kind']),'Census 2024 file type')
    if 'alsokinds' in g24: lists['multi_kind_2024'].append((g,g24['kind'],g24['alsokinds']))
    if u['name']==g24['name']: stats['name_match_2024']+=1
    else:
        stats['name_diff_2024']+=1
        clean=' '.join(u['name'].split())
        if clean==g24['name']: add(eid,'name',u['name'],g24['name'],'high',src(2024,g24['kind']),'whitespace only')
        elif clean.lower()==g24['name'].lower(): add(eid,'name',u['name'],g24['name'],'high',src(2024,g24['kind']),'case only')
        else: add(eid,'name',u['name'],g24['name'],'medium',src(2024,g24['kind']),'differs from Census 2024 name')
    # newer vintage: name/type/existence (proposals for a vintage refresh)
    if not g26:
        stats['gone_in_2026']+=1
        cstat=c25['status'] if c25 else 'absent from CCD 2024-25'
        succ=[n for n,r in G[2026].items() if n not in G[2024] and r['usps']==g24['usps']]
        conf='medium' if (not c25 or c25['status'] in ('Closed','Inactive','Changed Boundary/Agency') or succ) else 'low'
        add(eid,'existence','present',f"defunct/retired in Census 2026 (valid_to; keep in 2024 plan)",conf,src(2026,u['kind'])+'; '+CCD25,f"absent from 2026 Gazetteer (in 2025: {'yes' if g in G[2025] else 'no'}); CCD 2024-25 status: {cstat}{' eff '+c25['eff'] if c25 else ''}; CCD name: {c25['name'] if c25 else '-'}; new 2026 districts in same state: {','.join(succ) or 'none'}")
    else:
        if g26['kind']!=u['kind']: add(eid,'kind',u['kind'],g26['kind'],'medium',src(2026,g26['kind']),f"type changed in Census 2026 vintage (2024 type matches Ultredex; 2025 type: {G[2025][g]['kind'] if g in G[2025] else 'absent'}; 2026 grades {g26['lo']}-{g26['hi']}; CCD 2024-25 {c25['lo']+'-'+c25['hi'] if c25 else '-'}); apply only with a 2026 boundary refresh")
        if g26['name']!=g24['name'] and g26['name']!=u['name']:
            add(eid,'name',u['name'],g26['name'],'medium',src(2026,g26['kind']),f"renamed in Census 2026 vintage (2024: {g24['name']}); CCD 2024-25: {c25['name'] if c25 else '-'}")
        if 'us-'+g26['usps'].lower()!=u['admin1']: add(eid,'admin1',u['admin1'],'us-'+g26['usps'].lower(),'medium',src(2026,g26['kind']),'state differs in 2026')
    if c25:
        stats['ccd2425_found']+=1; stats['ccd2425_status_'+c25['status']]+=1
        if c25['st']!=g24['usps']: lists['ccd_state_diff'].append((g,c25['st'],g24['usps']))
    else: stats['ccd2425_absent']+=1; lists['ccd_absent'].append((eid,u['name']))
# missing
for g,r in G[2024].items():
    if g in ugeo: continue
    stats['missing_vs_2024']+=1
    pseudo=r['name']=='School District Not Defined'
    c25=C['2425'].get(g)
    if pseudo: stats['missing_pseudo_99997']+=1; lists['pseudo'].append(g); continue
    add('school:'+g,'existence','absent',f"add {r['kind']} '{r['name']}' ({r['usps']})",'high' if g in G[2026] else 'medium',src(2024,r['kind']),f"in Census 2024; 2026={'yes' if g in G[2026] else 'no'}; CCD 2024-25: {(c25['name']+' / '+c25['status']) if c25 else 'absent'}")
for g,r in G[2026].items():
    if g in ugeo or g in G[2024]: continue
    stats['new_in_2026']+=1
    c25=C['2425'].get(g)
    add('school:'+g,'existence','absent',f"add {r['kind']} '{r['name']}' ({r['usps']}) with 2026 boundary",'medium',src(2026,r['kind']),f"new in Census 2026 vintage (2025={'yes' if g in G[2025] else 'no'}); CCD 2024-25: {(c25['name']+' / '+c25['status']) if c25 else 'absent'}")
for k,v in namekey.items():
    if len(v)>1: lists['dup_names'].append((k,v))
stats['dup_name_groups']=len(lists['dup_names'])
with open('/workspace/ultredex/review/school-district-corrections-2026-11-01.csv','w',newline='',encoding='utf-8') as f:
    w=csv.DictWriter(f,fieldnames=['id','field','current','proposed','confidence','source','note']); w.writeheader(); w.writerows(out)
json.dump(dict(stats=stats,lists=lists,gaz_counts={y:collections.Counter(r['kind'] for r in G[y].values()) for y in G},udx_counts=collections.Counter(u['kind'] for u in U)),open(W+'summary.json','w'),indent=1,default=list)
print(json.dumps(stats,indent=1))
for k,v in lists.items(): print(k,len(v),v[:8])
