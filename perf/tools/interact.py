# Search keystroke -> #list DOM update latency, and list-row click -> #profile populated latency, on the live site.
import asyncio, json, sys, statistics as st
from playwright.async_api import async_playwright
URL=sys.argv[1]; MODE=sys.argv[2]; CPU=float(sys.argv[3]) if len(sys.argv)>3 else 1
WORDS=["starbucks","chicago","mcdonalds","harvard","texas"]
JS_ARM="""(sel)=>{window.__t=null;const el=document.querySelector(sel);window.__done=new Promise(res=>{const mo=new MutationObserver(()=>{mo.disconnect();requestAnimationFrame(()=>res(performance.now()))});mo.observe(el,{childList:true,subtree:true,characterData:true,attributes:true})});}"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        vp={"width":1280,"height":800} if MODE=="desktop" else {"width":390,"height":844}
        ctx=await b.new_context(viewport=vp,is_mobile=MODE=="mobile",has_touch=MODE=="mobile")
        pg=await ctx.new_page(); cdp=await ctx.new_cdp_session(pg)
        if CPU>1: await cdp.send("Emulation.setCPUThrottlingRate",{"rate":CPU})
        await pg.goto(URL,wait_until="load"); await pg.wait_for_timeout(6000)
        if not await pg.is_visible("#q"): await pg.click("#bSearch"); await pg.wait_for_timeout(2500)
        await pg.evaluate("()=>{window.__ev=[];new PerformanceObserver(l=>{for(const e of l.getEntries())if(e.name==='keydown'||e.name==='keypress'||e.name==='keyup'||e.name==='pointerup'||e.name==='click')window.__ev.push(e.duration)}).observe({type:'event',buffered:false,durationThreshold:16})}")
        keys=[]; first=[]
        for w in WORDS:
            await pg.fill("#q",""); await pg.wait_for_timeout(800)
            for i,ch in enumerate(w):
                await pg.evaluate(JS_ARM,"#list")
                t0=await pg.evaluate("()=>performance.now()")
                await pg.keyboard.type(ch) if await pg.evaluate("()=>document.activeElement&&document.activeElement.id==='q'") else (await pg.focus("#q"), await pg.keyboard.type(ch))
                try: t1=await pg.evaluate("()=>Promise.race([window.__done,new Promise(r=>setTimeout(()=>r(null),3000))])")
                except Exception: t1=None
                if t1: (first if i==0 else keys).append(t1-t0)
                await pg.wait_for_timeout(250)
        # profile open: clear search, click first list row
        prof=[]
        for w in WORDS:
            await pg.fill("#q",w); await pg.wait_for_timeout(1500)
            row=await pg.query_selector("#list li")
            if not row: continue
            await pg.evaluate(JS_ARM,"#profile")
            t0=await pg.evaluate("()=>performance.now()")
            await row.click()
            t1=await pg.evaluate("()=>Promise.race([window.__done,new Promise(r=>setTimeout(()=>r(null),5000))])")
            if t1: prof.append(t1-t0)
            await pg.keyboard.press("Escape"); await pg.wait_for_timeout(1200)
            if not await pg.is_visible("#q"): await pg.click("#bSearch"); await pg.wait_for_timeout(1500)
        evd=await pg.evaluate("()=>window.__ev")
        f=lambda v: dict(n=len(v),med=round(st.median(v)) if v else None,p90=round(sorted(v)[int(0.9*(len(v)-1))]) if v else None,max=round(max(v)) if v else None)
        print(json.dumps({"mode":MODE,"cpu":CPU,"first_key":f(first),"later_keys":f(keys),"profile_open":f(prof),"event_timing_ge16ms":f(evd)}))
        await b.close()
asyncio.run(main())
