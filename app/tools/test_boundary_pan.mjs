// Switching a boundary calls kn(). While a profile is open, kn() must leave
// Ee set. Hs() redraws the open profile when Ee is cleared, and that redraw
// fitBounds the profile bbox. A national chain's bbox is the whole world.
// Same steps as the profile-open boundary repro: McDonald's, then a boundary.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const app = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../public/app.js"), "utf8");
const id = app.match(/Qo="(dex\d+)"/)[1];
const start = app.indexOf("function kn()");
const end = app.indexOf("function ld()", start);
assert.ok(start > 0 && end > start, "kn() missing");
const src = app.slice(start, end);
assert.equal(src, 'function kn(){bs(),x&&(i.open||(Ee=""),ts="",Hs())}');
assert.equal(app.split("function kn()").length - 1, 1);

function run({ open, map, drawn = "geo:42" }) {
  return new Function("openFlag", "mapOn", "drawn", `
    let Ee = drawn, ts = "layer", x = mapOn;
    const i = { open: openFlag };
    const seen = [];
    function bs(){ seen.push("bs"); }
    function Hs(){ seen.push("Hs:" + Ee); }
    ${src}
    kn();
    return { Ee, ts, seen };
  `)(open, map, drawn);
}

const open = run({ open: "wikidata:Q38076", map: {} });
assert.deepEqual(open.seen, ["bs", "Hs:geo:42"]);
assert.equal(open.Ee, "geo:42");
assert.equal(open.ts, "");

const closed = run({ open: "", map: {} });
assert.deepEqual(closed.seen, ["bs", "Hs:"]);
assert.equal(closed.Ee, "");
assert.equal(closed.ts, "");

const nomap = run({ open: "wikidata:Q38076", map: null });
assert.deepEqual(nomap.seen, ["bs"]);
assert.equal(nomap.Ee, "geo:42");
assert.equal(nomap.ts, "layer");

console.log(`${id}: boundary switch keeps Ee while a profile is open`);
