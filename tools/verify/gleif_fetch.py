#!/usr/bin/env python3
"""GLEIF LEI records (free public API) for LEIs listed on the companies' Wikidata items. 100 LEIs per call, 1 call / 3 s, cached."""
import json, glob, os, time, urllib.request, hashlib, sys
ROOT='/workspace/ultredex'; C=f'{ROOT}/cache/gleif'
leis=set()
for f in glob.glob(f'{ROOT}/cache/wikidata/batch-*.json'):
    for b in json.load(open(f))['results']['bindings']:
        leis |= {x for x in b.get('p1278',{}).get('value','').split('|') if len(x)==20}
leis=sorted(leis); print('leis', len(leis), flush=True)
for i in range(0,len(leis),100):
    b=leis[i:i+100]; f=f'{C}/lei-{hashlib.sha1(",".join(b).encode()).hexdigest()[:12]}.json'
    if os.path.exists(f): continue
    url='https://api.gleif.org/api/v1/lei-records?page[size]=100&filter[lei]='+','.join(b)
    for a in range(3):
        try:
            d=urllib.request.urlopen(urllib.request.Request(url,headers={'Accept':'application/vnd.api+json','User-Agent':'UltredexDataCheck/0.1 (https://github.com/ultredex)'}),timeout=60).read()
            json.loads(d); open(f+'.new','wb').write(d); os.replace(f+'.new',f); break
        except Exception as e: print('retry',i,e,file=sys.stderr,flush=True); time.sleep(30*(a+1))
    time.sleep(3)
print('done', flush=True)
