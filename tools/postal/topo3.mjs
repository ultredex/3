// Lossless shared-border codec (topo v3, "define at first use").
// A ring is flat ints [x0,y0,dx,dy,...], delta from the previous vertex, explicitly closed.
// Nothing is quantized. Shared borders of 3 or more points are stored once, at first use,
// as [[deltas]]; a later use is a relative int (k forward, ~k reversed).
// decodeToText returns the exact source text so the main thread only JSON.parse's it.

const K = (x, y) => (x + 4e6) * 8e6 + (y + 4e6);

function absRing(flat) {
  const n = flat.length / 2;
  const xs = new Array(n);
  const ys = new Array(n);
  let x = 0;
  let y = 0;
  for (let i = 0, j = 0; i < flat.length; i += 2, j++) {
    x += flat[i];
    y += flat[i + 1];
    xs[j] = x;
    ys[j] = y;
  }
  return [xs, ys];
}

/** Piece lists, in the same order as `flats`. */
export function encodeRingList(flats, minPts = 3) {
  const rings = flats.map(absRing);
  const nb = new Map();
  const junc = new Set();
  for (const [xs, ys] of rings) {
    const m = xs.length - 1;
    junc.add(K(xs[0], ys[0]));
    if (m < 1) continue;
    for (let i = 0; i < m; i++) {
      const p = K(xs[i], ys[i]);
      const a = K(xs[(i - 1 + m) % m], ys[(i - 1 + m) % m]);
      const b = K(xs[(i + 1) % m], ys[(i + 1) % m]);
      const e = nb.get(p);
      if (e === undefined) nb.set(p, [a, b]);
      else if (!((e[0] === a && e[1] === b) || (e[0] === b && e[1] === a))) junc.add(p);
    }
  }
  const cand = new Map();
  const ringSegs = [];
  for (const [xs, ys] of rings) {
    const n = xs.length;
    const segs = [];
    let s = 0;
    const cut = (e) => {
      const parts = [];
      for (let i = s; i <= e; i++) parts.push(xs[i], ys[i]);
      const key = parts.join(",");
      let c = cand.get(key);
      let rev = false;
      if (c === undefined) {
        const rp = [];
        for (let i = e; i >= s; i--) rp.push(xs[i], ys[i]);
        c = cand.get(rp.join(","));
        if (c !== undefined) rev = true;
        else {
          c = { n: e - s + 1, uses: 0, id: -1 };
          cand.set(key, c);
        }
      }
      c.uses++;
      segs.push([c, rev, s, e]);
      s = e;
    };
    if (n > 1) {
      for (let i = 1; i < n - 1; i++) if (junc.has(K(xs[i], ys[i]))) cut(i);
      cut(n - 1);
    }
    ringSegs.push(segs);
  }
  let nArcs = 0;
  let sharedV = 0;
  let totV = 0;
  const pieces = rings.map(([xs, ys], ri) => {
    const segs = ringSegs[ri];
    const out = [];
    let lit = null;
    let lx = 0;
    let ly = 0;
    totV += Math.max(1, xs.length - 1);
    if (xs.length === 1) return [[xs[0], ys[0]]];
    segs.forEach(([c, rev, s, e], k) => {
      const share = c.uses >= 2 && c.n >= minPts;
      const from = k === 0 ? s : s + 1;
      if (share && c.id >= 0) {
        const rel = nArcs - 1 - c.id;
        out.push(rev ? ~rel : rel);
        lit = null;
        lx = xs[e];
        ly = ys[e];
        sharedV += e - s;
        return;
      }
      if (share) {
        const d = [];
        for (let i = from; i <= e; i++) {
          d.push(xs[i] - lx, ys[i] - ly);
          lx = xs[i];
          ly = ys[i];
        }
        out.push([d]);
        c.id = nArcs++;
        c.rev0 = rev;
        lit = null;
        return;
      }
      if (!lit) {
        lit = [];
        out.push(lit);
      }
      for (let i = from; i <= e; i++) {
        lit.push(xs[i] - lx, ys[i] - ly);
        lx = xs[i];
        ly = ys[i];
      }
    });
    return out;
  });
  return { pieces, stats: { rings: rings.length, vertices: totV, dedupedVertices: sharedV, arcs: nArcs, junctions: junc.size } };
}

