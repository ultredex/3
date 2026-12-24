#!/usr/bin/env python3
"""Build fixes/companies-20261029.tsv (+ dup/parent evidence) from cached official/public sources. Never edits sources.
Columns: id field old new source_url retrieved type confidence evidence"""
import csv, json, glob, collections, os, re, sys
ROOT='/workspace/ultredex'; DAY='2026-10-29'
OUT=f'{ROOT}/fixes/companies-20261029.tsv'; DUP=f'{ROOT}/fixes/companies-dups-20261029.tsv'; PAR=f'{ROOT}/fixes/companies-parents-20261029.tsv'
IPEDS_URL='https://nces.ed.gov/ipeds/datacenter/data/HD2024.zip'; IPEDS23='https://nces.ed.gov/ipeds/datacenter/data/HD2023.zip'
GLEIF='https://api.gleif.org/api/v1/lei-records/'
rd=lambda p: list(csv.DictReader(open(p), delimiter='\t'))
comp=rd(f'{ROOT}/work/companies.tsv'); byid={r['entity_id']:r for r in comp}
iso={r['iso2'] for r in rd(f'{ROOT}/work/countries.tsv')}
q2e={}; e2q={}
for r in rd(f'{ROOT}/work/all_q.tsv'): q2e['Q'+r['wikidata_q']]=r['entity_id']; e2q[r['entity_id']]='Q'+r['wikidata_q']
# ---- wikidata cache
wd={}
for f in glob.glob(f'{ROOT}/cache/wikidata/batch-*.json'):
    for b in json.load(open(f))['results']['bindings']:
        q=b['item']['value'].rsplit('/',1)[1]
        g=lambda k: [x for x in b.get(k,{}).get('value','').split('|') if x]
        wd[q]=dict(label=b.get('label',{}).get('value'), p17=[x.lower() for x in g('p17')], p159cc=[x.lower() for x in g('p159cc')], p159=g('p159'),
                   p856=g('p856'), p749=g('p749'), p127=g('p127'), lei=g('p1278'), cik=g('p5531'), dissolved=b.get('p576',{}).get('value'), redirect=b.get('redirect',{}).get('value'))
# ---- gleif cache
gl={}
for f in glob.glob(f'{ROOT}/cache/gleif/*.json'):
    for d in json.load(open(f)).get('data',[]):
        a=d['attributes']; e=a['entity']
        gl[a['lei']]=dict(legal=e['legalAddress'].get('country','').lower(), hq=e['headquartersAddress'].get('country','').lower(), status=e.get('status'), name=e['legalName']['name'])
# ---- ipeds
def load_hd(y):
    raw=open(f'{ROOT}/cache/ipeds/HD{y}.csv','rb').read()
    try: t=raw.decode('utf-8-sig')
    except UnicodeDecodeError: t=raw.decode('cp1252').replace('\xef\xbb\xbf','').replace('ï»¿','')
    return {r['UNITID']:r for r in csv.DictReader(t.splitlines())}
terr=json.load(open(f'{ROOT}/cache/wikidata/territory-map.json'))
hd24=load_hd(2024); hd23=load_hd(2023)
TERR={'FM':'fm','MH':'mh','PW':'pw'}            # freely associated states keep their own ISO country
USTERR={'pr','gu','vi','as','mp','um'}           # G 2026-10-29: US territories are country us + admin1 us-xx
ISO_US='https://www.iso.org/obp/ui/#iso:code:3166:US'
adm={r[0]:r[1] for r in csv.reader(open(f'{ROOT}/work/org_admin1.tsv'),delimiter='\t')}
fipsadm={l.split()[0] for l in open(f'{ROOT}/work/admin1_us.txt')}
# ---- web check
web={}
for l in open(f'{ROOT}/cache/web/sitecheck-20261029.jsonl'):
    r=json.loads(l); web[r['url']]=r
def alive(r):
    if not r or not isinstance(r.get('status'),int): return False
    if r['status']<400 or r['status'] in (401,403,429,999): return True
    # box egress blocks plain http (proxy answers 500); an https->http redirect means the server answered over TLS
    return r['status']==500 and str(r.get('final','')).startswith('http://') and r.get('redirects',0)>=1
