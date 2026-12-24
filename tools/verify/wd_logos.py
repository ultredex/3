#!/usr/bin/env python3
"""Build fixes/college-logos-20261119.tsv (migrations/0009_college_logos.sql).
1. One Wikidata SPARQL query: every item with an IPEDS id (P1771), its logo (P154) and seal (P158) files, and whether an
   athletics program names it (P1268) with league NCAA Division I (P118 = Q2842604). ~1 MB, cached in cache/wikidata-logos/.
2. Commons API imageinfo + extmetadata for those files, 50 titles per request (28 requests), cached in cache/commons/.
3. Keep files on Commons with a free license that maps to a dex.license id; skip NonFree, unmapped licenses,
   CC BY* files with no Artist, Wikidata 'unknown value', and extra values of the same role.
Run from the repo root. Read-only, free public endpoints, ~1 request/s."""
import os, subprocess, urllib.request, urllib.parse, json
os.makedirs('cache/wikidata-logos', exist_ok=True)
UA = 'UltredexDataCheck/0.1 (local data verification; https://github.com/ultredex) python-urllib'
Q1 = """SELECT ?item ?ipeds (GROUP_CONCAT(DISTINCT STR(?logo);separator="|") AS ?p154) (GROUP_CONCAT(DISTINCT STR(?seal);separator="|") AS ?p158) (SAMPLE(?d1) AS ?di) WHERE {
  ?item wdt:P1771 ?ipeds .
  OPTIONAL { ?item wdt:P154 ?logo }
  OPTIONAL { ?item wdt:P158 ?seal }
  OPTIONAL { ?team wdt:P1268 ?item ; wdt:P118 wd:Q2842604 . BIND(1 AS ?d1) }
} GROUP BY ?item ?ipeds
"""
if not os.path.exists('cache/wd-ipeds.json'):
    body = urllib.parse.urlencode({'query': Q1}).encode()
    req = urllib.request.Request('https://query.wikidata.org/sparql', data=body, headers={'User-Agent': UA, 'Accept': 'application/sparql-results+json'})
    data = urllib.request.urlopen(req, timeout=120).read(); json.loads(data); open('cache/wd-ipeds.json', 'wb').write(data)

# ---- Commons fetch
#!/usr/bin/env python3
"""Batched Commons imageinfo/extmetadata fetch (50 titles per request, ~1 req/s). Caches JSON under cache/commons/."""
import json, os, sys, time, hashlib, urllib.parse, urllib.request
UA='UltredexDataCheck/0.1 (local data verification; https://github.com/ultredex) python-urllib'
C='cache/commons'; os.makedirs(C, exist_ok=True)
def fetch(titles):
    out = {}
    for i in range(0, len(titles), 50):
        b = titles[i:i+50]; f = f'{C}/b-{hashlib.sha1("|".join(b).encode()).hexdigest()[:12]}.json'
        if not os.path.exists(f):
            q = urllib.parse.urlencode({'action':'query','format':'json','formatversion':'2','prop':'imageinfo','iiprop':'url|size|mime|sha1|extmetadata',
                 'iiextmetadatafilter':'LicenseShortName|License|LicenseUrl|NonFree|Restrictions|Artist|Credit|AttributionRequired|Copyrighted|UsageTerms','titles':'|'.join(b),'redirects':'1','maxlag':'5'})
            req = urllib.request.Request('https://commons.wikimedia.org/w/api.php', data=q.encode(), headers={'User-Agent':UA})
            for a in range(4):
                try: d = urllib.request.urlopen(req, timeout=60).read(); json.loads(d); open(f,'wb').write(d); break
                except Exception as e: print('retry', e, file=sys.stderr); time.sleep(10*(a+1))
            time.sleep(1)
        out[f] = b
    return out

g0 = lambda b,k: b.get(k,{}).get('value','')
_items = json.load(open('cache/wd-ipeds.json'))['results']['bindings']
_titles = sorted({'File:'+urllib.parse.unquote(x.split('Special:FilePath/')[1]) for b in _items for x in (g0(b,'p154')+'|'+g0(b,'p158')).split('|') if 'Special:FilePath/' in x})
fetch(_titles)
# ---- parse + build
import json, glob, re, html, collections
info = {}; norm = {}
for f in glob.glob('cache/commons/*.json'):
    d = json.load(open(f))['query']
    for n in d.get('normalized', []): norm[n['from']] = n['to']
    for r in d.get('redirects', []): norm[r['from']] = r['to']
    for p in d['pages']:
        info[p['title']] = p
def get(t):
    t2 = norm.get(t, t); t2 = norm.get(t2, t2); return info.get(t2)
def em(p, k):
    v = (p.get('imageinfo') or [{}])[0].get('extmetadata', {}).get(k, {}).get('value')
    return v
def strip(s):
    if s is None: return None
    s = re.sub(r'<[^>]+>', ' ', s); s = html.unescape(s); return re.sub(r'\s+', ' ', s).strip()

