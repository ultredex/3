// Local page for dex search checks. Serves app/public and proxies the live
// udx046 snapshot. Chrome is the system binary, driven over the devtools socket.
import { spawn } from "node:child_process";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { ensureLocalBoot } from "./minify_boot.mjs";

const pub = join(dirname(fileURLToPath(import.meta.url)), "../public");

// The shipped bundle does not publish test hooks. Tests that call them get
// the assignments spliced back into the served script, inside the same closure.
const FIND_ANCHOR = "function ni(t){return Ia(udxGcMix(t))}";
const FIND_RETURN = 'return{n:rows.length,top:rows[0]?rows[0].n:"",id:rows[0]?rows[0].i:"",ghost:gh?gh.full:""}';
const FIND_HOOK = 'window.__udxFind=function(q){let s={q:i.q,gs:i.gs,gc:i.gc,gd:i.gd,gl:i.gl,topic:i.topic,view:i.view,dex:i.dex};i.q=q;i.gs="";i.gc="";i.gd="";i.gl="";i.topic="";i.view="dex";i.dex="";try{let rows=udxListed(!1),gh=udxGhostPick(rows,q);return{n:rows.length,top:rows[0]?rows[0].n:"",id:rows[0]?rows[0].i:"",ghost:gh?gh.full:""}}finally{i.q=s.q;i.gs=s.gs;i.gc=s.gc;i.gd=s.gd;i.gl=s.gl;i.topic=s.topic;i.view=s.view;i.dex=s.dex}};';

const HOOKS = [
  {
    name: "__udxInsData",
    mark: "window.__udxInsData=",
    anchor: "var Xs=new Map,vt=new Set",
    code: "window.__udxInsData=xc;",
  },
  {
    name: "__flushUrl",
    mark: "window.__flushUrl=",
    anchor: 'var ka=\'<svg viewBox="0 0 24 24" width="60%"',
    code: "window.__flushUrl=me;",
  },
  {
    name: "__udxEt",
    mark: "window.__udxEt=",
    anchor: "function Sa(t){let e=I(t);if(!e)return;let n=R.filter",
    code: 'window.__udxRe=Re;window.__udxEt=Et;window.__udxSetParent=function(t){if(!Qt())udxFam=i.dex;i.view="dex";i.dex=X(t);i.q="";i.open="";j="dir";As();$n();document.body.classList.contains("fltfs")&&q==="catMenu"&&Oa();Gi(),yt="",Du(),Bt="",ye()};window.__udxClearParent=function(){if(!Qt())return;if(UdxPar[i.dex])i.dex=UdxPar[i.dex];else i.dex=udxFam||we()?.f||"";i.open="";As();$n();document.body.classList.contains("fltfs")&&q==="catMenu"&&Oa();Gi(),yt="",Du(),ye()};',
  },
  {
    name: "__dexCheck",
    mark: "window.__dexCheck=",
    anchor: "function Wc(){uvCands()",
    code: 'window.__dexCheck=()=>({q:i.q,view:i.view,full:U,list:J.map(t=>t.i),scan:i.view==="dex"?udxListed(!0).map(t=>t.i):null,page:!dn&&!Ji&&re==null&&ft>=Math.min(gs,J.length)});',
  },
  {
    name: "__udxGhost",
    mark: "window.__udxGhost=",
    anchor: 'f("q").addEventListener("input"',
    code: 'window.__udxGhost=()=>({full:udxGhostFull,rest:(document.getElementById("qGhostRest")||{}).textContent||"",np:udxGhostNp|0,on:!!udxGhostFull});\n',
  },
  {
    name: "__udxSheet",
    mark: "window.__udxSheet=",
    anchor: 'function Ot(t){t&&document.body.classList.contains("fltfs")',
    code: "window.__udxSheet=Dn;",
  },
  {
    name: "__dexDots",
    mark: "window.__dexDots=",
    anchor: "return udxDotsNote(pts?pts.n:0),{bub:null,pts}",
    code: "return udxDotsNote(pts?pts.n:0),window.__dexDots={miss:[...udxDotsMiss],loaded:[...de.keys()],n:pts?pts.n:0},{bub:null,pts}",
    replace: true,
  },
  {
    name: "__dexLayer",
    mark: 'Object.defineProperty(window,"__dexLayer"',
    anchor: '{udxLayer="bubbles";const cs=',
    code: '{udxLayer="bubbles";Object.defineProperty(window,"__dexLayer",{get(){return udxLayer},set(v){udxLayer=v},configurable:!0});const cs=',
    replace: true,
  },
  {
    name: "__dexLyr",
    mark: "window.__dexLyr=",
    anchor: "requestAnimationFrame(()=>requestAnimationFrame(place));}",
    code: 'requestAnimationFrame(()=>requestAnimationFrame(place));window.__dexLyr={get mode(){return udxLayer},isOpen:()=>root.classList.contains("open"),labels:()=>[...opts.querySelectorAll(".opt")].map(b=>b.textContent)};}',
    replace: true,
  },
];

