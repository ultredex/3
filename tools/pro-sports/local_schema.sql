-- tools/pro-sports/local_schema.sql
-- Production-faithful local fixture for testing 0010 only.
-- Regenerated 2026-11-19 (America/New_York) from a read-only catalog pull on
-- Neon project cold-union-25061003, production branch br-sparkling-river-b445pvqb,
-- database neondb: information_schema / pg_catalog columns, types, typmod,
-- nullability, defaults, identity, checks, unique indexes, FKs, and the
-- dex.org_id_check trigger. No Neon writes, no Neon branches.
--
-- This is not a full Ultredex database. Only tables 0010 inserts into or
-- references, plus dex.redirect / dex.org_ident as requested, and stub
-- tables needed so production FKs can exist (license, org_class, flagset,
-- id_scheme, image, a pid-only person stub).
--
-- No PostGIS: production dex.org_location has no geom column. Coordinates
-- are int4 lon/lat at degrees * 1e5.

CREATE SCHEMA IF NOT EXISTS dex;

CREATE TYPE dex.relation_t AS ENUM (
  'parent_org','owned_by','subsidiary_of','brand_of','member_of','parent',
  'in_county','area','predecessor','consolidated_with','operates','county_seat'
);
CREATE TYPE dex.rel_method AS ENUM ('sourced','overlay','point_in_polygon','manual');
CREATE TYPE dex.loc_role AS ENUM ('hq_in','establishment_at','office','mailing','seat');
CREATE TYPE dex.org_label AS ENUM ('incorporated','sovereign','unincorporated');
CREATE TYPE dex.image_role AS ENUM ('seal','flag','logo','photo','icon');

CREATE TABLE dex.license (
  license_id           text PRIMARY KEY,
  name                 text NOT NULL,
  url                  text,
  commercial_ok        bool NOT NULL DEFAULT true,
  attribution_required bool NOT NULL DEFAULT false,
  share_alike          bool NOT NULL DEFAULT false
);

CREATE TABLE dex.country (
  iso2           char(2) PRIMARY KEY CHECK (iso2 ~ '^[a-z]{2}$'),
  iso3           char(3),
  name           text NOT NULL,
  sovereign_iso2 char(2),
  wikidata_q     int4,
  fh_status      text,
  fh_edition     int2,
  in_coverage    bool NOT NULL DEFAULT false,
  historic       bool NOT NULL DEFAULT false
);

CREATE TABLE dex.source (
  source_id    text PRIMARY KEY,
  title        text,
  publisher    text,
  url          text,
  retrieved_at date,
  license_id   text REFERENCES dex.license (license_id),
  sha256       text,
  notes        text,
  sid          int2 GENERATED ALWAYS AS IDENTITY,
  v3_origin    text,
  CONSTRAINT source_sid_key UNIQUE (sid)
);

CREATE TABLE dex.kind (
  kind      text PRIMARY KEY,
  family    text NOT NULL CHECK (family = ANY (ARRAY['government','institution','company','place','other'])),
  label     text NOT NULL,
  id_prefix text,
  kid       int2 GENERATED ALWAYS AS IDENTITY,
  CONSTRAINT kind_kid_key UNIQUE (kid)
);

CREATE TABLE dex.topic (
  topic_id   int2 GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug       text NOT NULL UNIQUE,
  parent_id  int2 REFERENCES dex.topic (topic_id),
  label      text NOT NULL,
  sort       int2,
  isic       text,
  naics      text,
  ntee       text,
  wikidata_q int4
);

CREATE TABLE dex.org_class (
  cid        int2 GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  level      text,
  gov_status text CHECK (gov_status = ANY (ARRAY['government','area_only','dependent','administrative','unknown'])),
  gov_type   text,
  UNIQUE NULLS NOT DISTINCT (level, gov_status, gov_type)
);

CREATE TABLE dex.flagset (
  fs    int2 GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  flags text[] NOT NULL UNIQUE
);

CREATE TABLE dex.id_scheme (
  scheme       text PRIMARY KEY,
  label        text NOT NULL,
  pattern      text,
  url_template text,
  sch          int2 GENERATED ALWAYS AS IDENTITY,
  CONSTRAINT id_scheme_sch_key UNIQUE (sch)
);

-- pid-only stub so image.pid can keep its production FK. 0010 does not touch person.
CREATE TABLE dex.person (
  pid int4 GENERATED ALWAYS AS IDENTITY PRIMARY KEY
);

