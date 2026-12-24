# Repeat-visit: same context, cache on; second load counts requests that hit the network (incl. 304 revalidations).
import asyncio, json, sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":1280,"height":800}); pg=await ctx.new_page()
        cdp=await ctx.new_cdp_session(pg); await cdp.send("Network.enable")
        await pg.goto(sys.argv[1],wait_until="load"); await pg.wait_for_timeout(7000)
        R={}
        cdp.on("Network.requestWillBeSent", lambda e: R.setdefault(e["requestId"],{"url":e["request"]["url"]}))
        def rr(e):
            if e["requestId"] in R: R[e["requestId"]].update(status=e["response"]["status"], fromcache=e["response"].get("fromDiskCache") or e["response"].get("fromMemoryCache"))
        cdp.on("Network.responseReceived", rr)
        def fin(e):
            if e["requestId"] in R: R[e["requestId"]]["bytes"]=e["encodedDataLength"]
        cdp.on("Network.loadingFinished", fin)
        await pg.goto(sys.argv[1],wait_until="load"); await pg.wait_for_timeout(7000)
        rs=list(R.values()); net=[r for r in rs if not r.get("fromcache")]
        n304=[r for r in net if r.get("status")==304]
        print(json.dumps({"total":len(rs),"from_cache":len(rs)-len(net),"network":len(net),"revalidated_304":len(n304),"net_bytes":sum(r.get("bytes",0) for r in net),"304_urls":[r["url"].split("workers.dev")[-1][:70] for r in n304]}))
        await b.close()
asyncio.run(main())