export function injectFind(src, { ids = false } = {}) {
  const retIds = 'return{n:rows.length,top:rows[0]?rows[0].n:"",id:rows[0]?rows[0].i:"",ghost:gh?gh.full:"",ids:rows.map(r=>r.i)}';
  if (src.includes("window.__udxFind=")) {
    if (!ids) return src;
    if (!src.includes(FIND_RETURN)) throw new Error("search result shape missing");
    return src.replace(FIND_RETURN, retIds);
  }
  if (!src.includes(FIND_ANCHOR)) throw new Error("find anchor missing");
  const hook = ids ? FIND_HOOK.replace(FIND_RETURN, retIds) : FIND_HOOK;
  return src.replace(FIND_ANCHOR, FIND_ANCHOR + hook);
}

// Splice every test hook into a copy of the shipped script. The current
// bundle (Qo="dex300") must still have each anchor; an older bundle skips
// a hook whose anchor is gone.
export function injectHooks(src, { ids = false, required } = {}) {
  const must = required ?? src.includes('Qo="dex300"');
  let out = src;
  if (out.includes(FIND_ANCHOR) || out.includes("window.__udxFind=")) out = injectFind(out, { ids });
  else if (must) throw new Error("find anchor missing");
  for (const hook of HOOKS) {
    if (out.includes(hook.mark)) continue;
    if (!out.includes(hook.anchor)) {
      if (must) throw new Error("hook anchor missing: " + hook.name);
      continue;
    }
    out = hook.replace ? out.replace(hook.anchor, hook.code) : out.replace(hook.anchor, hook.code + hook.anchor);
  }
  return out;
}

function serveJs(body, file = "") {
  let src = Buffer.isBuffer(body) ? body.toString("utf8") : String(body);
  // The page loads the minified hashed script. Tests still hook the editable
  // app.js closure, whose anchors the minified copy no longer contains.
  if (/\/app\.dex\d+\.[0-9a-f]{32}\.js$/.test(file) && !src.includes(FIND_ANCHOR)) {
    src = readFileSync(join(pub, "app.js"), "utf8");
  }
  if (!src.includes(FIND_ANCHOR) && !src.includes("window.__udxFind=") && !src.includes('Qo="dex300"')) return body;
  return Buffer.from(injectHooks(src));
}
const ORIGIN = process.env.UDX_ORIGIN || "https://ultredex.ultredex.workers.dev";
const CHROME = process.env.CHROME || "/opt/google/chrome/chrome";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".pmtiles": "application/octet-stream",
};

function typeOf(file) {
  const dot = file.lastIndexOf(".");
  return TYPES[file.slice(dot)] || "application/octet-stream";
}

export async function startServer({ overlays = {} } = {}) {
  await ensureLocalBoot();
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://127.0.0.1");
      const path = decodeURIComponent(url.pathname);
      if (process.env.UDX_LOG) console.error(req.method, path);
      if (overlays[path]) {
        const type = path === "/" ? "text/html; charset=utf-8" : typeOf(path);
        const body = path.endsWith(".js") ? serveJs(overlays[path], path) : overlays[path];
        res.writeHead(200, { "content-type": type, "cache-control": "no-cache" });
        res.end(body);
        return;
      }
      if (path.startsWith("/snap/") || path === "/valid-to.json") {
        const upstream = await fetch(ORIGIN + path + url.search);
        const buf = Buffer.from(await upstream.arrayBuffer());
        res.writeHead(upstream.status, {
          "content-type": upstream.headers.get("content-type") || "application/octet-stream",
          "cache-control": "no-cache",
        });
        res.end(buf);
        return;
      }
      const rel = path === "/" ? "index.html" : path.replace(/^\/+/, "");
      const file = normalize(join(pub, rel));
      if (!file.startsWith(pub) || !existsSync(file) || !statSync(file).isFile()) {
        res.writeHead(404);
        res.end("missing");
        return;
      }
      if (file.endsWith(".js")) {
        res.writeHead(200, { "content-type": typeOf(file), "cache-control": "no-cache" });
        res.end(serveJs(readFileSync(file), file));
        return;
      }
      res.writeHead(200, { "content-type": typeOf(file), "cache-control": "no-cache" });
      createReadStream(file).pipe(res);
    } catch (err) {
      res.writeHead(502);
      res.end(String(err && err.message || err));
    }
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({ server, port, close: () => new Promise((done) => server.close(done)) });
    });
  });
}

