// Local PGlite only. This file does not open a Neon connection.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import app from "../src/index.ts";
import { resetChangeCache } from "../src/change.ts";
import { setSqlFactory, type Sql } from "../src/db.ts";
import { MSG, mapDbError } from "../src/org-validate.ts";

const ENV = {
  ADMIN_PASSWORD: "secret",
  SESSION_SECRET: "test-session-secret-value",
  DATABASE_URL: "postgres://fixture",
};

const FIXTURE = `
CREATE SCHEMA dex;
CREATE TYPE dex.org_label AS ENUM ('incorporated', 'sovereign', 'unincorporated');
CREATE TYPE dex.image_role AS ENUM ('seal', 'flag', 'logo', 'photo', 'icon');
CREATE TYPE dex.relation_t AS ENUM ('parent_org','owned_by','subsidiary_of','brand_of','member_of','parent','in_county','area','predecessor','consolidated_with','operates');
CREATE TYPE dex.loc_role AS ENUM ('hq_in','establishment_at','office','mailing','seat');

CREATE TABLE dex.license (
  license_id text PRIMARY KEY,
  name text NOT NULL
);
INSERT INTO dex.license (license_id, name) VALUES
  ('fair-use', 'Fair use'),
  ('cc-by-4.0', 'CC BY 4.0'),
  ('pd', 'Public domain');

CREATE TABLE dex.country (
  iso2 char(2) PRIMARY KEY CHECK (iso2 ~ '^[a-z]{2}$'),
  name text NOT NULL
);
INSERT INTO dex.country (iso2, name) VALUES ('us', 'United States'), ('ca', 'Canada'), ('fr', 'France');

CREATE TABLE dex.source (
  source_id text PRIMARY KEY,
  title text,
  url text,
  sid smallint GENERATED ALWAYS AS IDENTITY UNIQUE
);
INSERT INTO dex.source (source_id, title, url) VALUES
  ('fixture:src', 'Fixture source', 'https://example.com/src');

CREATE TABLE dex.kind (
  kind text PRIMARY KEY,
  family text NOT NULL CHECK (family = ANY (ARRAY['government','institution','company','place','other'])),
  label text NOT NULL,
  id_prefix text,
  kid smallint GENERATED ALWAYS AS IDENTITY UNIQUE
);
INSERT INTO dex.kind (kind, family, label, id_prefix) VALUES
  ('nation', 'government', 'Country', 'nation:'),
  ('state', 'government', 'State', 'state:'),
  ('county', 'government', 'County', 'county:'),
  ('municipality', 'government', 'Municipality', 'muni:place: / municipality:'),
  ('company', 'company', 'Company', 'wikidata: / usd: / lei:'),
  ('brand', 'company', 'Brand', 'wikidata: / usd:'),
  ('nonprofit', 'institution', 'Nonprofit', 'wikidata: / usd: / ipeds:'),
  ('fund', 'company', 'Fund', 'wikidata: / usd:'),
  ('organization', 'other', 'Organization', 'wikidata: / usd:'),
  ('institution', 'institution', 'Institution', 'wikidata: / usd: / ipeds:'),
  ('other', 'other', 'Other', 'other:');

CREATE TABLE dex.id_scheme (
  scheme text PRIMARY KEY,
  label text NOT NULL,
  sch smallint GENERATED ALWAYS AS IDENTITY UNIQUE
);
INSERT INTO dex.id_scheme (scheme, label) VALUES ('insee_com', 'INSEE commune'), ('cog_pid6', 'Census PID');

CREATE TABLE dex.org_class (
  cid smallint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  level text,
  gov_status text,
  gov_type text
);
INSERT INTO dex.org_class (level, gov_status, gov_type) VALUES ('federal', 'government', 'federal_government');

CREATE TABLE dex.flagset (
  fs smallint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  flags text[] NOT NULL
);
INSERT INTO dex.flagset (flags) VALUES (ARRAY['tiger_funcstat:A']);

CREATE TABLE dex.org (
  nid integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  entity_id text NOT NULL UNIQUE,
  name text NOT NULL,
  brand_name boolean NOT NULL DEFAULT false,
  country char(2) NOT NULL REFERENCES dex.country (iso2),
  admin1 text,
  parent_nid integer REFERENCES dex.org (nid),
  wikidata_q integer,
  iso_3166_2 text,
  code text,
  website text,
  thumb_image_id integer,
  description text,
  valid_from date,
  valid_to date,
  meta jsonb,
  n_points integer,
  n_areas smallint,
  map_bbox_xmin integer,
  map_bbox_ymin integer,
  map_bbox_xmax integer,
  map_bbox_ymax integer,
  kid smallint NOT NULL REFERENCES dex.kind (kid),
  src smallint NOT NULL REFERENCES dex.source (sid),
  label dex.org_label,
  cid smallint REFERENCES dex.org_class (cid),
  fs smallint REFERENCES dex.flagset (fs),
  csch smallint REFERENCES dex.id_scheme (sch),
  cog_pid6 text,
  CONSTRAINT org_name_check CHECK (length(btrim(name)) >= 1),
  CONSTRAINT org_website_check CHECK (website IS NULL OR website ~* '^https?://'),
  CONSTRAINT org_check CHECK (valid_to IS NULL OR valid_from IS NULL OR valid_to >= valid_from),
  CONSTRAINT org_code_check CHECK (code IS NULL OR csch IS NOT NULL)
);
CREATE UNIQUE INDEX org_wikidata_q_key ON dex.org (wikidata_q) WHERE wikidata_q IS NOT NULL;
CREATE UNIQUE INDEX org_iso_3166_2_key ON dex.org (iso_3166_2) WHERE iso_3166_2 IS NOT NULL;
CREATE UNIQUE INDEX org_cog_pid6_key ON dex.org (cog_pid6) WHERE cog_pid6 IS NOT NULL;

CREATE TABLE dex.image (
  image_id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nid integer REFERENCES dex.org (nid) ON DELETE CASCADE,
  pid integer,
  role dex.image_role NOT NULL,
  url text,
  file text,
  license_id text REFERENCES dex.license (license_id),
  license_raw text,
  attribution text,
  source_url text,
  sha256 text,
  public boolean NOT NULL DEFAULT true,
  is_trademark boolean NOT NULL DEFAULT false,
  retrieved_at date,
  CONSTRAINT image_check CHECK ((nid IS NULL) <> (pid IS NULL)),
  CONSTRAINT image_check1 CHECK (
    (public = false OR license_id IS DISTINCT FROM 'fair-use')
    OR (is_trademark AND role = 'logo' AND coalesce(starts_with(url, 'https://'), false))
  )
);
ALTER TABLE dex.org
  ADD CONSTRAINT org_thumb_image_id_fkey
  FOREIGN KEY (thumb_image_id) REFERENCES dex.image (image_id)
  DEFERRABLE INITIALLY DEFERRED;

CREATE TABLE dex.org_source (
  nid integer NOT NULL REFERENCES dex.org (nid),
  sid smallint NOT NULL REFERENCES dex.source (sid),
  ord smallint NOT NULL,
  PRIMARY KEY (nid, ord)
);
CREATE TABLE dex.org_relation (
  child_nid integer NOT NULL REFERENCES dex.org (nid),
  parent_nid integer NOT NULL REFERENCES dex.org (nid),
  relation dex.relation_t NOT NULL,
  CHECK (child_nid <> parent_nid)
);
CREATE TABLE dex.org_location (
  loc_id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  location_key text NOT NULL UNIQUE,
  nid integer NOT NULL REFERENCES dex.org (nid),
  role dex.loc_role NOT NULL,
  name text,
  address text,
  retracted boolean NOT NULL DEFAULT false
);
CREATE TABLE dex.change (
  change_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  table_name text NOT NULL,
  record_id text NOT NULL,
  action text NOT NULL CHECK (action = ANY (ARRAY['insert','update','retire','unretire','retract','unretract'])),
  before jsonb,
  after jsonb,
  source_id text REFERENCES dex.source (source_id),
  citation_url text,
  note text
);
CREATE TABLE dex.geo_unit (
  unit_id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  country char(2),
  admin1 text,
  name text
);

CREATE OR REPLACE FUNCTION dex.org_id_check() RETURNS trigger LANGUAGE plpgsql AS $function$
BEGIN
  IF EXISTS (
    SELECT 1 FROM dex.kind k
     WHERE k.kid = new.kid
       AND k.kind IN ('company','brand','nonprofit','organization','fund','institution')
  ) AND new.entity_id !~ '^(wikidata:Q[0-9]+|usd:[0-9a-f-]{36}|ipeds:[0-9]{6}|lei:[0-9A-Z]{20})$' THEN
    RAISE EXCEPTION 'org %: company-like kinds need a wikidata:/usd:/ipeds:/lei: id', new.entity_id;
  END IF;
  RETURN new;
END
$function$;
CREATE TRIGGER org_id_check
  BEFORE INSERT OR UPDATE OF entity_id, kid ON dex.org
  FOR EACH ROW EXECUTE FUNCTION dex.org_id_check();

INSERT INTO dex.org (entity_id, name, country, kid, src, wikidata_q)
SELECT 'nation:us', 'United States', 'us', k.kid, s.sid, 30
FROM dex.kind k, dex.source s
WHERE k.kind = 'nation' AND s.source_id = 'fixture:src';

INSERT INTO dex.org (entity_id, name, country, admin1, parent_nid, wikidata_q, iso_3166_2, kid, src, label)
SELECT 'state:36', 'New York', 'us', 'us-ny', n.nid, 1384, 'US-NY', k.kid, s.sid, 'incorporated'
FROM dex.kind k, dex.source s, dex.org n
WHERE k.kind = 'state' AND s.source_id = 'fixture:src' AND n.entity_id = 'nation:us';

INSERT INTO dex.org (entity_id, name, country, admin1, parent_nid, kid, src, label, cog_pid6)
SELECT 'county:36061', 'New York County', 'us', 'us-ny', n.nid, k.kid, s.sid, 'incorporated', '166367'
FROM dex.kind k, dex.source s, dex.org n
WHERE k.kind = 'county' AND s.source_id = 'fixture:src' AND n.entity_id = 'state:36';

INSERT INTO dex.org (entity_id, name, country, kid, src, wikidata_q)
SELECT 'wikidata:Q1', 'Existing Co', 'us', k.kid, s.sid, 1
FROM dex.kind k, dex.source s
WHERE k.kind = 'company' AND s.source_id = 'fixture:src';

INSERT INTO dex.org (entity_id, name, country, admin1, kid, src, wikidata_q)
SELECT 'wikidata:Q2', 'French Co', 'fr', 'fr-idf', k.kid, s.sid, 2
FROM dex.kind k, dex.source s
WHERE k.kind = 'company' AND s.source_id = 'fixture:src';

INSERT INTO dex.geo_unit (country, admin1, name) VALUES ('ca', 'ca-on', 'Ontario');
`;

