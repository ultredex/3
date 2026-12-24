// udx.002: dependency-free PMTiles v3 + MVT reader for the national map.
// Ported from the v3 reader in assets-v3027/v2/congress.js (varint/readDir/findEntry/u64/MVT decode, HTTP Range),
// extended for Geo's tippecanoe archives: gzip directories and tiles (DecompressionStream), Hilbert tile ids
// for any z/x/y, leaf directories, overzoom above the archive's maxzoom, and point-in-polygon hit-testing.
declare const L: any;

function varint(buf: Uint8Array, pos: number): [number, number] {
  let result = 0, shift = 0;
  while (pos < buf.length && shift <= 49) { const b = buf[pos++]; result += (b & 0x7f) * 2 ** shift; if ((b & 0x80) === 0) return [result, pos]; shift += 7; }
  return [result, pos];
}
type Entry = { tileId: number; runLength: number; length: number; offset: number };
function readDir(buf: Uint8Array): Entry[] {
  let pos = 0, v: number; [v, pos] = varint(buf, pos); const n = v; const e: Entry[] = []; let last = 0;
  for (let i = 0; i < n; i++) { [v, pos] = varint(buf, pos); last += v; e.push({ tileId: last, runLength: 1, length: 0, offset: 0 }); }
  for (let i = 0; i < n; i++) { [v, pos] = varint(buf, pos); e[i].runLength = v; }
  for (let i = 0; i < n; i++) { [v, pos] = varint(buf, pos); e[i].length = v; }
  for (let i = 0; i < n; i++) { [v, pos] = varint(buf, pos); e[i].offset = v === 0 && i > 0 ? e[i - 1].offset + e[i - 1].length : v - 1; }
  return e;
}
function findEntry(entries: Entry[], id: number): Entry | null {
  let lo = 0, hi = entries.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1, c = entries[mid].tileId;
    if (c < id) lo = mid + 1; else if (c > id) hi = mid - 1; else return entries[mid];
  }
  if (hi >= 0) { const e = entries[hi]; if (e.runLength === 0) return e; if (id - e.tileId < e.runLength) return e; }
  return null;
}
const u64 = (v: DataView, o: number) => v.getUint32(o, true) + v.getUint32(o + 4, true) * 2 ** 32;
export function zxyToTileId(z: number, x: number, y: number): number {
  let acc = 0;
  for (let t = 0; t < z; t++) acc += 4 ** t;
  const n = 2 ** z; let d = 0; let xx = x, yy = y;
  for (let s = n / 2; s >= 1; s /= 2) {
    const rx = (xx & s) > 0 ? 1 : 0, ry = (yy & s) > 0 ? 1 : 0;
    d += s * s * ((3 * rx) ^ ry);
    if (ry === 0) { if (rx === 1) { xx = n - 1 - xx; yy = n - 1 - yy; } const t = xx; xx = yy; yy = t; }
  }
  return acc + d;
}
async function gunzip(b: Uint8Array): Promise<Uint8Array> {
  const ds = new (window as any).DecompressionStream("gzip");
  return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(ds)).arrayBuffer());
}
// dex075: `short` accepts fewer bytes than asked (a file smaller than the asked range answers 206 with what it has)
// dex076 / UDX-041: retry the Range fetch once on failure (WebKit phone sometimes pageerrors "access control checks" on the first try)
async function fetchRange(url: string, start: number, length: number, short = false): Promise<Uint8Array> {
  const once = async (): Promise<Uint8Array> => {
    const res = await fetch(url, { headers: { Range: `bytes=${start}-${start + length - 1}` } });
    if (res.status !== 206) throw new Error(`range ${res.status}`);
    const b = new Uint8Array(await res.arrayBuffer());
    if (b.byteLength !== length && !(short && b.byteLength >= 127 && b.byteLength < length)) throw new Error("range length");
    return b;
  };
  try { return await once(); }
  catch {
    try { return await once(); }
    catch (err) {
      // UDX-L01: a 200 of the whole archive used to fail here with no UI.
      boundaryUnavailable(url, err);
      throw err;
    }
  }
}
// Shown once, when a boundary archive cannot be read (Range not honored, or the
// request failed). Tile misses inside a healthy archive do not come through here.
function boundaryUnavailable(url: string, err: unknown) {
  const why = err instanceof Error ? err.message : "failed";
  console.warn(`Ultredex: map boundaries unavailable (${why}) ${url}`);
  const doc = globalThis.document;
  if (!doc?.body || doc.body.dataset.bounds === "fail") return;
  doc.body.dataset.bounds = "fail";
  let el = doc.getElementById("boundWarn");
  if (!el) {
    el = doc.createElement("div");
    el.id = "boundWarn";
    el.setAttribute("role", "status");
    doc.body.appendChild(el);
  }
  el.hidden = false;
  el.style.cssText = "position:fixed;z-index:1020;top:calc(var(--top, 168px) + 8px);left:max(12px, calc(var(--gap, 8px) + var(--sal, 0px)));right:max(12px, calc(var(--gap, 8px) + var(--sar, 0px)));max-width:420px;margin:0 auto;background:#fff;color:#1c1917;border:2px solid #111;border-radius:12px;padding:10px 14px;box-shadow:0 6px 20px rgba(0,0,0,.25);font:14px/1.4 'Segoe UI',system-ui,sans-serif;";
  el.replaceChildren();
  const strong = doc.createElement("strong");
  strong.textContent = "Map boundaries couldn't be loaded.";
  el.appendChild(strong);
  el.appendChild(doc.createTextNode(" State, county, country, province, and ZIP outlines are unavailable."));
}
// dex075: the first request reads the 127-byte header and, when it lies in the same first 4 KB (the spec keeps it within
// the first 16 KB; the states archive's root is 44 bytes at 127), the root directory too: one round trip instead of two.
const HEAD_READ = 4096;