def dead(r): return bool(r) and (r.get('status')=='dns_fail' or (r.get('status') in (404,410) and r.get('method')=='GET'))
def dead1(r): return bool(r) and r.get('status') in ('dns_fail',404,410)
from urllib.parse import urlsplit
norm=lambda x:(x if '://' in x else 'https://'+x.lstrip('/')).replace('http://','https://',1)
hostk=lambda u:(urlsplit(u).hostname or '').removeprefix('www.')
web_https={}
if os.path.exists(f'{ROOT}/cache/web/sitecheck-https-20261029.jsonl'):
    for l in open(f'{ROOT}/cache/web/sitecheck-https-20261029.jsonl'): r=json.loads(l); web_https[r['url']]=r
rc=f'{ROOT}/cache/web/sitecheck-recheck-20261029.jsonl'
if os.path.exists(rc):
    for l in open(rc):
        r=json.loads(l); old=web.get(r['url'])
        if old is None: web[r['url']]=r
        elif dead1(old):
            if dead1(r): r['confirmed']=old['checked']
            web[r['url']]=r
gp=f'{ROOT}/cache/web/sitecheck-get-20261029.jsonl'
for l in open(gp):
    r=json.loads(l); old=web.get(r['url'])
    if old and dead1(old) and dead1(r): r['confirmed']=old.get('confirmed') or old['checked']
    web[r['url']]=r
for u in list(web_https):
    if u in web and web[u].get('method')=='GET': web_https[u]=web[u]
rows=[]; stats=collections.Counter()
def fix(i, field, old, new, src, typ, conf, ev=''):
    rows.append(dict(id=i, field=field, old=old or '', new=new or '', source_url=src, retrieved=DAY, type=typ, confidence=conf, evidence=ev)); stats[(typ,conf)]+=1
wdurl=lambda q: f'https://www.wikidata.org/wiki/{q}'
for r in comp:
    eid=r['entity_id']; cur=r['country']
    # ---------- country: IPEDS (official, US Dept of Education)
    if eid.startswith('ipeds:'):
        u=eid[6:]; h=hd24.get(u); src=IPEDS_URL
        if not h: h=hd23.get(u); src=IPEDS23
        if h:
            new=TERR.get(h['STABBR'],'us')
            if cur!=new: fix(eid,'country',cur,new,src,'country_from_ipeds','high',f"IPEDS UNITID {u}: {h['INSTNM']}, {h['CITY']}, {h['STABBR']}")
            a1='us-'+h['STABBR'].lower()
            if new=='us' and a1 in fipsadm and adm.get(eid,'')!=a1: fix(eid,'admin1',adm.get(eid,''),a1,src,'admin1_from_ipeds','high',f"IPEDS UNITID {u}: STABBR={h['STABBR']}")
            if new=='us' and not r.get('admin1'): pass
        continue
    if not eid.startswith('wikidata:'): continue
    q=eid[9:]; w=wd.get(q)
    if not w: stats['wd_missing']+=1; continue
    p17=[c for c in w['p17'] if c in iso]; hq=[c for c in w['p159cc'] if c in iso]
    lei_cc=set()
    for l in w['lei']:
        if l in gl: lei_cc |= {gl[l]['legal'], gl[l]['hq']}
    ev=f"Wikidata P17={'/'.join(w['p17']) or '-'}; P159 country={'/'.join(w['p159cc']) or '-'}" + (f"; GLEIF {','.join(w['lei'])} legal/HQ={'/'.join(sorted(lei_cc))}" if lei_cc else '')
    new=None; conf=None
    if len(set(p17))==1 and (not hq or p17[0] in hq): new=p17[0]; conf='high' if (hq or p17[0] in lei_cc) else 'medium'
    elif not p17 and len(set(hq))==1: new=hq[0]; conf='medium'
    elif len(set(p17))>1 and len(set(hq))==1 and hq[0] in p17: new=hq[0]; conf='medium'
    elif len(set(p17))==1 and hq and p17[0] not in hq:
        stats['country_conflict_p17_p159']+=1
        if cur=='zz': fix(eid,'country',cur,'',wdurl(q),'country_conflict','low',ev+' (P17 and HQ country differ; needs review)')
        continue
    if lei_cc and new and new not in lei_cc and conf=='high': conf='medium'
    a1=None
    if new=='us' and q in terr: a1='us-'+terr[q]; ev+=f'; item/HQ is inside {terr[q].upper()} per Wikidata P131/P159, so admin1={a1}'
    if new=='us' and cur in USTERR and (a1 or not hq or cur in w['p17']): new=None; stats['territory_recode_only']+=1   # bulk recode: pr -> us + admin1 us-pr
    if new and lei_cc and new in lei_cc and conf=='medium': conf='high'
    if cur=='zz':
        if new: fix(eid,'country','zz',new,wdurl(q),'country_from_zz',conf,ev)
        else: stats['zz_unresolved']+=1
        if new and a1 and adm.get(eid,'')!=a1: fix(eid,'admin1',adm.get(eid,''),a1,wdurl(q),'admin1_territory',conf,ev)
    elif new and cur!=new and cur not in p17 and cur not in hq:
        fix(eid,'country',cur,new,wdurl(q),'country_wrong',conf,ev+f'; Dex had {cur}')
        if a1 and adm.get(eid,'')!=a1: fix(eid,'admin1',adm.get(eid,''),a1,wdurl(q),'admin1_territory',conf,ev)
    if w['redirect']: fix(eid,'wikidata_q',q,w['redirect'],wdurl(q),'wikidata_redirect','high','Wikidata item redirects (merged)')
    if w['dissolved']: stats['wd_dissolved']+=1
