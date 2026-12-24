import type { Context } from "hono";
import type { AppEnv } from "./auth";
import { requireCsrf } from "./auth";
import { changeInsertSql, changeTableReady, diff } from "./change";
import { entityThenNid, getSql, likePattern, orgSourceLinkSql, resolveSource, writeTx, type SourceRef, type Sql } from "./db";
import { esc, html, layout } from "./html";
import { orgPrefixes, validateNewId } from "./ids";
import {
  IMAGE_ROLES,
  MSG,
  ORG_LABELS,
  admin1Error,
  entityIdFormatError,
  fairUsePublicError,
  idLabel,
  mapDbError,
  nameError,
  parseIntField,
  parseIsoDate,
  parseMeta,
  stableClone,
  websiteError,
  type FieldErrors,
} from "./org-validate";

const FAMILIES = ["government", "institution", "company", "place", "other"];

type Bag = { get(name: string): string | null; getAll(name: string): string[] };

type ImageDraft = {
  imageId: string;
  role: string;
  licenseId: string;
  isPublic: boolean;
  trademark: boolean;
  url: string;
  file: string;
  attribution: string;
  sourceUrl: string;
  licenseRaw: string;
  sha256: string;
  retrieved: string;
};

type OrgDraft = {
  entityId: string;
  name: string;
  brandName: boolean;
  kind: string;
  label: string;
  country: string;
  admin1: string;
  parentEntityId: string;
  parentQ: string;
  wikidataQ: string;
  iso3166_2: string;
  code: string;
  csch: string;
  cogPid6: string;
  website: string;
  description: string;
  validFrom: string;
  validTo: string;
  meta: string;
  cid: string;
  fs: string;
  sourceId: string;
  newSourceTitle: string;
  newSourceUrl: string;
  thumb: string;
  images: ImageDraft[];
  newImage: ImageDraft;
};

type KindOpt = { kind: string; family: string; label: string; idPrefix: string | null };
type CountryOpt = { iso2: string; name: string };
type SourceOpt = { sourceId: string; title: string | null };
type ParentHit = { entityId: string; name: string; country: string };
type SchemeOpt = { sch: number; scheme: string };
type ClassOpt = { cid: number; level: string | null; govStatus: string | null; govType: string | null };
type FlagOpt = { fs: number; flags: string };
type LicenseOpt = { licenseId: string; name: string };

type Refs = {
  kinds: KindOpt[];
  countries: CountryOpt[];
  admin1s: string[];
  sources: SourceOpt[];
  parents: ParentHit[];
  parentName: string | null;
  schemes: SchemeOpt[];
  classes: ClassOpt[];
  flags: FlagOpt[];
  licenses: LicenseOpt[];
};

type Derived = { nid: number; nPoints: string; nAreas: string; bbox: string } | null;

type ImageSnap = {
  image_id: number | null;
  role: string;
  license_id: string | null;
  public: boolean;
  is_trademark: boolean;
  url: string | null;
  file: string | null;
  attribution: string | null;
  source_url: string | null;
  license_raw: string | null;
  retrieved_at: string | null;
  thumb: boolean;
};

function bagOf(source: { getAll(name: string): Iterable<unknown> }): Bag {
  const all = (name: string) => [...source.getAll(name)].filter((v): v is string => typeof v === "string");
  return {
    get(name) {
      const values = all(name);
      if (!values.length) return null;
      return values[values.length - 1];
    },
    getAll: all,
  };
}

function str(bag: Bag, name: string): string {
  return (bag.get(name) ?? "").trim();
}

function flag(bag: Bag, name: string): boolean {
  const all = bag.getAll(name).map((v) => v.trim()).filter(Boolean);
  if (!all.length) return false;
  const v = all[all.length - 1];
  return v === "1" || v === "on" || v === "true";
}

function blankImage(imageId = ""): ImageDraft {
  return {
    imageId,
    role: "",
    licenseId: "",
    isPublic: false,
    trademark: false,
    url: "",
    file: "",
    attribution: "",
    sourceUrl: "",
    licenseRaw: "",
    sha256: "",
    retrieved: "",
  };
}

function imageFromBag(bag: Bag, prefix: string, imageId: string): ImageDraft {
  return {
    imageId,
    role: str(bag, `${prefix}role`),
    licenseId: str(bag, `${prefix}license_id`),
    isPublic: flag(bag, `${prefix}public`),
    trademark: flag(bag, `${prefix}is_trademark`),
    url: str(bag, `${prefix}url`),
    file: str(bag, `${prefix}file`),
    attribution: str(bag, `${prefix}attribution`),
    sourceUrl: str(bag, `${prefix}source_url`),
    licenseRaw: str(bag, `${prefix}license_raw`),
    sha256: str(bag, `${prefix}sha256`),
    retrieved: str(bag, `${prefix}retrieved_at`),
  };
}

function imageTouched(img: ImageDraft): boolean {
  return Boolean(img.role || img.licenseId || img.url || img.file || img.attribution || img.sourceUrl || img.licenseRaw || img.sha256 || img.retrieved);
}

export function draftFromBag(bag: Bag): OrgDraft {
  const ids = bag.getAll("img_id").map((s) => s.trim()).filter((s) => /^\d+$/.test(s)).slice(0, 40);
  return {
    entityId: str(bag, "entity_id"),
    name: str(bag, "name"),
    brandName: flag(bag, "brand_name"),
    kind: str(bag, "kind"),
    label: str(bag, "label"),
    country: str(bag, "country").toLowerCase(),
    admin1: str(bag, "admin1").toLowerCase(),
    parentEntityId: str(bag, "parent_entity_id"),
    parentQ: str(bag, "parent_q").slice(0, 80),
    wikidataQ: str(bag, "wikidata_q"),
    iso3166_2: str(bag, "iso_3166_2"),
    code: str(bag, "code"),
    csch: str(bag, "csch"),
    cogPid6: str(bag, "cog_pid6"),
    website: str(bag, "website"),
    description: str(bag, "description"),
    validFrom: str(bag, "valid_from"),
    validTo: str(bag, "valid_to"),
    meta: bag.get("meta")?.trim() ?? "",
    cid: str(bag, "cid"),
    fs: str(bag, "fs"),
    sourceId: str(bag, "source_id"),
    newSourceTitle: str(bag, "new_source_title"),
    newSourceUrl: str(bag, "new_source_url"),
    thumb: str(bag, "thumb"),
    images: ids.map((id) => imageFromBag(bag, `img_${id}_`, id)),
    newImage: imageFromBag(bag, "new_", ""),
  };
}

function dateOnly(v: unknown): string {
  if (v == null || v === "") return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(v));
  return m ? m[1] : String(v).slice(0, 10);
}

function asBool(v: unknown): boolean {
  return v === true || v === "t" || v === "true" || v === 1;
}

function asText(v: unknown): string {
  if (v == null) return "";
  return String(v).trim();
}

function metaText(v: unknown): string {
  if (v == null) return "";
  return JSON.stringify(stableClone(v), null, 2);
}

function flagsText(v: unknown): string {
  if (Array.isArray(v)) return v.map((x) => String(x)).join(", ");
  return String(v ?? "").replace(/^\{|\}$/g, "");
}

function emptyDraft(): OrgDraft {
  return {
    entityId: "",
    name: "",
    brandName: false,
    kind: "",
    label: "",
    country: "",
    admin1: "",
    parentEntityId: "",
    parentQ: "",
    wikidataQ: "",
    iso3166_2: "",
    code: "",
    csch: "",
    cogPid6: "",
    website: "",
    description: "",
    validFrom: "",
    validTo: "",
    meta: "",
    cid: "",
    fs: "",
    sourceId: "",
    newSourceTitle: "",
    newSourceUrl: "",
    thumb: "",
    images: [],
    newImage: blankImage(),
  };
}

