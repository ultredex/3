-- Shared local schema for tools/verify scripts.
-- Trimmed to the tables, checks, and views the verifiers need.
-- tools/verify/brand_logos_batch1_test.sh (0023), tools/verify/brand_logos_batch2_test.sh (0024),
-- tools/verify/college_logos_test.sh (0009), and tools/verify/subdivision_org_source_test.sh (0022)
-- load this file.
-- 0009 also needs dex.id_scheme and dex.org_ident (the IPEDS match). No production rows.
-- Later verify scripts can load this file and add tables or columns.

CREATE SCHEMA dex;

CREATE TYPE dex.image_role AS ENUM ('seal', 'flag', 'logo', 'photo', 'icon');

CREATE TABLE dex.license (
  license_id text PRIMARY KEY,
  name text NOT NULL,
  url text,
  commercial_ok boolean NOT NULL DEFAULT true,
  attribution_required boolean NOT NULL DEFAULT false,
  share_alike boolean NOT NULL DEFAULT false
);

CREATE TABLE dex.source (
  source_id text PRIMARY KEY,
  title text,
  publisher text,
  url text,
  retrieved_at date,
  license_id text REFERENCES dex.license (license_id),
  notes text,
  sid smallint GENERATED ALWAYS AS IDENTITY UNIQUE
);

CREATE TABLE dex.kind (
  kind text PRIMARY KEY,
  family text NOT NULL,
  label text NOT NULL,
  kid smallint GENERATED ALWAYS AS IDENTITY UNIQUE,
  CONSTRAINT kind_family_check CHECK (family = ANY (ARRAY['government', 'institution', 'company', 'place', 'other']))
);

CREATE TABLE dex.org (
  nid integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  entity_id text NOT NULL UNIQUE,
  name text NOT NULL,
  country character(2) NOT NULL,
  wikidata_q integer,
  thumb_image_id integer,
  kid smallint NOT NULL REFERENCES dex.kind (kid),
  src smallint NOT NULL REFERENCES dex.source (sid)
);

CREATE TABLE dex.org_source (
  nid integer NOT NULL REFERENCES dex.org (nid),
  sid smallint NOT NULL REFERENCES dex.source (sid),
  ord smallint NOT NULL,
  PRIMARY KEY (nid, ord)
);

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
  -- The two checks as production names them (the unnamed checks of migrations/0001_init.sql). image_check1 is the
  -- state before migrations/0028_fair_use_logo_public.sql: no public fair-use row. The brand-logo harness applies
  -- 0028 itself when it needs the relaxed check, so this schema stays what production has today.
  CONSTRAINT image_check CHECK ((nid IS NULL) <> (pid IS NULL)),
  CONSTRAINT image_check1 CHECK ((public = false) OR (license_id IS DISTINCT FROM 'fair-use'))
);

CREATE TABLE dex.change (
  change_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at timestamp with time zone NOT NULL DEFAULT now(),
  table_name text NOT NULL,
  record_id text NOT NULL,
  action text NOT NULL,
  before jsonb,
  after jsonb,
  source_id text REFERENCES dex.source (source_id),
  citation_url text,
  note text,
  CONSTRAINT change_action_check CHECK (action = ANY (ARRAY['insert', 'update', 'retire', 'unretire', 'retract', 'unretract']))
);

ALTER TABLE dex.org
  ADD CONSTRAINT org_thumb_image_id_fkey
  FOREIGN KEY (thumb_image_id) REFERENCES dex.image (image_id)
  DEFERRABLE INITIALLY DEFERRED;

-- 0009 matches a college by Wikidata Q, else by a single IPEDS id (entity_id ipeds:% or org_ident).
CREATE TABLE dex.id_scheme (
  scheme text PRIMARY KEY,
  sch smallint GENERATED ALWAYS AS IDENTITY UNIQUE
);

CREATE TABLE dex.org_ident (
  value text NOT NULL,
  nid integer NOT NULL REFERENCES dex.org (nid) ON DELETE CASCADE,
  sch smallint NOT NULL REFERENCES dex.id_scheme (sch),
  PRIMARY KEY (sch, value)
);

CREATE VIEW dex.image_x AS
SELECT image_id,
       nid,
       pid,
       role,
       url,
       file,
       license_id,
       license_raw,
       attribution,
       source_url,
       sha256,
       public,
       is_trademark,
       retrieved_at,
       COALESCE(url, ('https://commons.wikimedia.org/wiki/Special:FilePath/' || replace(file, ' ', '_'))) AS url_full
  FROM dex.image;

CREATE SCHEMA dex_api;

-- dex_api.v1_image as migrations/0003_drop_planned.sql leaves it (0028 replaces it); needed by 0028 and its checks.
CREATE VIEW dex_api.v1_image AS
  SELECT o.entity_id,
         i.role::text AS role,
         COALESCE(i.file, i.url_full) AS file,
         i.license_id AS license,
         i.attribution,
         i.source_url,
         i.sha256
    FROM dex.image_x i
    JOIN dex.org o USING (nid)
   WHERE i.public AND i.license_id IS NOT NULL;

CREATE VIEW dex.org_x AS
SELECT o.nid,
       o.entity_id,
       o.name,
       o.country,
       o.wikidata_q,
       o.thumb_image_id,
       k.kind
  FROM dex.org o
  JOIN dex.kind k ON k.kid = o.kid
  JOIN dex.source s ON s.sid = o.src;
