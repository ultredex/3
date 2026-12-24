import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { after, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import app from "../src/index.ts";
import { renderCatalog } from "../src/catalog-view.ts";
import type { CatalogParams, CatalogRow } from "../src/catalog.ts";
import { setSqlFactory, type Sql } from "../src/db.ts";
import { fetchOrgDetail, safeCatalogBack } from "../src/org-detail.ts";
import { ID_LABEL, idHref, idLabel, profileIdentifiers } from "../src/profile-labels.ts";

const ENV = {
  ADMIN_PASSWORD: "test-password",
  SESSION_SECRET: "test-session-secret",
  DATABASE_URL: "postgres://detail-test/local",
};

const queries: { text: string; values: unknown[] }[] = [];

function asSql(db: PGlite): Sql {
  const run = async (text: string, values: unknown[]) => {
    queries.push({ text, values });
    const res = await db.query<Record<string, unknown>>(text, values);
    return res.rows;
  };
  const fn = (async (strings: TemplateStringsArray, ...values: unknown[]) => {
    let text = "";
    strings.forEach((part, i) => {
      text += part;
      if (i < values.length) text += `$${i + 1}`;
    });
    return run(text, values);
  }) as unknown as Sql;
  (fn as unknown as { query: (text: string, values?: unknown[]) => Promise<Record<string, unknown>[]> }).query = (
    text: string,
    values?: unknown[],
  ) => run(text, values ?? []);
  return fn;
}

const SCHEMA = `
  CREATE SCHEMA dex;
  CREATE TYPE dex.org_label AS ENUM ('incorporated', 'sovereign', 'unincorporated');
  CREATE TYPE dex.image_role AS ENUM ('seal', 'flag', 'logo', 'photo', 'icon');
  CREATE TABLE dex.country (iso2 char(2) PRIMARY KEY, name text NOT NULL);
  CREATE TABLE dex.kind (
    kind text PRIMARY KEY,
    family text NOT NULL,
    label text NOT NULL,
    kid smallint UNIQUE NOT NULL
  );
  CREATE TABLE dex.source (
    source_id text PRIMARY KEY,
    sid smallint UNIQUE NOT NULL,
    title text,
    url text
  );
  CREATE TABLE dex.id_scheme (
    scheme text PRIMARY KEY,
    label text NOT NULL,
    sch smallint UNIQUE NOT NULL
  );
  CREATE TABLE dex.org (
    nid integer PRIMARY KEY,
    entity_id text NOT NULL UNIQUE,
    name text NOT NULL,
    brand_name boolean NOT NULL DEFAULT false,
    country char(2) NOT NULL,
    admin1 text,
    parent_nid integer,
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
    kid smallint NOT NULL,
    src smallint NOT NULL,
    label dex.org_label,
    cid smallint,
    fs smallint,
    csch smallint,
    cog_pid6 text
  );
  CREATE TABLE dex.org_ident (
    sch smallint NOT NULL,
    value text NOT NULL,
    nid integer NOT NULL,
    PRIMARY KEY (sch, value)
  );
  CREATE TABLE dex.image (
    image_id integer PRIMARY KEY,
    nid integer,
    role dex.image_role NOT NULL,
    url text,
    file text,
    license_id text,
    public boolean NOT NULL DEFAULT true,
    is_trademark boolean NOT NULL DEFAULT false
  );
  CREATE TABLE dex.change (
    change_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    at timestamptz NOT NULL DEFAULT now(),
    table_name text NOT NULL,
    record_id text NOT NULL,
    action text NOT NULL,
    source_id text,
    note text
  );
`;

type OrgSeed = {
  nid: number;
  entityId: string;
  name: string;
  kind: number;
  country?: string;
  admin1?: string | null;
  parent?: number | null;
  wikidata?: number | null;
  iso?: string | null;
  website?: string | null;
  description?: string | null;
  validFrom?: string | null;
  validTo?: string | null;
  label?: string | null;
  brand?: boolean;
  meta?: unknown;
  nAreas?: number | null;
  xmin?: number | null;
  cog?: string | null;
};

async function makeDb(full: boolean): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(SCHEMA);
  if (!full) {
    await db.exec("DROP TABLE dex.change");
    await db.exec("DROP TABLE dex.image");
    await db.exec("DROP TABLE dex.org_ident");
    await db.exec("DROP TABLE dex.id_scheme");
  }
  await db.query(`INSERT INTO dex.country (iso2, name) VALUES ('us', 'United States')`);
  await db.query(
    `INSERT INTO dex.kind (kind, family, label, kid) VALUES
      ('nation', 'government', 'Country', 1),
      ('state', 'government', 'State', 2),
      ('institution', 'institution', 'Institution', 3),
      ('company', 'company', 'Company', 4)`,
  );
  await db.query(
    `INSERT INTO dex.source (source_id, sid, title, url) VALUES ('fixture', 7, 'Fixture source', 'https://example.com/source')`,
  );
  const orgs: OrgSeed[] = [
    {
      nid: 1,
      entityId: "wikidata:Q30",
      name: "United States",
      kind: 1,
      admin1: null,
      wikidata: 30,
      iso: "us",
      website: "https://www.usa.gov/",
      description: "A federal republic.",
      validFrom: "1776-07-04",
      validTo: null,
      label: "sovereign",
      brand: false,
      meta: { note: "fixture" },
      nAreas: 3,
      xmin: -125,
    },
    {
      nid: 2,
      entityId: "state:36",
      name: "New York",
      kind: 2,
      admin1: "us-ny",
      parent: 1,
      iso: "us-ny",
      validFrom: "1788-07-26",
      validTo: "2020-01-01",
      label: "incorporated",
      cog: "3651000",
    },
    {
      nid: 3,
      entityId: "state:06",
      name: "California",
      kind: 2,
      admin1: "us-ca",
      parent: 1,
      label: "incorporated",
    },
    {
      nid: 4,
      entityId: "ipeds:165635",
      name: "National Aviation Academy of New England",
      kind: 3,
    },
    {
      nid: 5,
      entityId: "lei:5493001KJTIIGC8Y1R12",
      name: "Example LEI Company",
      kind: 4,
      brand: true,
    },
    {
      nid: 6,
      entityId: "usd:550e8400-e29b-41d4-a716-446655440000",
      name: "Example USD Org",
      kind: 4,
    },
    {
      nid: 7,
      entityId: "xss:1",
      name: "<script>alert(1)</script>",
      kind: 4,
      description: "safe",
      meta: { note: "<b>x</b>" },
    },
    {
      nid: 9,
      entityId: "2",
      name: "Numeric id",
      kind: 4,
    },
  ];
  for (const o of orgs) {
    await db.query(
      `INSERT INTO dex.org (
         nid, entity_id, name, brand_name, country, admin1, parent_nid, wikidata_q, iso_3166_2,
         website, description, valid_from, valid_to, meta, n_areas, map_bbox_xmin, kid, src, label, cog_pid6
       ) VALUES (
         $1, $2, $3, $4, 'us', $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb, $14, $15, $16, 7, $17::dex.org_label, $18
       )`,
      [
        o.nid,
        o.entityId,
        o.name,
        o.brand ?? false,
        o.admin1 ?? null,
        o.parent ?? null,
        o.wikidata ?? null,
        o.iso ?? null,
        o.website ?? null,
        o.description ?? null,
        o.validFrom ?? null,
        o.validTo ?? null,
        o.meta == null ? null : JSON.stringify(o.meta),
        o.nAreas ?? null,
        o.xmin ?? null,
        o.kind,
        o.label ?? null,
        o.cog ?? null,
      ],
    );
  }
  if (full) {
    await db.query(
      `INSERT INTO dex.id_scheme (scheme, label, sch) VALUES ('sec_ticker', 'NOT THE PUBLIC LABEL', 2)`,
    );
    await db.query(`INSERT INTO dex.org_ident (sch, value, nid) VALUES (2, 'ACME', 6)`);
    await db.query(
      `INSERT INTO dex.image (image_id, nid, role, url, file, license_id, public, is_trademark) VALUES
        (1, 1, 'flag', 'https://example.com/us-flag.svg', NULL, 'pd-usgov', true, false),
        (2, 1, 'seal', NULL, 'Great Seal.svg', 'cc-by-4.0', true, false),
        (3, 1, 'logo', 'https://example.com/mark.svg', NULL, 'fair-use', false, true)`,
    );
    await db.query(
      `INSERT INTO dex.change (at, table_name, record_id, action, source_id, note) VALUES
        ('2026-01-01T00:00:00Z', 'org', 'wikidata:Q30', 'insert', 'fixture', 'older'),
        ('2026-01-02T00:00:00Z', 'org', 'wikidata:Q30', 'update', 'fixture', 'newer')`,
    );
  }
  return db;
}

