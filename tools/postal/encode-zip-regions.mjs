// Dissolve Census ZCTAs from app/public/data/uszcta.js into two outline tiers.
// ZCTAs do not tile the land, so shared-edge union leaves a sliver for every
// gap. This rasterizes them onto the official state outline instead:
// every land cell gets one prefix, tiny pieces are absorbed, and the coast
// and state borders are the state file's own edges. Interior borders are
// simplified once and reused, so neighbors share one line.
//
// node tools/postal/encode-zip-regions.mjs <uszcta.js> <usstates.js> <out-dir>
// Ported from ge0r9b/v3 v3/topo/encode-zip-regions.mjs (branch cursor/all-postal-state-zoom-033b).
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { decodeToText } from "./topo3.mjs";

const zctaPath = process.argv[2];
const statePath = process.argv[3];
const outDir = process.argv[4];
if (!zctaPath || !statePath || !outDir) {
  console.error("usage: node tools/postal/encode-zip-regions.mjs uszcta.js usstates.js out-dir");
  process.exit(1);
}
const G = 20; // milli-degrees, 0.02°
const MAX_RINGS = 12;

function loadRows(file) {
  const text = decodeToText(readFileSync(file, "utf8"));
  const json = text.slice(text.indexOf("["), text.lastIndexOf("]") + 1);
  return JSON.parse(json);
}

function expandFlat(flat) {
  const pts = [];
  let x = 0;
  let y = 0;
  for (let i = 0; i < flat.length; i += 2) {
    x += flat[i];
    y += flat[i + 1];
    let X = x;
    let Y = y;
    if (X > 0 && Y > 50000) X -= 360000;
    const prev = pts[pts.length - 1];
    if (prev && prev[0] === X && prev[1] === Y) continue;
    pts.push([X, Y]);
  }
  if (pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop();
  return pts;
}

function polysOf(row) {
  const enc = typeof row[1] === "string" ? row[2] : row[1];
  const polys = [];
  for (const poly of enc) {
    const rings = [];
    for (const flat of poly) {
      const pts = expandFlat(flat);
      if (pts.length >= 3) rings.push(pts);
    }
    if (rings.length) polys.push(rings);
  }
  return polys;
}

function bboxOf(polysList) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const polys of polysList) {
    for (const poly of polys) {
      for (const ring of poly) {
        for (const p of ring) {
          if (p[0] < minX) minX = p[0];
          if (p[0] > maxX) maxX = p[0];
          if (p[1] < minY) minY = p[1];
          if (p[1] > maxY) maxY = p[1];
        }
      }
    }
  }
  return { minX, minY, maxX, maxY };
}

function makeGrid(box) {
  const x0 = Math.floor(box.minX / G) * G - G;
  const y0 = Math.floor(box.minY / G) * G - G;
  const x1 = Math.ceil(box.maxX / G) * G + G;
  const y1 = Math.ceil(box.maxY / G) * G + G;
  const nx = Math.round((x1 - x0) / G);
  const ny = Math.round((y1 - y0) / G);
  if (nx * ny > 25e6) throw new Error("grid too big " + nx + "x" + ny);
  return { x0, y0, nx, ny, lab: new Uint8Array(nx * ny), st: new Uint16Array(nx * ny) };
}

function at(grid, x, y) {
  const cx = Math.floor((x - grid.x0) / G);
  const cy = Math.floor((y - grid.y0) / G);
  if (cx < 0 || cy < 0 || cx >= grid.nx || cy >= grid.ny) return -1;
  return cy * grid.nx + cx;
}

function fillPoly(grid, rings, paint) {
  let minY = Infinity, maxY = -Infinity;
  const edges = [];
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      if (a[1] < minY) minY = a[1];
      if (a[1] > maxY) maxY = a[1];
      if (b[1] < minY) minY = b[1];
      if (b[1] > maxY) maxY = b[1];
      if (a[1] !== b[1]) edges.push(a, b);
    }
  }
  const cy0 = Math.max(0, Math.floor((minY - grid.y0) / G));
  const cy1 = Math.min(grid.ny - 1, Math.floor((maxY - grid.y0) / G));
  for (let cy = cy0; cy <= cy1; cy++) {
    const y = grid.y0 + (cy + 0.5) * G;
    const xs = [];
    for (let i = 0; i < edges.length; i += 2) {
      const a = edges[i];
      const b = edges[i + 1];
      const y0 = a[1] < b[1] ? a[1] : b[1];
      const y1 = a[1] < b[1] ? b[1] : a[1];
      if (y < y0 || y >= y1) continue;
      xs.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
    }
    xs.sort((p, q) => p - q);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      let c0 = Math.floor((xs[i] - grid.x0) / G);
      let c1 = Math.floor((xs[i + 1] - grid.x0) / G);
      if (c0 < 0) c0 = 0;
      if (c1 >= grid.nx) c1 = grid.nx - 1;
      const row = cy * grid.nx;
      for (let cx = c0; cx <= c1; cx++) paint(row + cx);
    }
  }
}

