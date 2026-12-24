/* Copied unchanged from v3 packages/core/src/search.ts (box copy /workspace/v3-checkout/v3 @38d1c97) for udx.001. */
/** Shared place and institution search. Fuzzy hits are a fallback, never a neighbour of a real match. */

const ALIASES: { alias: string; label: string }[] = [
  { alias: "us", label: "United States" },
  { alias: "usa", label: "United States" },
  { alias: "u.s.", label: "United States" },
  { alias: "u.s.a.", label: "United States" },
  { alias: "america", label: "United States" },
  { alias: "united states", label: "United States" },
];

// udx.023 (UDX-012): accent-insensitive matching. Query and names are folded at match time (NFD, combining marks
// dropped, a few letters that don't decompose mapped), so "Dona Ana" finds Doña Ana and "Levis" finds Lévis. Names
// keep their accents on screen; nothing is added to the snapshot. ASCII strings skip the work; folds are memoized.
const FOLD_EXTRA: Record<string, string> = { "ø": "o", "æ": "ae", "œ": "oe", "ß": "ss", "ł": "l", "đ": "d", "ð": "d", "þ": "th", "ı": "i", "ħ": "h" };
const FOLDED = new Map<string, string>();
export function foldAccents(value: string): string {
  if (!/[^\x00-\x7f]/.test(value)) return value;
  let out = FOLDED.get(value);
  if (out === undefined) {
    out = value.normalize("NFD").replace(/\p{M}+/gu, "").replace(/[øæœßłđðþıħ]/g, (c) => FOLD_EXTRA[c] ?? c);
    if (FOLDED.size < 200000) FOLDED.set(value, out);
  }
  return out;
}

// udx.056: realScore() normalizes the (same) query once per item, i.e. 18,642 times per Dex keystroke. A one-entry memo of
// this pure function returns the identical string without redoing the regex work.
let NQ_IN: string | null = null, NQ_OUT = "";
export function normQuery(value: string): string {
  if (value === NQ_IN) return NQ_OUT;
  const out = normRaw(value);
  NQ_IN = value; NQ_OUT = out;
  return out;
}
// udx.064f: the normalization itself, shared by normQuery() and the label memo (normName). Labels no longer go through
// normQuery's one-entry memo, which every label evicted, so the query was re-normalized for every item of a cold scan.
// The regex passes run only when they can change something; output is identical.
function normRaw(value: string): string {
  let out = foldAccents(value.trim().toLowerCase());
  if (out.indexOf(".") >= 0) out = out.replace(/\./g, "");
  if (/[^\S ]| {2}/.test(out)) out = out.replace(/\s+/g, " "); // udx.022: whitespace runs count as one space
  return out;
}

export function aliasesFor(label: string): string[] {
  return ALIASES.filter((row) => row.label === label).map((row) => row.alias);
}

/** A query that names something outright, such as "America" for the United States. */
export function aliasTarget(query: string): string | null {
  const q = normQuery(query);
  if (!q) return null;
  return ALIASES.find((row) => normQuery(row.alias) === q)?.label ?? null;
}

function words(value: string): string[] {
  return splitNorm(normQuery(value));
}
// udx.064f: word split of an already normalized string (normRaw is idempotent, so this equals words(name) for a name
// that came from normName).
function splitNorm(norm: string): string[] {
  return norm.split(/[^a-z0-9]+/).filter((word) => word.length > 0);
}

