import type { Queryable } from "./catalog";
import { entityThenNid } from "./db";
import { esc } from "./html";
import { idLabel, idLinkHtml, profileIdentifiers } from "./profile-labels";

export const CHILD_LIMIT = 100;
export const CHANGE_LIMIT = 10;

const GROUP_FIELDS: Record<string, string[]> = {
  identity: ["name", "brand_name", "entity_id", "wikidata_q", "label"],
  location: ["country", "admin1", "iso_3166_2"],
  web: ["website", "description"],
  validity: ["valid_from", "valid_to"],
  source: ["src"],
};

const GROUP_TITLE: Record<string, string> = {
  identity: "Identity",
  location: "Location",
  web: "Web",
  validity: "Validity",
  source: "Source and audit",
  record: "Record",
};

export type DetailRow = { name: string; html: string };

export type OrgImage = {
  role: string;
  licenseId: string | null;
  isPublic: boolean;
  trademark: boolean;
  url: string | null;
};

export type OrgChange = {
  at: string;
  action: string;
  sourceId: string | null;
  note: string | null;
};

export type OrgDetail = {
  name: string;
  entityId: string;
  status: "active" | "retired" | null;
  groups: { id: string; title: string; rows: DetailRow[] }[];
  identifiers: { scheme: string; value: string }[];
  parent: { entityId: string; name: string } | null;
  parentMissing: boolean;
  children: { entityId: string; name: string }[];
  childCount: number;
  imagesReady: boolean;
  images: OrgImage[];
  changesReady: boolean;
  changes: OrgChange[];
};

type Column = { name: string; dataType: string; udt: string };

function isIdent(name: string): boolean {
  return /^[a-z_][a-z0-9_]*$/.test(name);
}

function quoteIdent(name: string): string {
  if (!isIdent(name)) throw new Error("unexpected column");
  return `"${name}"`;
}

function isTrue(v: unknown): boolean {
  return v === true || v === "t" || v === "true" || v === 1;
}

function asInt(v: unknown): number | null {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isInteger(n) ? n : null;
}

function asText(v: unknown): string | null {
  if (v == null) return null;
  const s = String(v).trim();
  return s === "" ? null : s;
}

function dateText(v: unknown, dateOnly: boolean): string {
  if (v instanceof Date) {
    if (dateOnly) {
      const y = v.getUTCFullYear();
      const m = String(v.getUTCMonth() + 1).padStart(2, "0");
      const d = String(v.getUTCDate()).padStart(2, "0");
      return `${y}-${m}-${d}`;
    }
    return v.toISOString();
  }
  const s = String(v);
  if (dateOnly) {
    const m = /^(\d{4}-\d{2}-\d{2})/.exec(s);
    if (m) return m[1];
  }
  return s;
}

function dash(): string {
  return `<span class="muted">—</span>`;
}

function linkOrText(raw: string): string {
  const v = raw.trim();
  if (/^https?:\/\/\S+$/i.test(v)) {
    return `<a href="${esc(v)}" target="_blank" rel="noopener noreferrer">${esc(v)}</a>`;
  }
  return esc(raw);
}

function groupOf(name: string): string {
  for (const [id, fields] of Object.entries(GROUP_FIELDS)) {
    if (fields.includes(name)) return id;
  }
  return "record";
}

type FormatCtx = {
  countryName: string | null;
  sourceId: string | null;
  sourceTitle: string | null;
  sourceUrl: string | null;
};

