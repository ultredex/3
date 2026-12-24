import type { Sql } from "./db";
import type { SourceRef } from "./db";

let changeReady: boolean | null = null;

export async function changeTableReady(sql: Sql): Promise<boolean> {
  if (changeReady !== null) return changeReady;
  const rows = await sql`SELECT to_regclass('dex.change') IS NOT NULL AS ok`;
  changeReady = Boolean(rows[0]?.ok);
  return changeReady;
}

export function resetChangeCache(): void {
  changeReady = null;
}

export async function writeChange(
  sql: Sql,
  args: {
    table: string;
    recordId: string;
    action: "insert" | "update" | "retire" | "unretire" | "retract" | "unretract";
    before?: unknown;
    after?: unknown;
    source: SourceRef;
    note?: string;
  },
): Promise<void> {
  if (!(await changeTableReady(sql))) return;
  await changeInsertSql(sql, args);
}

export function changeInsertSql(
  sql: Sql,
  args: {
    table: string;
    recordId: string;
    action: "insert" | "update" | "retire" | "unretire" | "retract" | "unretract";
    before?: unknown;
    after?: unknown;
    source: SourceRef;
    note?: string;
  },
) {
  return sql`
    INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
    VALUES (
      ${args.table},
      ${args.recordId},
      ${args.action},
      ${args.before == null ? null : JSON.stringify(args.before)}::jsonb,
      ${args.after == null ? null : JSON.stringify(args.after)}::jsonb,
      ${args.source.source_id},
      ${args.source.url},
      ${args.note ?? null}
    )`;
}

export function diff(before: Record<string, unknown>, after: Record<string, unknown>): { before: Record<string, unknown>; after: Record<string, unknown> } {
  const b: Record<string, unknown> = {};
  const a: Record<string, unknown> = {};
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  for (const k of keys) {
    const bv = before[k] ?? null;
    const av = after[k] ?? null;
    if (JSON.stringify(bv) !== JSON.stringify(av)) {
      b[k] = bv;
      a[k] = av;
    }
  }
  return { before: b, after: a };
}