export async function openPage(port, { find = true } = {}) {
  const dir = `/tmp/udx-chrome-${port}`;
  const chrome = spawn(CHROME, [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-dev-shm-usage",
    `--window-size=1280,800`,
    `--remote-debugging-port=0`,
    `--user-data-dir=${dir}`,
    `http://127.0.0.1:${port}/`,
  ], { stdio: ["ignore", "ignore", "pipe"] });
  let stderr = "";
  chrome.stderr.on("data", (b) => { stderr += b.toString(); });
  const wsUrl = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("chrome did not open a devtools port\n" + stderr.slice(-500))), 20000);
    chrome.stderr.on("data", () => {
      const m = stderr.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) { clearTimeout(timer); resolve(m[1]); }
    });
    chrome.on("exit", (code) => { clearTimeout(timer); reject(new Error("chrome exited " + code)); });
  });
  const kill = () => { try { chrome.kill("SIGKILL"); } catch {} };
  const browser = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => { browser.onopen = resolve; browser.onerror = reject; });
  let seq = 0;
  const waiters = new Map();
  let loaded;
  let sessionId = null;
  const loadWait = new Promise((resolve) => { loaded = resolve; });
  browser.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && waiters.has(msg.id)) { waiters.get(msg.id)(msg); waiters.delete(msg.id); }
    if (msg.method === "Page.loadEventFired") loaded();
  };
  function call(method, params, sessionId) {
    const id = ++seq;
    browser.send(JSON.stringify({ id, method, params, sessionId }));
    return new Promise((resolve) => waiters.set(id, resolve));
  }
  const targets = await call("Target.getTargets");
  const infos = targets.result?.targetInfos || [];
  let page = infos.find((t) => t.type === "page" && t.url.includes("127.0.0.1")) || infos.find((t) => t.type === "page");
  if (!page) {
    const created = await call("Target.createTarget", { url: `http://127.0.0.1:${port}/` });
    page = { targetId: created.result.targetId };
  }
  const attached = await call("Target.attachToTarget", { targetId: page.targetId, flatten: true });
  sessionId = attached.result.sessionId;
  await call("Page.enable", {}, sessionId);
  await call("Page.addScriptToEvaluateOnNewDocument", {
    source: `window.__bootUrls=null;const __mark=()=>{if(window.__bootUrls||!document.body||document.body.dataset.ready!=="1")return;window.__bootUrls=performance.getEntriesByType("resource").map(e=>e.name);window.__bootNav=performance.getEntriesByType("navigation").map(e=>e.name)};new MutationObserver(__mark).observe(document.documentElement,{attributes:true,subtree:true,attributeFilter:["data-ready"]});`,
  }, sessionId);
  await call("Page.navigate", { url: `http://127.0.0.1:${port}/` }, sessionId);
  await Promise.race([loadWait, new Promise((_, rej) => setTimeout(() => rej(new Error("load timeout")), 15000))]);
  await call("Runtime.enable", {}, sessionId);
  async function evaluate(expression) {
    const msg = await call("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    }, sessionId);
    if (msg.result?.exceptionDetails) {
      throw new Error(msg.result.exceptionDetails.text + " " + JSON.stringify(msg.result.exceptionDetails.exception || ""));
    }
    return msg.result?.result?.value;
  }
  const boot = await evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { if (document.body && document.body.dataset.ready) { clearInterval(t); res({ urls: performance.getEntriesByType("resource").map(e => e.name), nav: performance.getEntriesByType("navigation").map(e => e.name) }); } else if (Date.now() - t0 > 15000) { clearInterval(t); rej(new Error("ready timeout")); } }, 20); })`);
  await evaluate(`localStorage.removeItem("udx.qhist.v1"); document.getElementById("q").focus(); new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { const ready = document.body.dataset.full === "1" && (${find ? "window.__udxFind" : "true"}); if (ready) { clearInterval(t); res(1); } else if (Date.now() - t0 > 20000) { clearInterval(t); rej(new Error("full timeout")); } }, 40); })`);
  async function press(key) {
    const code = /^[a-z]$/.test(key) ? "Key" + key.toUpperCase() : "Key" + key.toUpperCase();
    const vk = key.toUpperCase().charCodeAt(0);
    await call("Input.dispatchKeyEvent", {
      type: "keyDown", key, code, text: key, unmodifiedText: key,
      windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk,
    }, sessionId);
    await call("Input.dispatchKeyEvent", {
      type: "keyUp", key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk,
    }, sessionId);
  }
  return {
    evaluate,
    press,
    boot,
    async close() {
      try { browser.close(); } catch {}
      chrome.kill("SIGKILL");
    },
  };
}