function formatValue(name: string, value: unknown, dataType: string, ctx: FormatCtx): string {
  if (typeof value === "boolean" || dataType === "boolean") {
    if (value == null) return dash();
    return isTrue(value) ? "true" : "false";
  }
  if (value == null || value === "") return dash();
  if (dataType === "date" || name === "valid_from" || name === "valid_to") return esc(dateText(value, true));
  if (dataType === "timestamp with time zone" || dataType === "timestamp without time zone") return esc(dateText(value, false));
  if (dataType === "jsonb" || dataType === "json" || dataType === "ARRAY") {
    const text = typeof value === "string" ? value : JSON.stringify(value, null, 2);
    return `<pre class="meta">${esc(text)}</pre>`;
  }
  if (name === "country") {
    const code = esc(String(value).trim());
    const extra = ctx.countryName ? ` <span class="muted">${esc(ctx.countryName)}</span>` : "";
    return `<span class="mono">${code}</span>${extra}`;
  }
  if (name === "website") return linkOrText(String(value));
  if (name === "description") return `<div class="desc">${esc(String(value))}</div>`;
  if (name === "src") {
    const parts = [`<span class="mono">${esc(value)}</span>`];
    if (ctx.sourceId) parts.push(`<span class="mono">${esc(ctx.sourceId)}</span>`);
    if (ctx.sourceTitle) parts.push(esc(ctx.sourceTitle));
    if (ctx.sourceUrl) parts.push(linkOrText(ctx.sourceUrl));
    return parts.join(" · ");
  }
  if (name === "entity_id" || name === "admin1" || name === "iso_3166_2" || name === "label" || name === "cog_pid6" || name === "code") {
    return `<span class="mono">${esc(String(value).trim())}</span>`;
  }
  if (typeof value === "object") return `<pre class="meta">${esc(JSON.stringify(value))}</pre>`;
  return esc(String(value));
}

async function tableExists(db: Queryable, name: string): Promise<boolean> {
  const rows = await db.query(`SELECT to_regclass($1) IS NOT NULL AS ok`, [`dex.${name}`]);
  return isTrue(rows[0]?.ok);
}

async function orgColumns(db: Queryable): Promise<Column[]> {
  const rows = await db.query(
    `SELECT column_name, data_type, udt_name
     FROM information_schema.columns
     WHERE table_schema = 'dex' AND table_name = 'org'
     ORDER BY ordinal_position`,
  );
  const cols: Column[] = [];
  for (const row of rows) {
    const name = String(row.column_name ?? "");
    if (!isIdent(name)) continue;
    cols.push({ name, dataType: String(row.data_type ?? ""), udt: String(row.udt_name ?? "") });
  }
  return cols;
}

