// The Ultrevote candidate shard stays off the boot preload and carries no election fields.
// dex279: v3.ge0r9b.workers.dev thumbs are rewritten to pinned local files.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { gzipSync } from "node:zlib";
import { localPhoto, loadPins, v3Thumbs } from "./fetch_cand_photos.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const app = join(root, "app");
const shard = JSON.parse(readFileSync(join(app, "public/candidates.json"), "utf8"));
const html = readFileSync(join(app, "public/index.html"), "utf8");
const js = readFileSync(join(app, "public/app.js"), "utf8");
const exporter = readFileSync(join(app, "tools/export_snapshot.py"), "utf8");

assert.equal(shard.candidates, 518);
assert.equal(shard.people, 517);
assert.equal(shard.rows.length, 517);
assert.equal(shard.with_thumb + shard.without_thumb, 517);
assert.equal(shard.license_recorded + shard.license_not_recorded, shard.with_thumb);
assert.equal(shard.build, "202611190732");
assert.equal(shard.retrieved, "2026-11-19");
assert.equal(shard.src, "https://v3.ge0r9b.workers.dev");

const ids = new Set();
let thumbs = 0;
let recorded = 0;
let missing = 0;
const banned = /\b(votes?|winner|results?|shares?|party|parties|cycle|outcome|percent)\b/i;
assert.equal(banned.test(JSON.stringify(shard)), false, "election language in the shard");
for (const row of shard.rows) {
  assert.equal(ids.has(row.id), false, row.id);
  ids.add(row.id);
  assert.ok(row.n && row.titles?.length && row.o?.length === row.titles.length, row.id);
  assert.equal(row.src, shard.src);
  assert.equal(row.asof, "2026-11-19");
  assert.ok(row.srcn.includes("202611190732") && row.srcn.includes("2026-11-19"), row.id);
  if (row.th) {
    thumbs++;
    assert.ok(row.th.startsWith("https://"), row.id);
    assert.ok(row.lic && row.credit && row.psrc, row.id);
    if (row.lic === "not recorded") {
      missing++;
      assert.equal(row.credit, "not recorded");
    } else recorded++;
  } else {
    assert.equal(row.th, undefined);
    assert.equal(row.st === null || typeof row.st === "string", true);
  }
}
assert.equal(thumbs, shard.with_thumb);
assert.equal(recorded, shard.license_recorded);
assert.equal(missing, shard.license_not_recorded);
assert.equal(shard.rows.filter((r) => r.id === "bioguide:O000170").length, 1);
assert.deepEqual(shard.rows.find((r) => r.id === "bioguide:O000170").titles, ["Governor", "U.S. Senator"]);
assert.equal(shard.rows.filter((r) => r.titles.includes("President") && !r.st).length, 3);

const preload = html.slice(html.indexOf("<!-- UDX-PRELOAD -->"), html.indexOf("<!-- /UDX-PRELOAD -->"));
assert.equal(preload.includes("candidates.json"), false, "shard is in the boot preload");
assert.equal(js.includes('A("/candidates.json")'), true);
assert.equal(js.includes("setTimeout(()=>{ge(),Je()},0)"), true);
assert.equal(js.includes("setTimeout(()=>{ge(),Je(),uvCands"), false);
assert.equal(js.includes("function Wc(){uvCands(),uvApply()"), true);
assert.match(exporter, /build_candidates/);

const applySrc = js.slice(js.indexOf("var uvPins="), js.indexOf("function uvCands()"));
assert.ok(applySrc.includes("function uvPh("), "photo rewrite is in app.js");
assert.match(js, /A\("\/cand-photos\.json"\)\.catch\(\(\)=>null\)/);
assert.match(js, /A\("\/img\/cand\/fallback\.json"\)\.catch\(\(\)=>null\)/);
assert.match(js, /url:uvPh\(e\.th\)/);
const box = { Pt: [{ i: "bioguide:O000170", n: "Beto", th: "kept", s: ["48"] }], gt: true, Br: {}, uvDoc: null };
vm.createContext(box);
vm.runInContext(applySrc + "\nuvApply();", box);
box.uvDoc = shard;
box.gt = true;
vm.runInContext("uvApply();", box);
assert.equal(box.Pt.find((r) => r.i === "bioguide:O000170").th, "kept", "an existing thumbnail stays");
assert.equal(box.Pt.filter((r) => r.i === "bioguide:O000170").length, 1);
assert.equal(box.Pt.length, 517);
assert.equal(box.Pt.find((r) => r.id === undefined && r.i === "cand:uv-biden-joe").r, "President");
assert.equal(box.Pt.find((r) => r.i === "cand:uv-biden-joe").pa, null);

