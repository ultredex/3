import json,sys,collections
f=sys.argv[1]; ev=json.load(open(f)); ev=ev['traceEvents'] if isinstance(ev,dict) else ev
names={(e['pid'],e['tid']):e['args']['name'] for e in ev if e.get('ph')=='M' and e.get('name')=='thread_name'}
mains={k for k,v in names.items() if v=='CrRendererMain'}
tasks=[e for e in ev if e.get('ph')=='X' and (e['pid'],e['tid']) in mains and e['name']=='ThreadControllerImpl::RunTask' and e.get('dur',0)>60000]
# profile chunks
nodes={};samples=[]
prof=[e for e in ev if e.get('name') in('Profile','ProfileChunk')]
starts={}
for e in prof:
    if e['name']=='Profile': starts[e['id']]=e['args']['data']['startTime']; continue
    d=e['args']['data']; cp=d.get('cpuProfile',{})
    for n in cp.get('nodes',[]): nodes[(e['id'],n['id'])]=n
    t=starts.get(e['id'],0)
    if not hasattr(sys,'_t'): sys._t={}
    t=sys._t.get(e['id'],t)
    for sid,dt in zip(cp.get('samples',[]),d.get('timeDeltas',[])):
        t+=dt; samples.append((t,(e['id'],sid)))
    sys._t[e['id']]=t
par={}
for k,n in nodes.items():
    if 'parent' in n: par[k]=(k[0],n['parent'])
def st(k):
    s=[]
    while k in nodes:
        cf=nodes[k]['callFrame']; s.append(f"{cf.get('functionName') or '(anon)'}:{cf.get('url','').split('/')[-1]}:{cf.get('lineNumber',-1)}:{cf.get('columnNumber',-1)}"); k=par.get(k)
    return s
for t in sorted(tasks,key=lambda e:-e['dur'])[:6]:
    a,b=t['ts'],t['ts']+t['dur']; sc=collections.Counter(); ic=collections.Counter(); n=0
    for ts,k in samples:
        if a<=ts<b:
            s=st(k); n+=1
            if s: sc[s[0]]+=1
            for x in set(s): ic[x]+=1
    print(f"task {t['dur']/1000:.0f}ms samples {n}")
    print(" self:",sc.most_common(6)); print(" incl:",ic.most_common(14))
