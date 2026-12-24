// Wire bytes per view (loopback only). Usage: node qa/wire.mjs [port] [state-json ...]
import { chromium } from "playwright";
const port = process.argv[2] || "8895";
const views = process.argv.slice(3).length ? process.argv.slice(3) : ["{}"];
const b = await chromium.launch();
for (const v of views) {
  const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  const rows = [];
  await p.route("**/*", r => (/^https?:\/\/(127\.0\.0\.1|localhost)/.test(r.request().url()) ? r.continue() : r.abort()));
  p.on("requestfinished", async q => { try { const s = await q.sizes(); rows.push([q.url().replace(/^https?:\/\/[^/]+/, ""), s.responseBodySize + s.responseHeadersSize]); } catch {} });
  const st = JSON.parse(v); const h = Object.keys(st).length ? "#s=" + Buffer.from(JSON.stringify(st)).toString("base64url") : "";
  await p.goto(`http://127.0.0.1:${port}/${h}`); await p.waitForLoadState("networkidle"); await p.waitForTimeout(1500);
  const tot = rows.reduce((a, r) => a + r[1], 0); const grp = {};
  for (const [u, n] of rows) { const k = u.startsWith("/snap/") ? u.split("/").slice(3, 5).join("/").replace(/\.[0-9a-f]{8}\.json.*/, "").replace(/\?.*/, "") : u.split("?")[0]; grp[k] = (grp[k] || 0) + n; }
  console.log(JSON.stringify({ view: st, requests: rows.length, bytes: tot, top: Object.entries(grp).sort((a, b) => b[1] - a[1]).slice(0, 12) }));
  await p.context().close();
}
await b.close();
