#!/bin/bash
# Local-only check for migrations/0025_brand_logos_batch3.sql, with 0023 and 0024 applied first
# (and 0025 alone, and 0025 before 0024 and 0023).
# Schema: the same shared file as the batch-1 and batch-2 verifiers, tools/verify/local_schema.sql.
# Fixtures: tools/verify/brand_logos_fixtures.sql (shared with the batch-2 verifier), minimal synthetic
# rows, not a copy of production. Never reads DATABASE_URL and never connects out.
# Override the client with PSQL="psql -h /tmp -p 5436 -U box -v ON_ERROR_STOP=1 -X".
set -euo pipefail
unset PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE DATABASE_URL NEON_DATABASE_URL || true
cd "$(dirname "$0")/../.."
read -r -a PSQL <<< "${PSQL:-sudo -u postgres psql -h /var/run/postgresql -p 5432 -v ON_ERROR_STOP=1 -X}"
DB=brand_logos_batch3_test
M1=migrations/0023_brand_logos_batch1.sql
M2=migrations/0024_brand_logos_batch2.sql
M3=migrations/0025_brand_logos_batch3.sql
SRC=wikimedia-commons-brand-logos-2026-11-27
q() { "${PSQL[@]}" -d "$1" -Atc "$2"; }
run() { local out; out=$("${PSQL[@]}" -d "$1" -f "$2" 2>&1) || { echo "$out"; return 1; }; printf '%s\n' "$out"; LAST=$out; }
fresh() {
  "${PSQL[@]}" -d postgres -qc "DROP DATABASE IF EXISTS $DB;" -c "CREATE DATABASE $DB;"
  "${PSQL[@]}" -d "$DB" -q -f tools/verify/local_schema.sql
  "${PSQL[@]}" -d "$DB" -q -o /dev/null -f tools/verify/brand_logos_fixtures.sql
}
EXPORT="select o.entity_id, i.url_full thumb_url, i.license_id, i.attribution, i.source_url
  from dex.org_x o left join dex.image_x i on i.image_id=o.thumb_image_id and i.public and coalesce(i.license_id,'')<>'fair-use' and i.url_full ~ '^https://'"
B1="'wikidata:Q41171672','wikidata:Q672170','wikidata:Q1508234','wikidata:Q1809448','wikidata:Q3658429','wikidata:Q7501097','wikidata:Q1264366','wikidata:Q1639719','wikidata:Q1917753'"
B2="'wikidata:Q37158','wikidata:Q38076','wikidata:Q2746220','wikidata:Q3929820','wikidata:Q5558336'"
T3="'wikidata:Q5465282','wikidata:Q19868045','wikidata:Q19903424','wikidata:Q85846030','wikidata:Q3239392','wikidata:Q5416522'"
HELD="'wikidata:Q113152464','wikidata:Q782200','wikidata:Q123028492','wikidata:Q7265425'"
ALREADY="'wikidata:Q5430314'"
FILES="('Food4Less logo.svg','Family fare 2022.jpg','Lunds & Byerlys logo.svg','Graduate Hotels logo.svg','WaldorfLogo.svg','Even-tm-endorsed-logo-evergreen-rgb-en.png')"

