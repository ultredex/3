#!/bin/bash
# Shared local-only check for the brand-logo migrations, used here for
# migrations/0026_brand_logos_batch4.sql (with 0023, 0024 and 0025 applied first,
# and 0026 alone, and 0026 before 0025, 0024 and 0023) and migrations/0029_brand_logos_fair_use.sql
# (the fair-use policy batch) and migrations/0030_brand_logos_fair_use_choice.sql (the five Choice brands); their blocks are at the end. 0029 needs migrations/0028_fair_use_logo_public.sql: the schema in
# tools/verify/local_schema.sql is production's pre-0028 schema (image_check1 strict, dex_api.v1_image), the 0029 block
# checks that 0029 refuses on it and writes nothing, then applies 0028 itself and checks that 0029 loads.
# Schema: the same shared file as the earlier brand-logo verifiers, tools/verify/local_schema.sql.
# Fixtures: tools/verify/brand_logos_fixtures.sql, minimal synthetic rows, not a copy of production.
# Never reads DATABASE_URL and never connects out.
# Override the client with PSQL="psql -h /tmp -p 5436 -U box -v ON_ERROR_STOP=1 -X".
#
# This is the shared harness for batch 4, instead of a fourth near-copy of
# brand_logos_batch3_test.sh. The batch-1, batch-2 and batch-3 verifiers stay as
# they are on main so this change does not rewrite passing tests. A later batch
# can extend the T4 / HELD / FILES variables and the 0026 assertions below.
set -euo pipefail
unset PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE DATABASE_URL NEON_DATABASE_URL || true
cd "$(dirname "$0")/../.."
read -r -a PSQL <<< "${PSQL:-sudo -u postgres psql -h /var/run/postgresql -p 5432 -v ON_ERROR_STOP=1 -X}"
DB=brand_logos_test
M1=migrations/0023_brand_logos_batch1.sql
M2=migrations/0024_brand_logos_batch2.sql
M3=migrations/0025_brand_logos_batch3.sql
M4=migrations/0026_brand_logos_batch4.sql
M5=migrations/0029_brand_logos_fair_use.sql
M28=migrations/0028_fair_use_logo_public.sql
M6=migrations/0030_brand_logos_fair_use_choice.sql
SRC=wikimedia-commons-brand-logos-2026-11-27
SRC5=official-brand-logos-fair-use-2026-12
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
B3="'wikidata:Q5465282','wikidata:Q19868045','wikidata:Q19903424','wikidata:Q85846030','wikidata:Q3239392','wikidata:Q5416522'"
T4="'wikidata:Q16829921','wikidata:Q16997963','wikidata:Q7124263','wikidata:Q3560641','wikidata:Q5087766','wikidata:Q3410420','wikidata:Q5559900','wikidata:Q2305438','wikidata:Q7939291','wikidata:Q2052550'"
HELD="'wikidata:Q28975931','wikidata:Q1885099','wikidata:Q7520717','wikidata:Q9089355','wikidata:Q1666806','wikidata:Q105319885'"
ALREADY="'wikidata:Q5430314'"
FILES="('Comcast Business.png','Juno Online Services logo.svg','Page Plus Cellular logo.png','Virgin Plus logo.svg','Chatr Mobile logo.svg','Public-mobile-logo.png','Giffgaff logo.svg','Telkom Indonesia logo.png','One NZ wordmark.svg','Park Plaza logo.svg')"
REJECTED="('Comcast Business.svg','Giffgaff 2026.svg','Time Warner Cable Spectrum.png','Simple Mobile logo.png','TracFone logo (2018).svg','Route Mobile Limited Logo.png','Sky México 2016.svg','Logo T-Mobile Austria.svg')"

