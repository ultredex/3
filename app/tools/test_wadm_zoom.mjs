// dex279: wadm must not fetch current.json or the index while the zoom is
// below 4. The home fitBounds arms that layer, and on some viewports the fit
// settles below 4, so the check loads the home page many times. A fitBounds
// that stays below 4, and a flyTo that passes through those levels, follow.
import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(here, "../public/app.js"), "utf8");
const html = readFileSync(join(here, "../public/index.html"), "utf8");
assert.match(app, /Qo="dex300"/);
assert.match(html, /<!-- dex300 -->/);
assert.match(html, /<title>Ultredex<\/title>/);
assert.match(readFileSync(join(here, "../public/wadm.js"), "utf8"), /function zoomSettled\(\)/);

const CHROME = process.env.CHROME || "/opt/google/chrome/chrome";
// Wide enough to land on either side of zoom 4. The home fit is the US box.
const sizes = [
  [1280, 800], [1440, 900], [1920, 1080], [1024, 768], [800, 600],
  [390, 844], [412, 915], [768, 1024], [600, 800], [1280, 500],
  [1100, 700], [1366, 768], [1536, 864], [360, 740], [820, 1180],
  [1280, 720], [1600, 900], [390, 700], [1024, 600], [700, 500],
  [1280, 400], [900, 500],
];
assert.ok(sizes.length >= 20, "the home page is loaded at least 20 times");

const WRAP = `(() => {
  if (window.__wadmWrap) return;
  window.__wadmWrap = 1;
  window.__wadmReq = [];
  const orig = window.fetch;
  window.fetch = function(input, init) {
    try {
      const url = typeof input === "string" ? input : (input && input.url) || "";
      if (url.includes("wadm/current.json") || /wadm\\/index[^/]*\\.json/.test(url)) {
        const map = window.__map;
        window.__wadmReq.push({
          url: String(url),
          z: map ? map.getZoom() : null,
          anim: !!(map && map._animatingZoom),
        });
      }
    } catch (e) {}
    return orig.apply(this, arguments);
  };
})();`;

function bad(reqs) {
  return reqs.filter((r) => r.z == null || r.z < 4 || r.anim);
}
function kinds(reqs) {
  return {
    current: reqs.filter((r) => r.url.includes("wadm/current.json")).length,
    index: reqs.filter((r) => /wadm\/index[^/]*\.json/.test(r.url)).length,
  };
}

function launch() {
  const dir = `/tmp/udx-wadm-zoom-${Date.now()}`;
  const chrome = spawn(CHROME, [
    "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
    "--disable-dev-shm-usage", "--window-size=1280,800", "--remote-debugging-port=0",
    `--user-data-dir=${dir}`, "about:blank",
  ], { stdio: ["ignore", "ignore", "pipe"] });
  let stderr = "";
  chrome.stderr.on("data", (b) => { stderr += b.toString(); });
  const ready = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("chrome did not open a devtools port\n" + stderr.slice(-400))), 20000);
    chrome.stderr.on("data", () => {
      const m = stderr.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) { clearTimeout(timer); resolve(m[1]); }
    });
  });
  return { chrome, ready };
}

const session = launch();
const browser = new WebSocket(await session.ready);
await new Promise((resolve, reject) => { browser.onopen = resolve; browser.onerror = reject; });
let seq = 0;
const waiters = new Map();
browser.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && waiters.has(msg.id)) { waiters.get(msg.id)(msg); waiters.delete(msg.id); return; }
  if (msg.method === "Fetch.requestPaused") {
    const url = msg.params.request.url;
    const json = url.includes("current.json") ? '{"index":"wadm/index.c0dfb7aa.json"}' : '{"c":{}}';
    call("Fetch.fulfillRequest", {
      requestId: msg.params.requestId,
      responseCode: 200,
      responseHeaders: [
        { name: "Content-Type", value: "application/json" },
        { name: "Access-Control-Allow-Origin", value: "*" },
      ],
      body: Buffer.from(json).toString("base64"),
    }, msg.sessionId);
  }
};
const call = (method, params, sessionId) => {
  const id = ++seq;
  browser.send(JSON.stringify({ id, method, params, sessionId }));
  return new Promise((resolve) => waiters.set(id, resolve));
};