function fillGaps(grid) {
  const { lab, st, nx, ny } = grid;
  const n = nx * ny;
  const qx = new Int32Array(n);
  const qy = new Int32Array(n);
  let qh = 0;
  let qt = 0;
  for (let cy = 0; cy < ny; cy++) {
    for (let cx = 0; cx < nx; cx++) {
      const i = cy * nx + cx;
      if (st[i] && lab[i]) {
        qx[qt] = cx;
        qy[qt] = cy;
        qt++;
      }
    }
  }
  const dirs = [1, 0, -1, 0, 0, 1, 0, -1];
  while (qh < qt) {
    const cx = qx[qh];
    const cy = qy[qh];
    const from = lab[cy * nx + cx];
    qh++;
    for (let d = 0; d < 8; d += 2) {
      const nx0 = cx + dirs[d];
      const ny0 = cy + dirs[d + 1];
      if (nx0 < 0 || ny0 < 0 || nx0 >= nx || ny0 >= ny) continue;
      const j = ny0 * nx + nx0;
      if (!st[j] || lab[j]) continue;
      lab[j] = from;
      qx[qt] = nx0;
      qy[qt] = ny0;
      qt++;
    }
  }
}

function absorbSmall(grid, minCells) {
  const { lab, st, nx, ny } = grid;
  const seen = new Uint8Array(nx * ny);
  const stack = [];
  const comp = [];
  const dirs = [1, 0, -1, 0, 0, 1, 0, -1];
  for (let i = 0; i < lab.length; i++) {
    if (!lab[i] || seen[i]) continue;
    const label = lab[i];
    stack.length = 0;
    comp.length = 0;
    stack.push(i);
    seen[i] = 1;
    while (stack.length) {
      const cur = stack.pop();
      comp.push(cur);
      const cx = cur % nx;
      const cy = (cur - cx) / nx;
      for (let d = 0; d < 8; d += 2) {
        const x = cx + dirs[d];
        const y = cy + dirs[d + 1];
        if (x < 0 || y < 0 || x >= nx || y >= ny) continue;
        const j = y * nx + x;
        if (seen[j] || lab[j] !== label) continue;
        seen[j] = 1;
        stack.push(j);
      }
    }
    if (comp.length >= minCells) continue;
    const votes = new Map();
    for (let k = 0; k < comp.length; k++) {
      const cur = comp[k];
      const cx = cur % nx;
      const cy = (cur - cx) / nx;
      for (let d = 0; d < 8; d += 2) {
        const x = cx + dirs[d];
        const y = cy + dirs[d + 1];
        if (x < 0 || y < 0 || x >= nx || y >= ny) continue;
        const other = lab[y * nx + x];
        if (!other || other === label) continue;
        votes.set(other, (votes.get(other) || 0) + 1);
      }
    }
    let best = 0;
    let bestN = 0;
    for (const [id, n] of votes) if (n > bestN) { best = id; bestN = n; }
    for (let k = 0; k < comp.length; k++) lab[comp[k]] = best;
  }
}

function nodeKey(x, y) {
  return x + "," + y;
}

