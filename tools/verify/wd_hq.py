#!/usr/bin/env python3
"""Coordinates and labels of the Wikidata P159 (headquarters location) items for brands (and their parent companies) that have no hq_in point.
Polite: 150 ids per SPARQL call, 6 s apart, cached in cache/wikidata/hq-*.json."""
import csv, json, glob, os, time, urllib.request, urllib.parse
ROOT='/workspace/ultredex'
wd={}
for f in glob.glob(f'{ROOT}/cache/wikidata/batch-*.json'):
    for b in json.load(open(f))['results']['bindings']:
        q=b['item']['value'].rsplit('/',1)[1]; g=lambda k:[x for x in b.get(k,{}).get('value','').split('|') if x]
        wd[q]=dict(p159=g('p159'),p749=g('p749'),p127=g('p127'))
q2e={'Q'+r['wikidata_q']:r['entity_id'] for r in csv.DictReader(open(f'{ROOT}/work/all_q.tsv'),delimiter='\t')}
rows=[r for r in csv.reader(open(f'{ROOT}/work/brand_hq_targets.tsv'),delimiter='\t')]
has_hq={r[1] for r in rows if r[3]=='t'}
need={('Q'+r[2]) for r in rows if r[3]=='f' and r[2]}
for r in rows:                                  # Wikidata parents of brands that are in Dex
    if r[0]=='brand' and r[2]:
        for p in wd.get('Q'+r[2],{}).get('p749',[])+wd.get('Q'+r[2],{}).get('p127',[]):
            if p in q2e and q2e[p] not in has_hq: need.add(p)
targets=sorted({h.rsplit('/',1)[-1] for q in need for h in wd.get(q,{}).get('p159',[])})
print('orgs needing hq',len(need),'p159 targets',len(targets),flush=True)
json.dump(sorted(need),open(f'{ROOT}/work/hq_need.json','w'))
for i in range(0,len(targets),150):
    f=f'{ROOT}/cache/wikidata/hq-{i:05d}.json'
    if os.path.exists(f): continue
    vals=' '.join('wd:'+t for t in targets[i:i+150])
    q=f"""SELECT ?h ?label ?coord ?cc WHERE {{ VALUES ?h {{ {vals} }}
      OPTIONAL {{ ?h rdfs:label ?label FILTER(lang(?label)='en') }} OPTIONAL {{ ?h wdt:P625 ?coord }}
      OPTIONAL {{ ?h wdt:P17/wdt:P297 ?cc }} }}"""
    url='https://query.wikidata.org/sparql?format=json&query='+urllib.parse.quote(q)
    for a in range(4):
        try:
            d=urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'UltredexDataCheck/0.1 (https://github.com/ultredex)'}),timeout=90).read(); json.loads(d)
            open(f+'.new','wb').write(d); os.replace(f+'.new',f); break
        except Exception as e: print('retry',i,e,flush=True); time.sleep(60*(a+1))
    time.sleep(6)
print('done',flush=True)