echo '-- synthetic fixtures; apply 0023, 0024, 0025, then 0026'
fresh
test "$(q "$DB" "select count(*) from dex.org_x where entity_id in ($T4) and thumb_image_id is null")" = "10"
test "$(q "$DB" "select count(*) from dex.org_x where thumb_image_id is not null")" = "1"
run "$DB" "$M1"
echo "$LAST" | grep -q '0023: 9 brands got a logo thumb, 9 images inserted, 18 change rows'
run "$DB" "$M2"
echo "$LAST" | grep -q '0024: 5 brands got a logo thumb, 5 images inserted, 10 change rows'
run "$DB" "$M3"
echo "$LAST" | grep -q '0025: 6 brands got a logo thumb, 6 images inserted, 12 change rows'
AFTER3_THUMBS=$(q "$DB" "select count(*) from dex.org_x where thumb_image_id is not null")
AFTER3_IMG=$(q "$DB" "select count(*) from dex.image")
AFTER3_CHG=$(q "$DB" "select count(*) from dex.change")
echo "after 0023-0025: thumbs=$AFTER3_THUMBS images=$AFTER3_IMG change=$AFTER3_CHG"
test "$AFTER3_THUMBS" = "21"
test "$AFTER3_IMG" = "21"
test "$AFTER3_CHG" = "40"
OTHER_BEFORE=$(q "$DB" "select md5(string_agg(o::text, '|' order by nid)) from dex.org o where entity_id not in ($T4)")
run "$DB" "$M4"
echo "$LAST" | grep -q '0026: 10 brands got a logo thumb, 10 images inserted, 20 change rows'
AFTER_THUMBS=$(q "$DB" "select count(*) from dex.org_x where thumb_image_id is not null")
echo "after 0026: thumbs=$AFTER_THUMBS images=$(q "$DB" "select count(*) from dex.image") change=$(q "$DB" "select count(*) from dex.change")"
test "$AFTER_THUMBS" = "31"
test "$(q "$DB" "select count(*) from dex.image")" = "31"
test "$(q "$DB" "select count(*) from dex.change")" = "60"
test "$(q "$DB" "select count(*) from dex.org_x where entity_id in ($T4) and thumb_image_id is null")" = "0"
test "$(q "$DB" "select md5(string_agg(o::text, '|' order by nid)) from dex.org o where entity_id not in ($T4)")" = "$OTHER_BEFORE"
test "$(q "$DB" "select count(*) from dex.image where file in $FILES and role='logo' and url is null and public and is_trademark and license_id='pd' and retrieved_at='2026-11-28' and source_url like 'https://commons.wikimedia.org/wiki/File:%'")" = "10"
test "$(q "$DB" "select count(*) from dex.image where file in $REJECTED")" = "0"
test "$(q "$DB" "select count(*) from dex.org_x where entity_id in ($HELD) and thumb_image_id is not null")" = "0"
test "$(q "$DB" "select count(*) from dex.change where table_name='image' and action='insert' and note like 'Brand logo batch 4%'")" = "10"
test "$(q "$DB" "select count(*) from dex.change where table_name='org' and action='update' and note like 'Brand logo batch 4%'")" = "10"
test "$(q "$DB" "select count(*) from dex.change c join dex.org o on o.entity_id=c.record_id where c.table_name='org' and c.note like 'Brand logo batch 4%' and (c.after->>'thumb_image_id')::int=o.thumb_image_id")" = "10"
test "$(q "$DB" "select count(*) from dex.source where source_id='$SRC'")" = "1"
test "$(q "$DB" "select count(*) from dex.org_x where entity_id in ($B1) and thumb_image_id is not null")" = "9"
test "$(q "$DB" "select count(*) from dex.org_x where entity_id in ($B2) and thumb_image_id is not null")" = "5"
test "$(q "$DB" "select count(*) from dex.org_x where entity_id in ($B3) and thumb_image_id is not null")" = "6"