const pins = loadPins(join(app, "public"));
assert.equal(pins.urls.length, 59);
assert.deepEqual(pins.urls, v3Thumbs(shard));
const v3rows = shard.rows.filter((r) => r.th && r.th.startsWith("https://v3.ge0r9b.workers.dev/"));
assert.equal(v3rows.length, 59);
const gh = shard.rows.find((r) => r.th && r.th.includes("unitedstates.github.io"));
assert.ok(gh, "a Congress portrait stays an external GitHub thumb");
const brown = v3rows.find((r) => r.th.endsWith("/img/people/sam-brown.jpg"));
assert.ok(brown, "Sam Brown still cites the v3 photo URL");
const wolf = pins.man.files["https://v3.ge0r9b.workers.dev/people/governor/thumbs/PA-wolf-tom.webp"];
const wagner = pins.man.files["https://v3.ge0r9b.workers.dev/people/governor/thumbs/PA-wagner-scott.webp"];
assert.equal(wolf, null, "a 404 pin stays the original URL");
assert.equal(wagner, null, "a 404 pin stays the original URL");

function applyThumbs(miss) {
  const fresh = { Pt: [{ i: "bioguide:O000170", n: "Beto", th: "kept", s: ["48"] }], gt: true, Br: {}, uvDoc: shard };
  vm.createContext(fresh);
  vm.runInContext(applySrc + `\nuvPinTake(${JSON.stringify(pins.man)}, ${JSON.stringify(miss)});\nuvApply();`, fresh);
  return fresh.Pt;
}
const mapped = applyThumbs([]);
assert.equal(mapped.find((r) => r.i === "bioguide:O000170").th, "kept");
const brownRow = mapped.find((r) => r.i === brown.id);
const [sha, nbytes, ext] = pins.man.files[brown.th];
assert.equal(brownRow.th, `/img/cand/${sha}.${ext}`);
assert.equal(brownRow.th.startsWith("https://"), false);
assert.equal(mapped.find((r) => r.i === gh.id).th, gh.th, "GitHub portraits are not rewritten");
const wolfRow = shard.rows.find((r) => r.th && r.th.endsWith("PA-wolf-tom.webp"));
assert.equal(mapped.find((r) => r.i === wolfRow.id).th, wolfRow.th, "unpinned v3 URL stays original");
const fallen = applyThumbs([brown.th]);
assert.equal(fallen.find((r) => r.i === brown.id).th, brown.th, "a build miss falls back to the original URL");

const jpg = Buffer.from([0xff, 0xd8, 0xff, 0x00]);
assert.equal(localPhoto([createHash("sha256").update(jpg).digest("hex"), jpg.length, "jpg"], jpg), `/img/cand/${createHash("sha256").update(jpg).digest("hex")}.jpg`);
assert.equal(localPhoto([sha, nbytes, ext], jpg), null, "a mismatched body is not a local path");
assert.equal(localPhoto(null, jpg), null);
assert.equal(localPhoto(pins.man.files[brown.th], null), null);

const photo = join(app, "public/img/cand", `${sha}.${ext}`);
if (existsSync(photo)) {
  const body = readFileSync(photo);
  assert.equal(body.length, nbytes);
  assert.equal(createHash("sha256").update(body).digest("hex"), sha);
  assert.equal(localPhoto(pins.man.files[brown.th], body), brownRow.th);
}
const ignored = execFileSync("git", ["check-ignore", "app/public/img/cand/example.jpg"], { cwd: root, encoding: "utf8" });
assert.match(ignored, /img\/cand\/example\.jpg/);
assert.equal(execFileSync("git", ["ls-files", "app/public/img/cand"], { cwd: root, encoding: "utf8" }), "");
const prepare = readFileSync(join(root, "deploy/prepare-worker-assets.sh"), "utf8");
assert.match(prepare, /fetch_cand_photos\.mjs/);
const lock = readFileSync(join(app, "tools/check_dex145.mjs"), "utf8");
assert.match(lock, /7e8591c3a023f98c83713d08fb84d5ac2385edb187311f8d991c1136e26c1913/);
assert.equal(createHash("sha256").update(readFileSync(join(app, "public/candidates.json"))).digest("hex"), "7e8591c3a023f98c83713d08fb84d5ac2385edb187311f8d991c1136e26c1913");

const raw = readFileSync(join(app, "public/candidates.json")).length;
const gz = gzipSync(readFileSync(join(app, "public/candidates.json")), { level: 6 }).length;
assert.ok(raw < 250000 && gz < 25000, `${raw} ${gz}`);
console.log(`candidates: ${shard.people} people, ${thumbs} thumbs, ${raw} bytes, gzip ${gz}`);
