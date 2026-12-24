import { likePattern } from "./db";

/** Page sizes offered in the catalog. Default is 50. */
export const PAGE_SIZES = [25, 50, 100] as const;
export type PageSize = (typeof PAGE_SIZES)[number];
export const DEFAULT_PAGE_SIZE: PageSize = 50;

export const SORTS = ["name", "entity_id", "kind", "country", "admin1", "label", "status"] as const;
export type SortKey = (typeof SORTS)[number];

export const LABELS = ["incorporated", "sovereign", "unincorporated"] as const;
export type OrgLabel = (typeof LABELS)[number];

const FAMILIES = ["government", "institution", "company", "place", "other"] as const;

export type Cursor = {
  v: string | null;
  nid: number;
  sort: SortKey;
  dir: "asc" | "desc";
};

export type CatalogParams = {
  q: string;
  kind: string;
  country: string;
  admin1: string;
  status: string;
  label: string;
  website: string;
  wikidata: string;
  denomination: string;
  sort: SortKey;
  dir: "asc" | "desc";
  size: PageSize;
  cursor: Cursor | null;
  side: "after" | "before";
  pos: number;
};

export type CatalogRow = {
  nid: number;
  entity_id: string;
  name: string;
  kind: string;
  kind_label: string;
  country: string;
  admin1: string | null;
  label: string | null;
  valid_to: string | null;
  status: "active" | "retired";
};

export type KindFacet = { kind: string; family: string; label: string };
export type CountryFacet = { iso2: string; name: string };

export type CatalogPage = {
  rows: CatalogRow[];
  matched: number;
  total: number;
  hasNext: boolean;
  hasPrev: boolean;
};

export interface Queryable {
  query(text: string, values?: unknown[]): Promise<Record<string, unknown>[]>;
}

type SortExpr = { expr: string; nullable: boolean; cast?: "int" };

const SORT_EXPR: Record<SortKey, SortExpr> = {
  name: { expr: "o.name", nullable: false },
  entity_id: { expr: "o.entity_id", nullable: false },
  kind: { expr: "k.label", nullable: false },
  country: { expr: "o.country", nullable: false },
  admin1: { expr: "o.admin1", nullable: true },
  label: { expr: "o.label::text", nullable: true },
  status: { expr: "(CASE WHEN o.valid_to IS NULL THEN 0 ELSE 1 END)", nullable: false, cast: "int" },
};

export function parseCatalog(sp: URLSearchParams): CatalogParams {
  const sort = oneOf(sp.get("sort"), SORTS, "name");
  const dir = sp.get("dir") === "desc" ? "desc" : "asc";
  const size = oneOf(Number(sp.get("size")), PAGE_SIZES, DEFAULT_PAGE_SIZE);
  const side = sp.get("side") === "before" ? "before" : "after";
  let cursor = decodeCursor(sp.get("cur"));
  if (cursor && (cursor.sort !== sort || cursor.dir !== dir)) cursor = null;
  const posRaw = Number(sp.get("pos"));
  const pos = Number.isInteger(posRaw) && posRaw >= 1 && posRaw <= 1_000_000 ? posRaw : 1;
  return {
    q: (sp.get("q") || "").trim().slice(0, 200),
    kind: (sp.get("kind") || "").trim(),
    country: (sp.get("country") || "").trim().toLowerCase(),
    admin1: (sp.get("admin1") || "").trim().toLowerCase(),
    status: (sp.get("status") || "").trim(),
    label: (sp.get("label") || "").trim(),
    website: (sp.get("website") || "").trim(),
    wikidata: (sp.get("wikidata") || "").trim(),
    denomination: (sp.get("denomination") || "").trim().toLowerCase(),
    sort,
    dir,
    size,
    cursor: side === "before" && !cursor ? null : cursor,
    side: cursor ? side : "after",
    pos,
  };
}

function oneOf<T extends string | number>(value: unknown, allowed: readonly T[], fallback: T): T {
  const v = (typeof allowed[0] === "number" ? Number(value) : value) as T;
  return allowed.includes(v) ? v : fallback;
}

