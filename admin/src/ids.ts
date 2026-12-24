import type { Sql } from "./db";

function splitPrefixes(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw.split("/").map((s) => s.trim()).filter(Boolean);
}

export async function orgPrefixes(sql: Sql): Promise<string[]> {
  const kinds = await sql`SELECT id_prefix FROM dex.kind WHERE id_prefix IS NOT NULL`;
  const set = new Set<string>();
  for (const r of kinds) for (const p of splitPrefixes(String(r.id_prefix))) set.add(p.endsWith(":") ? p : p + ":");
  // Two-level forms already included when present (muni:place:, town:cousub:).
  return [...set].sort((a, b) => b.length - a.length);
}

export async function personPrefixes(sql: Sql): Promise<string[]> {
  const rows = await sql`
    SELECT DISTINCT (regexp_match(person_id, '^([A-Za-z][A-Za-z0-9_-]*:)+'))[1] AS prefix
    FROM dex.person
    WHERE person_id LIKE '%:%'`;
  const set = new Set<string>(["ocd-person:", "fec:", "bioguide:", "cand:", "wikidata:"]);
  for (const r of rows) if (r.prefix) set.add(String(r.prefix));
  return [...set].sort((a, b) => b.length - a.length);
}

export function matchingPrefix(id: string, prefixes: string[]): string | null {
  const s = id.trim();
  for (const p of prefixes) if (s.startsWith(p) && s.length > p.length) return p;
  return null;
}

export function validateNewId(id: string, prefixes: string[], label: string): string | null {
  const s = id.trim();
  if (!s) return `${label} is required.`;
  if (/\s/.test(s)) return `${label} cannot contain spaces.`;
  if (!matchingPrefix(s, prefixes)) {
    return `${label} must use an existing prefix (e.g. ${prefixes.slice(0, 8).join(", ")}). New prefixes are not allowed.`;
  }
  return null;
}
