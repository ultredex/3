// Load real PMTiles through wrangler dev (the production runtime) and draw a tile.
// Optional: node wr/render-real.mjs <dir-with-snap> 
// The directory is the asset root and must contain snap/**/*.pmtiles. This does not deploy.
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { writePartsTree } from "../app/tools/pmtiles_parts.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const assetRoot = process.argv[2];
if (!assetRoot) {
  console.error("usage: node wr/render-real.mjs <asset-root>");
  process.exit(2);
}
const PORT = Number(process.env.RANGE_PORT ?? 8792);
const parts = await writePartsTree(assetRoot);
console.log(`sidecars: ${parts.length} archives, ${parts.reduce((s, p) => s + p.parts, 0)} chunks`);

await writeFile(join(assetRoot, "_headers"), `/snap/*
  Cache-Control: public, max-age=31536000, immutable
  Access-Control-Allow-Origin: *
/
  Cache-Control: no-cache
`);
await mkdir(join(assetRoot, "snap/udx045/tiles"), { recursive: true });
await writeFile(join(assetRoot, "snap/udx045/tiles/norange.pmtiles"), Buffer.from("not-a-real-archive-and-no-sidecars"));

const { execSync } = await import("node:child_process");
execSync(`npx --yes esbuild@0.28.0 ${join(ROOT, "app/src/web/pmtiles.ts")} --bundle --format=esm --platform=browser --outfile=${join(assetRoot, "pmt.js")}`, { stdio: "inherit" });

