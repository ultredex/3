# BUG-010 before/after: live site, with wadm.dex197 optionally replaced by patch/wadm.js via route interception.
import asyncio, json, sys, statistics as st
from playwright.async_api import async_playwright
URL="https://ultredex.ultredex.workers.dev/"; PATCH=open("app/public/wadm.js").read()
VIEWS=[("mexico z5",[23.5,-102],5),("guatemala z6",[15.5,-90.3],6),("europe/france z5",[46.5,2.5],5),("germany z6",[51,10],6),("texas border z6",[27.5,-99.5],6),("chicago z6",[41.9,-87.7],6),("ontario z5",[50,-85],5),("miami z6",[25.8,-80.3],6)]
async def run(p, mode, patched, views):
    b=await p.chromium.launch()
    vp={"width":1280,"height":800} if mode=="desktop" else {"width":390,"height":844}
    ctx=await b.new_context(viewport=vp, is_mobile=(mode=="mobile"), has_touch=(mode=="mobile"))
    pg=await ctx.new_page()
    if patched:
        async def h(route): await route.fulfill(status=200, content_type="application/javascript", body=PATCH)
        await pg.route("**/wadm.dex197.*.js", h)
    cdp=await ctx.new_cdp_session(pg); await cdp.send("Network.enable"); await cdp.send("Network.setCacheDisabled",{"cacheDisabled":True})
    R={}
    cdp.on("Network.requestWillBeSent", lambda e: R.setdefault(e["requestId"],{"url":e["request"]["url"],"t":e["timestamp"]}))
    def fin(e):
        if e["requestId"] in R: R[e["requestId"]]["bytes"]=e["encodedDataLength"]; R[e["requestId"]]["t1"]=e["timestamp"]
    cdp.on("Network.loadingFinished", fin)
    await pg.goto(URL, wait_until="load"); await pg.wait_for_timeout(7000)
    rs=list(R.values()); geo=[r for r in rs if "ultredex-geo" in r["url"]]
    t0=min(r["t"] for r in rs); last=max(r.get("t1",r["t"]) for r in rs)
    home={"reqs":len(rs),"bytes":sum(r.get("bytes",0) for r in rs),"geo_reqs":len(geo),"geo_bytes":sum(r.get("bytes",0) for r in geo),"last_response_ms":round((last-t0)*1000),"geo_urls":[r["url"].split("/")[-1] for r in geo]}
    out={"home":home,"views":{}}
    for name,c,z in views:
        await pg.evaluate("([c,z])=>{window.__map.setView(c,z,{animate:false})}",[c,z]); await pg.wait_for_timeout(3500)
        out["views"][name]=await pg.evaluate("()=>window.__wadm&&window.__wadm.shown()")
    await b.close(); return out
async def main():
    N=int(sys.argv[1]); res={}
    async with async_playwright() as p:
        for mode in ["desktop","mobile"]:
            for patched in [False,True]:
                k=f"{mode}-{'after' if patched else 'before'}"; runs=[]
                for i in range(N): runs.append(await run(p,mode,patched,VIEWS if i==0 else []))
                res[k]=runs; h=[r["home"] for r in runs]
                print(k,"reqs",[x["reqs"] for x in h],"bytes",[x["bytes"] for x in h],"geo",[(x["geo_reqs"],x["geo_bytes"]) for x in h],"lastresp_ms",[x["last_response_ms"] for x in h])
                print("   views",json.dumps(runs[0]["views"]))
    json.dump(res,open("perf/data/bug010-results.json","w"),indent=1)
asyncio.run(main())