echo '-- exporter thumb join: the 10 new thumbs and prior batches export, the already-thumbed org still exports, held stay empty'
test "$(q "$DB" "select count(*) from ($EXPORT) e where entity_id in ($T4) and thumb_url ~ '^https://commons.wikimedia.org/wiki/Special:FilePath/[^ ]+\$' and license_id='pd' and attribution is not null and source_url is not null")" = "10"
test "$(q "$DB" "select count(*) from ($EXPORT) e where entity_id in ($B1) and thumb_url is not null")" = "9"
test "$(q "$DB" "select count(*) from ($EXPORT) e where entity_id in ($B2) and thumb_url is not null")" = "5"
test "$(q "$DB" "select count(*) from ($EXPORT) e where entity_id in ($B3) and thumb_url is not null")" = "6"
test "$(q "$DB" "select count(*) from ($EXPORT) e where entity_id in ($ALREADY) and thumb_url is not null")" = "1"
test "$(q "$DB" "select count(*) from ($EXPORT) e where entity_id in ($HELD) and thumb_url is not null")" = "0"
q "$DB" "select entity_id||' '||thumb_url from ($EXPORT) e where entity_id in ($T4) order by entity_id"
SIZE=$(q "$DB" "select coalesce(sum(length(convert_to(to_json(th)::text,'UTF8')) + length(convert_to(json_build_object('url',thumb_url,'license',license_id,'attribution',attribution,'source_url',source_url)::text,'UTF8'))),0)
  from (select thumb_url, license_id, attribution, source_url, thumb_url th from ($EXPORT) e where entity_id in ($T4)) s")
echo "snapshot growth (th + profile thumb json, 10 brands, before shard compression) = $SIZE bytes"

echo '-- rerun of 0026 (and of 0025, 0024 and 0023) is a no-op'
run "$DB" "$M4"
echo "$LAST" | grep -q '0026: 0 brands left without a logo; no-op'
run "$DB" "$M3"
echo "$LAST" | grep -q '0025: 0 brands left without a logo; no-op'
run "$DB" "$M2"
echo "$LAST" | grep -q '0024: 0 brands left without a logo; no-op'
run "$DB" "$M1"
echo "$LAST" | grep -q '0023: 0 brands left without a logo; no-op'
test "$(q "$DB" "select count(*) from dex.image")" = "31"
test "$(q "$DB" "select count(*) from dex.change")" = "60"

echo '-- 0026 alone on a database without 0023 to 0025 works, and 0025, 0024, 0023 after it still work; one shared source row'
fresh
run "$DB" "$M4"
echo "$LAST" | grep -q '0026: 10 brands got a logo thumb, 10 images inserted, 20 change rows'
test "$(q "$DB" "select count(*) from dex.source where source_id='$SRC'")" = "1"
test "$(q "$DB" "select count(*) from dex.image")" = "11"
test "$(q "$DB" "select count(*) from dex.change")" = "20"
run "$DB" "$M3"
echo "$LAST" | grep -q '0025: 6 brands got a logo thumb, 6 images inserted, 12 change rows'
run "$DB" "$M2"
echo "$LAST" | grep -q '0024: 5 brands got a logo thumb, 5 images inserted, 10 change rows'
run "$DB" "$M1"
echo "$LAST" | grep -q '0023: 9 brands got a logo thumb, 9 images inserted, 18 change rows'
test "$(q "$DB" "select count(*) from dex.image")" = "31"
test "$(q "$DB" "select count(*) from dex.change")" = "60"
test "$(q "$DB" "select count(*) from dex.source where source_id='$SRC'")" = "1"

echo '-- brand that already has a thumb is left alone'
fresh
q "$DB" "with ins as (
    insert into dex.image (nid, role, url, file, license_id, public, is_trademark, source_url, retrieved_at)
    select nid, 'logo', null, 'Pre-existing Comcast Business logo.svg', 'pd', true, true, 'https://example.invalid/pre', date '2026-01-01'
      from dex.org where entity_id='wikidata:Q16829921'
    returning image_id)
  update dex.org o set thumb_image_id=ins.image_id from ins where o.entity_id='wikidata:Q16829921'" >/dev/null
CB_IMG=$(q "$DB" "select thumb_image_id from dex.org where entity_id='wikidata:Q16829921'")
run "$DB" "$M4"
echo "$LAST" | grep -q '0026: 9 brands got a logo thumb, 9 images inserted'
test "$(q "$DB" "select thumb_image_id from dex.org where entity_id='wikidata:Q16829921'")" = "$CB_IMG"
test "$(q "$DB" "select count(*) from dex.image where file='Comcast Business.png'")" = "0"

echo '-- wrong database (none of the brands exist) fails closed and writes nothing'
fresh
"${PSQL[@]}" -d "$DB" -qc "update dex.org set entity_id='wikidata:Q0'||nid, wikidata_q=null where entity_id in ($T4)"
if "${PSQL[@]}" -d "$DB" -f "$M4" >/dev/null 2>&1; then echo 'FAIL: migration ran on a database without the brands'; exit 1; fi
test "$(q "$DB" "select count(*) from dex.change")" = "0"
test "$(q "$DB" "select count(*) from dex.source where source_id='$SRC'")" = "0"

