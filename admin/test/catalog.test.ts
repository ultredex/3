import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import {
  PAGE_SIZES,
  catalogHref,
  cursorFor,
  decodeCursor,
  encodeCursor,
  fetchCatalog,
  matchedCountQuery,
  pageQuery,
  parseCatalog,
  type CatalogParams,
  type CatalogRow,
  type Queryable,
} from "../src/catalog.ts";

type Fix = CatalogRow & { website: string | null; wikidata_q: number | null };

const KINDS = [
  { kind: "nation", family: "government", label: "Country", kid: 1 },
  { kind: "state", family: "government", label: "State", kid: 2 },
  { kind: "county", family: "government", label: "County", kid: 3 },
  { kind: "municipality", family: "government", label: "Municipality", kid: 4 },
  { kind: "township", family: "government", label: "Township / town", kid: 5 },
  { kind: "school_unified", family: "institution", label: "Unified school district", kid: 6 },
  { kind: "nonprofit", family: "institution", label: "Nonprofit", kid: 7 },
  { kind: "company", family: "company", label: "Company", kid: 8 },
  { kind: "brand", family: "company", label: "Brand", kid: 9 },
  { kind: "other", family: "other", label: "Other", kid: 10 },
];

function row(partial: Fix): Fix {
  return partial;
}

function buildFixture(): Fix[] {
  const rows: Fix[] = [];
  let nid = 1;
  for (let i = 0; i < 101; i++) {
    rows.push(row({
      nid: nid++,
      entity_id: `muni:place:${String(i).padStart(7, "0")}`,
      name: `City ${String(i).padStart(3, "0")}`,
      kind: "municipality",
      kind_label: "Municipality",
      country: "us",
      admin1: i % 2 === 0 ? "us-ny" : "us-ca",
      label: "incorporated",
      website: i % 3 === 0 ? null : "https://city.example",
      wikidata_q: i % 4 === 0 ? 1000 + i : null,
      valid_to: i === 100 ? "2020-01-01" : null,
      status: i === 100 ? "retired" : "active",
    }));
  }
  for (let i = 0; i < 20; i++) {
    rows.push(row({
      nid: nid++,
      entity_id: `wikidata:Q${8000 + i}`,
      name: `Co ${String(i).padStart(2, "0")}`,
      kind: "company",
      kind_label: "Company",
      country: "fr",
      admin1: "fr-idf",
      label: null,
      website: null,
      wikidata_q: 8000 + i,
      valid_to: "2019-05-01",
      status: "retired",
    }));
  }
  rows.push(row({
    nid: nid++,
    entity_id: "brand:a_b",
    name: "100% Pure_brand",
    kind: "brand",
    kind_label: "Brand",
    country: "de",
    admin1: null,
    label: "unincorporated",
    website: "https://pure.example",
    wikidata_q: null,
    valid_to: null,
    status: "active",
  }));
  rows.push(row({
    nid: nid++,
    entity_id: "brand:axb",
    name: "1000 Main",
    kind: "brand",
    kind_label: "Brand",
    country: "de",
    admin1: null,
    label: "unincorporated",
    website: null,
    wikidata_q: 42,
    valid_to: null,
    status: "active",
  }));
  for (const [country, admin1] of [["us", "us-ny"], ["fr", "fr-idf"], ["gb", null]] as const) {
    rows.push(row({
      nid: nid++,
      entity_id: `town:cousub:${country}-${nid}`,
      name: "Springfield",
      kind: "township",
      kind_label: "Township / town",
      country,
      admin1,
      label: "incorporated",
      website: "https://springfield.example",
      wikidata_q: 77,
      valid_to: null,
      status: "active",
    }));
  }
  rows.push(row({
    nid: nid++,
    entity_id: "nation:us",
    name: "United States",
    kind: "nation",
    kind_label: "Country",
    country: "us",
    admin1: null,
    label: "sovereign",
    website: "https://usa.example",
    wikidata_q: 30,
    valid_to: null,
    status: "active",
  }));
  rows.push(row({
    nid: nid++,
    entity_id: "state:36",
    name: "New York",
    kind: "state",
    kind_label: "State",
    country: "us",
    admin1: "us-ny",
    label: "incorporated",
    website: null,
    wikidata_q: null,
    valid_to: null,
    status: "active",
  }));
  rows.push(row({
    nid: nid++,
    entity_id: "county:36061",
    name: "New York County",
    kind: "county",
    kind_label: "County",
    country: "us",
    admin1: "us-ny",
    label: "incorporated",
    website: null,
    wikidata_q: null,
    valid_to: null,
    status: "active",
  }));
  rows.push(row({
    nid: nid++,
    entity_id: "school:3620580",
    name: "Sample unified school district",
    kind: "school_unified",
    kind_label: "Unified school district",
    country: "us",
    admin1: "us-ny",
    label: "incorporated",
    website: null,
    wikidata_q: null,
    valid_to: null,
    status: "active",
  }));
  rows.push(row({
    nid: nid++,
    entity_id: "wikidata:Q999",
    name: "Sample nonprofit",
    kind: "nonprofit",
    kind_label: "Nonprofit",
    country: "zz",
    admin1: null,
    label: null,
    website: "https://np.example",
    wikidata_q: 999,
    valid_to: null,
    status: "active",
  }));
  rows.push(row({
    nid: nid++,
    entity_id: "other:1",
    name: "Misc org",
    kind: "other",
    kind_label: "Other",
    country: "gb",
    admin1: "gb-eng",
    label: "unincorporated",
    website: null,
    wikidata_q: null,
    valid_to: "2024-12-31",
    status: "retired",
  }));
  return rows;
}

