// udx.055: one canvas layer for every point set on the map (home results and profile locations).
// Points are kept as Web Mercator fractions (0..1); a draw projects them for the current view, skips points that land on
// an already-painted cell (so 50k points cost at most one sprite per few pixels), and builds a screen grid for clicks.
// The canvas is .leaflet-zoom-hide (hidden during the zoom animation) and redrawn on moveend/zoomend/resize only.
// Aggregate mode draws one bubble per state (count of the listed rows' locations there) for the national view.
declare const L: any;

export type PtsData = { wx: Float64Array; wy: Float64Array; g: Int32Array; n: number };
export type Bubble = { k: string; wx: number; wy: number; n: number };
export const mercX = (lon: number) => (lon + 180) / 360;
export const mercY = (lat: number) => { const s = Math.sin((Math.max(-85.0511, Math.min(85.0511, lat)) * Math.PI) / 180); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };

function sprite(r: number, fill: string, ring: string, dpr: number): HTMLCanvasElement {
  const s = Math.ceil((r + 1.5) * 2 * dpr), c = document.createElement("canvas");
  c.width = c.height = s;
  const x = c.getContext("2d")!; x.scale(dpr, dpr);
  x.beginPath(); x.arc(s / dpr / 2, s / dpr / 2, r, 0, Math.PI * 2);
  x.fillStyle = fill; x.fill(); x.lineWidth = 1; x.strokeStyle = ring; x.stroke();
  return c;
}