// ---------------------------------------------------------------- MVT
export type TFeat = { props: Record<string, string>; rings: number[][]; bb: number[] };
export type TTile = { extent: number; feats: TFeat[] };
function walk(buf: Uint8Array, on: (field: number, wire: number, pos: number) => number) {
  let pos = 0;
  while (pos < buf.length) { const [tag, p] = varint(buf, pos); pos = on(tag >>> 3, tag & 7, p); }
}
function skip(buf: Uint8Array, pos: number, wire: number): number {
  if (wire === 0) return varint(buf, pos)[1];
  if (wire === 1) return pos + 8;
  if (wire === 5) return pos + 4;
  if (wire === 2) { const [len, p] = varint(buf, pos); return p + len; }
  return buf.length;
}
function bytesField(buf: Uint8Array, pos: number): [Uint8Array, number] { const [len, p] = varint(buf, pos); return [buf.subarray(p, p + len), p + len]; }
function packed(buf: Uint8Array): number[] { const out: number[] = []; let pos = 0; while (pos < buf.length) { const [v, p] = varint(buf, pos); out.push(v); pos = p; } return out; }
const td = new TextDecoder();
const unzig = (n: number) => (n >>> 1) ^ -(n & 1);
function decodeValue(buf: Uint8Array): string {
  let out = "";
  walk(buf, (f, w, pos) => {
    if (f === 1 && w === 2) { const [b, p] = bytesField(buf, pos); out = td.decode(b); return p; }
    if (w === 0 && (f === 4 || f === 5 || f === 6 || f === 7)) { const [v, p] = varint(buf, pos); out = String(f === 6 ? unzig(v) : f === 7 ? !!v : v); return p; }
    return skip(buf, pos, w);
  });
  return out;
}
function decodeRings(cmds: number[]): number[][] {
  const rings: number[][] = []; let i = 0, cx = 0, cy = 0; let ring: number[] | null = null;
  while (i < cmds.length) {
    const c = cmds[i++], op = c & 7, count = c >>> 3;
    if (op === 1 || op === 2) {
      if (op === 1) { if (ring && ring.length >= 6) rings.push(ring); ring = []; }
      for (let k = 0; k < count && i + 1 < cmds.length; k++) { cx += unzig(cmds[i++]); cy += unzig(cmds[i++]); (ring ??= []).push(cx, cy); }
      continue;
    }
    if (op === 7) { if (ring && ring.length >= 6) rings.push(ring); ring = null; continue; }
    break;
  }
  if (ring && ring.length >= 6) rings.push(ring);
  return rings;
}
export function decodeTile(buf: Uint8Array): TTile {
  const out: TTile = { extent: 4096, feats: [] };
  walk(buf, (f, w, pos) => {
    if (f !== 3 || w !== 2) return skip(buf, pos, w);
    const [lb, end] = bytesField(buf, pos);
    const keys: string[] = [], vals: string[] = [], raw: { tags: number[]; geom: number[]; type: number }[] = [];
    walk(lb, (ff, ww, pp) => {
      if (ff === 2 && ww === 2) {
        const [fb, p2] = bytesField(lb, pp); const ft = { tags: [] as number[], geom: [] as number[], type: 0 };
        walk(fb, (a, b, c) => {
          if ((a === 2 || a === 4) && b === 2) { const [x, q] = bytesField(fb, c); if (a === 2) ft.tags = packed(x); else ft.geom = packed(x); return q; }
          if (a === 3 && b === 0) { const [v, q] = varint(fb, c); ft.type = v; return q; }
          return skip(fb, c, b);
        });
        raw.push(ft); return p2;
      }
      if (ff === 3 && ww === 2) { const [b, p2] = bytesField(lb, pp); keys.push(td.decode(b)); return p2; }
      if (ff === 4 && ww === 2) { const [b, p2] = bytesField(lb, pp); vals.push(decodeValue(b)); return p2; }
      if (ff === 5 && ww === 0) { const [v, p2] = varint(lb, pp); out.extent = v || 4096; return p2; }
      return skip(lb, pp, ww);
    });
    for (const ft of raw) {
      if (ft.type !== 3) continue;
      const props: Record<string, string> = {};
      for (let i = 0; i + 1 < ft.tags.length; i += 2) props[keys[ft.tags[i]]] = vals[ft.tags[i + 1]];
      const rings = decodeRings(ft.geom);
      if (!rings.length) continue;
      const bb = [Infinity, Infinity, -Infinity, -Infinity];
      for (const r of rings) for (let k = 0; k < r.length; k += 2) { bb[0] = Math.min(bb[0], r[k]); bb[1] = Math.min(bb[1], r[k + 1]); bb[2] = Math.max(bb[2], r[k]); bb[3] = Math.max(bb[3], r[k + 1]); }
      out.feats.push({ props, rings, bb });
    }
    return end;
  });
  return out;
}