function buildStateArcs(grid, states) {
  const segs = new Map();
  for (const polys of states) {
    for (const poly of polys) {
      for (const ring of poly) {
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i];
          const b = ring[(i + 1) % ring.length];
          if (a[0] === b[0] && a[1] === b[1]) continue;
          const dx = b[0] - a[0];
          const dy = b[1] - a[1];
          const len = Math.hypot(dx, dy) || 1;
          const off = G * 4;
          const lx = (a[0] + b[0]) / 2 + (-dy / len) * off;
          const ly = (a[1] + b[1]) / 2 + (dx / len) * off;
          const rx = (a[0] + b[0]) / 2 - (-dy / len) * off;
          const ry = (a[1] + b[1]) / 2 - (dx / len) * off;
          const il = at(grid, lx, ly);
          const ir = at(grid, rx, ry);
          const L = il >= 0 ? grid.lab[il] : 0;
          const R = ir >= 0 ? grid.lab[ir] : 0;
          const k1 = nodeKey(a[0], a[1]);
          const k2 = nodeKey(b[0], b[1]);
          const key = k1 < k2 ? k1 + "|" + k2 : k2 + "|" + k1;
          const prev = segs.get(key);
          if (!prev) segs.set(key, { a, b, L, R });
          else if (!prev.R && L) prev.R = L;
          else if (!prev.L && L) prev.L = L;
        }
      }
    }
  }
  const arcs = [];
  let oneSide = 0;
  for (const seg of segs.values()) {
    if (!seg.L && !seg.R) continue;
    if (seg.L === seg.R) continue;
    if (!seg.L || !seg.R) oneSide++;
    arcs.push({ pts: [seg.a, seg.b], left: seg.L, right: seg.R, kind: "state" });
  }
  console.log("state edges", arcs.length, "coast", oneSide);
  return arcs;
}

function joinArcs(pieces) {
  const out = [];
  const used = new Uint8Array(pieces.length);
  const from = new Map();
  for (let i = 0; i < pieces.length; i++) {
    const p = pieces[i];
    const k = nodeKey(p.pts[0][0], p.pts[0][1]) + ">" + p.left + ":" + p.right;
    let arr = from.get(k);
    if (!arr) from.set(k, (arr = []));
    arr.push(i);
  }
  for (let i = 0; i < pieces.length; i++) {
    if (used[i]) continue;
    const pts = pieces[i].pts.slice();
    const left = pieces[i].left;
    const right = pieces[i].right;
    used[i] = 1;
    let guard = 0;
    while (guard++ < pieces.length) {
      const end = pts[pts.length - 1];
      const start = pts[0];
      if (end[0] === start[0] && end[1] === start[1]) break;
      const k = nodeKey(end[0], end[1]) + ">" + left + ":" + right;
      const arr = from.get(k);
      if (!arr) break;
      let nxt = -1;
      while (arr.length) {
        const j = arr.pop();
        if (!used[j]) { nxt = j; break; }
      }
      if (nxt < 0) break;
      used[nxt] = 1;
      const add = pieces[nxt].pts;
      for (let t = 1; t < add.length; t++) pts.push(add[t]);
    }
    out.push({ pts, left, right, kind: "state" });
  }
  return out;
}

function gridArcs(grid) {
  const { lab, st, nx, ny, x0, y0 } = grid;
  const adj = new Map();
  function add(ax, ay, bx, by, left, right) {
    const ka = nodeKey(ax, ay);
    const kb = nodeKey(bx, by);
    let arr = adj.get(ka);
    if (!arr) adj.set(ka, (arr = []));
    arr.push({ to: kb, x: bx, y: by, left, right });
  }
  for (let cy = 0; cy < ny; cy++) {
    for (let cx = 0; cx < nx; cx++) {
      const i = cy * nx + cx;
      const here = lab[i];
      const sid = st[i];
      if (cx + 1 < nx) {
        const j = i + 1;
        const other = lab[j];
        if (other !== here) {
          const x = x0 + (cx + 1) * G;
          const y0e = y0 + cy * G;
          const y1e = y0e + G;
          add(x, y0e, x, y1e, here, other);
          add(x, y1e, x, y0e, other, here);
        }
      }
      if (cy + 1 < ny) {
        const j = i + nx;
        const other = lab[j];
        if (other !== here) {
          const y = y0 + (cy + 1) * G;
          const x0e = x0 + cx * G;
          const x1e = x0e + G;
          add(x0e, y, x1e, y, other, here);
          add(x1e, y, x0e, y, here, other);
        }
      }
    }
  }
  const used = new Set();
  const arcs = [];
  const starts = [];
  for (const [fromKey, outs] of adj) {
    if (outs.length !== 2) starts.push(fromKey);
  }
  if (!starts.length) starts.push(...adj.keys());
  for (const fromKey of starts) {
    const outs = adj.get(fromKey);
    for (const edge of outs) {
      const id = fromKey + ">" + edge.to + ":" + edge.left;
      if (used.has(id)) continue;
      const pts = [fromKey.split(",").map(Number)];
      let prev = fromKey;
      let cur = edge;
      used.add(id);
      let guard = 0;
      while (guard++ < adj.size) {
        pts.push([cur.x, cur.y]);
        const curKey = cur.to;
        const deg = adj.get(curKey);
        if (!deg || deg.length !== 2) break;
        const nxt = deg[0].to === prev ? deg[1] : deg[0];
        const step = curKey + ">" + nxt.to + ":" + nxt.left;
        if (used.has(step)) break;
        used.add(step);
        prev = curKey;
        cur = nxt;
      }
      if (pts.length >= 2) arcs.push({ pts, left: edge.left, right: edge.right, kind: "in" });
    }
  }
  for (const [fromKey, outs] of adj) {
    for (const edge of outs) {
      const id = fromKey + ">" + edge.to + ":" + edge.left;
      if (used.has(id)) continue;
      const pts = [fromKey.split(",").map(Number)];
      let prev = fromKey;
      let cur = edge;
      used.add(id);
      let guard = 0;
      while (guard++ < adj.size) {
        pts.push([cur.x, cur.y]);
        const curKey = cur.to;
        const deg = adj.get(curKey) || [];
        const nxt = deg.find((hop) => hop.to !== prev && !used.has(curKey + ">" + hop.to + ":" + hop.left));
        if (!nxt) break;
        used.add(curKey + ">" + nxt.to + ":" + nxt.left);
        prev = curKey;
        cur = nxt;
        if (cur.to === fromKey) { pts.push([cur.x, cur.y]); break; }
      }
      if (pts.length >= 2) arcs.push({ pts, left: edge.left, right: edge.right, kind: "in" });
    }
  }
  return arcs;
}

