#!/usr/bin/env python3
"""For items about to get country=us from Wikidata: is the item (P131*) or its HQ (P159/P131*) inside a US territory? Dex codes territories separately."""
import csv, json, os, time, urllib.request, urllib.parse
ROOT='/workspace/ultredex'
T={'Q1183':'pr','Q16635':'gu','Q11703':'vi','Q16641':'as','Q16644':'mp'}
qs=sorted({r['id'][9:] for r in csv.DictReader(open(f'{ROOT}/fixes/companies-20261029.tsv'),delimiter='\t') if r['field']=='country' and r['new']=='us' and r['id'].startswith('wikidata:')})
out={}
for i in range(0,len(qs),150):
    f=f'{ROOT}/cache/wikidata/terr-{i:05d}.json'
    if not os.path.exists(f):
        q=f"""SELECT ?item ?t WHERE {{ VALUES ?item {{ {' '.join('wd:'+x for x in qs[i:i+150])} }} VALUES ?t {{ {' '.join('wd:'+x for x in T)} }}
          {{ ?item wdt:P131+ ?t }} UNION {{ ?item wdt:P159/wdt:P131* ?t }} UNION {{ ?item wdt:P276/wdt:P131* ?t }} }}"""
        url='https://query.wikidata.org/sparql?format=json&query='+urllib.parse.quote(q)
        for a in range(4):
            try:
                d=urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'UltredexDataCheck/0.1 (https://github.com/ultredex)'}),timeout=90).read(); json.loads(d)
                open(f+'.new','wb').write(d); os.replace(f+'.new',f); break
            except Exception as e: print('retry',i,e,flush=True); time.sleep(60*(a+1))
        time.sleep(6)
    for b in json.load(open(f))['results']['bindings']: out[b['item']['value'].rsplit('/',1)[1]]=T[b['t']['value'].rsplit('/',1)[1]]
json.dump(out,open(f'{ROOT}/cache/wikidata/territory-map.json','w'))
print(len(qs),'checked;',len(out),'in territories',flush=True)