// udx.064e: same decode, time-sliced. A dense county/cousub tile took 60-120 ms in one task at 4x CPU throttle (perf-trace
// udx064e: _onZoomTransitionEnd/tile-promise tasks). Yields to the event loop whenever a slice passes SLICE_MS.
const SLICE_MS = 6;
const yieldT = (): Promise<void> => { const sc = (globalThis as any).scheduler; return sc?.yield ? sc.yield() : new Promise((r) => setTimeout(r, 0)); };
export async function decodeTileSliced(buf: Uint8Array): Promise<TTile> {
  const out: TTile = { extent: 4096, feats: [] };
  let t0 = performance.now();
  const tick = async () => { if (performance.now() - t0 > SLICE_MS) { await yieldT(); t0 = performance.now(); } };
  let pos = 0;
  while (pos < buf.length) {
    const [tag, p0] = varint(buf, pos); const f = tag >>> 3, w = tag & 7;
    if (f !== 3 || w !== 2) { pos = skip(buf, p0, w); continue; }
    const [lb, end] = bytesField(buf, p0); pos = end;
    const keys: string[] = [], vals: string[] = [], raw: { tags: number[]; geom: number[]; type: number }[] = [];
    let lp = 0;
    while (lp < lb.length) {
      const [lt, pp] = varint(lb, lp); const ff = lt >>> 3, ww = lt & 7;
      if (ff === 2 && ww === 2) {
        const [fb, p2] = bytesField(lb, pp); const ft = { tags: [] as number[], geom: [] as number[], type: 0 };
        walk(fb, (a, b, c) => {
          if ((a === 2 || a === 4) && b === 2) { const [x, q] = bytesField(fb, c); if (a === 2) ft.tags = packed(x); else ft.geom = packed(x); return q; }
          if (a === 3 && b === 0) { const [v, q] = varint(fb, c); ft.type = v; return q; }
          return skip(fb, c, b);
        });
        raw.push(ft); lp = p2; await tick(); continue;
      }
      if (ff === 3 && ww === 2) { const [b, p2] = bytesField(lb, pp); keys.push(td.decode(b)); lp = p2; continue; }
      if (ff === 4 && ww === 2) { const [b, p2] = bytesField(lb, pp); vals.push(decodeValue(b)); lp = p2; continue; }
      if (ff === 5 && ww === 0) { const [v, p2] = varint(lb, pp); out.extent = v || 4096; lp = p2; continue; }
      lp = skip(lb, pp, ww);
    }
    for (const ft of raw) {
      if (ft.type !== 3) continue;
      const props: Record<string, string> = {};
      for (let i = 0; i + 1 < ft.tags.length; i += 2) props[keys[ft.tags[i]]] = vals[ft.tags[i + 1]];
      const rings = decodeRings(ft.geom);
      if (!rings.length) continue;
      const bb = [Infinity, Infinity, -Infinity, -Infinity];
      for (const r of rings) for (let k = 0; k < r.length; k += 2) { const x = r[k], y = r[k + 1]; if (x < bb[0]) bb[0] = x; if (y < bb[1]) bb[1] = y; if (x > bb[2]) bb[2] = x; if (y > bb[3]) bb[3] = y; }
      out.feats.push({ props, rings, bb });
      await tick();
    }
  }
  return out;
}

