// /img/shapes/{State}.svg for the 51 names ze() requests (var Er in app.js).
// The files are generated at deploy and are not committed.
//
// Renderer, copied from ge0r9b/v4 v3/app/public/v2/ui-late.js svgOf
// (blob 52e27a3b01be04317e33c682067a9919519a909f, commit
// 373c7bd6c292ea53dcbdde35a2a13fb200d4d7b5). Same function as
// v3.ge0r9b.workers.dev/v2/ui.js: 30 by 22, cosine of the mid latitude,
// one decimal, fill #222, fill-rule evenodd. Called with no star, which
// is how __stSil draws the plain silhouette.
//
// Rings for the 50 states: app/public/uv-usstates.js, the ge0r9b
// v2/data/usstates.js file (sha256 pinned in test_geo_dex_icons.mjs).
// Outer ring of each polygon, and Alaska rings.__ak = 1, same as stRings
// in that ui-late.js. The decoder is the copy already in app.js
// (decodeRing / decodeNational / uvBuild), so the rings match the bundle.
//
// District of Columbia is not in usstates.js. Its outer ring is the P
// assignment in ge0r9b/v4 v2/data/dc.js (one polygon, one ring, 452
// delta-encoded milli-degree numbers), stored in
// app/tools/state-shapes/dc-ring.json and integrated the same way uvBuild
// integrates a ring (x += dx, y += dy, divide by 1000).
//
//   node app/tools/build_state_shapes.mjs <out-dir>
//
// Writes only those 51 names. Does not write US.svg and does not remove
// a US.svg already in the output directory.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, "../public");

// W and H are the enclosing-scope constants svgOf closes over in ui-late.js.
const W = 30;
const H = 22;

function svgOf(rings, star) {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  const R = rings.map((r) => r.map(([x, y]) => [x > 0 && rings.__ak ? x - 360 : x, y]));
  R.forEach((r) => r.forEach(([x, y]) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }));
  const k = Math.cos((y0 + y1) / 2 * Math.PI / 180), w = (x1 - x0) * k || 1, h = (y1 - y0) || 1, sc = Math.min((W - 2) / w, (H - 2) / h), ox = (W - w * sc) / 2, oy = (H - h * sc) / 2;
  const P = ([x, y]) => [(ox + (x - x0) * k * sc).toFixed(1), (oy + (y1 - y) * sc).toFixed(1)];
  const d = R.filter((r) => r.length > 2).map((r) => "M" + r.map((q) => P(q).join(" ")).join("L") + "Z").join("");
  let st = "";
  if (star) {
    let [sx, sy] = star;
    if (rings.__ak && sx > 0) sx -= 360;
    const [px, py] = P([sx, sy]).map(Number);
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 1.3 : 3.1;
      pts.push((px + rr * Math.cos(a)).toFixed(1) + "," + (py + rr * Math.sin(a)).toFixed(1));
    }
    st = '<polygon points="' + pts.join(" ") + '" fill="#fff" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/><polygon points="' + pts.join(" ") + '" fill="#facc15"/>';
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '"><path d="' + d + '" fill="#222" fill-rule="evenodd"/>' + st + "</svg>";
}

export function requestedNames(appText) {
  const i = appText.indexOf("var Er={");
  if (i < 0) throw new Error("app.js has no var Er shape table");
  const j = appText.indexOf("}", i);
  if (j < 0) throw new Error("var Er is not closed");
  const names = [...appText.slice(i, j).matchAll(/([A-Za-z_]+):\[/g)].map((m) => m[1]);
  if (names.length !== 51) throw new Error("expected 51 shape names from Er, got " + names.length);
  return names;
}

function loadDecoder(appText) {
  const start = appText.indexOf("function decodeRing(pieces, arcs)");
  const end = appText.indexOf("function uvSvgOf(rings,star)");
  if (start < 0 || end < start) throw new Error("decodeRing/uvBuild not found in app.js");
  const src = appText.slice(start, end);
  const load = new Function(src + "\nreturn { uvBuild, rings: () => uvST };");
  return load();
}

function integrate(flat) {
  const ring = [];
  let x = 0;
  let y = 0;
  for (let i = 0; i < flat.length; i += 2) {
    x += flat[i];
    y += flat[i + 1];
    ring.push([x / 1000, y / 1000]);
  }
  return ring;
}

function refuse(outDir) {
  const abs = resolve(outDir);
  const parts = abs.split(sep);
  if (parts.includes("gx") || parts.includes("px") || abs.includes(`${sep}snap${sep}udx046`)) {
    throw new Error("refusing to write shapes under gx, px, or snap/udx046: " + abs);
  }
}

export function buildShapes(outDir) {
  if (!outDir) throw new Error("usage: node app/tools/build_state_shapes.mjs <out-dir>");
  refuse(outDir);
  const appText = readFileSync(join(pub, "app.js"), "utf8");
  const names = requestedNames(appText);
  const { uvBuild, rings } = loadDecoder(appText);
  uvBuild(readFileSync(join(pub, "uv-usstates.js"), "utf8"));
  const uvST = rings();
  if (!Array.isArray(uvST) || uvST.length < 50) throw new Error("uv-usstates.js did not decode to 50 states");
  const dcFlat = JSON.parse(readFileSync(join(here, "state-shapes/dc-ring.json"), "utf8"));
  if (!Array.isArray(dcFlat) || dcFlat.length !== 452 || dcFlat.length % 2 !== 0) {
    throw new Error("dc-ring.json is not the 452-number DC outer ring");
  }
  const dcRing = integrate(dcFlat);
  mkdirSync(outDir, { recursive: true });
  const files = [];
  let total = 0;
  for (const key of names) {
    let stateRings;
    if (key === "District_of_Columbia") {
      stateRings = [dcRing];
    } else {
      const st = key.replaceAll("_", " ");
      const row = uvST.find((s) => s.st === st);
      if (!row) throw new Error("no usstates ring for " + key);
      stateRings = row.polys.map((p) => p[0]);
      if (st === "Alaska") stateRings.__ak = 1;
    }
    const svg = svgOf(stateRings, null);
    if (!svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 22"') || !svg.endsWith("</svg>") || svg.includes("<polygon")) {
      throw new Error("svgOf did not return a plain silhouette for " + key);
    }
    const buf = Buffer.from(svg, "utf8");
    writeFileSync(join(outDir, key + ".svg"), buf);
    files.push({ name: key + ".svg", bytes: buf.length });
    total += buf.length;
  }
  return { names, files, total, outDir: isAbsolute(outDir) ? outDir : resolve(outDir) };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  const built = buildShapes(process.argv[2]);
  console.log(built.names.length + " svgs, " + built.total + " bytes, " + built.outDir);
}