// udx.040: labels are normalized (and split into words) once, not on every keystroke. Pure memo of normQuery()/words();
// bounded so a long session cannot grow it without limit.
const NORM = new Map<string, string>();
const NWORDS = new Map<string, string[]>();
function normName(value: string): string {
  let out = NORM.get(value);
  if (out === undefined) { out = normRaw(value); if (NORM.size < 400000) NORM.set(value, out); }
  return out;
}
/** wordStarts() for an already normalized name and query (same result, cached word split). */
const ALNUM_Q = /^[a-z0-9]+$/;
const isAlnum = (c: number) => (c >= 97 && c <= 122) || (c >= 48 && c <= 57);
function wordStartsNorm(name: string, q: string): boolean {
  const ws = NWORDS.get(name);
  // udx.064f: a cold name (memo not filled yet) is not split into words on the keystroke. For an all-[a-z0-9] query,
  // "a word starts with q" is exactly "q occurs at 0 or right after a character outside [a-z0-9]" (words are the runs
  // of [a-z0-9]). Any other query can never start a word, as before (a word has no other characters).
  if (ws === undefined) {
    if (!ALNUM_Q.test(q)) return false;
    for (let at = name.indexOf(q); at >= 0; at = name.indexOf(q, at + 1)) if (at === 0 || !isAlnum(name.charCodeAt(at - 1))) return true;
    return false;
  }
  for (const word of ws) if (word.startsWith(q)) return true;
  return false;
}

/**
 * udx.056: fill the label memos (normName + word split) for labels[from..] until budgetMs has passed; returns the next
 * index (labels.length when done). Run in idle time after an index loads, so the first keystroke does not pay ~18k label
 * normalizations. Pure memo fill: every search result is exactly what it would be without it.
 */
export function warmLabels(labels: readonly string[], from: number, budgetMs: number): number {
  const t0 = performance.now();
  let i = from;
  for (; i < labels.length; i++) {
    if ((i & 63) === 0 && i > from && performance.now() - t0 > budgetMs) break;
    const name = normName(labels[i]!);
    if (!NWORDS.has(name) && NWORDS.size < 400000) NWORDS.set(name, splitNorm(name));
  }
  return i;
}

/** A word in the label starts with the query. "usa" matches "USA", not "Colusa". */
export function wordStarts(value: string, query: string): boolean {
  const q = normQuery(query);
  if (!q) return false;
  return words(value).some((word) => word.startsWith(q));
}

/**
 * 0 exact label, 1 exact alias, 2 prefix, 3 word start.
 * Aliases match the whole query only, so "Amelia" is not the alias "America".
 * Null when nothing really matches.
 */
export function realScore(label: string, aliases: readonly string[], query: string): number | null {
  const q = normQuery(query);
  if (!q) return null;
  const name = normName(label);
  if (name === q) return 0;
  for (const alias of aliases) if (normName(alias) === q) return 1;
  if (name.startsWith(q)) return 2;
  if (q && wordStartsNorm(name, q)) return 3;
  return null;
}

function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const value = Math.min(prev[j]! + 1, next[j - 1]! + 1, prev[j - 1]! + cost);
      next[j] = value;
      if (value < best) best = value;
    }
    if (best > max) return max + 1;
    prev = next;
  }
  return prev[b.length] ?? max + 1;
}

/** Typo distance. Null unless every query word is close to a word in the label. */
export function fuzzyDistance(label: string, query: string): number | null {
  const tokens = words(query);
  if (tokens.length === 0 || tokens.some((token) => token.length < 4)) return null;
  const labelWords = words(label);
  let total = 0;
  for (const token of tokens) {
    const max = token.length >= 7 ? 2 : 1;
    // udx.031 (UDX-016): rank by whole-word edit distance. A match that is only close to the start of a longer word
    // (the prefix slice: "montral" vs "montcal|m") still counts, but costs half a point more than the same whole-word
    // distance, so QC + "Montral" ranks Montréal (whole word, 1) above Montcalm (whole word 2, prefix 1 + 0.5).
    let best = max + 1;
    let cost = max + 1;
    for (const word of labelWords) {
      if (word.length < 3) continue;
      const whole = editDistance(token, word, max);
      best = Math.min(best, whole);
      cost = Math.min(cost, whole);
      if (word.length > token.length) {
        const prefix = editDistance(token, word.slice(0, token.length), max);
        best = Math.min(best, prefix);
        if (prefix < whole) cost = Math.min(cost, prefix + 0.5);
      }
    }
    if (best > max) return null;
    total += cost;
  }
  return total;
}


