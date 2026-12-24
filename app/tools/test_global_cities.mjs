// dex166: a global query (no state, no geo filter) for "chi" leads with Chicago.
// "sta" still leads with Starbucks, and the folded lists stay on their counts.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { openPage, startServer } from "./udx_page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const cities = JSON.parse(readFileSync(join(here, "../public/gcities.json"), "utf8"));
const chi = cities.rows.filter((row) => String(row[2]).toLowerCase().startsWith("chi"));
assert.equal(chi.length, 1, "Chicago is the only chi municipality above the cutoff");
assert.equal(chi[0][2], "Chicago city");
assert.equal(chi[0][0], "muni:place:1714000");
assert.equal(chi[0][1], "1714000");
assert.ok(chi[0][5] >= cities.min_km2, "Chicago is inside the percentile cut");
assert.match(cities.area_todo, /v3\/v4 population/);
assert.match(cities.area_todo, /TIGER 2024 GEOID/);
assert.equal(cities.pct, 0.99);
assert.equal(cities.n_muni, 18531);

const server = await startServer();
const page = await openPage(server.port);
try {
  const found = await page.evaluate(`({
    ch: __udxFind("ch"),
    chi: __udxFind("chi"),
    chicago: __udxFind("chicago"),
    sta: __udxFind("sta"),
    starbucks: __udxFind("starbucks"),
    mt: __udxFind("mt"),
    mtHood: __udxFind("mt hood"),
    mtDot: __udxFind("mt. hood"),
    mount: __udxFind("mount hood"),
    stLouis: __udxFind("st louis"),
    saint: __udxFind("saint louis"),
    ft: __udxFind("ft worth"),
    fort: __udxFind("fort worth"),
  })`);
  assert.notEqual(found.ch.top, "Chicago city", "a two-letter query does not take a global city");
  assert.equal(found.chi.top, "Chicago city", JSON.stringify(found.chi));
  assert.equal(found.chi.id, "muni:place:1714000");
  assert.equal(found.chi.ghost, "Chicago city");
  assert.equal(found.chicago.top, "Chicago city");
  // dex162 opens "sta" on United States (nation tier). The ghost is Starbucks.
  assert.equal(found.sta.top, "United States", JSON.stringify(found.sta));
  assert.equal(found.sta.ghost, "Starbucks");
  assert.equal(found.starbucks.top, "Starbucks");
  assert.equal(found.starbucks.ghost, "");
  assert.equal(found.mt.n, 159, "a lone mt stays 159 rows");
  assert.equal(found.mt.top, "Mt San Antonio College");
  assert.equal(found.mtHood.n, 21);
  assert.equal(found.mtDot.n, 21);
  assert.equal(found.mount.n, 21);
  assert.equal(found.stLouis.n, 8);
  assert.equal(found.saint.n, 8);
  assert.equal(found.ft.top, "Fort Worth Airlines");
  assert.equal(found.fort.top, "Fort Worth Airlines");
  assert.equal(found.ft.n, found.fort.n);
  console.log("global cities: chi -> Chicago, sta -> Starbucks");
} finally {
  await page.close();
  await server.close();
}