type Rec = { text: string; values: unknown[] };
type TestSql = Sql & { recorded: Rec[]; transaction: (fn: (txn: Sql) => unknown[]) => Promise<unknown[]> };

function compile(strings: TemplateStringsArray, values: unknown[]): Rec {
  let text = "";
  for (let i = 0; i < strings.length; i++) {
    text += strings[i];
    if (i < values.length) text += `$${i + 1}`;
  }
  return { text, values };
}

function pgliteSql(db: PGlite): TestSql {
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
  }) as TestSql;
  sql.recorded = recorded;
  sql.query = ((text: string, values?: unknown[]) => exec(text, values ?? [])) as Sql["query"];
  sql.transaction = async (build) => {
    const queries = build(sql) as { text: string; values: unknown[] }[];
    await db.exec("BEGIN");
    try {
      const results = [];
      for (const q of queries) {
        recorded.push({ text: q.text, values: [...q.values] });
        const res = await db.query(q.text, q.values);
        results.push(res.rows);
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

type Ctx = { db: PGlite; sql: TestSql; cookie: string };

async function login(): Promise<string> {
  const res = await app.request("http://admin.test/login", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ password: "secret" }),
  }, ENV);
  const raw = res.headers.get("set-cookie") || "";
  const m = /__Host-dexadmin=([^;]+)/.exec(raw);
  if (!m) throw new Error(`login failed ${res.status} ${raw}`);
  return `__Host-dexadmin=${m[1]}`;
}