/**
 * udx.064c: first-character candidate index per items array. A real match of query q (exact label, prefix, word start)
 * needs the normalized label or one of its words to start with q[0]; an exact alias can match anything, so items with
 * aliases are in every bucket. Built in idle slices (warmFirst) for the array a keystroke will scan, so a one-letter query
 * scans only its bucket instead of every item. Pools keep the items' original order: results are identical.
 */
type FirstIdx = { i: number; b: Map<string, number[]>; al: number[]; done: Map<string, Int32Array> | null; empty: Int32Array; m?: Map<string, Int32Array> };
const FIRST = new WeakMap<object, FirstIdx>();
export function warmFirst<T>(items: readonly T[], labelOf: (item: T) => string, aliasesOf: (item: T) => readonly string[], budgetMs: number): boolean {
  let f = FIRST.get(items);
  if (!f) { f = { i: 0, b: new Map(), al: [], done: null, empty: new Int32Array(0) }; FIRST.set(items, f); }
  if (f.done) return true;
  const t0 = performance.now();
  const seen = new Set<string>();
  for (; f.i < items.length; f.i++) {
    if ((f.i & 255) === 0 && performance.now() - t0 > budgetMs) return false;
    const item = items[f.i]!;
    if (aliasesOf(item).length > 0) { f.al.push(f.i); continue; }
    const name = normName(labelOf(item));
    seen.clear();
    if (name) seen.add(name[0]!);
    let ws = NWORDS.get(name);
    if (ws === undefined) { ws = splitNorm(name); if (NWORDS.size < 400000) NWORDS.set(name, ws); }
    for (const w of ws) seen.add(w[0]!);
    for (const c of seen) { let a = f.b.get(c); if (!a) f.b.set(c, (a = [])); a.push(f.i); }
  }
  // udx.064e: the bucket merge is sliced too (it was one 100+ ms task at CPU 4x once the scan finished).
  const merge = (a: number[]) => { const out = new Int32Array(a.length + f!.al.length); let x = 0, y = 0, k = 0; const al = f!.al;
    while (x < a.length || y < al.length) out[k++] = y >= al.length || (x < a.length && a[x]! < al[y]!) ? a[x++]! : al[y++]!; return out; };
  const m = (f.m ??= new Map<string, Int32Array>());
  for (const [c, a] of f.b) {
    if (m.has(c)) continue;
    if (performance.now() - t0 > budgetMs) return false;
    m.set(c, merge(a));
  }
  f.empty = Int32Array.from(f.al); f.done = m; f.b = new Map(); f.m = undefined;
  return true;
}
function firstPool(items: object, q: string): Int32Array | null {
  const f = FIRST.get(items);
  if (!f || !f.done || !q) return null;
  return f.done.get(q[0]!) ?? f.empty;
}

export type Scored<T> = { item: T; score: number };

/**
 * Real matches (exact, alias, prefix, word start) hide fuzzy neighbours.
 * Fuzzy runs only when the query matches nothing for real.
 */
export function scoreMatches<T>(
  items: readonly T[],
  query: string,
  labelOf: (item: T) => string,
  aliasesOf: (item: T) => readonly string[] = () => [],
  namesOf?: (item: T) => readonly string[] | undefined,
): Scored<T>[] {
  const q = normQuery(query);
  if (!q) return [];
  const real: Scored<T>[] = [];
  for (const item of items) {
    const score = itemScore(item, q, labelOf, aliasesOf, namesOf);
    if (score != null) real.push({ item, score });
  }
  return choose(items, real, q, labelOf);
}