function dpOpen(pts, tol) {
  const n = pts.length;
  if (n <= 2) return pts.map((p) => [p[0], p[1]]);
  const tol2 = tol * tol;
  const keep = new Uint8Array(n);
  keep[0] = 1;
  keep[n - 1] = 1;
  const stack = [[0, n - 1]];
  while (stack.length) {
    const seg = stack.pop();
    const a = seg[0];
    const b = seg[1];
    let max = 0;
    let idx = -1;
    const ax = pts[a][0], ay = pts[a][1], bx = pts[b][0], by = pts[b][1];
    const dx = bx - ax, dy = by - ay;
    const len = dx * dx + dy * dy || 1;
    for (let i = a + 1; i < b; i++) {
      const t = ((pts[i][0] - ax) * dx + (pts[i][1] - ay) * dy) / len;
      const u = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = ax + u * dx - pts[i][0];
      const ey = ay + u * dy - pts[i][1];
      const dist = ex * ex + ey * ey;
      if (dist > max) { max = dist; idx = i; }
    }
    if (idx >= 0 && max > tol2) {
      keep[idx] = 1;
      if (idx - a > 1) stack.push([a, idx]);
      if (b - idx > 1) stack.push([idx, b]);
    }
  }
  const out = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push([pts[i][0], pts[i][1]]);
  return out;
}

function snapInterior(interior, stateArcs, tol) {
  const nodes = [];
  for (const arc of stateArcs) {
    nodes.push(arc.pts[0], arc.pts[arc.pts.length - 1]);
  }
  const tol2 = tol * tol;
  function nearest(pt) {
    let best = null;
    let bestD = tol2;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const d = (n[0] - pt[0]) ** 2 + (n[1] - pt[1]) ** 2;
      if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  }
  for (const arc of interior) {
    const a = nearest(arc.pts[0]);
    const b = nearest(arc.pts[arc.pts.length - 1]);
    if (a) arc.pts[0] = [a[0], a[1]];
    if (b) arc.pts[arc.pts.length - 1] = [b[0], b[1]];
  }
}

function clockwise(vx, vy, wx, wy) {
  const cross = vx * wy - vy * wx;
  const dot = vx * wx + vy * wy;
  let cw = -Math.atan2(cross, dot);
  if (cw <= 1e-12) cw += Math.PI * 2;
  return cw;
}

