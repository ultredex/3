// dex279: boundary menu policy matches v3b. "counties" stays the national
// county heat. Municipal is the towns button, and its map is state, county, town.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import vm from "node:vm";

const app = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../public/app.js"), "utf8");
assert.match(app, /Qo="dex300"/);
assert.match(app, /postal:"Postal",towns:"Municipal",schools:"School district",statehouse:"State House",senate:"State Senate",ushouse:"US House"/);
assert.equal(app.includes('postal:"Postal code"'), false);

const policyEnd = app.indexOf("/* Shared behavior for the chart");
assert.ok(policyEnd > 0, "v3b round-menu did not follow the policy");
const sandbox = { window: {}, module: {}, document: { body: { appendChild() {}, classList: { contains() { return false; } } }, createElement: () => ({ style: {}, setAttribute() {}, classList: { add() {} } }), head: { appendChild() {} } } };
sandbox.window.document = sandbox.document;
sandbox.globalThis = sandbox.window;
vm.createContext(sandbox);
vm.runInContext(app.slice(0, policyEnd), sandbox);
const P = sandbox.window.__boundaryMenuPolicy;
assert.ok(P, "boundary menu policy missing");
const same = (a, b) => assert.equal(JSON.stringify(a), JSON.stringify(b));
same(P.keys("other", { postalAllowed: true }), ["postal", "towns", "schools", "statehouse", "senate", "ushouse"]);
same(P.keys("statehouse"), ["statehouse", "towns", "schools"]);
same(P.keys("statesenate"), ["senate", "towns", "schools"]);
assert.equal(String(P.home("other")), "towns");
same(P.municipalNest({}), ["county", "township", "ward"]);
assert.equal(String(P.label("towns")), "Municipal");
// v3b snap: counties is the national county heat, not the Municipal overlay.
assert.equal(P.snap("other", "counties"), "counties");
assert.equal(P.snap("other", "counties", { postalAllowed: true }), "counties");
assert.equal(P.snap("other", "counties", { postalAllowed: false }), "counties");
assert.equal(P.snap("other", "towns"), "towns");
assert.equal(P.snap("other", "postal", { postalAllowed: true }), "postal");
assert.equal(P.snap("other", "postal", { postalAllowed: false }), "towns");
assert.equal(P.snap("other", "schools"), "schools");
assert.equal(P.snap("statehouse", "counties"), "statehouse");
assert.equal(P.snap("statesenate", "counties"), "senate");
assert.equal(P.snap("statehouse", "towns"), "towns");
assert.equal(P.snap("statesenate", "schools"), "schools");
assert.equal(P.snap("statehouse", "precincts"), "statehouse");
assert.equal(P.snap("statesenate", ""), "senate");
assert.equal(app.includes('if (cur === "counties") cur = "towns"'), false);
assert.match(app, /"counties" is the national county heat/);
assert.match(app, /window\.__muniLevels=\["state","county","town"\]/);
assert.match(app, /\["ushouse","senate","statehouse","schools","towns","postal"\]/);
assert.match(app, /if\(lt==="counties"\)lt="towns"/);
assert.equal(app.includes(".snap("), false);
console.log("dex279 boundary policy: counties stays the national heat; Municipal is towns; map levels are state, county, town");
