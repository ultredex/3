-- Final payload trim (local scratch only; never the source DB, never Neon). Run after loader v2 + view layer + load_extras.
\set ON_ERROR_STOP on
BEGIN;
SET session_replication_role = origin;
-- 1. Unresolved officeholder joins (no v3 unit): held records, excluded.
DELETE FROM dex.officeholder_source s USING dex.officeholder o WHERE o.id=s.officeholder_id AND o.join_status<>'joined';
DELETE FROM dex.officeholder WHERE join_status<>'joined';
-- 2. Merged person tombstones (flag merged_into:<id>, no roles/idents/images): keep only a redirect.
CREATE TEMP TABLE tomb AS SELECT p.pid, p.person_id, substr(f,13) new_id FROM dex.person p, unnest(p.flags) f WHERE f LIKE 'merged\_into:%';
INSERT INTO dex.redirect(old_id,new_id,at,reason)
 SELECT t.person_id, t.new_id, DATE '2026-11-09', 'merged_into flag; tombstone dropped from final payload'
 FROM tomb t WHERE NOT EXISTS (SELECT 1 FROM dex.redirect r WHERE r.old_id=t.person_id);
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM tomb t WHERE EXISTS(SELECT 1 FROM dex.person_role r WHERE r.pid=t.pid) OR EXISTS(SELECT 1 FROM dex.person_ident r WHERE r.pid=t.pid)
   OR EXISTS(SELECT 1 FROM dex.officeholder r WHERE r.pid=t.pid) OR EXISTS(SELECT 1 FROM dex.image r WHERE r.pid=t.pid)
   OR NOT EXISTS(SELECT 1 FROM dex.person p WHERE p.person_id=t.new_id)) THEN RAISE EXCEPTION 'tombstone still referenced or target missing'; END IF; END $$;
DELETE FROM dex.person_source s USING tomb t WHERE s.pid=t.pid;
DELETE FROM dex.person p USING tomb t WHERE p.pid=t.pid;
-- 3. Process marker in org.meta (debug only).
UPDATE dex.org SET meta = NULLIF(meta - 'world_fix', '{}'::jsonb) WHERE meta ? 'world_fix';
-- 4. Sources referenced by nothing in the payload (leftover refetch/sweep/audit/candlist etc.). Keep v3-origin rows. Two passes for v3set members.
CREATE TEMP TABLE used(sid smallint);
CREATE FUNCTION pg_temp.prune() RETURNS int LANGUAGE plpgsql AS $f$ DECLARE n int; BEGIN
 TRUNCATE used;
 INSERT INTO used SELECT src FROM dex.org UNION SELECT src FROM dex.org_alias UNION SELECT src FROM dex.org_area UNION SELECT src FROM dex.org_location
  UNION SELECT src FROM dex.org_relation UNION SELECT sid FROM dex.org_source UNION SELECT sid FROM dex.person_source UNION SELECT sid FROM dex.image_source
  UNION SELECT sid FROM dex.officeholder_source UNION SELECT src FROM dex.postal_code
  UNION SELECT s.sid FROM dex.source s WHERE s.source_id IN (SELECT source_id FROM dex.person UNION SELECT source_id FROM dex.person_role
   UNION SELECT source_id FROM dex.officeholder UNION SELECT source_id FROM dex.geo_plan UNION SELECT source_id FROM dex.source_set_member
   UNION SELECT source_id FROM dex.person_location);
 DELETE FROM dex.source s WHERE s.v3_origin IS NULL AND NOT EXISTS (SELECT 1 FROM used u WHERE u.sid=s.sid);
 GET DIAGNOSTICS n = ROW_COUNT;
 DELETE FROM dex.source_set_member m WHERE NOT EXISTS (SELECT 1 FROM dex.source s WHERE s.source_id='v3set:'||m.source_set);
 RETURN n; END $f$;
SELECT pg_temp.prune() AS pass1; SELECT pg_temp.prune() AS pass2;
COMMIT;
-- 5. Indexes at fillfactor 100 (read-mostly payload), then compact.
DO $$ DECLARE r record; BEGIN
 FOR r IN SELECT i.indexrelid::regclass ix FROM pg_index i JOIN pg_class c ON c.oid=i.indexrelid JOIN pg_am a ON a.oid=c.relam
   WHERE c.relnamespace='dex'::regnamespace AND a.amname='btree' AND (c.reloptions IS NULL OR NOT 'fillfactor=100'=ANY(c.reloptions)) LOOP
  EXECUTE format('ALTER INDEX %s SET (fillfactor=100)', r.ix); END LOOP; END $$;
VACUUM (FULL, ANALYZE);
