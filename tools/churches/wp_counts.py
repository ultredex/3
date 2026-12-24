import csv,json,re,urllib.request,urllib.parse,sys,time
UA={'User-Agent':'ultredex-parish-data/0.1 (ultrevote@gmail.com)'}
def wp(titles):
    q=urllib.parse.urlencode({'action':'query','format':'json','redirects':1,'prop':'revisions','rvprop':'content','rvslots':'main','titles':'|'.join(titles)})
    d=json.load(urllib.request.urlopen(urllib.request.Request('https://en.wikipedia.org/w/api.php?'+q,headers=UA)))
    m={}
    for r in d['query'].get('normalized',[]): m[r['from']]=r['to']
    red={}
    for r in d['query'].get('redirects',[]): red[r['from']]=r['to']
    pages={p['title']:p for p in d['query']['pages'].values()}
    out={}
    for t in titles:
        t2=m.get(t,t); t3=red.get(t2,t2); p=pages.get(t3)
        if p and 'revisions' in p: out[t]=(t3,p['revisions'][0]['slots']['main']['*'])
    return out
def parse(txt):
    def f(k):
        m=re.search(r'\|\s*'+k+r'\s*=\s*([^\n|]*)',txt,re.I)
        if not m: return ''
        v=re.sub(r'<ref.*?(</ref>|/>)','',m.group(1)); v=re.sub(r'\{\{.*?\}\}','',v)
        n=re.search(r'[\d,]+',v); return n.group(0).replace(',','') if n else ''
    return {'parishes':f('parishes'),'parishes_year_hint':re.search(r'population_as_of\s*=\s*([^\n|]*)',txt).group(1).strip() if re.search(r'population_as_of\s*=\s*([^\n|]*)',txt) else ''}
if __name__=='__main__':
    rows=json.load(open(sys.argv[1]))  # list of {id, titles:[...]}
    res={}
    alltitles=[t for r in rows for t in r['titles']]
    got={}
    for i in range(0,len(alltitles),40):
        got.update(wp(alltitles[i:i+40])); time.sleep(1)
    for r in rows:
        for t in r['titles']:
            if t in got:
                title,txt=got[t]; p=parse(txt); res[r['id']]={'wp_title':title,**p}; break
        else: res[r['id']]={'wp_title':'','parishes':'','parishes_year_hint':''}
    json.dump(res,open(sys.argv[2],'w'),indent=0)
    print(len(res),sum(1 for v in res.values() if v['parishes']))
