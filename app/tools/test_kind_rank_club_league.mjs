// dex208: club and league were missing from KIND_RANK, so a tied search hit
// fell back to 20 and sorted after census places. They now rank with company
// (5), above institutions, nonprofits, and places, and still below a county.
// Hits are ordered by match score, then the same keys as Rc() in app.js
// (kind, historic, np, name). The before map is that object with club and
// league removed, which is the old fallback.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const here = dirname(fileURLToPath(import.meta.url));
const app = readFileSync(join(here, "../public/app.js"), "utf8");
const src = readFileSync(join(here, "../src/web/main.ts"), "utf8");
const franchises = JSON.parse(readFileSync(join(here, "../../data/pro-sports/franchises.json"), "utf8"));

const bundle = app.match(/rr=(\{nation:0[^}]+\})/)[1];
assert.match(bundle, /club:5/);
assert.match(bundle, /league:5/);
assert.match(app, /\(rr\[t\.k\]\?\?20\)-\(rr\[e\.k\]\?\?20\)/);
const shipped = Function(`return ${bundle}`)();
const sourceBody = src.match(/const KIND_RANK[^=]*= \{([^}]+)\}/)[1];
const source = Function(`return {${sourceBody}}`)();
assert.equal(shipped.club, source.club);
assert.equal(shipped.league, source.league);
assert.equal(shipped.company, 5);
assert.equal(shipped.club, shipped.company);
assert.equal(shipped.league, shipped.company);
assert.equal(shipped.institution, 6);
assert.ok(shipped.club < shipped.municipality);
assert.ok(shipped.club < shipped.school_unified);
assert.ok(shipped.club > shipped.county);

const beforeMap = { ...shipped };
delete beforeMap.club;
delete beforeMap.league;

// udx046 search/dex.cd72a872.json rows whose names start with Philadelphia or National.
const dex = [
  ["wikidata:Q6970246", "National Air Transport", "company", 0, "historic"],
  ["wikidata:Q1970469", "National Airlines", "company", 1, "historic"],
  ["wikidata:Q3040537", "National Airlines", "company", 1, "historic"],
  ["wikidata:Q899774", "National Airlines", "company", 1, ""],
  ["wikidata:Q6970347", "National American University-Rapid City", "company", 1, ""],
  ["ipeds:165635", "National Aviation Academy of New England", "company", 1, ""],
  ["wikidata:Q6970848", "National Aviation Academy of Tampa Bay", "company", 1, ""],
  ["ipeds:204334", "National Beauty College", "company", 1, ""],
  ["ipeds:455868", "National Career College", "company", 1, ""],
  ["ipeds:371964", "National Career Education", "company", 1, ""],
  ["ipeds:457767", "National Career Institute", "company", 1, ""],
  ["wikidata:Q6971495", "National CineMedia", "company", 0, ""],
  ["ipeds:131830", "National Conservatory of Dramatic Arts", "nonprofit", 1, ""],
  ["wikidata:Q23016381", "National Florida Airlines", "company", 0, ""],
  ["wikidata:Q1465461", "National Grid plc", "company", 0, ""],
  ["wikidata:Q6973391", "National Holistic Institute", "company", 1, ""],
  ["ipeds:496618", "National Institute for Medical Assistant Advancement (NIMAA)", "nonprofit", 1, ""],
  ["wikidata:Q6974219", "National Louis University", "nonprofit", 1, ""],
  ["wikidata:Q14681302", "National Park College", "nonprofit", 1, ""],
  ["wikidata:Q6974761", "National Parks Airways", "company", 1, "historic"],
  ["ipeds:488280", "National Personal Training Institute", "company", 1, ""],
  ["ipeds:490018", "National Personal Training Institute-Tampa", "company", 1, ""],
  ["ipeds:447759", "National Polytechnic College", "company", 1, ""],
  ["wikidata:Q6975043", "National Presto Industries", "company", 0, ""],
  ["wikidata:Q17145638", "National Rural Utilities Cooperative Finance Corporation", "company", 0, ""],
  ["wikidata:Q1568237", "National University", "nonprofit", 1, ""],
  ["wikidata:Q6979247", "National University of Health Sciences", "nonprofit", 1, ""],
  ["wikidata:Q6971607", "National University of Natural Medicine", "nonprofit", 1, ""],
  ["school:4218990", "Philadelphia City School District", "school_unified", 0, ""],
  ["wikidata:Q3378846", "Philadelphia College of Osteopathic Medicine", "nonprofit", 1, ""],
  ["county:42101", "Philadelphia County", "county", 0, ""],
  ["ipeds:483823", "Philadelphia Technician Training", "nonprofit", 1, ""],
  ["muni:place:4260000", "Philadelphia city", "municipality", 0, "government"],
].map(([i, n, k, np, x]) => ({ i, n, k, np, x }));

const club = franchises.clubs.find((row) => row.name === "Philadelphia Eagles" && row.code === "NFL");
const league = franchises.leagues.find((row) => row.name === "National Football League" && row.code === "NFL");
assert.ok(club && club.qid);
assert.ok(league && league.qid);
const eagles = { i: "wikidata:" + club.qid, n: club.name, k: "club", np: 0, x: "" };
const nfl = { i: "wikidata:" + league.qid, n: league.name, k: "league", np: 0, x: "" };

