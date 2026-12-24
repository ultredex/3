import { readFileSync } from "node:fs";
const ev = JSON.parse(readFileSync(process.argv[2], "utf8")); const E = ev.traceEvents ?? ev;
const tn = {}; for (const e of E) if (e.name === "thread_name") tn[e.pid + ":" + e.tid] = e.args.name;
const main = Object.entries(tn).find(([, n]) => n === "CrRendererMain")[0];
const commits = E.filter((e) => e.pid + ":" + e.tid === main && e.name === "Commit" && e.ph === "X").sort((a, b) => b.dur - a.dur);
console.log("commits", commits.length, "top", commits.slice(0, 6).map((c) => (c.dur / 1000).toFixed(0)).join(","));
for (const C of commits.slice(0, 3)) {
  const agg = {};
  for (const e of E) if (e.ph === "X" && e.ts >= C.ts && e.ts <= C.ts + C.dur && e.dur > 1000) { const k = (tn[e.pid + ":" + e.tid] ?? e.tid) + " :: " + e.name; agg[k] = (agg[k] ?? 0) + e.dur / 1000; }
  console.log("\n-- commit", (C.dur / 1000).toFixed(0), JSON.stringify(C.args).slice(0, 300));
  for (const [k, v] of Object.entries(agg).sort((a, b) => b[1] - a[1]).slice(0, 15)) console.log(v.toFixed(0).padStart(5), k);
}
const names = {}; for (const e of E) if (e.pid + ":" + e.tid === main && e.ph === "X") names[e.name] = (names[e.name] ?? 0) + (e.dur ?? 0) / 1000;
console.log("\nmain totals", Object.entries(names).sort((a, b) => b[1] - a[1]).slice(0, 20).map(([k, v]) => k + "=" + v.toFixed(0)).join("  "));
