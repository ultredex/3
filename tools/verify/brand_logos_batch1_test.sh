#!/bin/bash
# Local-only check for migrations/0023_brand_logos_batch1.sql.
# Throwaway databases on a local Postgres. Schema: tools/verify/local_schema.sql (shared, trimmed).
# Rows below are synthetic, a handful per case, not a copy of production. Never reads DATABASE_URL
# and never connects out. Override the client with PSQL="psql -h /tmp -p 5436 -U box -v ON_ERROR_STOP=1 -X".
set -euo pipefail
unset PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE DATABASE_URL NEON_DATABASE_URL || true
cd "$(dirname "$0")/../.."
read -r -a PSQL <<< "${PSQL:-sudo -u postgres psql -h /var/run/postgresql -p 5432 -v ON_ERROR_STOP=1 -X}"
DB=brand_logos_batch1_test
M=migrations/0023_brand_logos_batch1.sql
q() { "${PSQL[@]}" -d "$1" -Atc "$2"; }
run() { local out; out=$("${PSQL[@]}" -d "$1" -f "$M" 2>&1) || { echo "$out"; return 1; }; printf '%s\n' "$out"; LAST=$out; }
fresh() {
  "${PSQL[@]}" -d postgres -qc "DROP DATABASE IF EXISTS $DB;" -c "CREATE DATABASE $DB;"
  "${PSQL[@]}" -d "$DB" -q -f tools/verify/local_schema.sql
  # Synthetic rows only. Nine targets have no thumb. Four held brands stay empty.
  # Three already-done brands export an existing thumb. Image 12757 is the thumb
  # the skip case points Safeway at. New image ids start above 13662.
  "${PSQL[@]}" -d "$DB" -q -o /dev/null <<'SQL'
BEGIN;
INSERT INTO dex.license (license_id, name) VALUES ('pd', 'pd');
INSERT INTO dex.kind (kind, family, label) VALUES ('brand', 'company', 'Brand');
INSERT INTO dex.source (source_id, title) VALUES ('fixture-src', 'Synthetic fixture source');
INSERT INTO dex.org (entity_id, name, country, wikidata_q, kid, src) VALUES
  ('wikidata:Q41171672', 'Aldi Süd', 'us', 41171672, 1, 1),
  ('wikidata:Q672170', 'Publix', 'us', 672170, 1, 1),
  ('wikidata:Q1508234', 'Safeway', 'us', 1508234, 1, 1),
  ('wikidata:Q1809448', 'Whole Foods Market', 'us', 1809448, 1, 1),
  ('wikidata:Q3658429', 'Stop & Shop', 'us', 3658429, 1, 1),
  ('wikidata:Q7501097', 'ShopRite', 'us', 7501097, 1, 1),
  ('wikidata:Q1264366', 'Winn-Dixie', 'us', 1264366, 1, 1),
  ('wikidata:Q1639719', 'Hy-Vee', 'us', 1639719, 1, 1),
  ('wikidata:Q1917753', 'Meijer', 'us', 1917753, 1, 1),
  ('wikidata:Q5936320', 'Wawa', 'us', 5936320, 1, 1),
  ('wikidata:Q113152195', 'Quality Inn', 'us', 113152195, 1, 1),
  ('wikidata:Q113152349', 'Comfort Inn', 'us', 113152349, 1, 1),
  ('wikidata:Q2504643', 'DoubleTree by Hilton', 'us', 2504643, 1, 1),
  ('wikidata:Q5430314', 'Fairfield by Marriott', 'us', 5430314, 1, 1),
  ('wikidata:Q7315394', 'Residence Inn by Marriott', 'us', 7315394, 1, 1),
  ('wikidata:Q3918608', 'Marriott Hotels & Resorts', 'us', 3918608, 1, 1),
  ('wikidata:Q1', 'Fixture thumb', 'us', 1, 1, 1);
INSERT INTO dex.image (image_id, nid, role, file, license_id, attribution, source_url, public, is_trademark)
OVERRIDING SYSTEM VALUE
SELECT v.image_id, o.nid, 'logo'::dex.image_role, v.file, 'pd', v.attribution, v.source_url, true, true
  FROM (VALUES
    (12760, 'wikidata:Q3918608', 'Marriott hotels logo14.svg', 'Grey NY Studio', 'https://commons.wikimedia.org/wiki/File:Marriott_hotels_logo14.svg'),
    (12766, 'wikidata:Q5430314', 'Fairfield by Marriott logo.png', 'Marriott International', 'https://commons.wikimedia.org/wiki/File:Fairfield_by_Marriott_logo.png'),
    (12771, 'wikidata:Q7315394', 'Residence Inn logo.svg', 'Unknown author', 'https://commons.wikimedia.org/wiki/File:Residence_Inn_logo.svg'),
    (12757, 'wikidata:Q1', 'existing-thumb.svg', 'Fixture', 'https://commons.wikimedia.org/wiki/File:Existing_thumb.svg')
  ) AS v(image_id, entity_id, file, attribution, source_url)
  JOIN dex.org o ON o.entity_id = v.entity_id;
UPDATE dex.org o SET thumb_image_id = v.image_id
  FROM (VALUES
    ('wikidata:Q3918608', 12760),
    ('wikidata:Q5430314', 12766),
    ('wikidata:Q7315394', 12771),
    ('wikidata:Q1', 12757)
  ) AS v(entity_id, image_id)
 WHERE o.entity_id = v.entity_id;
SELECT setval(pg_get_serial_sequence('dex.image', 'image_id'), 13662, true);
COMMIT;
SQL
}
# the exporter's thumb join (app/tools/export_snapshot.py): image_x, public, not fair-use, https url
EXPORT="select o.entity_id, i.url_full thumb_url, i.license_id, i.attribution, i.source_url
  from dex.org_x o left join dex.image_x i on i.image_id=o.thumb_image_id and i.public and coalesce(i.license_id,'')<>'fair-use' and i.url_full ~ '^https://'"
