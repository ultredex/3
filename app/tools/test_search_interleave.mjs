// Two searches that re-enter each other must keep their own loose-match
// decision. dex160 stored that decision on udxSawRaw, one flag for every call.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const app = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../public/app.js"), "utf8");
assert.equal(app.includes("udxSawRaw"), false, "udxSawRaw is still a shared flag");

const start = app.indexOf("var Ol=");
const woAt = app.indexOf("function Wo(");
let depth = 0;
let end = 0;
for (let k = app.indexOf("{", woAt); k < app.length; k++) {
  if (app[k] === "{") depth++;
  else if (app[k] === "}") {
    depth--;
    if (depth === 0) {
      end = k + 1;
      break;
    }
  }
}
const api = new Function(app.slice(start, end) + "\nreturn {bt};")();

function names(rows) {
  return rows.map((row) => row.item.n);
}

// A raw hit on the outer query must stay a raw hit after an inner search
// that would have cleared the old shared flag.
let phase = 0;
let inner = null;
const keep = [
  { n: "Fort Worth Airlines" },
  {
    get n() {
      if (phase === 0) {
        phase = 1;
        inner = names(api.bt([{ n: "Zzqqxx" }, { n: "Port Worth" }], "zzzz", (row) => row.n));
      }
      return "Nope Extra";
    },
  },
  { n: "Port Worth" },
];
const kept = names(api.bt(keep, "fort worth", (row) => row.n));
assert.deepEqual(inner, []);
assert.deepEqual(kept, ["Fort Worth Airlines"]);

// A fold-only phrase hit must still keep its loose row after an inner search
// that itself has a raw hit.
phase = 0;
inner = null;
const loose = [
  { n: "Mt Hood Community College" },
  {
    get n() {
      if (phase === 0) {
        phase = 1;
        inner = names(api.bt([{ n: "Starbucks" }], "starbucks", (row) => row.n));
      }
      return "Nope Extra";
    },
  },
  { n: "Mound Hood" },
];
const loosed = names(api.bt(loose, "mount hood", (row) => row.n));
assert.deepEqual(inner, ["Starbucks"]);
assert.deepEqual(loosed, ["Mt Hood Community College", "Mound Hood"]);

// The abbreviation and the expanded spelling share that same loose list.
const hood = [
  { n: "Mt Hood Community College" },
  { n: "Mound Hood" },
  { n: "Fort Worth Airlines" },
];
assert.deepEqual(
  names(api.bt(hood, "mt hood", (row) => row.n)),
  names(api.bt(hood, "mount hood", (row) => row.n)),
);

console.log("interleaved searches stay independent");
