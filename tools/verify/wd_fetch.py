#!/usr/bin/env python3
"""Polite Wikidata SPARQL batch fetch for Dex companies. Caches each batch JSON under cache/wikidata/.
Read-only, free public endpoint, ~1 request / 2 s."""
import csv, json, time, os, sys, hashlib, urllib.request, urllib.parse
ROOT='/workspace/ultredex'; C=f'{ROOT}/cache/wikidata'
UA='UltredexDataCheck/0.1 (local data verification; https://github.com/ultredex) python-urllib'
EP='https://query.wikidata.org/sparql'
Q='''SELECT ?item (SAMPLE(?lab) AS ?label) (GROUP_CONCAT(DISTINCT ?c;separator="|") AS ?p17)
 (GROUP_CONCAT(DISTINCT ?hqc;separator="|") AS ?p159cc) (GROUP_CONCAT(DISTINCT STRAFTER(STR(?hq),"entity/");separator="|") AS ?p159)
 (GROUP_CONCAT(DISTINCT ?w;separator="|") AS ?p856) (GROUP_CONCAT(DISTINCT STRAFTER(STR(?par),"entity/");separator="|") AS ?p749)
 (GROUP_CONCAT(DISTINCT STRAFTER(STR(?own),"entity/");separator="|") AS ?p127) (GROUP_CONCAT(DISTINCT ?lei;separator="|") AS ?p1278)
 (GROUP_CONCAT(DISTINCT ?cik;separator="|") AS ?p5531) (SAMPLE(?dis) AS ?p576) (SAMPLE(STRAFTER(STR(?tgt),"entity/")) AS ?redirect)
WHERE { VALUES ?item { %s }
 OPTIONAL { ?item owl:sameAs ?tgt }
 OPTIONAL { ?item rdfs:label ?lab FILTER(lang(?lab)="en") }
 OPTIONAL { ?item wdt:P17 ?cq . ?cq wdt:P297 ?c }
 OPTIONAL { ?item wdt:P159 ?hq . OPTIONAL { ?hq wdt:P17 ?hqcq . ?hqcq wdt:P297 ?hqc } }
 OPTIONAL { ?item wdt:P856 ?w }
 OPTIONAL { ?item wdt:P749 ?par }
 OPTIONAL { ?item wdt:P127 ?own }
 OPTIONAL { ?item wdt:P1278 ?lei }
 OPTIONAL { ?item wdt:P5531 ?cik }
 OPTIONAL { ?item wdt:P576 ?dis }
} GROUP BY ?item'''
def run(qids, bs=80):
    for i in range(0, len(qids), bs):
        b = qids[i:i+bs]; f = f'{C}/batch-{hashlib.sha1(" ".join(b).encode()).hexdigest()[:12]}.json'
        if os.path.exists(f): continue
        body = urllib.parse.urlencode({'query': Q % ' '.join('wd:'+q for q in b)}).encode()
        for attempt in range(4):
            try:
                req = urllib.request.Request(EP, data=body, headers={'User-Agent':UA,'Accept':'application/sparql-results+json','Content-Type':'application/x-www-form-urlencoded'})
                data = urllib.request.urlopen(req, timeout=90).read()
                json.loads(data); open(f+'.new','wb').write(data); os.replace(f+'.new', f); break
            except Exception as e:
                print('retry', i, e, file=sys.stderr, flush=True); time.sleep(60*(attempt+1))
        print(i+len(b), '/', len(qids), flush=True); time.sleep(6)
if __name__=='__main__':
    qids = sorted({'Q'+r['wikidata_q'] for r in csv.DictReader(open(f'{ROOT}/work/companies.tsv'), delimiter='\t') if r['wikidata_q']}, key=lambda q:int(q[1:]))
    json.dump({'retrieved': time.strftime('%Y-%m-%d'), 'endpoint': EP, 'n': len(qids)}, open(f'{C}/RUN.json','w'))
    run(qids)