CREATE TABLE dex.org (
  nid            int4 GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  entity_id      text NOT NULL UNIQUE,
  name           text NOT NULL CHECK (length(btrim(name)) >= 1),
  brand_name     bool NOT NULL DEFAULT false,
  country        char(2) NOT NULL REFERENCES dex.country (iso2),
  admin1         text,
  parent_nid     int4 REFERENCES dex.org (nid),
  wikidata_q     int4,
  iso_3166_2     text,
  code           text,
  website        text CHECK (website IS NULL OR website ~* '^https?://'),
  thumb_image_id int4,
  description    text,
  valid_from     date,
  valid_to       date,
  meta           jsonb,
  n_points       int4,
  n_areas        int2,
  map_bbox_xmin  int4,
  map_bbox_ymin  int4,
  map_bbox_xmax  int4,
  map_bbox_ymax  int4,
  kid            int2 NOT NULL REFERENCES dex.kind (kid),
  src            int2 NOT NULL REFERENCES dex.source (sid),
  label          dex.org_label,
  cid            int2 REFERENCES dex.org_class (cid),
  fs             int2 REFERENCES dex.flagset (fs),
  csch           int2 REFERENCES dex.id_scheme (sch),
  cog_pid6       text,
  CHECK ((valid_to IS NULL) OR (valid_from IS NULL) OR (valid_to >= valid_from)),
  CHECK ((code IS NULL) OR (csch IS NOT NULL))
);
CREATE UNIQUE INDEX org_wikidata_q_key ON dex.org (wikidata_q) WHERE wikidata_q IS NOT NULL;
CREATE UNIQUE INDEX org_iso_3166_2_key ON dex.org (iso_3166_2) WHERE iso_3166_2 IS NOT NULL;
CREATE UNIQUE INDEX org_cog_pid6_key ON dex.org (cog_pid6) WHERE cog_pid6 IS NOT NULL;
CREATE INDEX org_kind ON dex.org (kid, country);
CREATE INDEX org_parent ON dex.org (parent_nid);

CREATE TABLE dex.image (
  image_id      int4 GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nid           int4 REFERENCES dex.org (nid) ON DELETE CASCADE,
  pid           int4 REFERENCES dex.person (pid) ON DELETE CASCADE,
  role          dex.image_role NOT NULL,
  url           text,
  file          text,
  license_id    text REFERENCES dex.license (license_id),
  license_raw   text,
  attribution   text,
  source_url    text,
  sha256        text,
  public        bool NOT NULL DEFAULT true,
  is_trademark  bool NOT NULL DEFAULT false,
  retrieved_at  date,
  CHECK ((nid IS NULL) <> (pid IS NULL)),
  CHECK ((public = false) OR (license_id IS DISTINCT FROM 'fair-use'))
);

ALTER TABLE dex.org
  ADD CONSTRAINT org_thumb_image_id_fkey
  FOREIGN KEY (thumb_image_id) REFERENCES dex.image (image_id)
  DEFERRABLE INITIALLY DEFERRED;

CREATE TABLE dex.org_ident (
  value text NOT NULL,
  nid   int4 NOT NULL REFERENCES dex.org (nid) ON DELETE CASCADE,
  sch   int2 NOT NULL REFERENCES dex.id_scheme (sch),
  PRIMARY KEY (sch, value)
);

CREATE TABLE dex.org_relation (
  child_nid     int4 NOT NULL REFERENCES dex.org (nid),
  parent_nid    int4 NOT NULL REFERENCES dex.org (nid),
  relation      dex.relation_t NOT NULL,
  ownership_pct numeric(5,2),
  method        dex.rel_method,
  src           int2 REFERENCES dex.source (sid),
  CHECK (child_nid <> parent_nid),
  CONSTRAINT org_relation_key UNIQUE (parent_nid, child_nid, relation)
);
CREATE INDEX org_relation_child ON dex.org_relation (child_nid);

CREATE TABLE dex.org_location (
  loc_id        int4 GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  location_key  text NOT NULL UNIQUE,
  nid           int4 NOT NULL REFERENCES dex.org (nid) ON DELETE CASCADE,
  role          dex.loc_role NOT NULL,
  name          text,
  address       text,
  lon           int4 NOT NULL,
  lat           int4 NOT NULL,
  country       char(2) NOT NULL REFERENCES dex.country (iso2),
  county_geoid  char(5),
  retrieved_at  date,
  retracted     bool NOT NULL DEFAULT false,
  src           int2 NOT NULL REFERENCES dex.source (sid)
);
CREATE INDEX org_location_nid ON dex.org_location (nid) WHERE (NOT retracted);