const ready = makeDb(true);
const bareReady = makeDb(false);

after(() => {
  setSqlFactory(null);
});

async function useDb(db: PGlite): Promise<void> {
  setSqlFactory(() => asSql(db));
}

async function login(): Promise<string> {
  const res = await app.request(
    "http://localhost/login",
    {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ password: ENV.ADMIN_PASSWORD }),
    },
    ENV,
  );
  assert.equal(res.status, 303);
  const set = res.headers.get("set-cookie");
  assert.ok(set);
  const pair = set.split(";")[0];
  assert.match(pair, /^__Host-dexadmin=/);
  return pair;
}

function get(path: string, cookie?: string): Promise<Response> {
  return app.request("http://localhost" + path, { headers: cookie ? { cookie } : {} }, ENV);
}

test("public profile labels and prefix links", () => {
  const main = readFileSync(new URL("../../app/src/web/main.ts", import.meta.url), "utf8");
  const block = main.slice(main.indexOf("const ID_LABEL"), main.indexOf("function idLabel"));
  for (const [key, label] of Object.entries(ID_LABEL)) {
    assert.match(block, new RegExp(`${key}: "${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`));
    assert.equal(idLabel(key), label);
  }
  assert.equal(idLabel("wikidata"), "wikidata");
  assert.equal(idLabel("ipeds"), "ipeds");
  assert.equal(idLabel("lei"), "lei");
  assert.equal(idLabel("usd"), "usd");
  assert.equal(idHref("wikidata", "Q30"), "https://www.wikidata.org/wiki/Q30");
  assert.equal(idHref("lei", "5493001KJTIIGC8Y1R12"), "https://search.gleif.org/#/record/5493001KJTIIGC8Y1R12");
  assert.equal(idHref("ipeds", "165635"), null);
  assert.equal(idHref("usd", "550e8400-e29b-41d4-a716-446655440000"), null);
  assert.equal(idHref("fec_2", "H0NY00000"), "https://www.fec.gov/data/candidate/H0NY00000/");
  assert.match(main, /wikidata: `https:\/\/www\.wikidata\.org\/wiki\/\$\{v\}`/);
  assert.match(main, /lei: `https:\/\/search\.gleif\.org\/#\/record\/\$\{v\}`/);

  const both = profileIdentifiers({
    entityId: "wikidata:Q99",
    wikidataQ: 30,
    codeScheme: null,
    code: null,
    cogPid6: null,
    iso3166_2: "us",
    idents: [],
  });
  assert.deepEqual(both, [
    { scheme: "wikidata", value: "Q30" },
    { scheme: "iso3166_2", value: "us" },
  ]);
  assert.deepEqual(
    profileIdentifiers({
      entityId: "ipeds:165635",
      wikidataQ: null,
      codeScheme: null,
      code: null,
      cogPid6: null,
      iso3166_2: null,
      idents: [],
    }),
    [{ scheme: "ipeds", value: "165635" }],
  );
  assert.equal(safeCatalogBack("https://evil.example"), "/");
  assert.equal(safeCatalogBack("//evil.example"), "/");
  assert.equal(safeCatalogBack("/?q=city&country=us"), "/?q=city&country=us");
});

