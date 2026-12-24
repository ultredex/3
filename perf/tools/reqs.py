# Capture every request on home load (desktop 1280x800 / mobile 390x844), sizes from CDP encodedDataLength.
import asyncio, json, sys, time
from playwright.async_api import async_playwright
URL = sys.argv[1]; MODE = sys.argv[2]; OUT = sys.argv[3]; WAIT = float(sys.argv[4]) if len(sys.argv)>4 else 8
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        if MODE == "mobile":
            ctx = await b.new_context(viewport={"width":390,"height":844}, device_scale_factor=3, is_mobile=True, has_touch=True,
                user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1")
        else:
            ctx = await b.new_context(viewport={"width":1280,"height":800})
        pg = await ctx.new_page()
        cdp = await ctx.new_cdp_session(pg)
        await cdp.send("Network.enable"); await cdp.send("Network.setCacheDisabled", {"cacheDisabled": True})
        reqs = {}
        cdp.on("Network.requestWillBeSent", lambda e: reqs.setdefault(e["requestId"], {"url": e["request"]["url"], "t0": e["timestamp"]}))
        def resp(e):
            r = reqs.get(e["requestId"]); 
            if r: r.update(status=e["response"]["status"], cc=e["response"]["headers"].get("cache-control") or e["response"]["headers"].get("Cache-Control"), type=e["type"], enc=e["response"]["headers"].get("content-encoding"))
        cdp.on("Network.responseReceived", resp)
        def fin(e):
            r = reqs.get(e["requestId"])
            if r: r.update(bytes=e["encodedDataLength"], t1=e["timestamp"])
        cdp.on("Network.loadingFinished", fin)
        t = time.time()
        await pg.goto(URL, wait_until="load")
        tload = time.time() - t
        await pg.wait_for_timeout(WAIT*1000)
        nav = await pg.evaluate("""() => { const n = performance.getEntriesByType('navigation')[0]; const lcp = window.__lcp; return {ttfb: n.responseStart, dcl: n.domContentLoadedEventEnd, load: n.loadEventEnd, zoom: window.__map && window.__map.getZoom(), center: window.__map && window.__map.getCenter()} }""")
        rs = list(reqs.values())
        json.dump({"url": URL, "mode": MODE, "nav": nav, "reqs": rs}, open(OUT, "w"), indent=1)
        tot = sum(r.get("bytes", 0) for r in rs)
        geo = [r for r in rs if "ultredex-geo" in r["url"]]
        print(MODE, "requests", len(rs), "bytes", tot, "geo", len(geo), sum(r.get("bytes",0) for r in geo), "nav", json.dumps(nav))
        for r in geo: print("  GEO", r.get("bytes"), r["url"])
        await b.close()
asyncio.run(main())