function sqlFrom(c: Context<AppEnv>): Sql | Response {
  if (!c.env.DATABASE_URL) return html(layout("Not configured", `<p class="err">DATABASE_URL is not set on this Worker.</p>`), 500);
  return getSql(c.env.DATABASE_URL);
}

function isResponse(x: Sql | Response): x is Response {
  return x instanceof Response;
}

async function loadRefs(sql: Sql, draft: OrgDraft, selfEntityId: string | null): Promise<Refs> {
  const [kindRows, countryRows, sourceRows, schemeRows, classRows, flagRows, licenseRows] = await Promise.all([
    sql`SELECT kind, family, label, id_prefix FROM dex.kind`,
    sql`SELECT trim(iso2::text) AS iso2, name FROM dex.country ORDER BY name`,
    sql`SELECT source_id, title FROM dex.source ORDER BY source_id LIMIT 300`,
    sql`SELECT sch, scheme FROM dex.id_scheme ORDER BY scheme`,
    sql`SELECT cid, level, gov_status, gov_type FROM dex.org_class ORDER BY cid`,
    sql`SELECT fs, flags FROM dex.flagset ORDER BY fs LIMIT 200`,
    sql`SELECT license_id, name FROM dex.license ORDER BY license_id`,
  ]);
  const kinds: KindOpt[] = kindRows
    .map((r) => ({
      kind: String(r.kind),
      family: String(r.family),
      label: String(r.label),
      idPrefix: r.id_prefix == null ? null : String(r.id_prefix),
    }))
    .sort((a, b) => familyRank(a.family) - familyRank(b.family) || a.label.localeCompare(b.label) || a.kind.localeCompare(b.kind));
  const countries = countryRows.map((r) => ({ iso2: String(r.iso2).trim(), name: String(r.name) }));
  const admin1s = await loadAdmin1(sql, draft.country);
  let sources = sourceRows.map((r) => ({ sourceId: String(r.source_id), title: r.title == null ? null : String(r.title) }));
  if (draft.sourceId && !sources.some((s) => s.sourceId === draft.sourceId)) {
    const extra = await sql`SELECT source_id, title FROM dex.source WHERE source_id = ${draft.sourceId} LIMIT 1`;
    if (extra.length) sources = [{ sourceId: String(extra[0].source_id), title: extra[0].title == null ? null : String(extra[0].title) }, ...sources];
  }
  const parents = await loadParents(sql, draft.parentQ, selfEntityId);
  let parentName: string | null = null;
  if (draft.parentEntityId) {
    const hit = parents.find((p) => p.entityId === draft.parentEntityId);
    if (hit) parentName = hit.name;
    else {
      const rows = await sql`SELECT name FROM dex.org WHERE entity_id = ${draft.parentEntityId} LIMIT 1`;
      if (rows.length) parentName = String(rows[0].name);
    }
  }
  return {
    kinds,
    countries,
    admin1s,
    sources,
    parents,
    parentName,
    schemes: schemeRows.map((r) => ({ sch: Number(r.sch), scheme: String(r.scheme) })),
    classes: classRows.map((r) => ({
      cid: Number(r.cid),
      level: r.level == null ? null : String(r.level),
      govStatus: r.gov_status == null ? null : String(r.gov_status),
      govType: r.gov_type == null ? null : String(r.gov_type),
    })),
    flags: flagRows.map((r) => ({ fs: Number(r.fs), flags: flagsText(r.flags) })),
    licenses: licenseRows.map((r) => ({ licenseId: String(r.license_id), name: String(r.name) })),
  };
}

function familyRank(family: string): number {
  const i = FAMILIES.indexOf(family);
  return i === -1 ? FAMILIES.length : i;
}

async function loadAdmin1(sql: Sql, country: string): Promise<string[]> {
  if (!/^[a-z]{2}$/.test(country)) return [];
  const fromOrg = await sql`
    SELECT DISTINCT btrim(admin1) AS admin1
    FROM dex.org
    WHERE btrim(country::text) = ${country} AND admin1 IS NOT NULL AND btrim(admin1) <> ''
    ORDER BY 1
    LIMIT 400`;
  const set = new Set(fromOrg.map((r) => String(r.admin1)));
  const hasGeo = await sql`SELECT to_regclass('dex.geo_unit') IS NOT NULL AS ok`;
  if (hasGeo[0] && asBool(hasGeo[0].ok)) {
    const fromGeo = await sql`
      SELECT DISTINCT btrim(admin1) AS admin1
      FROM dex.geo_unit
      WHERE btrim(country::text) = ${country} AND admin1 IS NOT NULL AND btrim(admin1) <> ''
      ORDER BY 1
      LIMIT 400`;
    for (const r of fromGeo) set.add(String(r.admin1));
  }
  return [...set].sort();
}

async function loadParents(sql: Sql, q: string, selfEntityId: string | null): Promise<ParentHit[]> {
  if (!q) return [];
  const pat = likePattern(q);
  const rows = selfEntityId
    ? await sql`
        SELECT entity_id, name, trim(country::text) AS country
        FROM dex.org
        WHERE (name ILIKE ${pat} ESCAPE ${"\\"} OR entity_id ILIKE ${pat} ESCAPE ${"\\"})
          AND entity_id <> ${selfEntityId}
        ORDER BY name
        LIMIT 20`
    : await sql`
        SELECT entity_id, name, trim(country::text) AS country
        FROM dex.org
        WHERE name ILIKE ${pat} ESCAPE ${"\\"} OR entity_id ILIKE ${pat} ESCAPE ${"\\"}
        ORDER BY name
        LIMIT 20`;
  return rows.map((r) => ({ entityId: String(r.entity_id), name: String(r.name), country: String(r.country).trim() }));
}

type Existing = {
  nid: number;
  entityId: string;
  thumb: number | null;
  derived: Derived;
  row: Record<string, unknown>;
};

async function loadExisting(sql: Sql, id: string): Promise<Existing | null> {
  const o = await entityThenNid(
    id,
    () => sql`
      SELECT o.*, k.kind, k.family, k.label AS kind_label, s.source_id,
             p.entity_id AS parent_entity_id
      FROM dex.org o
      JOIN dex.kind k ON k.kid = o.kid
      JOIN dex.source s ON s.sid = o.src
      LEFT JOIN dex.org p ON p.nid = o.parent_nid
      WHERE o.entity_id = ${id}
      LIMIT 1`,
    () => sql`
      SELECT o.*, k.kind, k.family, k.label AS kind_label, s.source_id,
             p.entity_id AS parent_entity_id
      FROM dex.org o
      JOIN dex.kind k ON k.kid = o.kid
      JOIN dex.source s ON s.sid = o.src
      LEFT JOIN dex.org p ON p.nid = o.parent_nid
      WHERE o.nid = ${id}::integer
      LIMIT 1`,
  );
  if (!o) return null;
  const bbox = [o.map_bbox_xmin, o.map_bbox_ymin, o.map_bbox_xmax, o.map_bbox_ymax].map((v) => (v == null ? "—" : String(v))).join(", ");
  return {
    nid: Number(o.nid),
    entityId: String(o.entity_id),
    thumb: o.thumb_image_id == null ? null : Number(o.thumb_image_id),
    derived: {
      nid: Number(o.nid),
      nPoints: o.n_points == null ? "—" : String(o.n_points),
      nAreas: o.n_areas == null ? "—" : String(o.n_areas),
      bbox,
    },
    row: o,
  };
}