# ---------- websites
for r in comp:
    eid=r['entity_id']
    if r['website'] and re.search(r'[;,\s]',r['website'].strip()):
        parts=[x for x in re.split(r'[;,\s]+',r['website'].strip()) if x]
        live=[x for x in parts if alive(web.get(norm(x)))]
        if live: fix(eid,'website',r['website'],norm(live[0]),norm(live[0]),'website_multi_value','high' if live[0]==parts[0] else 'medium',f"field held {len(parts)} URLs; first live one answers {web[norm(live[0])]['status']} on {web[norm(live[0])]['checked'][:10]}")
        else: stats['web_multi_unverified']+=1
        continue
    if r['website']:
        c=web.get(r['website'])
        if not c: stats['web_unchecked']+=1; continue
        if dead(c):
            q=e2q.get(eid); w=wd.get(q) if q else None
            alt=[u for u in (w['p856'] if w else []) if u.rstrip('/').lower()!=r['website'].rstrip('/').lower()]
            altok=sorted([u for u in alt if alive(web.get(u))],key=lambda u:(len(urlsplit(u).path.strip('/')),u))
            if altok: fix(eid,'website',r['website'],altok[0],wdurl(q),'website_dead_replaced','medium',f"old: {c['status']} on {c['checked'][:10]}; Wikidata P856 live: {web[altok[0]]['status']}")
            else: fix(eid,'website',r['website'],'',r['website'],'website_dead','low' if urlsplit(r['website'] if '://' in r['website'] else 'https://'+r['website']).path.strip('/') else 'high' if (c['status']=='dns_fail' and c.get('confirmed')) else 'medium' if c.get('confirmed') else 'low',f"{c['status']} {c.get('error','')[:80]} checked {c['checked']}"+(f" and {c['confirmed']}" if c.get('confirmed') else ''))
        elif alive(c): stats['web_ok']+=1
        elif r['website'].startswith('http://') and c.get('status')==500 and web_https.get('https://'+r['website'][7:]):
            h=web_https['https://'+r['website'][7:]]
            if alive(h) and hostk(h.get('final',''))!=hostk(r['website']) and not hostk(h.get('final','')).endswith('.'+hostk(r['website'])): fix(eid,'website',r['website'],'',h['final'],'website_offsite_redirect','low',f"https:// form redirects to another site {h['final'][:80]} on {h['checked'][:10]} (domain may have changed hands)")
            elif alive(h) and h.get('final','').startswith('https://'): fix(eid,'website',r['website'],'https://'+r['website'][7:],'https://'+r['website'][7:],'website_https','high',f"https:// form answers {h['status']} (final {h.get('final','')[:80]}) on {h['checked'][:10]}")
            elif alive(h): stats['web_ok_http_only']+=1
            else: stats['web_http_unverified_'+str(h.get('status'))]+=1
        else: stats['web_unreachable_'+str(c.get('status'))]+=1
    elif r['meta_website']:
        u='https://'+r['meta_website'].lstrip('/'); c=web.get(u)
        off=c and alive(c) and hostk(c.get('final') or u)!=hostk(u) and not hostk(c.get('final') or u).endswith('.'+hostk(u))
        if off: fix(eid,'website','',u,u,'website_add_scheme_offsite','low',f"https:// form redirects to another site {c.get('final','')[:80]}; value was in meta.website without scheme")
        elif c and alive(c): fix(eid,'website','',u,u,'website_add_scheme','high',f"https:// form answers {c['status']} (final {c.get('final','')[:80]}); value was in meta.website without scheme")
        elif c and dead(c): fix(eid,'meta.website',r['meta_website'],'',u,'website_dead','low' if urlsplit(u).path.strip('/') else 'medium',f"{c['status']} checked {c['checked']}")
        else: stats['meta_web_unverified']+=1
