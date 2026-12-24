import csv,json,collections,sys,gzip
def text(p):
    return gzip.open(p,'rt',newline='') if p.endswith('.gz') else open(p)
rows=list(csv.DictReader(text(sys.argv[1]))); wp=json.load(open(sys.argv[2])); base={x['church_id']:x for x in csv.DictReader(open(sys.argv[3]))} if len(sys.argv)>3 else {}
c=collections.defaultdict(collections.Counter)
for x in rows: c[x['diocese_id']][x['site_type']]+=1
out=[]
for did,v in wp.items():
    n=c[did]; par=n['parish_church']+n['cathedral']; allp=sum(n.values())
    exp=int(v['parishes']) if v['parishes'] else None
    out.append({'diocese_id':did,'diocese_name':base.get(did,{}).get('name',v.get('name','')),'expected_parishes':exp if exp is not None else '','expected_source':('https://en.wikipedia.org/wiki/'+v['wp_title'].replace(' ','_')) if exp is not None else '',
      'found_parish_churches':par,'found_missions':n['mission'],'found_other_sites':allp-par-n['mission'],'found_total':allp,
      'coverage_pct':round(100*par/exp,1) if exp else ''})
for did in c:
    if did not in wp: out.append({'diocese_id':did or '(none)','diocese_name':'','expected_parishes':'','expected_source':'','found_parish_churches':c[did]['parish_church']+c[did]['cathedral'],'found_missions':c[did]['mission'],'found_other_sites':sum(c[did].values())-c[did]['parish_church']-c[did]['cathedral']-c[did]['mission'],'found_total':sum(c[did].values()),'coverage_pct':''})
out.sort(key=lambda x:(x['coverage_pct']=='' ,x['coverage_pct'] if x['coverage_pct']!='' else 0))
w=csv.DictWriter(open(sys.argv[4],'w',newline=''),fieldnames=list(out[0].keys())); w.writeheader(); w.writerows(out)
E=[x for x in out if x['expected_parishes']!='']
te=sum(x['expected_parishes'] for x in E); tf=sum(x['found_parish_churches'] for x in E)
print('dioceses with expected',len(E),'expected',te,'found',tf,'pct',round(100*tf/te,1))
b=collections.Counter()
for x in E:
    p=x['coverage_pct']; b['<50' if p<50 else '50-80' if p<80 else '80-100' if p<=100 else '>100']+=1
print(b)
print('lowest:',[(x['diocese_id'].split(':')[1],x['expected_parishes'],x['found_parish_churches']) for x in E[:12]])
