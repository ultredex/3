// dex300: ?embed=1 stays on Directory and shares Saved state with v4.
// Chromium and WebKit, one browser at a time, phone and desktop.
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, "../public");
const ORIGIN = process.env.UDX_ORIGIN || "https://ultredex.ultredex.workers.dev";
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".pmtiles": "application/octet-stream",
};

const PARENT_HTML = `<!doctype html>
<html><head><meta charset="utf-8"><title>embed parent</title></head>
<body>
<iframe id="app" style="width:100%;height:100vh;border:0"></iframe>
<script>
  window.__msgs = [];
  window.addEventListener("message", (event) => { window.__msgs.push({ origin: event.origin, data: event.data }); });
  const src = new URLSearchParams(location.search).get("src") || "/?embed=1";
  document.getElementById("app").src = src;
</script>
</body></html>`;

function typeOf(file) {
  const dot = file.lastIndexOf(".");
  return TYPES[file.slice(dot)] || "application/octet-stream";
}

function startServer() {
  const bad = [];
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://127.0.0.1");
      if (url.pathname === "/__embed_parent.html") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" });
        res.end(PARENT_HTML);
        return;
      }
      const path = decodeURIComponent(url.pathname);
      const rel = path === "/" ? "index.html" : path.replace(/^\/+/, "");
      const file = normalize(join(pub, rel));
      if (file.startsWith(pub) && existsSync(file) && statSync(file).isFile()) {
        res.writeHead(200, { "content-type": typeOf(file), "cache-control": "no-cache" });
        createReadStream(file).pipe(res);
        return;
      }
      const headers = {};
      if (req.headers.range) headers.range = req.headers.range;
      const upstream = await fetch(ORIGIN + path + url.search, { headers, signal: AbortSignal.timeout(20000) });
      if (upstream.status >= 400) bad.push(upstream.status + " " + path);
      const buf = Buffer.from(await upstream.arrayBuffer());
      const out = {
        "content-type": upstream.headers.get("content-type") || "application/octet-stream",
        "cache-control": "no-cache",
      };
      if (upstream.headers.get("content-range")) out["content-range"] = upstream.headers.get("content-range");
      res.writeHead(upstream.status, out);
      res.end(buf);
    } catch (err) {
      bad.push("502 " + req.url);
      res.writeHead(502);
      res.end(String(err && err.message || err));
    }
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({
        port,
        bad,
        close: () => new Promise((done) => server.close(done)),
      });
    });
  });
}