export async function fetchOrgDetail(db: Queryable, id: string): Promise<OrgDetail | null> {
  const wanted = id.trim();
  if (!wanted) return null;
  const cols = await orgColumns(db);
  if (!cols.length) return null;
  const list = cols.map((c) => `o.${quoteIdent(c.name)}`).join(", ");
  const whereClause = {
    entity: "o.entity_id = $1",
    nid: "o.nid = $1::integer",
  } as const;
  const selectOrg = (where: (typeof whereClause)[keyof typeof whereClause]) =>
    db.query(
      `SELECT ${list},
            k.kind AS kind_key,
            k.family AS kind_family,
            k.label AS kind_label,
            s.source_id AS src_source_id,
            s.title AS src_title,
            s.url AS src_url,
            ctry.name AS country_name
     FROM dex.org o
     JOIN dex.kind k ON k.kid = o.kid
     LEFT JOIN dex.source s ON s.sid = o.src
     LEFT JOIN dex.country ctry ON ctry.iso2 = o.country
     WHERE ${where}
     LIMIT 1`,
      [wanted],
    );
  const row = await entityThenNid(
    wanted,
    () => selectOrg(whereClause.entity),
    () => selectOrg(whereClause.nid),
  );
  if (!row) return null;
  const entityId = asText(row.entity_id) ?? "";
  const name = asText(row.name) ?? entityId;
  const nid = asInt(row.nid);
  if (!entityId || nid == null) return null;

  const ctx: FormatCtx = {
    countryName: asText(row.country_name),
    sourceId: asText(row.src_source_id),
    sourceTitle: asText(row.src_title),
    sourceUrl: asText(row.src_url),
  };

  const buckets = new Map<string, DetailRow[]>();
  for (const id of ["identity", "location", "web", "validity", "source", "record"]) buckets.set(id, []);
  const colByName = new Map(cols.map((c) => [c.name, c]));
  const placed = new Set<string>();
  const push = (group: string, field: string, html: string) => {
    buckets.get(group)?.push({ name: field, html });
    placed.add(field);
  };
  for (const [group, names] of Object.entries(GROUP_FIELDS)) {
    for (const field of names) {
      const col = colByName.get(field);
      if (!col) continue;
      push(group, field, formatValue(field, row[field], col.dataType, ctx));
    }
  }
  const kindKey = asText(row.kind_key);
  const kindLabel = asText(row.kind_label);
  const family = asText(row.kind_family);
  push(
    "identity",
    "kind",
    kindKey
      ? `${kindLabel ? `${esc(kindLabel)} ` : ""}<span class="mono">${esc(kindKey)}</span>`
      : dash(),
  );
  push("identity", "family", family ? esc(family) : dash());
  const hasValidTo = colByName.has("valid_to");
  const status = hasValidTo ? (asText(row.valid_to) ? "retired" : "active") : null;
  if (status) {
    push(
      "validity",
      "status",
      status === "retired" ? `<span class="retired">Retired</span>` : `<span class="active">Active</span>`,
    );
  }
  for (const col of cols) {
    if (placed.has(col.name)) continue;
    push("record", col.name, formatValue(col.name, row[col.name], col.dataType, ctx));
  }

  const groups = [...buckets.entries()]
    .filter(([, rows]) => rows.length)
    .map(([id, groupRows]) => ({ id, title: GROUP_TITLE[id] ?? id, rows: groupRows }));

  const parentNid = asInt(row.parent_nid);
  const [parentRows, childRows, countRows, identRows, images, changes] = await Promise.all([
    parentNid == null ? Promise.resolve([]) : db.query(`SELECT entity_id, name FROM dex.org WHERE nid = $1 LIMIT 1`, [parentNid]),
    db.query(
      `SELECT entity_id, name FROM dex.org WHERE parent_nid = $1 ORDER BY name, entity_id LIMIT $2`,
      [nid, CHILD_LIMIT],
    ),
    db.query(`SELECT count(*)::int AS n FROM dex.org WHERE parent_nid = $1`, [nid]),
    loadIdents(db, nid),
    loadImages(db, nid),
    loadChanges(db, entityId),
  ]);

  const parentRow = parentRows[0];
  const parent = parentRow
    ? { entityId: String(parentRow.entity_id), name: String(parentRow.name ?? parentRow.entity_id) }
    : null;

  return {
    name,
    entityId,
    status,
    groups,
    identifiers: profileIdentifiers({
      entityId,
      wikidataQ: asInt(row.wikidata_q),
      codeScheme: await codeScheme(db, asInt(row.csch)),
      code: asText(row.code),
      cogPid6: asText(row.cog_pid6),
      iso3166_2: asText(row.iso_3166_2),
      idents: identRows,
    }),
    parent,
    parentMissing: parentNid != null && !parent,
    children: childRows.map((r) => ({ entityId: String(r.entity_id), name: String(r.name ?? r.entity_id) })),
    childCount: Number(countRows[0]?.n ?? 0),
    imagesReady: images.ready,
    images: images.rows,
    changesReady: changes.ready,
    changes: changes.rows,
  };
}

async function codeScheme(db: Queryable, sch: number | null): Promise<string | null> {
  if (sch == null) return null;
  if (!(await tableExists(db, "id_scheme"))) return null;
  const rows = await db.query(`SELECT scheme FROM dex.id_scheme WHERE sch = $1 LIMIT 1`, [sch]);
  return asText(rows[0]?.scheme);
}

