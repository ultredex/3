// src/web/pmtiles.ts
function varint(buf, pos) {
  let result = 0, shift = 0;
  while (pos < buf.length && shift <= 49) {
    const b = buf[pos++];
    result += (b & 127) * 2 ** shift;
    if ((b & 128) === 0) return [result, pos];
    shift += 7;
  }
  return [result, pos];
}
function readDir(buf) {
  let pos = 0, v;
  [v, pos] = varint(buf, pos);
  const n = v;
  const e = [];
  let last = 0;
  for (let i = 0; i < n; i++) {
    [v, pos] = varint(buf, pos);
    last += v;
    e.push({ tileId: last, runLength: 1, length: 0, offset: 0 });
  }
  for (let i = 0; i < n; i++) {
    [v, pos] = varint(buf, pos);
    e[i].runLength = v;
  }
  for (let i = 0; i < n; i++) {
    [v, pos] = varint(buf, pos);
    e[i].length = v;
  }
  for (let i = 0; i < n; i++) {
    [v, pos] = varint(buf, pos);
    e[i].offset = v === 0 && i > 0 ? e[i - 1].offset + e[i - 1].length : v - 1;
  }
  return e;
}
function findEntry(entries, id) {
  let lo = 0, hi = entries.length - 1;
  while (lo <= hi) {
    const mid = lo + hi >> 1, c = entries[mid].tileId;
    if (c < id) lo = mid + 1;
    else if (c > id) hi = mid - 1;
    else return entries[mid];
  }
  if (hi >= 0) {
    const e = entries[hi];
    if (e.runLength === 0) return e;
    if (id - e.tileId < e.runLength) return e;
  }
  return null;
}
var u64 = (v, o) => v.getUint32(o, true) + v.getUint32(o + 4, true) * 2 ** 32;
function zxyToTileId(z, x, y) {
  let acc = 0;
  for (let t = 0; t < z; t++) acc += 4 ** t;
  const n = 2 ** z;
  let d = 0;
  let xx = x, yy = y;
  for (let s = n / 2; s >= 1; s /= 2) {
    const rx = (xx & s) > 0 ? 1 : 0, ry = (yy & s) > 0 ? 1 : 0;
    d += s * s * (3 * rx ^ ry);
    if (ry === 0) {
      if (rx === 1) {
        xx = n - 1 - xx;
        yy = n - 1 - yy;
      }
      const t = xx;
      xx = yy;
      yy = t;
    }
  }
  return acc + d;
}
async function gunzip(b) {
  const ds = new window.DecompressionStream("gzip");
  return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(ds)).arrayBuffer());
}
async function fetchRange(url, start, length) {
  const res = await fetch(url, { headers: { Range: `bytes=${start}-${start + length - 1}` } });
  if (res.status !== 206) throw new Error(`range ${res.status}`);
  const b = new Uint8Array(await res.arrayBuffer());
  if (b.byteLength !== length) throw new Error("range length");
  return b;
}
function walk(buf, on) {
  let pos = 0;
  while (pos < buf.length) {
    const [tag, p] = varint(buf, pos);
    pos = on(tag >>> 3, tag & 7, p);
  }
}
function skip(buf, pos, wire) {
  if (wire === 0) return varint(buf, pos)[1];
  if (wire === 1) return pos + 8;
  if (wire === 5) return pos + 4;
  if (wire === 2) {
    const [len, p] = varint(buf, pos);
    return p + len;
  }
  return buf.length;
}
function bytesField(buf, pos) {
  const [len, p] = varint(buf, pos);
  return [buf.subarray(p, p + len), p + len];
}
function packed(buf) {
  const out = [];
  let pos = 0;
  while (pos < buf.length) {
    const [v, p] = varint(buf, pos);
    out.push(v);
    pos = p;
  }
  return out;
}
var td = new TextDecoder();
var unzig = (n) => n >>> 1 ^ -(n & 1);
function decodeValue(buf) {
  let out = "";
  walk(buf, (f, w, pos) => {
    if (f === 1 && w === 2) {
      const [b, p] = bytesField(buf, pos);
      out = td.decode(b);
      return p;
    }
    if (w === 0 && (f === 4 || f === 5 || f === 6 || f === 7)) {
      const [v, p] = varint(buf, pos);
      out = String(f === 6 ? unzig(v) : f === 7 ? !!v : v);
      return p;
    }
    return skip(buf, pos, w);
  });
  return out;
}
function decodeRings(cmds) {
  const rings = [];
  let i = 0, cx = 0, cy = 0;
  let ring = null;
  while (i < cmds.length) {
    const c = cmds[i++], op = c & 7, count = c >>> 3;
    if (op === 1 || op === 2) {
      if (op === 1) {
        if (ring && ring.length >= 6) rings.push(ring);
        ring = [];
      }
      for (let k = 0; k < count && i + 1 < cmds.length; k++) {
        cx += unzig(cmds[i++]);
        cy += unzig(cmds[i++]);
        (ring ??= []).push(cx, cy);
      }
      continue;
    }
    if (op === 7) {
      if (ring && ring.length >= 6) rings.push(ring);
      ring = null;
      continue;
    }
    break;
  }
  if (ring && ring.length >= 6) rings.push(ring);
  return rings;
}
function decodeTile(buf) {
  const out = { extent: 4096, feats: [] };
  walk(buf, (f, w, pos) => {
    if (f !== 3 || w !== 2) return skip(buf, pos, w);
    const [lb, end] = bytesField(buf, pos);
    const keys = [], vals = [], raw = [];
    walk(lb, (ff, ww, pp) => {
      if (ff === 2 && ww === 2) {
        const [fb, p2] = bytesField(lb, pp);
        const ft = { tags: [], geom: [], type: 0 };
        walk(fb, (a, b, c) => {
          if ((a === 2 || a === 4) && b === 2) {
            const [x, q] = bytesField(fb, c);
            if (a === 2) ft.tags = packed(x);
            else ft.geom = packed(x);
            return q;
          }
          if (a === 3 && b === 0) {
            const [v, q] = varint(fb, c);
            ft.type = v;
            return q;
          }
          return skip(fb, c, b);
        });
        raw.push(ft);
        return p2;
      }
      if (ff === 3 && ww === 2) {
        const [b, p2] = bytesField(lb, pp);
        keys.push(td.decode(b));
        return p2;
      }
      if (ff === 4 && ww === 2) {
        const [b, p2] = bytesField(lb, pp);
        vals.push(decodeValue(b));
        return p2;
      }
      if (ff === 5 && ww === 0) {
        const [v, p2] = varint(lb, pp);
        out.extent = v || 4096;
        return p2;
      }
      return skip(lb, pp, ww);
    });
    for (const ft of raw) {
      if (ft.type !== 3) continue;
      const props = {};
      for (let i = 0; i + 1 < ft.tags.length; i += 2) props[keys[ft.tags[i]]] = vals[ft.tags[i + 1]];
      const rings = decodeRings(ft.geom);
      if (!rings.length) continue;
      const bb = [Infinity, Infinity, -Infinity, -Infinity];
      for (const r of rings) for (let k = 0; k < r.length; k += 2) {
        bb[0] = Math.min(bb[0], r[k]);
        bb[1] = Math.min(bb[1], r[k + 1]);
        bb[2] = Math.max(bb[2], r[k]);
        bb[3] = Math.max(bb[3], r[k + 1]);
      }
      out.feats.push({ props, rings, bb });
    }
    return end;
  });
  return out;
}
var PMTiles = class {
  url;
  hdr = null;
  leaves = /* @__PURE__ */ new Map();
  tiles = /* @__PURE__ */ new Map();
  constructor(url) {
    this.url = url;
  }
  header() {
    return this.hdr ??= (async () => {
      const h = await fetchRange(this.url, 0, 127);
      const v = new DataView(h.buffer, h.byteOffset, h.byteLength);
      if (h[0] !== 80 || h[1] !== 77 || h[7] !== 3) throw new Error("not PMTiles v3");
      const rootAt = u64(v, 8), rootLen = u64(v, 16), leafAt = u64(v, 40), tileAt = u64(v, 56);
      const ic = h[97], tc = h[98], minZ = h[100], maxZ = h[101];
      let rb = await fetchRange(this.url, rootAt, rootLen);
      if (ic === 2) rb = await gunzip(rb);
      return { rootAt, rootLen, leafAt, tileAt, ic, tc, minZ, maxZ, root: readDir(rb) };
    })();
  }
  async maxZoom() {
    return (await this.header()).maxZ;
  }
  async entryFor(tileId) {
    const h = await this.header();
    let dir = h.root;
    for (let depth = 0; depth < 4; depth++) {
      const e = findEntry(dir, tileId);
      if (!e) return null;
      if (e.runLength > 0) return e;
      const key = `${e.offset}:${e.length}`;
      let p = this.leaves.get(key);
      if (!p) {
        p = (async () => {
          let b = await fetchRange(this.url, h.leafAt + e.offset, e.length);
          if (h.ic === 2) b = await gunzip(b);
          return readDir(b);
        })();
        this.leaves.set(key, p);
      }
      dir = await p;
    }
    return null;
  }
  tile(z, x, y) {
    const k = `${z}/${x}/${y}`;
    let p = this.tiles.get(k);
    if (!p) {
      p = (async () => {
        const h = await this.header();
        const e = await this.entryFor(zxyToTileId(z, x, y));
        if (!e) return null;
        let b = await fetchRange(this.url, h.tileAt + e.offset, e.length);
        if (h.tc === 2) b = await gunzip(b);
        return decodeTile(b);
      })().catch(() => null);
      this.tiles.set(k, p);
    }
    return p;
  }
};
function pip(rings, x, y) {
  let inside = false;
  for (const r of rings) {
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const xi = r[i], yi = r[i + 1], xj = r[j], yj = r[j + 1];
      if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}
var TILE_DPR = 1;
function vectorLayer(src, maxNative, style, opts = {}) {
  const Layer = L.GridLayer.extend({
    createTile(coords, done) {
      const size = this.getTileSize();
      const dpr = TILE_DPR;
      const c = document.createElement("canvas");
      c.width = size.x * dpr;
      c.height = size.y * dpr;
      const z = coords.z, dz = Math.max(0, z - maxNative), zt = z - dz;
      const tx = coords.x >> dz, ty = coords.y >> dz;
      const ov = this.options.over ? this.options.over() : null;
      const ovz = ov ? Math.max(0, z - ov.maxNative) : 0;
      Promise.all([src.tile(zt, tx, ty), ov ? ov.src.tile(z - ovz, coords.x >> ovz, coords.y >> ovz) : null]).then(([t, t2]) => {
        let ctx = null;
        if (t) {
          const k = 2 ** dz, scale = size.x * dpr * k / t.extent;
          const ox = (coords.x - (tx << dz)) * t.extent / k, oy = (coords.y - (ty << dz)) * t.extent / k;
          const view = [ox, oy, ox + t.extent / k, oy + t.extent / k];
          for (const f of t.feats) {
            if (f.bb[2] < view[0] || f.bb[0] > view[2] || f.bb[3] < view[1] || f.bb[1] > view[3]) continue;
            const s = style(f.props);
            if (!s) continue;
            if (!ctx) {
              ctx = c.getContext("2d");
              ctx.lineJoin = "round";
            }
            ctx.beginPath();
            for (const r of f.rings) {
              ctx.moveTo((r[0] - ox) * scale, (r[1] - oy) * scale);
              for (let i = 2; i < r.length; i += 2) ctx.lineTo((r[i] - ox) * scale, (r[i + 1] - oy) * scale);
              ctx.closePath();
            }
            if (s.fill) {
              ctx.fillStyle = s.fill;
              ctx.fill("evenodd");
            }
            if (s.stroke) {
              ctx.strokeStyle = s.stroke;
              ctx.lineWidth = (s.weight ?? 1) * dpr;
              ctx.stroke();
            }
          }
        }
        if (ov && t2) {
          const k = 2 ** ovz, scale = size.x * dpr * k / t2.extent;
          const ox = (coords.x - (coords.x >> ovz << ovz)) * t2.extent / k, oy = (coords.y - (coords.y >> ovz << ovz)) * t2.extent / k;
          const view = [ox, oy, ox + t2.extent / k, oy + t2.extent / k];
          for (const f of t2.feats) {
            if (f.bb[2] < view[0] || f.bb[0] > view[2] || f.bb[3] < view[1] || f.bb[1] > view[3]) continue;
            const s = ov.style(f.props);
            if (!s || !s.stroke) continue;
            if (!ctx) {
              ctx = c.getContext("2d");
              ctx.lineJoin = "round";
            }
            ctx.beginPath();
            for (const r of f.rings) {
              ctx.moveTo((r[0] - ox) * scale, (r[1] - oy) * scale);
              for (let i = 2; i < r.length; i += 2) ctx.lineTo((r[i] - ox) * scale, (r[i + 1] - oy) * scale);
              ctx.closePath();
            }
            ctx.strokeStyle = s.stroke;
            ctx.lineWidth = (s.weight ?? 1) * dpr;
            ctx.stroke();
          }
        }
        done(null, c);
      });
      return c;
    }
  });
  const layer = new Layer({ maxZoom: 22, keepBuffer: 2, updateWhenZooming: false, ...opts });
  layer.featureAt = async (map, latlng, filter) => {
    const zt = Math.max(0, Math.min(Math.round(map.getZoom()), maxNative));
    const p = map.project(latlng, zt), n = 2 ** zt;
    const fx = p.x / 256, fy = p.y / 256;
    const tx = (Math.floor(fx) % n + n) % n, ty = Math.floor(fy);
    if (ty < 0 || ty >= n) return null;
    const t = await src.tile(zt, tx, ty);
    if (!t) return null;
    const x = (fx - Math.floor(fx)) * t.extent, y = (fy - Math.floor(fy)) * t.extent;
    for (const f of t.feats) {
      if (x < f.bb[0] || x > f.bb[2] || y < f.bb[1] || y > f.bb[3] || !filter(f.props)) continue;
      if (pip(f.rings, x, y)) return f.props;
    }
    return null;
  };
  return layer;
}
export {
  PMTiles,
  decodeTile,
  vectorLayer,
  zxyToTileId
};