// ---------------------------------------------------------------- archive
export class PMTiles {
  url: string;
  private hdr: Promise<{ rootAt: number; rootLen: number; leafAt: number; leafLen: number; tileAt: number; ic: number; tc: number; minZ: number; maxZ: number; root: Entry[] }> | null = null;
  // dex075: whole leaf-directory section, read once by warm() when it is small (states archive: 22.4 KB); leaves slice it
  private leafAll: Promise<Uint8Array | null> | null = null;
  private leaves = new Map<string, Promise<Entry[]>>();
  private tiles = new Map<string, Promise<TTile | null>>();
  constructor(url: string) { this.url = url; }
  header() {
    return (this.hdr ??= (async () => {
      // dex075: index.html may already have asked for the whole directory block [0, leafAt + leafLen) (tools/preload_hints.mjs
      // statesDir); take it once, and fall back to the normal reads if it failed or is not a full 206 answer
      const pre: Promise<Response> | undefined = (window as any).__udxDir?.[this.url];
      if (pre) delete (window as any).__udxDir[this.url];
      const early = pre ? await pre.then(async (r) => (r.status === 206 ? new Uint8Array(await r.arrayBuffer()) : null), () => null) : null;
      const h = early && early.byteLength >= 127 ? early : await fetchRange(this.url, 0, HEAD_READ, true);
      const v = new DataView(h.buffer, h.byteOffset, h.byteLength);
      if (h[0] !== 0x50 || h[1] !== 0x4d || h[7] !== 3) throw new Error("not PMTiles v3");
      const rootAt = u64(v, 8), rootLen = u64(v, 16), leafAt = u64(v, 40), leafLen = u64(v, 48), tileAt = u64(v, 56);
      const ic = h[97], tc = h[98], minZ = h[100], maxZ = h[101];
      let rb = rootAt + rootLen <= h.byteLength ? h.slice(rootAt, rootAt + rootLen) : await fetchRange(this.url, rootAt, rootLen);
      if (ic === 2) rb = await gunzip(rb);
      // the early block may hold all leaves or only the first ones; entryFor() slices a leaf only if it lies fully inside
      if (h === early && leafLen > 0 && leafAt < h.byteLength) this.leafAll ??= Promise.resolve(h.slice(leafAt, Math.min(h.byteLength, leafAt + leafLen)));
      return { rootAt, rootLen, leafAt, leafLen, tileAt, ic, tc, minZ, maxZ, root: readDir(rb) };
    })());
  }
  async maxZoom() { return (await this.header()).maxZ; }
  /** dex075: start the header (+ root) now, before the map asks for a tile; with leafMax > 0 also read the whole leaf
   *  section in one request when it is at most leafMax bytes, so the first tiles need no leaf round trip. Errors are
   *  dropped here; the normal tile path retries them. */
  warm(leafMax = 0) {
    this.header().then((h) => {
      if (leafMax > 0 && h.leafLen > 0 && h.leafLen <= leafMax) this.leafAll ??= fetchRange(this.url, h.leafAt, h.leafLen).catch(() => null);
    }, () => { this.hdr = null; });
  }
  private async entryFor(tileId: number): Promise<Entry | null> {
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
          const all = this.leafAll ? await this.leafAll : null; // dex075: slice the warmed leaf section when there is one
          let b = all && e.offset + e.length <= all.byteLength ? all.slice(e.offset, e.offset + e.length) : await fetchRange(this.url, h.leafAt + e.offset, e.length);
          if (h.ic === 2) b = await gunzip(b); return readDir(b);
        })();
        this.leaves.set(key, p);
      }
      dir = await p;
    }
    return null;
  }
  tile(z: number, x: number, y: number): Promise<TTile | null> {
    const k = `${z}/${x}/${y}`;
    let p = this.tiles.get(k);
    if (!p) {
      p = (async () => {
        const h = await this.header();
        const e = await this.entryFor(zxyToTileId(z, x, y));
        if (!e) return null;
        let b = await fetchRange(this.url, h.tileAt + e.offset, e.length);
        if (h.tc === 2) b = await gunzip(b);
        return decodeTileSliced(b);
      })().catch(() => null);
      this.tiles.set(k, p);
    }
    return p;
  }
}

