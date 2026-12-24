#!/usr/bin/env python3
"""Territory-recoded copy of the store-point pack: country pr/gu/vi/as/mp/um -> us, admin1 us-xx. The v3 pack is not modified."""
import csv, gzip, io, os, sys, hashlib
csv.field_size_limit(sys.maxsize)
ROOT='/workspace/ultredex'; SRC=f'{ROOT}/static/points/org_location-establishment-v3-20261020.tsv.gz'
OUT=f'{ROOT}/static/points/org_location-establishment-main-20261029.tsv.gz'; T={'pr','gu','vi','as','mp','um'}
n=ch=0
with gzip.open(SRC,'rt',newline='') as f, open(OUT+'.new','wb') as raw, gzip.GzipFile(fileobj=raw,mode='wb',compresslevel=9,mtime=0,filename='') as gz, io.TextIOWrapper(gz,newline='') as g:
    r=csv.reader(f,delimiter='\t'); w=csv.writer(g,delimiter='\t',lineterminator='\n'); h=next(r); w.writerow(h)
    ic,ia=h.index('country'),h.index('admin1')
    for row in r:
        n+=1
        if row[ic] in T:
            if not row[ia] or not row[ia].startswith('us-'): row[ia]='us-'+row[ic]
            row[ic]='us'; ch+=1
        w.writerow(row)
os.replace(OUT+'.new',OUT)
print('pack rows',n,'territory rows recoded',ch, hashlib.sha256(open(OUT,'rb').read()).hexdigest()[:12])
