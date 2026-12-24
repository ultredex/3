-- Education icons: derive presentation from DB facts; no new organizations or guessed classifications.
-- Test on a new Neon copy branch first. This changes no org ids, kinds, images or facts.
-- College means IPEDS postsecondary institution (includes vocational/non-degree-granting).
-- school_* kinds in this database are DISTRICTS, not individual K-12 schools.
-- A view avoids duplicating data and automatically includes editor changes.
BEGIN;
DO $$ BEGIN
  IF (SELECT count(*) FROM dex.kind WHERE kind IN
      ('school_unified','school_elementary','school_secondary','institution')) <> 4 THEN
    RAISE EXCEPTION 'Expected education kinds are missing';
  END IF;
  IF to_regclass('dex.org_education') IS NOT NULL THEN
    RAISE EXCEPTION 'dex.org_education already exists; review before replacing';
  END IF;
END $$;
CREATE VIEW dex.org_education AS
SELECT o.nid, o.entity_id, k.kind,
       CASE WHEN k.kind IN ('school_unified','school_elementary','school_secondary') THEN 'district'
            ELSE 'college' END::text AS icon_key,
       s.source_id,
       CASE WHEN k.kind IN ('school_unified','school_elementary','school_secondary')
            THEN 'dex.kind: ' || k.kind || ' (school district)'
            ELSE 'IPEDS identifier already stored in dex.org_ident or dex.org.entity_id' END::text AS evidence
  FROM dex.org o
  JOIN dex.kind k USING (kid)
  JOIN dex.source s ON s.sid=o.src
 WHERE k.kind IN ('school_unified','school_elementary','school_secondary')
    OR o.entity_id LIKE 'ipeds:%'
    OR EXISTS (SELECT 1 FROM dex.org_ident i JOIN dex.id_scheme ids USING (sch)
                WHERE i.nid=o.nid AND ids.scheme='ipeds');
COMMENT ON VIEW dex.org_education IS
  'Education icon classification derived only from existing kind/IPEDS identifiers; school_* are districts. No individual K-12 school feed is loaded.';
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM dex.org o JOIN dex.kind k USING(kid)
              WHERE (k.kind IN ('school_unified','school_elementary','school_secondary') OR o.entity_id LIKE 'ipeds:%')
                AND NOT EXISTS (SELECT 1 FROM dex.org_education e WHERE e.nid=o.nid)) THEN
    RAISE EXCEPTION 'Education icon coverage check failed';
  END IF;
END $$;
COMMIT;
