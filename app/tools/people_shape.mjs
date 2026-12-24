// udx.065g (udx141): derived people index with each person's profile district file. A person profile draws its active
// area (first area with a shape or tile); for House people that is a per-state district file (us-cd-115/116/116-2020/
// 118/119 by cycle), only known after the person's Dex shard arrived, so a first open was two round trips one after the
// other. This writes a NEW people file whose rows carry g = that area's shape ref (e.g. "us-cd-118/08") when it is a
// file (state areas come from the states PMTiles and get no g), and a NEW manifest pointing at it (old files kept,
// never written through a hard link). Rows are otherwise byte-identical. Local only, no DB, no network.
// Usage: node tools/people_shape.mjs [--dry]
import { readFileSync, writeFileSync, existsSync, renameSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { createHash } from "node:crypto";
import { gzipSync, brotliCompressSync, constants as Z } from "node:zlib";
import { fileURLToPath } from "node:url";
const APP = resolve(dirname(fileURLToPath(import.meta.url)), ".."), PUB = join(APP, "public");
const DRY = process.argv.includes("--dry");
const curP = join(PUB, "current.json"), cur = JSON.parse(readFileSync(curP, "utf8"));
const baseManRel = cur.manifest_people_base ?? cur.manifest; // re-runs start from the pre-people manifest
const SNAP = join(PUB, dirname(baseManRel));
const M = JSON.parse(readFileSync(join(PUB, baseManRel), "utf8"));
const people = JSON.parse(readFileSync(join(SNAP, M.files.people), "utf8"));
const shards = new Map(); const shard = (k) => { if (!shards.has(k)) shards.set(k, M.shards[k] ? JSON.parse(readFileSync(join(SNAP, M.shards[k]), "utf8")) : {}); return shards.get(k); };
const stats = { rows: people.length, g: 0, state: 0, none: 0, noshard: 0, nofile: 0, plans: {} };
const out = people.map((r) => {
  const p = shard(createHash("sha1").update(r.i).digest("hex").slice(0, 2))[r.i];
  if (!p) { stats.noshard++; return r; }
  const areas = p.map?.areas ?? []; const a = areas.find((x) => x.shape || x.tile);
  if (!a) { stats.none++; return r; }
  if (a.plan === "us-state-2024" || !a.shape) { stats.state++; return r; }
  if (!M.geo[a.shape]) { stats.nofile++; return r; }
  stats.g++; stats.plans[a.plan] = (stats.plans[a.plan] ?? 0) + 1;
  const st = a.shape.split("/")[1]; const short = r.s?.[0] === st && /^us-cd-/.test(a.plan) && a.shape === `${a.plan}/${st}`;
  if (!short) stats.long = (stats.long ?? 0) + 1;
  return { ...r, g: short ? a.plan.slice(6) : a.shape }; // short: "118" = us-cd-118/<s[0]>
});
const pb = Buffer.from(JSON.stringify(out));
const ph = createHash("sha256").update(pb).digest("hex").slice(0, 8);
const prel = M.files.people.replace(/\.[0-9a-f]{8}\.json$/, `.${ph}.json`);
const mj = { ...M, files: { ...M.files, people: prel }, people_g: "udx.065g" };
const mb = Buffer.from(JSON.stringify(mj));
const mh = createHash("sha1").update(mb).digest("hex").slice(0, 8), mfn = `manifest.${mh}.json`;
const oldB = readFileSync(join(SNAP, M.files.people));
console.log(JSON.stringify({ ...stats, people: prel, bytes: [oldB.length, pb.length], gz: [gzipSync(oldB, { level: 9 }).length, gzipSync(pb, { level: 9 }).length], br: [brotliCompressSync(oldB).length, brotliCompressSync(pb).length], manifest: mfn }));
if (DRY) process.exit(0);
const wr3 = (p, b) => { if (existsSync(p)) return; writeFileSync(p, b); writeFileSync(p + ".gz", gzipSync(b, { level: 9 })); writeFileSync(p + ".br", brotliCompressSync(b, { params: { [Z.BROTLI_PARAM_QUALITY]: 11 } })); };
wr3(join(SNAP, prel), pb); wr3(join(SNAP, mfn), mb);
const nc = { ...cur, manifest_people_base: baseManRel, manifest: "/" + join(dirname(baseManRel), mfn).replace(/^\//, "") };
writeFileSync(curP + ".tmp", JSON.stringify(nc)); renameSync(curP + ".tmp", curP);
console.log("current.json ->", nc.manifest);
// dex069 (UDX-033): current.json now names a new manifest, so the index.html boot hints must follow (udx.065g skipped this and
// the early fetch asked for the old manifest). Re-hint, re-precompress index.html, then verify; exits non-zero on a mismatch.
// dex071 (udx160, UDX-034): the new people file must be in meta.sha256 too, so refresh meta (new meta + manifest) first.
await (await import("./meta_sha.mjs")).refreshMeta({ hints: false });
(await import("./preload_hints.mjs")).writePreloadHints();
(await import("./precompress.mjs")).precompress(["public/index.html"]);
(await import("./check_preload.mjs")).assertPreload();
