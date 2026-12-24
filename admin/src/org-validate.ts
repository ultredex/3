/**
 * Server-side checks for a dex.org record and its dex.image rows.
 * These mirror the live constraints (migrations/0001_init.sql, 0002_slim.sql,
 * and 0028_fair_use_logo_public.sql). The database remains the backstop;
 * mapDbError turns those failures into the same messages.
 *
 * Identifier labels match the public profile in app/src/web/main.ts (ID_LABEL).
 */

export const COMPANY_LIKE = ["company", "brand", "nonprofit", "organization", "fund", "institution"] as const;

/** The org_id_check trigger predicate, unchanged. */
export const ENTITY_ID_RE = /^(wikidata:Q[0-9]+|usd:[0-9a-f-]{36}|ipeds:[0-9]{6}|lei:[0-9A-Z]{20})$/;

/** Same shape as dex.postal_code.admin1 and the org.admin1 convention (us-ny). */
export const ADMIN1_RE = /^[a-z]{2}-[a-z0-9]{1,3}$/;

/** dex.org website check: website IS NULL OR website ~* '^https?://'. */
export const WEBSITE_RE = /^https?:\/\//i;

export const ORG_LABELS = ["incorporated", "sovereign", "unincorporated"] as const;
export const IMAGE_ROLES = ["seal", "flag", "logo", "photo", "icon"] as const;

/** Copied from app/src/web/main.ts ID_LABEL. The profile prints the scheme key otherwise. */
export const ID_LABEL: Record<string, string> = {
  cog_pid6: "Census of Governments ID",
  sec_ticker: "SEC ticker",
  fec_2: "FEC",
  fec_3: "FEC",
  genc_2: "GENC 2-letter code",
  genc_3: "GENC 3-letter code",
  iso3166_2: "ISO 3166-2",
};

export function idLabel(scheme: string): string {
  return ID_LABEL[scheme] ?? scheme;
}

export const MSG = {
  entityRequired: "entity_id is required.",
  entityFormat: "This kind needs a wikidata:Q…, usd:…, ipeds:…, or lei:… id.",
  wikidataId: "wikidata ids must look like wikidata:Q123 (Q and digits).",
  usdId: "usd ids must be usd: followed by exactly 36 lowercase hex digits or dashes.",
  ipedsId: "ipeds ids must be ipeds: followed by exactly 6 digits.",
  leiId: "lei ids must be lei: followed by exactly 20 uppercase letters or digits.",
  entityDup: "That entity_id already exists.",
  wikiDup: "That wikidata Q number is already used.",
  wikiInt: "wikidata must be the Q number as an integer.",
  isoDup: "That ISO 3166-2 code is already used.",
  cogDup: "That Census of Governments ID is already used.",
  website: "Website must start with http:// or https://.",
  dates: "valid_to must be on or after valid_from.",
  dateFrom: "valid_from must be YYYY-MM-DD.",
  dateTo: "valid_to must be YYYY-MM-DD.",
  name: "Name is required.",
  code: "A code needs a code scheme (csch).",
  fair: "A fair-use image can be public only when is_trademark is set, role is logo, and url starts with https://.",
  country: "Country is not in dex.country.",
  countryShape: "Country must be a 2-letter lowercase ISO code.",
  kind: "Unknown kind.",
  kindRequired: "Kind is required.",
  parent: "Unknown parent.",
  self: "An org cannot be its own parent.",
  cycle: "That parent would make a cycle.",
  source: "Unknown source_id.",
  sourceBoth: "Pick an existing source or create a new one, not both.",
  sourceNeed: "Every change needs a source: pick an existing source_id, or give a new title and URL.",
  sourceUrl: "New source URL must start with http:// or https://.",
  label: "Label must be incorporated, sovereign, or unincorporated.",
  admin1: "admin1 must be a lowercase ISO 3166-2 code like us-ny.",
  meta: "meta must be JSON.",
  role: "Role must be seal, flag, logo, photo, or icon.",
  license: "Unknown license.",
  imageLoc: "Enter a url or a file name.",
  retrieved: "Retrieved date must be YYYY-MM-DD.",
  thumb: "Choose a thumbnail from this org's images.",
  thumbNew: "Add an image before using it as the thumbnail.",
  class: "Unknown class.",
  flags: "Unknown flag set.",
  scheme: "Unknown code scheme.",
  schemeInt: "Code scheme must be an id from the list.",
  classInt: "Class must be an id from the list.",
  flagsInt: "Flags must be an id from the list.",
  image: "Unknown image.",
  rejected: "The database rejected this record. Nothing was saved.",
};

export type FieldErrors = Record<string, string>;

export function entityIdFormatError(kind: string, entityId: string): string | null {
  if (!(COMPANY_LIKE as readonly string[]).includes(kind)) return null;
  if (ENTITY_ID_RE.test(entityId)) return null;
  if (entityId.startsWith("wikidata:")) return MSG.wikidataId;
  if (entityId.startsWith("usd:")) return MSG.usdId;
  if (entityId.startsWith("ipeds:")) return MSG.ipedsId;
  if (entityId.startsWith("lei:")) return MSG.leiId;
  return MSG.entityFormat;
}