/** One ring, appending any arcs it defines onto `arcs` (definition order). */
export function decodeRing(pieces, arcs) {
  const flat = [];
  let lx = 0;
  let ly = 0;
  for (let pi = 0; pi < pieces.length; pi++) {
    let p = pieces[pi];
    if (typeof p === "number") {
      const rev = p < 0;
      const a = arcs[arcs.length - 1 - (rev ? ~p : p)];
      const n = a.length >> 1;
      for (let j = pi === 0 ? 0 : 1; j < n; j++) {
        const q = rev ? n - 1 - j : j;
        const x = a[2 * q];
        const y = a[2 * q + 1];
        flat.push(x - lx, y - ly);
        lx = x;
        ly = y;
      }
      continue;
    }
    const def = p.length === 1 && typeof p[0] !== "number";
    if (def) p = p[0];
    const arc = def ? (pi === 0 ? [] : [lx, ly]) : null;
    for (let i = 0; i < p.length; i += 2) {
      flat.push(p[i], p[i + 1]);
      lx += p[i];
      ly += p[i + 1];
      if (arc) arc.push(lx, ly);
    }
    if (arc) arcs.push(arc);
  }
  return flat;
}

function isFlatRing(a) {
  if (!Array.isArray(a) || a.length < 2 || a.length % 2 !== 0) return false;
  for (let i = 0; i < a.length; i++) if (typeof a[i] !== "number") return false;
  return true;
}

function isPolys(a) {
  if (!Array.isArray(a) || a.length === 0) return false;
  let rings = 0;
  for (let i = 0; i < a.length; i++) {
    const poly = a[i];
    if (!Array.isArray(poly)) return false;
    if (poly.length === 0) continue;
    for (let j = 0; j < poly.length; j++) if (!isFlatRing(poly[j])) return false;
    rings += poly.length;
  }
  return rings > 0;
}

function applyPieces(slots) {
  const { pieces, stats } = encodeRingList(slots.map(([poly, i]) => poly[i]));
  for (let n = 0; n < slots.length; n++) {
    const [poly, i] = slots[n];
    poly[i] = pieces[n];
  }
  return stats;
}

function encodeState(doc) {
  const slots = [];
  for (const key of Object.keys(doc)) {
    const layer = doc[key];
    if (!Array.isArray(layer)) throw new Error(`state layer ${key} is not an array`);
    for (let n = 0; n < layer.length; n++) {
      const item = layer[n];
      if (!Array.isArray(item) || item.length === 0) throw new Error(`state ${key}[${n}] is empty`);
      const polys = item[item.length - 1];
      if (!Array.isArray(polys)) throw new Error(`state ${key}[${n}] geometry is not an array`);
      if (polys.length === 0) continue;
      if (!isPolys(polys)) throw new Error(`state ${key}[${n}] geometry is not polygons of rings`);
      for (const poly of polys) for (let i = 0; i < poly.length; i++) slots.push([poly, i]);
    }
  }
  return { doc, stats: applyPieces(slots) };
}

function encodeNational(rows) {
  const slots = [];
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    if (!Array.isArray(row)) throw new Error(`national row ${r} is not an array`);
    let gi = -1;
    for (let i = 0; i < row.length; i++) {
      if (!isPolys(row[i])) continue;
      if (gi >= 0) throw new Error(`national row ${r} has two geometry fields`);
      gi = i;
    }
    if (gi < 0) throw new Error(`national row ${r} has no geometry`);
    for (const poly of row[gi]) for (let i = 0; i < poly.length; i++) slots.push([poly, i]);
  }
  return { doc: rows, stats: applyPieces(slots) };
}

function decodeState(doc, arcs) {
  for (const key of Object.keys(doc)) {
    const layer = doc[key];
    if (!Array.isArray(layer)) throw new Error(`state layer ${key} is not an array`);
    for (const item of layer) {
      const polys = item[item.length - 1];
      if (!Array.isArray(polys)) throw new Error(`state ${key} geometry is not an array`);
      for (const poly of polys) {
        for (let i = 0; i < poly.length; i++) poly[i] = decodeRing(poly[i], arcs);
      }
    }
  }
  return doc;
}

