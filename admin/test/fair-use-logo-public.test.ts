// Local PGlite only. This file does not open a Neon connection.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const MIGRATION = new URL("../../migrations/0028_fair_use_logo_public.sql", import.meta.url);

const NEW_CHECK = "CHECK (((public = false) OR (license_id IS DISTINCT FROM 'fair-use'::text) OR (is_trademark AND (role = 'logo'::dex.image_role) AND COALESCE(starts_with(url, 'https://'::text), false))))";

const V1_COLUMNS = "entity_id:text,role:text,file:text,license:text,attribution:text,source_url:text,sha256:text";

// Objects 0028 touches, shaped like production: image_check1 from 0001 /
// the greenfield dump, dex.image_role and dex.image_x from 0002, and
// dex_api.v1_image from 0003. dex_web.v1_profile is the production join
// (thumb image, public only) reduced to the columns this test reads.
const FIXTURE = `
  CREATE SCHEMA dex;
  CREATE SCHEMA dex_api;
  CREATE SCHEMA dex_web;
  CREATE TYPE dex.image_role AS ENUM ('seal', 'flag', 'logo', 'photo', 'icon');
  CREATE TABLE dex.license (license_id text PRIMARY KEY);
  INSERT INTO dex.license (license_id) VALUES ('fair-use'), ('cc-by-4.0');
  CREATE TABLE dex.org (
    nid int4 GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    entity_id text NOT NULL UNIQUE,
    thumb_image_id int4
  );
  CREATE TABLE dex.image (
    image_id int4 GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nid int4 REFERENCES dex.org ON DELETE CASCADE,
    pid int4,
    role dex.image_role NOT NULL,
    url text,
    file text,
    license_id text REFERENCES dex.license,
    license_raw text,
    attribution text,
    source_url text,
    sha256 text,
    public bool NOT NULL DEFAULT true,
    is_trademark bool NOT NULL DEFAULT false,
    retrieved_at date,
    CONSTRAINT image_check CHECK ((nid IS NULL) <> (pid IS NULL)),
    CONSTRAINT image_check1 CHECK ((public = false) OR (license_id IS DISTINCT FROM 'fair-use'))
  );
  CREATE VIEW dex.image_x AS
    SELECT i.*,
           coalesce(i.url, 'https://commons.wikimedia.org/wiki/Special:FilePath/' || replace(i.file, ' ', '_')) AS url_full
      FROM dex.image i;
  CREATE VIEW dex_api.v1_image AS
    SELECT o.entity_id,
           i.role::text AS role,
           coalesce(i.file, i.url_full) AS file,
           i.license_id AS license,
           i.attribution,
           i.source_url,
           i.sha256
      FROM dex.image_x i
      JOIN dex.org o USING (nid)
     WHERE i.public
       AND i.license_id IS NOT NULL;
  CREATE VIEW dex_web.v1_profile AS
    SELECT o.entity_id AS id,
           i.url_full AS thumbnail_url
      FROM dex.org o
      LEFT JOIN dex.image_x i ON i.image_id = o.thumb_image_id AND i.public;
  INSERT INTO dex.org (entity_id) VALUES ('wikidata:Q1');
`;

type ImageRow = {
  role: string;
  url: string | null;
  file?: string | null;
  license: string | null;
  isPublic: boolean;
  trademark: boolean;
};

function migrationSql(): string {
  return readFileSync(MIGRATION, "utf8").replace(/^[ \t]*\\.*$/gm, "");
}

async function makeDb(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(FIXTURE);
  return db;
}

async function orgNid(db: PGlite): Promise<number> {
  const res = await db.query<{ nid: number }>(
    "SELECT nid FROM dex.org WHERE entity_id = 'wikidata:Q1'",
  );
  return res.rows[0].nid;
}

async function insertImage(db: PGlite, nid: number, row: ImageRow): Promise<number> {
  const res = await db.query<{ image_id: number }>(
    `INSERT INTO dex.image (nid, role, url, file, license_id, public, is_trademark)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING image_id`,
    [nid, row.role, row.url, row.file ?? null, row.license, row.isPublic, row.trademark],
  );
  return res.rows[0].image_id;
}

async function rejectsCheck(db: PGlite, nid: number, row: ImageRow): Promise<void> {
  await assert.rejects(
    () => insertImage(db, nid, row),
    (err: unknown) => {
      assert.equal((err as { code?: string }).code, "23514");
      return true;
    },
  );
}

async function columnSig(db: PGlite): Promise<string> {
  const res = await db.query<{ sig: string }>(
    `SELECT string_agg(column_name || ':' || data_type, ',' ORDER BY ordinal_position) AS sig
       FROM information_schema.columns
      WHERE table_schema = 'dex_api' AND table_name = 'v1_image'`,
  );
  return res.rows[0].sig;
}

async function checkDef(db: PGlite): Promise<string> {
  const res = await db.query<{ def: string }>(
    `SELECT pg_get_constraintdef(oid) AS def
       FROM pg_constraint
      WHERE conname = 'image_check1' AND conrelid = 'dex.image'::regclass`,
  );
  return res.rows[0].def;
}

