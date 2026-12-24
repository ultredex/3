// Local PGlite only. This file does not open a Neon connection.
import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import app from "../src/index.ts";
import { resetChangeCache } from "../src/change.ts";
import { positiveInt4, setSqlFactory, type Sql } from "../src/db.ts";

const ENV = {
  ADMIN_PASSWORD: "secret",
  SESSION_SECRET: "test-session-secret-value",
  DATABASE_URL: "postgres://fixture",
};

const FIXTURE = `
CREATE SCHEMA dex;
CREATE TABLE dex.kind (kid int PRIMARY KEY, kind text);
INSERT INTO dex.kind (kid, kind) VALUES (1, 'company');
CREATE TABLE dex.source (source_id text PRIMARY KEY, sid int UNIQUE, title text, url text);
INSERT INTO dex.source (source_id, sid, title, url) VALUES ('fixture:src', 1, 'Fixture', 'https://example.com/src');
CREATE TABLE dex.org (
  nid int PRIMARY KEY,
  entity_id text UNIQUE,
  name text,
  kid int,
  src int
);
INSERT INTO dex.org (nid, entity_id, name, kid, src) VALUES (1, 'wikidata:Q1', 'Acme', 1, 1);
CREATE TABLE dex.org_source (nid int, sid int, ord int);
CREATE TABLE dex.org_location (
  loc_id int PRIMARY KEY,
  nid int,
  retracted boolean,
  role text,
  location_key text,
  address text
);
INSERT INTO dex.org_location (loc_id, nid, retracted, role, location_key, address)
VALUES (4, 1, false, 'hq_in', 'hq-1', '1 Main');
CREATE TABLE dex.person (
  pid int PRIMARY KEY,
  person_id text UNIQUE,
  name text,
  given_name text,
  family_name text,
  country text,
  website text,
  valid_to date
);
INSERT INTO dex.person (pid, person_id, name, country) VALUES
  (9, '5', 'Entity Five', 'us'),
  (5, 'fec:H0AL01055', 'Numeric Five', 'us'),
  (7, 'bioguide:A000055', 'Ada', 'us');
CREATE TABLE dex.person_role (
  role_id int, pid int, role_type text, office text, party text, cycle int,
  status text, valid_from date, valid_to date, org_nid int
);
CREATE TABLE dex.person_source (pid int, sid int, ord int);
CREATE TABLE dex.person_ident (pid int, scheme text, value text);
CREATE TABLE dex.geo_plan (plan_id int PRIMARY KEY, slug text, unit_type text, is_current boolean);
INSERT INTO dex.geo_plan (plan_id, slug, unit_type, is_current) VALUES (1, 'state', 'state', true);
CREATE TABLE dex.geo_unit_type (unit_type text PRIMARY KEY, label text);
INSERT INTO dex.geo_unit_type (unit_type, label) VALUES ('state', 'State');
CREATE TABLE dex.geo_unit (
  unit_id int PRIMARY KEY,
  plan_id int,
  name text,
  unit_key text,
  country text,
  admin1 text,
  parent_unit_id int
);
INSERT INTO dex.geo_unit (unit_id, plan_id, name, unit_key, country, admin1)
VALUES (36, 1, 'New York', 'us-ny', 'us', 'us-ny');
`;

type Rec = { text: string; values: unknown[] };

function compile(strings: TemplateStringsArray, values: unknown[]): Rec {
  let text = "";
  for (let i = 0; i < strings.length; i++) {
    text += strings[i];
    if (i < values.length) text += `$${i + 1}`;
  }
  return { text, values };
}

function pgliteSql(db: PGlite): Sql & { recorded: Rec[] } {
  const recorded: Rec[] = [];
  const exec = async (text: string, values: unknown[]) => {
    recorded.push({ text, values: [...values] });
    const res = await db.query<Record<string, unknown>>(text, values);
    return res.rows;
  };
  const sql = ((strings: TemplateStringsArray, ...values: unknown[]) => {
    const compiled = compile(strings, values);
    let ran: Promise<Record<string, unknown>[]> | null = null;
    const run = () => (ran ??= exec(compiled.text, compiled.values));
    return {
      text: compiled.text,
      values: compiled.values,
      then(onF?: (v: Record<string, unknown>[]) => unknown, onR?: (e: unknown) => unknown) {
        return run().then(onF, onR);
      },
      catch(onR: (e: unknown) => unknown) {
        return run().catch(onR);
      },
      finally(onF: () => void) {
        return run().finally(onF);
      },
    };
  }) as Sql & { recorded: Rec[] };
  sql.recorded = recorded;
  sql.query = ((text: string, values?: unknown[]) => exec(text, values ?? [])) as Sql["query"];
  sql.transaction = async (build: (txn: Sql) => unknown[]) => {
    const queries = build(sql) as { text: string; values: unknown[] }[];
    await db.exec("BEGIN");
    try {
      const results = [];
      for (const q of queries) {
        recorded.push({ text: q.text, values: [...q.values] });
        results.push((await db.query(q.text, q.values)).rows);
      }
      await db.exec("COMMIT");
      return results;
    } catch (err) {
      await db.exec("ROLLBACK");
      throw err;
    }
  };
  return sql;
}