function trace(arcs) {
  const adj = new Map();
  function link(key, half) {
    let arr = adj.get(key);
    if (!arr) adj.set(key, (arr = []));
    arr.push(half);
  }
  arcs.forEach((arc, id) => {
    const a = nodeKey(arc.pts[0][0], arc.pts[0][1]);
    const b = nodeKey(arc.pts[arc.pts.length - 1][0], arc.pts[arc.pts.length - 1][1]);
    link(a, { id, dir: 1, to: b, left: arc.left, right: arc.right });
    link(b, { id, dir: -1, to: a, left: arc.right, right: arc.left });
  });
  const used = new Set();
  const rings = [];
  let open = 0;
  for (const [start, outs] of adj) {
    for (const first of outs) {
      const fid = first.id + ":" + first.dir;
      if (used.has(fid)) continue;
      const left = first.left;
      if (!left) continue;
      const local = [fid];
      const pts = first.dir === 1 ? arcs[first.id].pts.slice() : arcs[first.id].pts.slice().reverse();
      let cur = first.to;
      let guard = 0;
      let closed = cur === start;
      while (!closed && guard++ < arcs.length * 4) {
        const choices = adj.get(cur) || [];
        const cp = pts[pts.length - 1];
        const pp = pts[pts.length - 2] || pts[0];
        const vx = cp[0] - pp[0];
        const vy = cp[1] - pp[1];
        let best = null;
        let bestA = Infinity;
        for (const hop of choices) {
          const hid = hop.id + ":" + hop.dir;
          if (used.has(hid) || local.includes(hid)) continue;
          if (hop.left !== left) continue;
          const dest = hop.dir === 1 ? arcs[hop.id].pts[arcs[hop.id].pts.length - 1] : arcs[hop.id].pts[0];
          const ang = clockwise(vx, vy, dest[0] - cp[0], dest[1] - cp[1]);
          if (ang < bestA) { bestA = ang; best = hop; }
        }
        if (!best) break;
        local.push(best.id + ":" + best.dir);
        const add = best.dir === 1 ? arcs[best.id].pts : arcs[best.id].pts.slice().reverse();
        for (let i = 1; i < add.length; i++) pts.push(add[i]);
        cur = best.to;
        if (cur === start) closed = true;
      }
      if (!closed || pts.length < 4) { open++; continue; }
      for (let i = 0; i < local.length; i++) used.add(local[i]);
      if (pts[0][0] !== pts[pts.length - 1][0] || pts[0][1] !== pts[pts.length - 1][1]) pts.push(pts[0]);
      rings.push({ pts, label: left });
    }
  }
  console.log("open walks", open);
  return rings;
}

function areaDeg(ring) {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    a += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  }
  return a / 2 / 1e6;
}

function delta(pts) {
  const out = [Math.round(pts[0][0]), Math.round(pts[0][1])];
  for (let i = 1; i < pts.length; i++) {
    out.push(Math.round(pts[i][0] - pts[i - 1][0]), Math.round(pts[i][1] - pts[i - 1][1]));
  }
  return out;
}

function pip(ring, x, y) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const zctaRows = loadRows(zctaPath);
const stateRows = loadRows(statePath);
const zctas = zctaRows.map((row) => ({ zip: String(row[1]), polys: polysOf(row) })).filter((z) => /^\d{5}$/.test(z.zip) && z.polys.length);
const states = stateRows.map((row) => polysOf(row));
const coastPts = [];
const coastBucket = new Map();
for (const polys of states) for (const poly of polys) for (const ring of poly) for (const p of ring) {
  coastPts.push(p);
  const key = Math.floor(p[0] / 100) + "," + Math.floor(p[1] / 100);
  let arr = coastBucket.get(key);
  if (!arr) coastBucket.set(key, (arr = []));
  arr.push(p);
}
console.log("zctas", zctas.length, "states", states.length);

const box = bboxOf(states);
const gridBase = makeGrid(box);
console.log("grid", gridBase.nx, gridBase.ny);
for (let s = 0; s < states.length; s++) {
  for (const poly of states[s]) fillPoly(gridBase, poly, (i) => { if (!gridBase.st[i]) gridBase.st[i] = s + 1; });
}
let land = 0;
for (let i = 0; i < gridBase.st.length; i++) if (gridBase.st[i]) land++;
console.log("land cells", land);