async function loadIdents(db: Queryable, nid: number): Promise<{ scheme: string; value: string }[]> {
  if (!(await tableExists(db, "org_ident")) || !(await tableExists(db, "id_scheme"))) return [];
  const rows = await db.query(
    `SELECT s.scheme, i.value
     FROM dex.org_ident i
     JOIN dex.id_scheme s ON s.sch = i.sch
     WHERE i.nid = $1
     ORDER BY s.scheme, i.value`,
    [nid],
  );
  return rows
    .map((r) => ({ scheme: String(r.scheme ?? ""), value: String(r.value ?? "") }))
    .filter((r) => r.scheme && r.value);
}

async function loadImages(db: Queryable, nid: number): Promise<{ ready: boolean; rows: OrgImage[] }> {
  if (!(await tableExists(db, "image"))) return { ready: false, rows: [] };
  const rows = await db.query(
    `SELECT role::text AS role,
            license_id,
            "public" AS is_public,
            is_trademark,
            COALESCE(url, 'https://commons.wikimedia.org/wiki/Special:FilePath/' || replace(file, ' ', '_')) AS url
     FROM dex.image
     WHERE nid = $1
     ORDER BY image_id`,
    [nid],
  );
  return {
    ready: true,
    rows: rows.map((r) => ({
      role: String(r.role ?? ""),
      licenseId: asText(r.license_id),
      isPublic: isTrue(r.is_public),
      trademark: isTrue(r.is_trademark),
      url: asText(r.url),
    })),
  };
}

async function loadChanges(db: Queryable, entityId: string): Promise<{ ready: boolean; rows: OrgChange[] }> {
  if (!(await tableExists(db, "change"))) return { ready: false, rows: [] };
  const rows = await db.query(
    `SELECT at, action, source_id, note
     FROM dex.change
     WHERE table_name = 'org' AND record_id = $1
     ORDER BY at DESC, change_id DESC
     LIMIT ${CHANGE_LIMIT}`,
    [entityId],
  );
  return {
    ready: true,
    rows: rows.map((r) => ({
      at: dateText(r.at, false),
      action: String(r.action ?? ""),
      sourceId: asText(r.source_id),
      note: r.note == null ? null : String(r.note),
    })),
  };
}

/** Catalog return path. Only the browse URL is accepted, so this cannot be an open redirect. */
export function safeCatalogBack(raw: string | null | undefined): string {
  if (!raw || raw.length > 2000) return "/";
  if (raw === "/") return "/";
  if (!raw.startsWith("/?")) return "/";
  if (raw.includes("\\") || raw.includes("//") || /[\n\r]/.test(raw)) return "/";
  return raw;
}

export function detailPath(entityId: string, back: string): string {
  const path = `/org/${encodeURIComponent(entityId)}/detail`;
  const safe = safeCatalogBack(back);
  if (safe === "/") return path;
  return `${path}?back=${encodeURIComponent(safe)}`;
}

export function editPath(entityId: string): string {
  return `/org/${encodeURIComponent(entityId)}`;
}

function fieldsTable(rows: DetailRow[]): string {
  const body = rows.map((r) => `<tr><th>${esc(r.name)}</th><td>${r.html}</td></tr>`).join("");
  return `<table class="fields"><tbody>${body}</tbody></table>`;
}

function section(title: string, inner: string): string {
  return `<section class="card"><h2>${esc(title)}</h2>${inner}</section>`;
}

function orgAnchor(entityId: string, name: string, back: string): string {
  return `<a href="${esc(detailPath(entityId, back))}">${esc(name)} <span class="mono">${esc(entityId)}</span></a>`;
}

function relationsHtml(detail: OrgDetail, back: string): string {
  const parent = detail.parent
    ? orgAnchor(detail.parent.entityId, detail.parent.name, back)
    : detail.parentMissing
      ? `<span class="muted">parent row missing</span>`
      : dash();
  const count = String(detail.childCount);
  let list = "";
  if (detail.children.length) {
    list = `<ul class="rels">${detail.children.map((c) => `<li>${orgAnchor(c.entityId, c.name, back)}</li>`).join("")}</ul>`;
    if (detail.childCount > detail.children.length) {
      list += `<p class="muted">Showing ${detail.children.length} of ${detail.childCount}.</p>`;
    }
  }
  return section(
    "Relations",
    `${fieldsTable([
      { name: "Part of", html: parent },
      { name: "children", html: esc(count) },
    ])}${list}`,
  );
}