function norm(value) {
  return value.trim().toLowerCase().replace(/\./g, "").replace(/\s+/g, " ");
}
function matchScore(name, query) {
  const n = norm(name);
  const q = norm(query);
  if (!q) return null;
  if (n === q) return 0;
  if (n.startsWith(q)) return 2;
  const words = n.split(/[^a-z0-9]+/).filter(Boolean);
  const tokens = q.split(/[^a-z0-9]+/).filter(Boolean);
  if (tokens.length === 1 && words.some((word) => word.startsWith(tokens[0]))) return 3;
  return null;
}
function search(map, query, rows) {
  const hits = [];
  for (const row of rows) {
    const score = matchScore(row.n, query);
    if (score == null) continue;
    hits.push({ row, score });
  }
  hits.sort((a, b) =>
    a.score - b.score
    || (map[a.row.k] ?? 20) - (map[b.row.k] ?? 20)
    || +(a.row.x === "historic") - +(b.row.x === "historic")
    || b.row.np - a.row.np
    || a.row.n.localeCompare(b.row.n));
  return hits.map((hit) => hit.row);
}
function rankOf(rows, id) {
  const at = rows.findIndex((row) => row.i === id);
  assert.ok(at >= 0, id);
  return at + 1;
}

const phila = dex.filter((row) => row.n.startsWith("Philadelphia")).concat(eagles);
const national = dex.filter((row) => row.n.startsWith("National")).concat(nfl);

const eaglesBefore = search(beforeMap, "Philadelphia", phila);
const eaglesAfter = search(shipped, "Philadelphia", phila);
const eaglesExactBefore = search(beforeMap, "Philadelphia Eagles", phila);
const eaglesExactAfter = search(shipped, "Philadelphia Eagles", phila);
assert.deepEqual(eaglesExactBefore.map((row) => row.n), ["Philadelphia Eagles"]);
assert.deepEqual(eaglesExactAfter.map((row) => row.n), ["Philadelphia Eagles"]);
assert.equal(rankOf(eaglesBefore, eagles.i), 6);
assert.equal(rankOf(eaglesAfter, eagles.i), 2);
assert.equal(rankOf(eaglesAfter, "county:42101"), 1);
for (const id of ["wikidata:Q3378846", "ipeds:483823", "muni:place:4260000", "school:4218990"]) {
  assert.ok(rankOf(eaglesBefore, eagles.i) > rankOf(eaglesBefore, id), id);
  assert.ok(rankOf(eaglesAfter, eagles.i) < rankOf(eaglesAfter, id), id);
}

const nflBefore = search(beforeMap, "national", national);
const nflAfter = search(shipped, "national", national);
const nflExactBefore = search(beforeMap, "National Football League", national);
const nflExactAfter = search(shipped, "National Football League", national);
assert.deepEqual(nflExactBefore.map((row) => row.n), ["National Football League"]);
assert.deepEqual(nflExactAfter.map((row) => row.n), ["National Football League"]);
assert.equal(rankOf(nflBefore, nfl.i), nflBefore.length);
assert.equal(nflBefore.length, 29);
assert.equal(rankOf(nflAfter, nfl.i), 15);
for (const row of national.filter((item) => item.k === "nonprofit")) {
  assert.ok(rankOf(nflBefore, nfl.i) > rankOf(nflBefore, row.i), row.n);
  assert.ok(rankOf(nflAfter, nfl.i) < rankOf(nflAfter, row.i), row.n);
}
assert.ok(rankOf(nflAfter, nfl.i) < rankOf(nflAfter, "wikidata:Q1465461"));

function line(rows, id) {
  return rows.map((row, index) => `${index + 1} ${row.k} ${row.n}${row.i === id ? "  <--" : ""}`).join("\n  ");
}
console.log(`Philadelphia Eagles (${eagles.i})`);
console.log(`  exact "Philadelphia Eagles": before 1/1, after 1/1`);
console.log(`  prefix "Philadelphia": before ${rankOf(eaglesBefore, eagles.i)}/${eaglesBefore.length}, after ${rankOf(eaglesAfter, eagles.i)}/${eaglesAfter.length}`);
console.log("  before:\n  " + line(eaglesBefore, eagles.i));
console.log("  after:\n  " + line(eaglesAfter, eagles.i));
console.log(`National Football League (${nfl.i})`);
console.log(`  exact "National Football League": before 1/1, after 1/1`);
console.log(`  prefix "national": before ${rankOf(nflBefore, nfl.i)}/${nflBefore.length}, after ${rankOf(nflAfter, nfl.i)}/${nflAfter.length}`);
console.log("  after neighbors:");
const at = nflAfter.findIndex((row) => row.i === nfl.i);
for (const row of nflAfter.slice(Math.max(0, at - 2), at + 3)) {
  console.log(`  ${row.i === nfl.i ? ">" : " "} ${row.k} np=${row.np} ${row.n}`);
}
