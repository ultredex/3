// dex239: 59 candidate thumbs are hosted on v3.ge0r9b.workers.dev. Their bytes
// are not committed. app/public/cand-photos.json pins sha256, length, and
// extension for each URL that the host still serves. A null pin is a URL the
// host did not return (kept on the original URL). This script fetches the
// pinned files into gitignored app/public/img/cand/<sha256>.<ext>. A failed
// fetch, or a body that does not match the pin, lists that URL in
// app/public/img/cand/fallback.json so the app keeps the original URL, and
// does not fail the run.
//
//   node app/tools/fetch_cand_photos.mjs            # deploy: fetch and verify
//   node app/tools/fetch_cand_photos.mjs --check    # no network
//   node app/tools/fetch_cand_photos.mjs --pin      # rewrite the pin file
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HOST = "https://v3.ge0r9b.workers.dev/";
export const PHOTO_DIR = "img/cand";

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, "../public");

export function v3Thumbs(doc) {
  const urls = [];
  for (const row of doc.rows || []) {
    if (typeof row.th === "string" && row.th.startsWith(HOST)) urls.push(row.th);
  }
  urls.sort();
  return urls;
}

export function extOf(url) {
  const path = String(url).split("?")[0];
  const m = /\.(jpg|webp)$/i.exec(path);
  return m ? m[1].toLowerCase() : "";
}

export function magicOk(ext, body) {
  if (!body) return false;
  if (ext === "jpg") return body.length >= 3 && body[0] === 0xff && body[1] === 0xd8 && body[2] === 0xff;
  if (ext === "webp") return body.length >= 12 && body.toString("ascii", 0, 4) === "RIFF" && body.toString("ascii", 8, 12) === "WEBP";
  return false;
}

// Local path when body matches the pin, otherwise null (caller keeps the original URL).
export function localPhoto(pin, body) {
  if (!pin || !body) return null;
  const sha = pin[0];
  const bytes = pin[1];
  const ext = pin[2];
  if (typeof sha !== "string" || !/^[a-f0-9]{64}$/.test(sha)) return null;
  if (!Number.isInteger(bytes) || bytes < 1) return null;
  if (ext !== "jpg" && ext !== "webp") return null;
  if (body.length !== bytes) return null;
  if (createHash("sha256").update(body).digest("hex") !== sha) return null;
  if (!magicOk(ext, body)) return null;
  return `/${PHOTO_DIR}/${sha}.${ext}`;
}

export function loadPins(dir = pub) {
  const text = readFileSync(join(dir, "cand-photos.json"), "utf8");
  const man = JSON.parse(text);
  const shard = JSON.parse(readFileSync(join(dir, "candidates.json"), "utf8"));
  const urls = v3Thumbs(shard);
  const files = man && man.files;
  if (!files || typeof files !== "object" || Array.isArray(files)) throw new Error("cand-photos.json has no files object");
  const keys = Object.keys(files).sort();
  if (man.v !== 1) throw new Error("cand-photos.json version is not 1");
  if (man.n !== urls.length || keys.length !== urls.length) throw new Error(`pin count ${keys.length} != ${urls.length} v3 thumbs`);
  if (keys.join("\n") !== urls.join("\n")) throw new Error("pin URLs do not match candidates.json v3 thumbs");
  let sum = 0;
  let ok = 0;
  const seen = new Set();
  for (const url of urls) {
    const pin = files[url];
    if (pin === null) continue;
    const ext = extOf(url);
    if (!Array.isArray(pin) || pin.length !== 3) throw new Error("bad pin " + url);
    if (pin[2] !== ext) throw new Error("pin extension does not match URL " + url);
    if (typeof pin[0] !== "string" || !/^[a-f0-9]{64}$/.test(pin[0])) throw new Error("bad sha256 " + url);
    if (!Number.isInteger(pin[1]) || pin[1] < 1) throw new Error("bad length " + url);
    if (seen.has(pin[0])) throw new Error("duplicate sha256 " + pin[0]);
    seen.add(pin[0]);
    sum += pin[1];
    ok++;
  }
  if (man.bytes !== sum) throw new Error(`pin bytes ${man.bytes} != ${sum}`);
  if (man.ok !== ok) throw new Error(`pin ok ${man.ok} != ${ok}`);
  return { man, urls, sum };
}

function photoDir(dir) {
  return join(dir, PHOTO_DIR);
}

