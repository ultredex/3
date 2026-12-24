import { Hono } from "hono";
import { entityThenNid, getSql, likePattern, positiveInt4, writeTx, orgSourceLinkSql, personSourceLinkSql, type Sql, type SourceRef } from "./db";
import { orgPrefixes, personPrefixes, validateNewId } from "./ids";
import { writeChange, changeInsertSql, diff, changeTableReady } from "./change";
import {
  AppEnv,
  checkPassword,
  clearSession,
  clientIp,
  loginAllowed,
  newCsrf,
  readSession,
  recordLoginFail,
  requireAuth,
  requireCsrf,
  setSession,
} from "./auth";
import { esc, html, layout, text, securityHeaders } from "./html";
import { fetchCatalog, loadFacets, parseCatalog, type Queryable } from "./catalog";
import { renderCatalog } from "./catalog-view";
import { orgFormGet, orgFormPost } from "./org-form";
import { fetchOrgDetail, renderOrgDetail, safeCatalogBack } from "./org-detail";

const PAGE = 25;

function sqlFrom(c: { env: AppEnv["Bindings"] }): Sql | Response {
  if (!c.env.DATABASE_URL) {
    return html(layout("Not configured", `<p class="err">DATABASE_URL is not set on this Worker.</p>`), 500);
  }
  return getSql(c.env.DATABASE_URL);
}

function isResponse(x: Sql | Response): x is Response {
  return x instanceof Response;
}

function d(v: unknown): string {
  if (v == null || v === "") return "";
  return String(v).slice(0, 10);
}

function csrfField(token: string): string {
  return `<input type="hidden" name="csrf" value="${esc(token)}">`;
}

function sourceFields(tokenIgnored?: string): string {
  return `
    <fieldset class="card">
      <legend><strong>Source (required)</strong></legend>
      <p class="muted">Every change needs a citation. Pick an existing source_id, or add a new title and URL.</p>
      <label>Existing source_id</label>
      <input name="source_id" list="source-suggest" autocomplete="off" placeholder="e.g. v3-neon-2026-10-20">
      <label>New source title</label>
      <input name="new_source_title" placeholder="Title of the source">
      <label>New source URL</label>
      <input name="new_source_url" placeholder="https://…">
    </fieldset>`;
}

