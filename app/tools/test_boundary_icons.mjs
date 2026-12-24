// dex179: the six boundary-menu icons are the Ultrevote artwork, byte for
// byte. Senate and State House keep a filled S and H; the button stroke
// must not paint those letters.
//
// Sources (sha256 is of the SVG markup stored in app.js, UTF-8):
//   ge0r9b/v3 live worker, https://v3.ge0r9b.workers.dev/v2/ui.js
//   page build 202611191529. GitHub could not read ge0r9b/v3 (404).
//   postal  = MAIL_BOX wrapped by solidSvg
//   towns   = TOWNHALL wrapped by solidSvg
//   schools, ushouse, senate, statehouse = ICO[k] wrapped by icon()
//   Same strings landed in this repo at b7cb8f3670ddf1648e58a43d8cbc759009a11bc4
//   and were not edited after that.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const root = join(dirname(fileURLToPath(import.meta.url)), "../public");
const app = readFileSync(join(root, "app.js"), "utf8");
const css = readFileSync(join(root, "app.css"), "utf8");

const expect = {
  postal: {
    bytes: 682,
    sha256: "1317e6014865357c7e5880f25ef889ae05180bff383b4dc4e68cf92c38ea1b0f",
  },
  towns: {
    bytes: 7142,
    sha256: "c6a82112f5623e9b7d9620ed44ca332ed2e13a22c15a2f36e58ceef757a7e70e",
  },
  schools: {
    bytes: 5304,
    sha256: "10d47f094a5eac2b670f10868b6d45458faabce8a0aa71b0f782dedee692c23d",
  },
  ushouse: {
    bytes: 160,
    sha256: "54b466f620add8e7a32371c5aa5139899db1f4cc444dbdec35a88f9a83aaf7e8",
  },
  senate: {
    bytes: 327,
    sha256: "27076a7696b0ee3932eb1d9846d79373f5c6e62391286ea977cfb6156974ef30",
  },
  statehouse: {
    bytes: 327,
    sha256: "dc101f90843aa41f7453f121f0621cd3239d9478130817ac940fe9cd2adf203d",
  },
};

const order = ["postal", "ushouse", "senate", "statehouse", "schools", "towns"];
const start = app.indexOf("var ji={");
assert.ok(start > 0, "boundary icon table missing");
// v3b row-reverse DOM order. Left to right is Postal, Municipal, School district, State House, State Senate, US House.
const menu = app.indexOf('["ushouse","senate","statehouse","schools","towns","postal"]');
assert.ok(menu > start, "boundary menu order missing");
assert.ok(app.includes('["postal","towns","schools","statehouse","senate","ushouse"]'), "v3b boundKeys order missing");

const svgOf = {};
for (const k of order) {
  const key = k + ':"';
  const at = app.indexOf(key, start);
  assert.ok(at > 0, k + " missing");
  let j = at + key.length;
  let svg = "";
  while (j < app.length) {
    if (app[j] === "\\") { svg += app[j + 1]; j += 2; continue; }
    if (app[j] === '"') break;
    svg += app[j];
    j++;
  }
  svgOf[k] = svg;
  const sha = createHash("sha256").update(svg).digest("hex");
  assert.equal(Buffer.byteLength(svg), expect[k].bytes, k + " size");
  assert.equal(sha, expect[k].sha256, k + " sha256");
  assert.match(svg, /^<svg viewBox="0 0 24 24"/, k + " viewBox");
  assert.ok(svg.endsWith("</svg>"), k + " closed");
  assert.ok(Buffer.byteLength(svg) < 50 * 1024, k + " over 50 KB");
}

assert.match(svgOf.senate, /<text x="12" y="23\.6"[^>]*>S<\/text>/);
assert.match(svgOf.statehouse, /<text x="12" y="23\.6"[^>]*>H<\/text>/);
assert.match(
  css,
  /body\.d096 #rail \.rbtn svg text,body\.d096 \.xrow \.lbtn svg text,body\.d096 #bLyr svg text\{fill:#000;stroke:none!important\}/,
);
assert.match(
  css,
  /body\.d096 #bLyr\.on svg text,body\.d096 #bLyr\.on svg text\{fill:#fff!important;stroke:none!important\}/,
);

console.log("dex179 boundary icons match the Ultrevote bytes");
