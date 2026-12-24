// udx070: churn coverage check. For each run: load state, run an animated zoom/pan sequence, wait, then check that every
// tile cell the visible pixel bounds need is a current, loaded tile in each vector layer (a missing cell = blank strip),
// and that getCenter() equals the live view centre. Optional pixel diff vs the first arm (build label masked).
// Local only. Usage: node px070.mjs <outdir> <reps> <arm>...   env UDX_ENGINE, UDX_SIZE (WxHxDPR), UDX_CASES (comma list)
import * as pw from "playwright";
import fs from "node:fs";
const [out, reps, ...arms] = process.argv.slice(2);
const hashOf = (o) => "#s=" + Buffer.from(JSON.stringify(o)).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const eng = process.env.UDX_ENGINE ?? "chromium";
const [W, H, D] = (process.env.UDX_SIZE ?? "412x823x1.75").split("x").map(Number);
const SEQ = {
  pa: [{ gs: "42" }, ["zi", "zi", "p:180,120", "zo", "zo", "p:-180,-120"]],
  pa2: [{ gs: "42" }, ["zi", "p:-150,90", "zo", "p:150,-90"]],
  tx: [{ gs: "48" }, ["zi", "zi", "p:180,120", "zo", "zo", "p:-180,-120"]],
  home: [{}, ["zi", "p:200,-60", "zo", "p:-200,60"]],
  ak: [{ gs: "02" }, ["p:120,0", "zi", "zo", "p:-120,0"]],
  ca: [{ gs: "06" }, ["zi", "zi", "p:-90,-140", "zo", "zo", "p:90,140"]],
};
const cases = (process.env.UDX_CASES ?? "pa").split(",");
const browser = await pw[eng].launch();
fs.mkdirSync(out, { recursive: true });
async function run(port, name) {
  const [st, seq] = SEQ[name];
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: D });
  await ctx.route("**/*", (r) => (/^http:\/\/127\.0\.0\.1/.test(r.request().url()) ? r.continue() : r.abort()));
  const p = await ctx.newPage();
  await p.goto(`http://127.0.0.1:${port}/` + hashOf(st));
  await p.waitForFunction(() => document.body?.dataset.ready === "1", null, { timeout: 60000 });
  await p.waitForTimeout(2500);
  for (const f of seq) {
    await p.evaluate((f) => { const m = window.__map; if (f === "zi") m.zoomIn(1); else if (f === "zo") m.zoomOut(1); else { const [x, y] = f.slice(2).split(",").map(Number); m.panBy([x, y]); } }, f);
    await p.waitForTimeout(900);
  }
  await p.waitForTimeout(2500);
  await p.evaluate(() => { const b = document.getElementById("build"); if (b) { b.textContent = "udx.000"; b.style.visibility = "hidden"; } });
  const buf = await p.locator("#map").screenshot({ animations: "disabled" });
  const info = await p.evaluate(() => {
    const m = window.__map, z = m.getZoom(), pb = m.getPixelBounds(), n = 2 ** z; let missing = 0, need = 0, nl = 0; const miss = [];
    m.eachLayer((l) => { if (!(l._tiles && l.createTile) || l._tileZoom !== z) { if (l._tiles && l.createTile) nl++; return; } nl++;
      for (let x = Math.floor(pb.min.x / 256); x <= Math.floor((pb.max.x - 1) / 256); x++) for (let y = Math.max(0, Math.floor(pb.min.y / 256)); y <= Math.min(n - 1, Math.floor((pb.max.y - 1) / 256)); y++) {
        need++; const t = l._tiles[`${x}:${y}:${z}`]; if (!t || !t.current || !t.el.classList.contains("leaflet-tile-loaded") || !t.el.isConnected) { missing++; if (miss.length < 6) miss.push(`${x}:${y}`); } } });
    const c = m.getCenter(), tc = m.layerPointToLatLng(m._getCenterLayerPoint()), cp = m.project(c), tp = m.project(tc);
    return { z, layers: nl, need, missing, miss: miss.join(" "), centreErrPx: Math.round(Math.hypot(cp.x - tp.x, cp.y - tp.y)), tiles: document.querySelectorAll("#map canvas.leaflet-tile").length };
  });
  await ctx.close();
  return [buf, info];
}
const cmp = await (await browser.newContext()).newPage();
const diff = (a, b) => cmp.evaluate(async ([a, b]) => { const im = async (s) => { const i = new Image(); i.src = "data:image/png;base64," + s; await i.decode();
  const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const x = c.getContext("2d"); x.drawImage(i, 0, 0); return x.getImageData(0, 0, c.width, c.height); };
  const A = await im(a), B = await im(b); if (A.width !== B.width || A.height !== B.height) return "size"; let n = 0;
  for (let i = 0; i < A.data.length; i += 4) if (A.data[i] !== B.data[i] || A.data[i + 1] !== B.data[i + 1] || A.data[i + 2] !== B.data[i + 2]) n++; return String(n); }, [a.toString("base64"), b.toString("base64")]);
const tally = {};
for (const name of cases) for (let r = 1; r <= Number(reps); r++) {
  const res = [];
  for (const port of arms) res.push([port, ...(await run(port, name))]);
  const good = res.filter(([, , i]) => i.missing === 0);
  for (const [port, buf, info] of res) {
    const k = `${name} ${port}`; tally[k] ??= { runs: 0, strip: 0 }; tally[k].runs++; if (info.missing) tally[k].strip++;
    const d = res.length > 1 ? await diff(res[0][1], buf) : "-";
    // also diff vs a strip-free run of the same case in this round, so a strip-free pair must be identical
    const dg = good.length && good[0][0] !== port ? await diff(good[0][1], buf) : "-";
    if (info.missing) fs.writeFileSync(`${out}/${eng}-${W}-${name}-r${r}-${port}.png`, buf);
    console.log(`${eng} ${W}x${H}@${D} ${name} r${r} ${port}: missing ${info.missing}/${info.need} [${info.miss}] centreErrPx ${info.centreErrPx} tiles ${info.tiles} z${info.z} | diffVsArm1 ${d} diffVsCleanRun ${dg}`);
  }
}
console.log("TALLY " + JSON.stringify(tally));
await browser.close();