const FIX = buildFixture();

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

function expectRows(p: CatalogParams): Fix[] {
  const bad =
    (p.kind && !/^[a-z][a-z0-9_]*$/.test(p.kind)) ||
    (p.country && !/^[a-z]{2}$/.test(p.country)) ||
    (p.admin1 && !/^[a-z0-9-]{1,12}$/.test(p.admin1)) ||
    (p.status && p.status !== "active" && p.status !== "retired") ||
    (p.label && !["incorporated", "sovereign", "unincorporated"].includes(p.label)) ||
    (p.website && p.website !== "yes" && p.website !== "no") ||
    (p.wikidata && p.wikidata !== "yes" && p.wikidata !== "no");
  if (bad) return [];
  const q = p.q.toLowerCase();
  const filtered = FIX.filter((r) => {
    if (q && !r.name.toLowerCase().includes(q) && !r.entity_id.toLowerCase().includes(q)) return false;
    if (p.kind && r.kind !== p.kind) return false;
    if (p.country && r.country !== p.country) return false;
    if (p.admin1 && r.admin1 !== p.admin1) return false;
    if (p.status === "active" && r.status !== "active") return false;
    if (p.status === "retired" && r.status !== "retired") return false;
    if (p.label && r.label !== p.label) return false;
    if (p.website === "yes" && r.website == null) return false;
    if (p.website === "no" && r.website != null) return false;
    if (p.wikidata === "yes" && r.wikidata_q == null) return false;
    if (p.wikidata === "no" && r.wikidata_q != null) return false;
    return true;
  });
  const key = (r: Fix): string | null => {
    if (p.sort === "status") return r.status === "retired" ? "1" : "0";
    if (p.sort === "kind") return r.kind_label;
    return r[p.sort];
  };
  filtered.sort((a, b) => {
    const av = key(a);
    const bv = key(b);
    if (av == null && bv == null) return a.nid - b.nid;
    if (av == null) return 1;
    if (bv == null) return -1;
    if (av < bv) return p.dir === "asc" ? -1 : 1;
    if (av > bv) return p.dir === "asc" ? 1 : -1;
    return a.nid - b.nid;
  });
  return filtered;
}