export function websiteError(website: string | null): string | null {
  if (website == null || website === "") return null;
  if (!WEBSITE_RE.test(website)) return MSG.website;
  return null;
}

/** admin1 has no foreign key. It must match the org's dex.country code (us + us-ny). */
export function admin1Error(country: string, admin1: string | null): string | null {
  if (admin1 == null || admin1 === "") return null;
  if (!ADMIN1_RE.test(admin1)) return MSG.admin1;
  const cc = country.trim().toLowerCase();
  if (!/^[a-z]{2}$/.test(cc) || !admin1.startsWith(`${cc}-`)) {
    return `admin1 must belong to the chosen country (${cc || "??"}-…).`;
  }
  return null;
}

export function nameError(name: string): string | null {
  if (name.trim().length < 1) return MSG.name;
  return null;
}

/** Returns the date, null when empty, or "bad". */
export function parseIsoDate(raw: string): string | null | "bad" {
  const s = raw.trim();
  if (!s) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return "bad";
  const y = Number(s.slice(0, 4));
  const m = Number(s.slice(5, 7));
  const d = Number(s.slice(8, 10));
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return "bad";
  return s;
}

export function parseIntField(raw: string, bits: 16 | 32): { ok: true; value: number | null } | { ok: false } {
  const s = raw.trim();
  if (!s) return { ok: true, value: null };
  if (!/^-?\d+$/.test(s)) return { ok: false };
  const n = Number(s);
  const max = bits === 16 ? 32767 : 2147483647;
  const min = bits === 16 ? -32768 : -2147483648;
  if (!Number.isSafeInteger(n) || n < min || n > max) return { ok: false };
  return { ok: true, value: n };
}

export function parseMeta(raw: string): { ok: true; value: unknown } | { ok: false } {
  const s = raw.trim();
  if (!s) return { ok: true, value: null };
  try {
    return { ok: true, value: JSON.parse(s) };
  } catch {
    return { ok: false };
  }
}

export function stableClone(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((v) => stableClone(v));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      out[key] = stableClone((value as Record<string, unknown>)[key]);
    }
    return out;
  }
  return value;
}

export type FairUseInput = {
  license_id: string | null;
  isPublic: boolean;
  trademark: boolean;
  role: string;
  url: string | null;
};

/**
 * migrations/0028_fair_use_logo_public.sql:
 * a fair-use row may be public only when is_trademark, role is logo,
 * and url starts with https:// (case-sensitive, same as starts_with).
 * A non-public fair-use row is allowed. Any other license, including null, is unchanged.
 */
export function fairUsePublicError(img: FairUseInput): string | null {
  if (img.license_id !== "fair-use") return null;
  if (!img.isPublic) return null;
  const url = img.url ?? "";
  if (img.trademark && img.role === "logo" && url.startsWith("https://")) return null;
  return MSG.fair;
}

function constraintName(message: string, explicit?: string): string {
  if (explicit) return explicit;
  return /constraint "([^"]+)"/.exec(message)?.[1] ?? "";
}

/** Map a Postgres error from the org/image write to inline field messages. */
export function mapDbError(err: unknown): FieldErrors {
  const e = err as { code?: string; message?: string; constraint?: string; constraint_name?: string };
  const message = String(e?.message ?? err ?? "");
  const code = String(e?.code ?? "");
  const name = constraintName(message, e?.constraint || e?.constraint_name);
  if (name === "org_website_check" || (code === "23514" && /website/i.test(message) && /https/i.test(message))) {
    return { website: MSG.website };
  }
  if (name === "org_check") return { valid_to: MSG.dates };
  if (name === "org_name_check") return { name: MSG.name };
  if (name === "org_code_check") return { csch: MSG.code };
  if (name === "image_check1") return { new_public: MSG.fair };
  if (name === "org_entity_id_key" || (code === "23505" && /entity_id/i.test(message + name))) return { entity_id: MSG.entityDup };
  if (name === "org_wikidata_q_key" || (code === "23505" && /wikidata_q/i.test(name + message))) return { wikidata_q: MSG.wikiDup };
  if (name === "org_iso_3166_2_key" || (code === "23505" && /iso_3166_2/i.test(name + message))) return { iso_3166_2: MSG.isoDup };
  if (name === "org_cog_pid6_key" || (code === "23505" && /cog_pid6/i.test(name + message))) return { cog_pid6: MSG.cogDup };
  if (name === "org_country_fkey") return { country: MSG.country };
  if (name === "org_kid_fkey") return { kind: MSG.kind };
  if (name === "org_src_fkey") return { source_id: MSG.source };
  if (name === "org_parent_nid_fkey") return { parent_entity_id: MSG.parent };
  if (name === "org_csch_fkey") return { csch: MSG.scheme };
  if (name === "org_cid_fkey") return { cid: MSG.class };
  if (name === "org_fs_fkey") return { fs: MSG.flags };
  if (name === "image_license_id_fkey") return { new_license_id: MSG.license };
  if (code === "P0001" && /company-like|wikidata:\/usd:\/ipeds:\/lei:/i.test(message)) return { entity_id: MSG.entityFormat };
  if (code === "23502") return { _form: "A required field is missing." };
  return { _form: MSG.rejected };
}
