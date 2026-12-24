// Local PGlite only. This file does not open a Neon connection.
// Denomination is dex.org.meta->>'denomination', written by migrations
// 0014_church_jurisdictions_rcc.sql, 0015_rcc_parishes.sql,
// 0016_church_jurisdictions_anglican.sql, and 0017_anglican_parishes.sql.
import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import {
  catalogHref,
  cursorFor,
  fetchCatalog,
  loadFacets,
  parseCatalog,
  whereClause,
  type CatalogParams,
  type Queryable,
} from "../src/catalog.ts";
import { renderCatalog } from "../src/catalog-view.ts";

type Row = {
  nid: number;
  entity_id: string;
  name: string;
  kind: string;
  country: string;
  admin1: string | null;
  valid_to: string | null;
  denomination: string | null;
};

function base(over: Partial<CatalogParams> = {}): CatalogParams {
  return {
    q: "",
    kind: "",
    country: "",
    admin1: "",
    status: "",
    label: "",
    website: "",
    wikidata: "",
    denomination: "",
    sort: "name",
    dir: "asc",
    size: 50,
    cursor: null,
    side: "after",
    pos: 1,
    ...over,
  };
}

async function makeDb(withMeta: boolean): Promise<Queryable & { raw: PGlite }> {
  const db = new PGlite();
  await db.exec(`
    CREATE SCHEMA dex;
    CREATE TABLE dex.country (iso2 char(2) PRIMARY KEY, name text NOT NULL);
    CREATE TABLE dex.kind (
      kind text PRIMARY KEY,
      family text NOT NULL,
      label text NOT NULL,
      kid smallint NOT NULL UNIQUE
    );
    CREATE TABLE dex.org (
      nid integer PRIMARY KEY,
      entity_id text NOT NULL UNIQUE,
      name text NOT NULL,
      country char(2) NOT NULL,
      admin1 text,
      website text,
      valid_to date,
      kid smallint NOT NULL,
      label text,
      wikidata_q integer
      ${withMeta ? ", meta jsonb" : ""}
    );
    INSERT INTO dex.country (iso2, name) VALUES ('us', 'United States'), ('ca', 'Canada');
    INSERT INTO dex.kind (kind, family, label, kid) VALUES
      ('church', 'institution', 'Church', 1),
      ('company', 'company', 'Company', 2);
  `);
  return {
    raw: db,
    query: async (text, values) => (await db.query<Record<string, unknown>>(text, values)).rows,
  };
}