TARGETS="'wikidata:Q41171672','wikidata:Q672170','wikidata:Q1508234','wikidata:Q1809448','wikidata:Q3658429','wikidata:Q7501097','wikidata:Q1264366','wikidata:Q1639719','wikidata:Q1917753'"
HELD="'wikidata:Q5936320','wikidata:Q113152195','wikidata:Q113152349','wikidata:Q2504643'"
ALREADY="'wikidata:Q5430314','wikidata:Q7315394','wikidata:Q3918608'"

echo '-- fresh local schema + synthetic fixtures'
fresh
BEFORE_THUMBS=$(q "$DB" "select count(*) from dex.org_x where thumb_image_id is not null")
BEFORE_NO=$(q "$DB" "select count(*) from dex.org_x where entity_id in ($TARGETS) and thumb_image_id is null")
BEFORE_IMG=$(q "$DB" "select count(*) from dex.image")
echo "before: thumbs=$BEFORE_THUMBS targets_without_thumb=$BEFORE_NO images=$BEFORE_IMG"
test "$BEFORE_NO" = "9"
OTHER_BEFORE=$(q "$DB" "select md5(string_agg(o::text, '|' order by nid)) from dex.org o where entity_id not in ($TARGETS)")

echo '-- apply'
run "$DB"
echo "$LAST" | grep -q '0023: 9 brands got a logo thumb, 9 images inserted, 18 change rows'
AFTER_THUMBS=$(q "$DB" "select count(*) from dex.org_x where thumb_image_id is not null")
echo "after: thumbs=$AFTER_THUMBS images=$(q "$DB" "select count(*) from dex.image")"
test "$AFTER_THUMBS" = "$((BEFORE_THUMBS + 9))"
test "$(q "$DB" "select count(*) from dex.image")" = "$((BEFORE_IMG + 9))"
test "$(q "$DB" "select count(*) from dex.org_x where entity_id in ($TARGETS) and thumb_image_id is null")" = "0"
test "$(q "$DB" "select md5(string_agg(o::text, '|' order by nid)) from dex.org o where entity_id not in ($TARGETS)")" = "$OTHER_BEFORE"
test "$(q "$DB" "select count(*) from dex.image where image_id > 13662 and role='logo' and url is null and public and is_trademark and license_id='pd' and retrieved_at='2026-11-27' and source_url like 'https://commons.wikimedia.org/wiki/File:%'")" = "9"
test "$(q "$DB" "select count(*) from dex.change where table_name='image' and action='insert' and source_id='wikimedia-commons-brand-logos-2026-11-27'")" = "9"
test "$(q "$DB" "select count(*) from dex.change where table_name='org' and action='update' and source_id='wikimedia-commons-brand-logos-2026-11-27'")" = "9"
test "$(q "$DB" "select count(*) from dex.change c join dex.org o on o.entity_id=c.record_id where c.table_name='org' and (c.after->>'thumb_image_id')::int=o.thumb_image_id")" = "9"
test "$(q "$DB" "select count(*) from dex.source where source_id='wikimedia-commons-brand-logos-2026-11-27'")" = "1"

