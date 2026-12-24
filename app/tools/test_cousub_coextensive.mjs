// dex279: a county with one coextensive subdivision is in manifest cc.x and has
// no county pack. The towns overlay and a subdivision profile must not request
// geo/us-cousub-2024-c/<pack>/<county>.json.gz for those counties. A county
// with real subdivisions, such as Centre County 42027, still requests its pack.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const here = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(here, "../public/app.js"), "utf8");
const html = readFileSync(join(here, "../public/index.html"), "utf8");
assert.match(app, /Qo="dex300"/);
assert.match(html, /<!-- dex300 -->/);

// The 111 county-equivalents whose TIGER 2024 county subdivision is a single
// polygon coextensive with the county (Alaska census subareas included).
const COEXT = "02013 02016 02020 02060 02063 02066 02068 02070 02090 02100 02110 02130 02150 02158 02164 02170 02180 02185 02188 02195 02220 02230 02240 02275 02282 04012 05019 05089 06003 08014 08027 08031 08047 08053 08057 08079 08091 08111 11001 15005 20071 20097 20203 21077 21201 22071 24510 29510 31005 31007 31091 31113 31171 32510 36005 36047 36061 36081 36085 37045 42101 48261 48269 48271 48301 48311 48383 48385 48393 48425 48431 51013 51510 51520 51540 51550 51570 51580 51590 51610 51620 51630 51640 51650 51660 51670 51678 51680 51683 51685 51690 51700 51710 51720 51730 51735 51740 51750 51760 51770 51775 51790 51800 51810 51820 51830 51840 55078 60030 60040 72054";
const skip = COEXT.split(" ");
assert.equal(skip.length, 111);
assert.equal(skip.includes("42027"), false);
assert.equal(new Set(skip).size, 111);

const origin = process.env.UDX_ORIGIN || "https://ultredex.ultredex.workers.dev";
const manPath = html.match(/\/snap\/udx046\/manifest\.[0-9a-f]+\.json/);
assert.ok(manPath, "udx046 manifest missing");
const manifest = await (await fetch(origin + manPath[0])).json();
assert.deepEqual(manifest.cc.x.split(" ").sort(), [...skip].sort());
const pack = manifest.cc.b;

assert.match(app, /if\(e&&\(Kr\?\?\(Kr=new Set\(e\.x\.split\(" "\)\)\)\)\.has\(gc\)\)return/);
assert.match(app, /let n=e\?`\$\{e\.b\}\$\{gc\}\.json\.gz`/);
const countyPack = new Function("cc", "gc", `
  let e = cc, Kr, i = { gc }, n;
  if (e && (Kr ?? (Kr = new Set(e.x.split(" ")))).has(i.gc)) return null;
  n = e ? \`\${e.b}\${i.gc}.json.gz\` : null;
  return n;
`);
const cc = { b: pack, x: manifest.cc.x };
for (const g of skip) assert.equal(countyPack(cc, g), null, g);
assert.equal(countyPack(cc, "42027"), pack + "42027.json.gz");

const start = app.indexOf("async function kl(");
const end = app.indexOf("function bi(", start);
assert.ok(start > 0 && end > start);
const fn = app.slice(start, end);
assert.match(fn, /if\(!\(Kr\?\?\(Kr=new Set\(e\.x\.split\(" "\)\)\)\)\.has\(c\)\)/);
const requested = [];
let fell = 0;
const sandbox = { requested, cc };
vm.createContext(sandbox);
vm.runInContext(`
  var Kr;
  var $ = { cc };
  async function A(url) { requested.push(url); return { features: [{ properties: { k: "4202725624" } }] }; }
  async function Vi() { return { fallback: true }; }
  ${fn}
  this.kl = kl;
`, sandbox);
for (const g of skip) {
  requested.length = 0;
  const got = await sandbox.kl({ shape: "us-cousub-2024/" + g.slice(0, 2), key: g + "00000" });
  assert.deepEqual(requested, [], g + " requested " + requested.join(","));
  assert.equal(got.fallback, true, g);
  fell++;
}
requested.length = 0;
const centre = await sandbox.kl({ shape: "us-cousub-2024/42", key: "4202725624" });
assert.deepEqual(requested, [pack + "42027.json.gz"]);
assert.equal(centre.properties.k, "4202725624");
assert.equal(fell, 111);

console.log("dex279 cousub: 111 coextensive counties are not requested; Centre County 42027 still is");