echo '-- synthetic fixtures; apply 0023, then 0024, then 0025'
fresh
test "$(q "$DB" "select count(*) from dex.org_x where entity_id in ($T3) and thumb_image_id is null")" = "6"
test "$(q "$DB" "select count(*) from dex.org_x where thumb_image_id is not null")" = "1"
run "$DB" "$M1"
echo "$LAST" | grep -q '0023: 9 brands got a logo thumb, 9 images inserted, 18 change rows'
run "$DB" "$M2"
echo "$LAST" | grep -q '0024: 5 brands got a logo thumb, 5 images inserted, 10 change rows'
AFTER2_THUMBS=$(q "$DB" "select count(*) from dex.org_x where thumb_image_id is not null")
AFTER2_IMG=$(q "$DB" "select count(*) from dex.image")
AFTER2_CHG=$(q "$DB" "select count(*) from dex.change")
echo "after 0023+0024: thumbs=$AFTER2_THUMBS images=$AFTER2_IMG change=$AFTER2_CHG"
test "$AFTER2_THUMBS" = "15"
test "$AFTER2_IMG" = "15"
test "$AFTER2_CHG" = "28"
OTHER_BEFORE=$(q "$DB" "select md5(string_agg(o::text, '|' order by nid)) from dex.org o where entity_id not in ($T3)")
run "$DB" "$M3"
echo "$LAST" | grep -q '0025: 6 brands got a logo thumb, 6 images inserted, 12 change rows'
AFTER_THUMBS=$(q "$DB" "select count(*) from dex.org_x where thumb_image_id is not null")
echo "after 0025: thumbs=$AFTER_THUMBS images=$(q "$DB" "select count(*) from dex.image") change=$(q "$DB" "select count(*) from dex.change")"
test "$AFTER_THUMBS" = "21"
test "$(q "$DB" "select count(*) from dex.image")" = "21"
test "$(q "$DB" "select count(*) from dex.change")" = "40"
test "$(q "$DB" "select count(*) from dex.org_x where entity_id in ($T3) and thumb_image_id is null")" = "0"
test "$(q "$DB" "select md5(string_agg(o::text, '|' order by nid)) from dex.org o where entity_id not in ($T3)")" = "$OTHER_BEFORE"
test "$(q "$DB" "select count(*) from dex.image where file in $FILES and role='logo' and url is null and public and is_trademark and license_id='pd' and retrieved_at='2026-11-28' and source_url like 'https://commons.wikimedia.org/wiki/File:%'")" = "6"
test "$(q "$DB" "select count(*) from dex.image where file in ('Waldorf-Astoria-Logo.svg','Martin''s logo.svg','QFC Logo.png')")" = "0"
test "$(q "$DB" "select count(*) from dex.org_x where entity_id in ($HELD) and thumb_image_id is not null")" = "0"
test "$(q "$DB" "select count(*) from dex.change where table_name='image' and action='insert' and note like 'Brand logo batch 3%'")" = "6"
test "$(q "$DB" "select count(*) from dex.change where table_name='org' and action='update' and note like 'Brand logo batch 3%'")" = "6"
test "$(q "$DB" "select count(*) from dex.change c join dex.org o on o.entity_id=c.record_id where c.table_name='org' and c.note like 'Brand logo batch 3%' and (c.after->>'thumb_image_id')::int=o.thumb_image_id")" = "6"
test "$(q "$DB" "select count(*) from dex.source where source_id='$SRC'")" = "1"
test "$(q "$DB" "select count(*) from dex.org_x where entity_id in ($B1) and thumb_image_id is not null")" = "9"
test "$(q "$DB" "select count(*) from dex.org_x where entity_id in ($B2) and thumb_image_id is not null")" = "5"