test("0028 lets a public fair-use logo through and keeps it out of v1_image", async () => {
  const sql = migrationSql();
  const executable = sql.replace(/--[^\n]*/g, "");
  assert.equal(/dex_web/i.test(executable), false);
  const db = await makeDb();
  const nid = await orgNid(db);
  const before = await columnSig(db);
  assert.equal(before, V1_COLUMNS);

  const logo = {
    role: "logo",
    url: "https://cdn.example/logo.svg",
    file: "Fair.svg",
    license: "fair-use",
    isPublic: true,
    trademark: true,
  } satisfies ImageRow;
  await rejectsCheck(db, nid, logo);

  await db.exec(sql);
  assert.equal(await columnSig(db), before);
  assert.equal(await checkDef(db), NEW_CHECK);

  const logoId = await insertImage(db, nid, logo);
  await rejectsCheck(db, nid, { ...logo, trademark: false, file: "NoMark.svg" });
  await rejectsCheck(db, nid, { ...logo, role: "seal", file: "Seal.svg" });
  await rejectsCheck(db, nid, { ...logo, url: "http://cdn.example/logo.svg", file: "Http.svg" });
  await rejectsCheck(db, nid, { ...logo, url: null, file: "Mark.svg" });
  await rejectsCheck(db, nid, { ...logo, url: "HTTPS://cdn.example/logo.svg", file: "Upper.svg" });

  const privatePhoto = await insertImage(db, nid, {
    role: "photo",
    url: "http://cdn.example/photo.jpg",
    file: "Private.jpg",
    license: "fair-use",
    isPublic: false,
    trademark: false,
  });
  const privateSeal = await insertImage(db, nid, {
    role: "seal",
    url: null,
    license: "fair-use",
    isPublic: false,
    trademark: false,
  });
  await insertImage(db, nid, {
    role: "logo",
    url: "http://cdn.example/free.svg",
    file: "Free-http.svg",
    license: "cc-by-4.0",
    isPublic: true,
    trademark: false,
  });
  await insertImage(db, nid, {
    role: "logo",
    url: null,
    file: "Commons Logo.svg",
    license: "cc-by-4.0",
    isPublic: true,
    trademark: true,
  });
  await insertImage(db, nid, {
    role: "logo",
    url: "https://cdn.example/unlicensed.svg",
    file: "Unlicensed.svg",
    license: null,
    isPublic: true,
    trademark: false,
  });

  const stored = await db.query<{ image_id: number; public: boolean; license_id: string }>(
    `SELECT image_id, public, license_id FROM dex.image WHERE image_id = ANY($1::int4[]) ORDER BY image_id`,
    [[logoId, privatePhoto, privateSeal]],
  );
  assert.deepEqual(stored.rows.map((r) => r.license_id), ["fair-use", "fair-use", "fair-use"]);
  assert.deepEqual(stored.rows.map((r) => r.public), [true, false, false]);

  const api = await db.query<{ entity_id: string; role: string; file: string; license: string }>(
    `SELECT entity_id, role, file, license FROM dex_api.v1_image ORDER BY file`,
  );
  assert.deepEqual(api.rows, [
    { entity_id: "wikidata:Q1", role: "logo", file: "Commons Logo.svg", license: "cc-by-4.0" },
    { entity_id: "wikidata:Q1", role: "logo", file: "Free-http.svg", license: "cc-by-4.0" },
  ]);

  await db.query("UPDATE dex.org SET thumb_image_id = $1 WHERE nid = $2", [logoId, nid]);
  const profile = await db.query<{ id: string; thumbnail_url: string }>(
    "SELECT id, thumbnail_url FROM dex_web.v1_profile",
  );
  assert.deepEqual(profile.rows, [{ id: "wikidata:Q1", thumbnail_url: "https://cdn.example/logo.svg" }]);

  await db.exec(sql);
  assert.equal(await checkDef(db), NEW_CHECK);
  assert.equal(await columnSig(db), V1_COLUMNS);
  const again = await db.query<{ n: number }>(
    "SELECT count(*)::int AS n FROM dex_api.v1_image WHERE license = 'fair-use'",
  );
  assert.equal(again.rows[0].n, 0);
  await insertImage(db, nid, { ...logo, url: "https://cdn.example/logo-2.svg", file: "Fair-2.svg" });
  await db.close();
});

test("0028 aborts when image_check1 is not the fair-use ban", async () => {
  const db = await makeDb();
  await db.exec(`
    ALTER TABLE dex.image DROP CONSTRAINT image_check1;
    ALTER TABLE dex.image ADD CONSTRAINT image_check1 CHECK (public = false);
  `);
  const before = await checkDef(db);
  await assert.rejects(() => db.exec(migrationSql()), /0028: image_check1 is not the fair-use public ban/);
  await db.exec("ROLLBACK");
  assert.equal(await checkDef(db), before);
  assert.match(before, /public = false/);
  assert.doesNotMatch(before, /is_trademark/);
  const cols = await columnSig(db);
  assert.equal(cols, V1_COLUMNS);
  await db.close();
});