CREATE TABLE dex.change (
  change_id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at           timestamptz NOT NULL DEFAULT now(),
  table_name   text NOT NULL,
  record_id    text NOT NULL,
  action       text NOT NULL CHECK (action = ANY (ARRAY['insert','update','retire','unretire','retract','unretract'])),
  before       jsonb,
  after        jsonb,
  source_id    text REFERENCES dex.source (source_id),
  citation_url text,
  note         text
);
CREATE INDEX change_record ON dex.change (table_name, record_id);
CREATE INDEX change_at ON dex.change (at DESC);
CREATE INDEX change_source ON dex.change (source_id);

CREATE TABLE dex.redirect (
  old_id text PRIMARY KEY,
  new_id text NOT NULL,
  at     date NOT NULL DEFAULT CURRENT_DATE,
  reason text
);

CREATE OR REPLACE FUNCTION dex.org_id_check()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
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

-- ----------------------------------------------------------------
-- Fixture rows copied from production (read-only SELECT, 2026-11-19).
-- Identity columns use OVERRIDING SYSTEM VALUE so nids/kids/sids match.
-- thumb_image_id is left null so the fixture does not need image binaries;
-- every other identifying field on the county chain is as in production.

INSERT INTO dex.country (iso2, iso3, name, sovereign_iso2, wikidata_q, fh_status, fh_edition, in_coverage, historic)
VALUES
  ('ca', 'CAN', 'Canada',         NULL, 16, NULL, NULL, false, false),
  ('us', 'USA', 'United States',  NULL, 30, NULL, NULL, false, false);

INSERT INTO dex.kind (kind, family, label, id_prefix, kid) OVERRIDING SYSTEM VALUE VALUES
  ('nation',                 'government',   'Country',                                       'nation:',                       1),
  ('territory',              'government',   'Territory',                                     'territory:',                    2),
  ('province',               'government',   'Province',                                      'province:',                     3),
  ('state',                  'government',   'State',                                         'state:',                        4),
  ('county',                 'government',   'County',                                        'county:',                       5),
  ('municipality',           'government',   'Municipality',                                  'muni:place: / municipality:',  6),
  ('township',               'government',   'Township / town',                               'town:cousub:',                  7),
  ('subdivision',            'government',   'Subdivision (ISO 3166-2)',                      'subdivision:',                  8),
  ('submunicipal',           'government',   'Sub-municipal unit',                            'submunicipal:',                 9),
  ('intermunicipal',         'government',   'Inter-municipal body',                          'intermunicipal:',              10),
  ('local_authority',        'government',   'Local authority',                               'local_authority:',             11),
  ('regional_authority',     'government',   'Regional authority',                            'regional_authority:',          12),
  ('parish',                 'government',   'Parish',                                        'parish:',                      13),
  ('special_district',       'government',   'Special district',                              'special_district:',            14),
  ('indigenous_government',  'government',   'Indigenous government',                         NULL,                           15),
  ('government_other',       'government',   'Other government',                              NULL,                           16),
  ('chamber',                'government',   'Legislative chamber',                           'chamber:',                     17),
  ('dc_council',             'government',   'DC Council',                                    'chamber:',                     18),
  ('court',                  'government',   'Court',                                         'court:',                       19),
  ('branch',                 'government',   'Branch of government (Phase 1)',                NULL,                           20),
  ('head_of_state',          'government',   'Head of state (Phase 1)',                       NULL,                           21),
  ('executive',              'government',   'Head of government and cabinet (Phase 1)',      NULL,                           22),
  ('independent_body',       'government',   'Independent top body (Phase 1)',                NULL,                           23),
  ('agency',                 'government',   'Government agency',                             NULL,                           24),
  ('school_unified',         'institution',  'Unified school district',                       'school:',                      25),
  ('school_elementary',      'institution',  'Elementary school district',                    'school:',                      26),
  ('school_secondary',       'institution',  'Secondary school district',                     'school:',                      27),
  ('institution',            'institution',  'Institution',                                   'wikidata: / usd: / ipeds:',    28),
  ('company',                'company',      'Company',                                       'wikidata: / usd: / lei:',      29),
  ('brand',                  'company',      'Brand',                                         'wikidata: / usd:',             30),
  ('nonprofit',              'institution',  'Nonprofit',                                     'wikidata: / usd: / ipeds:',    31),
  ('fund',                   'company',      'Fund',                                          'wikidata: / usd:',             32),
  ('organization',           'other',        'Organization',                                  'wikidata: / usd:',             33),
  ('other',                  'other',        'Other',                                         NULL,                           34);

