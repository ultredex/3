-- 0022_subdivision_org_source.sql
-- Dater item 17 (handoff/09-db-cleanup-queue.md): 20 subdivision orgs have
-- org.src set and no dex.org_source row. They are the Iraq, Mali and Norway
-- subdivisions (subdivision:iq-*, subdivision:ml-*, subdivision:no-*).
-- The repo names that pattern and not the 20 ids. This file does not insert
-- a dex.source row and does not delete anything.
--
-- dex.org_source is (nid, sid, ord), primary key (nid, ord), foreign keys to
-- dex.org(nid) and dex.source(sid) (migrations/greenfield/viewwork/
-- view-layer-draft-2026-11-08.sql). reports/neon-final-payload-2026-11-09.md:
-- org_source repeats org.src as ord 1. That is the row these 20 are missing.
-- dex.change is the 0005 editor ledger, the same columns 0023 writes
-- (table_name, record_id, action, before, after, source_id, citation_url, note).
-- One 'insert' row per link. before is null. after is the new ord and source_id.
--
-- What each previous rule assumed. Both required one shared value for the
-- target's org.src, the sibling's org.src, and the sibling's org_source.sid
-- at ord 1:
--   * Same country. Another subdivision of this country already has
--     org_source.ord = 1 and org_source.sid = this org.src, and that
--     sibling's org.src equals this org.src.
--   * Other country, and only when this country has no subdivision
--     org_source row yet. A subdivision of another country has
--     org_source.ord = 1 and org_source.sid = this org.src, and that other
--     org's org.src equals this org.src.
-- On production neither rule matches. Dater found all 20 targets have
-- org.src 1212, and their sibling subdivisions have org_source.sid 481.
-- 481 is not 1212, so both equalities fail and the file links 0 rows.
--
-- The row written is still the target's own src at ord 1 (sid 1212). The
-- confirmation is a same-country sibling whose org_source ord 1 sid is 481.
-- There is no cross-country fallback. A sibling in another country, even
-- one that already links sid 481, does not qualify.
-- A row is linked only when all of these hold:
--   * kind subdivision, entity_id subdivision:iq-|ml-|no- with that country
--     code in the id, org.src = 1212, and no org_source row yet;
--   * another subdivision of this same country has org_source.ord = 1 and
--     sid 481.
-- Any other src, any other confirming sid, any other country, and any other
-- kind stay unlinked. No broad match on "any sibling" or "any src".
--
-- A second run matches nothing new and writes nothing. The previous text of
-- this file can already have been applied as a no-op: that run inserted
-- nothing, so the 20 are still unlinked and this text is safe to run.
-- Do not apply to production from this file alone; apply on a local copy first.
-- 0021 is the merged parent fix and is not used here.

\set ON_ERROR_STOP 1
BEGIN;

DO $m$
DECLARE
  n int;
  n_ins int;
  n_chg int;
  n_iq int;
  n_ml int;
  n_no int;
  n_left int;
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM dex.org o
      JOIN dex.kind k ON k.kid = o.kid AND k.kind = 'subdivision'
     WHERE o.entity_id ~ '^subdivision:(iq|ml|no)-[a-z0-9]{1,3}$'
       AND o.country = substr(o.entity_id, 13, 2)
       AND NOT EXISTS (SELECT 1 FROM dex.org_source s WHERE s.nid = o.nid)
  ) THEN
    RAISE NOTICE '0022: 0 iq/ml/no subdivision orgs lack org_source; no-op';
    RETURN;
  END IF;

  CREATE TEMP TABLE _link ON COMMIT DROP AS
  SELECT o.nid, o.entity_id, o.country, o.src AS sid
    FROM dex.org o
    JOIN dex.kind k ON k.kid = o.kid AND k.kind = 'subdivision'
   WHERE o.entity_id ~ '^subdivision:(iq|ml|no)-[a-z0-9]{1,3}$'
     AND o.country = substr(o.entity_id, 13, 2)
     AND o.src = 1212
     AND NOT EXISTS (SELECT 1 FROM dex.org_source s WHERE s.nid = o.nid)
     AND EXISTS (
       SELECT 1
         FROM dex.org sib
         JOIN dex.kind sk ON sk.kid = sib.kid AND sk.kind = 'subdivision'
         JOIN dex.org_source os
           ON os.nid = sib.nid AND os.ord = 1 AND os.sid = 481
        WHERE sib.nid <> o.nid
          AND sib.country = o.country
          AND sib.entity_id ~ '^subdivision:'
     );

  IF EXISTS (
    SELECT 1
      FROM _link l
      JOIN dex.org o ON o.nid = l.nid
     WHERE o.src IS DISTINCT FROM l.sid
        OR l.sid IS DISTINCT FROM 1212
  ) THEN
    RAISE EXCEPTION '0022: refused to link a source other than org.src 1212';
  END IF;

  SELECT count(*),
         count(*) FILTER (WHERE btrim(country::text) = 'iq'),
         count(*) FILTER (WHERE btrim(country::text) = 'ml'),
         count(*) FILTER (WHERE btrim(country::text) = 'no')
    INTO n, n_iq, n_ml, n_no
    FROM _link;

  INSERT INTO dex.org_source (nid, sid, ord)
  SELECT nid, sid, 1 FROM _link;
  GET DIAGNOSTICS n_ins = ROW_COUNT;
  IF n_ins <> n THEN
    RAISE EXCEPTION '0022: expected % org_source rows, inserted %', n, n_ins;
  END IF;

  INSERT INTO dex.change (table_name, record_id, action, before, after, source_id, citation_url, note)
  SELECT 'org_source', l.entity_id, 'insert', NULL,
         jsonb_build_object('ord', 1, 'source_id', s.source_id),
         s.source_id, s.url,
         '0022: org_source ord 1 from org.src 1212, confirmed by a same-country sibling subdivision org_source sid 481'
    FROM _link l
    JOIN dex.source s ON s.sid = l.sid;
  GET DIAGNOSTICS n_chg = ROW_COUNT;
  IF n_chg <> n THEN
    RAISE EXCEPTION '0022: expected % change rows, inserted %', n, n_chg;
  END IF;

  SELECT count(*) INTO n_left
    FROM dex.org o
    JOIN dex.kind k ON k.kid = o.kid AND k.kind = 'subdivision'
   WHERE o.entity_id ~ '^subdivision:(iq|ml|no)-[a-z0-9]{1,3}$'
     AND o.country = substr(o.entity_id, 13, 2)
     AND NOT EXISTS (SELECT 1 FROM dex.org_source s WHERE s.nid = o.nid);

  RAISE NOTICE '0022: linked % subdivision orgs (iq %, ml %, no %); left % not matched by src 1212 and a same-country sibling sid 481',
    n, n_iq, n_ml, n_no, n_left;
END
$m$;

COMMIT;