function build(digits, minCells, tol) {
  const grid = { ...gridBase, lab: new Uint8Array(gridBase.lab.length) };
  for (const z of zctas) {
    const n = Number(z.zip.slice(0, digits));
    const label = n + 1;
    for (const poly of z.polys) {
      fillPoly(grid, poly, (i) => { if (grid.st[i] && !grid.lab[i]) grid.lab[i] = label; });
    }
  }
  fillGaps(grid);
  absorbSmall(grid, minCells);
  absorbSmall(grid, minCells);
  const drawn = gridArcs(grid).map((arc) => ({ ...arc, pts: dpOpen(arc.pts, tol) }));
  const snap2 = (G * 3) * (G * 3);
  for (const arc of drawn) {
    if (arc.left && arc.right) continue;
    for (let i = 1; i < arc.pts.length - 1; i++) {
      const p = arc.pts[i];
      let best = null;
      let bestD = snap2;
      const bx = Math.floor(p[0] / 100);
      const by = Math.floor(p[1] / 100);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        const arr = coastBucket.get((bx + dx) + "," + (by + dy));
        if (!arr) continue;
        for (let c = 0; c < arr.length; c++) {
          const q = arr[c];
          const d = (q[0] - p[0]) * (q[0] - p[0]) + (q[1] - p[1]) * (q[1] - p[1]);
          if (d < bestD) { bestD = d; best = q; }
        }
      }
      if (best) arc.pts[i] = [best[0], best[1]];
    }
  }
  console.log("grid arcs", drawn.length);
  const rings = trace(drawn);
  console.log("traced", rings.length);
  const by = new Map();
  for (const ring of rings) {
    const area = Math.abs(areaDeg(ring.pts));
    if (area < (digits === 1 ? 1 : 0.4) || area > (digits === 1 ? 400 : 40)) continue;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of ring.pts) {
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
      if (p[1] < minY) minY = p[1];
      if (p[1] > maxY) maxY = p[1];
    }
    const name = String(ring.label - 1).padStart(digits, "0");
    let list = by.get(name);
    if (!list) by.set(name, (list = []));
    const dup = list.some((other) => {
      const oa = Math.abs(areaDeg(other));
      if (Math.abs(oa - area) / area > 0.03) return false;
      let ox0 = Infinity, oy0 = Infinity, ox1 = -Infinity, oy1 = -Infinity;
      for (const p of other) {
        if (p[0] < ox0) ox0 = p[0];
        if (p[0] > ox1) ox1 = p[0];
        if (p[1] < oy0) oy0 = p[1];
        if (p[1] > oy1) oy1 = p[1];
      }
      return Math.abs(ox0 - minX) < 500 && Math.abs(oy0 - minY) < 500 && Math.abs(ox1 - maxX) < 500 && Math.abs(oy1 - maxY) < 500;
    });
    if (!dup) list.push(ring.pts);
  }
  return by;
}

function emit(by, digits, file, kind) {
  const payload = [];
  let points = 0;
  let rings = 0;
  let worst = 0;
  for (const name of [...by.keys()].sort()) {
    const rs = by.get(name);
    worst = Math.max(worst, rs.length);
    if (rs.length > 4) {
      const areas = rs.map(areaDeg).map((a) => Math.round(Math.abs(a) * 100) / 100).sort((a, b) => b - a);
      console.log("rings", name, areas.slice(0, 12));
    }
    if (rs.length > MAX_RINGS) {
      console.error("too many rings", name, rs.length);
      process.exit(1);
    }
    rings += rs.length;
    points += rs.reduce((n, r) => n + r.length - 1, 0);
    payload.push([name, rs.map((ring) => [delta(ring)])]);
  }
  const philly = by.get(digits === 1 ? "1" : "19") || [];
  const nm = by.get(digits === 1 ? "8" : "87") || [];
  const checks = {
    philly: philly.some((r) => pip(r, -75160, 39950)),
    nm: nm.some((r) => pip(r, -106100, 34500)),
  };
  if (!checks.philly || !checks.nm) {
    console.error("point check failed", kind, checks);
    process.exit(1);
  }
  const body = "window.__zipRegions(" + JSON.stringify(kind) + "," + JSON.stringify(payload) + ");\n";
  writeFileSync(join(outDir, file), body);
  console.log("wrote", file, { prefixes: payload.length, rings, worst, points, bytes: body.length, checks });
}

const t0 = Date.now();
emit(build(1, 200, 40), 1, "uszip1.js", "1");
console.log("zip1 ms", Date.now() - t0);
const t1 = Date.now();
emit(build(2, 40, 12), 2, "uszip2.js", "2");
console.log("zip2 ms", Date.now() - t1);