function itemScore<T>(item: T, q: string, labelOf: (item: T) => string, aliasesOf: (item: T) => readonly string[], namesOf?: (item: T) => readonly string[] | undefined): number | null {
    let score = realScore(labelOf(item), aliasesOf(item), q);
    // udx.041 (UDX-018): other full names of the item (e.g. a US territory's world name "Virgin Islands, U.S." on the
    // TIGER state row that replaced the de-duplicated world row) match like a label (prefix, word start), but rank no
    // better than an alias (an exact other name scores 1). Fuzzy still uses the label only.
    for (const other of namesOf?.(item) ?? []) {
      const s = realScore(other, [], q);
      if (s != null) score = Math.min(score ?? 99, Math.max(1, s));
    }
    return score;
}

function choose<T>(items: readonly T[], real: Scored<T>[], q: string, labelOf: (item: T) => string): Scored<T>[] {
  const alias = aliasTarget(q);
  const synonym = alias ? real.filter((row) => normQuery(labelOf(row.item)) === normQuery(alias)) : [];
  const chosen = synonym.length > 0 ? synonym : real.length > 0 ? real : fuzzyHits(items, q, labelOf);
  chosen.sort((a, b) => a.score - b.score);
  return chosen;
}

function fuzzyHits<T>(items: readonly T[], query: string, labelOf: (item: T) => string): Scored<T>[] {
  const fuzzy: Scored<T>[] = [];
  for (const item of items) {
    const distance = fuzzyDistance(labelOf(item), query);
    if (distance != null) fuzzy.push({ item, score: 10 + distance });
  }
  return fuzzy;
}

/**
 * udx.040: incremental scoreMatches(). Same result and order as scoreMatches(items, query, ...) for the same arguments, but
 * when the normalized query extends one already run on the SAME items array, only that query's candidate pool is
 * rescanned. Callers must pass a stable, unmodified items array per filter state (a new filter = a new array) and the
 * same accessors for that array.
 *
 * Why the pool is exact: every real match (exact label, prefix, word start, and the same for namesOf) of a query q is
 * also a prefix or word-start match of any prefix k of q, so real(q) is a subset of real(k). The only real match that is
 * not monotone is an exact alias (whole query), so items that have any alias always stay in the pool. The pool keeps
 * the items' original order, so the stable sort gives the same order as a full scan. Fuzzy (typo) fallback is not
 * monotone, so it always scans the full items array, exactly as scoreMatches() does. Backspacing to a query run before
 * reuses its cached result.
 */
type IncEntry = { pool: Int32Array; result: Scored<unknown>[] };
const INC = new WeakMap<object, Map<string, IncEntry>>();
const INC_MAX = 48;
export function scoreMatchesIncremental<T>(
  items: readonly T[],
  query: string,
  labelOf: (item: T) => string,
  aliasesOf: (item: T) => readonly string[] = () => [],
  namesOf?: (item: T) => readonly string[] | undefined,
): Scored<T>[] {
  const q = normQuery(query);
  if (!q) return [];
  let cache = INC.get(items);
  if (!cache) { cache = new Map(); INC.set(items, cache); }
  const hit = cache.get(q);
  if (hit) { cache.delete(q); cache.set(q, hit); return (hit.result as Scored<T>[]).slice(); }
  let from: Int32Array | null = null, best = -1;
  for (const [k, v] of cache) if (k.length > best && q.startsWith(k)) { best = k.length; from = v.pool; }
  if (!from && !namesOf) from = firstPool(items, q); // udx.064c
  const real: Scored<T>[] = [];
  const pool: number[] = [];
  const n = from ? from.length : items.length;
  for (let j = 0; j < n; j++) {
    const idx = from ? from[j]! : j;
    const item = items[idx]!;
    const score = itemScore(item, q, labelOf, aliasesOf, namesOf);
    if (score != null) { real.push({ item, score }); pool.push(idx); }
    else if (aliasesOf(item).length > 0) pool.push(idx);
  }
  const result = choose(items, real, q, labelOf);
  cache.set(q, { pool: Int32Array.from(pool), result: result.slice() as Scored<unknown>[] });
  while (cache.size > INC_MAX) cache.delete(cache.keys().next().value!);
  return result;
}
