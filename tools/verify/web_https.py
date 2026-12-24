#!/usr/bin/env python3
"""Box egress blocks plain http, so test the https:// form of every http:// website (16 hosts in parallel, polite)."""
import csv, json, os, concurrent.futures as cf
ROOT='/workspace/ultredex'
src=open(f'{ROOT}/tools/verify/web_check.py').read().replace('\nmain()\n','\n'); ns={}; exec(compile(src,'web_check','exec'),ns); check=ns['check']
OUT=f'{ROOT}/cache/web/sitecheck-https-20261029.jsonl'
done={json.loads(l)['url'] for l in open(OUT)} if os.path.exists(OUT) else set()
urls=list(dict.fromkeys('https://'+r['website'][7:] for r in csv.DictReader(open(f'{ROOT}/work/companies.tsv'),delimiter='\t') if r['website'].startswith('http://')))
urls=[u for u in urls if u not in done]; print('todo',len(urls),flush=True)
with open(OUT,'a') as f, cf.ThreadPoolExecutor(16) as ex:
    for i,rec in enumerate(ex.map(check,urls)):
        f.write(json.dumps(rec)+'\n'); f.flush()
        if i%250==0: print(i,flush=True)
print('done',flush=True)
