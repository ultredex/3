#!/usr/bin/env python3
"""Second, small Wikidata pass: (1) items in duplicate-name groups: IPEDS id (P1771), instance of (P31), located in (P131), inception;
(2) for orgs with >1 parent: is one listed parent an ancestor (P749/P127 chain) of another?  Cached under cache/wikidata/extra-*.json."""
import csv, json, os, time, urllib.request, urllib.parse, hashlib, sys
ROOT='/workspace/ultredex'; C=f'{ROOT}/cache/wikidata'
UA='UltredexDataCheck/0.1 (local data verification; https://github.com/ultredex) python-urllib'
EP='https://query.wikidata.org/sparql'
def sparql(q, tag):
    f=f'{C}/extra-{tag}-{hashlib.sha1(q.encode()).hexdigest()[:12]}.json'
    if os.path.exists(f): return json.load(open(f))
    for a in range(4):
        try:
            req=urllib.request.Request(EP, data=urllib.parse.urlencode({'query':q}).encode(), headers={'User-Agent':UA,'Accept':'application/sparql-results+json'})
            d=urllib.request.urlopen(req, timeout=120).read(); json.loads(d)
            open(f+'.new','wb').write(d); os.replace(f+'.new',f); time.sleep(6); return json.loads(d)
        except Exception as e: print('retry',tag,e,file=sys.stderr,flush=True); time.sleep(60*(a+1))
    raise SystemExit('failed '+tag)
qs=set()
for r in csv.DictReader(open(f'{ROOT}/work/dup_groups.tsv'),delimiter='\t'):
    for m in r['members'].split(' | '):
        e=m.split('~')[0]
        if e.startswith('wikidata:'): qs.add(e[9:])
qs=sorted(qs)
for i in range(0,len(qs),60):
    b=qs[i:i+60]
    sparql('''SELECT ?item (GROUP_CONCAT(DISTINCT ?ip;separator="|") AS ?p1771) (GROUP_CONCAT(DISTINCT ?cl;separator="|") AS ?p31)
     (GROUP_CONCAT(DISTINCT ?loc;separator="|") AS ?p131) (SAMPLE(?inc) AS ?p571) (SAMPLE(?d) AS ?desc) WHERE { VALUES ?item { %s }
     OPTIONAL { ?item wdt:P1771 ?ip } OPTIONAL { ?item wdt:P31 ?c . ?c rdfs:label ?cl FILTER(lang(?cl)="en") }
     OPTIONAL { ?item wdt:P131 ?l . ?l rdfs:label ?loc FILTER(lang(?loc)="en") } OPTIONAL { ?item wdt:P571 ?inc }
     OPTIONAL { ?item schema:description ?d FILTER(lang(?d)="en") } } GROUP BY ?item''' % ' '.join('wd:'+q for q in b), 'dup')
pairs=set()
for r in csv.DictReader(open(f'{ROOT}/work/multi_parent.tsv'),delimiter='\t'):
    ps=[p.split('~')[0] for p in r['parents'].split(' | ')]
    ps=[p[9:] for p in ps if p.startswith('wikidata:')]
    for a in ps:
        for b in ps:
            if a!=b: pairs.add((a,b))
pairs=sorted(pairs)
for i in range(0,len(pairs),80):
    b=pairs[i:i+80]
    sparql('SELECT ?a ?b WHERE { VALUES (?a ?b) { %s } ?a (wdt:P749|wdt:P127)+ ?b }' % ' '.join(f'(wd:{x} wd:{y})' for x,y in b), 'anc')
print('done', len(qs), len(pairs))