echo "ok 0026 targets=10 held=6(+prior) thumbs_after_0023_0025=$AFTER3_THUMBS thumbs_after_0026=$AFTER_THUMBS rerun=no-op alone=ok reverse_order=ok size_bytes=$SIZE"

echo '-- 0029 (fair-use policy), step 1: the production schema before 0028; 0029 must refuse and write nothing'
T5="'wikidata:Q5936320','wikidata:Q113152195','wikidata:Q2504643','wikidata:Q5333330','wikidata:Q5032010','wikidata:Q69588194','wikidata:Q1825730','wikidata:Q136125302','wikidata:Q16981107','wikidata:Q1067636','wikidata:Q782200'"
HELD5="'wikidata:Q130253202','wikidata:Q136695801','wikidata:Q55525150','wikidata:Q113152349','wikidata:Q113152464','wikidata:Q113152432','wikidata:Q113152401','wikidata:Q5648760'"
OLDEXPORT="select o.entity_id, i.url_full thumb_url from dex.org_x o left join dex.image_x i on i.image_id=o.thumb_image_id and i.public and coalesce(i.license_id,'')<>'fair-use' and i.url_full ~ '^https://'"
NEWEXPORT="select o.entity_id, i.url_full thumb_url, i.license_id, i.attribution, i.source_url from dex.org_x o left join dex.image_x i on i.image_id=o.thumb_image_id and i.public and i.license_id is not null and i.url_full ~ '^https://'
  and (i.license_id <> 'fair-use' or (i.is_trademark and i.role='logo' and i.url ~ '^https://ultredex[.]ultredex[.]workers[.]dev/img/logos/'))"
OLD_DEF="CHECK (((public = false) OR (license_id IS DISTINCT FROM 'fair-use'::text)))"
# 0028's new definition, read from 0028 itself (not copied), and the copy 0029 compares against
NEW_DEF=$(sed -n 's/.*new_def constant text := \$new\$\(.*\)\$new\$;.*/\1/p' "$M28")
NEW_DEF_0029=$(sed -n 's/.*v_new_def constant text := \$new\$\(.*\)\$new\$;.*/\1/p' "$M5")
test -n "$NEW_DEF" && test "$NEW_DEF" = "$NEW_DEF_0029"
CDEF="select pg_get_constraintdef(oid) from pg_constraint where conname='image_check1' and conrelid='dex.image'::regclass and contype='c'"
refuses() { # $1 = text the error must contain, $2 = migration file (default 0029); nothing may be written
  local out; out=$("${PSQL[@]}" -d "$DB" -f "${2:-$M5}" 2>&1) && { echo "FAIL: migration ran: $1"; exit 1; }
  echo "$out" | grep -q "$1" || { echo "FAIL: wrong refusal ($1): $out"; exit 1; }
  test "$(q "$DB" "select count(*) from dex.image")" = "1"
  test "$(q "$DB" "select count(*) from dex.change")" = "0"
  test "$(q "$DB" "select count(*) from dex.source where source_id='$SRC5'")" = "0"
  test "$(q "$DB" "select count(*) from dex.org where thumb_image_id is not null")" = "1"
}
fresh
test "$(q "$DB" "$CDEF")" = "$OLD_DEF"
OWN="https://ultredex.ultredex.workers.dev/img/logos/x.svg"
N1=$(q "$DB" "select nid from dex.org where entity_id='wikidata:Q5936320'")
bad() { if "${PSQL[@]}" -d "$DB" -qc "$1" >/dev/null 2>&1; then echo "FAIL: accepted: $1"; exit 1; fi; }
bad "insert into dex.image (nid, role, url, license_id, public, is_trademark) values ($N1, 'logo', '$OWN', 'fair-use', true, true)"
refuses '0028_fair_use_logo_public.sql is not applied: dex.image image_check1 is CHECK'
echo '   image_check1 replaced by a wrong predicate (fair-use allowed for any trademark, no https test): refuses'
"${PSQL[@]}" -d "$DB" -qc "alter table dex.image drop constraint image_check1; alter table dex.image add constraint image_check1 check ((public = false) or (license_id is distinct from 'fair-use') or is_trademark)"
refuses '0028_fair_use_logo_public.sql is not applied: dex.image image_check1 is CHECK'
echo '   image_check1 missing: refuses'
"${PSQL[@]}" -d "$DB" -qc "alter table dex.image drop constraint image_check1"
refuses 'image_check1 is <missing>'
echo '   image_check1 right but dex_api.v1_image still the old view: refuses'
fresh
"${PSQL[@]}" -d "$DB" -qc "alter table dex.image drop constraint image_check1; alter table dex.image add constraint image_check1 check ((public = false) or (license_id is distinct from 'fair-use') or (is_trademark and role = 'logo' and coalesce(starts_with(url, 'https://'), false)))"
test "$(q "$DB" "$CDEF")" = "$NEW_DEF"
refuses 'dex_api.v1_image does not exclude fair-use'

