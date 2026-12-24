#!/usr/bin/env python3
"""Pass 3: (a) GET-recheck every URL whose HEAD said 404/410 (some servers 404 on HEAD); (b) check each part of multi-value website fields."""
import csv, json, os, re, glob, time, socket, concurrent.futures as cf
from urllib.parse import urlsplit
import requests
ROOT='/workspace/ultredex'; OUT=f'{ROOT}/cache/web/sitecheck-get-20261029.jsonl'
UA='Mozilla/5.0 (compatible; UltredexLinkCheck/0.1; +https://github.com/ultredex)'
def get(url):
    rec={'url':url,'checked':time.strftime('%Y-%m-%dT%H:%M:%S%z'),'method':'GET'}
    try: socket.getaddrinfo(urlsplit(url).hostname,443)
    except Exception as e: rec.update(status='dns_fail',error=str(e)[:120]); return rec
    try:
        r=requests.get(url,headers={'User-Agent':UA,'Accept':'text/html,*/*'},allow_redirects=True,timeout=15,stream=True); r.close()
        rec.update(status=r.status_code,final=r.url,redirects=len(r.history))
    except requests.exceptions.SSLError as e: rec.update(status='ssl_error',error=str(e)[:160])
    except requests.exceptions.Timeout: rec.update(status='timeout')
    except requests.exceptions.ConnectionError as e: rec.update(status='conn_error',error=str(e)[:160])
    except Exception as e: rec.update(status='error',error=str(e)[:160])
    return rec
urls=set()
for f in glob.glob(f'{ROOT}/cache/web/sitecheck-[!g]*.jsonl'):
    for l in open(f):
        r=json.loads(l)
        if r['status'] in (404,410) and ';' not in r['url']: urls.add(r['url'])
for r in csv.DictReader(open(f'{ROOT}/work/companies.tsv'),delimiter='\t'):
    for k in ('website','meta_website'):
        if re.search(r'[;, ]',r[k].strip()):
            for p in re.split(r'[;,\s]+',r[k].strip()):
                if p: urls.add(p if '://' in p else 'https://'+p.lstrip('/'))
urls={u.replace('http://','https://',1) if u.startswith('http://') else u for u in urls} | {u for u in urls if not u.startswith('http://')}
done={json.loads(l)['url'] for l in open(OUT)} if os.path.exists(OUT) else set()
todo=sorted(u for u in urls if u not in done); print('todo',len(todo),flush=True)
with open(OUT,'a') as f, cf.ThreadPoolExecutor(8) as ex:
    for rec in ex.map(get,todo): f.write(json.dumps(rec)+'\n'); f.flush()
print('done',flush=True)