function encodeState(diff) {
  return "#s=" + Buffer.from(JSON.stringify(diff), "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decodeHash(hash) {
  const m = /#s=([A-Za-z0-9_-]+)/.exec(hash || "");
  if (!m) return {};
  try {
    const pad = m[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(Buffer.from(pad, "base64").toString("utf8"));
  } catch {
    return {};
  }
}

const SNAP = `(() => {
  const views = {};
  for (const id of ["savedView", "newsView", "dexView"]) {
    const el = document.getElementById(id);
    views[id] = el ? getComputedStyle(el).display : "missing";
  }
  const profile = document.getElementById("profile");
  return {
    ready: document.body.dataset.ready || "",
    map: document.body.dataset.map || "",
    q: (document.getElementById("q") || {}).value || "",
    hash: location.hash,
    search: location.search,
    href: location.href,
    views,
    profileHidden: profile ? profile.hidden : true,
    profileText: profile ? (profile.innerText || "").replace(/\\s+/g, " ").trim() : "",
    save: !!document.getElementById("saveBtn"),
    navDex: !!document.getElementById("navDex"),
    ntslot: !!document.querySelector(".ntslot"),
  };
})()`;

async function waitFor(page, pred, label) {
  const started = Date.now();
  let last = null;
  while (Date.now() - started < 25000) {
    last = await page.evaluate(SNAP);
    if (pred(last)) return last;
    await page.waitForTimeout(80);
  }
  throw new Error(label + " " + JSON.stringify(last));
}

async function frameSnap(frame) {
  return frame.evaluate(SNAP);
}

async function waitFrame(frame, pred, label) {
  const started = Date.now();
  let last = null;
  while (Date.now() - started < 25000) {
    last = await frameSnap(frame);
    if (pred(last)) return last;
    await new Promise((r) => setTimeout(r, 80));
  }
  throw new Error(label + " " + JSON.stringify(last));
}

function assertViewsHidden(snap, label) {
  assert.equal(snap.views.savedView, "none", label + " savedView");
  assert.equal(snap.views.newsView, "none", label + " newsView");
  assert.equal(snap.views.dexView, "none", label + " dexView");
}

async function exercise(browserType, name, viewport) {
  const server = await startServer();
  const browser = await browserType.launch();
  const errors = [];
  const failed = [];
  const base = `http://127.0.0.1:${server.port}`;

  function watch(page) {
    page.setDefaultTimeout(45000);
    page.setDefaultNavigationTimeout(45000);
    page.on("pageerror", (err) => errors.push("page " + err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push("console " + msg.text());
    });
    page.on("response", (res) => {
      if (res.status() >= 400) failed.push(res.status() + " " + res.url());
    });
  }

  try {
    const page = await browser.newPage({ viewport });
    watch(page);
    await page.goto(base + "/?embed=1", { waitUntil: "commit" });
    await waitFor(page, (s) => s.ready === "1" && s.map === "1", name + " embed ready");
    assert.equal(await page.evaluate(() => !!document.getElementById("navDex")), false, "navDex stayed gone");
    assertViewsHidden(await page.evaluate(SNAP), name + " initial");

    await page.evaluate(() => {
      if (document.getElementById("navTabs")) return;
      const nav = document.createElement("nav");
      nav.id = "navTabs";
      nav.innerHTML = '<button type="button" class="nt" data-tab="prof" id="navProf">Profile</button><button type="button" class="nt" data-tab="dir" id="navDir">Directory</button><div class="ntslot" aria-hidden="true"></div><button type="button" class="nt" data-tab="saved" id="navSaved">Saved</button><button type="button" class="nt" data-tab="news" id="navNews">News</button><button type="button" class="nt" data-tab="dex" id="navDexProbe">Dex</button>';
      document.body.appendChild(nav);
    });
    for (const id of ["navProf", "navSaved", "navNews", "navDexProbe"]) {
      await page.click("#" + id);
      await page.waitForTimeout(120);
      const snap = await page.evaluate(SNAP);
      assertViewsHidden(snap, name + " after " + id);
      assert.equal(snap.profileHidden, true, name + " " + id + " left Directory");
    }
    const switchTabs = await page.evaluate(() => window.__switchTab || 0);
    assert.equal(switchTabs, 0);

    const openHash = encodeState({ open: "wikidata:Q37158", dex: "wikidata:Q37158" });
    await page.goto(base + "/?embed=1" + openHash, { waitUntil: "commit" });
    const opened = await waitFor(page, (s) => s.save && /Starbucks/.test(s.profileText) && !s.profileHidden, name + " Starbucks profile");
    assertViewsHidden(opened, name + " profile");
    assert.match(opened.profileText, /Starbucks/);

    const parent = await browser.newPage({ viewport });
    watch(parent);
    await parent.goto(base + "/__embed_parent.html?src=" + encodeURIComponent("/?embed=1" + openHash), { waitUntil: "commit" });
    const app = parent.frameLocator("#app");
    await app.locator("#saveBtn").waitFor({ timeout: 25000 });
    const frame = parent.frames().find((f) => f !== parent.mainFrame());
    if (!frame) throw new Error(name + " iframe missing");
    await waitFrame(frame, (s) => s.ready === "1" && s.save && /Starbucks/.test(s.profileText), name + " iframe Starbucks");
    await app.locator("#saveBtn").click();
    const saveMsg = await parent.waitForFunction(() => (window.__msgs || []).map((m) => m.data).find((d) => d && d.type === "save"), null, { timeout: 10000 });
    const saved = await saveMsg.jsonValue();
    assert.equal(saved.v, 1);
    assert.equal(saved.type, "save");
    assert.equal(saved.action, "save");
    assert.match(saved.hash, /^#s=/);
    assert.equal(saved.payload.hash, saved.hash);
    assert.equal(saved.payload.action, "save");
    assert.ok(saved.state && typeof saved.state === "object");
    assert.ok(saved.payload.state && typeof saved.payload.state === "object");
    assert.match(String(saved.payload.url || ""), /embed=1/);
    assert.ok(saved.id);
    assert.ok(saved.title);

    await parent.evaluate(() => {
      const frame = document.getElementById("app").contentWindow;
      frame.postMessage({ v: 1, type: "getState" }, location.origin);
    });
    const stateMsg = await parent.waitForFunction(() => (window.__msgs || []).map((m) => m.data).find((d) => d && d.type === "state"), null, { timeout: 10000 });
    const state = await stateMsg.jsonValue();
    assert.equal(state.v, 1);
    assert.equal(state.type, "state");
    assert.ok(state.payload && state.payload.state);
    assert.match(state.payload.hash || "", /^#s=/);
    assert.equal(typeof state.payload.state.q, "string");

    const restoreHash = encodeState({ q: "ada", dex: "wikidata:Q37158", gs: "06", gc: "06075", open: "wikidata:Q37158" });
    await parent.evaluate((hash) => {
      window.__msgs = [];
      const frame = document.getElementById("app").contentWindow;
      frame.postMessage({ v: 1, type: "restoreState", payload: { hash, state: { q: "ada", dex: "wikidata:Q37158", gs: "06", open: "wikidata:Q37158" } } }, location.origin);
    }, restoreHash);
    const restoredMsg = await parent.waitForFunction(() => (window.__msgs || []).map((m) => m.data).find((d) => d && d.type === "stateRestored"), null, { timeout: 10000 });
    const restored = await restoredMsg.jsonValue();
    assert.equal(restored.v, 1);
    assert.equal(restored.type, "stateRestored");
    assert.match(restored.payload.hash, /^#s=/);
    const after = await waitFrame(frame, (s) => s.q === "ada" && /embed=1/.test(s.search) && decodeHash(s.hash).gs === "06", name + " restoreState");
    const restoredState = decodeHash(after.hash);
    assert.equal(after.q, "ada");
    assert.equal(restoredState.dex, "wikidata:Q37158");
    assert.equal(restoredState.gs, "06");
    assert.equal(restoredState.open, "wikidata:Q37158");
    assert.match(after.search, /embed=1/);
    assert.equal(after.search.includes("restore="), false);
    const profileKept = await waitFrame(frame, (s) => !s.profileHidden && /Starbucks/.test(s.profileText), name + " restore kept profile");
    assertViewsHidden(profileKept, name + " restored profile");

    await parent.evaluate(() => {
      window.__msgs = [];
      const frame = document.getElementById("app").contentWindow;
      frame.postMessage({ v: 1, type: "restoreState", hash: "", state: { q: "maine", gs: "23" } }, location.origin);
    });
    await parent.waitForFunction(() => (window.__msgs || []).map((m) => m.data).find((d) => d && d.type === "stateRestored"), null, { timeout: 10000 });
    const top = await waitFrame(frame, (s) => s.q === "maine" && decodeHash(s.hash).gs === "23", name + " top-level restoreState");
    assert.equal(top.q, "maine");
    assert.match(top.search, /embed=1/);

    const beforeEvil = await frameSnap(frame);
    await frame.evaluate(() => {
      window.dispatchEvent(new MessageEvent("message", {
        data: { v: 1, type: "restoreState", payload: { state: { q: "evil-query" } } },
        origin: "https://evil.example",
        source: window,
      }));
      window.dispatchEvent(new MessageEvent("message", {
        data: { v: 1, type: "getState" },
        origin: "https://evil.example",
        source: window,
      }));
    });
    await parent.waitForTimeout(250);
    const afterEvil = await frameSnap(frame);
    assert.equal(afterEvil.q, beforeEvil.q);
    assert.notEqual(afterEvil.q, "evil-query");
    const evilReply = await parent.evaluate(() => (window.__msgs || []).some((m) => m.origin === "https://evil.example" || (m.data && m.data.payload && m.data.payload.state && m.data.payload.state.q === "evil-query")));
    assert.equal(evilReply, false);

    const coldHash = encodeState({ q: "cold", gs: "36" });
    const cold = await browser.newPage({ viewport });
    watch(cold);
    await cold.goto(base + "/?embed=1&restore=" + encodeURIComponent(coldHash), { waitUntil: "commit" });
    const coldSnap = await waitFor(cold, (s) => s.ready === "1" && s.q === "cold" && /#s=/.test(s.hash) && /embed=1/.test(s.search) && !/restore=/.test(s.search), name + " cold restore");
    assert.equal(decodeHash(coldSnap.hash).gs, "36");
    assert.equal(coldSnap.search.includes("restore="), false);
    assert.match(coldSnap.href, /\/\?embed=1#s=/);
    await cold.close();

    const newer = encodeState({ q: "newer", gs: "06" });
    const older = encodeState({ q: "older", gs: "36" });
    const prec = await browser.newPage({ viewport });
    watch(prec);
    await prec.goto(base + "/?embed=1&restore=" + encodeURIComponent(older) + newer, { waitUntil: "commit" });
    const precSnap = await waitFor(prec, (s) => s.ready === "1" && s.q === "newer" && decodeHash(s.hash).gs === "06", name + " hash wins");
    assert.equal(precSnap.q, "newer");
    assert.equal(decodeHash(precSnap.hash).q, "newer");
    await prec.close();

    const hashBoot = await browser.newPage({ viewport });
    watch(hashBoot);
    await hashBoot.goto(base + "/?embed=1" + newer, { waitUntil: "commit" });
    const hashSnap = await waitFor(hashBoot, (s) => s.ready === "1" && s.q === "newer", name + " hash boot");
    assert.equal(decodeHash(hashSnap.hash).gs, "06");
    await hashBoot.close();

    assert.deepEqual(errors, [], name + " console/page errors");
    assert.deepEqual(failed, [], name + " http errors");
    assert.deepEqual(server.bad, [], name + " proxy errors");
    console.log(`${name} ${viewport.width}x${viewport.height} embed directory, save, getState, restoreState, cold restore, origin reject`);
    await page.close();
    await parent.close();
  } finally {
    await browser.close();
    await server.close();
  }
}

const viewports = [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
];
for (const [type, label] of [[chromium, "chromium"], [webkit, "webkit"]]) {
  for (const viewport of viewports) {
    await exercise(type, label, viewport);
  }
}
console.log("embed tabs saved ok");