async function withFixture(fn: (ctx: Ctx) => Promise<void>): Promise<void> {
  resetChangeCache();
  const db = new PGlite();
  const sql = pgliteSql(db);
  setSqlFactory(() => sql);
  try {
    await db.exec(FIXTURE);
    const cookie = await login();
    await fn({ db, sql, cookie });
  } finally {
    setSqlFactory(null);
    resetChangeCache();
    await db.close();
  }
}

async function csrf(cookie: string, path: string): Promise<{ csrf: string; html: string; status: number }> {
  const res = await app.request(`http://admin.test${path}`, { headers: { cookie } }, ENV);
  const html = await res.text();
  const m = /name="csrf" value="([^"]+)"/.exec(html);
  if (!m) throw new Error(`no csrf ${res.status} ${html.slice(0, 240)}`);
  return { csrf: m[1], html, status: res.status };
}

async function post(cookie: string, path: string, fields: Record<string, string>, token: string): Promise<Response> {
  const body = new URLSearchParams({ ...fields, csrf: token });
  return app.request(`http://admin.test${path}`, {
    method: "POST",
    headers: { cookie, "content-type": "application/x-www-form-urlencoded" },
    body,
  }, ENV);
}

function base(over: Record<string, string> = {}): Record<string, string> {
  return {
    entity_id: "wikidata:Q100",
    name: "Acme",
    kind: "company",
    country: "us",
    source_id: "fixture:src",
    ...over,
  };
}

async function hasEntity(db: PGlite, id: string): Promise<boolean> {
  const res = await db.query("SELECT 1 FROM dex.org WHERE entity_id = $1", [id]);
  return res.rows.length > 0;
}

async function changes(db: PGlite, id: string): Promise<Record<string, unknown>[]> {
  const res = await db.query<Record<string, unknown>>(
    "SELECT action, record_id, source_id, before, after FROM dex.change WHERE table_name = 'org' AND record_id = $1 ORDER BY change_id",
    [id],
  );
  return res.rows;
}