#!/usr/bin/env python3
"""Build fixes/college-logos-20261119.tsv from cached Wikidata SPARQL (P1771 IPEDS id, P154 logo, P158 seal,
NCAA D-I via an athletics program with P1268 -> item and P118 = Q2842604) and Commons extmetadata.
Keeps only files on Commons whose license maps to a dex.license id and is not NonFree. Writes skipped rows with a reason."""
import json, csv, collections, urllib.parse, sys
LIC = {'Public domain':'pd','CC0':'cc0-1.0','CC BY-SA 4.0':'cc-by-sa-4.0','CC BY-SA 3.0':'cc-by-sa-3.0','CC BY-SA 2.5':'cc-by-sa-2.5',
       'CC BY-SA 2.0':'cc-by-sa-2.0','CC BY 4.0':'cc-by-4.0','CC BY 3.0':'cc-by-3.0','CC BY 2.5':'cc-by-2.5','CC BY 2.0':'cc-by-2.0',
       'FAL':'fal','Copyrighted free use':'copyrighted-free-use','GPL':'gpl','GFDL':'gfdl'}
ATTR_REQ = {'cc-by-sa-4.0','cc-by-sa-3.0','cc-by-sa-2.5','cc-by-sa-2.0','cc-by-4.0','cc-by-3.0','cc-by-2.5','cc-by-2.0','fal','gfdl'}
RET = '2026-11-19'
g = lambda b,k: b.get(k,{}).get('value','')
rows, skip = [], []
items = json.load(open('cache/wd-ipeds.json'))['results']['bindings']
for b in sorted(items, key=lambda b:(int(g(b,'item').rsplit('Q',1)[1]), g(b,'ipeds'))):
    q = g(b,'item').rsplit('/',1)[1]; ip = g(b,'ipeds'); d1 = '1' if g(b,'di') else '0'
    for role, key in (('logo','p154'), ('seal','p158')):
        vals = [v for v in g(b,key).split('|') if v]
        for v in sorted(vals):
            base = dict(qid=q, ipeds=ip, role=role, ncaa_d1=d1)
            if 'Special:FilePath/' not in v: skip.append(dict(base, file='', reason='wikidata_unknown_value')); continue
            t = 'File:' + urllib.parse.unquote(v.split('Special:FilePath/')[1]); p = get(t)
            if p is None or p.get('missing') or not p.get('imageinfo'): skip.append(dict(base, file=t[5:], reason='not_on_commons')); continue
            ii = p['imageinfo'][0]; t = p['title']
            short = strip(em(p,'LicenseShortName')); nonfree = em(p,'NonFree'); restr = strip(em(p,'Restrictions')) or ''
            lid = LIC.get(short)
            if nonfree and str(nonfree).lower() not in ('false','0',''): skip.append(dict(base, file=t[5:], reason='nonfree')); continue
            if lid is None: skip.append(dict(base, file=t[5:], reason=f'license_unmapped:{short}')); continue
            artist = strip(em(p,'Artist')) or None
            if artist:  # Commons often renders 'Unknown author' twice (link text + title); keep one copy
                w = artist.split(' '); h = len(w) // 2
                if len(w) % 2 == 0 and h and w[:h] == w[h:]: artist = ' '.join(w[:h])
            if lid in ATTR_REQ and not artist: skip.append(dict(base, file=t[5:], reason='attribution_missing')); continue
            lic_long = strip(em(p,'UsageTerms')) or ''
            raw = short + (f' ({lic_long})' if lic_long and lic_long != short else '') + (f', restrictions: {restr}' if restr else '')
            rows.append(dict(base, file=t[5:], license_id=lid, license_raw=raw[:300], attribution=(artist or '')[:300],
                source_url=ii.get('descriptionurl') or 'https://commons.wikimedia.org/wiki/'+urllib.parse.quote(t.replace(' ','_')),
                is_trademark='1' if 'trademark' in restr.lower() else '0', mime=ii.get('mime',''), width=ii.get('width',''), height=ii.get('height',''),
                bytes=ii.get('size',''), sha1=ii.get('sha1',''), wikidata_url=f'https://www.wikidata.org/wiki/{q}', retrieved=RET))
# one logo and one seal per (qid, role): skip extra values, keep the first non-"old"/"former" title
keep, seen = [], {}
for r in rows:
    seen.setdefault((r['qid'], r['ipeds'], r['role']), []).append(r)
for k, rs in seen.items():
    rs.sort(key=lambda r: (any(w in r['file'].lower() for w in ('old', 'former', 'historic')), r['file']))
    keep.append(rs[0]); skip += [dict(qid=r['qid'], ipeds=r['ipeds'], role=r['role'], ncaa_d1=r['ncaa_d1'], file=r['file'], reason='extra_value_same_role') for r in rs[1:]]
keep.sort(key=lambda r: (int(r['qid'][1:]), r['ipeds'], r['role']))
F = ['qid','ipeds','role','file','license_id','license_raw','attribution','source_url','is_trademark','mime','width','height','bytes','sha1','ncaa_d1','wikidata_url','retrieved']
with open('fixes/college-logos-20261119.tsv','w',newline='') as f:
    w = csv.DictWriter(f, F, delimiter='\t', lineterminator='\n', quoting=csv.QUOTE_NONE, escapechar='\\'); w.writeheader()
    for r in keep: w.writerow({k: str(r[k]).replace('\t',' ').replace('\n',' ') for k in F})
with open('fixes/college-logos-skipped-20261119.tsv','w',newline='') as f:
    w = csv.DictWriter(f, ['qid','ipeds','role','file','ncaa_d1','reason'], delimiter='\t', lineterminator='\n'); w.writeheader(); w.writerows(skip)
print('kept', len(keep), collections.Counter(r['role'] for r in keep), 'skipped', collections.Counter(s['reason'] for s in skip))
print('licenses', collections.Counter(r['license_id'] for r in keep)); print('trademark', sum(r['is_trademark']=='1' for r in keep))
