// Split each .pmtiles archive into fixed-size sidecars so the Workers
// static-asset host can answer HTTP Range without reading the archive.
//
//   tiles/states_2024.<hash>.pmtiles            original (full GET, and the URL the app requests)
//   tiles/states_2024.<hash>.pmtiles.r.json     { "v": 1, "size": N, "chunk": 65536 }
//   tiles/states_2024.<hash>.pmtiles.r/000000   raw bytes [0, chunk)
//
// The original stays. A range response is assembled from a few chunks, so
// the Worker never holds a 20–90 MB archive. Idempotent: a matching index
// is left in place. Run against the deploy stage, not instead of it.
//
//   node tools/pmtiles_parts.mjs <stage-dir> [--chunk 65536] [--force]
import { open, readdir, readFile, rm, stat, writeFile, mkdir } from "node:fs/promises";
import { join, dirname } from "node:path";

export const DEFAULT_CHUNK = 65536;

async function listPmtiles(dir, out) {
  let entries;
  try { entries = await readdir(dir, { withFileTypes: true }); } catch { return; }
  for (const ent of entries) {
    const p = join(dir, ent.name);
    if (ent.isDirectory()) {
      if (ent.name.endsWith(".pmtiles.r")) continue;
      await listPmtiles(p, out);
    } else if (ent.isFile() && ent.name.endsWith(".pmtiles")) out.push(p);
  }
}

export async function writeParts(file, { chunk = DEFAULT_CHUNK, force = false } = {}) {
  if (!Number.isInteger(chunk) || chunk < 1 || chunk > 1024 * 1024) throw new Error("chunk");
  const st = await stat(file);
  const size = st.size;
  const meta = { v: 1, size, chunk };
  const indexPath = `${file}.r.json`;
  const dir = `${file}.r`;
  const parts = size === 0 ? 0 : Math.ceil(size / chunk);
  if (!force) {
    try {
      const prev = JSON.parse(await readFile(indexPath, "utf8"));
      if (prev.v === 1 && prev.size === size && prev.chunk === chunk) {
        const last = parts === 0 ? null : join(dir, String(parts - 1).padStart(6, "0"));
        if (last === null || await stat(last).then(() => true, () => false)) return { ...meta, parts, skipped: true };
      }
    } catch { /* rewrite */ }
  }
  await mkdir(dir, { recursive: true });
  const fh = await open(file, "r");
  try {
    const buf = Buffer.allocUnsafe(chunk);
    for (let i = 0; i < parts; i++) {
      const pos = i * chunk;
      const want = Math.min(chunk, size - pos);
      const { bytesRead } = await fh.read(buf, 0, want, pos);
      if (bytesRead !== want) throw new Error(`short read ${file} at ${pos}`);
      await writeFile(join(dir, String(i).padStart(6, "0")), Buffer.from(buf.subarray(0, want)));
    }
  } finally {
    await fh.close();
  }
  let existing = [];
  try { existing = await readdir(dir); } catch { existing = []; }
  for (const name of existing) {
    if (!/^\d{6}$/.test(name)) continue;
    if (Number(name) >= parts) await rm(join(dir, name));
  }
  await writeFile(indexPath, JSON.stringify(meta));
  return { ...meta, parts, skipped: false };
}

export async function writePartsTree(root, opts) {
  const files = [];
  await listPmtiles(root, files);
  const results = [];
  for (const file of files.sort()) results.push({ file, ...(await writeParts(file, opts)) });
  return results;
}

if (process.argv[1] && /pmtiles_parts\.mjs$/.test(process.argv[1])) {
  const args = process.argv.slice(2);
  const force = args.includes("--force");
  const ci = args.indexOf("--chunk");
  const chunk = ci >= 0 ? Number(args[ci + 1]) : DEFAULT_CHUNK;
  const dir = args.find((a) => !a.startsWith("--") && a !== String(chunk));
  if (!dir) {
    console.error("usage: node tools/pmtiles_parts.mjs <stage-dir> [--chunk 65536] [--force]");
    process.exit(2);
  }
  const results = await writePartsTree(dir, { chunk, force });
  let bytes = 0;
  let parts = 0;
  for (const r of results) {
    bytes += r.size;
    parts += r.parts;
    console.log(`${r.skipped ? "keep" : "split"} ${r.parts}×${r.chunk} ${r.size} ${r.file}`);
  }
  console.log(`pmtiles ${results.length}  bytes ${bytes}  part files ${parts}`);
}