test("create and edit write the org, the source link, and an audit row", async () => {
  await withFixture(async ({ db, cookie }) => {
    const page = await csrf(cookie, "/org/new");
    assert.equal(page.status, 200);
    assert.match(page.html, /Part of/);
    assert.match(page.html, /About/);
    assert.match(page.html, /Census of Governments ID/);
    assert.match(page.html, /ISO 3166-2/);
    assert.match(page.html, />wikidata</);
    assert.match(page.html, /<optgroup label="government">/);
    assert.match(page.html, /<optgroup label="company">/);
    assert.match(page.html, /@media \(max-width: 720px\)/);

    const created = await post(cookie, "/org", base({
      name: "Acme Widgets",
      brand_name: "1",
      admin1: "US-NY",
      parent_entity_id: "nation:us",
      wikidata_q: "100",
      iso_3166_2: "US-AC",
      website: "HTTPS://acme.example",
      description: "Widgets",
      valid_from: "2020-01-01",
      label: "incorporated",
      cog_pid6: "555111",
    }), page.csrf);
    assert.equal(created.status, 303);
    assert.equal(created.headers.get("location"), "/org/wikidata%3AQ100");

    const row = await db.query<Record<string, unknown>>(
      `SELECT name, brand_name, lower(admin1) AS admin1, website, description, wikidata_q::int AS wikidata_q,
              parent_nid, label::text AS label, cog_pid6
       FROM dex.org WHERE entity_id = 'wikidata:Q100'`,
    );
    assert.equal(row.rows[0].name, "Acme Widgets");
    assert.equal(row.rows[0].brand_name, true);
    assert.equal(row.rows[0].admin1, "us-ny");
    assert.equal(row.rows[0].website, "HTTPS://acme.example");
    assert.equal(row.rows[0].description, "Widgets");
    assert.equal(Number(row.rows[0].wikidata_q), 100);
    assert.equal(row.rows[0].label, "incorporated");
    assert.equal(row.rows[0].cog_pid6, "555111");
    assert.ok(row.rows[0].parent_nid);

    const link = await db.query(
      `SELECT s.source_id FROM dex.org_source os
       JOIN dex.source s ON s.sid = os.sid
       JOIN dex.org o ON o.nid = os.nid
       WHERE o.entity_id = 'wikidata:Q100'`,
    );
    assert.equal(link.rows[0].source_id, "fixture:src");

    const audit = await changes(db, "wikidata:Q100");
    assert.equal(audit.length, 1);
    assert.equal(audit[0].action, "insert");
    assert.equal(audit[0].source_id, "fixture:src");
    const after = audit[0].after as { name: string; kind: string };
    assert.equal(after.name, "Acme Widgets");
    assert.equal(after.kind, "company");

    const editPage = await csrf(cookie, "/org/wikidata%3AQ100");
    assert.equal(editPage.status, 200);
    assert.match(editPage.html, /Acme Widgets/);
    const edited = await post(cookie, "/org/wikidata%3AQ100", base({
      entity_id: "wikidata:Q100",
      name: "Acme Incorporated",
      admin1: "us-ny",
      parent_entity_id: "nation:us",
      wikidata_q: "100",
      iso_3166_2: "US-AC",
      website: "HTTPS://acme.example",
      description: "Widgets",
      valid_from: "2020-01-01",
      label: "incorporated",
      cog_pid6: "555111",
      brand_name: "1",
    }), editPage.csrf);
    assert.equal(edited.status, 303);
    const afterEdit = await changes(db, "wikidata:Q100");
    assert.equal(afterEdit.length, 2);
    assert.equal(afterEdit[1].action, "update");
    const before = afterEdit[1].before as { name: string };
    const next = afterEdit[1].after as { name: string };
    assert.equal(before.name, "Acme Widgets");
    assert.equal(next.name, "Acme Incorporated");
  });
});

test("each entity_id format is accepted and each mismatch is rejected before insert", async () => {
  await withFixture(async ({ db, cookie }) => {
    const token = (await csrf(cookie, "/org/new")).csrf;
    const valid: [string, string][] = [
      ["company", "wikidata:Q42"],
      ["company", "usd:12345678-abcd-abcd-abcd-123456789abc"],
      ["institution", "ipeds:123456"],
      ["fund", "lei:5493001KJTIIGC8Y1R12"],
    ];
    for (const [kind, entity_id] of valid) {
      const res = await post(cookie, "/org", base({ kind, entity_id, name: entity_id }), token);
      assert.equal(res.status, 303, entity_id);
      assert.equal(await hasEntity(db, entity_id), true);
    }
    const invalid: [string, string, string][] = [
      ["company", "wikidata:q42", "wikidata:Q123"],
      ["company", "wikidata:Q", "wikidata:Q123"],
      ["company", "wikidata:Q12a", "wikidata:Q123"],
      ["company", "usd:123", "36 lowercase"],
      ["company", "usd:12345678-ABCD-ABCD-ABCD-123456789ABC", "36 lowercase"],
      ["institution", "ipeds:12345", "6 digits"],
      ["institution", "ipeds:1234567", "6 digits"],
      ["institution", "ipeds:12345A", "6 digits"],
      ["fund", "lei:5493001kjtiigc8y1r12", "20 uppercase"],
      ["fund", "lei:5493001KJTIIGC8Y1R1", "20 uppercase"],
      ["fund", "lei:5493001KJTIIGC8Y1R123", "20 uppercase"],
      ["company", "nation:zz", MSG.entityFormat],
    ];
    for (const [kind, entity_id, message] of invalid) {
      const res = await post(cookie, "/org", base({ kind, entity_id, name: "Rejected" }), token);
      const html = await res.text();
      assert.equal(res.status, 400, entity_id);
      assert.ok(html.includes(message), `${entity_id} => ${html.slice(0, 400)}`);
      assert.equal(await hasEntity(db, entity_id), false, entity_id);
      const audit = await changes(db, entity_id);
      assert.equal(audit.length, 0);
    }
  });
});

