/* dex197 world county layer (Europe + the Americas outside US/CA).
   Draws state/province (ADM1) outlines from zoom 4 and county-level (ADM2) outlines from zoom 6.
   current.json and the index are not requested while the zoom is below 4, including during and after
   a boot fitBounds and while an animated zoom is still passing through lower levels. They load once
   the map settles at zoom 4 or above. Below that, a fitted or selected country is drawn only when the
   index is already in memory. At zoom 4 and 5 only one ADM1 pack is drawn: the place-bar country,
   else the open profile's country, else the country covering the view. From zoom 6 only one country
   is drawn: the place-bar or profile country, else the country under the centre, else the country
   covering most of the view, with that country's admin-1 pack and the admin-2 packs that meet the
   view. The US and Canada keep their own layers. Data: wadm-2026 packs on the
   ultredex-geo assets Worker (gz GeoJSON, props k/n[/p/o]). Read-only, no clicks taken.
   BUG-010: the index is also skipped while the view can only show the US or Canada
   (US_CA boxes below), so the desktop home view (zoom 4 over the US) loads no ultredex-geo file.
   It loads as soon as the view, the place bar or an open profile reaches a covered country. */
(() => {
  const BASE = "https://ultredex-geo.ultredex.workers.dev/wadm-2026/";
  const POINTER = "wadm/current.json"; // {"index": "wadm/index.<hash>.json"}, served no-cache
  const REGIONS = ["europe", "north_america", "south_america"];
  const Z1 = 3, ZVIS = 4, Z2 = 6, MAX1 = 16;
  let idx = null, map = null, rend = null, busy = 0, attr = 0, fitBox = null, fromFit = 0;
  // 0 while the index is still unknown, 1 once it is in memory, 2 after a settled load failed.
  let indexState = 0;
  const indexWaiters = [];
  const ATTR = 'Boundaries: <a href="https://www.geoboundaries.org">geoBoundaries</a> (CC BY / ODbL / PD, per country), ONS (OGL v3), © BKG 2026 dl-de/by-2-0, ISTAT (CC BY 4.0)';
  const cache = new Map(), shown = new Map();
  const get = (p) => cache.get(p) ?? (cache.set(p, fetch(BASE + p).then(async (r) => {
    if (!r.ok) throw new Error(r.status + " " + p);
    if (!p.endsWith(".gz")) return r.json();
    return new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).json();
  }).catch((e) => { cache.delete(p); console.warn("wadm:", e.message); return null; })), cache.get(p));
  const hit = (b, v) => !(b[2] < v.getWest() || b[0] > v.getEast() || b[3] < v.getSouth() || b[1] > v.getNorth());
  const narrow = (c) => c.n1 ?? (c.n1 = (c.u1 ?? []).map((u) => u[2]).filter((b) => b[2] - b[0] < 180));
  const unionOf = (c) => {
    let w = 180, s = 90, e = -180, n = -90, ok = false;
    for (const b of narrow(c)) { ok = true; w = Math.min(w, b[0]); e = Math.max(e, b[2]); s = Math.min(s, b[1]); n = Math.max(n, b[3]); }
    return ok ? [w, s, e, n] : null;
  };
  const iou = (a, b) => {
    const w = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]));
    const h = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
    const inter = w * h, area = (x) => Math.max(0, x[2] - x[0]) * Math.max(0, x[3] - x[1]);
    const uni = area(a) + area(b) - inter;
    return uni > 0 ? inter / uni : 0;
  };
  // The box passed to map.fitBounds. The app fits a country with that call; a pan or setView clears it.
  function boxOf(b) {
    if (!b) return null;
    if (typeof b.getWest === "function") return [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
    const pts = [];
    const walk = (p) => {
      if (!p) return;
      if (typeof p.lat === "number") { pts.push([p.lng, p.lat]); return; }
      if (Array.isArray(p) && typeof p[0] === "number") { pts.push([p[1], p[0]]); return; }
      if (Array.isArray(p)) p.forEach(walk);
    };
    walk(b);
    if (!pts.length) return null;
    let w = 180, s = 90, e = -180, n = -90;
    for (const [lng, lat] of pts) { w = Math.min(w, lng); e = Math.max(e, lng); s = Math.min(s, lat); n = Math.max(n, lat); }
    return [w, s, e, n];
  }
  function matchFit() {
    if (!idx || !fitBox) return "";
    let best = "", bestI = 0, second = 0;
    for (const [cc, c] of Object.entries(idx.c)) {
      if (!REGIONS.includes(c.r)) continue;
      const u = unionOf(c);
      if (!u) continue;
      const i = iou(fitBox, u);
      if (i > bestI) { second = bestI; best = cc; bestI = i; }
      else if (i > second) second = i;
    }
    return bestI >= 0.85 || (bestI >= 0.6 && bestI - second >= 0.15) ? best : "";
  }
  // Place bar: the current World › country crumb (data-k="cc:xx"), else the open profile in the #s= hash.
  function selectedCc() {
    let cc = "";
    const crumbs = document.querySelectorAll("#crumbs [data-k]");
    for (const el of crumbs) {
      const m = /^(?:cc|country):([a-z]{2})$/.exec(el.dataset.k || "");
      if (m) cc = m[1];
    }
    if (!cc) {
      const hm = /#s=([A-Za-z0-9_-]+)/.exec(location.hash || "");
      if (hm) {
        try {
          const j = JSON.parse(decodeURIComponent(escape(atob(hm[1].replace(/-/g, "+").replace(/_/g, "/")))));
          const om = /^country:([a-z]{2})$/.exec(j.open || "");
          if (om) cc = om[1];
        } catch (e) { /* the hash is not a profile link */ }
      }
    }
    if (!cc || cc === "us" || cc === "ca") return "";
    if (idx && !idx.c[cc]) return "";
    return cc;
  }

  // The country covering the view: an admin-1 box has to contain the center, so a neighbour that
  // only clips the edge (Mexico, Greenland, Cuba on a US view) does not qualify. When several
  // countries contain the center, the one overlapping more of the viewport covers most of it.
  function coverCc() {
    const c = map.getCenter(), lat = c.lat, lon = c.lng, v = map.getBounds();
    const ov = (b) => Math.max(0, Math.min(b[2], v.getEast()) - Math.max(b[0], v.getWest())) * Math.max(0, Math.min(b[3], v.getNorth()) - Math.max(b[1], v.getSouth()));
    let best = "", bestS = -1;
    for (const [cc, country] of Object.entries(idx.c)) {
      if (!REGIONS.includes(country.r) || !country.a1) continue;
      const boxes = narrow(country);
      if (!boxes.some((b) => lon >= b[0] && lon <= b[2] && lat >= b[1] && lat <= b[3])) continue;
      const s = boxes.reduce((n, b) => n + ov(b), 0);
      if (s > bestS) { best = cc; bestS = s; }
    }
    return best;
  }

  function addAdm2(c, v, out) {
    if (c.a2) out.push([c.a2, 2]);
    else if (c.a2p) for (const u of c.u1 ?? []) if (c.a2p[u[0]] && u[2][2] - u[2][0] < 180 && hit(u[2], v)) out.push([c.a2p[u[0]], 2]);
  }
  // No crumb and no profile: the smallest admin-1 box under the centre.
  // A centre over the US or Canada does not fall back to a country the view merely overlaps.
  function viewportCc(cs) {
    const c = map.getCenter();
    let best = "", bestA = Infinity;
    for (const [cc, country] of cs) {
      for (const b of narrow(country)) {
        if (c.lng < b[0] || c.lng > b[2] || c.lat < b[1] || c.lat > b[3]) continue;
        const a = (b[2] - b[0]) * (b[3] - b[1]);
        if (a < bestA) { best = cc; bestA = a; }
      }
    }
    if (!best && US_CA.some((b) => inBox(b, c.lng, c.lat))) return "";
    return best || (cs[0] ? cs[0][0] : "");
  }
  // Settled means the zoom Leaflet is resting on. A flyTo reports the in-between
  // zoom from getZoom, and a CSS zoom keeps _animatingZoom set until zoomend.
  function zoomSettled() {
    if (map._animatingZoom) return false;
    if (map._panAnim && map._panAnim._inProgress) return false;
    return map.getZoom() >= ZVIS;
  }
  // [w, s, e, n] boxes that hold only US or Canadian land (plus sea), kept clear of every
  // covered country: Mexico (north edge 32.72), the Bahamas, Cuba, Greenland, Saint Pierre and
  // Miquelon, Russia's Diomede/Chukotka. A centre in one of these cannot pick a wadm country,
  // so the index is not needed there. Zoom 6 views of Kansas reach south of 32.8; the centre still does not.
  const US_CA = [
    [-125, 32.8, -67, 49.6],   // lower 48 north of the Mexican border
    [-168.5, 49, -74, 84],     // Canada west of Baffin Bay, Alaska
    [-74, 41, -59, 59],        // Quebec, Labrador, the Maritimes, New England
    [-88, 24.4, -80, 32.8],    // Florida (Keys at 24.5; Cuba 23.2, Bahamas east of -79.3)
    [-96.5, 26, -88, 32.8],    // Gulf coast east of the Rio Grande mouth
    [-161, 18.5, -154, 22.5],  // Hawaii
  ];
  const inBox = (b, lon, lat) => lon >= b[0] && lon <= b[2] && lat >= b[1] && lat <= b[3];
  function needIndex() {
    if (selectedCc()) return true;
    const c = map.getCenter();
    return !US_CA.some((b) => inBox(b, c.lng, c.lat));
  }
  function want() {
    const z = map.getZoom(), v = map.getBounds(), out = [];
    if (!idx) return out;
    if (z < ZVIS) {
      const cc = selectedCc() || matchFit();
      const c = cc && idx.c[cc];
      if (c && c.a1) out.push([c.a1, 1]);
      return out;
    }
    if (z < Z2) {
      const cc = selectedCc() || coverCc();
      const c = cc && idx.c[cc];
      if (c && c.a1) out.push([c.a1, 1]);
      return out;
    }
    const ov = (b) => Math.max(0, Math.min(b[2], v.getEast()) - Math.max(b[0], v.getWest())) * Math.max(0, Math.min(b[3], v.getNorth()) - Math.max(b[1], v.getSouth()));
    const score = (c) => narrow(c).reduce((s, b) => s + ov(b), 0);
    const cs = Object.entries(idx.c).filter(([, c]) => REGIONS.includes(c.r)).map(([cc, c]) => [cc, c, score(c)]).filter((x) => x[2] > 0).sort((a, b) => b[2] - a[2]).slice(0, MAX1);
    const one = selectedCc() || viewportCc(cs);
    const row = cs.find(([cc]) => cc === one);
    if (row && row[1].a1) out.push([row[1].a1, 1]);
    if (row) addAdm2(row[1], v, out);
    return out;
  }
  async function draw() {
    const t = ++busy, w = want(), keep = new Set(w.map((x) => x[0]));
    for (const [p, l] of shown) if (!keep.has(p)) { map.removeLayer(l); shown.delete(p); }
    const need = w.filter(([p]) => !shown.has(p));
    await Promise.all(need.map(async ([p, lv]) => {
      const fc = await get(p);
      if (t !== busy || !fc || shown.has(p)) return;
      const l = L.geoJSON(fc, { interactive: false, renderer: rend, style: { color: lv === 1 ? "#333" : "#666", weight: lv === 1 ? 1.4 : 0.6, opacity: lv === 1 ? 0.8 : 0.7, fill: false } });
      l.addTo(map); shown.set(p, l);
      if (!attr && map.attributionControl) { attr = 1; map.attributionControl.addAttribution(ATTR); }
    }));
  }
  let tm = 0, loadTm = 0;
  const sched = () => { clearTimeout(tm); tm = setTimeout(draw, 120); };
  // Each move restarts the wait, so a fitBounds or a flyTo that is still
  // crossing lower zooms does not fetch. The request runs only after the
  // zoom has stayed at 4 or above.
  function pokeWaiters() {
    const ws = indexWaiters.splice(0, indexWaiters.length);
    for (const fn of ws) fn();
  }
  // null until the index is known. true only for a country with an admin-1 pack in a wadm region.
  function covers(cc) {
    if (indexState === 2) return false;
    if (!idx) return null;
    if (!cc || cc === "us" || cc === "ca") return false;
    const c = idx.c[cc];
    return !!(c && REGIONS.includes(c.r) && c.a1);
  }
  // fn runs once the index has loaded or the load has failed. A caller that
  // arrives after that is deferred so it cannot re-enter the function that asked.
  function whenReady(fn) {
    if (idx || indexState === 2) { setTimeout(fn, 0); return; }
    if (indexWaiters.indexOf(fn) < 0) indexWaiters.push(fn);
    if (zoomSettled() && needIndex()) considerIndex();
  }
  function considerIndex() {
    clearTimeout(loadTm);
    if (idx) return;
    loadTm = setTimeout(() => {
      if (idx || !zoomSettled() || !needIndex()) return;
      get(POINTER).then((c) => {
        if (!zoomSettled() || !needIndex()) return { skip: 1 };
        if (!c) return { fail: 1 };
        return get(c.index).then((d) => (d ? { d } : { fail: 1 }));
      }).then((res) => {
        if (!res || res.skip || !zoomSettled() || !needIndex()) return;
        if (res.d && !idx) { idx = res.d; indexState = 1; sched(); pokeWaiters(); }
        else if (!idx && res.fail) { indexState = 2; pokeWaiters(); }
      });
    }, 120);
  }
  function start() {
    map = window.__map;
    if (!map || !window.L) return void setTimeout(start, 500);
    rend = L.canvas({ padding: 0.3 });
    if (!map.fitBounds.__wadm) {
      const orig = map.fitBounds;
      const wrapped = function (b, opts) { fitBox = boxOf(b); fromFit = 1; return orig.call(this, b, opts); };
      wrapped.__wadm = 1;
      map.fitBounds = wrapped;
      map.on("movestart", () => { if (!fromFit) fitBox = null; });
      map.on("moveend", () => { fromFit = 0; });
    }
    map.on("move zoom moveend zoomend", () => { considerIndex(); sched(); });
    const canvas = () => {
      let n = 0;
      for (const l of shown.values()) n += l.getLayers ? l.getLayers().length : 0;
      const el = rend && rend._container;
      return { n, tag: el ? el.tagName : "", paths: document.querySelectorAll(".leaflet-overlay-pane path").length };
    };
    window.__wadm = { shown: () => [...shown.keys()], regions: REGIONS, canvas };
    window.__wadm.covers = covers;
    window.__wadm.whenReady = whenReady;
    if (zoomSettled()) considerIndex();
  }
  start();
})();