# ---------- IPEDS kind (taxonomy decision for G)
for r in comp:
    eid=r['entity_id']
    if eid.startswith('ipeds:'):
        h=hd24.get(eid[6:]) or hd23.get(eid[6:])
        ctl={'1':'public','2':'private nonprofit','3':'private for-profit'}.get(h['CONTROL'],h['CONTROL'])
        want={'1':'institution','2':'nonprofit','3':'company'}.get(h['CONTROL'])
        if want and r['kind']!=want: fix(eid,'kind',r['kind'],want,IPEDS_URL if eid[6:] in hd24 else IPEDS23,'kind_college','needs_G',f'IPEDS CONTROL={ctl}; SECTOR={h["SECTOR"]}')
# ---------- parents for brands without parent
dexrel=collections.defaultdict(set)
for r in rd(f'{ROOT}/work/company_rel.tsv'): dexrel[r['child']].add(r['parent'])
pf=[]
for r in rd(f'{ROOT}/work/brand_noparent.tsv'):
    q='Q'+r['wikidata_q'] if r['wikidata_q'] else None; w=wd.get(q) if q else None
    if not w: pf.append(dict(id=r['entity_id'],name=r['name'],issue='brand_no_parent',verdict='no_wikidata',evidence='')); continue
    cands=[(p,'P749') for p in w['p749']]+[(p,'P127') for p in w['p127'] if p not in w['p749']]
    index=[(p,s) for p,s in cands if p in q2e]
    if len({p for p,_ in index})==1:
        p,s=index[0]; fix(r['entity_id'],'parent_entity_id','',q2e[p],wdurl(q),'parent_from_wikidata','high' if s=='P749' else 'medium',f'Wikidata {s}={p} ({q2e[p]}) is in Dex')
        pf.append(dict(id=r['entity_id'],name=r['name'],issue='brand_no_parent',verdict='parent_found',evidence=f'{s}={p}'))
    elif len({p for p,_ in index})>1:
        pf.append(dict(id=r['entity_id'],name=r['name'],issue='brand_no_parent',verdict='several_parents_in_wikidata',evidence=' '.join(f'{s}={p}->{q2e[p]}' for p,s in index)))
    elif cands: pf.append(dict(id=r['entity_id'],name=r['name'],issue='brand_no_parent',verdict='parent_not_in_dex',evidence=' '.join(f'{s}={p}' for p,s in cands)))
    else: pf.append(dict(id=r['entity_id'],name=r['name'],issue='brand_no_parent',verdict='no_parent_in_wikidata',evidence=''))