// ---------------------------------------------------------------- Leaflet layer
export type VStyle = { fill?: string; stroke?: string; weight?: number } | null;
function pip(rings: number[][], x: number, y: number): boolean {
  let inside = false;
  for (const r of rings) {
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const xi = r[i], yi = r[i + 1], xj = r[j], yj = r[j + 1];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}
// udx.039: fill tiles are drawn at 1 canvas px per CSS px. A Chromium trace of perf.mjs's pan/zoom (412 px phone @1.75x,
// 4x CPU) showed the long tasks were compositor Commits (60-95 ms) uploading freshly drawn tile canvases, not PMTiles decode
// or app code: at devicePixelRatio 1.75 each 256 px tile is a 448x448 bitmap (3.06x the pixels). Flat fills and 1 px white
// seams need no hi-DPI backing; at 1x the same pan/zoom runs at ~59 fps with 0-1 long tasks. Empty tiles (a layer whose
// style returns null for every feature in view, e.g. counties outside the picked state) get no 2D context at all.
const TILE_DPR = 1;
// udx.064d: tile draws are time-sliced. Cached tiles resolve together, so a zoom step drew 10-20 canvases in one task
// (pan/zoom long tasks 55-75 ms). Draws now run from a FIFO queue in tasks of <= DRAW_BUDGET ms, yielding between.
const DRAW_BUDGET = 8;
const DQ: Array<() => void> = [];
let dqOn = false;
const dqCh = typeof MessageChannel !== "undefined" ? new MessageChannel() : null;
const dqKick = () => { if (dqCh) dqCh.port2.postMessage(0); else setTimeout(dqRun, 0); };
function dqRun() {
  const t0 = performance.now();
  while (DQ.length) { DQ.shift()!(); if (performance.now() - t0 > DRAW_BUDGET) break; }
  if (DQ.length) dqKick(); else dqOn = false;
}
if (dqCh) dqCh.port1.onmessage = dqRun;
const dqPush = (f: () => void) => { DQ.push(f); if (!dqOn) { dqOn = true; dqKick(); } };
export function vectorLayer(src: PMTiles, maxNative: number, style: (p: Record<string, string>) => VStyle, opts: any = {}) {
  const Layer = L.GridLayer.extend({
    createTile(coords: any, done: (e: any, t: any) => void) {
      const size = this.getTileSize();
      const dpr = TILE_DPR;
      const c = document.createElement("canvas");
      c.width = size.x * dpr; c.height = size.y * dpr;
      const z = coords.z, dz = Math.max(0, z - maxNative), zt = z - dz;
      const tx = coords.x >> dz, ty = coords.y >> dz;
      // udx.057: an optional second source stroked into the same canvas after the main features (see opts.over)
      const ov = this.options.over ? this.options.over() : null;
      const ovz = ov ? Math.max(0, z - ov.maxNative) : 0;
      Promise.all([src.tile(zt, tx, ty), ov ? ov.src.tile(z - ovz, coords.x >> ovz, coords.y >> ovz) : null]).then(([t, t2]) => dqPush(() => {
        let ctx: CanvasRenderingContext2D | null = null;
        if (t) {
          const k = 2 ** dz, scale = (size.x * dpr * k) / t.extent;
          const ox = ((coords.x - (tx << dz)) * t.extent) / k, oy = ((coords.y - (ty << dz)) * t.extent) / k;
          const view = [ox, oy, ox + t.extent / k, oy + t.extent / k];
          for (const f of t.feats) {
            if (f.bb[2] < view[0] || f.bb[0] > view[2] || f.bb[3] < view[1] || f.bb[1] > view[3]) continue;
            const s = style(f.props);
            if (!s) continue;
            if (!ctx) { ctx = c.getContext("2d")!; ctx.lineJoin = "round"; }
            ctx.beginPath();
            for (const r of f.rings) {
              ctx.moveTo((r[0] - ox) * scale, (r[1] - oy) * scale);
              for (let i = 2; i < r.length; i += 2) ctx.lineTo((r[i] - ox) * scale, (r[i + 1] - oy) * scale);
              ctx.closePath();
            }
            if (s.fill) { ctx.fillStyle = s.fill; ctx.fill("evenodd"); }
            if (s.stroke) { ctx.strokeStyle = s.stroke; ctx.lineWidth = (s.weight ?? 1) * dpr; ctx.stroke(); }
          }
        }
        if (ov && t2) { // udx.057: same drawing as a separate layer on top would do (stroke only), no extra tile canvases
          const k = 2 ** ovz, scale = (size.x * dpr * k) / t2.extent;
          const ox = ((coords.x - ((coords.x >> ovz) << ovz)) * t2.extent) / k, oy = ((coords.y - ((coords.y >> ovz) << ovz)) * t2.extent) / k;
          const view = [ox, oy, ox + t2.extent / k, oy + t2.extent / k];
          for (const f of t2.feats) {
            if (f.bb[2] < view[0] || f.bb[0] > view[2] || f.bb[3] < view[1] || f.bb[1] > view[3]) continue;
            const s = ov.style(f.props);
            if (!s || !s.stroke) continue;
            if (!ctx) { ctx = c.getContext("2d")!; ctx.lineJoin = "round"; }
            ctx.beginPath();
            for (const r of f.rings) {
              ctx.moveTo((r[0] - ox) * scale, (r[1] - oy) * scale);
              for (let i = 2; i < r.length; i += 2) ctx.lineTo((r[i] - ox) * scale, (r[i + 1] - oy) * scale);
              ctx.closePath();
            }
            ctx.strokeStyle = s.stroke; ctx.lineWidth = (s.weight ?? 1) * dpr; ctx.stroke();
          }
        }
        done(null, c);
      }));
      return c;
    },
  });
  const layer = new Layer({ maxZoom: 22, keepBuffer: 2, updateWhenZooming: false, ...opts });
  /** Feature under a map point (tile-space hit test, so it works across the date line). */
  layer.featureAt = async (map: any, latlng: any, filter: (p: Record<string, string>) => boolean) => {
    const zt = Math.max(0, Math.min(Math.round(map.getZoom()), maxNative));
    const p = map.project(latlng, zt), n = 2 ** zt;
    const fx = p.x / 256, fy = p.y / 256;
    const tx = ((Math.floor(fx) % n) + n) % n, ty = Math.floor(fy);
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