echo '-- 0029, step 2: apply 0028 itself; the constraint is exactly 0028 new_def, the negative inserts hold, v1_image excludes fair-use, 0028 rerun is a no-op'
fresh
run "$DB" "$M28" >/dev/null
test "$(q "$DB" "$CDEF")" = "$NEW_DEF"
bad "insert into dex.image (nid, role, url, license_id, public, is_trademark) values ($N1, 'photo', '$OWN', 'fair-use', true, true)"
bad "insert into dex.image (nid, role, url, license_id, public, is_trademark) values ($N1, 'logo', '$OWN', 'fair-use', true, false)"
bad "insert into dex.image (nid, role, url, license_id, public, is_trademark) values ($N1, 'logo', 'http://example.invalid/x.svg', 'fair-use', true, true)"
bad "insert into dex.image (nid, role, license_id, public, is_trademark, file) values ($N1, 'logo', 'fair-use', true, true, 'x.svg')"
q "$DB" "insert into dex.image (nid, role, url, license_id, public, is_trademark) values ($N1, 'photo', 'http://example.invalid/np.png', 'fair-use', false, false)" >/dev/null
q "$DB" "insert into dex.image (nid, role, url, license_id, public, is_trademark) values ($N1, 'logo', '$OWN', 'fair-use', true, true)" >/dev/null
test "$(q "$DB" "select count(*) from dex_api.v1_image where file='$OWN'")" = "0"
test "$(q "$DB" "select count(*) from dex.image_x where url_full='$OWN'")" = "1"
q "$DB" "delete from dex.image where url in ('$OWN','http://example.invalid/np.png')" >/dev/null
run "$DB" "$M28"
echo "$LAST" | grep -q '0028: image_check1 already allows a public fair-use logo'
test "$(q "$DB" "$CDEF")" = "$NEW_DEF"
echo '-- 0029 after 0028 and 0023 to 0026'
fresh
run "$DB" "$M28" >/dev/null
run "$DB" "$M1" >/dev/null; run "$DB" "$M2" >/dev/null; run "$DB" "$M3" >/dev/null; run "$DB" "$M4" >/dev/null
BEFORE5_THUMBS=$(q "$DB" "select count(*) from dex.org_x where thumb_image_id is not null")
test "$BEFORE5_THUMBS" = "31"
OTHER5_BEFORE=$(q "$DB" "select md5(string_agg(o::text, '|' order by nid)) from dex.org o where entity_id not in ($T5)")
test "$(q "$DB" "select count(*) from ($OLDEXPORT) e where entity_id in ($T5) and thumb_url is not null")" = "0"
run "$DB" "$M5"
echo "$LAST" | grep -q '0029: 11 brands got a logo thumb, 11 images inserted, 22 change rows'
test "$(q "$DB" "select count(*) from dex.org_x where thumb_image_id is not null")" = "42"
test "$(q "$DB" "select count(*) from dex.image")" = "42"
test "$(q "$DB" "select count(*) from dex.change")" = "82"
test "$(q "$DB" "select count(*) from dex.org_x where entity_id in ($T5) and thumb_image_id is null")" = "0"
test "$(q "$DB" "select md5(string_agg(o::text, '|' order by nid)) from dex.org o where entity_id not in ($T5)")" = "$OTHER5_BEFORE"
test "$(q "$DB" "select count(*) from dex.org_x where entity_id in ($HELD5) and thumb_image_id is not null")" = "0"
test "$(q "$DB" "select count(*) from dex.image i join dex.org o using (nid) where o.entity_id in ($T5) and i.role='logo' and i.file is null and i.public and i.is_trademark and i.license_id='fair-use' and i.retrieved_at='2026-12-02' and i.url ~ '^https://ultredex[.]ultredex[.]workers[.]dev/img/logos/[a-z0-9-]+[.][0-9a-f]{8}[.](svg|webp)\$' and i.sha256 ~ '^[0-9a-f]{64}\$' and substring(i.url from '[.]([0-9a-f]{8})[.][a-z]+\$')=left(i.sha256,8) and i.attribution like '© %; trademark of %' and i.source_url ~ '^https://((en[.]wikipedia|commons[.]wikimedia)[.]org/wiki/File:|www[.]hilton[.]com/en/brands/|www[.]ihg[.]com/|www[.]garnerhotels[.]com/)' and i.license_raw like 'Fair use: %'")" = "11"
test "$(q "$DB" "select count(*) from dex.change where table_name='image' and action='insert' and note like 'Brand logo batch 5%' and source_id='$SRC5'")" = "11"
test "$(q "$DB" "select count(*) from dex.change where table_name='org' and action='update' and note like 'Brand logo batch 5%' and source_id='$SRC5'")" = "11"
test "$(q "$DB" "select count(*) from dex.change c join dex.org o on o.entity_id=c.record_id where c.table_name='org' and c.note like 'Brand logo batch 5%' and (c.after->>'thumb_image_id')::int=o.thumb_image_id")" = "11"
test "$(q "$DB" "select count(*) from dex.source where source_id='$SRC5' and license_id='fair-use'")" = "1"
test "$(q "$DB" "select count(*) from dex.source where source_id='$SRC'")" = "1"
echo '-- exporter: the line-717 condition as it is today drops all 11, the proposed condition passes all 11 (and still the 31 earlier ones)'
test "$(q "$DB" "select count(*) from ($OLDEXPORT) e where entity_id in ($T5) and thumb_url is not null")" = "0"
test "$(q "$DB" "select count(*) from ($NEWEXPORT) e where entity_id in ($T5) and thumb_url ~ '^https://ultredex[.]ultredex[.]workers[.]dev/img/logos/' and license_id='fair-use' and attribution is not null and source_url is not null")" = "11"
test "$(q "$DB" "select count(*) from ($NEWEXPORT) e where thumb_url is not null")" = "$(q "$DB" "select count(*) from dex.org_x where thumb_image_id is not null")"
q "$DB" "select entity_id||' '||thumb_url from ($NEWEXPORT) e where entity_id in ($T5) order by entity_id"
echo '-- rerun is a no-op; 0029 alone works; an already-thumbed brand is left alone; wrong database fails closed'
run "$DB" "$M5"
echo "$LAST" | grep -q '0029: 0 brands left without a logo; no-op'
test "$(q "$DB" "select count(*) from dex.image")" = "42"
test "$(q "$DB" "select count(*) from dex.change")" = "82"
fresh
run "$DB" "$M28" >/dev/null
run "$DB" "$M5"
echo "$LAST" | grep -q '0029: 11 brands got a logo thumb, 11 images inserted, 22 change rows'
fresh
run "$DB" "$M28" >/dev/null
q "$DB" "with ins as (
    insert into dex.image (nid, role, url, file, license_id, public, is_trademark, source_url, retrieved_at)
    select nid, 'logo', null, 'Pre-existing Wawa logo.svg', 'pd', true, true, 'https://example.invalid/pre', date '2026-01-01'
      from dex.org where entity_id='wikidata:Q5936320'
    returning image_id)
  update dex.org o set thumb_image_id=ins.image_id from ins where o.entity_id='wikidata:Q5936320'" >/dev/null