async function loadImages(sql: Sql, nid: number): Promise<ImageDraft[]> {
  const rows = await sql`
    SELECT image_id, role::text AS role, license_id, public, is_trademark, url, file,
           attribution, source_url, license_raw, sha256, retrieved_at
    FROM dex.image
    WHERE nid = ${nid}
    ORDER BY image_id`;
  return rows.map((r) => ({
    imageId: String(r.image_id),
    role: String(r.role),
    licenseId: asText(r.license_id),
    isPublic: asBool(r.public),
    trademark: asBool(r.is_trademark),
    url: asText(r.url),
    file: asText(r.file),
    attribution: asText(r.attribution),
    sourceUrl: asText(r.source_url),
    licenseRaw: asText(r.license_raw),
    sha256: asText(r.sha256),
    retrieved: dateOnly(r.retrieved_at),
  }));
}

function draftFromExisting(o: Record<string, unknown>, images: ImageDraft[]): OrgDraft {
  return {
    entityId: String(o.entity_id),
    name: String(o.name ?? ""),
    brandName: asBool(o.brand_name),
    kind: String(o.kind),
    label: asText(o.label),
    country: asText(o.country).toLowerCase(),
    admin1: asText(o.admin1).toLowerCase(),
    parentEntityId: asText(o.parent_entity_id),
    parentQ: "",
    wikidataQ: o.wikidata_q == null ? "" : String(o.wikidata_q),
    iso3166_2: asText(o.iso_3166_2),
    code: asText(o.code),
    csch: o.csch == null ? "" : String(o.csch),
    cogPid6: asText(o.cog_pid6),
    website: asText(o.website),
    description: asText(o.description),
    validFrom: dateOnly(o.valid_from),
    validTo: dateOnly(o.valid_to),
    meta: metaText(o.meta),
    cid: o.cid == null ? "" : String(o.cid),
    fs: o.fs == null ? "" : String(o.fs),
    sourceId: asText(o.source_id),
    newSourceTitle: "",
    newSourceUrl: "",
    thumb: o.thumb_image_id == null ? "" : String(o.thumb_image_id),
    images,
    newImage: blankImage(),
  };
}

type WriteImage = ImageDraft & { retrievedDate: string | null };

type OrgWrite = {
  entityId: string;
  name: string;
  brandName: boolean;
  kind: string;
  kid: number;
  label: string | null;
  country: string;
  admin1: string | null;
  parentNid: number | null;
  wikidataQ: number | null;
  iso3166_2: string | null;
  code: string | null;
  csch: number | null;
  cogPid6: string | null;
  website: string | null;
  description: string | null;
  validFrom: string | null;
  validTo: string | null;
  meta: unknown;
  cid: number | null;
  fs: number | null;
  images: WriteImage[];
  newImage: WriteImage | null;
  thumb: "" | "new" | number;
};