async function insert(db: Queryable, row: Row, withMeta: boolean): Promise<void> {
  const kid = row.kind === "church" ? 1 : 2;
  if (!withMeta) {
    await db.query(
      `INSERT INTO dex.org (nid, entity_id, name, country, admin1, valid_to, kid)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [row.nid, row.entity_id, row.name, row.country, row.admin1, row.valid_to, kid],
    );
    return;
  }
  const meta = row.denomination ? JSON.stringify({ denomination: row.denomination, jurisdiction_kind: "parish" }) : null;
  await db.query(
    `INSERT INTO dex.org (nid, entity_id, name, country, admin1, valid_to, kid, meta)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)`,
    [row.nid, row.entity_id, row.name, row.country, row.admin1, row.valid_to, kid, meta],
  );
}

function churches(): Row[] {
  const rows: Row[] = [
    { nid: 1, entity_id: "church:rcc-ny", name: "Archdiocese of New York", kind: "church", country: "us", admin1: "us-ny", valid_to: null, denomination: "catholic" },
    { nid: 2, entity_id: "church:rcc-parish", name: "St Patrick", kind: "church", country: "us", admin1: "us-ny", valid_to: null, denomination: "catholic" },
    { nid: 3, entity_id: "church:tec-ny", name: "Diocese of New York", kind: "church", country: "us", admin1: "us-ny", valid_to: null, denomination: "episcopal" },
    { nid: 4, entity_id: "church:acc-toronto", name: "Diocese of Toronto", kind: "church", country: "ca", admin1: "ca-on", valid_to: null, denomination: "anglican" },
    { nid: 5, entity_id: "church:rcc-retired", name: "Old Catholic Parish", kind: "church", country: "us", admin1: "us-ca", valid_to: "2020-01-01", denomination: "catholic" },
    { nid: 6, entity_id: "wikidata:Q1", name: "Acme", kind: "company", country: "us", admin1: "us-ny", valid_to: null, denomination: null },
    { nid: 7, entity_id: "church:plain", name: "Unlabeled church", kind: "church", country: "us", admin1: "us-ny", valid_to: null, denomination: null },
  ];
  for (let i = 0; i < 28; i++) {
    rows.push({
      nid: 100 + i,
      entity_id: `church:rcc-page-${String(i).padStart(2, "0")}`,
      name: `Catholic page ${String(i).padStart(2, "0")}`,
      kind: "church",
      country: "us",
      admin1: "us-ny",
      valid_to: null,
      denomination: "catholic",
    });
  }
  return rows;
}

test("denomination filter returns only that meta.denomination", async () => {
  const db = await makeDb(true);
  for (const row of churches()) await insert(db, row, true);
  const page = await fetchCatalog(db, base({ denomination: "catholic", size: 100 }));
  const ids = page.rows.map((r) => r.entity_id).sort();
  assert.ok(ids.includes("church:rcc-ny"));
  assert.ok(ids.includes("church:rcc-parish"));
  assert.ok(ids.includes("church:rcc-retired"));
  assert.equal(ids.includes("church:tec-ny"), false);
  assert.equal(ids.includes("church:acc-toronto"), false);
  assert.equal(ids.includes("wikidata:Q1"), false);
  assert.equal(ids.includes("church:plain"), false);
  assert.equal(page.matched, 3 + 28);
  const facets = await loadFacets(db, "");
  assert.deepEqual(facets.denominations, ["anglican", "catholic", "episcopal"]);
  await db.raw.close();
});

test("denomination combines with kind, country, admin1, search, status, sort, and pages", async () => {
  const db = await makeDb(true);
  for (const row of churches()) await insert(db, row, true);

  const combined = await fetchCatalog(db, base({
    denomination: "catholic",
    kind: "church",
    country: "us",
    admin1: "us-ny",
    q: "patrick",
    status: "active",
  }));
  assert.deepEqual(combined.rows.map((r) => r.entity_id), ["church:rcc-parish"]);

  const retired = await fetchCatalog(db, base({ denomination: "catholic", status: "retired" }));
  assert.deepEqual(retired.rows.map((r) => r.entity_id), ["church:rcc-retired"]);

  const sorted = await fetchCatalog(db, base({ denomination: "catholic", kind: "church", country: "us", admin1: "us-ny", status: "active", sort: "name", dir: "desc", size: 25 }));
  assert.equal(sorted.rows.length, 25);
  assert.equal(sorted.hasNext, true);
  assert.equal(sorted.matched, 30);
  const names = sorted.rows.map((r) => r.name);
  assert.deepEqual(names, [...names].sort((a, b) => b.localeCompare(a)));

  const last = sorted.rows[sorted.rows.length - 1];
  const nextParams = base({
    denomination: "catholic",
    kind: "church",
    country: "us",
    admin1: "us-ny",
    status: "active",
    sort: "name",
    dir: "desc",
    size: 25,
    cursor: cursorFor(last, "name", "desc"),
    side: "after",
    pos: 26,
  });
  const next = await fetchCatalog(db, nextParams);
  assert.equal(next.rows.length, 5);
  assert.equal(next.hasPrev, true);
  const nextIds = new Set(next.rows.map((r) => r.nid));
  assert.equal(sorted.rows.some((r) => nextIds.has(r.nid)), false);

  const back = await fetchCatalog(db, {
    ...nextParams,
    cursor: cursorFor(next.rows[0], "name", "desc"),
    side: "before",
    pos: 1,
  });
  assert.deepEqual(back.rows.map((r) => r.nid), sorted.rows.map((r) => r.nid));

  const href = catalogHref(nextParams, { cursor: null, pos: 1 });
  const again = parseCatalog(new URL("http://admin" + href).searchParams);
  assert.equal(again.denomination, "catholic");
  assert.equal(again.kind, "church");
  assert.equal(again.country, "us");
  assert.equal(again.admin1, "us-ny");
  assert.equal(again.status, "active");
  assert.equal(again.dir, "desc");

  const html = renderCatalog(nextParams, next, await loadFacets(db, "us"));
  assert.match(html, /name="denomination"/);
  assert.match(html, /value="catholic" selected/);
  assert.match(html, /denomination=catholic/);
  assert.match(html, /Previous/);
  await db.raw.close();
});

test("unknown and malformed denominations return no rows", async () => {
  const db = await makeDb(true);
  for (const row of churches()) await insert(db, row, true);
  const unknown = await fetchCatalog(db, base({ denomination: "lutheran" }));
  assert.equal(unknown.matched, 0);
  assert.equal(unknown.rows.length, 0);

  const parsed = parseCatalog(new URLSearchParams("denomination=Catholic%3Bdrop"));
  assert.equal(parsed.denomination, "catholic;drop");
  const clause = whereClause(parsed);
  assert.equal(clause.sql, "FALSE");
  assert.deepEqual(clause.values, []);
  const bad = await fetchCatalog(db, parsed);
  assert.equal(bad.matched, 0);
  assert.equal(bad.rows.length, 0);
  await db.raw.close();
});

test("no denomination rows, and a schema without meta, stay empty", async () => {
  const empty = await makeDb(true);
  await insert(empty, {
    nid: 1,
    entity_id: "wikidata:Q1",
    name: "Acme",
    kind: "company",
    country: "us",
    admin1: "us-ny",
    valid_to: null,
    denomination: null,
  }, true);
  const facets = await loadFacets(empty, "us");
  assert.deepEqual(facets.denominations, []);
  const none = await fetchCatalog(empty, base({ denomination: "catholic" }));
  assert.equal(none.matched, 0);
  const html = renderCatalog(base(), await fetchCatalog(empty, base()), facets);
  assert.match(html, /Any denomination/);
  await empty.raw.close();

  const bare = await makeDb(false);
  await insert(bare, {
    nid: 1,
    entity_id: "wikidata:Q1",
    name: "Acme",
    kind: "company",
    country: "us",
    admin1: null,
    valid_to: null,
    denomination: null,
  }, false);
  const bareFacets = await loadFacets(bare, "");
  assert.deepEqual(bareFacets.denominations, []);
  const all = await fetchCatalog(bare, base());
  assert.equal(all.matched, 1);
  await bare.raw.close();
});