W_IMG=$(q "$DB" "select thumb_image_id from dex.org where entity_id='wikidata:Q5936320'")
run "$DB" "$M5"
echo "$LAST" | grep -q '0029: 10 brands got a logo thumb, 10 images inserted'
test "$(q "$DB" "select thumb_image_id from dex.org where entity_id='wikidata:Q5936320'")" = "$W_IMG"
test "$(q "$DB" "select count(*) from dex.image where url like '%wawa-logo%'")" = "0"
fresh
run "$DB" "$M28" >/dev/null
"${PSQL[@]}" -d "$DB" -qc "update dex.org set entity_id='wikidata:Q0'||nid, wikidata_q=null where entity_id in ($T5)"
if "${PSQL[@]}" -d "$DB" -f "$M5" >/dev/null 2>&1; then echo 'FAIL: 0029 ran on a database without the brands'; exit 1; fi
test "$(q "$DB" "select count(*) from dex.change")" = "0"
test "$(q "$DB" "select count(*) from dex.source where source_id='$SRC5'")" = "0"
echo "ok 0029 targets=11 held=8 thumbs_after_0026=31 thumbs_after_0029=42 refuses_before_0028=ok(wrong_predicate,missing,old_view) loads_after_0028=ok old_exporter_drops=11 new_exporter_passes=11 rerun=no-op alone=ok"
echo '-- 0030 (five Choice brands): refuses before 0028; loads after 0028, in either order with 0029; rerun, alone, already-thumbed, wrong database'
T6="'wikidata:Q113152349','wikidata:Q55525150','wikidata:Q113152464','wikidata:Q113152432','wikidata:Q113152401'"
OLDEXPORT6="$OLDEXPORT"
fresh
test "$(q "$DB" "$CDEF")" = "$OLD_DEF"
refuses '0030: migrations/0028_fair_use_logo_public.sql is not applied: dex.image image_check1 is CHECK' "$M6"
fresh
run "$DB" "$M28" >/dev/null
run "$DB" "$M1" >/dev/null; run "$DB" "$M2" >/dev/null; run "$DB" "$M3" >/dev/null; run "$DB" "$M4" >/dev/null; run "$DB" "$M5" >/dev/null
test "$(q "$DB" "select count(*) from dex.org_x where thumb_image_id is not null")" = "42"
test "$(q "$DB" "select count(*) from dex.org_x where entity_id in ($T6) and thumb_image_id is not null")" = "0"
OTHER6_BEFORE=$(q "$DB" "select md5(string_agg(o::text, '|' order by nid)) from dex.org o where entity_id not in ($T6)")
run "$DB" "$M6"
echo "$LAST" | grep -q '0030: 5 brands got a logo thumb, 5 images inserted, 10 change rows'
test "$(q "$DB" "select count(*) from dex.org_x where thumb_image_id is not null")" = "47"
test "$(q "$DB" "select count(*) from dex.image")" = "47"
test "$(q "$DB" "select count(*) from dex.change")" = "92"
test "$(q "$DB" "select md5(string_agg(o::text, '|' order by nid)) from dex.org o where entity_id not in ($T6)")" = "$OTHER6_BEFORE"
test "$(q "$DB" "select count(*) from dex.image i join dex.org o using (nid) where o.entity_id in ($T6) and i.role='logo' and i.file is null and i.public and i.is_trademark and i.license_id='fair-use' and i.retrieved_at='2026-12-02' and i.url ~ '^https://ultredex[.]ultredex[.]workers[.]dev/img/logos/[a-z0-9-]+-logo[.][0-9a-f]{8}[.]svg$' and i.sha256 ~ '^[0-9a-f]{64}\$' and substring(i.url from '[.]([0-9a-f]{8})[.]svg\$')=left(i.sha256,8) and i.attribution='© Choice Hotels International, Inc.; trademark of Choice Hotels International, Inc.' and i.license_raw like 'Fair use: %'")" = "5"
test "$(q "$DB" "select count(*) from dex.org o join dex.image i on i.image_id=o.thumb_image_id join (values ('wikidata:Q113152349','comfort-inn'),('wikidata:Q55525150','comfort-suites'),('wikidata:Q113152464','ascend'),('wikidata:Q113152432','mainstay'),('wikidata:Q113152401','suburban')) v(e,p) on v.e=o.entity_id where i.source_url='https://www.choicehotels.com/'||v.p")" = "5"
test "$(q "$DB" "select count(*) from dex.change where table_name='image' and action='insert' and note like 'Brand logo batch 6%' and source_id='$SRC5'")" = "5"
test "$(q "$DB" "select count(*) from dex.change where table_name='org' and action='update' and note like 'Brand logo batch 6%' and source_id='$SRC5'")" = "5"
test "$(q "$DB" "select count(*) from dex.source where source_id='$SRC5'")" = "1"
test "$(q "$DB" "select count(*) from ($OLDEXPORT) e where entity_id in ($T6) and thumb_url is not null")" = "0"
test "$(q "$DB" "select count(*) from ($NEWEXPORT) e where entity_id in ($T6) and thumb_url ~ '^https://ultredex[.]ultredex[.]workers[.]dev/img/logos/' and license_id='fair-use' and attribution is not null and source_url is not null")" = "5"
test "$(q "$DB" "select count(*) from ($NEWEXPORT) e where thumb_url is not null")" = "$(q "$DB" "select count(*) from dex.org_x where thumb_image_id is not null")"
test "$(q "$DB" "select count(*) from dex_api.v1_image i join dex.org o using (entity_id) where o.entity_id in ($T6) or i.license='fair-use'")" = "0"
q "$DB" "select entity_id||' '||thumb_url from ($NEWEXPORT) e where entity_id in ($T6) order by entity_id"
run "$DB" "$M6"
echo "$LAST" | grep -q '0030: 0 brands left without a logo; no-op'
test "$(q "$DB" "select count(*) from dex.image")" = "47"
test "$(q "$DB" "select count(*) from dex.change")" = "92"
echo '   0030 alone, then 0029 after it (one shared source row)'
fresh
run "$DB" "$M28" >/dev/null
run "$DB" "$M6"
echo "$LAST" | grep -q '0030: 5 brands got a logo thumb, 5 images inserted, 10 change rows'
run "$DB" "$M5"
echo "$LAST" | grep -q '0029: 11 brands got a logo thumb, 11 images inserted, 22 change rows'
test "$(q "$DB" "select count(*) from dex.source where source_id='$SRC5'")" = "1"
test "$(q "$DB" "select count(*) from dex.image where license_id='fair-use'")" = "16"
echo '   an already-thumbed brand is left alone'
fresh
run "$DB" "$M28" >/dev/null
q "$DB" "with ins as (
    insert into dex.image (nid, role, url, file, license_id, public, is_trademark, source_url, retrieved_at)
    select nid, 'logo', null, 'Pre-existing Comfort Inn logo.svg', 'pd', true, true, 'https://example.invalid/pre', date '2026-01-01'
      from dex.org where entity_id='wikidata:Q113152349'
    returning image_id)
  update dex.org o set thumb_image_id=ins.image_id from ins where o.entity_id='wikidata:Q113152349'" >/dev/null