function decodeNational(rows, arcs) {
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    let gi = -1;
    for (let i = 0; i < row.length; i++) {
      const field = row[i];
      if (!Array.isArray(field) || !field.some((poly) => Array.isArray(poly))) continue;
      if (gi >= 0) throw new Error(`national row ${r} has two geometry fields`);
      gi = i;
    }
    if (gi < 0) throw new Error(`national row ${r} has no geometry`);
    for (const poly of row[gi]) {
      for (let i = 0; i < poly.length; i++) poly[i] = decodeRing(poly[i], arcs);
    }
  }
  return rows;
}

/** Precinct file: {state, topo:3, rows, credit}. Geometry stays at row[5]. */
export function encodePrecinct(doc, minPts = 3) {
  const flats = [];
  for (const row of doc.rows) for (const poly of row[5]) for (const ring of poly) flats.push(ring);
  const { pieces, stats } = encodeRingList(flats, minPts);
  let ri = 0;
  const rows = doc.rows.map((row) => {
    const o = row.slice();
    o[5] = row[5].map((poly) => poly.map(() => pieces[ri++]));
    return o;
  });
  const out = {};
  for (const k of Object.keys(doc)) {
    if (k === "rows") {
      out.topo = 3;
      out.rows = rows;
    } else out[k] = doc[k];
  }
  return { out, stats };
}

export function decodePrecinct(t) {
  const arcs = [];
  const rows = t.rows.map((row) => {
    const o = row.slice();
    o[5] = row[5].map((poly) => poly.map((pieces) => decodeRing(pieces, arcs)));
    return o;
  });
  const out = {};
  for (const k of Object.keys(t)) {
    if (k === "topo") continue;
    out[k] = k === "rows" ? rows : t[k];
  }
  return out;
}

export function encodePrecinctText(canonical) {
  return JSON.stringify(encodePrecinct(JSON.parse(canonical)).out);
}

/** JSON.stringify, then \u00f1-style escapes so state and national files match on disk. */
export function asciiStringify(value) {
  return JSON.stringify(value).replace(/[\u007f-\uffff]/g, (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, "0")}`);
}

export function splitWrapper(text) {
  const obj = text.indexOf("{");
  const arr = text.indexOf("[");
  let start = -1;
  if (obj < 0) start = arr;
  else if (arr < 0) start = obj;
  else start = Math.min(obj, arr);
  const end = Math.max(text.lastIndexOf("}"), text.lastIndexOf("]"));
  if (start < 0 || end < start) throw new Error("no JSON payload");
  return { pre: text.slice(0, start), suf: text.slice(end + 1), inner: text.slice(start, end + 1) };
}

/** State and national scripts: the wrapper stays in pre/suf, rings inside doc. */
export function encodeWrappedText(text) {
  const { pre, suf, inner } = splitWrapper(text);
  const parsed = JSON.parse(inner);
  if (asciiStringify(parsed) !== inner) throw new Error("inner JSON is not ascii-canonical");
  const encoded = Array.isArray(parsed) ? encodeNational(parsed) : encodeState(parsed);
  return { text: JSON.stringify({ topo: 3, pre, suf, doc: encoded.doc }), stats: encoded.stats };
}

/** Original file text when `text` is a topo v3 payload, otherwise `text` itself. */
export function topoText(text) {
  return isTopoText(text) ? decodeToText(text) : text;
}

export function isTopoText(text) {
  const head = text.length > 256 ? text.slice(0, 256) : text;
  return head.includes('"topo":3');
}

/**
 * Exact original text. Precinct JSON is JSON.stringify({state, rows, credit}).
 * A wrapped script is pre + ascii JSON + suf. A file that is not topo is returned unchanged.
 */
export function decodeToText(text) {
  if (!isTopoText(text)) return text;
  const t = JSON.parse(text);
  if (!t || t.topo !== 3) return text;
  if (typeof t.pre === "string" && Object.prototype.hasOwnProperty.call(t, "doc")) {
    const arcs = [];
    const doc = Array.isArray(t.doc) ? decodeNational(t.doc, arcs) : decodeState(t.doc, arcs);
    return t.pre + asciiStringify(doc) + (t.suf ?? "");
  }
  const doc = decodePrecinct(t);
  return JSON.stringify({ state: doc.state, rows: doc.rows, credit: doc.credit });
}