const { port, close } = await startServer();
try {
  const targets = await call("Target.getTargets");
  let page = (targets.result?.targetInfos || []).find((t) => t.type === "page");
  if (!page) page = { targetId: (await call("Target.createTarget", { url: "about:blank" })).result.targetId };
  const sid = (await call("Target.attachToTarget", { targetId: page.targetId, flatten: true })).result.sessionId;
  await call("Page.enable", {}, sid);
  await call("Runtime.enable", {}, sid);
  await call("Fetch.enable", {
    patterns: [{ urlPattern: "*wadm/current.json*" }, { urlPattern: "*wadm/index*.json*" }],
  }, sid);
  await call("Page.addScriptToEvaluateOnNewDocument", { source: WRAP }, sid);
  const evaluate = async (expression) => {
    const msg = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sid);
    if (msg.result?.exceptionDetails) {
      throw new Error(msg.result.exceptionDetails.text + " " + JSON.stringify(msg.result.exceptionDetails.exception || ""));
    }
    return msg.result?.result?.value;
  };

  let below = 0, atOrAbove = 0, bootBelowReq = 0, bootAboveReq = 0, fitReq = 0;
  let flew = false;
  for (const [w, h] of sizes) {
    await call("Emulation.setDeviceMetricsOverride", {
      width: w, height: h, deviceScaleFactor: 1, mobile: w < 700,
    }, sid);
    await call("Page.navigate", { url: `http://127.0.0.1:${port}/` }, sid);
    const boot = await evaluate(`new Promise((res, rej) => {
      const t0 = Date.now();
      let seen = 0;
      const t = setInterval(() => {
        const ready = document.body && document.body.dataset.ready === "1" && document.body.dataset.map === "1" && window.__map && window.__wadm;
        if (ready) seen = seen || Date.now();
        if (seen && Date.now() - seen > 400) {
          clearInterval(t);
          const build = document.getElementById("build");
          res({
            z: window.__map.getZoom(),
            req: window.__wadmReq.slice(),
            title: document.title,
            tip: build ? build.title : "",
          });
        } else if (Date.now() - t0 > 25000) {
          clearInterval(t);
          rej(new Error("ready ${w}x${h}"));
        }
      }, 40);
    })`);
    assert.equal(boot.title, "Ultredex", `${w}x${h} page title`);
    assert.match(boot.tip, /^Ultredex · app dex300 · snapshot /);
    const bootBad = bad(boot.req);
    assert.deepEqual(bootBad, [], `${w}x${h} boot z=${boot.z} requested wadm below 4: ${JSON.stringify(bootBad)}`);
    if (boot.z < 4) {
      below++;
      bootBelowReq += boot.req.length;
      const fit = await evaluate(`new Promise((res) => {
        window.__wadmReq.length = 0;
        window.__map.fitBounds([[24, -125], [49, -66]], { animate: false, paddingTopLeft: [16, 180], paddingBottomRight: [70, 70] });
        setTimeout(() => res({ z: window.__map.getZoom(), req: window.__wadmReq.slice() }), 400);
      })`);
      assert.ok(fit.z < 4, `${w}x${h} fit zoom ${fit.z} stayed below 4`);
      assert.deepEqual(bad(fit.req), [], `${w}x${h} fitBounds at z=${fit.z} fetched wadm: ${JSON.stringify(fit.req)}`);
      assert.equal(fit.req.length, 0, `${w}x${h} fitBounds below 4 made a wadm request`);
      fitReq += fit.req.length;
      if (!flew) {
        const fly = await evaluate(`new Promise((res) => {
          window.__wadmReq.length = 0;
          window.__map.setView([51.2, 10.4], 2, { animate: false });
          const during = [];
          window.__map.flyTo([51.2, 10.4], 6, { duration: 0.8 });
          const t = setInterval(() => { during.push({ z: window.__map.getZoom(), n: window.__wadmReq.length, low: window.__wadmReq.filter((r) => r.z == null || r.z < 4).length }); }, 50);
          setTimeout(() => {
            clearInterval(t);
            setTimeout(() => res({ during, z: window.__map.getZoom(), req: window.__wadmReq.slice() }), 400);
          }, 700);
        })`);
        const mid = fly.during.filter((s) => s.low > 0);
        assert.deepEqual(mid, [], `flyTo passed below 4 with a wadm request: ${JSON.stringify(mid)}`);
        assert.ok(fly.during.some((s) => s.z < 4), "flyTo passed through a zoom below 4");
        assert.ok(fly.during.some((s) => s.z < 4 && s.n === 0), "no wadm request while the fly was still below 4");
        assert.ok(fly.z >= 4, `fly settled at ${fly.z}`);
        const flyBad = bad(fly.req);
        assert.deepEqual(flyBad, [], `flyTo fetched below 4: ${JSON.stringify(flyBad)}`);
        const got = kinds(fly.req);
        assert.equal(got.current, 1, "settling at zoom 6 over a covered country loads current.json once");
        assert.equal(got.index, 1, "settling at zoom 6 over a covered country loads the index once");
        assert.ok(fly.req.every((r) => r.z >= 4), JSON.stringify(fly.req));
        flew = true;
      }
    } else {
      atOrAbove++;
      const got = kinds(boot.req);
      assert.equal(got.current, 0, `${w}x${h} z=${boot.z} US home loads no wadm current.json`);
      assert.equal(got.index, 0, `${w}x${h} z=${boot.z} US home loads no wadm index`);
      bootAboveReq += boot.req.length;
    }
  }
  assert.ok(below >= 1, "at least one home load settled below zoom 4");
  assert.ok(atOrAbove >= 1, "at least one home load settled at zoom 4 or above");
  assert.equal(bootBelowReq, 0);
  assert.equal(fitReq, 0);
  assert.ok(flew, "animated zoom was exercised");
  console.log(`dex279 wadm zoom: ${sizes.length} home loads, ${below} settled below 4 with ${bootBelowReq} wadm requests, ${atOrAbove} at zoom 4+ with ${bootAboveReq} requests, fitBounds below 4 made ${fitReq} requests`);
} finally {
  try { browser.close(); } catch {}
  session.chrome.kill("SIGKILL");
  await close();
}