export function encodeCursor(c: Cursor): string {
  const bytes = new TextEncoder().encode(JSON.stringify(c));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeCursor(raw: string | null): Cursor | null {
  if (!raw) return null;
  try {
    const pad = raw.replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const json = JSON.parse(new TextDecoder().decode(bytes)) as Partial<Cursor>;
    if (json.v != null && typeof json.v !== "string") return null;
    if (typeof json.nid !== "number" || !Number.isInteger(json.nid)) return null;
    if (!SORTS.includes(json.sort as SortKey)) return null;
    if (json.dir !== "asc" && json.dir !== "desc") return null;
    return { v: json.v ?? null, nid: json.nid, sort: json.sort as SortKey, dir: json.dir };
  } catch {
    return null;
  }
}

export function cursorFor(row: CatalogRow, sort: SortKey, dir: "asc" | "desc"): Cursor {
  return { v: sortValue(row, sort), nid: row.nid, sort, dir };
}

export function sortValue(row: CatalogRow, sort: SortKey): string | null {
  switch (sort) {
    case "name":
      return row.name;
    case "entity_id":
      return row.entity_id;
    case "kind":
      return row.kind_label;
    case "country":
      return row.country;
    case "admin1":
      return row.admin1;
    case "label":
      return row.label;
    case "status":
      return row.status === "retired" ? "1" : "0";
  }
}

/** Shareable catalog URL. Empty defaults are omitted. Applying filters drops the cursor. */
export function catalogHref(p: CatalogParams, patch: Partial<CatalogParams> = {}): string {
  const n: CatalogParams = { ...p, ...patch };
  const sp = new URLSearchParams();
  if (n.q) sp.set("q", n.q);
  if (n.kind) sp.set("kind", n.kind);
  if (n.country) sp.set("country", n.country);
  if (n.admin1) sp.set("admin1", n.admin1);
  if (n.status) sp.set("status", n.status);
  if (n.label) sp.set("label", n.label);
  if (n.website) sp.set("website", n.website);
  if (n.wikidata) sp.set("wikidata", n.wikidata);
  if (n.denomination) sp.set("denomination", n.denomination);
  if (n.sort !== "name") sp.set("sort", n.sort);
  if (n.dir !== "asc") sp.set("dir", n.dir);
  if (n.size !== DEFAULT_PAGE_SIZE) sp.set("size", String(n.size));
  if (n.cursor) sp.set("cur", encodeCursor(n.cursor));
  if (n.cursor && n.side === "before") sp.set("side", "before");
  if (n.pos > 1) sp.set("pos", String(n.pos));
  const s = sp.toString();
  return s ? `/?${s}` : "/";
}

type Clause = { sql: string; values: unknown[] };

function ph(values: unknown[], value: unknown, cast?: "int"): string {
  values.push(value);
  const token = `$${values.length}`;
  return cast ? `${token}::${cast}` : token;
}

/** WHERE for filters and search. Unknown enum values become FALSE (zero rows, still parameterized). */
export function whereClause(p: CatalogParams): Clause {
  const values: unknown[] = [];
  const parts: string[] = [];
  if (p.q) {
    const pat = ph(values, likePattern(p.q));
    parts.push(`(o.name ILIKE ${pat} ESCAPE '\\' OR o.entity_id ILIKE ${pat} ESCAPE '\\')`);
  }
  if (p.kind) {
    if (/^[a-z][a-z0-9_]*$/.test(p.kind)) parts.push(`k.kind = ${ph(values, p.kind)}`);
    else parts.push("FALSE");
  }
  if (p.country) {
    if (/^[a-z]{2}$/.test(p.country)) parts.push(`o.country = ${ph(values, p.country)}`);
    else parts.push("FALSE");
  }
  if (p.admin1) {
    if (/^[a-z0-9-]{1,12}$/.test(p.admin1)) parts.push(`o.admin1 = ${ph(values, p.admin1)}`);
    else parts.push("FALSE");
  }
  if (p.status) {
    if (p.status === "active") parts.push("o.valid_to IS NULL");
    else if (p.status === "retired") parts.push("o.valid_to IS NOT NULL");
    else parts.push("FALSE");
  }
  if (p.label) {
    if ((LABELS as readonly string[]).includes(p.label)) parts.push(`o.label = ${ph(values, p.label)}::dex.org_label`);
    else parts.push("FALSE");
  }
  if (p.website) {
    if (p.website === "yes") parts.push("o.website IS NOT NULL");
    else if (p.website === "no") parts.push("o.website IS NULL");
    else parts.push("FALSE");
  }
  if (p.wikidata) {
    if (p.wikidata === "yes") parts.push("o.wikidata_q IS NOT NULL");
    else if (p.wikidata === "no") parts.push("o.wikidata_q IS NULL");
    else parts.push("FALSE");
  }
  // Church rows from migrations 0014–0017 store the tradition on dex.org.meta.
  if (p.denomination) {
    if (/^[a-z][a-z0-9_]{0,40}$/.test(p.denomination)) {
      parts.push(`o.meta->>'denomination' = ${ph(values, p.denomination)}`);
    } else parts.push("FALSE");
  }
  return { sql: parts.length ? parts.join(" AND ") : "TRUE", values };
}

function orderBy(sort: SortKey, dir: "asc" | "desc", reverse: boolean): string {
  const { expr, nullable } = SORT_EXPR[sort];
  const primary = reverse ? (dir === "asc" ? "DESC" : "ASC") : dir === "asc" ? "ASC" : "DESC";
  const nid = reverse ? "DESC" : "ASC";
  if (!nullable) return `${expr} ${primary}, o.nid ${nid}`;
  const flag = reverse ? "DESC" : "ASC";
  const nulls = reverse ? "NULLS FIRST" : "NULLS LAST";
  return `(${expr} IS NULL) ${flag}, ${expr} ${primary} ${nulls}, o.nid ${nid}`;
}

/** Keyset predicate. `after` is the next page in forward order; `before` is the previous page. */
export function keysetClause(p: CatalogParams, values: unknown[]): string | null {
  const cursor = p.cursor;
  if (!cursor) return null;
  const { expr, nullable, cast } = SORT_EXPR[p.sort];
  const nid = ph(values, cursor.nid, "int");
  const side = p.side;
  const dir = p.dir;

  if (nullable && cursor.v === null) {
    if (side === "after") return `(${expr} IS NULL AND o.nid > ${nid})`;
    return `(${expr} IS NOT NULL OR (${expr} IS NULL AND o.nid < ${nid}))`;
  }

  const bound = ph(values, cast === "int" ? Number(cursor.v) : cursor.v, cast);
  const gt = `${expr} > ${bound}`;
  const lt = `${expr} < ${bound}`;
  const sameAfter = `(${expr} = ${bound} AND o.nid > ${nid})`;
  const sameBefore = `(${expr} = ${bound} AND o.nid < ${nid})`;

  if (!nullable && dir === "asc" && side === "after") return `(${gt} OR ${sameAfter})`;
  if (!nullable && dir === "asc" && side === "before") return `(${lt} OR ${sameBefore})`;
  if (!nullable && dir === "desc" && side === "after") return `(${lt} OR ${sameAfter})`;
  if (!nullable && dir === "desc" && side === "before") return `(${gt} OR ${sameBefore})`;

  if (nullable && dir === "asc" && side === "after") return `(${gt} OR ${sameAfter} OR ${expr} IS NULL)`;
  if (nullable && dir === "asc" && side === "before") return `(${expr} IS NOT NULL AND (${lt} OR ${sameBefore}))`;
  if (nullable && dir === "desc" && side === "after") return `(${lt} OR ${sameAfter} OR ${expr} IS NULL)`;
  return `(${expr} IS NOT NULL AND (${gt} OR ${sameBefore}))`;
}

const PAGE_SELECT = `SELECT o.nid, o.entity_id, o.name, k.kind, k.label AS kind_label,
  trim(o.country::text) AS country, o.admin1, o.label::text AS label, o.valid_to`;

const FROM = `FROM dex.org o JOIN dex.kind k ON k.kid = o.kid`;

export function pageQuery(p: CatalogParams): Clause {
  const where = whereClause(p);
  const values = where.values.slice();
  const key = keysetClause(p, values);
  const reverse = p.side === "before" && p.cursor != null;
  const order = orderBy(p.sort, p.dir, reverse);
  const limit = ph(values, p.size + 1, "int");
  const filter = key ? `(${where.sql}) AND (${key})` : where.sql;
  return {
    sql: `${PAGE_SELECT} ${FROM} WHERE ${filter} ORDER BY ${order} LIMIT ${limit}`,
    values,
  };
}

export function matchedCountQuery(p: CatalogParams): Clause {
  const where = whereClause(p);
  return {
    sql: `SELECT count(*)::int AS n ${FROM} WHERE ${where.sql}`,
    values: where.values,
  };
}

export function totalCountQuery(): Clause {
  return { sql: `SELECT count(*)::int AS n FROM dex.org`, values: [] };
}

function num(v: unknown): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

function mapRow(r: Record<string, unknown>): CatalogRow {
  const admin1 = r.admin1 == null || String(r.admin1) === "" ? null : String(r.admin1);
  const label = r.label == null || String(r.label) === "" ? null : String(r.label);
  const valid = r.valid_to == null || r.valid_to === "" ? null : String(r.valid_to).slice(0, 10);
  return {
    nid: num(r.nid),
    entity_id: String(r.entity_id),
    name: String(r.name),
    kind: String(r.kind),
    kind_label: String(r.kind_label),
    country: String(r.country).trim(),
    admin1,
    label,
    valid_to: valid,
    status: valid == null ? "active" : "retired",
  };
}

export async function fetchCatalog(db: Queryable, p: CatalogParams): Promise<CatalogPage> {
  const matchedQ = matchedCountQuery(p);
  const pageQ = pageQuery(p);
  const [totalRows, matchedRows, pageRows] = await Promise.all([
    db.query(totalCountQuery().sql, []),
    db.query(matchedQ.sql, matchedQ.values),
    db.query(pageQ.sql, pageQ.values),
  ]);
  let rows = pageRows.map(mapRow);
  const probe = p.size + 1;
  let hasNext = false;
  let hasPrev = false;
  if (p.side === "before" && p.cursor) {
    hasPrev = rows.length === probe;
    if (hasPrev) rows = rows.slice(0, p.size);
    rows.reverse();
    hasNext = true;
  } else {
    hasNext = rows.length === probe;
    if (hasNext) rows = rows.slice(0, p.size);
    hasPrev = p.cursor != null;
  }
  return {
    rows,
    matched: num(matchedRows[0]?.n),
    total: num(totalRows[0]?.n),
    hasNext,
    hasPrev,
  };
}

export async function loadFacets(db: Queryable, country: string): Promise<{
  kinds: KindFacet[];
  countries: CountryFacet[];
  admin1s: string[];
  denominations: string[];
}> {
  const [kindRows, countryRows] = await Promise.all([
    db.query(`SELECT kind, family, label FROM dex.kind`),
    db.query(`SELECT trim(iso2::text) AS iso2, name FROM dex.country ORDER BY name`),
  ]);
  const kinds = kindRows
    .map((r) => ({ kind: String(r.kind), family: String(r.family), label: String(r.label) }))
    .sort((a, b) => familyRank(a.family) - familyRank(b.family) || a.label.localeCompare(b.label) || a.kind.localeCompare(b.kind));
  const countries = countryRows.map((r) => ({ iso2: String(r.iso2).trim(), name: String(r.name) }));
  let admin1s: string[] = [];
  if (/^[a-z]{2}$/.test(country)) {
    const rows = await db.query(
      `SELECT DISTINCT admin1 FROM dex.org WHERE country = $1 AND admin1 IS NOT NULL ORDER BY admin1 LIMIT 400`,
      [country],
    );
    admin1s = rows.map((r) => String(r.admin1));
  }
  const denominations = await loadDenominations(db);
  return { kinds, countries, admin1s, denominations };
}

/** Distinct dex.org.meta denomination values. Empty when the column or the church rows are absent. */
async function loadDenominations(db: Queryable): Promise<string[]> {
  const col = await db.query(
    `SELECT 1 AS ok FROM information_schema.columns
     WHERE table_schema = 'dex' AND table_name = 'org' AND column_name = 'meta'`,
  );
  if (!col.length) return [];
  const rows = await db.query(
    `SELECT DISTINCT meta->>'denomination' AS denomination
     FROM dex.org
     WHERE meta->>'denomination' IS NOT NULL AND btrim(meta->>'denomination') <> ''
     ORDER BY 1
     LIMIT 200`,
  );
  return rows.map((r) => String(r.denomination));
}

function familyRank(family: string): number {
  const i = FAMILIES.indexOf(family as (typeof FAMILIES)[number]);
  return i === -1 ? FAMILIES.length : i;
}

export function familyGroups(kinds: KindFacet[]): { family: string; kinds: KindFacet[] }[] {
  const out: { family: string; kinds: KindFacet[] }[] = [];
  for (const k of kinds) {
    const last = out[out.length - 1];
    if (!last || last.family !== k.family) out.push({ family: k.family, kinds: [k] });
    else last.kinds.push(k);
  }
  return out;
}