const html = `<!doctype html>
<meta charset="utf-8">
<title>boundaries</title>
<style>
  body { margin: 0; font: 14px/1.4 system-ui, sans-serif; background: #fff; color: #1c1917; }
  h1 { font-size: 16px; margin: 12px 16px 4px; }
  p { margin: 0 16px 12px; }
  .row { display: flex; gap: 12px; padding: 0 16px 16px; flex-wrap: wrap; }
  figure { margin: 0; }
  figcaption { font-size: 13px; margin-bottom: 4px; }
  canvas { width: 280px; height: 200px; background: #ddd; border: 1px solid #111; }
</style>
<h1 id="title">Boundary check</h1>
<p id="stats"></p>
<div class="row" id="row"></div>
<script type="module">
import { PMTiles } from "/pmt.js";
const base = "/snap/udx045/";
const views = [
  // Native zooms that actually store polygons (higher zooms are overzoom in the app).
  ["Pennsylvania counties", base + "tiles/county_2024.a2e4ef01.pmtiles", 5, -80.52, 39.72, -74.69, 42.27],
  ["Germany", base + "tiles/world/world_countries_lsib11_4.076fac27.pmtiles", 4, 5.87, 47.27, 15.04, 55.06],
  ["Ontario", base + "tiles/ca/ca_pt_2021cbf.f5e0f172.pmtiles", 2, -95.16, 41.66, -74.34, 56.86],
  ["ZIP 10001 area", base + "postal/tiles/us-zcta5-2024-0-3.pmtiles", 4, -74.05, 40.70, -73.90, 40.80],
];
function xyz(lon, lat, z) {
  const n = 2 ** z;
  const x = Math.floor((lon + 180) / 360 * n);
  const s = Math.sin(lat * Math.PI / 180);
  const y = Math.floor((1 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) / 2 * n);
  return [(x % n + n) % n, Math.max(0, Math.min(n - 1, y))];
}
function tiles(z, w, s, e, n) {
  const [x0, ySouth] = xyz(w, s, z);
  const [x1, yNorth] = xyz(e, n, z);
  const out = [];
  for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++)
    for (let y = Math.min(yNorth, ySouth); y <= Math.max(yNorth, ySouth); y++) out.push([z, x, y]);
  return out;
}
function draw(canvas, tile) {
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#e7e5e4";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (!tile || !tile.feats.length) return 0;
  let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
  for (const f of tile.feats) for (const r of f.rings) for (let i = 0; i < r.length; i += 2) {
    if (r[i] < minx) minx = r[i]; if (r[i + 1] < miny) miny = r[i + 1];
    if (r[i] > maxx) maxx = r[i]; if (r[i + 1] > maxy) maxy = r[i + 1];
  }
  const pad = 8;
  const s = Math.min((canvas.width - pad * 2) / Math.max(1, maxx - minx), (canvas.height - pad * 2) / Math.max(1, maxy - miny));
  ctx.lineJoin = "round";
  ctx.lineWidth = 1;
  let n = 0;
  for (const f of tile.feats) {
    ctx.beginPath();
    for (const r of f.rings) {
      if (r.length < 6) continue;
      ctx.moveTo(pad + (r[0] - minx) * s, pad + (r[1] - miny) * s);
      for (let i = 2; i < r.length; i += 2) ctx.lineTo(pad + (r[i] - minx) * s, pad + (r[i + 1] - miny) * s);
      ctx.closePath();
    }
    ctx.fillStyle = "rgba(29,78,216,0.45)";
    ctx.fill("evenodd");
    ctx.strokeStyle = "#111";
    ctx.stroke();
    n++;
  }
  return n;
}
const lines = [];
let grand = 0;
const orig = window.fetch;
const bytes = new Map();
window.fetch = async (...a) => {
  const res = await orig(...a);
  const url = String(a[0]);
  if (url.includes(".pmtiles") && !url.endsWith(".r.json")) {
    const n = Number(res.headers.get("content-length") || 0);
    bytes.set(url, (bytes.get(url) || 0) + n);
  }
  return res;
};
const row = document.getElementById("row");
for (const [label, url, z, w, s, e, n] of views) {
  const src = new PMTiles(url);
  const list = tiles(z, w, s, e, n);
  let feats = 0, drawn = null;
  for (const [zz, x, y] of list) {
    const t = await src.tile(zz, x, y);
    const c = t ? t.feats.length : 0;
    feats += c;
    if (c && !drawn) drawn = t;
  }
  const canvas = document.createElement("canvas");
  canvas.width = 560; canvas.height = 400;
  const got = draw(canvas, drawn);
  const fig = document.createElement("figure");
  const cap = document.createElement("figcaption");
  const used = [...bytes.entries()].filter(([u]) => u.startsWith(url) || u.includes(url)).reduce((s2, [, n2]) => s2 + n2, 0);
  grand += used;
  cap.textContent = label + " — " + feats + " features, " + (used / 1e6).toFixed(2) + " MB";
  fig.append(cap, canvas);
  row.append(fig);
  lines.push(label + " tiles=" + list.length + " features=" + feats + " drawn=" + got + " bytes=" + used);
}
lines.push("totalBytes=" + grand);
document.getElementById("stats").textContent = lines.join(" · ");
const mapsOk = lines.every((l) => l.startsWith("total") || /features=[1-9]/.test(l));
document.body.dataset.ready = mapsOk ? "maps" : "bad";
document.body.dataset.stats = lines.join(" | ");
</script>
`;
const bannerHtml = `<!doctype html>
<meta charset="utf-8">
<title>banner</title>
<p id="note">This page asks for an archive the server cannot slice.</p>
<script type="module">
import { PMTiles } from "/pmt.js";
const miss = new PMTiles("/snap/udx045/tiles/norange.pmtiles");
await miss.header().catch(() => {});
const banner = document.getElementById("boundWarn");
document.body.dataset.ready = banner && !banner.hidden ? "banner" : "bad";
document.body.dataset.stats = document.body.dataset.ready;
</script>
`;
await writeFile(join(assetRoot, "render.html"), html);
await writeFile(join(assetRoot, "banner.html"), bannerHtml);
await writeFile(join(assetRoot, "index.html"), "<!doctype html><title>fixture</title>\n");

const config = join(assetRoot, "wrangler.json");
await writeFile(config, JSON.stringify({
  name: "ultredex-render",
  main: join(ROOT, "wr/worker.mjs"),
  compatibility_date: "2026-11-09",
  assets: {
    directory: ".",
    binding: "ASSETS",
    html_handling: "none",
    not_found_handling: "none",
    run_worker_first: ["/snap/*.pmtiles"],
  },
}, null, 2));