function identifiersHtml(ids: OrgDetail["identifiers"]): string {
  if (!ids.length) return section("Identifiers", `<p class="muted">None.</p>`);
  const body = ids.map((i) => `<dt>${esc(idLabel(i.scheme))}</dt><dd>${idLinkHtml(i.scheme, i.value)}</dd>`).join("");
  return section("Identifiers", `<dl class="kv">${body}</dl>`);
}

function imagesHtml(detail: OrgDetail): string {
  if (!detail.imagesReady) return section("Images", `<p class="muted">dex.image is not on this database.</p>`);
  if (!detail.images.length) return section("Images", `<p class="muted">None.</p>`);
  const body = detail.images
    .map((img) => {
      const url = img.url ? linkOrText(img.url) : dash();
      const license = img.licenseId ? esc(img.licenseId) : dash();
      return `<tr><td data-label="role">${esc(img.role)}</td><td class="mono" data-label="license_id">${license}</td><td data-label="public">${img.isPublic ? "true" : "false"}</td><td data-label="is_trademark">${img.trademark ? "true" : "false"}</td><td data-label="url">${url}</td></tr>`;
    })
    .join("");
  return section(
    "Images",
    `<div class="table-scroll"><table class="keep"><thead><tr><th>role</th><th>license_id</th><th>public</th><th>is_trademark</th><th>url</th></tr></thead><tbody>${body}</tbody></table></div>`,
  );
}

function changesHtml(detail: OrgDetail): string {
  if (!detail.changesReady) return `<h3>dex.change</h3><p class="muted">dex.change is not on this database.</p>`;
  if (!detail.changes.length) return `<h3>dex.change</h3><p class="muted">None.</p>`;
  const body = detail.changes
    .map(
      (ch) =>
        `<tr><td data-label="at">${esc(ch.at)}</td><td data-label="action">${esc(ch.action)}</td><td class="mono" data-label="source_id">${esc(ch.sourceId ?? "")}</td><td data-label="note">${esc(ch.note ?? "")}</td></tr>`,
    )
    .join("");
  return `<h3>dex.change</h3><div class="table-scroll"><table class="keep"><thead><tr><th>at</th><th>action</th><th>source_id</th><th>note</th></tr></thead><tbody>${body}</tbody></table></div>`;
}

export function renderOrgDetail(detail: OrgDetail, opts: { back: string }): string {
  const back = safeCatalogBack(opts.back);
  const badge =
    detail.status === "retired"
      ? ` <span class="retired">Retired</span>`
      : detail.status === "active"
        ? ` <span class="active">Active</span>`
        : "";
  const byId = new Map(detail.groups.map((g) => [g.id, g]));
  const block = (id: string) => {
    const g = byId.get(id);
    if (!g) return "";
    return section(g.title, fieldsTable(g.rows));
  };
  const source = byId.get("source");
  const sourceInner = `${source ? fieldsTable(source.rows) : ""}${changesHtml(detail)}`;
  return `<div class="detail-head">
    <p class="actions"><a class="btn secondary" href="${esc(back)}">Back to results</a> <a class="btn" href="${esc(editPath(detail.entityId))}">Edit</a></p>
    <h2>${esc(detail.name)}${badge}</h2>
    <p class="muted mono">${esc(detail.entityId)}</p>
  </div>
  ${block("identity")}
  ${identifiersHtml(detail.identifiers)}
  ${block("location")}
  ${relationsHtml(detail, back)}
  ${block("web")}
  ${block("validity")}
  ${section("Source and audit", sourceInner)}
  ${imagesHtml(detail)}
  ${block("record")}`;
}
