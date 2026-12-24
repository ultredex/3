// udx.059: map pixels of 8915 (udx.056, outline as its own tile layer) vs 8916 (udx.057, outline in the county tiles). Local only.
import * as pw from "playwright";
const A = process.env.UDX_A ?? "http://127.0.0.1:8915", B = process.env.UDX_B ?? "http://127.0.0.1:8916";
const hashOf = (o) => "#s=" + Buffer.from(JSON.stringify(o)).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const eng = process.env.UDX_ENGINE ?? "chromium";
const browser = await pw[eng].launch();
const cases = (process.env.UDX_CASES ? (x) => x.filter(([n]) => process.env.UDX_CASES.split(",").includes(n)) : (x) => x)([["PA", { gs: "42" }], ["TX", { gs: "48" }], ["AK", { gs: "02" }], ["PA Montgomery", { gs: "42", gc: "42091" }], ["home", {}]]);
const sizes = [[1280, 800, 1], [390, 844, 2]];
const shot = async (base, st, w, h, d, zoomOp) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: d });
  await ctx.route("**/*", (r) => (/^http:\/\/127\.0\.0\.1/.test(r.request().url()) ? r.continue() : r.abort()));
  const p = await ctx.newPage();
  await p.goto(base + "/" + hashOf(st));
  await p.waitForFunction(() => document.body?.dataset.ready === "1", null, { timeout: 60000 });
  await p.waitForTimeout(2500);
  if (zoomOp) { await p.evaluate(() => window.__map.zoomIn(1, { animate: false })); await p.waitForTimeout(2500); }
  const buf = await p.locator("#map").screenshot({ animations: "disabled" });
  await ctx.close(); return buf.toString("base64");
};
const cmp = await (await browser.newContext()).newPage();
let bad = 0;
for (const [w, h, d] of sizes) for (const [name, st] of cases) for (const z of [false, true]) {
  const a = await shot(A, st, w, h, d, z), b = await shot(B, st, w, h, d, z);
  const diff = await cmp.evaluate(async ([a, b]) => { const im = async (s) => { const i = new Image(); i.src = "data:image/png;base64," + s; await i.decode();
    const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const x = c.getContext("2d"); x.drawImage(i, 0, 0); return x.getImageData(0, 0, c.width, c.height); };
    const A = await im(a), B = await im(b); if (A.width !== B.width || A.height !== B.height) return -1; let n = 0, big = 0, mx = 0;
    for (let i = 0; i < A.data.length; i += 4) { const d = Math.max(Math.abs(A.data[i] - B.data[i]), Math.abs(A.data[i + 1] - B.data[i + 1]), Math.abs(A.data[i + 2] - B.data[i + 2])); if (d) n++; if (d > 24) big++; if (d > mx) mx = d; } return `${n} (over 24: ${big}, max channel delta ${mx})`; }, [a, b]);
  if (!String(diff).startsWith("0 ")) bad++;
  if (process.env.UDX_SAVE && name === process.env.UDX_SAVE && !z) { const fs = await import("node:fs"); fs.writeFileSync(`/tmp/udx059-px-${w}-a.png`, Buffer.from(a, "base64")); fs.writeFileSync(`/tmp/udx059-px-${w}-b.png`, Buffer.from(b, "base64")); }
  console.log(`${eng} ${w}x${h}@${d} ${name}${z ? " +1 zoom" : ""}: diffPx ${diff}`);
}
await browser.close();
console.log(bad ? `FAIL ${bad} cases differ` : "OK all identical");