test("validation rules reject the write and name the field", async () => {
  await withFixture(async ({ db, cookie }) => {
    const token = (await csrf(cookie, "/org/new")).csrf;
    const cases: [Record<string, string>, string][] = [
      [base({ name: "   " }), MSG.name],
      [base({ entity_id: "muni:place:1", kind: "nope" }), MSG.kind],
      [base({ country: "zz" }), MSG.country],
      [base({ country: "USA" }), MSG.countryShape],
      [base({ admin1: "fr-idf" }), "chosen country"],
      [base({ admin1: "us-nyyy" }), MSG.admin1],
      [base({ website: "example.com" }), MSG.website],
      [base({ website: "javascript:alert(1)" }), MSG.website],
      [base({ label: "city" }), MSG.label],
      [base({ valid_from: "2020-05-01", valid_to: "2020-01-01" }), MSG.dates],
      [base({ valid_from: "2020-02-31" }), MSG.dateFrom],
      [base({ entity_id: "wikidata:Q1" }), MSG.entityDup],
      [base({ wikidata_q: "30" }), MSG.wikiDup],
      [base({ wikidata_q: "Q30" }), MSG.wikiInt],
      [base({ iso_3166_2: "US-NY" }), MSG.isoDup],
      [base({ cog_pid6: "166367" }), MSG.cogDup],
      [base({ code: "ABC" }), MSG.code],
      [base({ parent_entity_id: "missing:nope" }), MSG.parent],
      [base({ source_id: "missing:src" }), MSG.source],
      [base({ source_id: "", new_source_title: "T" }), MSG.sourceNeed],
      [base({ source_id: "fixture:src", new_source_title: "T", new_source_url: "https://example.com/n" }), MSG.sourceBoth],
      [base({ csch: "99" }), MSG.scheme],
      [base({ meta: "{not json" }), MSG.meta],
    ];
    for (const [fields, message] of cases) {
      const res = await post(cookie, "/org", fields, token);
      const html = await res.text();
      assert.equal(res.status, 400, message);
      assert.ok(html.includes(message), message);
      assert.equal(await hasEntity(db, fields.entity_id), fields.entity_id === "wikidata:Q1");
    }
    const escaped = await post(cookie, "/org", base({ name: "Acme <b>", website: "nope" }), token);
    const body = await escaped.text();
    assert.match(body, /Acme &lt;b&gt;/);
    assert.equal(body.includes("Acme <b>"), false);

    const selfPage = await csrf(cookie, "/org/nation%3Aus");
    const selfRes = await post(cookie, "/org/nation%3Aus", {
      entity_id: "nation:us",
      name: "United States",
      kind: "nation",
      country: "us",
      source_id: "fixture:src",
      parent_entity_id: "nation:us",
      wikidata_q: "30",
    }, selfPage.csrf);
    assert.equal(selfRes.status, 400);
    assert.match(await selfRes.text(), new RegExp(MSG.self));

    const cycle = await post(cookie, "/org/nation%3Aus", {
      entity_id: "nation:us",
      name: "United States",
      kind: "nation",
      country: "us",
      source_id: "fixture:src",
      parent_entity_id: "state:36",
      wikidata_q: "30",
    }, selfPage.csrf);
    assert.equal(cycle.status, 400);
    assert.match(await cycle.text(), new RegExp(MSG.cycle));
    const parent = await db.query("SELECT parent_nid FROM dex.org WHERE entity_id = 'nation:us'");
    assert.equal(parent.rows[0].parent_nid, null);
  });
});

test("admin1 choices are limited to the chosen country", async () => {
  await withFixture(async ({ cookie }) => {
    const us = await csrf(cookie, "/org/new?find=1&country=us");
    const usList = /<datalist id="admin1-list">([\s\S]*?)<\/datalist>/.exec(us.html)?.[1] ?? "";
    assert.match(usList, /us-ny/);
    assert.doesNotMatch(usList, /fr-idf/);
    assert.doesNotMatch(usList, /ca-on/);
    const fr = await csrf(cookie, "/org/new?find=1&country=fr");
    const frList = /<datalist id="admin1-list">([\s\S]*?)<\/datalist>/.exec(fr.html)?.[1] ?? "";
    assert.match(frList, /fr-idf/);
    assert.doesNotMatch(frList, /us-ny/);
    const ca = await csrf(cookie, "/org/new?find=1&country=ca");
    const caList = /<datalist id="admin1-list">([\s\S]*?)<\/datalist>/.exec(ca.html)?.[1] ?? "";
    assert.match(caList, /ca-on/);
    assert.doesNotMatch(caList, /us-ny/);
  });
});