# ---------- multi-parent
anc=set()
for f in glob.glob(f'{ROOT}/cache/wikidata/extra-anc-*.json'):
    for b in json.load(open(f))['results']['bindings']: anc.add((b['a']['value'].rsplit('/',1)[1], b['b']['value'].rsplit('/',1)[1]))
for r in rd(f'{ROOT}/work/multi_parent.tsv'):
    ps=[p.split('~') for p in r['parents'].split(' | ')]; q=e2q.get(r['child']); w=wd.get(q) if q else None
    pq=[(p[0], e2q.get(p[0]), p[2]) for p in ps]
    direct=[e for e,qq,_ in pq if w and qq in (w['p749']+w['p127'])]
    redundant=[e for e,qa,_ in pq if any((qb,qa) in anc for _,qb,_ in pq if qb and qb!=qa)]   # e is an ancestor of another listed parent
    if redundant and len(redundant)<len(pq):
        for e in redundant:
            rel=[p[2] for p in ps if p[0]==e][0]
            fix(r['child'],'relation',f'{rel} -> {e}','(transitive; keep only direct parent)',wdurl(e2q[e]),'relation_transitive','medium',
                f"{e} is an ancestor (P749/P127 chain) of another listed parent; Wikidata direct parent(s) of {q}: {'/'.join((w or {}).get('p749',[])) or '-'}")
        verdict='transitive_edge'
    elif direct and len(set(direct))==1: verdict='wikidata_direct_parent='+direct[0]
    else: verdict='unresolved'
    pf.append(dict(id=r['child'],name=r['name'],issue='multiple_parents',verdict=verdict,evidence=r['parents']))
# ---------- duplicate groups
dq={}
for f in glob.glob(f'{ROOT}/cache/wikidata/extra-dup-*.json'):
    for b in json.load(open(f))['results']['bindings']:
        dq[b['item']['value'].rsplit('/',1)[1]]={k:b.get(k,{}).get('value','') for k in ('p1771','p31','p131','p571','desc')}
df=[]
for g in rd(f'{ROOT}/work/dup_groups.tsv'):
    mem=[m.split('~')[0] for m in g['members'].split(' | ')]
    ip=[m[6:] for m in mem if m.startswith('ipeds:')]; qs=[m[9:] for m in mem if m.startswith('wikidata:')]
    ev=[]; linked=[]
    for u in ip:
        h=hd24.get(u) or hd23.get(u); ev.append(f"ipeds:{u}={h['CITY']},{h['STABBR']}" + (f" closed {h['CLOSEDAT'].strip()}" if h and h['CLOSEDAT'].strip() not in ('-2','') else '') if h else f'ipeds:{u}=not in HD2023/2024')
    for q in qs:
        d=dq.get(q,{}); ev.append(f"{q}: {d.get('desc','')[:60]} | P31={d.get('p31','')[:40]} | P131={d.get('p131','')[:40]} | IPEDS={d.get('p1771','')}")
        for u in d.get('p1771','').split('|'):
            if u and u in ip: linked.append((q,u))
    cities=[(hd24.get(u) or hd23.get(u) or {}).get('CITY') for u in ip]
    if linked: verdict='same_entity_wikidata_P1771'; 
    elif ip and not qs and len(set(cities))==len(cities): verdict='distinct_campuses_ipeds'
    elif ip and not qs: verdict='same_name_same_city_ipeds_check'
    elif qs and not ip:
        descs={dq.get(q,{}).get('desc','') for q in qs}; locs={dq.get(q,{}).get('p131','') for q in qs}
        verdict='distinct_wikidata_items' if (len(locs)==len(qs) or len(descs)==len(qs)) else 'possible_duplicate_wikidata'
    else: verdict='mixed_ipeds_wikidata_unlinked'
    for q,u in linked:
        fix('wikidata:'+q,'merge_candidate','','ipeds:'+u,wdurl(q),'duplicate_same_entity','high',f'Wikidata P1771 (IPEDS ID) = {u}; both rows in Dex')
    df.append(dict(name=g['nm'],country=g['country'],n=g['n'],verdict=verdict,members=' | '.join(mem),evidence=' || '.join(ev)))
