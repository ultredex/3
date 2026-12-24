// Byte-range parsing for PMTiles responses.
// One range only (what the map client sends). Multipart ranges are rejected
// so a Worker never answers them with the whole archive.

const MAX_DIGITS = 16;

function int(s) {
  if (s.length === 0 || s.length > MAX_DIGITS) return null;
  const n = Number(s);
  if (!Number.isSafeInteger(n) || n < 0) return null;
  return n;
}

/**
 * @param {string | null} header
 * @param {number} size file size in bytes
 * @returns {{ start: number, end: number } | "unsatisfiable" | null}
 *   null = no usable single range (caller should not treat it as 416)
 */
export function parseByteRange(header, size) {
  if (header == null) return null;
  const raw = String(header).trim();
  if (!raw) return null;
  if (raw.includes(",")) return null;
  const m = /^bytes=(\d*)-(\d*)$/i.exec(raw);
  if (!m) return null;
  if (!Number.isSafeInteger(size) || size < 0) return null;
  const a = m[1], b = m[2];
  if (a === "" && b === "") return null;

  let start;
  let end;
  if (a === "") {
    const suffix = int(b);
    if (suffix == null || suffix === 0 || size === 0) return "unsatisfiable";
    start = size > suffix ? size - suffix : 0;
    end = size - 1;
  } else {
    start = int(a);
    if (start == null) return null;
    if (start >= size) return "unsatisfiable";
    if (b === "") end = size === 0 ? -1 : size - 1;
    else {
      end = int(b);
      if (end == null) return null;
    }
    if (end < start) return "unsatisfiable";
    if (end >= size) end = size - 1;
  }
  if (end < start) return "unsatisfiable";
  return { start, end };
}

export function partName(index) {
  const n = index >>> 0;
  return String(n).padStart(6, "0");
}

/** Inclusive byte span [start, end] covered by fixed-size chunks. */
export function chunkSpan(start, end, chunk) {
  if (!Number.isSafeInteger(chunk) || chunk < 1) throw new Error("chunk");
  return { first: Math.floor(start / chunk), last: Math.floor(end / chunk) };
}