test("the browse name keeps the catalog query and the id still opens the editor", () => {
  const row: CatalogRow = {
    nid: 1,
    entity_id: "wikidata:Q30",
    name: "United States",
    kind: "nation",
    kind_label: "Country",
    country: "us",
    admin1: null,
    label: "sovereign",
    valid_to: null,
    status: "active",
  };
  const page = { rows: [row], matched: 1, total: 1, hasNext: false, hasPrev: false };
  const facets = { kinds: [], countries: [], admin1s: [], denominations: [] };
  const base: CatalogParams = {
    q: "",
    kind: "",
    country: "",
    admin1: "",
    status: "",
    label: "",
    website: "",
    wikidata: "",
    sort: "name",
    dir: "asc",
    size: 50,
    cursor: null,
    side: "after",
    pos: 1,
  };
  const plain = renderCatalog(base, page, facets);
  assert.match(plain, /<td><a href="\/org\/wikidata%3AQ30\/detail">United States<\/a><\/td>/);
  assert.match(plain, /<td class="mono"><a href="\/org\/wikidata%3AQ30">wikidata:Q30<\/a><\/td>/);
  const filtered = renderCatalog({ ...base, q: "united", country: "us", sort: "admin1", dir: "desc", size: 25 }, page, facets);
  assert.match(
    filtered,
    /href="\/org\/wikidata%3AQ30\/detail\?back=%2F%3Fq%3Dunited%26country%3Dus%26sort%3Dadmin1%26dir%3Ddesc%26size%3D25"/,
  );
});