async function resolveSource(sql: Sql, form: FormData): Promise<{ source?: SourceRef; error?: string }> {
  const existing = String(form.get("source_id") || "").trim();
  const title = String(form.get("new_source_title") || "").trim();
  const url = String(form.get("new_source_url") || "").trim();
  if (existing && (title || url)) return { error: "Pick an existing source or create a new one, not both." };
  if (existing) {
    const rows = await sql`SELECT source_id, sid, url FROM dex.source WHERE source_id = ${existing} LIMIT 1`;
    if (!rows.length) return { error: "Unknown source_id." };
    const r = rows[0];
    return { source: { source_id: String(r.source_id), sid: Number(r.sid), url: (r.url as string) || null } };
  }
  if (!title || !url) return { error: "Every change needs a source: pick an existing source_id, or give a new title and URL." };
  if (!/^https?:\/\//i.test(url)) return { error: "New source URL must start with http:// or https://." };
  const rows = await sql`
    INSERT INTO dex.source (source_id, title, url, retrieved_at)
    VALUES (${"editor:" + crypto.randomUUID()}, ${title}, ${url}, CURRENT_DATE)
    RETURNING source_id, sid, url`;
  const r = rows[0];
  return { source: { source_id: String(r.source_id), sid: Number(r.sid), url: (r.url as string) || null } };
}

async function linkOrgSource(sql: Sql, nid: number, sid: number): Promise<void> {
  const exists = await sql`SELECT 1 FROM dex.org_source WHERE nid = ${nid} AND sid = ${sid} LIMIT 1`;
  if (exists.length) return;
  const ord = await sql`SELECT COALESCE(MAX(ord), 0) + 1 AS n FROM dex.org_source WHERE nid = ${nid}`;
  await sql`INSERT INTO dex.org_source (nid, sid, ord) VALUES (${nid}, ${sid}, ${Number(ord[0].n)})`;
}

async function linkPersonSource(sql: Sql, pid: number, sid: number): Promise<void> {
  const exists = await sql`SELECT 1 FROM dex.person_source WHERE pid = ${pid} AND sid = ${sid} LIMIT 1`;
  if (exists.length) return;
  const ord = await sql`SELECT COALESCE(MAX(ord), 0) + 1 AS n FROM dex.person_source WHERE pid = ${pid}`;
  await sql`INSERT INTO dex.person_source (pid, sid, ord) VALUES (${pid}, ${sid}, ${Number(ord[0].n)})`;
}

const app = new Hono<AppEnv>();

app.use("*", async (c, next) => {
  await next();
  for (const [k, v] of Object.entries(securityHeaders)) c.header(k, v);
});

app.get("/robots.txt", (c) => text("User-agent: *\nDisallow: /\n"));

app.use("*", async (c, next) => {
  const path = new URL(c.req.url).pathname;
  if (path === "/login" || path === "/logout" || path === "/robots.txt" || path === "/") {
    await next();
    return;
  }
  return requireAuth(c, next);
});

app.get("/login", async (c) => {
  if (await readSession(c)) return c.redirect("/", 303);
  return loginPage(c);
});

function loginPage(c: { env: AppEnv["Bindings"] }, err?: string): Response {
  const locked = !c.env.ADMIN_PASSWORD;
  const msg = locked
    ? `<p class="err">Login is locked. Set the <code>ADMIN_PASSWORD</code> Worker secret in the Cloudflare dashboard, then reload.</p>`
    : err
      ? `<p class="err">${esc(err)}</p>`
      : "";
  const form = locked
    ? ""
    : `<form method="post" action="/login" class="card">
        <label>Password</label>
        <input type="password" name="password" required autocomplete="current-password" autofocus>
        <p><button type="submit">Log in</button></p>
      </form>`;
  return html(layout("Log in", `${msg}${form}`));
}

app.post("/login", async (c) => {
  if (!c.env.ADMIN_PASSWORD) return loginPage(c);
  if (!c.env.SESSION_SECRET) {
    return html(layout("Not configured", `<p class="err">SESSION_SECRET is not set on this Worker.</p>`), 500);
  }
  const ip = clientIp(c);
  if (!loginAllowed(ip)) {
    return html(layout("Log in", `<p class="err">Too many login attempts. Try again in 15 minutes.</p>`), 429);
  }
  const form = await c.req.formData();
  const password = String(form.get("password") || "");
  const ok = await checkPassword(password, c.env.ADMIN_PASSWORD);
  if (!ok) {
    recordLoginFail(ip);
    return loginPage(c, "Wrong password.");
  }
  await setSession(c, newCsrf());
  return c.redirect("/", 303);
});

app.post("/logout", async (c) => {
  clearSession(c);
  return c.redirect("/login", 303);
});

function queryable(sql: Sql): Queryable {
  return {
    query: (text, values) => sql.query(text, values ?? []) as Promise<Record<string, unknown>[]>,
  };
}

app.get("/", async (c) => {
  const s = await readSession(c);
  if (!s) return loginPage(c);
  const url = new URL(c.req.url);
  const type = url.searchParams.get("type") || "";
  const q = (url.searchParams.get("q") || "").trim();
  const page = Math.max(1, Number(url.searchParams.get("page") || "1") || 1);

  if ((type === "person" || type === "geo") && !q) {
    const hint = `<p class="muted">Enter a name or id. People and geography stay capped at 25 rows a page.</p>`;
    const title = type === "person" ? "People" : "Geography";
    return html(layout(title, `${lookupForm(type, q)}${hint}`, { authed: true }));
  }

  const db = sqlFrom(c);
  if (isResponse(db)) return db;

  if (type === "person" || type === "geo") {
    const results = await renderSearch(db, q, type, page, s.csrf);
    const title = type === "person" ? "People" : "Geography";
    return html(layout(title, `${lookupForm(type, q)}${results}`, { authed: true }));
  }

  const params = parseCatalog(url.searchParams);
  const qdb = queryable(db);
  const [facets, catalog] = await Promise.all([loadFacets(qdb, params.country), fetchCatalog(qdb, params)]);
  let extra = "";
  if (type === "all" && params.q) extra = await renderSearch(db, params.q, "all", page, s.csrf, true);
  const body = renderCatalog(params, catalog, facets) + extra;
  return html(layout("Orgs", body, { authed: true, wide: true }));
});

function lookupForm(type: "person" | "geo", q: string): string {
  const label = type === "person" ? "People" : "Geography";
  return `<form class="card" method="get" action="/">
    <input type="hidden" name="type" value="${type}">
    <label>Search ${label}</label>
    <input name="q" value="${esc(q)}" placeholder="Name or ID" autofocus>
    <p><button type="submit">Search</button></p>
    <p class="muted">25 results per page. Org browse is on <a href="/">Orgs</a>.</p>
  </form>`;
}

async function renderSearch(sql: Sql, q: string, type: string, page: number, _csrf: string, skipOrg = false): Promise<string> {
  const pat = likePattern(q);
  const off = (page - 1) * PAGE;
  const sections: string[] = [];
  if (!skipOrg && (type === "all" || type === "org")) {
    const rows = await sql`
      SELECT o.nid, o.entity_id, o.name, o.country, o.valid_to, k.kind
      FROM dex.org o
      JOIN dex.kind k ON k.kid = o.kid
      WHERE o.name ILIKE ${pat} ESCAPE ${"\\"} OR o.entity_id ILIKE ${pat} ESCAPE ${"\\"}
      ORDER BY o.name
      LIMIT ${PAGE} OFFSET ${off}`;
    sections.push(table("Orgs", rows, ["entity_id", "name", "kind", "country", "valid_to"], (r) => `/org/${encodeURIComponent(String(r.entity_id))}`));
  }
  if (type === "all" || type === "person") {
    const rows = await sql`
      SELECT pid, person_id, name, country, valid_to
      FROM dex.person
      WHERE name ILIKE ${pat} ESCAPE ${"\\"} OR person_id ILIKE ${pat} ESCAPE ${"\\"}
      ORDER BY name
      LIMIT ${PAGE} OFFSET ${off}`;
    sections.push(table("People", rows, ["person_id", "name", "country", "valid_to"], (r) => `/person/${encodeURIComponent(String(r.person_id))}`));
  }
  if (type === "all" || type === "geo") {
    const rows = await sql`
      SELECT u.unit_id, u.unit_key, u.name, u.country, u.admin1, p.slug AS plan
      FROM dex.geo_unit u
      JOIN dex.geo_plan p ON p.plan_id = u.plan_id
      WHERE u.name ILIKE ${pat} ESCAPE ${"\\"} OR u.unit_key ILIKE ${pat} ESCAPE ${"\\"}
      ORDER BY u.name
      LIMIT ${PAGE} OFFSET ${off}`;
    sections.push(table("Geography", rows, ["unit_id", "name", "plan", "unit_key", "country", "admin1"], (r) => `/geo/${r.unit_id}`));
  }
  const prev = page > 1 ? `<a class="btn secondary" href="/?q=${encodeURIComponent(q)}&type=${encodeURIComponent(type)}&page=${page - 1}">Previous</a>` : "";
  const next = `<a class="btn secondary" href="/?q=${encodeURIComponent(q)}&type=${encodeURIComponent(type)}&page=${page + 1}">Next</a>`;
  return sections.join("") + `<p class="row">${prev}${next}</p>`;
}

function table(
  title: string,
  rows: Record<string, unknown>[],
  cols: string[],
  href: (r: Record<string, unknown>) => string,
): string {
  if (!rows.length) return `<div class="card"><h2>${esc(title)}</h2><p class="muted">No matches.</p></div>`;
  const head = cols.map((c) => `<th>${esc(c)}</th>`).join("");
  const body = rows
    .map((r) => {
      const cells = cols
        .map((c) => {
          const v = r[c];
          const s = c === "valid_to" ? d(v) : String(v ?? "");
          const cls = c === "valid_to" && s ? ' class="retired"' : "";
          return `<td${cls}>${esc(s)}</td>`;
        })
        .join("");
      return `<tr><td colspan="${cols.length}" style="padding:0"><a href="${esc(href(r))}" style="display:block;text-decoration:none;color:inherit"><table style="width:100%;border:0"><tr>${cells}</tr></table></a></td></tr>`;
    })
    .join("");
  // simpler rows:
  const body2 = rows
    .map((r) => {
      const cells = cols
        .map((c) => {
          const v = r[c];
          const s = c === "valid_to" ? d(v) : String(v ?? "");
          const cls = c === "valid_to" && s ? ' class="retired"' : "";
          return `<td${cls}>${esc(s)}</td>`;
        })
        .join("");
      return `<tr>${cells}<td><a href="${esc(href(r))}">Open</a></td></tr>`;
    })
    .join("");
  return `<div class="card"><h2>${esc(title)}</h2><table><thead><tr>${head}<th></th></tr></thead><tbody>${body2}</tbody></table></div>`;
}

app.use("/org/*", requireAuth);
app.use("/person/*", requireAuth);
app.use("/geo/*", requireAuth);

app.get("/org/new", (c) => orgFormGet(c, null));
app.post("/org", (c) => orgFormPost(c, null));


app.get("/org/:id/detail", async (c) => {
  const db = sqlFrom(c);
  if (isResponse(db)) return db;
  const back = safeCatalogBack(c.req.query("back"));
  const detail = await fetchOrgDetail(queryable(db), reqParam(c, "id"));
  if (!detail) {
    const body = `<p class="err">No org with that id.</p><p class="actions"><a class="btn secondary" href="${esc(back)}">Back to results</a></p>`;
    return html(layout("Not found", body, { authed: true }), 404);
  }
  return html(layout(detail.name, renderOrgDetail(detail, { back }), { authed: true, wide: true }));
});


function reqParam(c: { req: { param(name: string): string | undefined } }, name: string): string {
  return c.req.param(name) ?? "";
}

async function loadOrg(sql: Sql, id: string): Promise<Record<string, unknown> | undefined> {
  const row = await entityThenNid(
    id,
    () => sql`SELECT o.*, k.kind FROM dex.org o JOIN dex.kind k ON k.kid = o.kid WHERE o.entity_id = ${id} LIMIT 1`,
    () => sql`SELECT o.*, k.kind FROM dex.org o JOIN dex.kind k ON k.kid = o.kid WHERE o.nid = ${id}::integer LIMIT 1`,
  );
  return row as Record<string, unknown> | undefined;
}

app.get("/org/:id", (c) => {
  const id = reqParam(c, "id");
  if (id === "new") return orgFormGet(c, null);
  return orgFormGet(c, id);
});

app.post("/org/:id/retire", async (c) => {
  const form = await c.req.formData();
  const csrfErr = await requireCsrf(c, form);
  if (csrfErr) return html(layout("Error", `<p class="err">${esc(csrfErr)}</p>`, { authed: true }), 403);
  const db = sqlFrom(c);
  if (isResponse(db)) return db;
  const o = await loadOrg(db, reqParam(c, "id"));
  if (!o) return html(layout("Not found", `<p class="err">No org.</p>`, { authed: true }), 404);
  const src = await resolveSource(db, form);
  if (src.error || !src.source) return html(layout("Error", `<p class="err">${esc(src.error)}</p>`, { authed: true }), 400);
  const source = src.source;
  const valid_to = String(form.get("valid_to") || "").trim() || new Date().toISOString().slice(0, 10);
  const before = d(o.valid_to) || null;
  const ready = await changeTableReady(db);
  await writeTx(db, (txn) => {
    const qs: unknown[] = [
      txn`UPDATE dex.org SET valid_to = ${valid_to} WHERE nid = ${Number(o.nid)}`,
      orgSourceLinkSql(txn, Number(o.nid), source.sid),
    ];
    if (ready) qs.push(changeInsertSql(txn, { table: "org", recordId: String(o.entity_id), action: "retire", before: { valid_to: before }, after: { valid_to }, source: source }));
    return qs;
  });
  return c.redirect(`/org/${encodeURIComponent(String(o.entity_id))}`, 303);
});

app.post("/org/:id/unretire", async (c) => {
  const form = await c.req.formData();
  const csrfErr = await requireCsrf(c, form);
  if (csrfErr) return html(layout("Error", `<p class="err">${esc(csrfErr)}</p>`, { authed: true }), 403);
  const db = sqlFrom(c);
  if (isResponse(db)) return db;
  const o = await loadOrg(db, reqParam(c, "id"));
  if (!o) return html(layout("Not found", `<p class="err">No org.</p>`, { authed: true }), 404);
  const src = await resolveSource(db, form);
  if (src.error || !src.source) return html(layout("Error", `<p class="err">${esc(src.error)}</p>`, { authed: true }), 400);
  const source = src.source;
  const before = d(o.valid_to) || null;
  const ready = await changeTableReady(db);
  await writeTx(db, (txn) => {
    const qs: unknown[] = [
      txn`UPDATE dex.org SET valid_to = NULL WHERE nid = ${Number(o.nid)}`,
      orgSourceLinkSql(txn, Number(o.nid), source.sid),
    ];
    if (ready) qs.push(changeInsertSql(txn, { table: "org", recordId: String(o.entity_id), action: "unretire", before: { valid_to: before }, after: { valid_to: null }, source: source }));
    return qs;
  });
  return c.redirect(`/org/${encodeURIComponent(String(o.entity_id))}`, 303);
});

function badPositiveId(): Response {
  return html(layout("Error", `<p class="err">Id must be a positive integer.</p>`, { authed: true }), 400);
}

async function locationWrite(c: Parameters<typeof requireCsrf>[0], retract: boolean) {
  const form = await c.req.formData();
  const csrfErr = await requireCsrf(c, form);
  if (csrfErr) return html(layout("Error", `<p class="err">${esc(csrfErr)}</p>`, { authed: true }), 403);
  const locId = positiveInt4(reqParam(c, "loc_id"));
  if (locId == null) return badPositiveId();
  const db = sqlFrom(c);
  if (isResponse(db)) return db;
  const o = await loadOrg(db, reqParam(c, "id"));
  if (!o) return html(layout("Not found", `<p class="err">No org.</p>`, { authed: true }), 404);
  const src = await resolveSource(db, form);
  if (src.error || !src.source) return html(layout("Error", `<p class="err">${esc(src.error)}</p>`, { authed: true }), 400);
  const source = src.source;
  const loc = await db`SELECT loc_id, retracted FROM dex.org_location WHERE loc_id = ${locId} AND nid = ${Number(o.nid)} LIMIT 1`;
  if (!loc.length) return html(layout("Not found", `<p class="err">No location.</p>`, { authed: true }), 404);
  const ready = await changeTableReady(db);
  await writeTx(db, (txn) => {
    const qs: unknown[] = [
      txn`UPDATE dex.org_location SET retracted = ${retract} WHERE loc_id = ${locId}`,
      orgSourceLinkSql(txn, Number(o.nid), source.sid),
    ];
    if (ready) {
      qs.push(changeInsertSql(txn, {
        table: "org_location",
        recordId: String(locId),
        action: retract ? "retract" : "unretract",
        before: { retracted: loc[0].retracted },
        after: { retracted: retract },
        source: source,
        note: `org ${o.entity_id}`,
      }));
    }
    return qs;
  });
  return c.redirect(`/org/${encodeURIComponent(String(o.entity_id))}`, 303);
}

app.post("/org/:id/location/:loc_id/retract", (c) => locationWrite(c, true));
app.post("/org/:id/location/:loc_id/unretract", (c) => locationWrite(c, false));

app.post("/org/:id", (c) => orgFormPost(c, reqParam(c, "id")));

app.get("/person/new", (c) => {
  const body = `
    <h2>Add person</h2>
    <form method="post" action="/person" class="card">
      ${csrfField(c.get("csrf"))}
      <label>person_id</label>
      <input name="person_id" required placeholder="e.g. fec:H0AL01055 or bioguide:A000055">
      <label>Name</label>
      <input name="name" required>
      <label>Given name</label>
      <input name="given_name">
      <label>Family name</label>
      <input name="family_name">
      <label>Country</label>
      <input name="country" required maxlength="2" value="us">
      <label>Website</label>
      <input name="website" placeholder="https://">
      ${sourceFields()}
      <p><button type="submit">Create</button></p>
    </form>`;
  return html(layout("Add person", body, { authed: true }));
});

app.post("/person", async (c) => {
  const form = await c.req.formData();
  const csrfErr = await requireCsrf(c, form);
  if (csrfErr) return html(layout("Error", `<p class="err">${esc(csrfErr)}</p>`, { authed: true }), 403);
  const db = sqlFrom(c);
  if (isResponse(db)) return db;
  const person_id = String(form.get("person_id") || "").trim();
  const name = String(form.get("name") || "").trim();
  const given_name = String(form.get("given_name") || "").trim() || null;
  const family_name = String(form.get("family_name") || "").trim() || null;
  const country = String(form.get("country") || "us").trim().toLowerCase();
  const website = String(form.get("website") || "").trim() || null;
  if (!name || !/^[a-z]{2}$/.test(country)) return html(layout("Error", `<p class="err">Name and a 2-letter country code are required.</p>`, { authed: true }), 400);
  const prefixes = await personPrefixes(db);
  const idErr = validateNewId(person_id, prefixes, "person_id");
  if (idErr) return html(layout("Error", `<p class="err">${esc(idErr)}</p>`, { authed: true }), 400);
  const src = await resolveSource(db, form);
  if (src.error || !src.source) return html(layout("Error", `<p class="err">${esc(src.error)}</p>`, { authed: true }), 400);
  const source = src.source;
  const dup = await db`SELECT pid FROM dex.person WHERE person_id = ${person_id} LIMIT 1`;
  if (dup.length) return html(layout("Error", `<p class="err">That person_id already exists.</p>`, { authed: true }), 400);
  const ready = await changeTableReady(db);
  const results = await writeTx(db, (txn) => {
    const qs: unknown[] = [
      txn`
        INSERT INTO dex.person (person_id, name, given_name, family_name, country, website, source_id)
        VALUES (${person_id}, ${name}, ${given_name}, ${family_name}, ${country}, ${website}, ${source.source_id})
        RETURNING pid, person_id`,
      txn`
        INSERT INTO dex.person_source (pid, sid, ord)
        VALUES (currval('dex.person_pid_seq'), ${source.sid}, 1)`,
    ];
    if (ready) {
      qs.push(changeInsertSql(txn, {
        table: "person",
        recordId: person_id,
        action: "insert",
        after: { person_id, name, given_name, family_name, country, website },
        source: source,
      }));
    }
    return qs;
  });
  const ins = results[0] as { pid: number; person_id: string }[];
  const pid = Number(ins[0].pid);
  return c.redirect(`/person/${encodeURIComponent(person_id)}`, 303);
});

async function loadPerson(sql: Sql, id: string): Promise<Record<string, unknown> | undefined> {
  const row = await entityThenNid(
    id,
    () => sql`SELECT * FROM dex.person WHERE person_id = ${id} LIMIT 1`,
    () => sql`SELECT * FROM dex.person WHERE pid = ${id}::integer LIMIT 1`,
  );
  return row as Record<string, unknown> | undefined;
}

app.get("/person/:id", async (c) => {
  const db = sqlFrom(c);
  if (isResponse(db)) return db;
  const p = await loadPerson(db, reqParam(c, "id"));
  if (!p) return html(layout("Not found", `<p class="err">No person with that id.</p>`, { authed: true }), 404);
  const pid = Number(p.pid);
  const csrf = c.get("csrf");
  const roles = await db`
    SELECT r.role_id, r.role_type, r.office, r.party, r.cycle, r.status, r.valid_from, r.valid_to, o.entity_id AS org_id, o.name AS org_name
    FROM dex.person_role r
    LEFT JOIN dex.org o ON o.nid = r.org_nid
    WHERE r.pid = ${pid}
    ORDER BY r.cycle DESC NULLS LAST, r.valid_from DESC NULLS LAST
    LIMIT 50`;
  const sources = await db`
    SELECT s.source_id, s.title, s.url
    FROM dex.person_source ps JOIN dex.source s ON s.sid = ps.sid
    WHERE ps.pid = ${pid} ORDER BY ps.ord`;
  const ident = await db`SELECT scheme, value FROM dex.person_ident WHERE pid = ${pid} ORDER BY scheme`;
  const roleRows = roles
    .map((r) => `<tr><td>${esc(r.role_type)}</td><td>${esc(r.office)}</td><td>${r.org_id ? `<a href="/org/${esc(encodeURIComponent(String(r.org_id)))}">${esc(r.org_name)}</a>` : ""}</td><td>${esc(r.party)}</td><td>${esc(r.cycle)}</td><td>${esc(d(r.valid_from))}–${esc(d(r.valid_to))}</td></tr>`)
    .join("");
  const srcRows = sources.map((s) => `<tr><td>${esc(s.source_id)}</td><td>${esc(s.title)}</td><td>${s.url ? `<a href="${esc(s.url)}" rel="noopener noreferrer">${esc(s.url)}</a>` : ""}</td></tr>`).join("");
  const retired = Boolean(p.valid_to);
  const body = `
    <h2>${esc(p.name)} ${retired ? '<span class="retired">retired</span>' : ""}</h2>
    <p class="muted">${esc(p.person_id)} · pid ${esc(p.pid)}</p>
    <p class="muted">IDs: ${ident.map((i) => `${esc(i.scheme)}:${esc(i.value)}`).join(" · ") || "—"}</p>
    <form method="post" action="/person/${esc(encodeURIComponent(String(p.person_id)))}" class="card">
      ${csrfField(csrf)}
      <label>Name</label>
      <input name="name" required value="${esc(p.name)}">
      <label>Given name</label>
      <input name="given_name" value="${esc(p.given_name)}">
      <label>Family name</label>
      <input name="family_name" value="${esc(p.family_name)}">
      <label>Country</label>
      <input name="country" required maxlength="2" value="${esc(p.country)}">
      <label>Website</label>
      <input name="website" value="${esc(p.website)}">
      <label>valid_to</label>
      <input type="date" name="valid_to" value="${esc(d(p.valid_to))}">
      ${sourceFields()}
      <p><button type="submit">Save</button></p>
    </form>
    <div class="card">
      <h3>Retire</h3>
      ${
        retired
          ? `<form method="post" action="/person/${esc(encodeURIComponent(String(p.person_id)))}/unretire">${csrfField(csrf)}${sourceFields()}<button type="submit">Un-retire</button></form>`
          : `<form method="post" action="/person/${esc(encodeURIComponent(String(p.person_id)))}/retire">${csrfField(csrf)}<label>valid_to</label><input type="date" name="valid_to" required value="${esc(new Date().toISOString().slice(0, 10))}">${sourceFields()}<p><button class="danger" type="submit">Retire</button></p></form>`
      }
    </div>
    <div class="card"><h3>Roles</h3>${roles.length ? `<table><thead><tr><th>type</th><th>office</th><th>org</th><th>party</th><th>cycle</th><th>dates</th></tr></thead><tbody>${roleRows}</tbody></table>` : `<p class="muted">None.</p>`}</div>
    <div class="card"><h3>Sources</h3>${sources.length ? `<table><thead><tr><th>source_id</th><th>title</th><th>url</th></tr></thead><tbody>${srcRows}</tbody></table>` : `<p class="muted">None.</p>`}</div>
  `;
  return html(layout(String(p.name), body, { authed: true }));
});

app.post("/person/:id", async (c) => {
  const form = await c.req.formData();
  const csrfErr = await requireCsrf(c, form);
  if (csrfErr) return html(layout("Error", `<p class="err">${esc(csrfErr)}</p>`, { authed: true }), 403);
  const db = sqlFrom(c);
  if (isResponse(db)) return db;
  const p = await loadPerson(db, reqParam(c, "id"));
  if (!p) return html(layout("Not found", `<p class="err">No person.</p>`, { authed: true }), 404);
  const src = await resolveSource(db, form);
  if (src.error || !src.source) return html(layout("Error", `<p class="err">${esc(src.error)}</p>`, { authed: true }), 400);
  const source = src.source;
  const name = String(form.get("name") || "").trim();
  const given_name = String(form.get("given_name") || "").trim() || null;
  const family_name = String(form.get("family_name") || "").trim() || null;
  const country = String(form.get("country") || "").trim().toLowerCase();
  const website = String(form.get("website") || "").trim() || null;
  const valid_to = String(form.get("valid_to") || "").trim() || null;
  if (!name || !/^[a-z]{2}$/.test(country)) return html(layout("Error", `<p class="err">Name and a 2-letter country code are required.</p>`, { authed: true }), 400);
  const before = { name: p.name, given_name: p.given_name, family_name: p.family_name, country: p.country, website: p.website, valid_to: d(p.valid_to) || null };
  const after = { name, given_name, family_name, country, website, valid_to };
  const ch = diff(before, after);
  const action = before.valid_to && !after.valid_to ? "unretire" : !before.valid_to && after.valid_to ? "retire" : "update";
  const ready = await changeTableReady(db);
  await writeTx(db, (txn) => {
    const qs: unknown[] = [
      txn`
        UPDATE dex.person
        SET name = ${name}, given_name = ${given_name}, family_name = ${family_name}, country = ${country}, website = ${website}, valid_to = ${valid_to}
        WHERE pid = ${Number(p.pid)}`,
      personSourceLinkSql(txn, Number(p.pid), source.sid),
    ];
    if (ready && Object.keys(ch.after).length) {
      qs.push(changeInsertSql(txn, { table: "person", recordId: String(p.person_id), action, before: ch.before, after: ch.after, source: source }));
    }
    return qs;
  });
  return c.redirect(`/person/${encodeURIComponent(String(p.person_id))}`, 303);
});

app.post("/person/:id/retire", async (c) => {
  const form = await c.req.formData();
  const csrfErr = await requireCsrf(c, form);
  if (csrfErr) return html(layout("Error", `<p class="err">${esc(csrfErr)}</p>`, { authed: true }), 403);
  const db = sqlFrom(c);
  if (isResponse(db)) return db;
  const p = await loadPerson(db, reqParam(c, "id"));
  if (!p) return html(layout("Not found", `<p class="err">No person.</p>`, { authed: true }), 404);
  const src = await resolveSource(db, form);
  if (src.error || !src.source) return html(layout("Error", `<p class="err">${esc(src.error)}</p>`, { authed: true }), 400);
  const source = src.source;
  const valid_to = String(form.get("valid_to") || "").trim() || new Date().toISOString().slice(0, 10);
  const before = d(p.valid_to) || null;
  const ready = await changeTableReady(db);
  await writeTx(db, (txn) => {
    const qs: unknown[] = [
      txn`UPDATE dex.person SET valid_to = ${valid_to} WHERE pid = ${Number(p.pid)}`,
      personSourceLinkSql(txn, Number(p.pid), source.sid),
    ];
    if (ready) qs.push(changeInsertSql(txn, { table: "person", recordId: String(p.person_id), action: "retire", before: { valid_to: before }, after: { valid_to }, source: source }));
    return qs;
  });
  return c.redirect(`/person/${encodeURIComponent(String(p.person_id))}`, 303);
});

app.post("/person/:id/unretire", async (c) => {
  const form = await c.req.formData();
  const csrfErr = await requireCsrf(c, form);
  if (csrfErr) return html(layout("Error", `<p class="err">${esc(csrfErr)}</p>`, { authed: true }), 403);
  const db = sqlFrom(c);
  if (isResponse(db)) return db;
  const p = await loadPerson(db, reqParam(c, "id"));
  if (!p) return html(layout("Not found", `<p class="err">No person.</p>`, { authed: true }), 404);
  const src = await resolveSource(db, form);
  if (src.error || !src.source) return html(layout("Error", `<p class="err">${esc(src.error)}</p>`, { authed: true }), 400);
  const source = src.source;
  const before = d(p.valid_to) || null;
  const ready = await changeTableReady(db);
  await writeTx(db, (txn) => {
    const qs: unknown[] = [
      txn`UPDATE dex.person SET valid_to = NULL WHERE pid = ${Number(p.pid)}`,
      personSourceLinkSql(txn, Number(p.pid), source.sid),
    ];
    if (ready) qs.push(changeInsertSql(txn, { table: "person", recordId: String(p.person_id), action: "unretire", before: { valid_to: before }, after: { valid_to: null }, source: source }));
    return qs;
  });
  return c.redirect(`/person/${encodeURIComponent(String(p.person_id))}`, 303);
});

app.get("/geo/:id", async (c) => {
  const id = positiveInt4(reqParam(c, "id"));
  if (id == null) return badPositiveId();
  const db = sqlFrom(c);
  if (isResponse(db)) return db;
  const rows = await db`
    SELECT u.*, p.slug AS plan, p.unit_type, p.is_current, t.label AS type_label
    FROM dex.geo_unit u
    JOIN dex.geo_plan p ON p.plan_id = u.plan_id
    LEFT JOIN dex.geo_unit_type t ON t.unit_type = p.unit_type
    WHERE u.unit_id = ${id}
    LIMIT 1`;
  if (!rows.length) return html(layout("Not found", `<p class="err">No geo unit.</p>`, { authed: true }), 404);
  const u = rows[0] as Record<string, unknown>;
  const parent = u.parent_unit_id
    ? await db`SELECT unit_id, name, unit_key FROM dex.geo_unit WHERE unit_id = ${Number(u.parent_unit_id)} LIMIT 1`
    : [];
  const csrf = c.get("csrf");
  const body = `
    <h2>${esc(u.name)}</h2>
    <p class="muted">unit_id ${esc(u.unit_id)} · plan ${esc(u.plan)} · ${esc(u.unit_type)} · key ${esc(u.unit_key)} · ${esc(u.country)}${u.admin1 ? " / " + esc(u.admin1) : ""}</p>
    <p class="muted">Parent: ${parent.length ? `<a href="/geo/${esc(parent[0].unit_id)}">${esc(parent[0].name)}</a>` : "—"}</p>
    <p class="muted">geo_unit has no valid_to column. Retire is not available on geography units; plans use is_current (${esc(u.is_current)}).</p>
    <form method="post" action="/geo/${esc(u.unit_id)}" class="card">
      ${csrfField(csrf)}
      <label>Name</label>
      <input name="name" required value="${esc(u.name)}">
      <label>admin1</label>
      <input name="admin1" value="${esc(u.admin1)}">
      <label>Parent unit_id</label>
      <input name="parent_unit_id" value="${esc(u.parent_unit_id ?? "")}">
      ${sourceFields()}
      <p><button type="submit">Save</button></p>
    </form>`;
  return html(layout(String(u.name), body, { authed: true }));
});

app.post("/geo/:id", async (c) => {
  const form = await c.req.formData();
  const csrfErr = await requireCsrf(c, form);
  if (csrfErr) return html(layout("Error", `<p class="err">${esc(csrfErr)}</p>`, { authed: true }), 403);
  const id = positiveInt4(reqParam(c, "id"));
  if (id == null) return badPositiveId();
  const db = sqlFrom(c);
  if (isResponse(db)) return db;
  const rows = await db`SELECT * FROM dex.geo_unit WHERE unit_id = ${id} LIMIT 1`;
  if (!rows.length) return html(layout("Not found", `<p class="err">No geo unit.</p>`, { authed: true }), 404);
  const u = rows[0] as Record<string, unknown>;
  const src = await resolveSource(db, form);
  if (src.error || !src.source) return html(layout("Error", `<p class="err">${esc(src.error)}</p>`, { authed: true }), 400);
  const source = src.source;
  const name = String(form.get("name") || "").trim();
  const admin1 = String(form.get("admin1") || "").trim() || null;
  const parentRaw = String(form.get("parent_unit_id") || "").trim();
  const parent_unit_id = parentRaw ? Number(parentRaw) : null;
  if (!name) return html(layout("Error", `<p class="err">Name is required.</p>`, { authed: true }), 400);
  if (parent_unit_id != null) {
    if (!Number.isFinite(parent_unit_id)) return html(layout("Error", `<p class="err">Bad parent unit_id.</p>`, { authed: true }), 400);
    const p = await db`SELECT unit_id FROM dex.geo_unit WHERE unit_id = ${parent_unit_id} LIMIT 1`;
    if (!p.length) return html(layout("Error", `<p class="err">Unknown parent unit_id.</p>`, { authed: true }), 400);
  }
  const before = { name: u.name, admin1: u.admin1, parent_unit_id: u.parent_unit_id ?? null };
  const after = { name, admin1, parent_unit_id };
  const ch = diff(before, after);
  const ready = await changeTableReady(db);
  await writeTx(db, (txn) => {
    const qs: unknown[] = [
      txn`UPDATE dex.geo_unit SET name = ${name}, admin1 = ${admin1}, parent_unit_id = ${parent_unit_id} WHERE unit_id = ${id}`,
    ];
    if (ready && Object.keys(ch.after).length) {
      qs.push(changeInsertSql(txn, { table: "geo_unit", recordId: String(id), action: "update", before: ch.before, after: ch.after, source: source }));
    }
    return qs;
  });
  return c.redirect(`/geo/${id}`, 303);
});

app.notFound((c) => {
  const path = new URL(c.req.url).pathname;
  if (path === "/login" || path === "/") return loginPage(c);
  return text("Not found", 404);
});

export default app;
