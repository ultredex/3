-- Read-only census of brands that have map locations and neither a logo nor a thumb.
-- Replaces data/brand-logos/logoless-brands-20261127.csv (329 brands on 2026-11-27).
-- One SELECT. It does not insert, update, or delete.
--
-- A row is a dex.org of kind brand whose n_points is at least 1 (the location
-- count on dex.org, kept in step with dex.org_location by tools/refresh_profile_map.sql),
-- whose thumb_image_id is null, and which has no dex.image row with role logo.
--
-- Columns follow that CSV. store_points(n_points>=2) is "yes" when n_points >= 2
-- and "no (1 point)" when there is a single point. Rank is n_points descending,
-- then entity_id. The CSV also had wikidata_P154 (logo) and wikidata_P8972
-- (small logo), from a one-time Wikidata read. Those values are not in dex,
-- so this query does not return them.
--
-- How to run: data/brand-logos/README.md.

SELECT row_number() OVER (ORDER BY o.n_points DESC, o.entity_id) AS rank,
       o.entity_id,
       o.name,
       o.country,
       o.n_points,
       CASE WHEN o.n_points >= 2 THEN 'yes' ELSE 'no (1 point)' END AS "store_points(n_points>=2)",
       o.website
  FROM dex.org_x o
 WHERE o.kind = 'brand'
   AND o.n_points > 0
   AND o.thumb_image_id IS NULL
   AND NOT EXISTS (
         SELECT 1 FROM dex.image i
          WHERE i.nid = o.nid AND i.role = 'logo')
 ORDER BY rank;