function sweep(dir, keep) {
  const folder = photoDir(dir);
  if (!existsSync(folder)) return;
  for (const name of readdirSync(folder)) {
    if (!keep.has(name)) unlinkSync(join(folder, name));
  }
}

async function fetchBody(url) {
  try {
    const res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(20000) });
    if (!res.ok) return null;
    return Buffer.from(await res.arrayBuffer());
  } catch {
    return null;
  }
}

async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  async function worker() {
    for (;;) {
      const k = i++;
      if (k >= items.length) return;
      out[k] = await fn(items[k], k);
    }
  }
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker));
  return out;
}

function readCached(dir, pin) {
  const path = join(photoDir(dir), `${pin[0]}.${pin[2]}`);
  if (!existsSync(path)) return null;
  const body = readFileSync(path);
  return localPhoto(pin, body) ? body : null;
}

async function deploy(dir) {
  const { man, urls, sum } = loadPins(dir);
  mkdirSync(photoDir(dir), { recursive: true });
  const fallback = [];
  let wrote = 0;
  let cached = 0;
  await pool(urls, 6, async (url) => {
    const pin = man.files[url];
    if (pin === null) return;
    let body = readCached(dir, pin);
    if (body) cached++;
    else body = await fetchBody(url);
    const path = body && localPhoto(pin, body);
    if (!path) {
      fallback.push(url);
      const stale = join(photoDir(dir), `${pin[0]}.${pin[2]}`);
      if (existsSync(stale)) unlinkSync(stale);
      return;
    }
    if (!readCached(dir, pin)) {
      writeFileSync(join(photoDir(dir), `${pin[0]}.${pin[2]}`), body);
      wrote++;
    }
  });
  fallback.sort();
  writeFileSync(join(photoDir(dir), "fallback.json"), JSON.stringify(fallback) + "\n");
  const keep = new Set(["fallback.json", ...urls.filter((url) => man.files[url]).map((url) => `${man.files[url][0]}.${man.files[url][2]}`)]);
  sweep(dir, keep);
  const report = { n: urls.length, bytes: sum, wrote, cached, fallback: fallback.length };
  console.log(JSON.stringify(report));
  if (fallback.length) console.error("candidate photo fallback:\n" + fallback.join("\n"));
  return report;
}

async function pin(dir) {
  const shard = JSON.parse(readFileSync(join(dir, "candidates.json"), "utf8"));
  const urls = v3Thumbs(shard);
  if (urls.length !== 59) throw new Error(`expected 59 v3 thumbs, found ${urls.length}`);
  mkdirSync(photoDir(dir), { recursive: true });
  const bodies = await pool(urls, 6, async (url) => {
    let body = await fetchBody(url);
    if (!body) body = await fetchBody(url);
    return body;
  });
  const files = {};
  let sum = 0;
  let ok = 0;
  const missed = [];
  for (let i = 0; i < urls.length; i++) {
    const url = urls[i];
    const body = bodies[i];
    const ext = extOf(url);
    if (!body || !ext || !magicOk(ext, body)) {
      files[url] = null;
      missed.push(url);
      continue;
    }
    const sha = createHash("sha256").update(body).digest("hex");
    const pinRow = [sha, body.length, ext];
    if (localPhoto(pinRow, body) !== `/${PHOTO_DIR}/${sha}.${ext}`) throw new Error("pin rejected " + url);
    files[url] = pinRow;
    sum += body.length;
    ok++;
    writeFileSync(join(photoDir(dir), `${sha}.${ext}`), body);
  }
  if (!ok) throw new Error("every candidate photo fetch failed");
  const man = { v: 1, n: urls.length, ok, bytes: sum, files };
  writeFileSync(join(dir, "cand-photos.json"), JSON.stringify(man) + "\n");
  writeFileSync(join(photoDir(dir), "fallback.json"), "[]\n");
  sweep(dir, new Set(["fallback.json", ...urls.filter((url) => files[url]).map((url) => `${files[url][0]}.${files[url][2]}`)]));
  console.log(JSON.stringify({ n: urls.length, ok, bytes: sum, fallback: missed, pinned: true }));
}

async function main() {
  const check = process.argv.includes("--check");
  const pinning = process.argv.includes("--pin");
  if (check && pinning) throw new Error("pass only one of --check or --pin");
  if (check) {
    const { urls, sum } = loadPins(pub);
    console.log(JSON.stringify({ n: urls.length, bytes: sum, check: true }));
    return;
  }
  if (pinning) {
    await pin(pub);
    return;
  }
  await deploy(pub);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}
