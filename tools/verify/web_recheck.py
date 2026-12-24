#!/usr/bin/env python3
"""Second pass, 4 threads: re-check URLs that looked dead (dns_fail/404/410) and the Wikidata P856 alternates of those orgs."""
import csv, json, glob, os, sys, concurrent.futures as cf
sys.argv=[sys.argv[0]]
ROOT='/workspace/ultredex'
import importlib.util
src=open(f'{ROOT}/tools/verify/web_check.py').read().replace('\nmain()\n','\n')
ns={}; exec(compile(src,'web_check','exec'),ns); check=ns['check']
OUT=f'{ROOT}/cache/web/sitecheck-recheck-20261029.jsonl'
first={}
for l in open(f'{ROOT}/cache/web/sitecheck-20261029.jsonl'): r=json.loads(l); first[r['url']]=r
dead={u for u,r in first.items() if r['status'] in ('dns_fail',404,410)}
p856={}
for f in glob.glob(f'{ROOT}/cache/wikidata/batch-*.json'):
    for b in json.load(open(f))['results']['bindings']:
        p856['Q'+b['item']['value'].rsplit('/Q',1)[1]]=[x for x in b.get('p856',{}).get('value','').split('|') if x]
alts=set()
for r in csv.DictReader(open(f'{ROOT}/work/companies.tsv'),delimiter='\t'):
    u=r['website'] or ('https://'+r['meta_website'].lstrip('/') if r['meta_website'] else '')
    if u in dead and r['wikidata_q']: alts|={a for a in p856.get('Q'+r['wikidata_q'],[]) if a not in first}
done=set()
if os.path.exists(OUT): done={json.loads(l)['url'] for l in open(OUT)}
urls=[u for u in sorted(dead|alts) if u not in done]
print('dead',len(dead),'alts',len(alts),'todo',len(urls),flush=True)
with open(OUT,'a') as f, cf.ThreadPoolExecutor(4) as ex:
    for rec in ex.map(check,urls): f.write(json.dumps(rec)+'\n'); f.flush()
print('done',flush=True)
