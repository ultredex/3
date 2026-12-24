// dex173: two or more St/Mt/Ft abbreviations, in any order, match the spelled-out query.
// A lengthening prefix must not keep a pool whose folded form diverged.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const app = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../public/app.js"), "utf8");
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
const api = new Function(app.slice(start, end) + "\nreturn {Wo, udxCanon, I, udxMulti};")();

function canon(q) {
  return api.udxCanon(api.I(q));
}
function names(rows) {
  return rows.map((row) => row.item.n);
}
function type(items, q) {
  let rows = [];
  for (let i = 1; i <= q.length; i++) rows = api.Wo(items, q.slice(0, i), (row) => row.n);
  return names(rows);
}

assert.equal(canon("mt"), "mt");
assert.equal(canon("st"), "st");
assert.equal(canon("mt state"), "mt state");
assert.equal(canon("mt 1"), "mt 1");
assert.equal(canon("mount st"), "mount st");
assert.equal(canon("mt hood"), canon("mount hood"));
assert.equal(canon("st louis"), canon("saint louis"));
assert.equal(canon("ft worth"), canon("fort worth"));
assert.equal(canon("mt st mary's"), canon("mount saint mary's"));
assert.equal(canon("mount st mary's"), canon("mount saint mary's"));
assert.equal(canon("mt saint mary's"), canon("mount saint mary's"));
assert.equal(canon("st mt"), canon("saint mount"));
assert.equal(canon("mt st"), canon("mount saint"));
assert.equal(canon("st mary mt"), canon("saint mary mount"));
assert.equal(canon("ft st joseph"), canon("fort saint joseph"));
assert.equal(canon("mt st ft"), canon("mount saint fort"));
assert.equal(api.udxMulti(api.I("mt hood")), false);
assert.equal(api.udxMulti(api.I("mt st")), true);

const items = [
  { n: "Mount Saint Mary's University" },
  { n: "Mount St. Mary's University" },
  { n: "Mount Saint Mary College" },
  { n: "Mount St. Joseph University" },
  { n: "University of Mount Saint Vincent" },
  { n: "Mt Hood Community College" },
  { n: "Mound Hood" },
  { n: "Fort Worth Airlines" },
  { n: "St. Louis city" },
  { n: "Saint Louis University" },
  { n: "MT State Senate District 1" },
  { n: "Mount Joy borough" },
  { n: "Starbucks" },
  { n: "Chicago city" },
];

function same(typed, spelled) {
  const list = items.map((row) => ({ n: row.n }));
  assert.deepEqual(type(list, typed), names(api.Wo(list, spelled, (row) => row.n)), typed);
}

same("mt st mary's", "mount saint mary's");
same("mount st mary's", "mount saint mary's");
same("mt saint mary's", "mount saint mary's");
same("mt. st. mary's", "mount saint mary's");
same("mt st joseph", "mount saint joseph");
same("mount st joseph", "mount saint joseph");
same("mt saint joseph", "mount saint joseph");
same("st mt mary", "saint mount mary");
same("st mary mt", "saint mary mount");
same("st mt", "saint mount");
same("ft st", "fort saint");
same("mt st ft", "mount saint fort");

function fresh(q) {
  const list = items.map((row) => ({ n: row.n }));
  return type(list, q);
}
const mtSt = fresh("mt st");
const mountSt = fresh("mount st");
assert.deepEqual(mountSt, mtSt, "mount st matches mt st");
assert.ok(mtSt.includes("MT State Senate District 1"), "mt st keeps the Montana prefix");
assert.ok(mtSt.includes("Mount Saint Mary College"), "mt st includes the Mount Saint reading");
assert.ok(mtSt.includes("Mount St. Joseph University"));
assert.ok(mtSt.includes("Mount Saint Mary's University"));
const spelled = fresh("mount saint");
for (const name of spelled) assert.ok(mtSt.includes(name), name);
assert.ok(mtSt.length > spelled.length, "the Montana rows are added on top of Mount Saint");

const single = items.map((row) => ({ n: row.n }));
assert.deepEqual(type(single, "mt hood"), names(api.Wo(single, "mount hood", (row) => row.n)));
assert.deepEqual(type(single, "st louis"), names(api.Wo(single, "saint louis", (row) => row.n)));
assert.deepEqual(type(single, "ft worth"), names(api.Wo(single, "fort worth", (row) => row.n)));
const lone = type(single, "mt");
assert.ok(lone.includes("Mt Hood Community College"));
assert.ok(lone.includes("MT State Senate District 1"));
assert.equal(lone.includes("Mount Joy borough"), false);
assert.deepEqual(type(single, "chi"), ["Chicago city"]);
assert.ok(type(single, "sta").includes("Starbucks"));
assert.equal(canon("chi"), "chi");
assert.equal(canon("sta"), "sta");

// Live order: the first 150 rows of "mt st" are dex172's list, then the
// Mount Saint rows. "mount st" is that same list, top, and ghost.
import { execSync } from "node:child_process";
import { injectFind, openPage, startServer } from "./udx_page.mjs";

function withIds(src) {
  const out = injectFind(src, { ids: true });
  assert.match(out, /window\.__udxFind=function\(q\)/);
  assert.match(out, /ids:rows\.map\(r=>r\.i\)/);
  return out;
}
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../..");
function gitFile(rev, path) {
  return execSync(`git show ${rev}:${path}`, { cwd: root });
}
async function listed(overlays, queries) {
  const server = await startServer({ overlays });
  const page = await openPage(server.port);
  try {
    const out = {};
    for (const q of queries) out[q] = await page.evaluate(`__udxFind(${JSON.stringify(q)})`);
    return out;
  } finally {
    await page.close();
    await server.close();
  }
}
const curHtml = readFileSync(join(here, "../public/index.html"), "utf8");
const curJs = withIds(readFileSync(join(here, "../public/app.js"), "utf8"));
const curScript = curHtml.match(/src="(\/app\.dex300\.[^"]+)"/)[1];
const now = await listed({ "/": curHtml, "/index.html": curHtml, [curScript]: curJs }, ["mt st", "mount st"]);
const oldHtml = gitFile("80ed1ab", "app/public/index.html").toString("utf8");
const oldJs = withIds(gitFile("80ed1ab", "app/public/app.js").toString("utf8"));
const oldScript = oldHtml.match(/src="(\/app\.dex172\.[^"]+)"/)[1];
const then = await listed({ "/": oldHtml, "/index.html": oldHtml, [oldScript]: oldJs }, ["mt st"]);
const mt = now["mt st"];
const mount = now["mount st"];
assert.equal(mt.n, then["mt st"].n + 4);
assert.equal(mt.top, "MT State Senate District 1");
assert.equal(mt.ghost, "MT State Senate District 1");
assert.equal(mount.top, mt.top);
assert.equal(mount.ghost, mt.ghost);
assert.deepEqual(mount.ids, mt.ids);
assert.equal(then["mt st"].n, 150);
assert.deepEqual(mt.ids.slice(0, 150), then["mt st"].ids);

console.log("double abbreviations match the spelled-out query");
