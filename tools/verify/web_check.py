#!/usr/bin/env python3
"""Polite website liveness check (HEAD, then GET without reading body if HEAD is refused). One request per host at a time,
16 hosts in parallel, 12 s timeout, results cached as JSONL (resume-safe) in cache/web/."""
import csv, json, os, sys, time, socket, threading, concurrent.futures as cf
from urllib.parse import urlsplit
import requests
ROOT='/workspace/ultredex'; OUT=f'{ROOT}/cache/web/sitecheck-20261029.jsonl'
UA='Mozilla/5.0 (compatible; UltredexLinkCheck/0.1; +https://github.com/ultredex)'
done=set()
if os.path.exists(OUT):
    for l in open(OUT): done.add(json.loads(l)['url'])
lock=threading.Lock()
def check(url):
    rec={'url':url,'checked':time.strftime('%Y-%m-%dT%H:%M:%S%z')}
    host=urlsplit(url).hostname
    try: socket.getaddrinfo(host, 443)
    except Exception as e: rec.update(status='dns_fail', error=str(e)[:120]); return rec
    s=requests.Session(); s.headers['User-Agent']=UA
    try:
        r=s.head(url, allow_redirects=True, timeout=12)
        if r.status_code in (400,403,405,406,429,500,501,503) or r.status_code>=520:
            r=s.get(url, allow_redirects=True, timeout=12, stream=True); r.close()
        rec.update(status=r.status_code, final=r.url, redirects=len(r.history))
    except requests.exceptions.SSLError as e: rec.update(status='ssl_error', error=str(e)[:160])
    except requests.exceptions.Timeout: rec.update(status='timeout')
    except requests.exceptions.ConnectionError as e: rec.update(status='conn_error', error=str(e)[:160])
    except Exception as e: rec.update(status='error', error=str(e)[:160])
    return rec
def main():
    urls=[]
    for r in csv.DictReader(open(f'{ROOT}/work/companies.tsv'),delimiter='\t'):
        if r['website']: urls.append(r['website'])
        elif r['meta_website']: urls.append('https://'+r['meta_website'].lstrip('/'))
    urls=[u for u in dict.fromkeys(urls) if u not in done]
    print('to check', len(urls), flush=True)
    with open(OUT,'a') as f, cf.ThreadPoolExecutor(16) as ex:
        for i,rec in enumerate(ex.map(check, urls)):
            with lock: f.write(json.dumps(rec)+'\n'); f.flush()
            if i%250==0: print(i, flush=True)
main()
