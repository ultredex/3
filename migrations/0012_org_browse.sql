-- 0012_org_browse.sql
-- Indexes for the dex-admin org catalog (filter, sort, keyset pagination).
--
-- Do NOT apply this file to production:
--   Neon project cold-union-25061003
--   branch br-sparkling-river-b445pvqb
-- Do NOT apply it to Ultrevote project summer-sunset-23406707.
--
-- Apply on a non-prod branch or a local copy, then EXPLAIN the catalog queries
-- there before pointing dex-admin at that branch. The Worker does not run DDL.
--
-- pg_trgm is already created by the greenfield bootstrap. The GIN indexes help
-- ILIKE name / entity_id search. They are the bulky part of this migration
-- (trigram indexes on dex.org). The btree indexes cover equality filters and
-- the default name sort used by keyset pages.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS org_name_nid ON dex.org (name, nid);
CREATE INDEX IF NOT EXISTS org_country_name_nid ON dex.org (country, name, nid);
CREATE INDEX IF NOT EXISTS org_admin1_nid ON dex.org (admin1, nid);
CREATE INDEX IF NOT EXISTS org_label_nid ON dex.org (label, nid);
CREATE INDEX IF NOT EXISTS org_retired_nid ON dex.org (valid_to, nid) WHERE valid_to IS NOT NULL;
CREATE INDEX IF NOT EXISTS org_website_present ON dex.org (nid) WHERE website IS NOT NULL;
CREATE INDEX IF NOT EXISTS org_name_trgm ON dex.org USING gin (lower(name) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS org_entity_id_trgm ON dex.org USING gin (lower(entity_id) gin_trgm_ops);