echo '-- exporter thumb join: the 6 new thumbs and prior batches export, the already-thumbed org still exports, held stay empty'
test "$(q "$DB" "select count(*) from ($EXPORT) e where entity_id in ($T3) and thumb_url ~ '^https://commons.wikimedia.org/wiki/Special:FilePath/[^ ]+\$' and license_id='pd' and attribution is not null and source_url is not null")" = "6"
test "$(q "$DB" "select count(*) from ($EXPORT) e where entity_id in ($B1) and thumb_url is not null")" = "9"
test "$(q "$DB" "select count(*) from ($EXPORT) e where entity_id in ($B2) and thumb_url is not null")" = "5"
test "$(q "$DB" "select count(*) from ($EXPORT) e where entity_id in ($ALREADY) and thumb_url is not null")" = "1"
test "$(q "$DB" "select count(*) from ($EXPORT) e where entity_id in ($HELD) and thumb_url is not null")" = "0"
q "$DB" "select entity_id||' '||thumb_url from ($EXPORT) e where entity_id in ($T3) order by entity_id"
SIZE=$(q "$DB" "select coalesce(sum(length(convert_to(to_json(th)::text,'UTF8')) + length(convert_to(json_build_object('url',thumb_url,'license',license_id,'attribution',attribution,'source_url',source_url)::text,'UTF8'))),0)
  from (select thumb_url, license_id, attribution, source_url, thumb_url th from ($EXPORT) e where entity_id in ($T3)) s")
echo "snapshot growth (th + profile thumb json, 6 brands, before shard compression) = $SIZE bytes"

echo '-- rerun of 0025 (and of 0024 and 0023) is a no-op'
run "$DB" "$M3"
echo "$LAST" | grep -q '0025: 0 brands left without a logo; no-op'
run "$DB" "$M2"
echo "$LAST" | grep -q '0024: 0 brands left without a logo; no-op'
run "$DB" "$M1"
echo "$LAST" | grep -q '0023: 0 brands left without a logo; no-op'
test "$(q "$DB" "select count(*) from dex.image")" = "21"
test "$(q "$DB" "select count(*) from dex.change")" = "40"

echo '-- 0025 alone on a database without 0023/0024 works, and 0024 then 0023 after it still works; one shared source row'
fresh
run "$DB" "$M3"
echo "$LAST" | grep -q '0025: 6 brands got a logo thumb, 6 images inserted, 12 change rows'
test "$(q "$DB" "select count(*) from dex.source where source_id='$SRC'")" = "1"
test "$(q "$DB" "select count(*) from dex.image")" = "7"
test "$(q "$DB" "select count(*) from dex.change")" = "12"
run "$DB" "$M2"
echo "$LAST" | grep -q '0024: 5 brands got a logo thumb, 5 images inserted, 10 change rows'
run "$DB" "$M1"
echo "$LAST" | grep -q '0023: 9 brands got a logo thumb, 9 images inserted, 18 change rows'
test "$(q "$DB" "select count(*) from dex.image")" = "21"
test "$(q "$DB" "select count(*) from dex.change")" = "40"
test "$(q "$DB" "select count(*) from dex.source where source_id='$SRC'")" = "1"

echo '-- brand that already has a thumb is left alone'
fresh
run "$DB" "$M1" >/dev/null
run "$DB" "$M2" >/dev/null
q "$DB" "with ins as (
    insert into dex.image (nid, role, url, file, license_id, public, is_trademark, source_url, retrieved_at)
    select nid, 'logo', null, 'Pre-existing Food4Less logo.svg', 'pd', true, true, 'https://example.invalid/pre', date '2026-01-01'
      from dex.org where entity_id='wikidata:Q5465282'
    returning image_id)
  update dex.org o set thumb_image_id=ins.image_id from ins where o.entity_id='wikidata:Q5465282'" >/dev/null
F4L_IMG=$(q "$DB" "select thumb_image_id from dex.org where entity_id='wikidata:Q5465282'")
run "$DB" "$M3"
echo "$LAST" | grep -q '0025: 5 brands got a logo thumb, 5 images inserted'
test "$(q "$DB" "select thumb_image_id from dex.org where entity_id='wikidata:Q5465282'")" = "$F4L_IMG"
test "$(q "$DB" "select count(*) from dex.image where file='Food4Less logo.svg'")" = "0"

echo '-- wrong database (none of the brands exist) fails closed and writes nothing'
fresh
"${PSQL[@]}" -d "$DB" -qc "update dex.org set entity_id='wikidata:Q0'||nid, wikidata_q=null where entity_id in ($T3)"
if "${PSQL[@]}" -d "$DB" -f "$M3" >/dev/null 2>&1; then echo 'FAIL: migration ran on a database without the brands'; exit 1; fi
test "$(q "$DB" "select count(*) from dex.change")" = "0"
test "$(q "$DB" "select count(*) from dex.source where source_id='$SRC'")" = "0"

echo "ok 0025 targets=6 held=27(+prior) thumbs_after_0023_0024=$AFTER2_THUMBS thumbs_after_0025=$AFTER_THUMBS rerun=no-op alone=ok reverse_order=ok size_bytes=$SIZE"
"${PSQL[@]}" -d postgres -qc "DROP DATABASE $DB;"
