// 3-, 4-, and 5-letter prefixes of the 300 dex names with the most locations,
// the base names of the global cities, and the fold/control queries.
// Compares origin/main (dex165, no cities) with this tree and writes
// app/qa/dex164-top-diff.tsv.
import { readFileSync, writeFileSync } from "node:fs";
import { openPage, startServer } from "./udx_page.mjs";

const dex = JSON.parse(readFileSync("/tmp/snap/dex.json", "utf8"));
const cities = JSON.parse(readFileSync(new URL("../public/gcities.json", import.meta.url), "utf8"));

function norm(s) {
  return String(s).trim().toLowerCase().replace(/\./g, "").replace(/\s+/g, " ");
}
const queries = new Set();
const ranked = dex.slice().sort((a, b) => (b.np | 0) - (a.np | 0) || a.n.localeCompare(b.n)).slice(0, 300);
for (const row of ranked) {
  const n = norm(row.n);
  for (const len of [3, 4, 5]) if (n.length >= len) queries.add(n.slice(0, len));
}
const suffix = / (city and borough|city and county|city|town|village|borough|municipality)$/;
for (const row of cities.rows) {
  const base = norm(row[2]).replace(suffix, "");
  if (base.length >= 3) queries.add(base);
}
for (const q of ["chicago", "starbucks", "stanford", "mount hood", "st louis", "saint louis", "st. louis", "mt hood", "mt. hood", "mt", "ft worth", "fort worth", "chi", "sta", "new york", "los angeles", "houston", "phoenix", "philadelphia", "san antonio", "dallas", "austin", "seattle", "denver", "boston", "detroit", "miami", "atlanta"]) {
  queries.add(q);
}
const list = [...queries].sort();
const READ = `(${JSON.stringify(list)}).map((query) => { const r = __udxFind(query); return [query, r.top, r.ghost]; })`;

async function run(label, overlays) {
  const server = await startServer({ overlays });
  const page = await openPage(server.port, { find: true });
  try {
    const t0 = Date.now();
    const rows = await page.evaluate(READ);
    console.error(label, rows.length, "queries", Date.now() - t0, "ms");
    return rows;
  } finally {
    await page.close();
    await server.close();
  }
}

const html165 = readFileSync("/tmp/dex165-index.html");
const js165 = readFileSync("/tmp/dex165-app.js");
const script = "/app.dex165.1df066101c6b554fb0d3dbd93c0c6e46.js";
const before = await run("dex165", { "/": html165, "/index.html": html165, [script]: js165 });
const after = await run("dex166", {});
const prev = new Map(before.map((row) => [row[0], row]));
const changed = [];
let tops = 0;
let ghosts = 0;
for (const [query, top, ghost] of after) {
  const old = prev.get(query);
  if (!old) continue;
  if (old[1] !== top || old[2] !== ghost) {
    changed.push([query, old[1], top, old[2], ghost]);
    if (old[1] !== top) tops++;
    else ghosts++;
  }
}
changed.sort((a, b) => a[0].localeCompare(b[0]));
const lines = ["query\tdex165_top\tdex166_top\tdex165_ghost\tdex166_ghost", ...changed.map((row) => row.join("\t"))];
writeFileSync(new URL("../qa/dex164-top-diff.tsv", import.meta.url), lines.join("\n") + "\n");
const watch = ["chi", "sta", "mt", "mt hood", "mt. hood", "mount hood", "st louis", "saint louis", "st. louis", "ft worth", "fort worth", "chicago", "starbucks"];
const spot = {};
for (const q of watch) {
  const b = prev.get(q);
  const a = after.find((row) => row[0] === q);
  spot[q] = { before: b ? { top: b[1], ghost: b[2] } : null, after: a ? { top: a[1], ghost: a[2] } : null };
}
console.log(JSON.stringify({ queries: list.length, changed: changed.length, tops, ghostOnly: ghosts, spot }, null, 2));