const wrangler = spawn("npx", ["--yes", "wrangler@4.50.0", "dev", "--config", config, "--port", String(PORT), "--ip", "127.0.0.1", "--local"], {
  cwd: assetRoot,
  stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" },
});
let log = "";
wrangler.stdout.on("data", (b) => { log += b; });
wrangler.stderr.on("data", (b) => { log += b; });
const stop = () => { try { wrangler.kill("SIGTERM"); } catch {} };
const base = `http://127.0.0.1:${PORT}`;
const deadline = Date.now() + 90_000;
let up = false;
while (Date.now() < deadline) {
  if (wrangler.exitCode != null) break;
  try { if ((await fetch(base + "/index.html")).ok) { up = true; break; } } catch {}
  await new Promise((r) => setTimeout(r, 300));
}
if (!up) { console.error(String(log).slice(-4000)); stop(); process.exit(1); }

const chrome = spawn("google-chrome", [
  "--headless=new", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage",
  "--user-data-dir=/tmp/ultredex-chrome", "--remote-debugging-port=9333", "--window-size=1280,900",
  `${base}/render.html`,
], { stdio: "ignore" });
const stopAll = () => { stop(); try { chrome.kill("SIGKILL"); } catch {} };
let page = null;
for (let i = 0; i < 80 && !page; i++) {
  try {
    const list = await fetch("http://127.0.0.1:9333/json/list").then((r) => r.json());
    page = list.find((t) => t.type === "page" && /render\.html/.test(t.url));
  } catch {}
  await new Promise((r) => setTimeout(r, 250));
}
if (!page) { console.error("chrome did not open render.html"); stopAll(); process.exit(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => { ws.onopen = r; });
let seq = 0;
const wait = new Map();
ws.addEventListener("message", (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && wait.has(msg.id)) { wait.get(msg.id)(msg); wait.delete(msg.id); }
});
const send = (method, params = {}) => new Promise((resolve) => {
  const id = ++seq;
  wait.set(id, resolve);
  ws.send(JSON.stringify({ id, method, params }));
});
async function settle() {
  for (let i = 0; i < 80; i++) {
    const ev = await send("Runtime.evaluate", { expression: "document.body && document.body.dataset.ready || ''", returnByValue: true });
    const ready = ev.result?.result?.value || "";
    if (ready) {
      const st = await send("Runtime.evaluate", { expression: "document.body.dataset.stats || ''", returnByValue: true });
      return { ready, stats: st.result?.result?.value || "" };
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  return { ready: "", stats: "" };
}
async function shoot(file) {
  const shot = await send("Page.captureScreenshot", { format: "png" });
  const png = Buffer.from(shot.result.data, "base64");
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, png);
  console.log("screenshot", file, png.length);
  return png.length;
}
const maps = await settle();
console.log(maps.stats.replaceAll(" | ", "\n"));
const shotDir = process.env.SHOT_DIR || "/tmp";
await shoot(join(shotDir, "boundaries.png"));
await send("Page.navigate", { url: `${base}/banner.html` });
for (let i = 0; i < 40; i++) {
  const ev = await send("Runtime.evaluate", { expression: "document.body && document.body.dataset.ready || ''", returnByValue: true });
  if ((ev.result?.result?.value || "") !== "maps") break;
  await new Promise((r) => setTimeout(r, 100));
}
const banner = await settle();
console.log("banner", banner.ready, banner.stats);
await shoot(join(shotDir, "boundary-banner.png"));
ws.close();
stopAll();
try { chrome.kill("SIGKILL"); } catch {}
await Promise.race([
  new Promise((r) => wrangler.on("exit", r)),
  new Promise((r) => setTimeout(() => { try { wrangler.kill("SIGKILL"); } catch {} r(); }, 2000)),
]);
if (maps.ready !== "maps" || banner.ready !== "banner") {
  console.error("render not ready", maps.ready, banner.ready);
  process.exit(1);
}
process.exit(0);
