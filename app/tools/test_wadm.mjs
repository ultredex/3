// dex279: Europe plus the Americas outside the US and Canada.
// wadm.js is wadm.dex279.<md5>.js. Packs stay gitignored sidecar output.
// Uruguay ADM2 is the partial gbOpen set; the test does not require full coverage.
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { gunzipSync } from "node:zlib";
import { lstatSync, mkdirSync, readFileSync, readlinkSync, existsSync, writeFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { ensureLocalBoot } from "./minify_boot.mjs";

await ensureLocalBoot();

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../..");
const pub = join(here, "../public");
const geo = join(root, "geo-worker/public/wadm-2026");
const html = readFileSync(join(pub, "index.html"), "utf8");
const app = readFileSync(join(pub, "app.js"), "utf8");
const wadm = readFileSync(join(pub, "wadm.js"), "utf8");
const wadmName = "wadm.dex279.60c70c1416c04b38e3629cbee270d44c.js";

assert.equal(createHash("md5").update(readFileSync(join(pub, "wadm.js"))).digest("hex"), "d1c525b2957c4a60e8a9cb7ba2002539");
assert.equal(lstatSync(join(pub, wadmName)).isSymbolicLink(), false);
assert.equal(createHash("md5").update(readFileSync(join(pub, wadmName))).digest("hex"), "60c70c1416c04b38e3629cbee270d44c");
assert.match(html, /<!-- dex300 -->/);
assert.match(app, /Qo="dex300"/);
assert.match(html, /<script src="\/app\.dex300\.2d303a031e6fab4918de5780d1b58cf9\.js"><\/script>\n<script src="\/wadm\.dex279\.60c70c1416c04b38e3629cbee270d44c\.js" defer><\/script>/);
assert.match(wadm, /function needIndex\(\)/, "BUG-010 skips the index on a US/Canada-only view");
assert.match(wadm, /const REGIONS = \["europe", "north_america", "south_america"\]/);
assert.match(app, /ca-cd:/, "Canada census-division ids stay in the app");
assert.match(wadm, /const Z1 = 3, ZVIS = 4, Z2 = 6, MAX1 = 16;/);
assert.match(wadm, /if \(z < Z2\)/, "zoom 4 and 5 load one admin-1 pack");
assert.match(wadm, /selectedCc\(\) \|\| coverCc\(\)/, "zoom 4 and 5 use the crumb, else the profile, else the country covering the view");
assert.match(wadm, /if \(z < ZVIS\)/, "below zoom 4 only the fitted or selected country");
assert.match(wadm, /const one = selectedCc\(\) \|\| viewportCc\(cs\)/, "from zoom 6 one country: crumb, else the country under the centre");
assert.match(wadm, /return best \|\| \(cs\[0\] \? cs\[0\]\[0\] : ""\)/, "no unit under the centre: the country covering most of the view");
assert.match(wadm, /window\.__wadm = \{ shown: \(\) => \[\.\.\.shown\.keys\(\)\], regions: REGIONS, canvas \}/);
assert.match(wadm, /window\.__wadm\.covers = covers/);
assert.match(wadm, /window\.__wadm\.whenReady = whenReady/);
assert.match(wadm, /if \(!cc \|\| cc === "us" \|\| cc === "ca"\) return false/);
assert.match(wadm, /!needIndex\(\)/, "BUG-010 still skips the wadm index over the US and Canada");
assert.match(app, /s=wa\(\)&&!udxSkipLsib\(\)/, "a wadm country does not add the LSIB world layer");
assert.match(app, /\(wl\(\)\|\|natCty\(\)\)&&usHit\(\)/, "the US county layer still uses the viewport gate");
assert.match(app, /y\.tile==="world\/countries"&&\(udxWadmCoversOpen\(\)\|\|udxSkipLsib\(\)/, "the profile highlight waits until wadm coverage is known");
const bnd = app.slice(app.indexOf("function bndAdd"), app.indexOf("function bndUe"));
assert.match(bnd, /L\.geoJSON\(n,/);
assert.equal(bnd.includes("renderer"), false, "US outlines stay in bndAdd on the SVG renderer");
assert.match(app, /bl\(i\.gc\?"ca\/cd":"ca\/pt"/, "Canada outlines stay on the ca/pt and ca/cd tiles");
assert.match(wadm, /color: lv === 1 \? "#333" : "#666", weight: lv === 1 \? 1\.4 : 0\.6/);
assert.match(wadm, /const BASE = "https:\/\/ultredex-geo\.ultredex\.workers\.dev\/wadm-2026\/"/);
assert.match(wadm, /if \(!attr && map\.attributionControl\)/);
assert.equal(existsSync(join(root, "tools/wadm/build")), false);
assert.equal(existsSync(join(root, "tools/wadm/out")), false);
assert.equal(existsSync(join(root, "tools/wadm/raw")), false);

const tree = readFileSync(join(root, "tools/wadm/neonhttp.py"), "utf8")
  + readFileSync(join(root, "tools/wadm/load_neon.py"), "utf8")
  + readFileSync(join(root, "tools/wadm/resync_units.py"), "utf8");
assert.equal(/postgres(ql)?:\/\/\S+:\S+@/.test(tree), false, "no connection string");
assert.match(tree, /br-sparkling-river-b445pvqb/);
assert.match(readFileSync(join(root, "tools/wadm/neonhttp.py"), "utf8"), /NEON_URL_FILE/);

const cur = JSON.parse(readFileSync(join(geo, "wadm/current.json"), "utf8"));
const idx = JSON.parse(readFileSync(join(geo, cur.index), "utf8"));
const europe = Object.entries(idx.c).filter(([, c]) => c.r === "europe").map(([cc]) => cc);
assert.equal(europe.length, 45);
assert.equal(idx.c.mx.r, "north_america");
assert.equal(Object.values(idx.c).filter((c) => c.r === "north_america").length, 22);
assert.equal(Object.values(idx.c).filter((c) => c.r === "south_america").length, 12);
assert.equal(idx.c.us, undefined);
assert.equal(idx.c.ca, undefined, "Canada is not a wadm country");
assert.equal(idx.c.de.u1.length, 16);
assert.equal(idx.c.fr.u1.length, 13);
assert.equal(idx.c.ru.a2, undefined);
assert.ok(Object.keys(idx.c.ru.a2p).length > 0);

function features(rel) {
  const fc = JSON.parse(gunzipSync(readFileSync(join(geo, rel))));
  return fc.features;
}
assert.equal(features(idx.c.de.a1).length, 16);
assert.equal(features(idx.c.de.a2).length, 401);
assert.equal(features(idx.c.fr.a1).length, 13);
assert.equal(features(idx.c.fr.a2).length, 96);
assert.equal(features(idx.c.mx.a1).length, 32);
assert.equal(features(idx.c.gt.a1).length, 22);
assert.equal(features(idx.c.gt.a2).length, 342);
assert.equal(features(idx.c.br.a1).length, 27);
assert.equal(features(idx.c.ar.a1).length, 24);
assert.equal(features(idx.c.co.a1).length, 33);
assert.ok(features(idx.c.uy.a2).length > 0, "Uruguay ships the partial gbOpen ADM2 pack");
assert.deepEqual(idx.c.no.u1.map((u) => u[1]).sort(), ["Agder", "Akershus", "Buskerud", "Finnmark", "Innlandet", "Møre og Romsdal", "Nordland", "Oslo", "Rogaland", "Telemark", "Troms", "Trøndelag", "Vestfold", "Vestland", "Østfold"]);
assert.equal(features(idx.c.no.a1).length, 15);
assert.equal(features(idx.c.no.a2).length, 363, "Norway kommuner pack is unchanged");

function smear(rel) {
  const bad = [];
  const walk = (coords) => {
    if (typeof coords[0] === "number") return;
    if (typeof coords[0][0] === "number") {
      for (let i = 1; i < coords.length; i++) {
        const d = Math.abs(coords[i][0] - coords[i - 1][0]);
        if (d > 180) bad.push(d);
      }
      return;
    }
    for (const c of coords) walk(c);
  };
  for (const f of features(rel)) walk(f.geometry.coordinates);
  return bad;
}
assert.deepEqual(smear(idx.c.ru.a1), [], "Russia ADM1 has an antimeridian jump");
assert.deepEqual(smear(idx.c.de.a1), []);
assert.deepEqual(smear(idx.c.fr.a1), []);

const CHROME = process.env.CHROME || "/opt/google/chrome/chrome";
if (!existsSync(CHROME)) {
  console.log("dex195 wadm: pack checks passed; chrome is not installed, map draw not run");
  process.exit(0);
}

const patched = wadm.replace(
  'const BASE = "https://ultredex-geo.ultredex.workers.dev/wadm-2026/";',
  'const BASE = "/wadm-2026/";',
);
const page = `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/lib/leaflet.css">
<style>html,body,#map{height:100%;margin:0}</style><div id="map"></div>
<script src="/lib/leaflet.js"></script>
<script>
const map = L.map("map", { zoomControl: false }).setView([51.2, 10.4], 7);
window.__map = map;
const settle = (res, rej, label) => {
  const t0 = Date.now();
  let last = "", stable = 0;
  const t = setInterval(() => {
    const keys = ((window.__wadm && window.__wadm.shown()) || []).slice().sort().join("|");
    if (keys === last) stable++; else { last = keys; stable = 0; }
    if (stable >= 5) {
      clearInterval(t);
      res({ keys: window.__wadm.shown(), canvas: window.__wadm.canvas(), attr: (document.querySelector(".leaflet-control-attribution") || {}).textContent || "", z: map.getZoom() });
    } else if (Date.now() - t0 > 8000) { clearInterval(t); rej(new Error("settle " + label)); }
  }, 80);
};
window.__go = (lat, lon, z) => new Promise((res, rej) => {
  map.setView([lat, lon], z, { animate: false });
  settle(res, rej, lat + "," + lon);
});
window.__size = (w, h) => {
  document.documentElement.style.width = w + "px";
  document.documentElement.style.height = h + "px";
  document.body.style.width = w + "px";
  document.body.style.height = h + "px";
  const el = document.getElementById("map");
  el.style.width = w + "px";
  el.style.height = h + "px";
  map.invalidateSize();
};
window.__fit = (w, s, e, n) => new Promise((res, rej) => {
  map.invalidateSize();
  map.fitBounds([[s, w], [n, e]], { animate: false, paddingTopLeft: [16, 180], paddingBottomRight: [70, 70] });
  settle(res, rej, "fit " + map.getSize().x + "x" + map.getSize().y);
});
</script>
<script src="/wadm.js"></script>`;

function level(path) {
  return path.includes("/world-adm1-") ? 1 : path.includes("/world-adm2-") ? 2 : 0;
}
function ccOf(path) {
  const name = path.split("/").pop();
  return name.slice(0, 2);
}

const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname);
  const send = (code, type, body) => {
    res.writeHead(code, { "content-type": type, "access-control-allow-origin": "*" });
    res.end(body);
  };
  if (path === "/" || path === "/harness.html") return send(200, "text/html; charset=utf-8", page);
  if (path === "/wadm.js") return send(200, "text/javascript; charset=utf-8", patched);
  const file = path.startsWith("/wadm-2026/")
    ? join(geo, normalize(path.slice("/wadm-2026/".length)))
    : join(pub, normalize(path.slice(1)));
  if (!file.startsWith(path.startsWith("/wadm-2026/") ? geo : pub)) return send(403, "text/plain", "no");
  try {
    const body = readFileSync(file);
    const type = file.endsWith(".css") ? "text/css" : file.endsWith(".js") ? "text/javascript" : file.endsWith(".gz") ? "application/gzip" : "application/octet-stream";
    send(200, type, body);
  } catch {
    send(404, "text/plain", "missing");
  }
});
await new Promise((res) => server.listen(0, "127.0.0.1", res));
const port = server.address().port;

const logs = [];
const dir = `/tmp/udx-wadm-test-${Date.now()}`;
const chrome = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
  "--disable-dev-shm-usage", "--window-size=1280,800", "--remote-debugging-port=0",
  `--user-data-dir=${dir}`, "about:blank",
], { stdio: ["ignore", "ignore", "pipe"] });
let stderr = "";
chrome.stderr.on("data", (b) => { stderr += b.toString(); });
const wsUrl = await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error("chrome did not open a devtools port\n" + stderr.slice(-400))), 20000);
  chrome.stderr.on("data", () => {
    const m = stderr.match(/DevTools listening on (ws:\/\/\S+)/);
    if (m) { clearTimeout(timer); resolve(m[1]); }
  });
});
const browser = new WebSocket(wsUrl);
await new Promise((resolve, reject) => { browser.onopen = resolve; browser.onerror = reject; });
let seq = 0;
const waiters = new Map();
browser.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && waiters.has(msg.id)) { waiters.get(msg.id)(msg); waiters.delete(msg.id); return; }
  if (msg.method === "Runtime.consoleAPICalled") logs.push(msg.params);
  if (msg.method === "Runtime.exceptionThrown") logs.push({ type: "exception", text: msg.params?.exceptionDetails?.text });
};
const call = (method, params, sessionId) => {
  const id = ++seq;
  browser.send(JSON.stringify({ id, method, params, sessionId }));
  return new Promise((resolve) => waiters.set(id, resolve));
};