test("detail route requires auth and does not query", async () => {
  const db = await ready;
  let hits = 0;
  setSqlFactory(() => {
    hits += 1;
    return asSql(db);
  });
  const res = await get("/org/wikidata%3AQ30/detail");
  assert.equal(res.status, 401);
  assert.equal(await res.text(), "Unauthorized");
  assert.equal(hits, 0);
});

test("detail route renders a record, relations, images, and public labels", async () => {
  const db = await ready;
  await useDb(db);
  const cookie = await login();
  const before = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM dex.change");
  queries.length = 0;
  const res = await get("/org/wikidata%3AQ30/detail?back=%2F%3Fq%3Dcity%26country%3Dus", cookie);
  assert.equal(res.status, 200);
  const html = await res.text();
  writeFileSync("/tmp/dex-admin-org-detail.html", html);
  assert.match(html, /<h2>United States <span class="active">Active<\/span><\/h2>/);
  assert.match(html, /href="\/\?q=city&amp;country=us"/);
  assert.match(html, /href="\/org\/wikidata%3AQ30">Edit<\/a>/);
  assert.equal(html.includes("<form"), true);
  assert.equal(html.includes('action="/org/'), false);
  for (const field of [
    "name",
    "brand_name",
    "entity_id",
    "wikidata_q",
    "label",
    "kind",
    "family",
    "country",
    "admin1",
    "iso_3166_2",
    "website",
    "description",
    "valid_from",
    "valid_to",
    "status",
    "src",
    "nid",
    "parent_nid",
    "code",
    "thumb_image_id",
    "meta",
    "n_points",
    "n_areas",
    "map_bbox_xmin",
    "kid",
    "cid",
    "fs",
    "csch",
    "cog_pid6",
  ]) {
    assert.match(html, new RegExp(`<th>${field}</th>`), field);
  }
  assert.match(html, /<th>brand_name<\/th><td>false<\/td>/);
  assert.match(html, /<th>kind<\/th><td>Country <span class="mono">nation<\/span><\/td>/);
  assert.match(html, /<th>family<\/th><td>government<\/td>/);
  assert.match(html, /1776-07-04/);
  assert.match(html, /<th>status<\/th><td><span class="active">Active<\/span><\/td>/);
  assert.match(html, /<dt>wikidata<\/dt><dd><a href="https:\/\/www\.wikidata\.org\/wiki\/Q30" target="_blank" rel="noopener">Q30<\/a><\/dd>/);
  assert.match(html, /<dt>ISO 3166-2<\/dt><dd>us<\/dd>/);
  assert.match(html, /href="\/org\/state%3A06\/detail\?back=%2F%3Fq%3Dcity%26country%3Dus"/);
  assert.match(html, /href="\/org\/state%3A36\/detail\?back=%2F%3Fq%3Dcity%26country%3Dus"/);
  assert.match(html, /<th>children<\/th><td>2<\/td>/);
  const cal = html.indexOf("California");
  const ny = html.indexOf("New York");
  assert.ok(cal > 0 && ny > cal);
  assert.match(html, /<th>role<\/th><th>license_id<\/th><th>public<\/th><th>is_trademark<\/th><th>url<\/th>/);
  assert.match(html, /https:\/\/example\.com\/us-flag\.svg/);
  assert.match(html, /https:\/\/commons\.wikimedia\.org\/wiki\/Special:FilePath\/Great_Seal\.svg/);
  assert.match(html, /data-label="role">logo<\/td><td class="mono" data-label="license_id">fair-use<\/td><td data-label="public">false<\/td><td data-label="is_trademark">true<\/td>/);
  assert.match(html, /newer/);
  assert.ok(html.indexOf("newer") < html.indexOf("older"));
  assert.match(html, /<th>src<\/th><td><span class="mono">7<\/span> · <span class="mono">fixture<\/span> · Fixture source/);
  const bad = queries.some((q) => q.text.includes("wikidata:Q30"));
  assert.equal(bad, false);
  assert.ok(queries.some((q) => q.values.includes("wikidata:Q30")));
  const after = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM dex.change");
  assert.equal(after.rows[0].n, before.rows[0].n);

  const nyRes = await get("/org/state%3A36/detail", cookie);
  assert.equal(nyRes.status, 200);
  const nyHtml = await nyRes.text();
  assert.match(nyHtml, /<span class="retired">Retired<\/span>/);
  assert.match(nyHtml, /2020-01-01/);
  assert.match(nyHtml, /href="\/org\/wikidata%3AQ30\/detail">United States/);
  assert.match(nyHtml, /<dt>Census of Governments ID<\/dt><dd>3651000<\/dd>/);
  assert.match(nyHtml, /<th>children<\/th><td>0<\/td>/);

  const ipeds = await (await get("/org/ipeds%3A165635/detail", cookie)).text();
  assert.match(ipeds, /<dt>ipeds<\/dt><dd>165635<\/dd>/);
  assert.equal(ipeds.includes("wikidata.org"), false);

  const lei = await (await get("/org/lei%3A5493001KJTIIGC8Y1R12/detail", cookie)).text();
  assert.match(lei, /<dt>lei<\/dt><dd><a href="https:\/\/search\.gleif\.org\/#\/record\/5493001KJTIIGC8Y1R12" target="_blank" rel="noopener">5493001KJTIIGC8Y1R12<\/a><\/dd>/);
  assert.match(lei, /<th>brand_name<\/th><td>true<\/td>/);

  const usd = await (await get("/org/usd%3A550e8400-e29b-41d4-a716-446655440000/detail", cookie)).text();
  assert.match(usd, /<dt>usd<\/dt><dd>550e8400-e29b-41d4-a716-446655440000<\/dd>/);
  assert.match(usd, /<dt>SEC ticker<\/dt><dd>ACME<\/dd>/);
  assert.equal(usd.includes("NOT THE PUBLIC LABEL"), false);
  assert.equal(usd.includes("gleif.org"), false);

  const byNid = await (await get("/org/1/detail", cookie)).text();
  assert.match(byNid, /<h2>United States/);
  const byEntity = await (await get("/org/2/detail", cookie)).text();
  assert.match(byEntity, /<h2>Numeric id/);
  assert.equal(byEntity.includes("<h2>New York"), false);

  const xss = await (await get("/org/xss%3A1/detail", cookie)).text();
  assert.equal(xss.includes("<script>"), false);
  assert.match(xss, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(xss, /&lt;b&gt;x&lt;\/b&gt;/);
});

test("unknown id is 404 and user text stays in parameters", async () => {
  const db = await ready;
  await useDb(db);
  const cookie = await login();
  const missing = await get("/org/missing%3Anope/detail", cookie);
  assert.equal(missing.status, 404);
  const missingHtml = await missing.text();
  assert.match(missingHtml, /No org with that id/);
  assert.match(missingHtml, /Back to results/);

  const evil = "'); DROP TABLE dex.org; --";
  queries.length = 0;
  const attacked = await get("/org/" + encodeURIComponent(evil) + "/detail?back=https://evil.example", cookie);
  assert.equal(attacked.status, 404);
  const attackedHtml = await attacked.text();
  assert.equal(attackedHtml.includes("evil.example"), false);
  assert.match(attackedHtml, /href="\/"/);
  assert.equal(queries.some((q) => q.text.includes("DROP") || q.text.includes(evil)), false);
  assert.ok(queries.some((q) => q.values.includes(evil)));
  const still = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM dex.org");
  assert.equal(still.rows[0].n, 8);
});

type LoggedQuery = { text: string; values: unknown[] };

function entityLookups(qs: LoggedQuery[]): LoggedQuery[] {
  return qs.filter((q) => /FROM dex\.org o\b/.test(q.text) && /o\.entity_id = \$1\b/.test(q.text));
}

function nidLookups(qs: LoggedQuery[]): LoggedQuery[] {
  return qs.filter((q) => /o\.nid = \$1::integer\b/.test(q.text));
}

function assertNoSeqScan(qs: LoggedQuery[]): void {
  assert.equal(qs.some((q) => q.text.includes("nid::text")), false);
  for (const q of entityLookups(qs)) assert.equal(/\bOR\b/.test(q.text), false);
}

async function take(run: () => Promise<Response>): Promise<{ status: number; html: string; qs: LoggedQuery[] }> {
  const start = queries.length;
  const res = await run();
  return { status: res.status, html: await res.text(), qs: queries.slice(start) };
}

function postRetire(id: string, cookie: string): Promise<Response> {
  const value = cookie.slice(cookie.indexOf("=") + 1).split(";")[0];
  const csrf = value.split(".")[1] ?? "";
  return app.request(
    "http://localhost/org/" + encodeURIComponent(id) + "/retire",
    {
      method: "POST",
      headers: { cookie, "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ csrf }),
    },
    ENV,
  );
}

test("entity_id hit does not issue a nid query", async () => {
  const db = await ready;
  await useDb(db);
  const cookie = await login();
  const before = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM dex.org");

  const detail = await take(() => get("/org/2/detail", cookie));
  assert.equal(detail.status, 200);
  assert.match(detail.html, /<h2>Numeric id/);
  assert.equal(detail.html.includes("<h2>New York"), false);
  assert.deepEqual(entityLookups(detail.qs).map((q) => q.values), [["2"]]);
  assert.equal(nidLookups(detail.qs).length, 0);
  assertNoSeqScan(detail.qs);

  const post = await take(() => postRetire("2", cookie));
  assert.equal(post.status, 400);
  assert.match(post.html, /Every change needs a source/);
  assert.deepEqual(entityLookups(post.qs).map((q) => q.values), [["2"]]);
  assert.equal(nidLookups(post.qs).length, 0);
  assertNoSeqScan(post.qs);

  const after = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM dex.org");
  assert.equal(after.rows[0].n, before.rows[0].n);
});

test("numeric id falls back to nid when entity_id misses", async () => {
  const db = await ready;
  await useDb(db);
  const cookie = await login();

  const detail = await take(() => get("/org/1/detail", cookie));
  assert.equal(detail.status, 200);
  assert.match(detail.html, /<h2>United States/);
  const detailEntity = entityLookups(detail.qs);
  const detailNid = nidLookups(detail.qs);
  assert.deepEqual(detailEntity.map((q) => q.values), [["1"]]);
  assert.deepEqual(detailNid.map((q) => q.values), [["1"]]);
  assert.ok(detail.qs.indexOf(detailEntity[0]) < detail.qs.indexOf(detailNid[0]));
  assertNoSeqScan(detail.qs);

  const post = await take(() => postRetire("1", cookie));
  assert.equal(post.status, 400);
  const postEntity = entityLookups(post.qs);
  const postNid = nidLookups(post.qs);
  assert.deepEqual(postEntity.map((q) => q.values), [["1"]]);
  assert.deepEqual(postNid.map((q) => q.values), [["1"]]);
  assert.ok(post.qs.indexOf(postEntity[0]) < post.qs.indexOf(postNid[0]));
  assertNoSeqScan(post.qs);
});

test("non-numeric miss never runs the nid query", async () => {
  const db = await ready;
  await useDb(db);
  const cookie = await login();
  const id = "missing:nope";

  const detail = await take(() => get("/org/" + encodeURIComponent(id) + "/detail", cookie));
  assert.equal(detail.status, 404);
  assert.match(detail.html, /No org with that id/);
  assert.deepEqual(entityLookups(detail.qs).map((q) => q.values), [[id]]);
  assert.equal(nidLookups(detail.qs).length, 0);
  assertNoSeqScan(detail.qs);

  const post = await take(() => postRetire(id, cookie));
  assert.equal(post.status, 404);
  assert.match(post.html, /No org/);
  assert.deepEqual(entityLookups(post.qs).map((q) => q.values), [[id]]);
  assert.equal(nidLookups(post.qs).length, 0);
  assertNoSeqScan(post.qs);
});

test("unknown id is a 404 after the nid fallback misses", async () => {
  const db = await ready;
  await useDb(db);
  const cookie = await login();

  const detail = await take(() => get("/org/999999/detail", cookie));
  assert.equal(detail.status, 404);
  assert.match(detail.html, /No org with that id/);
  assert.deepEqual(entityLookups(detail.qs).map((q) => q.values), [["999999"]]);
  assert.deepEqual(nidLookups(detail.qs).map((q) => q.values), [["999999"]]);
  assertNoSeqScan(detail.qs);

  const post = await take(() => postRetire("999999", cookie));
  assert.equal(post.status, 404);
  assert.match(post.html, /No org/);
  assert.deepEqual(nidLookups(post.qs).map((q) => q.values), [["999999"]]);
  assertNoSeqScan(post.qs);

  const overflow = await take(() => get("/org/2147483648/detail", cookie));
  assert.equal(overflow.status, 404);
  assert.equal(nidLookups(overflow.qs).length, 0);
  assert.deepEqual(entityLookups(overflow.qs).map((q) => q.values), [["2147483648"]]);
});

test("detail still loads when change, image, and ident tables are absent", async () => {
  const db = await bareReady;
  const detail = await fetchOrgDetail(
    {
      query: async (text, values) => {
        const res = await db.query<Record<string, unknown>>(text, values);
        return res.rows;
      },
    },
    "wikidata:Q30",
  );
  assert.ok(detail);
  assert.equal(detail?.changesReady, false);
  assert.equal(detail?.imagesReady, false);
  assert.equal(detail?.childCount, 2);
  assert.deepEqual(
    detail?.identifiers.map((i) => i.scheme),
    ["wikidata", "iso3166_2"],
  );
});
