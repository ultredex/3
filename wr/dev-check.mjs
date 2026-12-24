// Serves a fixture the way production does (wrangler dev, Workers assets runtime)
// and runs the deploy gate against it. Does not deploy and does not use Cloudflare.
//
//   node wr/dev-check.mjs
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { writeParts } from "../app/tools/pmtiles_parts.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.env.RANGE_PORT ?? 8791);
const dir = await mkdtemp(join(tmpdir(), "ultredex-range-"));
const pub = join(dir, "public");
const rel = "snap/udx045/tiles/demo.pmtiles";
const file = join(pub, rel);
await mkdir(dirname(file), { recursive: true });

const raw = Buffer.alloc(200_000);
for (let i = 0; i < raw.length; i++) raw[i] = (i * 17 + 3) & 255;
raw[0] = 0x50; raw[1] = 0x4d; // so --magic can be used on this fixture too
await writeFile(file, raw);
await writeParts(file, { chunk: 65536 });
await writeFile(join(pub, "index.html"), "<!doctype html><title>fixture</title><p>fixture-index</p>\n");
await writeFile(join(pub, "snap/udx045/keep.json"), '{"ok":true,"pad":"' + "x".repeat(500) + '"}\n');
await writeFile(join(pub, "_headers"), `/snap/*
  Cache-Control: public, max-age=31536000, immutable
  Access-Control-Allow-Origin: *
/
  Cache-Control: no-cache
/index.html
  Cache-Control: no-cache
`);
const config = {
  name: "ultredex-range-test",
  main: join(ROOT, "wr/worker.mjs"),
  compatibility_date: "2026-11-09",
  assets: {
    directory: "./public",
    binding: "ASSETS",
    html_handling: "none",
    not_found_handling: "none",
    run_worker_first: ["/snap/*.pmtiles"],
  },
};
await writeFile(join(dir, "wrangler.json"), JSON.stringify(config, null, 2));

const wrangler = spawn(
  "npx",
  ["--yes", "wrangler@4.50.0", "dev", "--config", join(dir, "wrangler.json"), "--port", String(PORT), "--ip", "127.0.0.1", "--local"],
  { cwd: dir, stdio: ["ignore", "pipe", "pipe"], detached: true, env: { ...process.env, WRANGLER_SEND_METRICS: "false", CI: "1" } },
);
let log = "";
const onData = (b) => { log += b.toString(); if (log.length > 200_000) log = log.slice(-100_000); };
wrangler.stdout.on("data", onData);
wrangler.stderr.on("data", onData);
const stop = () => { if (!wrangler.killed) wrangler.kill("SIGTERM"); };
process.on("exit", stop);

const base = `http://127.0.0.1:${PORT}`;
const deadline = Date.now() + 90_000;
let up = false;
while (Date.now() < deadline) {
  if (wrangler.exitCode != null) break;
  try {
    const res = await fetch(base + "/index.html");
    if (res.ok) { up = true; break; }
  } catch { /* not up */ }
  await new Promise((r) => setTimeout(r, 300));
}
if (!up) {
  stop();
  console.error(log);
  console.error("wrangler dev did not come up");
  process.exit(1);
}

const gate = spawn(process.execPath, [
  join(ROOT, "deploy/check-pmtiles-range.mjs"),
  `${base}/${rel}`,
  "--file", file,
  "--magic",
  "--snap-miss", `${base}/snap/udx045/nope.json`,
  "--plain", `${base}/snap/udx045/keep.json`,
], { stdio: "inherit" });
const code = await new Promise((resolve) => gate.on("exit", resolve));

// A range that crosses a 64 KiB chunk boundary must be the real bytes, not a
// fresh read of the front of the file.
const start = 65500, end = 65699;
const res = await fetch(`${base}/${rel}`, { headers: { Range: `bytes=${start}-${end}` } });
const body = Buffer.from(await res.arrayBuffer());
const want = raw.subarray(start, end + 1);
const cross = res.status === 206 && body.length === want.length && body.equals(want);
if (!cross) console.error(`FAIL cross-chunk status ${res.status} len ${body.length}`);
else console.log(`ok cross-chunk 206 bytes=${start}-${end} matches file (${body.length} bytes)`);

// Missing snap is not the SPA, and an unknown app path is the SPA shell.
const spa = await fetch(`${base}/p/postal:us:10001`);
const spaText = await spa.text();
const spaOk = spa.status === 200 && spaText.includes("fixture-index") && !(spa.headers.get("cache-control") || "").includes("immutable");
if (!spaOk) console.error(`FAIL spa status ${spa.status} cache ${spa.headers.get("cache-control")}`);
else console.log("ok client route serves index.html without immutable cache");

// A missing hashed asset is a short 404, not index.html with a long cache.
async function miss(path) {
  const res = await fetch(`${base}${path}`);
  const text = await res.text();
  const cache = res.headers.get("cache-control") || "";
  const type = res.headers.get("content-type") || "";
  const ok = res.status === 404 && type.includes("text/plain") && cache === "no-store" && text === "Not found";
  if (!ok) console.error(`FAIL asset miss ${path} status ${res.status} type ${type} cache ${cache} body ${JSON.stringify(text.slice(0, 80))}`);
  else console.log(`ok asset miss 404 ${path}`);
  return ok;
}
const missOk = (await miss("/app.dex999.deadbeef.js"))
  && (await miss("/packs/parishes.deadbeef.json"))
  && (await miss("/geo/towns.abc123.json.gz"));

const chunkUrl = `${base}/${rel}.r/000000`;
const chunk = await fetch(chunkUrl);
const chunkBody = Buffer.from(await chunk.arrayBuffer());
const chunkOk = chunk.status === 200 && chunkBody.equals(raw.subarray(0, 65536));
if (!chunkOk) console.error(`FAIL chunk asset status ${chunk.status} len ${chunkBody.length}`);
else console.log("ok chunk file is a static asset, not a Worker 206");

try { process.kill(-wrangler.pid, "SIGKILL"); } catch { try { wrangler.kill("SIGKILL"); } catch {} }
if (code !== 0 || !cross || !spaOk || !chunkOk || !missOk) process.exit(1);
console.log("wrangler dev range check: pass");
process.exit(0);