# ---------- HQ point (Wikidata P159 location + its P625) for brands and their Dex parents with no hq_in point
hqloc={}
MUL={}  # 'mul' (default-for-all-languages) labels for places without an en label
for fn in glob.glob(f'{ROOT}/cache/wikidata/labels2-*.json'):
    for q,e in json.load(open(fn))['entities'].items():
        l=e.get('labels',{}); MUL[q]=(l.get('en') or l.get('mul') or {}).get('value')
for f in glob.glob(f'{ROOT}/cache/wikidata/hq-*.json'):
    for b in json.load(open(f))['results']['bindings']:
        h=b['h']['value'].rsplit('/',1)[1]; d=hqloc.setdefault(h,dict(label=None,coords=set(),cc=set()))
        if 'label' in b: d['label']=b['label']['value']
        if 'coord' in b: d['coords'].add(b['coord']['value'])
        if 'cc' in b: d['cc'].add(b['cc']['value'].lower())
need=json.load(open(f'{ROOT}/work/hq_need.json')) if os.path.exists(f'{ROOT}/work/hq_need.json') else []
for q in need:
    w=wd.get(q); eid=q2e.get(q)
    if not w or not eid: continue
    hs=sorted({h.rsplit('/',1)[-1] for h in w['p159']})
    if len(hs)!=1: stats['hq_skip_'+('none' if not hs else 'several_p159')]+=1; continue
    d=hqloc.get(hs[0])
    if not d or len(d['coords'])!=1 or len(d['cc'])!=1: stats['hq_skip_no_single_coord_or_country']+=1; continue
    m=re.match(r'Point\(([-0-9.eE]+) ([-0-9.eE]+)\)',next(iter(d['coords'])))
    if not m: stats['hq_skip_bad_coord']+=1; continue
    cc=next(iter(d['cc'])); p17=set(w['p17']); lei_cc=set()
    for l in w['lei']:
        if l in gl: lei_cc|={gl[l]['hq']}
    if p17 and cc not in p17 and not (cc in USTERR and 'us' in p17): stats['hq_skip_country_conflict']+=1; continue
    conf='high' if (cc in p17 or cc in lei_cc) else 'medium'
    lon,lat=round(float(m.group(1)),5),round(float(m.group(2)),5)
    lab=d['label'] or MUL.get(hs[0]) or hs[0]
    fix(eid,'hq_in','',f"{lon} {lat}|{lab}|{'us' if cc in USTERR else cc}|{('us-'+cc) if cc in USTERR else ''}",wdurl(q),'hq_from_wikidata',conf,
        f"P159={hs[0]} ({lab}), P625 of {hs[0]}; point is the HQ place's coordinate (city/building), country {cc}"+(f"; GLEIF HQ={'/'.join(sorted(lei_cc))}" if lei_cc else ''))
os.makedirs(f'{ROOT}/fixes',exist_ok=True)
def w(p,rows,cols):
    with open(p+'.new','w',newline='') as f:
        x=csv.DictWriter(f,fieldnames=cols,delimiter='\t',lineterminator='\n'); x.writeheader(); x.writerows(rows)
    os.replace(p+'.new',p)
w(OUT,rows,['id','field','old','new','source_url','retrieved','type','confidence','evidence'])
w(DUP,df,['name','country','n','verdict','members','evidence']); w(PAR,pf,['id','name','issue','verdict','evidence'])
json.dump({'by_type_conf':{f'{a}|{b}':v for (a,b),v in sorted(((k if isinstance(k,tuple) else (k,'')),v) for k,v in stats.items())},
           'dup_verdicts':collections.Counter(d['verdict'] for d in df),'parent_verdicts':collections.Counter(p['issue']+':'+p['verdict'].split('=')[0] for p in pf)},
          open(f'{ROOT}/fixes/summary-20261029.json','w'),indent=1)
print(json.dumps(json.load(open(f'{ROOT}/fixes/summary-20261029.json')),indent=1))