INSERT INTO dex.topic (topic_id, slug, parent_id, label, sort) OVERRIDING SYSTEM VALUE VALUES
  (4, 'other', NULL, 'Other', 9);

INSERT INTO dex.source (source_id, title, publisher, url, retrieved_at, license_id, sha256, notes, sid, v3_origin)
OVERRIDING SYSTEM VALUE VALUES
  ('v3set:dfff0105', 'v3 source_set dfff0105', 'Ultrevote v3', NULL, NULL, NULL, NULL,
   'members in v3 usd.source_set_member (not imported)', 404, 'inst'),
  ('v3set:b15b5e49', 'v3 source_set b15b5e49', 'Ultrevote v3', NULL, NULL, NULL, NULL,
   'members in v3 usd.source_set_member (not imported)', 447, 'inst'),
  ('v3set:885fd2cf', 'v3 source_set 885fd2cf', 'Ultrevote v3', NULL, NULL, NULL, NULL,
   'members in v3 usd.source_set_member (not imported)', 493, 'inst');

INSERT INTO dex.org_class (cid, level, gov_status, gov_type) OVERRIDING SYSTEM VALUE VALUES
  (103, 'county',  'government', 'county'),
  (179, 'state',   'government', 'state'),
  (218, 'federal', 'government', 'federal_government');

INSERT INTO dex.flagset (fs, flags) OVERRIDING SYSTEM VALUE VALUES
  (392, ARRAY['tiger_funcstat:A']);

INSERT INTO dex.org (
  nid, entity_id, name, brand_name, country, admin1, parent_nid, wikidata_q,
  website, n_points, n_areas, map_bbox_xmin, map_bbox_ymin, map_bbox_xmax, map_bbox_ymax,
  kid, src, label, cid, fs, cog_pid6
) OVERRIDING SYSTEM VALUE VALUES
  (360, 'nation:us', 'United States', false, 'us', NULL, NULL, 30,
   NULL, NULL, NULL, NULL, NULL, NULL, NULL,
   1, 493, NULL, 218, NULL, NULL),
  (379, 'state:24', 'Maryland', false, 'us', 'us-md', 360, 1391,
   'https://www.maryland.gov/', NULL, 1, -7948700, 3791700, -7504900, 3972200,
   4, 447, 'sovereign', 179, NULL, NULL),
  (5319, 'county:24033', 'Prince George''s County', false, 'us', 'us-md', 379, 26807,
   'https://www.princegeorgescountymd.gov/', NULL, 1, -7708600, 3853600, -7667000, 3913100,
   5, 404, 'incorporated', 103, 392, '166367');

-- Pre-existing member_of rows whose children are not clubs. 0010 must not
-- count these. Parents are nation:us; children are kind 'other'.
INSERT INTO dex.org (nid, entity_id, name, country, kid, src)
OVERRIDING SYSTEM VALUE
SELECT 100000 + g,
       'fixture:pre-member-' || lpad(g::text, 2, '0'),
       'Fixture member ' || g,
       'us',
       (SELECT kid FROM dex.kind WHERE kind = 'other'),
       493
  FROM generate_series(1, 50) AS g;

INSERT INTO dex.org_relation (child_nid, parent_nid, relation, method, src)
SELECT o.nid, n.nid, 'member_of', 'sourced', 493
  FROM dex.org o
  JOIN dex.org n ON n.entity_id = 'nation:us'
 WHERE o.entity_id LIKE 'fixture:pre-member-%';

-- Advance identity sequences to production last_value so 0010 IDs cannot
-- collide with seeded rows (next org nid 204687, next kid 35, etc.).
SELECT setval('dex.kind_kid_seq', 34, true);
SELECT setval('dex.topic_topic_id_seq', 38, true);
SELECT setval('dex.source_sid_seq', 6249, true);
SELECT setval('dex.org_nid_seq', 204686, true);
SELECT setval('dex.org_location_loc_id_seq', 441729, true);
SELECT setval('dex.change_change_id_seq', 52, true);
SELECT setval('dex.org_class_cid_seq', 226, true);
SELECT setval('dex.flagset_fs_seq', 902, true);
SELECT setval('dex.image_image_id_seq', 13662, true);