async function withDb(fn: (ctx: { db: PGlite; sql: Sql & { recorded: Rec[] }; cookie: string }) => Promise<void>) {
  resetChangeCache();
  const db = new PGlite();
  const sql = pgliteSql(db);
  setSqlFactory(() => sql);
  try {
    await db.exec(FIXTURE);
    const login = await app.request("http://admin.test/login", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ password: "secret" }),
    }, ENV);
    const raw = login.headers.get("set-cookie") || "";
    const m = /__Host-dexadmin=([^;]+)/.exec(raw);
    if (!m) throw new Error(`login failed ${login.status}`);
    await fn({ db, sql, cookie: `__Host-dexadmin=${m[1]}` });
  } finally {
    setSqlFactory(null);
    resetChangeCache();
    await db.close();
  }
}

async function get(cookie: string, path: string): Promise<{ status: number; html: string }> {
  const res = await app.request(`http://admin.test${path}`, { headers: { cookie } }, ENV);
  return { status: res.status, html: await res.text() };
}

function csrfOf(html: string): string {
  const m = /name="csrf" value="([^"]+)"/.exec(html);
  if (!m) throw new Error("no csrf");
  return m[1];
}

async function post(cookie: string, path: string, fields: Record<string, string>, token: string): Promise<{ status: number; html: string }> {
  const res = await app.request(`http://admin.test${path}`, {
    method: "POST",
    headers: { cookie, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ ...fields, csrf: token }),
  }, ENV);
  return { status: res.status, html: await res.text() };
}

test("positiveInt4 accepts only a positive int4", () => {
  assert.equal(positiveInt4("36"), 36);
  assert.equal(positiveInt4("2147483647"), 2147483647);
  assert.equal(positiveInt4("01"), 1);
  for (const bad of ["0", "00", "-1", "1.5", "1.0", "12abc", "NaN", "", "2147483648", "999999999999"]) {
    assert.equal(positiveInt4(bad), null, bad);
  }
});

test("loadPerson uses entity id first, then a strict pid, and skips pid::text", async () => {
  await withDb(async ({ sql, cookie }) => {
    const byEntity = await get(cookie, "/person/fec%3AH0AL01055");
    assert.equal(byEntity.status, 200);
    assert.match(byEntity.html, /Numeric Five/);
    assert.equal(sql.recorded.some((q) => q.text.includes("pid::text")), false);

    sql.recorded.length = 0;
    const entityWins = await get(cookie, "/person/5");
    assert.equal(entityWins.status, 200);
    assert.match(entityWins.html, /Entity Five/);
    assert.equal(sql.recorded.some((q) => q.text.includes("::integer")), false);
    assert.equal(sql.recorded.some((q) => q.text.includes("pid::text")), false);

    sql.recorded.length = 0;
    const byPid = await get(cookie, "/person/7");
    assert.equal(byPid.status, 200);
    assert.match(byPid.html, /Ada/);
    assert.ok(sql.recorded.some((q) => q.text.includes("pid = ") && q.text.includes("::integer")));
    assert.equal(sql.recorded.some((q) => q.text.includes("pid::text")), false);

    for (const bad of ["1.5", "12abc", "-3", "nope", "999999999999"]) {
      sql.recorded.length = 0;
      const res = await get(cookie, `/person/${encodeURIComponent(bad)}`);
      assert.equal(res.status, 404, bad);
      assert.match(res.html, /No person/);
      assert.equal(sql.recorded.some((q) => q.text.includes("pid::text")), false, bad);
      assert.equal(sql.recorded.some((q) => q.text.includes("::integer")), false, bad);
      assert.ok(sql.recorded.some((q) => q.text.includes("person_id")), bad);
    }
  });
});

test("geo and location ids reject non-integers before Postgres and accept a real id", async () => {
  await withDb(async ({ db, sql, cookie }) => {
    const bad = ["0", "-1", "1.5", "1.0", "12abc", "NaN", "2147483648"];
    for (const id of bad) {
      sql.recorded.length = 0;
      const res = await get(cookie, `/geo/${encodeURIComponent(id)}`);
      assert.equal(res.status, 400, id);
      assert.match(res.html, /positive integer/);
      assert.equal(sql.recorded.length, 0, id);
    }

    const page = await get(cookie, "/geo/36");
    assert.equal(page.status, 200);
    assert.match(page.html, /New York/);
    const token = csrfOf(page.html);

    for (const id of bad) {
      sql.recorded.length = 0;
      const res = await post(cookie, `/geo/${encodeURIComponent(id)}`, { name: "Nope", source_id: "fixture:src" }, token);
      assert.equal(res.status, 400, id);
      assert.match(res.html, /positive integer/);
      assert.equal(sql.recorded.length, 0, id);
    }

    const saved = await post(cookie, "/geo/36", { name: "New York State", source_id: "fixture:src", admin1: "us-ny" }, token);
    assert.equal(saved.status, 303);
    const row = await db.query<{ name: string }>("SELECT name FROM dex.geo_unit WHERE unit_id = 36");
    assert.equal(row.rows[0].name, "New York State");

    for (const id of bad) {
      sql.recorded.length = 0;
      const res = await post(cookie, `/org/wikidata%3AQ1/location/${encodeURIComponent(id)}/retract`, { source_id: "fixture:src" }, token);
      assert.equal(res.status, 400, id);
      assert.match(res.html, /positive integer/);
      assert.equal(sql.recorded.length, 0, id);
    }

    const missing = await get(cookie, "/geo/99");
    assert.equal(missing.status, 404);

    const retracted = await post(cookie, "/org/wikidata%3AQ1/location/4/retract", { source_id: "fixture:src" }, token);
    assert.equal(retracted.status, 303);
    const loc = await db.query<{ retracted: boolean }>("SELECT retracted FROM dex.org_location WHERE loc_id = 4");
    assert.equal(loc.rows[0].retracted, true);
  });
});
