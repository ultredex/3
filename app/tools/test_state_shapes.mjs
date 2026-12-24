// The 51 /img/shapes/{State}.svg files ze() requests. They are not in git.
// build_state_shapes.mjs writes them at deploy from ge0r9b svgOf
// (v4 ui-late.js) over uv-usstates.js, plus the DC outer ring from
// ge0r9b v2/data/dc.js. Texas path-d is the Ultrevote hash pinned in
// test_geo_dex_icons.mjs, so this is that same svgOf and not a redraw.
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { buildShapes, requestedNames } from "./build_state_shapes.mjs";

const TX_D_SHA = "c836a2cc14b153fec42e00fd251833ae8bd256f829a399c610b8ebd295d0e1c6";
const XMLNS = 'xmlns="http://www.w3.org/2000/svg"';
// 170,464 before the root xmlns, plus 35 bytes on each of the 51 files.
const TOTAL_BYTES = 172249;

const NAMES = [
  "Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado", "Connecticut",
  "Delaware", "District_of_Columbia", "Florida", "Georgia", "Hawaii", "Idaho",
  "Illinois", "Indiana", "Iowa", "Kansas", "Kentucky", "Louisiana", "Maine", "Maryland",
  "Massachusetts", "Michigan", "Minnesota", "Mississippi", "Missouri", "Montana",
  "Nebraska", "Nevada", "New_Hampshire", "New_Jersey", "New_Mexico", "New_York",
  "North_Carolina", "North_Dakota", "Ohio", "Oklahoma", "Oregon", "Pennsylvania",
  "Rhode_Island", "South_Carolina", "South_Dakota", "Tennessee", "Texas", "Utah",
  "Vermont", "Virginia", "Washington", "West_Virginia", "Wisconsin", "Wyoming",
];

const here = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(here, "../public/app.js"), "utf8");
const requested = requestedNames(app);
assert.deepEqual(requested, NAMES);
assert.equal(requested.length, 51);
assert.equal(app.includes("/img/shapes/${o}.svg") || app.includes("/img/shapes/${") , true);

const dir = mkdtempSync(join(tmpdir(), "udx-shapes-"));
try {
  const built = buildShapes(dir);
  assert.deepEqual(built.names, NAMES);
  const onDisk = readdirSync(dir).filter((n) => n.endsWith(".svg")).sort();
  assert.deepEqual(onDisk, NAMES.map((n) => n + ".svg").sort());
  assert.equal(onDisk.includes("US.svg"), false);

  const svgRe = /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 30 22" width="30" height="22"><path d="((?:M[-0-9. ]+(?:L[-0-9. ]+)+Z)+)" fill="#222" fill-rule="evenodd"\/><\/svg>$/;
  let total = 0;
  for (const name of NAMES) {
    const buf = readFileSync(join(dir, name + ".svg"));
    const svg = buf.toString("utf8");
    assert.equal(Buffer.byteLength(svg), buf.length, name);
    const open = svg.match(/^<svg\b[^>]*>/);
    assert.ok(open, name + " does not start with an <svg element");
    assert.ok(open[0].includes(XMLNS), name + " root <svg> lacks " + XMLNS);
    const m = svgRe.exec(svg);
    assert.ok(m, name + " is not the svgOf silhouette");
    const pts = m[1].split(/[MLZ]/).filter(Boolean);
    assert.ok(pts.length > 3, name);
    for (const pt of pts) {
      const [x, y] = pt.trim().split(" ");
      const nx = Number(x);
      const ny = Number(y);
      assert.ok(Number.isFinite(nx) && Number.isFinite(ny), name + " " + pt);
      assert.ok(nx >= -0.1 && nx <= 30.1 && ny >= -0.1 && ny <= 22.1, name + " " + pt);
    }
    total += buf.length;
  }
  assert.equal(total, built.total);
  assert.equal(total, TOTAL_BYTES);

  const texas = readFileSync(join(dir, "Texas.svg"), "utf8");
  const d = svgRe.exec(texas)[1];
  assert.equal(createHash("sha256").update(d).digest("hex"), TX_D_SHA);

  const dc = readFileSync(join(dir, "District_of_Columbia.svg"), "utf8");
  assert.ok(svgRe.exec(dc)[1].length > 500, "DC ring collapsed to the 4-point clip");
  console.log("51 state shapes, " + total + " bytes");
} finally {
  rmSync(dir, { recursive: true, force: true });
}

assert.throws(() => buildShapes(join(dir, "snap", "udx046", "img")), /snap\/udx046/);
assert.throws(() => buildShapes(join(dir, "gx")), /gx, px, or snap/);
assert.throws(() => buildShapes(join(dir, "px")), /gx, px, or snap/);