function sourceShape(draft: OrgDraft): FieldErrors {
  const errors: FieldErrors = {};
  const existing = draft.sourceId;
  const title = draft.newSourceTitle;
  const url = draft.newSourceUrl;
  if (existing && (title || url)) errors.source_id = MSG.sourceBoth;
  else if (!existing && (!title || !url)) errors.source_id = MSG.sourceNeed;
  else if (!existing && !/^https?:\/\//i.test(url)) errors.new_source_url = MSG.sourceUrl;
  return errors;
}

function imageErrors(img: ImageDraft, prefix: string, licenses: Set<string>): FieldErrors {
  const errors: FieldErrors = {};
  if (!(IMAGE_ROLES as readonly string[]).includes(img.role)) errors[`${prefix}role`] = MSG.role;
  if (img.licenseId && !licenses.has(img.licenseId)) errors[`${prefix}license_id`] = MSG.license;
  if (!img.url && !img.file) errors[`${prefix}url`] = MSG.imageLoc;
  const fair = fairUsePublicError({
    license_id: img.licenseId || null,
    isPublic: img.isPublic,
    trademark: img.trademark,
    role: img.role,
    url: img.url || null,
  });
  if (fair) errors[`${prefix}public`] = fair;
  const retrieved = parseIsoDate(img.retrieved);
  if (retrieved === "bad") errors[`${prefix}retrieved_at`] = MSG.retrieved;
  return errors;
}

async function parentCycle(sql: Sql, selfNid: number, parentNid: number): Promise<boolean> {
  let current: number | null = parentNid;
  for (let i = 0; i < 40 && current != null; i++) {
    if (current === selfNid) return true;
    const rows: Record<string, unknown>[] = await sql`SELECT parent_nid FROM dex.org WHERE nid = ${current} LIMIT 1`;
    if (!rows.length) return false;
    current = rows[0].parent_nid == null ? null : Number(rows[0].parent_nid);
  }
  return current != null;
}

async function taken(sql: Sql, column: "entity_id" | "wikidata_q" | "iso_3166_2" | "cog_pid6", value: string | number, selfNid: number | null): Promise<boolean> {
  let rows: Record<string, unknown>[];
  if (column === "entity_id") {
    rows = await sql`SELECT nid FROM dex.org WHERE entity_id = ${value} AND (${selfNid}::int IS NULL OR nid <> ${selfNid}) LIMIT 1`;
  } else if (column === "wikidata_q") {
    rows = await sql`SELECT nid FROM dex.org WHERE wikidata_q = ${value} AND (${selfNid}::int IS NULL OR nid <> ${selfNid}) LIMIT 1`;
  } else if (column === "iso_3166_2") {
    rows = await sql`SELECT nid FROM dex.org WHERE iso_3166_2 = ${value} AND (${selfNid}::int IS NULL OR nid <> ${selfNid}) LIMIT 1`;
  } else {
    rows = await sql`SELECT nid FROM dex.org WHERE cog_pid6 = ${value} AND (${selfNid}::int IS NULL OR nid <> ${selfNid}) LIMIT 1`;
  }
  return rows.length > 0;
}

async function prepare(sql: Sql, draft: OrgDraft, existing: Existing | null): Promise<{ errors: FieldErrors; write?: OrgWrite }> {
  const errors: FieldErrors = {};
  const selfNid = existing?.nid ?? null;
  const entityId = draft.entityId.trim();
  const name = draft.name.trim();
  if (!entityId) errors.entity_id = MSG.entityRequired;
  const nameErr = nameError(name);
  if (nameErr) errors.name = nameErr;
  if (!draft.kind) errors.kind = MSG.kindRequired;
  const fmt = draft.kind ? entityIdFormatError(draft.kind, entityId) : null;
  if (fmt) errors.entity_id = fmt;
  const country = draft.country.trim().toLowerCase();
  if (!/^[a-z]{2}$/.test(country)) errors.country = MSG.countryShape;
  const admin1 = draft.admin1.trim().toLowerCase() || null;
  const adminErr = admin1Error(country, admin1);
  if (adminErr) errors.admin1 = adminErr;
  const website = draft.website.trim() || null;
  const webErr = websiteError(website);
  if (webErr) errors.website = webErr;
  if (draft.label && !(ORG_LABELS as readonly string[]).includes(draft.label)) errors.label = MSG.label;
  const from = parseIsoDate(draft.validFrom);
  const to = parseIsoDate(draft.validTo);
  if (from === "bad") errors.valid_from = MSG.dateFrom;
  if (to === "bad") errors.valid_to = MSG.dateTo;
  if (from !== "bad" && to !== "bad" && from && to && to < from) errors.valid_to = MSG.dates;
  const wiki = parseIntField(draft.wikidataQ, 32);
  if (!wiki.ok) errors.wikidata_q = MSG.wikiInt;
  const csch = parseIntField(draft.csch, 16);
  if (!csch.ok) errors.csch = MSG.schemeInt;
  const cid = parseIntField(draft.cid, 16);
  if (!cid.ok) errors.cid = MSG.classInt;
  const fs = parseIntField(draft.fs, 16);
  if (!fs.ok) errors.fs = MSG.flagsInt;
  const meta = parseMeta(draft.meta);
  if (!meta.ok) errors.meta = MSG.meta;
  const code = draft.code.trim() || null;
  if (code && csch.ok && csch.value == null) errors.csch = MSG.code;
  Object.assign(errors, sourceShape(draft));

  const licenses = new Set((await sql`SELECT license_id FROM dex.license`).map((r) => String(r.license_id)));
  const images: WriteImage[] = [];
  for (const img of draft.images) {
    const prefix = `img_${img.imageId}_`;
    const found = existing
      ? await sql`SELECT image_id FROM dex.image WHERE image_id = ${Number(img.imageId)} AND nid = ${existing.nid} LIMIT 1`
      : [];
    if (!existing || !found.length) {
      errors[prefix + "role"] = MSG.image;
      continue;
    }
    Object.assign(errors, imageErrors(img, prefix, licenses));
    const retrieved = parseIsoDate(img.retrieved);
    images.push({ ...img, retrievedDate: retrieved === "bad" ? null : retrieved });
  }
  let newImage: WriteImage | null = null;
  if (imageTouched(draft.newImage)) {
    Object.assign(errors, imageErrors(draft.newImage, "new_", licenses));
    const retrieved = parseIsoDate(draft.newImage.retrieved);
    newImage = { ...draft.newImage, retrievedDate: retrieved === "bad" ? null : retrieved };
  }
  if (draft.thumb === "new" && !newImage) errors.thumb = MSG.thumbNew;
  if (draft.thumb && draft.thumb !== "new" && !draft.images.some((img) => img.imageId === draft.thumb)) errors.thumb = MSG.thumb;

  const needPrefix = !existing || entityId !== existing.entityId;
  if (entityId && !fmt && needPrefix) {
    const prefixes = await orgPrefixes(sql);
    const idErr = validateNewId(entityId, prefixes, "entity_id");
    if (idErr) errors.entity_id = errors.entity_id || idErr;
  }

  let kid = 0;
  if (draft.kind) {
    const k = await sql`SELECT kid FROM dex.kind WHERE kind = ${draft.kind} LIMIT 1`;
    if (!k.length) errors.kind = MSG.kind;
    else kid = Number(k[0].kid);
  }
  if (/^[a-z]{2}$/.test(country)) {
    const ctry = await sql`SELECT 1 AS ok FROM dex.country WHERE trim(iso2::text) = ${country} LIMIT 1`;
    if (!ctry.length) errors.country = MSG.country;
  }
  let parentNid: number | null = null;
  if (draft.parentEntityId) {
    const p = await sql`SELECT nid FROM dex.org WHERE entity_id = ${draft.parentEntityId} LIMIT 1`;
    if (!p.length) errors.parent_entity_id = MSG.parent;
    else {
      parentNid = Number(p[0].nid);
      if (selfNid != null && parentNid === selfNid) errors.parent_entity_id = MSG.self;
      else if (selfNid != null && await parentCycle(sql, selfNid, parentNid)) errors.parent_entity_id = MSG.cycle;
    }
  }
  if (entityId && !errors.entity_id && await taken(sql, "entity_id", entityId, selfNid)) errors.entity_id = MSG.entityDup;
  if (wiki.ok && wiki.value != null && await taken(sql, "wikidata_q", wiki.value, selfNid)) errors.wikidata_q = MSG.wikiDup;
  const iso = draft.iso3166_2.trim() || null;
  if (iso && await taken(sql, "iso_3166_2", iso, selfNid)) errors.iso_3166_2 = MSG.isoDup;
  const cog = draft.cogPid6.trim() || null;
  if (cog && await taken(sql, "cog_pid6", cog, selfNid)) errors.cog_pid6 = MSG.cogDup;
  if (draft.sourceId && !errors.source_id) {
    const s = await sql`SELECT 1 AS ok FROM dex.source WHERE source_id = ${draft.sourceId} LIMIT 1`;
    if (!s.length) errors.source_id = MSG.source;
  }
  if (csch.ok && csch.value != null) {
    const row = await sql`SELECT 1 AS ok FROM dex.id_scheme WHERE sch = ${csch.value} LIMIT 1`;
    if (!row.length) errors.csch = MSG.scheme;
  }
  if (cid.ok && cid.value != null) {
    const row = await sql`SELECT 1 AS ok FROM dex.org_class WHERE cid = ${cid.value} LIMIT 1`;
    if (!row.length) errors.cid = MSG.class;
  }
  if (fs.ok && fs.value != null) {
    const row = await sql`SELECT 1 AS ok FROM dex.flagset WHERE fs = ${fs.value} LIMIT 1`;
    if (!row.length) errors.fs = MSG.flags;
  }

  if (Object.keys(errors).length) return { errors };
  const thumb: OrgWrite["thumb"] = draft.thumb === "new" ? "new" : draft.thumb ? Number(draft.thumb) : "";
  return {
    errors,
    write: {
      entityId,
      name,
      brandName: draft.brandName,
      kind: draft.kind,
      kid,
      label: draft.label || null,
      country,
      admin1,
      parentNid,
      wikidataQ: wiki.ok ? wiki.value : null,
      iso3166_2: iso,
      code,
      csch: csch.ok ? csch.value : null,
      cogPid6: cog,
      website,
      description: draft.description.trim() || null,
      validFrom: from === "bad" ? null : from,
      validTo: to === "bad" ? null : to,
      meta: meta.ok ? (meta.value == null ? null : stableClone(meta.value)) : null,
      cid: cid.ok ? cid.value : null,
      fs: fs.ok ? fs.value : null,
      images,
      newImage,
      thumb,
    },
  };
}

function snapImage(img: WriteImage | ImageDraft, retrieved: string | null, thumb: boolean): ImageSnap {
  return {
    image_id: img.imageId ? Number(img.imageId) : null,
    role: img.role,
    license_id: img.licenseId || null,
    public: img.isPublic,
    is_trademark: img.trademark,
    url: img.url || null,
    file: img.file || null,
    attribution: img.attribution || null,
    source_url: img.sourceUrl || null,
    license_raw: img.licenseRaw || null,
    retrieved_at: retrieved,
    thumb,
  };
}

function recordOf(w: OrgWrite, srcSid: number, images: ImageSnap[]): Record<string, unknown> {
  return {
    entity_id: w.entityId,
    name: w.name,
    brand_name: w.brandName,
    kind: w.kind,
    label: w.label,
    country: w.country,
    admin1: w.admin1,
    parent_nid: w.parentNid,
    wikidata_q: w.wikidataQ,
    iso_3166_2: w.iso3166_2,
    code: w.code,
    csch: w.csch,
    cog_pid6: w.cogPid6,
    website: w.website,
    description: w.description,
    valid_from: w.validFrom,
    valid_to: w.validTo,
    meta: w.meta,
    cid: w.cid,
    fs: w.fs,
    src: srcSid,
    images,
  };
}

function imageInsert(txn: Sql, nid: number | null, img: WriteImage) {
  if (nid == null) {
    return txn`
      INSERT INTO dex.image (nid, role, url, file, license_id, license_raw, attribution, source_url, sha256, public, is_trademark, retrieved_at)
      VALUES (
        currval('dex.org_nid_seq'),
        ${img.role}::dex.image_role,
        ${img.url || null},
        ${img.file || null},
        ${img.licenseId || null},
        ${img.licenseRaw || null},
        ${img.attribution || null},
        ${img.sourceUrl || null},
        ${img.sha256 || null},
        ${img.isPublic},
        ${img.trademark},
        ${img.retrievedDate}
      )`;
  }
  return txn`
    INSERT INTO dex.image (nid, role, url, file, license_id, license_raw, attribution, source_url, sha256, public, is_trademark, retrieved_at)
    VALUES (
      ${nid},
      ${img.role}::dex.image_role,
      ${img.url || null},
      ${img.file || null},
      ${img.licenseId || null},
      ${img.licenseRaw || null},
      ${img.attribution || null},
      ${img.sourceUrl || null},
      ${img.sha256 || null},
      ${img.isPublic},
      ${img.trademark},
      ${img.retrievedDate}
    )`;
}

function imageUpdate(txn: Sql, nid: number, img: WriteImage) {
  return txn`
    UPDATE dex.image SET
      role = ${img.role}::dex.image_role,
      url = ${img.url || null},
      file = ${img.file || null},
      license_id = ${img.licenseId || null},
      license_raw = ${img.licenseRaw || null},
      attribution = ${img.attribution || null},
      source_url = ${img.sourceUrl || null},
      sha256 = ${img.sha256 || null},
      public = ${img.isPublic},
      is_trademark = ${img.trademark},
      retrieved_at = ${img.retrievedDate}
    WHERE image_id = ${Number(img.imageId)} AND nid = ${nid}`;
}

async function persist(sql: Sql, existing: Existing | null, w: OrgWrite, source: SourceRef, before: Record<string, unknown> | null, after: Record<string, unknown>): Promise<void> {
  const ready = await changeTableReady(sql);
  const metaJson = w.meta == null ? null : JSON.stringify(w.meta);
  const knownThumb = typeof w.thumb === "number" ? w.thumb : null;
  await writeTx(sql, (txn) => {
    const qs: unknown[] = [];
    if (!existing) {
      qs.push(txn`
        INSERT INTO dex.org (
          entity_id, name, brand_name, country, admin1, parent_nid, wikidata_q, iso_3166_2, code, website,
          description, valid_from, valid_to, meta, kid, src, label, cid, fs, csch, cog_pid6, thumb_image_id
        ) VALUES (
          ${w.entityId}, ${w.name}, ${w.brandName}, ${w.country}, ${w.admin1}, ${w.parentNid}, ${w.wikidataQ},
          ${w.iso3166_2}, ${w.code}, ${w.website}, ${w.description}, ${w.validFrom}, ${w.validTo},
          ${metaJson}::jsonb, ${w.kid}, ${source.sid}, ${w.label}::dex.org_label, ${w.cid}, ${w.fs}, ${w.csch},
          ${w.cogPid6}, ${knownThumb}
        )
        RETURNING nid, entity_id`);
      qs.push(txn`
        INSERT INTO dex.org_source (nid, sid, ord)
        SELECT currval('dex.org_nid_seq'), ${source.sid}, 1
        WHERE NOT EXISTS (
          SELECT 1 FROM dex.org_source s WHERE s.nid = currval('dex.org_nid_seq') AND s.sid = ${source.sid}
        )`);
    } else {
      qs.push(txn`
        UPDATE dex.org SET
          entity_id = ${w.entityId}, name = ${w.name}, brand_name = ${w.brandName}, country = ${w.country},
          admin1 = ${w.admin1}, parent_nid = ${w.parentNid}, wikidata_q = ${w.wikidataQ}, iso_3166_2 = ${w.iso3166_2},
          code = ${w.code}, website = ${w.website}, description = ${w.description}, valid_from = ${w.validFrom},
          valid_to = ${w.validTo}, meta = ${metaJson}::jsonb, kid = ${w.kid}, src = ${source.sid},
          label = ${w.label}::dex.org_label, cid = ${w.cid}, fs = ${w.fs}, csch = ${w.csch}, cog_pid6 = ${w.cogPid6},
          thumb_image_id = ${knownThumb}
        WHERE nid = ${existing.nid}`);
      qs.push(orgSourceLinkSql(txn, existing.nid, source.sid));
    }
    const nid = existing?.nid ?? null;
    for (const img of w.images) qs.push(imageUpdate(txn, existing!.nid, img));
    if (w.newImage) qs.push(imageInsert(txn, nid, w.newImage));
    if (w.thumb === "new") {
      if (nid == null) {
        qs.push(txn`
          UPDATE dex.org SET thumb_image_id = currval('dex.image_image_id_seq')
          WHERE nid = currval('dex.org_nid_seq')`);
      } else {
        qs.push(txn`
          UPDATE dex.org SET thumb_image_id = currval('dex.image_image_id_seq')
          WHERE nid = ${nid}`);
      }
    }
    if (ready) {
      if (!existing) {
        qs.push(changeInsertSql(txn, { table: "org", recordId: w.entityId, action: "insert", after, source }));
      } else {
        const ch = diff(before ?? {}, after);
        const action = before?.valid_to && !after.valid_to ? "unretire" : !before?.valid_to && after.valid_to ? "retire" : "update";
        if (Object.keys(ch.after).length) {
          qs.push(changeInsertSql(txn, {
            table: "org",
            recordId: w.entityId,
            action,
            before: ch.before,
            after: ch.after,
            source,
          }));
        }
      }
    }
    return qs;
  });
}

const FORM_CSS = `<style>
  .form-grid { display:grid; grid-template-columns:1fr 1fr; gap:0 1rem; }
  .span2 { grid-column:1 / -1; }
  .field-err { color:#800; font-size:.9rem; margin:.15rem 0 .4rem; }
  input[aria-invalid="true"], select[aria-invalid="true"], textarea[aria-invalid="true"] { border-color:#b20; }
  .check { display:flex; align-items:center; gap:.45rem; font-weight:600; margin:.7rem 0 .2rem; }
  .check input { width:auto; }
  .picks { list-style:none; padding:0; margin:.3rem 0 .6rem; }
  .picks button { display:block; width:100%; text-align:left; background:#fff; color:#122; border:1px solid var(--line); margin:.25rem 0; }
  .img-card { border:1px solid var(--line); border-radius:8px; padding:.6rem .8rem; margin:.6rem 0; }
  .top-actions { display:flex; gap:.6rem; flex-wrap:wrap; align-items:center; }
  .row button { flex: 0 0 auto; }
  @media (max-width: 720px) {
    .form-grid { grid-template-columns:1fr; }
    .span2 { grid-column:auto; }
    header { flex-direction:column; align-items:flex-start; }
  }
</style>`;

function field(label: string, name: string, control: string, errors: FieldErrors, opts?: { hint?: string; span?: boolean }): string {
  const err = errors[name];
  return `<div class="${opts?.span ? "span2" : ""}">
    <label for="${esc(name)}">${label}</label>
    ${control}
    ${opts?.hint ? `<p class="muted">${opts.hint}</p>` : ""}
    ${err ? `<p class="field-err" id="err-${esc(name)}">${esc(err)}</p>` : ""}
  </div>`;
}

function invalid(errors: FieldErrors, name: string): string {
  return errors[name] ? ` aria-invalid="true" aria-describedby="err-${esc(name)}"` : "";
}

function imageFields(prefix: string, img: ImageDraft, refs: Refs, errors: FieldErrors, thumbValue: string, thumb: string): string {
  const roles = [`<option value="">—</option>`]
    .concat(IMAGE_ROLES.map((role) => `<option value="${role}"${img.role === role ? " selected" : ""}>${role}</option>`))
    .join("");
  const licenses = [`<option value="">—</option>`]
    .concat(refs.licenses.map((l) => `<option value="${esc(l.licenseId)}"${img.licenseId === l.licenseId ? " selected" : ""}>${esc(l.name)} (${esc(l.licenseId)})</option>`))
    .join("");
  const id = img.imageId ? `<input type="hidden" name="img_id" value="${esc(img.imageId)}">` : "";
  return `<div class="img-card">
    ${id}
    <div class="form-grid">
      ${field("role", `${prefix}role`, `<select id="${esc(prefix)}role" name="${esc(prefix)}role"${invalid(errors, `${prefix}role`)}>${roles}</select>`, errors)}
      ${field("license_id", `${prefix}license_id`, `<select id="${esc(prefix)}license_id" name="${esc(prefix)}license_id"${invalid(errors, `${prefix}license_id`)}>${licenses}</select>`, errors)}
      <label class="check"><input type="checkbox" name="${esc(prefix)}public" value="1"${img.isPublic ? " checked" : ""}> public</label>
      ${errors[`${prefix}public`] ? `<p class="field-err" id="err-${esc(prefix)}public">${esc(errors[`${prefix}public`])}</p>` : ""}
      <label class="check"><input type="checkbox" name="${esc(prefix)}is_trademark" value="1"${img.trademark ? " checked" : ""}> is_trademark</label>
      ${field("url", `${prefix}url`, `<input id="${esc(prefix)}url" name="${esc(prefix)}url" value="${esc(img.url)}" placeholder="https://…"${invalid(errors, `${prefix}url`)}>`, errors, { hint: "url or file. A public fair-use image must be an https:// trademark logo." })}
      ${field("file", `${prefix}file`, `<input id="${esc(prefix)}file" name="${esc(prefix)}file" value="${esc(img.file)}" placeholder="Commons file name"${invalid(errors, `${prefix}file`)}>`, errors)}
      ${field("attribution", `${prefix}attribution`, `<input id="${esc(prefix)}attribution" name="${esc(prefix)}attribution" value="${esc(img.attribution)}">`, errors)}
      ${field("source_url", `${prefix}source_url`, `<input id="${esc(prefix)}source_url" name="${esc(prefix)}source_url" value="${esc(img.sourceUrl)}">`, errors)}
      ${field("license_raw", `${prefix}license_raw`, `<input id="${esc(prefix)}license_raw" name="${esc(prefix)}license_raw" value="${esc(img.licenseRaw)}">`, errors)}
      ${field("sha256", `${prefix}sha256`, `<input id="${esc(prefix)}sha256" name="${esc(prefix)}sha256" value="${esc(img.sha256)}" class="mono">`, errors)}
      ${field("retrieved_at", `${prefix}retrieved_at`, `<input id="${esc(prefix)}retrieved_at" name="${esc(prefix)}retrieved_at" type="date" value="${esc(img.retrieved)}"${invalid(errors, `${prefix}retrieved_at`)}>`, errors)}
      <label class="check"><input type="radio" name="thumb" value="${esc(thumbValue)}"${thumb === thumbValue ? " checked" : ""}> Use as thumbnail</label>
    </div>
  </div>`;
}

function renderForm(opts: {
  mode: "create" | "edit";
  originalId: string | null;
  draft: OrgDraft;
  refs: Refs;
  errors: FieldErrors;
  csrf: string;
  derived: Derived;
  extras: string;
}): string {
  const { draft, refs, errors } = opts;
  const action = opts.mode === "create" ? "/org/new" : `/org/${encodeURIComponent(opts.originalId || draft.entityId)}`;
  const post = opts.mode === "create" ? "/org" : action;
  const groups: string[] = [];
  for (const k of refs.kinds) {
    const last = groups[groups.length - 1];
    const opt = `<option value="${esc(k.kind)}"${draft.kind === k.kind ? " selected" : ""}>${esc(k.label)} (${esc(k.kind)})</option>`;
    if (!last || !last.startsWith(`<optgroup label="${esc(k.family)}"`)) groups.push(`<optgroup label="${esc(k.family)}">${opt}`);
    else groups[groups.length - 1] = last + opt;
  }
  const kindOpts = groups.map((g) => g + "</optgroup>").join("");
  const countryOpts = [`<option value="">—</option>`]
    .concat(refs.countries.map((c) => `<option value="${esc(c.iso2)}"${draft.country === c.iso2 ? " selected" : ""}>${esc(c.name)} (${esc(c.iso2)})</option>`))
    .join("");
  const labelOpts = [`<option value="">—</option>`]
    .concat(ORG_LABELS.map((l) => `<option value="${l}"${draft.label === l ? " selected" : ""}>${l}</option>`))
    .join("");
  const schemeOpts = [`<option value="">—</option>`]
    .concat(refs.schemes.map((s) => `<option value="${s.sch}"${draft.csch === String(s.sch) ? " selected" : ""}>${esc(idLabel(s.scheme))} (${esc(s.scheme)})</option>`))
    .join("");
  const classOpts = [`<option value="">—</option>`]
    .concat(refs.classes.map((c) => {
      const text = [c.level, c.govStatus, c.govType].filter(Boolean).join(" / ") || String(c.cid);
      return `<option value="${c.cid}"${draft.cid === String(c.cid) ? " selected" : ""}>${esc(text)}</option>`;
    }))
    .join("");
  const flagOpts = [`<option value="">—</option>`]
    .concat(refs.flags.map((f) => `<option value="${f.fs}"${draft.fs === String(f.fs) ? " selected" : ""}>${esc(f.flags)}</option>`))
    .join("");
  const adminList = refs.admin1s.map((a) => `<option value="${esc(a)}">`).join("");
  const picks = refs.parents
    .map((p) => `<li><button type="submit" formmethod="get" formaction="${esc(action)}" name="pick_parent" value="${esc(p.entityId)}" formnovalidate>${esc(p.name)} <span class="mono">${esc(p.entityId)}</span> · ${esc(p.country)}</button></li>`)
    .join("");
  const summary = Object.entries(errors)
    .map(([, msg]) => `<li>${esc(msg)}</li>`)
    .join("");
  const derived = opts.derived
    ? `<p class="muted">nid ${esc(opts.derived.nid)} · n_points ${esc(opts.derived.nPoints)} · n_areas ${esc(opts.derived.nAreas)} · map bbox ${esc(opts.derived.bbox)}. Map counts are maintained by the profile-map refresh and are not edited here.</p>`
    : "";
  const images = draft.images.map((img) => imageFields(`img_${img.imageId}_`, img, refs, errors, img.imageId, draft.thumb)).join("");
  return `${FORM_CSS}
    <h2>${opts.mode === "create" ? "Add org" : esc(draft.name || "Edit org")}</h2>
    ${derived}
    ${summary ? `<div class="err"><ul>${summary}</ul></div>` : ""}
    <form method="post" action="${esc(post)}" autocomplete="off">
      <input type="hidden" name="csrf" value="${esc(opts.csrf)}">
      <p class="top-actions"><button type="submit">Save</button> <a class="btn secondary" href="/">Back to orgs</a></p>
      <div class="card">
        <div class="form-grid">
          ${field("Name", "name", `<input id="name" name="name" required value="${esc(draft.name)}"${invalid(errors, "name")}>`, errors)}
          <div><label class="check"><input id="brand_name" type="checkbox" name="brand_name" value="1"${draft.brandName ? " checked" : ""}> brand_name</label></div>
          ${field("Entity ID", "entity_id", `<input id="entity_id" name="entity_id" required class="mono" value="${esc(draft.entityId)}" spellcheck="false"${invalid(errors, "entity_id")}>`, errors, { hint: "Profile identifiers: wikidata, ipeds, lei, usd. Company, brand, nonprofit, organization, fund, and institution need wikidata:Q123, usd: and 36 lowercase hex digits or dashes, ipeds:123456, or lei: and 20 uppercase letters or digits." })}
          ${field("Kind", "kind", `<select id="kind" name="kind" required${invalid(errors, "kind")}>${kindOpts}</select>`, errors, { hint: "dex.kind, grouped by family." })}
          ${field("label", "label", `<select id="label" name="label"${invalid(errors, "label")}>${labelOpts}</select>`, errors, { hint: "incorporated, sovereign, or unincorporated." })}
          ${field("Country", "country", `<select id="country" name="country" required${invalid(errors, "country")}>${countryOpts}</select>`, errors, { hint: "dex.country." })}
          ${field("admin1", "admin1", `<input id="admin1" name="admin1" list="admin1-list" value="${esc(draft.admin1)}" placeholder="us-ny" autocapitalize="off" spellcheck="false"${invalid(errors, "admin1")}><datalist id="admin1-list">${adminList}</datalist>`, errors, { hint: "Lowercase ISO 3166-2 for the chosen country, such as us-ny. The list is only that country. Set the country, then Refresh lists." })}
          <div class="span2">
            <label for="parent_q">Part of</label>
            <p class="muted">Parent. Search by name, choose a match, or enter the parent entity_id.${refs.parentName ? ` Current: ${esc(refs.parentName)}.` : ""}</p>
            <div class="row">
              <input id="parent_q" name="parent_q" value="${esc(draft.parentQ)}" placeholder="Search by name">
              <button type="submit" formmethod="get" formaction="${esc(action)}" name="find" value="1" formnovalidate>Refresh lists</button>
            </div>
            ${picks ? `<ul class="picks">${picks}</ul>` : draft.parentQ ? `<p class="muted">No names match.</p>` : ""}
            <input id="parent_entity_id" name="parent_entity_id" class="mono" value="${esc(draft.parentEntityId)}" placeholder="nation:us"${invalid(errors, "parent_entity_id")}>
            ${errors.parent_entity_id ? `<p class="field-err" id="err-parent_entity_id">${esc(errors.parent_entity_id)}</p>` : ""}
          </div>
          ${field(idLabel("wikidata"), "wikidata_q", `<input id="wikidata_q" name="wikidata_q" inputmode="numeric" value="${esc(draft.wikidataQ)}" placeholder="30"${invalid(errors, "wikidata_q")}>`, errors, { hint: "wikidata_q, the Q number as an integer." })}
          ${field(idLabel("iso3166_2"), "iso_3166_2", `<input id="iso_3166_2" name="iso_3166_2" class="mono" value="${esc(draft.iso3166_2)}"${invalid(errors, "iso_3166_2")}>`, errors, { hint: "iso_3166_2." })}
          ${field("code", "code", `<input id="code" name="code" value="${esc(draft.code)}"${invalid(errors, "code")}>`, errors)}
          ${field("Code scheme", "csch", `<select id="csch" name="csch"${invalid(errors, "csch")}>${schemeOpts}</select>`, errors, { hint: "csch. Required when code is set." })}
          ${field(idLabel("cog_pid6"), "cog_pid6", `<input id="cog_pid6" name="cog_pid6" class="mono" value="${esc(draft.cogPid6)}"${invalid(errors, "cog_pid6")}>`, errors, { hint: "cog_pid6." })}
          ${field("Website", "website", `<input id="website" name="website" value="${esc(draft.website)}" placeholder="https://"${invalid(errors, "website")}>`, errors, { hint: "Must start with http:// or https://." })}
          ${field("About", "description", `<textarea id="description" name="description"${invalid(errors, "description")}>${esc(draft.description)}</textarea>`, errors, { span: true, hint: "description." })}
          ${field("valid_from", "valid_from", `<input id="valid_from" name="valid_from" type="date" value="${esc(draft.validFrom)}"${invalid(errors, "valid_from")}>`, errors)}
          ${field("valid_to", "valid_to", `<input id="valid_to" name="valid_to" type="date" value="${esc(draft.validTo)}"${invalid(errors, "valid_to")}>`, errors, { hint: "Empty means the org is current. A date retires it." })}
          ${field("Class", "cid", `<select id="cid" name="cid"${invalid(errors, "cid")}>${classOpts}</select>`, errors, { hint: "cid, dex.org_class." })}
          ${field("Flags", "fs", `<select id="fs" name="fs"${invalid(errors, "fs")}>${flagOpts}</select>`, errors, { hint: "fs, dex.flagset." })}
          ${field("meta", "meta", `<textarea id="meta" name="meta" class="mono"${invalid(errors, "meta")}>${esc(draft.meta)}</textarea>`, errors, { span: true, hint: "JSON object, or empty." })}
        </div>
      </div>
      <fieldset class="card">
        <legend><strong>Source (src)</strong></legend>
        <p class="muted">Stored on the org as src and cited on the audit entry. Pick an existing source_id, or add a new title and URL.</p>
        <label for="source_id">Existing source_id</label>
        <input id="source_id" name="source_id" list="source-suggest" value="${esc(draft.sourceId)}" autocomplete="off"${invalid(errors, "source_id")}>
        <datalist id="source-suggest">${refs.sources.map((s) => `<option value="${esc(s.sourceId)}">${esc(s.title || "")}</option>`).join("")}</datalist>
        ${errors.source_id ? `<p class="field-err" id="err-source_id">${esc(errors.source_id)}</p>` : ""}
        <label for="new_source_title">New source title</label>
        <input id="new_source_title" name="new_source_title" value="${esc(draft.newSourceTitle)}">
        <label for="new_source_url">New source URL</label>
        <input id="new_source_url" name="new_source_url" value="${esc(draft.newSourceUrl)}" placeholder="https://…"${invalid(errors, "new_source_url")}>
        ${errors.new_source_url ? `<p class="field-err" id="err-new_source_url">${esc(errors.new_source_url)}</p>` : ""}
      </fieldset>
      <fieldset class="card">
        <legend><strong>Logos and images</strong></legend>
        <p class="muted">dex.image. A fair-use image can be public only when is_trademark is set, role is logo, and url starts with https://. A private fair-use row is allowed.</p>
        ${errors.thumb ? `<p class="field-err">${esc(errors.thumb)}</p>` : ""}
        <label class="check"><input type="radio" name="thumb" value=""${draft.thumb === "" ? " checked" : ""}> No thumbnail</label>
        ${images}
        <h3>Add an image</h3>
        ${imageFields("new_", draft.newImage, refs, errors, "new", draft.thumb)}
      </fieldset>
      <p><button type="submit">Save</button></p>
    </form>
    ${opts.extras}`;
}

function csrfField(token: string): string {
  return `<input type="hidden" name="csrf" value="${esc(token)}">`;
}

function sourceFields(): string {
  return `<label>Existing source_id</label>
    <input name="source_id" autocomplete="off">
    <label>New source title</label>
    <input name="new_source_title">
    <label>New source URL</label>
    <input name="new_source_url" placeholder="https://…">`;
}

async function renderExtras(sql: Sql, org: Existing, csrf: string): Promise<string> {
  const nid = org.nid;
  const entityId = org.entityId;
  const rels = await sql`
    SELECT r.relation::text AS relation, r.child_nid, r.parent_nid,
           c.entity_id AS child_id, c.name AS child_name,
           p.entity_id AS parent_id, p.name AS parent_name
    FROM dex.org_relation r
    JOIN dex.org c ON c.nid = r.child_nid
    JOIN dex.org p ON p.nid = r.parent_nid
    WHERE r.child_nid = ${nid} OR r.parent_nid = ${nid}
    ORDER BY r.relation, c.name
    LIMIT 50`;
  const locs = await sql`
    SELECT loc_id, role::text AS role, name, address, location_key, retracted
    FROM dex.org_location WHERE nid = ${nid} ORDER BY loc_id LIMIT 50`;
  const sources = await sql`
    SELECT s.source_id, s.title, s.url
    FROM dex.org_source os JOIN dex.source s ON s.sid = os.sid
    WHERE os.nid = ${nid} ORDER BY os.ord`;
  const changes = (await changeTableReady(sql))
    ? await sql`SELECT at, action, source_id, note FROM dex.change WHERE table_name = 'org' AND record_id = ${entityId} ORDER BY at DESC LIMIT 10`
    : [];
  const relRows = rels.map((r) => {
    const other = Number(r.child_nid) === nid
      ? { id: r.parent_id, name: r.parent_name, dir: "parent" }
      : { id: r.child_id, name: r.child_name, dir: "child" };
    return `<tr><td>${esc(r.relation)}</td><td>${esc(other.dir)}</td><td><a href="/org/${esc(encodeURIComponent(String(other.id)))}">${esc(other.name)}</a></td><td class="mono">${esc(other.id)}</td></tr>`;
  }).join("");
  const locForms = locs.map((l) => {
    const action = l.retracted ? "unretract" : "retract";
    const label = l.retracted ? "Un-retract" : "Retract";
    const cls = l.retracted ? "" : "danger";
    return `<form method="post" action="/org/${esc(encodeURIComponent(entityId))}/location/${esc(l.loc_id)}/${action}" class="card">
      ${csrfField(csrf)}
      <p class="muted">${esc(l.role)} · ${esc(l.address)} · ${esc(l.location_key)}</p>
      ${sourceFields()}
      <p><button class="${cls}" type="submit">${label} this location</button></p>
    </form>`;
  }).join("");
  const srcRows = sources.map((s) => `<tr><td class="mono">${esc(s.source_id)}</td><td>${esc(s.title)}</td><td>${s.url ? `<a href="${esc(s.url)}" rel="noopener noreferrer">${esc(s.url)}</a>` : ""}</td></tr>`).join("");
  const chRows = changes.map((s) => `<tr><td>${esc(s.at)}</td><td>${esc(s.action)}</td><td class="mono">${esc(s.source_id)}</td><td>${esc(s.note)}</td></tr>`).join("");
  const retired = Boolean(org.row.valid_to);
  const today = new Date().toISOString().slice(0, 10);
  return `
    <div class="card">
      <h3>Retire</h3>
      ${retired
        ? `<form method="post" action="/org/${esc(encodeURIComponent(entityId))}/unretire">${csrfField(csrf)}${sourceFields()}<p><button type="submit">Un-retire (clear valid_to)</button></p></form>`
        : `<form method="post" action="/org/${esc(encodeURIComponent(entityId))}/retire">${csrfField(csrf)}<label>valid_to</label><input type="date" name="valid_to" required value="${today}">${sourceFields()}<p><button class="danger" type="submit">Retire</button></p></form>`}
    </div>
    <div class="card"><h3>Relations</h3>${rels.length ? `<table><thead><tr><th>relation</th><th>dir</th><th>name</th><th>id</th></tr></thead><tbody>${relRows}</tbody></table>` : `<p class="muted">None.</p>`}</div>
    <div class="card"><h3>Locations</h3>${locs.length ? locForms : `<p class="muted">None.</p>`}</div>
    <div class="card"><h3>Sources</h3>${sources.length ? `<table><thead><tr><th>source_id</th><th>title</th><th>url</th></tr></thead><tbody>${srcRows}</tbody></table>` : `<p class="muted">None.</p>`}</div>
    ${changes.length ? `<div class="card"><h3>Recent changes</h3><table><thead><tr><th>at</th><th>action</th><th>source</th><th>note</th></tr></thead><tbody>${chRows}</tbody></table></div>` : ""}`;
}

async function show(c: Context<AppEnv>, sql: Sql, mode: "create" | "edit", existing: Existing | null, draft: OrgDraft, errors: FieldErrors, status: number): Promise<Response> {
  const refs = await loadRefs(sql, draft, existing?.entityId ?? null);
  const extras = existing ? await renderExtras(sql, existing, c.get("csrf")) : "";
  const body = renderForm({
    mode,
    originalId: existing?.entityId ?? null,
    draft,
    refs,
    errors,
    csrf: c.get("csrf"),
    derived: existing?.derived ?? null,
    extras,
  });
  const title = mode === "create" ? "Add org" : String(existing?.row.name ?? "Org");
  return html(layout(title, body, { authed: true, wide: true }), status);
}

function roundTrip(sp: URLSearchParams): boolean {
  return sp.has("find") || sp.has("pick_parent") || sp.has("entity_id");
}

export async function orgFormGet(c: Context<AppEnv>, id: string | null): Promise<Response> {
  const db = sqlFrom(c);
  if (isResponse(db)) return db;
  const sp = new URL(c.req.url).searchParams;
  if (!id) {
    const draft = roundTrip(sp) ? draftFromBag(bagOf(sp)) : emptyDraft();
    if (sp.get("pick_parent")) draft.parentEntityId = sp.get("pick_parent")!.trim();
    return show(c, db, "create", null, draft, {}, 200);
  }
  const existing = await loadExisting(db, id);
  if (!existing) return html(layout("Not found", `<p class="err">No org with that id.</p>`, { authed: true }), 404);
  let draft: OrgDraft;
  if (roundTrip(sp)) {
    draft = draftFromBag(bagOf(sp));
    if (sp.get("pick_parent")) draft.parentEntityId = sp.get("pick_parent")!.trim();
  } else {
    draft = draftFromExisting(existing.row, await loadImages(db, existing.nid));
  }
  return show(c, db, "edit", existing, draft, {}, 200);
}

function beforeRecord(existing: Existing, images: ImageDraft[]): Record<string, unknown> {
  const o = existing.row;
  const thumbId = existing.thumb == null ? "" : String(existing.thumb);
  return {
    entity_id: String(o.entity_id),
    name: String(o.name ?? ""),
    brand_name: asBool(o.brand_name),
    kind: String(o.kind),
    label: asText(o.label) || null,
    country: asText(o.country).toLowerCase(),
    admin1: asText(o.admin1).toLowerCase() || null,
    parent_nid: o.parent_nid == null ? null : Number(o.parent_nid),
    wikidata_q: o.wikidata_q == null ? null : Number(o.wikidata_q),
    iso_3166_2: asText(o.iso_3166_2) || null,
    code: asText(o.code) || null,
    csch: o.csch == null ? null : Number(o.csch),
    cog_pid6: asText(o.cog_pid6) || null,
    website: asText(o.website) || null,
    description: asText(o.description) || null,
    valid_from: dateOnly(o.valid_from) || null,
    valid_to: dateOnly(o.valid_to) || null,
    meta: o.meta == null ? null : stableClone(o.meta),
    cid: o.cid == null ? null : Number(o.cid),
    fs: o.fs == null ? null : Number(o.fs),
    src: Number(o.src),
    images: images.map((img) => snapImage(img, img.retrieved || null, img.imageId === thumbId)),
  };
}

export async function orgFormPost(c: Context<AppEnv>, id: string | null): Promise<Response> {
  const form = await c.req.formData();
  const csrfErr = await requireCsrf(c, form);
  if (csrfErr) return html(layout("Error", `<p class="err">${esc(csrfErr)}</p>`, { authed: true }), 403);
  const db = sqlFrom(c);
  if (isResponse(db)) return db;
  const draft = draftFromBag(bagOf(form));
  const existing = id ? await loadExisting(db, id) : null;
  if (id && !existing) return html(layout("Not found", `<p class="err">No org with that id.</p>`, { authed: true }), 404);
  const prepared = await prepare(db, draft, existing);
  if (!prepared.write) return show(c, db, id ? "edit" : "create", existing, draft, prepared.errors, 400);
  const src = await resolveSource(db, form);
  if (src.error || !src.source) {
    const key = src.error === MSG.sourceUrl ? "new_source_url" : "source_id";
    return show(c, db, id ? "edit" : "create", existing, draft, { [key]: src.error || MSG.sourceNeed }, 400);
  }
  const source = src.source;
  const w = prepared.write;
  const thumbId = typeof w.thumb === "number" ? String(w.thumb) : "";
  const afterImages = [
    ...w.images.map((img) => snapImage(img, img.retrievedDate, img.imageId === thumbId)),
    ...(w.newImage ? [snapImage(w.newImage, w.newImage.retrievedDate, w.thumb === "new")] : []),
  ];
  const after = recordOf(w, source.sid, afterImages);
  const before = existing ? beforeRecord(existing, await loadImages(db, existing.nid)) : null;
  try {
    await persist(db, existing, w, source, before, after);
  } catch (err) {
    return show(c, db, id ? "edit" : "create", existing, draft, mapDbError(err), 400);
  }
  return c.redirect(`/org/${encodeURIComponent(w.entityId)}`, 303);
}
