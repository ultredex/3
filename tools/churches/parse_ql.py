import json,re,sys
def term(v):
    v=v.strip()
    if not v: return ''
    if v.startswith('<') and v.endswith('>'): return v[1:-1]
    m=re.match(r'^"(.*)"(\^\^<[^>]*>|@[\w-]+)?$',v,re.S)
    if m:
        s=m.group(1)
        return s.encode('utf-8').decode('unicode_escape').encode('latin-1').decode('utf-8') if '\\' in s else s
    return v
def load(fn):
    lines=open(fn,encoding='utf-8').read().split('\n')
    h=[x.lstrip('?') for x in lines[0].split('\t')]
    out={}
    for ln in lines[1:]:
        if not ln: continue
        p=ln.split('\t')
        if len(p)!=len(h): print('bad',len(p),ln[:100],file=sys.stderr); continue
        d={k:term(v) for k,v in zip(h,p)}
        o=d['o']
        if o in out:
            for k,v in d.items():
                if v and not out[o].get(k): out[o][k]=v
        else: out[o]=d
    return list(out.values())
if __name__=='__main__':
    r=load(sys.argv[1]); print(len(r)); print(sum(1 for x in r if x['c'])); print(r[0]); print([x['c'] for x in r[:3]])