try {
  const targets = await call("Target.getTargets");
  let target = (targets.result?.targetInfos || []).find((t) => t.type === "page");
  if (!target) target = { targetId: (await call("Target.createTarget", { url: "about:blank" })).result.targetId };
  const sid = (await call("Target.attachToTarget", { targetId: target.targetId, flatten: true })).result.sessionId;
  await call("Page.enable", {}, sid);
  await call("Runtime.enable", {}, sid);
  await call("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false }, sid);
  await call("Page.navigate", { url: `http://127.0.0.1:${port}/harness.html` }, sid);
  const evaluate = async (expression) => {
    const msg = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sid);
    if (msg.result?.exceptionDetails) throw new Error(msg.result.exceptionDetails.text + " " + JSON.stringify(msg.result.exceptionDetails.exception || ""));
    return msg.result?.result?.value;
  };
  await evaluate(`new Promise((res, rej) => { const t0 = Date.now(); const t = setInterval(() => { if (window.__wadm && window.__map) { clearInterval(t); res(1); } else if (Date.now() - t0 > 8000) { clearInterval(t); rej(new Error("wadm did not start")); } }, 40); })`);

  const allowed = new Set(Object.entries(idx.c).filter(([, c]) => c.r === "europe" || c.r === "north_america" || c.r === "south_america").map(([cc]) => cc));
  const view = async (lat, lon, z) => {
    const got = await evaluate(`window.__go(${lat}, ${lon}, ${z})`);
    const adm1 = [...new Set(got.keys.filter((k) => level(k) === 1).map(ccOf))];
    const adm2 = [...new Set(got.keys.filter((k) => level(k) === 2).map(ccOf))];
    if (got.z >= 6) {
      assert.ok(adm1.length <= 1 && adm2.length <= 1, JSON.stringify(got.keys));
      if (adm1.length && adm2.length) assert.equal(adm1[0], adm2[0], JSON.stringify(got.keys));
    } else {
      assert.equal(adm2.length, 0, JSON.stringify(got.keys));
      assert.ok(adm1.length <= 1, JSON.stringify(got.keys));
    }
    for (const cc of [...adm1, ...adm2]) assert.ok(allowed.has(cc), cc + " is not in this layer");
    assert.equal(adm1.includes("us") || adm2.includes("us"), false, "no US wadm pack");
    assert.equal(adm1.includes("ca") || adm2.includes("ca"), false, "no Canada wadm pack");
    return { adm1, adm2, attr: got.attr, z: got.z };
  };

  const shotDir = "/tmp/wadm-shots";
  mkdirSync(shotDir, { recursive: true });
  const shot = async (name) => {
    const msg = await call("Page.captureScreenshot", { format: "png" }, sid);
    if (msg.result?.data) writeFileSync(`${shotDir}/${name}.png`, Buffer.from(msg.result.data, "base64"));
  };
  const br = await view(-23.55, -46.63, 6);
  await shot("brazil-z6");
  assert.deepEqual(br.adm1, ["br"], "Brazil z6 admin-1 is only Brazil");
  assert.deepEqual(br.adm2, ["br"], "Brazil z6 admin-2 is only Brazil");
  const ar = await view(-34.6, -58.4, 6);
  await shot("argentina-z6");
  assert.ok(ar.adm1.includes("ar") && ar.adm2.includes("ar"), "Argentina provinces and partidos");
  const co = await view(4.71, -74.07, 6);
  await shot("colombia-z6");
  assert.ok(co.adm1.includes("co") && co.adm2.includes("co"), "Colombia departments and municipalities");
  const no = await view(64.5, 13, 5);
  await shot("norway-z5");
  assert.deepEqual(no.adm1, ["no"], "zoom 5 draws only Norway");
  assert.deepEqual(no.adm2, [], "zoom 5 draws fylker, not kommuner");
  const de = await view(51.2, 10.4, 7);
  await shot("germany-z7");
  assert.equal(de.z, 7);
  assert.ok(de.adm1.includes("de"), "Germany Länder pack");
  assert.ok(de.adm2.includes("de"), "Germany Kreise pack");
  const fr = await view(46.6, 2.5, 6);
  await shot("france-z6");
  assert.ok(fr.adm1.includes("fr") && fr.adm2.includes("fr"), "France régions and départements");
  const ru = await view(55.75, 37.62, 4);
  await shot("russia-z4");
  assert.deepEqual(ru.adm1, ["ru"], "zoom 4 draws only Russia");
  assert.deepEqual(ru.adm2, [], "Russia counties stay off at zoom 4");
  const mx = await view(19.43, -99.13, 6);
  await shot("mexico-z6");
  assert.ok(mx.adm1.includes("mx"), "Mexico states");
  assert.ok(mx.adm2.includes("mx"), "Mexico municipios");
  const gt = await view(14.6, -90.5, 7);
  await shot("guatemala-z7");
  assert.ok(gt.adm1.includes("gt") && gt.adm2.includes("gt"), "Guatemala states and municipalities");
  const us = await view(39.0, -98.0, 6);
  await shot("us-z6");
  assert.equal(us.adm1.includes("us") || us.adm2.includes("us"), false);
  const ca = await view(43.7, -79.4, 6);
  await shot("canada-z6");
  assert.equal(ca.adm1.includes("ca") || ca.adm2.includes("ca"), false, "Canada keeps its own layers");
  const de5 = await view(51.2, 10.4, 5);
  await shot("germany-z5");
  assert.deepEqual(de5.adm1, ["de"], "Germany zoom 5 draws only DE");
  assert.deepEqual(de5.adm2, []);
  const us4 = await view(39.5, -97, 4);
  await shot("us-z4");
  assert.deepEqual(us4.adm1, [], "US zoom 4 loads no neighbour pack");
  assert.deepEqual(us4.adm2, []);
  const eu4 = await view(50, 10, 4);
  assert.deepEqual(eu4.adm1, ["de"], "Europe zoom 4 draws the country under the center");
  assert.deepEqual(eu4.adm2, []);
  assert.equal((de.attr.match(/geoBoundaries/g) || []).length, 1, "attribution once");

  function countryBox(cc) {
    let w = 180, s = 90, e = -180, n = -90;
    for (const u of idx.c[cc].u1) {
      const b = u[2];
      if (b[2] - b[0] >= 180) continue;
      w = Math.min(w, b[0]); s = Math.min(s, b[1]); e = Math.max(e, b[2]); n = Math.max(n, b[3]);
    }
    return [w, s, e, n];
  }
  const shots = "/opt/cursor/artifacts";
  mkdirSync(shots, { recursive: true });
  const fitOne = async (cc) => {
    const [w, s, e, n] = countryBox(cc);
    const got = await evaluate(`window.__fit(${w}, ${s}, ${e}, ${n})`);
    const packs = [...new Set(got.keys.map(ccOf))];
    assert.deepEqual(packs, [cc], `${cc} at z ${got.z} loaded ${JSON.stringify(got.keys)}`);
    assert.ok(got.keys.every((k) => level(k) === 1), `${cc} loaded more than admin-1`);
    assert.equal(got.keys.length, 1, cc);
    assert.equal(got.canvas.tag, "CANVAS");
    assert.ok(got.canvas.n > 0, `${cc} drew no canvas features`);
    assert.ok(got.z < 4, `${cc} fit zoom ${got.z} is not in the capped band`);
    return got;
  };
  await call("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }, sid);
  await evaluate(`window.__size(390, 844)`);
  const brFit = await fitOne("br");
  {
    const msg = await call("Page.captureScreenshot", { format: "png" }, sid);
    if (msg.result?.data) writeFileSync(`${shots}/br-mobile.png`, Buffer.from(msg.result.data, "base64"));
  }
  await call("Emulation.setDeviceMetricsOverride", { width: 1280, height: 600, deviceScaleFactor: 1, mobile: false }, sid);
  await evaluate(`window.__size(1280, 600)`);
  const ruFit = await fitOne("ru");
  const none = await evaluate(`window.__go(10, 50, 3)`);
  assert.deepEqual(none.keys, [], "zoom 3 with no selection loads no packs");
  assert.ok(none.z < 4);
  // Zoom 6 draws one country. Zoom 4 and 5 stay on the admin-1 one-pack gate.
  await call("Emulation.setDeviceMetricsOverride", { width: 1280, height: 600, deviceScaleFactor: 1, mobile: false }, sid);
  const deDesk = await evaluate(`window.__go(51.2, 10.4, 6)`);
  assert.deepEqual([...new Set(deDesk.keys.filter((k) => level(k) === 1).map(ccOf))], ["de"], "zoom 6 draws only Germany");
  {
    const msg = await call("Page.captureScreenshot", { format: "png" }, sid);
    if (msg.result?.data) writeFileSync(`${shots}/de-desktop.png`, Buffer.from(msg.result.data, "base64"));
  }
  await call("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }, sid);
  await evaluate(`new Promise((r) => { window.__map.invalidateSize(); setTimeout(r, 80); })`);
  const deMob = await evaluate(`window.__fit(${countryBox("de").join(", ")})`);
  assert.ok(deMob.z >= 4, `Germany mobile fit ${deMob.z}`);
  if (deMob.z < 6) assert.deepEqual([...new Set(deMob.keys.map(ccOf))], ["de"], "a zoom 4–5 fit draws only Germany");
  assert.ok(deMob.keys.some((k) => level(k) === 1 && ccOf(k) === "de"));
  {
    const msg = await call("Page.captureScreenshot", { format: "png" }, sid);
    if (msg.result?.data) writeFileSync(`${shots}/de-mobile.png`, Buffer.from(msg.result.data, "base64"));
  }
  await call("Emulation.setDeviceMetricsOverride", { width: 1280, height: 600, deviceScaleFactor: 1, mobile: false }, sid);
  await evaluate(`new Promise((r) => { window.__map.invalidateSize(); setTimeout(r, 80); })`);
  const brDesk = await evaluate(`window.__go(-14, -52, 5)`);
  assert.deepEqual([...new Set(brDesk.keys.filter((k) => level(k) === 1).map(ccOf))], ["br"], "Brazil zoom 5 draws only BR");
  assert.equal(brDesk.keys.some((k) => level(k) === 2), false, "Brazil zoom 5 draws states, not municipalities");
  {
    const msg = await call("Page.captureScreenshot", { format: "png" }, sid);
    if (msg.result?.data) writeFileSync(`${shots}/br-desktop.png`, Buffer.from(msg.result.data, "base64"));
  }
  void brFit; void ruFit;

  const badLogs = logs.filter((l) => l.type === "error" || l.type === "exception" || (l.type === "warning" && JSON.stringify(l).includes("wadm:")));
  assert.deepEqual(badLogs, [], JSON.stringify(badLogs).slice(0, 500));
  console.log("dex279 wadm: Norway draws 15 fylker; Germany, Mexico and Brazil still draw; the US and Canada do not");
} finally {
  try { browser.close(); } catch {}
  chrome.kill("SIGKILL");
  await new Promise((res) => server.close(res));
}
