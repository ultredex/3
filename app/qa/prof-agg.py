import json,sys,collections
# per-sample stacks; find bursts (contiguous samples under a root JS call) >40ms and attribute self time
for f in sys.argv[1:]:
    p=json.load(open(f)); nodes={n['id']:n for n in p['nodes']}; par={}
    for n in p['nodes']:
        for c in n.get('children',[]): par[c]=n['id']
    def stack(i):
        s=[]
        while i in nodes:
            cf=nodes[i]['callFrame']; s.append(f"{cf['functionName'] or '(anon)'}@{cf['url'].split('/')[-1]}:{cf['lineNumber']}:{cf['columnNumber']}"); i=par.get(i)
        return s
    t=p['startTime']; samples=[]
    for sid,dt in zip(p['samples'],p['timeDeltas']): t+=dt; samples.append((t,sid))
    # group consecutive non-idle samples into bursts
    bursts=[];cur=[]
    for k,(t,sid) in enumerate(samples):
        nm=nodes[sid]['callFrame']['functionName']
        if nm in('(idle)','(program)','(garbage collector)') and nm=='(idle)':
            if cur: bursts.append(cur); cur=[]
        else: cur.append((t,sid))
    if cur: bursts.append(cur)
    big=[b for b in bursts if b[-1][0]-b[0][0]>30000]
    print('==',f,len(big),'bursts >30ms')
    for b in sorted(big,key=lambda b:b[0][0]-b[-1][0])[:4]:
        selfc=collections.Counter(); incl=collections.Counter()
        for i,(t,sid) in enumerate(b):
            w=(b[i+1][0]-t) if i+1<len(b) else 200
            st=stack(sid); selfc[st[0]]+=w
            for fr in set(st): incl[fr]+=w
        print(f" burst {(b[-1][0]-b[0][0])/1000:.0f}ms")
        print("  self:", " | ".join(f"{k} {v/1000:.1f}" for k,v in selfc.most_common(8)))
        print("  incl:", " | ".join(f"{k} {v/1000:.1f}" for k,v in incl.most_common(14)))