C_IMG=$(q "$DB" "select thumb_image_id from dex.org where entity_id='wikidata:Q113152349'")
run "$DB" "$M6"
echo "$LAST" | grep -q '0030: 4 brands got a logo thumb, 4 images inserted'
test "$(q "$DB" "select thumb_image_id from dex.org where entity_id='wikidata:Q113152349'")" = "$C_IMG"
test "$(q "$DB" "select count(*) from dex.image where url like '%comfort-inn-logo%'")" = "0"
echo '   wrong database (none of the brands exist) fails closed and writes nothing'
fresh
run "$DB" "$M28" >/dev/null
"${PSQL[@]}" -d "$DB" -qc "update dex.org set entity_id='wikidata:Q0'||nid, wikidata_q=null where entity_id in ($T6)"
if "${PSQL[@]}" -d "$DB" -f "$M6" >/dev/null 2>&1; then echo 'FAIL: 0030 ran on a database without the brands'; exit 1; fi
test "$(q "$DB" "select count(*) from dex.change")" = "0"
test "$(q "$DB" "select count(*) from dex.source where source_id='$SRC5'")" = "0"
echo "ok 0030 targets=5 thumbs_after_0029=42 thumbs_after_0030=47 refuses_before_0028=ok old_exporter_drops=5 new_exporter_passes=5 v1_image_excludes=ok rerun=no-op alone=ok either_order=ok"
"${PSQL[@]}" -d postgres -qc "DROP DATABASE $DB;"