test("fair-use images follow the logo rule and other images save", async () => {
  await withFixture(async ({ db, cookie }) => {
    const token = (await csrf(cookie, "/org/new")).csrf;
    const good = await post(cookie, "/org", base({
      entity_id: "wikidata:Q300",
      name: "Logo Co",
      new_role: "logo",
      new_license_id: "fair-use",
      new_public: "1",
      new_is_trademark: "1",
      new_url: "https://cdn.example/logo.svg",
      thumb: "new",
    }), token);
    assert.equal(good.status, 303, await good.clone().text());
    const saved = await db.query<Record<string, unknown>>(
      `SELECT i.public, i.is_trademark, i.role::text AS role, i.url, o.thumb_image_id
       FROM dex.image i JOIN dex.org o ON o.nid = i.nid
       WHERE o.entity_id = 'wikidata:Q300'`,
    );
    assert.equal(saved.rows[0].public, true);
    assert.equal(saved.rows[0].is_trademark, true);
    assert.equal(saved.rows[0].role, "logo");
    assert.equal(saved.rows[0].url, "https://cdn.example/logo.svg");
    assert.equal(Number(saved.rows[0].thumb_image_id) > 0, true);

    const blocked: Record<string, string>[] = [
      { new_role: "logo", new_license_id: "fair-use", new_public: "1", new_url: "https://cdn.example/logo.svg" },
      { new_role: "seal", new_license_id: "fair-use", new_public: "1", new_is_trademark: "1", new_url: "https://cdn.example/seal.svg" },
      { new_role: "logo", new_license_id: "fair-use", new_public: "1", new_is_trademark: "1", new_url: "http://cdn.example/logo.svg" },
      { new_role: "logo", new_license_id: "fair-use", new_public: "1", new_is_trademark: "1", new_file: "Mark.svg" },
      { new_role: "logo", new_license_id: "fair-use", new_public: "1", new_is_trademark: "1", new_url: "HTTPS://cdn.example/logo.svg" },
    ];
    for (const [i, image] of blocked.entries()) {
      const id = `wikidata:Q${400 + i}`;
      const res = await post(cookie, "/org", base({ entity_id: id, name: "Blocked", ...image }), token);
      const html = await res.text();
      assert.equal(res.status, 400, id);
      assert.ok(html.includes(MSG.fair), html.slice(0, 500));
      assert.equal(await hasEntity(db, id), false);
    }

    const allowed: Record<string, string>[] = [
      { entity_id: "wikidata:Q501", new_role: "photo", new_license_id: "fair-use", new_url: "http://cdn.example/photo.jpg", new_file: "Private.jpg" },
      { entity_id: "wikidata:Q502", new_role: "logo", new_license_id: "cc-by-4.0", new_public: "1", new_url: "http://cdn.example/free.svg" },
      { entity_id: "wikidata:Q503", new_role: "logo", new_public: "1", new_url: "https://cdn.example/unlicensed.svg" },
    ];
    for (const image of allowed) {
      const res = await post(cookie, "/org", base({ name: image.entity_id, ...image }), token);
      assert.equal(res.status, 303, image.entity_id);
    }
    const privateRow = await db.query(
      `SELECT public FROM dex.image i JOIN dex.org o ON o.nid = i.nid WHERE o.entity_id = 'wikidata:Q501'`,
    );
    assert.equal(privateRow.rows[0].public, false);

    const edit = await csrf(cookie, "/org/wikidata%3AQ501");
    const idRes = await db.query<{ image_id: number }>(
      `SELECT i.image_id FROM dex.image i JOIN dex.org o ON o.nid = i.nid WHERE o.entity_id = 'wikidata:Q501'`,
    );
    const imageId = String(idRes.rows[0].image_id);
    const turnedPublic = await post(cookie, "/org/wikidata%3AQ501", base({
      entity_id: "wikidata:Q501",
      name: "wikidata:Q501",
      img_id: imageId,
      [`img_${imageId}_role`]: "photo",
      [`img_${imageId}_license_id`]: "fair-use",
      [`img_${imageId}_public`]: "1",
      [`img_${imageId}_url`]: "http://cdn.example/photo.jpg",
      [`img_${imageId}_file`]: "Private.jpg",
      thumb: imageId,
    }), edit.csrf);
    assert.equal(turnedPublic.status, 400);
    assert.match(await turnedPublic.text(), new RegExp(MSG.fair.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    const still = await db.query("SELECT public FROM dex.image WHERE image_id = $1", [Number(imageId)]);
    assert.equal(still.rows[0].public, false);
  });
});

test("database constraint failures map to the same messages", async () => {
  await withFixture(async ({ db }) => {
    async function fail(query: string, params: unknown[] = []): Promise<Fieldish> {
      try {
        await db.query(query, params);
      } catch (err) {
        return { err, mapped: mapDbError(err) };
      }
      throw new Error("query was accepted: " + query);
    }
    type Fieldish = { err: unknown; mapped: Record<string, string> };
    const dump = (e: unknown) => {
      const x = e as { code?: string; message?: string };
      return `${x.code ?? ""} ${x.message ?? e}`;
    };
    const web = await fail(
      `INSERT INTO dex.org (entity_id, name, country, kid, src, website)
       SELECT 'muni:place:badweb', 'Bad', 'us', k.kid, s.sid, 'notaurl'
       FROM dex.kind k, dex.source s WHERE k.kind = 'municipality' AND s.source_id = 'fixture:src'`,
    );
    assert.equal(web.mapped.website, MSG.website, dump(web.err));
    const dup = await fail(
      `INSERT INTO dex.org (entity_id, name, country, kid, src)
       SELECT 'nation:us', 'Dup', 'us', k.kid, s.sid FROM dex.kind k, dex.source s
       WHERE k.kind = 'nation' AND s.source_id = 'fixture:src'`,
    );
    assert.equal(dup.mapped.entity_id, MSG.entityDup, dump(dup.err));
    const dates = await fail(
      `INSERT INTO dex.org (entity_id, name, country, kid, src, valid_from, valid_to)
       SELECT 'muni:place:dates', 'Dates', 'us', k.kid, s.sid, DATE '2020-05-01', DATE '2020-01-01'
       FROM dex.kind k, dex.source s WHERE k.kind = 'municipality' AND s.source_id = 'fixture:src'`,
    );
    assert.equal(dates.mapped.valid_to, MSG.dates, dump(dates.err));
    const trigger = await fail(
      `INSERT INTO dex.org (entity_id, name, country, kid, src)
       SELECT 'nation:zz', 'Bad Co', 'us', k.kid, s.sid FROM dex.kind k, dex.source s
       WHERE k.kind = 'company' AND s.source_id = 'fixture:src'`,
    );
    assert.equal(trigger.mapped.entity_id, MSG.entityFormat, dump(trigger.err));
    const image = await fail(
      `INSERT INTO dex.image (nid, role, url, license_id, public, is_trademark)
       SELECT nid, 'logo', 'https://cdn.example/x.svg', 'fair-use', true, false
       FROM dex.org WHERE entity_id = 'wikidata:Q1'`,
    );
    assert.equal(image.mapped.new_public, MSG.fair, dump(image.err));
    const wiki = await fail(
      `INSERT INTO dex.org (entity_id, name, country, kid, src, wikidata_q)
       SELECT 'wikidata:Q9', 'Dup Q', 'us', k.kid, s.sid, 1 FROM dex.kind k, dex.source s
       WHERE k.kind = 'company' AND s.source_id = 'fixture:src'`,
    );
    assert.equal(wiki.mapped.wikidata_q, MSG.wikiDup, dump(wiki.err));
  });
});

test("a constraint raised during save is shown without the database text", async () => {
  await withFixture(async ({ db, sql, cookie }) => {
    const real = sql.transaction.bind(sql);
    let thrown = false;
    sql.transaction = async () => {
      thrown = true;
      throw Object.assign(new Error('duplicate key value violates unique constraint "org_entity_id_key"'), { code: "23505" });
    };
    const token = (await csrf(cookie, "/org/new")).csrf;
    const res = await post(cookie, "/org", base({ entity_id: "wikidata:Q555", name: "Race" }), token);
    const html = await res.text();
    assert.equal(thrown, true);
    assert.equal(res.status, 400);
    assert.match(html, new RegExp(MSG.entityDup));
    assert.equal(await hasEntity(db, "wikidata:Q555"), false);
    sql.transaction = async () => {
      throw Object.assign(new Error("secret syntax near SELECT password"), { code: "42601" });
    };
    const hidden = await post(cookie, "/org", base({ entity_id: "wikidata:Q556", name: "Hidden" }), token);
    const hiddenHtml = await hidden.text();
    assert.equal(hidden.status, 400);
    assert.match(hiddenHtml, /Nothing was saved/);
    assert.equal(hiddenHtml.includes("secret syntax"), false);
    sql.transaction = real;
  });
});

test("auth and CSRF are required and a failed check does not query", async () => {
  await withFixture(async ({ sql, cookie }) => {
    let hits = 0;
    setSqlFactory(() => {
      hits++;
      return sql;
    });
    const anon = await app.request("http://admin.test/org/new", {}, ENV);
    assert.equal(anon.status, 401);
    const anonPost = await app.request("http://admin.test/org", { method: "POST", body: new URLSearchParams(base()) }, ENV);
    assert.equal(anonPost.status, 401);
    const anonEdit = await app.request("http://admin.test/org/state%3A36", {}, ENV);
    assert.equal(anonEdit.status, 401);
    assert.equal(hits, 0);
    const before = sql.recorded.length;
    const denied = await app.request("http://admin.test/org", {
      method: "POST",
      headers: { cookie, "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(base()),
    }, ENV);
    assert.equal(denied.status, 403);
    assert.match(await denied.text(), /CSRF/);
    assert.equal(sql.recorded.length, before);
    const missing = await app.request("http://admin.test/org/does-not-exist", { headers: { cookie } }, ENV);
    assert.equal(missing.status, 404);
  });
});

test("user text stays in SQL parameters", async () => {
  await withFixture(async ({ db, sql, cookie }) => {
    const danger = "O'Hare'); DROP TABLE dex.org;--";
    const token = (await csrf(cookie, "/org/new")).csrf;
    sql.recorded.length = 0;
    const res = await post(cookie, "/org", base({
      entity_id: "muni:place:ohare1",
      kind: "municipality",
      name: danger,
      description: danger,
    }), token);
    assert.equal(res.status, 303, await res.clone().text());
    assert.ok(sql.recorded.some((q) => q.values.includes(danger)));
    for (const q of sql.recorded) {
      assert.equal(q.text.includes("O'Hare"), false, q.text);
      assert.equal(q.text.includes("DROP TABLE"), false, q.text);
    }
    assert.ok(sql.recorded.some((q) => q.text.includes("INSERT INTO dex.org") && /\$\d+/.test(q.text)));
    const row = await db.query<{ name: string }>("SELECT name FROM dex.org WHERE entity_id = $1", ["muni:place:ohare1"]);
    assert.equal(row.rows[0].name, danger);
    const still = await db.query<{ t: string }>("SELECT to_regclass('dex.org')::text AS t");
    assert.equal(still.rows[0].t, "dex.org");
  });
});

test("retire still writes valid_to and an audit row", async () => {
  await withFixture(async ({ db, cookie }) => {
    const page = await csrf(cookie, "/org/state%3A36");
    const res = await post(cookie, "/org/state%3A36/retire", {
      valid_to: "2024-01-15",
      source_id: "fixture:src",
    }, page.csrf);
    assert.equal(res.status, 303);
    const row = await db.query("SELECT valid_to::text AS valid_to FROM dex.org WHERE entity_id = 'state:36'");
    assert.match(String(row.rows[0].valid_to), /2024-01-15/);
    const audit = await changes(db, "state:36");
    assert.equal(audit[0].action, "retire");
    assert.equal(audit[0].source_id, "fixture:src");
  });
});

test("parent search finds a name and does not write", async () => {
  await withFixture(async ({ db, cookie }) => {
    const before = await db.query("SELECT count(*)::int AS n FROM dex.change");
    const page = await csrf(cookie, "/org/new?find=1&parent_q=French&country=fr&name=Draft");
    assert.match(page.html, /French Co/);
    assert.match(page.html, /wikidata:Q2/);
    assert.match(page.html, /value="Draft"/);
    const after = await db.query("SELECT count(*)::int AS n FROM dex.change");
    assert.equal(Number(after.rows[0].n), Number(before.rows[0].n));
  });
});

test("detail Edit link opens the org form", async () => {
  await withFixture(async ({ cookie }) => {
    const detailRes = await app.request("http://admin.test/org/nation%3Aus/detail", { headers: { cookie } }, ENV);
    assert.equal(detailRes.status, 200);
    const detailHtml = await detailRes.text();
    assert.match(detailHtml, /href="\/org\/nation%3Aus">Edit<\/a>/);
    const form = await csrf(cookie, "/org/nation%3Aus");
    assert.equal(form.status, 200);
    assert.match(form.html, /<form method="post" action="\/org\/nation%3Aus"/);
    assert.match(form.html, /name="entity_id"[^>]*value="nation:us"/);
    assert.match(form.html, /United States/);
    assert.match(form.html, /<button type="submit">Save<\/button>/);
  });
});

function entityLookups(qs: Rec[]): Rec[] {
  return qs.filter((q) => /FROM dex\.org o\b/.test(q.text) && /o\.entity_id = \$1\b/.test(q.text));
}

function nidLookups(qs: Rec[]): Rec[] {
  return qs.filter((q) => /o\.nid = \$1::integer\b/.test(q.text));
}

function assertNoSeqScan(qs: Rec[]): void {
  assert.equal(qs.some((q) => q.text.includes("nid::text")), false);
  for (const q of entityLookups(qs)) assert.equal(/\bOR\b/.test(q.text), false);
}

test("org form looks up entity_id before nid", async () => {
  await withFixture(async ({ db, sql, cookie }) => {
    await db.exec(`
      INSERT INTO dex.org (nid, entity_id, name, country, kid, src)
      OVERRIDING SYSTEM VALUE
      SELECT 9, '2', 'Numeric id', 'us', k.kid, s.sid
      FROM dex.kind k, dex.source s
      WHERE k.kind = 'other' AND s.source_id = 'fixture:src'
    `);
    const before = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM dex.org");

    async function hit(path: string): Promise<{ status: number; html: string; qs: Rec[] }> {
      const start = sql.recorded.length;
      const res = await app.request(`http://admin.test${path}`, { headers: { cookie } }, ENV);
      return { status: res.status, html: await res.text(), qs: sql.recorded.slice(start) };
    }

    const byEntity = await hit("/org/2");
    assert.equal(byEntity.status, 200);
    assert.match(byEntity.html, /<h2>Numeric id<\/h2>/);
    assert.match(byEntity.html, /name="entity_id"[^>]*value="2"/);
    assert.equal(byEntity.html.includes("<h2>New York</h2>"), false);
    assert.deepEqual(entityLookups(byEntity.qs).map((q) => q.values), [["2"]]);
    assert.equal(nidLookups(byEntity.qs).length, 0);
    assertNoSeqScan(byEntity.qs);

    const byNid = await hit("/org/1");
    assert.equal(byNid.status, 200);
    assert.match(byNid.html, /<h2>United States<\/h2>/);
    assert.match(byNid.html, /action="\/org\/nation%3Aus"/);
    const nidEntity = entityLookups(byNid.qs);
    const nidFallback = nidLookups(byNid.qs);
    assert.deepEqual(nidEntity.map((q) => q.values), [["1"]]);
    assert.deepEqual(nidFallback.map((q) => q.values), [["1"]]);
    assert.ok(byNid.qs.indexOf(nidEntity[0]) < byNid.qs.indexOf(nidFallback[0]));
    assertNoSeqScan(byNid.qs);

    const missing = await hit("/org/" + encodeURIComponent("missing:nope"));
    assert.equal(missing.status, 404);
    assert.match(missing.html, /No org with that id/);
    assert.deepEqual(entityLookups(missing.qs).map((q) => q.values), [["missing:nope"]]);
    assert.equal(nidLookups(missing.qs).length, 0);
    assertNoSeqScan(missing.qs);

    const absent = await hit("/org/999999");
    assert.equal(absent.status, 404);
    assert.match(absent.html, /No org with that id/);
    assert.deepEqual(entityLookups(absent.qs).map((q) => q.values), [["999999"]]);
    assert.deepEqual(nidLookups(absent.qs).map((q) => q.values), [["999999"]]);
    assertNoSeqScan(absent.qs);

    const overflow = await hit("/org/2147483648");
    assert.equal(overflow.status, 404);
    assert.equal(nidLookups(overflow.qs).length, 0);
    assert.deepEqual(entityLookups(overflow.qs).map((q) => q.values), [["2147483648"]]);

    const after = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM dex.org");
    assert.equal(after.rows[0].n, before.rows[0].n);
  });
});

test("fixture form HTML for screenshots", async () => {
  if (!process.env.ORG_FORM_SHOT) return;
  await withFixture(async ({ cookie }) => {
    const created = await csrf(cookie, "/org/new");
    const res = await post(cookie, "/org", base({
      entity_id: "wikidata:Q880",
      name: "Northwind Traders",
      brand_name: "1",
      admin1: "us-ny",
      parent_entity_id: "state:36",
      wikidata_q: "880",
      iso_3166_2: "US-NW",
      website: "https://northwind.example",
      description: "A sample company used to show the org form.",
      valid_from: "1998-01-01",
      label: "incorporated",
      cog_pid6: "880001",
      new_role: "logo",
      new_license_id: "fair-use",
      new_public: "1",
      new_is_trademark: "1",
      new_url: "https://cdn.example/northwind.svg",
      thumb: "new",
    }), created.csrf);
    assert.equal(res.status, 303);
    const edit = await csrf(cookie, "/org/wikidata%3AQ880");
    const fresh = await csrf(cookie, "/org/new");
    writeFileSync("/tmp/org-form-edit.html", edit.html);
    writeFileSync("/tmp/org-form-new.html", fresh.html);
  });
});
