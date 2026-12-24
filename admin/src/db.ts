import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

export type Sql = NeonQueryFunction<false, false>;

type SqlFactory = (databaseUrl: string) => Sql;

const neonFactory: SqlFactory = (databaseUrl) =>
  neon(databaseUrl, { fetchOptions: { cache: "no-store" } }) as Sql;

let sqlFactory: SqlFactory = neonFactory;

export function getSql(databaseUrl: string): Sql {
  return sqlFactory(databaseUrl);
}

/** Tests point this at PGlite. Production leaves it unset. */
export function setSqlFactory(next: SqlFactory | null): void {
  sqlFactory = next ?? neonFactory;
}

const INT4_MAX = "2147483647";

/**
 * dex.org.nid is integer (int4). An all-digit id that fits can be compared with
 * `nid = $1::integer` (the cast is on the parameter, so the primary key applies).
 * A longer digit string is not a nid; casting it would error instead of missing.
 */
function integerNid(id: string): string | null {
  if (!/^[0-9]+$/.test(id)) return null;
  const digits = id.replace(/^0+/, "") || "0";
  if (digits.length > INT4_MAX.length) return null;
  if (digits.length === INT4_MAX.length && digits > INT4_MAX) return null;
  return id;
}

/**
 * Positive int4 route id (geo unit_id, org_location.loc_id). Same digit and
 * range rules as integerNid, and 0 is not an id. Floats, signs, and trailing
 * junk never reach a cast.
 */
export function positiveInt4(id: string): number | null {
  const nid = integerNid(id);
  if (nid == null) return null;
  const digits = nid.replace(/^0+/, "") || "0";
  if (digits === "0") return null;
  const n = Number(digits);
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}

/**
 * entity_id equality first (unique index). nid equality only after a miss, and only
 * when the id is an all-digit int4. `entity_id = $1 OR nid::text = $1` cannot use either index.
 */
export async function entityThenNid<T>(
  id: string,
  byEntityId: () => PromiseLike<readonly T[]>,
  byNid: () => PromiseLike<readonly T[]>,
): Promise<T | undefined> {
  const byEntity = await byEntityId();
  if (byEntity.length) return byEntity[0];
  if (integerNid(id) == null) return undefined;
  const byNidRows = await byNid();
  return byNidRows[0];
}

export function likePattern(q: string): string {
  return `%${q.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_")}%`;
}

export type SourceRef = { source_id: string; sid: number; url: string | null };

export async function resolveSource(
  sql: Sql,
  form: FormData,
): Promise<{ source?: SourceRef; error?: string }> {
  const existing = String(form.get("source_id") || "").trim();
  const title = String(form.get("new_source_title") || "").trim();
  const url = String(form.get("new_source_url") || "").trim();
  if (existing && (title || url)) {
    return { error: "Pick an existing source or create a new one, not both." };
  }
  if (existing) {
    const rows = await sql`SELECT source_id, sid, url FROM dex.source WHERE source_id = ${existing} LIMIT 1`;
    if (!rows.length) return { error: "Unknown source_id." };
    const r = rows[0] as SourceRef;
    return { source: { source_id: r.source_id, sid: Number(r.sid), url: r.url } };
  }
  if (!title || !url) return { error: "Every change needs a source: pick an existing source_id, or give a new title and URL." };
  if (!/^https?:\/\//i.test(url)) return { error: "New source URL must start with http:// or https://." };
  const rows = await sql`
    INSERT INTO dex.source (source_id, title, url, retrieved_at)
    VALUES (
      ${"editor:" + crypto.randomUUID()},
      ${title},
      ${url},
      CURRENT_DATE
    )
    RETURNING source_id, sid, url`;
  const r = rows[0] as SourceRef;
  return { source: { source_id: r.source_id, sid: Number(r.sid), url: r.url } };
}

export async function nextOrd(sql: Sql, table: "org" | "person", id: number, sid: number): Promise<number> {
  if (table === "org") {
    const rows = await sql`SELECT COALESCE(MAX(ord), 0) + 1 AS n FROM dex.org_source WHERE nid = ${id}`;
    return Number(rows[0].n);
  }
  const rows = await sql`SELECT COALESCE(MAX(ord), 0) + 1 AS n FROM dex.person_source WHERE pid = ${id}`;
  return Number(rows[0].n);
}

export async function bumpSequences(sql: Sql): Promise<void> {
  await sql`SELECT setval('dex.org_nid_seq', (SELECT GREATEST(max(nid), (SELECT last_value FROM dex.org_nid_seq)) FROM dex.org))`;
  await sql`SELECT setval('dex.person_pid_seq', (SELECT GREATEST(max(pid), (SELECT last_value FROM dex.person_pid_seq)) FROM dex.person))`;
  await sql`SELECT setval('dex.source_sid_seq', (SELECT GREATEST(max(sid), (SELECT last_value FROM dex.source_sid_seq)) FROM dex.source))`;
}

export type TxSql = Sql;

export async function writeTx(sql: Sql, build: (txn: Sql) => unknown[]): Promise<unknown[]> {
  const txnFn = (sql as Sql & { transaction: (fn: (txn: Sql) => unknown[]) => Promise<unknown[]> }).transaction;
  return txnFn(build);
}

export function orgSourceLinkSql(sql: Sql, nid: number, sid: number) {
  return sql`
    INSERT INTO dex.org_source (nid, sid, ord)
    SELECT ${nid}, ${sid}, COALESCE((SELECT MAX(ord) FROM dex.org_source s WHERE s.nid = ${nid}), 0) + 1
    WHERE NOT EXISTS (SELECT 1 FROM dex.org_source s WHERE s.nid = ${nid} AND s.sid = ${sid})`;
}

export function personSourceLinkSql(sql: Sql, pid: number, sid: number) {
  return sql`
    INSERT INTO dex.person_source (pid, sid, ord)
    SELECT ${pid}, ${sid}, COALESCE((SELECT MAX(ord) FROM dex.person_source s WHERE s.pid = ${pid}), 0) + 1
    WHERE NOT EXISTS (SELECT 1 FROM dex.person_source s WHERE s.pid = ${pid} AND s.sid = ${sid})`;
}
