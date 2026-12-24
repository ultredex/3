import json,sys,collections
for f in sys.argv[1:]:
    d=json.load(open(f)); ev=d['traceEvents'] if isinstance(d,dict) else d
    # renderer main thread = thread named CrRendererMain
    names={(e['pid'],e['tid']):e['args']['name'] for e in ev if e.get('ph')=='M' and e.get('name')=='thread_name'}
    mains={k for k,v in names.items() if v=='CrRendererMain'}
    X=[e for e in ev if e.get('ph')=='X' and (e['pid'],e['tid']) in mains and 'dur' in e]
    tasks=[e for e in X if e['name'] in('RunTask','ThreadControllerImpl::RunTask') and e['dur']>50000]
    print(f"== {f}: {len(tasks)} main-thread tasks >50ms")
    for t in sorted(tasks,key=lambda e:-e['dur'])[:6]:
        a,b=t['ts'],t['ts']+t['dur']
        kids=[e for e in X if a<=e['ts']<b and e is not t and e['dur']>2000]
        agg=collections.Counter()
        for k in kids:
            key=k['name']
            dd=k.get('args',{}).get('data',{})
            if k['name'] in('FunctionCall','EvaluateScript','TimerFire','FireAnimationFrame','EventDispatch','v8.callFunction'):
                key+=f" {dd.get('functionName','')}@{str(dd.get('url',''))[-30:]}:{dd.get('lineNumber','')} {dd.get('type','')}"
            agg[key]=max(agg[key],k['dur'])
        print(f" task {t['dur']/1000:.0f}ms:"," | ".join(f"{k} {v/1000:.0f}" for k,v in agg.most_common(8)))