echo '-- exporter thumb join: the 9 new thumbs export, the 3 already-done brands still export, the 4 held brands stay empty'
test "$(q "$DB" "select count(*) from ($EXPORT) e where entity_id in ($TARGETS) and thumb_url ~ '^https://commons.wikimedia.org/wiki/Special:FilePath/[^ ]+\$' and license_id='pd' and attribution is not null and source_url is not null")" = "9"
test "$(q "$DB" "select count(*) from ($EXPORT) e where entity_id in ($ALREADY) and thumb_url is not null")" = "3"
test "$(q "$DB" "select count(*) from ($EXPORT) e where entity_id in ($HELD) and thumb_url is not null")" = "0"
q "$DB" "select entity_id||' '||thumb_url from ($EXPORT) e where entity_id in ($TARGETS) order by entity_id"
# snapshot bytes added: the listing row's th plus the profile's thumb object, as export_snapshot.py builds them
SIZE=$(q "$DB" "select coalesce(sum(length(convert_to(to_json(th)::text,'UTF8')) + length(convert_to(json_build_object('url',thumb_url,'license',license_id,'attribution',attribution,'source_url',source_url)::text,'UTF8'))),0)
  from (select thumb_url, license_id, attribution, source_url, thumb_url th from ($EXPORT) e where entity_id in ($TARGETS)) s")
echo "snapshot growth (th + profile thumb json, 9 brands, before shard compression) = $SIZE bytes"

echo '-- rerun is a no-op'
run "$DB"
echo "$LAST" | grep -q '0023: 0 brands left without a logo; no-op'
test "$(q "$DB" "select count(*) from dex.image")" = "$((BEFORE_IMG + 9))"
test "$(q "$DB" "select count(*) from dex.change")" = "18"

echo '-- brand that already has a thumb is left alone'
fresh
q "$DB" "update dex.org set thumb_image_id=12757 where entity_id='wikidata:Q1508234'" >/dev/null
run "$DB"
echo "$LAST" | grep -q '0023: 8 brands got a logo thumb, 8 images inserted'
test "$(q "$DB" "select thumb_image_id from dex.org where entity_id='wikidata:Q1508234'")" = "12757"
test "$(q "$DB" "select count(*) from dex.image where file='Safeway logo.svg'")" = "0"

echo '-- wrong database (none of the brands exist) fails closed and writes nothing'
fresh
"${PSQL[@]}" -d "$DB" -qc "update dex.org set entity_id='wikidata:Q0'||nid, wikidata_q=null where entity_id in ($TARGETS)"
if "${PSQL[@]}" -d "$DB" -f "$M" >/dev/null 2>&1; then echo 'FAIL: migration ran on a database without the brands'; exit 1; fi
test "$(q "$DB" "select count(*) from dex.change")" = "0"
test "$(q "$DB" "select count(*) from dex.source where source_id='wikimedia-commons-brand-logos-2026-11-27'")" = "0"

echo "ok 0023 targets=9 held=4 already=3 thumbs_before=$BEFORE_THUMBS thumbs_after=$AFTER_THUMBS rerun=no-op size_bytes=$SIZE"
"${PSQL[@]}" -d postgres -qc "DROP DATABASE $DB;"
