-- 0028_fair_use_logo_public.sql
-- A fair-use dex.image row may be public only when it is a trademark logo
-- and url starts with https://. Every other fair-use row stays private.
-- A row whose license_id is not fair-use is unchanged, including a null license.
--
-- George's Dec 2, 2026 confirmation (Fair Use for a logo used to identify the
-- brand) was relayed by the Ultredex orchestrator. The standing note is
-- handoff/12-fair-use.md. This file is the schema change for that decision.
--
-- Checked in the repo, not on a live Neon branch. migrations/0001_init.sql
-- creates the ban as an unnamed check. Postgres names it image_check1, the
-- second check on dex.image. The greenfield dump records the same predicate:
--   image_check1 CHECK ((public = false) OR (license_id IS DISTINCT FROM 'fair-use'))
-- The constrained column is url. url_full is computed on dex.image_x and is
-- not this check. role is dex.image_role after migrations/0002_slim.sql, and
-- logo is one of its values. is_trademark is boolean not null.
-- tools/verify/local_schema.sql names the same predicate image_public_check.
-- That name belongs to the local verifier. This file replaces image_check1.
--
-- dex_api.v1_image was last created in migrations/0003_drop_planned.sql.
-- It gains license_id IS DISTINCT FROM 'fair-use', so a public fair-use logo
-- stays out of the stable v1 contract. Column names, order, and types stay
-- the same. The existing IS NOT NULL test stays: IS DISTINCT FROM is true
-- for NULL, and a null license is still excluded.
-- dex_web.v1_profile already joins dex.image_x on public alone, so it can
-- return these logos. It is not changed.
--
-- File only. Do not apply this to any Neon branch. Not production
-- (cold-union-25061003 / br-sparkling-river-b445pvqb) and not Ultrevote
-- (summer-sunset-23406707). Apply later through the reviewed gated path,
-- on a copy branch first.
--
-- Re-run: if image_check1 already has this logo allowance, the constraint is
-- left in place and the view is replaced again. Any other image_check1
-- definition aborts the transaction.

\set ON_ERROR_STOP 1
BEGIN;

DO $m$
DECLARE
  def text;
  cols text;
  old_def constant text := $old$CHECK (((public = false) OR (license_id IS DISTINCT FROM 'fair-use'::text)))$old$;
  new_def constant text := $new$CHECK (((public = false) OR (license_id IS DISTINCT FROM 'fair-use'::text) OR (is_trademark AND (role = 'logo'::dex.image_role) AND COALESCE(starts_with(url, 'https://'::text), false))))$new$;
BEGIN
  SELECT pg_get_constraintdef(c.oid)
    INTO def
    FROM pg_constraint c
   WHERE c.conname = 'image_check1'
     AND c.conrelid = 'dex.image'::regclass
     AND c.contype = 'c';

  IF def IS NULL THEN
    RAISE EXCEPTION '0028: dex.image has no check constraint named image_check1';
  ELSIF def = new_def THEN
    RAISE NOTICE '0028: image_check1 already allows a public fair-use logo';
  ELSIF def = old_def THEN
    ALTER TABLE dex.image DROP CONSTRAINT image_check1;
    ALTER TABLE dex.image ADD CONSTRAINT image_check1 CHECK (
      (public = false OR license_id IS DISTINCT FROM 'fair-use')
      OR (
        is_trademark
        AND role = 'logo'
        AND coalesce(starts_with(url, 'https://'), false)
      )
    );
  ELSE
    RAISE EXCEPTION '0028: image_check1 is not the fair-use public ban: %', def;
  END IF;

  SELECT string_agg(column_name || ':' || data_type, ',' ORDER BY ordinal_position)
    INTO cols
    FROM information_schema.columns
   WHERE table_schema = 'dex_api'
     AND table_name = 'v1_image';

  IF cols IS DISTINCT FROM 'entity_id:text,role:text,file:text,license:text,attribution:text,source_url:text,sha256:text' THEN
    RAISE EXCEPTION '0028: dex_api.v1_image columns are not the v1 contract: %', coalesce(cols, '<missing>');
  END IF;
END
$m$;

CREATE OR REPLACE VIEW dex_api.v1_image AS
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
     AND i.license_id IS NOT NULL
     AND i.license_id IS DISTINCT FROM 'fair-use';

COMMIT;