async function makeDb(): Promise<Queryable> {
  const db = new PGlite({ extensions: { pg_trgm } });
  await db.exec(`
    CREATE EXTENSION IF NOT EXISTS pg_trgm;
    CREATE SCHEMA dex;
    CREATE TYPE dex.org_label AS ENUM ('incorporated', 'sovereign', 'unincorporated');
    CREATE TABLE dex.country (iso2 char(2) PRIMARY KEY, name text NOT NULL);
    CREATE TABLE dex.kind (
      kind text PRIMARY KEY,
      family text NOT NULL,
      label text NOT NULL,
      id_prefix text,
      kid smallint NOT NULL UNIQUE
    );
    CREATE TABLE dex.org (
      nid integer PRIMARY KEY,
      entity_id text NOT NULL UNIQUE,
      name text NOT NULL,
      country char(2) NOT NULL REFERENCES dex.country(iso2),
      admin1 text,
      website text,
      valid_to date,
      kid smallint NOT NULL REFERENCES dex.kind(kid),
      label dex.org_label,
      wikidata_q integer
    );
    CREATE INDEX org_kind ON dex.org (kid, country);
  `);
  const migration = readFileSync(new URL("../../migrations/0012_org_browse.sql", import.meta.url), "utf8");
  await db.exec(migration);
  const countries = [
    ["us", "United States"],
    ["fr", "France"],
    ["de", "Germany"],
    ["gb", "United Kingdom"],
    ["zz", "Unknown"],
  ];
  for (const [iso2, name] of countries) {
    await db.query(`INSERT INTO dex.country (iso2, name) VALUES ($1, $2)`, [iso2, name]);
  }
  for (const k of KINDS) {
    await db.query(`INSERT INTO dex.kind (kind, family, label, kid) VALUES ($1, $2, $3, $4)`, [k.kind, k.family, k.label, k.kid]);
  }
  const kid = new Map(KINDS.map((k) => [k.kind, k.kid]));
  for (const r of FIX) {
    await db.query(
      `INSERT INTO dex.org (nid, entity_id, name, country, admin1, website, valid_to, kid, label, wikidata_q)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [r.nid, r.entity_id, r.name, r.country, r.admin1, r.website, r.valid_to, kid.get(r.kind), r.label, r.wikidata_q],
    );
  }
  return {
    query: async (text, values) => {
      const res = await db.query<Record<string, unknown>>(text, values);
      return res.rows;
    },
    raw: db,
  } as Queryable & { raw: PGlite };
}

const ready = makeDb();

async function walk(db: Queryable, p: CatalogParams): Promise<CatalogRow[]> {
  const got: CatalogRow[] = [];
  let cur = p;
  for (let i = 0; i < 40; i++) {
    const page = await fetchCatalog(db, cur);
    got.push(...page.rows);
    if (!page.hasNext || !page.rows.length) break;
    const last = page.rows[page.rows.length - 1];
    cur = { ...cur, cursor: cursorFor(last, cur.sort, cur.dir), side: "after", pos: cur.pos + page.rows.length };
  }
  return got;
}

function ids(rows: { nid: number }[]): number[] {
  return rows.map((r) => r.nid);
}

test("parseCatalog defaults, page sizes, and a cursor for a different sort", () => {
  const d = parseCatalog(new URLSearchParams());
  assert.equal(d.size, 50);
  assert.equal(d.sort, "name");
  assert.equal(d.dir, "asc");
  assert.equal(d.cursor, null);
  assert.equal(parseCatalog(new URLSearchParams("size=25")).size, 25);
  assert.equal(parseCatalog(new URLSearchParams("size=100")).size, 100);
  assert.equal(parseCatalog(new URLSearchParams("size=10")).size, 50);
  assert.equal(parseCatalog(new URLSearchParams("size=nope")).size, 50);
  assert.equal(parseCatalog(new URLSearchParams("dir=desc")).dir, "desc");
  assert.equal(parseCatalog(new URLSearchParams("dir=sideways")).dir, "asc");
  assert.equal(parseCatalog(new URLSearchParams("sort=country")).sort, "country");
  assert.equal(parseCatalog(new URLSearchParams("sort=drop")).sort, "name");
  const cur = encodeCursor({ v: "City", nid: 4, sort: "name", dir: "asc" });
  const ignored = parseCatalog(new URLSearchParams(`sort=country&cur=${cur}`));
  assert.equal(ignored.cursor, null);
  const kept = parseCatalog(new URLSearchParams(`sort=name&dir=asc&cur=${cur}&side=before&pos=51`));
  assert.equal(kept.cursor?.nid, 4);
  assert.equal(kept.side, "before");
  assert.equal(kept.pos, 51);
  assert.equal(parseCatalog(new URLSearchParams("pos=0")).pos, 1);
  assert.equal(parseCatalog(new URLSearchParams("cur=%%%")).cursor, null);
  assert.deepEqual(decodeCursor(encodeCursor({ v: null, nid: 9, sort: "admin1", dir: "desc" })), {
    v: null,
    nid: 9,
    sort: "admin1",
    dir: "desc",
  });
  assert.deepEqual(PAGE_SIZES, [25, 50, 100]);
});

test("catalog SQL keeps user text in parameters", () => {
  const p = base({ q: "100% Pure_'; DROP TABLE dex.org; --", kind: "municipality", country: "us" });
  const page = pageQuery(p);
  const count = matchedCountQuery(p);
  for (const q of [page, count]) {
    assert.equal(q.sql.includes("100%"), false);
    assert.equal(q.sql.includes("DROP"), false);
    assert.equal(q.sql.includes("municipality"), false);
    const nums = [...q.sql.matchAll(/\$(\d+)/g)].map((m) => Number(m[1]));
    assert.equal(Math.max(0, ...nums), q.values.length);
  }
  assert.ok(page.values.includes("%100\\% Pure\\_'; DROP TABLE dex.org; --%"));
});

test("each filter, search, and the count", async () => {
  const db = await ready;
  const cases: Partial<CatalogParams>[] = [
    {},
    { kind: "municipality" },
    { kind: "company" },
    { kind: "township" },
    { kind: "nonprofit" },
    { country: "us" },
    { country: "fr" },
    { country: "de" },
    { country: "zz" },
    { country: "jp" },
    { admin1: "us-ny" },
    { admin1: "us-ca" },
    { admin1: "fr-idf" },
    { admin1: "gb-eng" },
    { status: "active" },
    { status: "retired" },
    { label: "incorporated" },
    { label: "sovereign" },
    { label: "unincorporated" },
    { website: "yes" },
    { website: "no" },
    { wikidata: "yes" },
    { wikidata: "no" },
    { q: "springfield" },
    { q: "CITY 001" },
    { q: "muni:place:0000001" },
    { q: "100%" },
    { q: "a_b" },
    { q: "'; DROP TABLE dex.org; --" },
    { kind: "nope" },
    { country: "USA" },
    { label: "nope" },
    { status: "gone" },
    { website: "maybe" },
    { wikidata: "maybe" },
    { admin1: "US NY" },
    { q: "springfield", kind: "township", country: "us", status: "active", website: "yes", wikidata: "yes", label: "incorporated", admin1: "us-ny" },
    { q: "city", kind: "municipality", country: "us", status: "active", website: "yes", wikidata: "no" },
    { q: "co", kind: "company", country: "fr", status: "retired", website: "no", wikidata: "yes" },
  ];
  for (const over of cases) {
    const p = base(over);
    const page = await fetchCatalog(db, p);
    const want = expectRows(p);
    assert.equal(page.total, FIX.length, `total ${JSON.stringify(over)}`);
    assert.equal(page.matched, want.length, `matched ${JSON.stringify(over)}`);
    assert.deepEqual(ids(await walk(db, p)), ids(want), `walk ${JSON.stringify(over)}`);
  }
  const still = await fetchCatalog(db, base());
  assert.equal(still.total, FIX.length);
});

test("sorting every column, with nulls last and nid as the tie break", async () => {
  const db = await ready;
  for (const sort of ["name", "entity_id", "kind", "country", "admin1", "label", "status"] as const) {
    for (const dir of ["asc", "desc"] as const) {
      const p = base({ sort, dir, size: 25 });
      const got = await walk(db, p);
      assert.deepEqual(ids(got), ids(expectRows(p)), `${sort} ${dir}`);
    }
  }
  const asc = expectRows(base({ sort: "admin1", dir: "asc" }));
  const desc = expectRows(base({ sort: "admin1", dir: "desc" }));
  assert.equal(asc.at(-1)?.admin1, null);
  assert.equal(desc.at(-1)?.admin1, null);
  const names = expectRows(base({ sort: "name", dir: "asc" })).filter((r) => r.name === "Springfield");
  assert.deepEqual(names.map((r) => r.nid), [...names].sort((a, b) => a.nid - b.nid).map((r) => r.nid));
});

test("pagination boundaries and previous pages", async () => {
  const db = await ready;
  const usMuni = base({ kind: "municipality", country: "us" });
  const want = expectRows(usMuni);
  assert.equal(want.length, 101);

  for (const size of [25, 50, 100] as const) {
    const pages = [];
    let cur = base({ ...usMuni, size });
    for (let i = 0; i < 10; i++) {
      const page = await fetchCatalog(db, cur);
      pages.push(page);
      if (!page.hasNext) break;
      const last = page.rows[page.rows.length - 1];
      cur = { ...cur, cursor: cursorFor(last, cur.sort, cur.dir), side: "after", pos: cur.pos + page.rows.length };
    }
    const flat = pages.flatMap((p) => p.rows);
    assert.deepEqual(ids(flat), ids(want), `size ${size}`);
    assert.equal(pages[0].hasPrev, false);
    assert.equal(pages.at(-1)?.hasNext, false);
    const full = Math.floor(want.length / size);
    for (let i = 0; i < full; i++) assert.equal(pages[i].rows.length, size, `full page ${i} size ${size}`);
    const rem = want.length % size;
    if (rem === 0) assert.equal(pages.length, full);
    else {
      assert.equal(pages.length, full + 1);
      assert.equal(pages.at(-1)?.rows.length, rem);
    }
    assert.equal(pages[0].rows.length > 0 && pages[0].hasNext, want.length > size);

    let back = pages.at(-1)!;
    const reversed = [back.rows];
    let guard = 0;
    while (back.hasPrev && back.rows.length && guard++ < 10) {
      const first = back.rows[0];
      back = await fetchCatalog(db, {
        ...usMuni,
        size,
        cursor: cursorFor(first, "name", "asc"),
        side: "before",
        pos: 1,
      });
      reversed.push(back.rows);
    }
    reversed.reverse();
    assert.deepEqual(ids(reversed.flat()), ids(want), `prev size ${size}`);
  }

  const empty = await fetchCatalog(db, base({ country: "jp", size: 25 }));
  assert.equal(empty.matched, 0);
  assert.equal(empty.rows.length, 0);
  assert.equal(empty.hasNext, false);
  assert.equal(empty.hasPrev, false);

  const one = await fetchCatalog(db, base({ entity_id: "" , q: "nation:us", size: 100 }));
  assert.equal(one.matched, 1);
  assert.equal(one.hasNext, false);
  assert.equal(one.rows[0].entity_id, "nation:us");
  assert.equal(one.rows[0].status, "active");
  assert.equal(one.rows[0].kind_label, "Country");
});

test("href round trip keeps filters and drops the cursor when filters change", () => {
  const p = base({
    q: "city",
    kind: "municipality",
    country: "us",
    admin1: "us-ny",
    status: "active",
    label: "incorporated",
    website: "yes",
    wikidata: "no",
    denomination: "catholic",
    sort: "admin1",
    dir: "desc",
    size: 25,
    pos: 26,
    cursor: { v: "us-ca", nid: 3, sort: "admin1", dir: "desc" },
    side: "after",
  });
  const href = catalogHref(p);
  const again = parseCatalog(new URL("http://admin" + href).searchParams);
  assert.equal(again.q, p.q);
  assert.equal(again.kind, p.kind);
  assert.equal(again.country, p.country);
  assert.equal(again.admin1, p.admin1);
  assert.equal(again.status, p.status);
  assert.equal(again.label, p.label);
  assert.equal(again.website, p.website);
  assert.equal(again.wikidata, p.wikidata);
  assert.equal(again.denomination, p.denomination);
  assert.equal(again.sort, "admin1");
  assert.equal(again.dir, "desc");
  assert.equal(again.size, 25);
  assert.equal(again.cursor?.nid, 3);
  const cleared = catalogHref(p, { cursor: null, pos: 1, kind: "county" });
  assert.equal(parseCatalog(new URL("http://admin" + cleared).searchParams).cursor, null);
  assert.equal(cleared.includes("kind=county"), true);
});

test("admin1 equality uses the browse index when seq scans are off", async () => {
  const db = (await ready) as Queryable & { raw: PGlite };
  await db.raw.exec("SET enable_seqscan = off");
  try {
    const p = base({ admin1: "us-ny", sort: "admin1", dir: "asc", size: 25 });
    const q = pageQuery(p);
    const plan = await db.raw.query<{ "QUERY PLAN": string }>(`EXPLAIN ${q.sql}`, q.values);
    const text = plan.rows.map((r) => r["QUERY PLAN"]).join("\n");
    assert.match(text, /org_admin1_nid/);
    assert.doesNotMatch(text, /Seq Scan on org/);
  } finally {
    await db.raw.exec("SET enable_seqscan = on");
  }
});
