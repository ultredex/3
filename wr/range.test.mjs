// Unit tests for range parsing and the sidecar splitter. No network, no wrangler.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chunkSpan, parseByteRange, partName } from "./range.mjs";
import { writeParts } from "../app/tools/pmtiles_parts.mjs";

test("parse single ranges and reject what the client does not send", () => {
  assert.deepEqual(parseByteRange("bytes=0-99", 1000), { start: 0, end: 99 });
  assert.deepEqual(parseByteRange("bytes=0-999999", 100), { start: 0, end: 99 });
  assert.deepEqual(parseByteRange("bytes=90-", 100), { start: 90, end: 99 });
  assert.deepEqual(parseByteRange("bytes=-10", 1000), { start: 990, end: 999 });
  assert.deepEqual(parseByteRange("bytes=-10", 4), { start: 0, end: 3 });
  assert.equal(parseByteRange("bytes=1000-1000", 1000), "unsatisfiable");
  assert.equal(parseByteRange("bytes=5-3", 100), "unsatisfiable");
  assert.equal(parseByteRange("bytes=0-1,2-3", 100), null);
  assert.equal(parseByteRange(null, 100), null);
  assert.equal(parseByteRange("bytes=", 100), null);
  assert.equal(partName(0), "000000");
  assert.equal(partName(12), "000012");
  assert.deepEqual(chunkSpan(900, 1099, 1000), { first: 0, last: 1 });
});

test("sidecars reassemble the archive and a short read spans two chunks", async () => {
  const dir = await mkdtemp(join(tmpdir(), "pmt-parts-"));
  try {
    const file = join(dir, "snap", "tiles", "demo.pmtiles");
    const { mkdir } = await import("node:fs/promises");
    await mkdir(join(dir, "snap", "tiles"), { recursive: true });
    const raw = Buffer.alloc(2500);
    for (let i = 0; i < raw.length; i++) raw[i] = i % 251;
    await writeFile(file, raw);
    const wrote = await writeParts(file, { chunk: 1000 });
    assert.equal(wrote.parts, 3);
    assert.equal(wrote.skipped, false);
    const again = await writeParts(file, { chunk: 1000 });
    assert.equal(again.skipped, true);
    const chunks = [];
    for (let i = 0; i < 3; i++) chunks.push(await readFile(`${file}.r/${String(i).padStart(6, "0")}`));
    assert.equal(chunks[0].length, 1000);
    assert.equal(chunks[2].length, 500);
    assert.deepEqual(Buffer.concat(chunks), raw);
    const start = 900, end = 1099;
    const { first, last } = chunkSpan(start, end, 1000);
    const out = Buffer.alloc(end - start + 1);
    let pos = 0;
    for (let i = first; i <= last; i++) {
      const base = i * 1000;
      const from = Math.max(start, base) - base;
      const to = Math.min(end + 1, base + chunks[i].length) - base;
      chunks[i].copy(out, pos, from, to);
      pos += to - from;
    }
    assert.deepEqual(out, raw.subarray(start, end + 1));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