export function makePtsLayer() {
  return new (L.Layer.extend({
    initialize() { this._d = null as PtsData | null; this._b = null as Bubble[] | null; this._hl = -1; this._stat = { inView: 0, painted: 0, ms: 0 }; },
    onAdd(map: any) {
      this._map = map;
      this._c = L.DomUtil.create("canvas", "udx-pts leaflet-zoom-hide");
      this._h = L.DomUtil.create("canvas", "udx-pts leaflet-zoom-hide");
      for (const c of [this._c, this._h]) { c.style.position = "absolute"; c.style.pointerEvents = "none"; map.getPane("overlayPane").appendChild(c); }
      map.on("moveend zoomend resize viewreset", this._onView, this);
      this._redraw();
    },
    onRemove(map: any) { this._c.remove(); this._h.remove(); map.off("moveend zoomend resize viewreset", this._onView, this); this._map = null; },
    setPoints(d: PtsData | null) { this._d = d; this._b = null; this._hl = -1; this._redraw(); return this; },
    setBubbles(b: Bubble[] | null, d: PtsData | null = null) { this._b = b; this._d = d; this._hl = -1; this._redraw(); return this; },
    highlight(g: number) { if (g === this._hl) return; this._hl = g; this._drawHl(); },
    stat() { return this._stat; },
    _frame(c: HTMLCanvasElement) {
      const m = this._map, sz = m.getSize(), dpr = Math.min(window.devicePixelRatio || 1, 2);
      const tl = m.containerPointToLayerPoint([0, 0]);
      L.DomUtil.setPosition(c, tl);
      if (c.width !== sz.x * dpr || c.height !== sz.y * dpr) { c.width = sz.x * dpr; c.height = sz.y * dpr; c.style.width = sz.x + "px"; c.style.height = sz.y + "px"; }
      const x = c.getContext("2d")!; x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, sz.x, sz.y);
      const po = m.getPixelOrigin(), sc = 256 * Math.pow(2, m.getZoom());
      return { x, w: sz.x, h: sz.y, dpr, sc, ox: po.x + tl.x, oy: po.y + tl.y };
    },
    // udx.057 (pan/zoom long tasks): Leaflet fires zoomend and then moveend in the same task at the end of every zoom, so
    // the points were drawn twice per zoom. A map event redraws only if the view (zoom, origin, size, DPR) changed since the
    // last draw; setPoints/setBubbles still always redraw.
    _viewKey() { const m = this._map, sz = m.getSize(), po = m.getPixelOrigin(), tl = m.containerPointToLayerPoint([0, 0]);
      return `${m.getZoom()}|${po.x},${po.y}|${tl.x},${tl.y}|${sz.x}x${sz.y}|${window.devicePixelRatio}`; },
    _onView() { if (this._map && this._viewKey() !== this._vk) this._redraw(); },
    _redraw() {
      if (!this._map) return;
      this._vk = this._viewKey();
      const t0 = performance.now();
      const f = this._frame(this._c), d: PtsData | null = this._d;
      const { x, w, h, dpr, sc, ox, oy } = f;
      this._grid = null; this._bub = null;
      let inView = 0, painted = 0;
      if (d && d.n) {
        // pass 1: project + count what is in view (radius depends on it)
        const px = new Float32Array(d.n), py = new Float32Array(d.n), vis = new Int32Array(d.n);
        for (let i = 0; i < d.n; i++) {
          const a = d.wx[i] * sc - ox, b = d.wy[i] * sc - oy;
          if (a < -6 || b < -6 || a > w + 6 || b > h + 6) continue;
          px[inView] = a; py[inView] = b; vis[inView++] = i;
        }
        const r = inView > 3000 ? 2 : inView > 300 ? 3 : 4.5;
        const sp = sprite(r, "#111", "#fff", dpr), half = sp.width / dpr / 2;
        const cell = Math.max(1, Math.floor(r)), gw = Math.ceil(w / cell) + 2, gh = Math.ceil(h / cell) + 2;
        const used = new Uint8Array(gw * gh);
        const G = 12, cols = Math.ceil(w / G) + 1, rows = Math.ceil(h / G) + 1;
        const head = new Int32Array(cols * rows).fill(-1), next = new Int32Array(inView);
        for (let j = 0; j < inView; j++) {
          const a = px[j], b = py[j];
          const ci = (((b / cell) | 0) + 1) * gw + ((a / cell) | 0) + 1;
          if (ci >= 0 && ci < used.length) {
            if (!used[ci]) { used[ci] = 1; x.drawImage(sp, a - half, b - half, sp.width / dpr, sp.height / dpr); painted++; }
          }
          const gi = Math.max(0, Math.min(rows - 1, (b / G) | 0)) * cols + Math.max(0, Math.min(cols - 1, (a / G) | 0));
          next[j] = head[gi]; head[gi] = j;
        }
        this._grid = { px, py, vis, head, next, cols, rows, G, r, nv: inView };
      }
      if (this._b) {
        const bub: { k: string; x: number; y: number; r: number; n: number }[] = [];
        x.font = "600 11px system-ui, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
        for (const b of this._b) {
          if (!b.n) continue;
          const a = b.wx * sc - ox, c = b.wy * sc - oy, r = Math.min(26, 9 + 3.2 * Math.log10(b.n + 1) * 1.6);
          if (a < -r || c < -r || a > w + r || c > h + r) continue;
          x.beginPath(); x.arc(a, c, r, 0, Math.PI * 2); x.fillStyle = "rgba(17,17,17,0.82)"; x.fill();
          x.lineWidth = 1.5; x.strokeStyle = "#fff"; x.stroke();
          x.fillStyle = "#fff"; x.fillText(b.n >= 10000 ? Math.round(b.n / 1000) + "k" : b.n >= 1000 ? (b.n / 1000).toFixed(1).replace(/\.0$/, "") + "k" : String(b.n), a, c + 0.5);
          bub.push({ k: b.k, x: a, y: c, r, n: b.n }); inView += b.n;
        }
        this._bub = bub;
      }
      this._stat = { inView, painted, ms: Math.round((performance.now() - t0) * 10) / 10 };
      this._drawHl();
      if (this.onDraw) this.onDraw(this._stat); // udx.055: lets the list header show how many are in the map view
    },
    _drawHl() {
      if (!this._map) return;
      const d: PtsData | null = this._d, g = this._grid;
      // udx.055: the highlight canvas is display:none while nothing is highlighted, so an empty full-screen layer never
      // costs paint/composite time on list (keystroke) frames
      if (!d || !g || this._hl < 0) { if (!this._hOff) { this._h.style.display = "none"; this._hOff = true; } return; }
      if (this._hOff) { this._h.style.display = ""; this._hOff = false; }
      const f = this._frame(this._h);
      const sp = sprite(Math.max(4, g.r + 2), "#1d4ed8", "#fff", f.dpr), half = sp.width / f.dpr / 2;
      for (let j = 0; j < g.nv; j++) {
        const i = g.vis[j];
        if (d.g[i] !== this._hl) continue;
        f.x.drawImage(sp, g.px[j] - half, g.py[j] - half, sp.width / f.dpr, sp.height / f.dpr);
      }
    },
    /** nearest painted point (index into the data) or bubble key within 10 px of a container point */
    hit(cx: number, cy: number): { i?: number; k?: string } | null {
      // udx.056: state bubbles overlap a lot at national zooms (18 of them cover central PA at z2 on a phone). The click
      // goes to the bubble whose centre is nearest among those under it, not the first in state order (a click on PA's
      // own bubble used to pick Connecticut).
      if (this._bub) { let bk = "", bd = Infinity; for (const b of this._bub) { const d = (b.x - cx) ** 2 + (b.y - cy) ** 2; if (d <= b.r * b.r && d < bd) { bd = d; bk = b.k; } } if (bk) return { k: bk }; }
      const g = this._grid; if (!g) return null;
      const gx = (cx / g.G) | 0, gy = (cy / g.G) | 0;
      let best = -1, bd = 100;
      for (let yy = gy - 1; yy <= gy + 1; yy++) for (let xx = gx - 1; xx <= gx + 1; xx++) {
        if (xx < 0 || yy < 0 || xx >= g.cols || yy >= g.rows) continue;
        for (let j = g.head[yy * g.cols + xx]; j >= 0; j = g.next[j]) {
          const dd = (g.px[j] - cx) ** 2 + (g.py[j] - cy) ** 2;
          if (dd < bd) { bd = dd; best = j; }
        }
      }
      return best >= 0 ? { i: g.vis[best] } : null;
    },
  }))();
}
