import { readFileSync } from "node:fs";
const D = process.argv[2];
const tr = JSON.parse(readFileSync(D + "/trace.json", "utf8")); const ev = tr.traceEvents ?? tr;
const tn = {}; for (const e of ev) if (e.name === "thread_name") tn[e.pid + ":" + e.tid] = e.args.name;
const main = Object.entries(tn).filter(([, n]) => n === "CrRendererMain").map(([k]) => k);
const onMain = ev.filter((e) => main.includes(e.pid + ":" + e.tid) && e.ph === "X");
const long = onMain.filter((e) => e.name === "RunTask" && e.dur > 50000);
console.log("main threads", main, "long RunTasks", long.length);
const prof = JSON.parse(readFileSync(D + "/cpu.cpuprofile", "utf8"));
const nodes = new Map(prof.nodes.map((n) => [n.id, n])); const parent = new Map(); for (const n of prof.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
let t = prof.startTime; const samples = prof.samples.map((s, i) => [t += prof.timeDeltas[i], s]);
const name = (n) => `${n.callFrame.functionName || "(anon)"} ${n.callFrame.url.split("/").pop()}:${n.callFrame.lineNumber + 1}:${n.callFrame.columnNumber + 1}`;
const totSelf = {}, totIncl = {};
for (const L of long) {
  const s = L.ts, e = L.ts + L.dur; const kids = {};
  for (const c of onMain) if (c !== L && c.ts >= s && c.ts + (c.dur ?? 0) <= e && c.dur > 2000) { const k = c.name + (c.args?.data?.type ? "/" + c.args.data.type : "") + (c.args?.data?.functionName ? "/" + c.args.data.functionName : ""); kids[k] = (kids[k] ?? 0) + c.dur / 1000; }
  const self = {}, incl = {};
  for (const [ts, id] of samples) if (ts >= s && ts <= e) { const n = nodes.get(id); self[name(n)] = (self[name(n)] ?? 0) + 0.2; totSelf[name(n)] = (totSelf[name(n)] ?? 0) + 0.2;
    const seen = new Set(); let x = id; while (x != null) { const nm = name(nodes.get(x)); if (!seen.has(nm)) { seen.add(nm); incl[nm] = (incl[nm] ?? 0) + 0.2; totIncl[nm] = (totIncl[nm] ?? 0) + 0.2; } x = parent.get(x); } }
  console.log(`\n== RunTask ${(L.dur / 1000).toFixed(0)} ms at ${((L.ts - long[0].ts) / 1000).toFixed(0)}`);
  console.log(" events:", Object.entries(kids).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k}=${v.toFixed(0)}`).join("  "));
  console.log(" self:", Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k}=${v.toFixed(0)}`).join(" | "));
}
console.log("\n== TOTAL self in long tasks"); for (const [k, v] of Object.entries(totSelf).sort((a, b) => b[1] - a[1]).slice(0, 20)) console.log(v.toFixed(0).padStart(5), k);
console.log("\n== TOTAL inclusive in long tasks"); for (const [k, v] of Object.entries(totIncl).sort((a, b) => b[1] - a[1]).slice(0, 40)) console.log(v.toFixed(0).padStart(5), k);
