#!/bin/bash
# Local-only check for migrations/0009_college_logos.sql.
# Throwaway database on local Postgres 16. Schema is the shared tools/verify/local_schema.sql
# (prod-shaped dex.change: table_name, record_id, action, before, after, source_id, citation_url, note).
# Fixtures are synthetic rows so the migration's match guard can run: one org per TSV item the
# file can match, plus a few that must be left alone. Not a copy of production. The migration
# still reads fixes/college-logos-20261119.tsv. Applies 0009 twice; the second run is a no-op.
# Never reads DATABASE_URL and never connects out.
# Override the client with PSQL="psql -h /var/run/postgresql -p 5432 -U postgres -v ON_ERROR_STOP=1 -X".
set -euo pipefail
unset PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE DATABASE_URL NEON_DATABASE_URL || true
cd "$(dirname "$0")/../.."
read -r -a PSQL <<< "${PSQL:-sudo -u postgres psql -h /var/run/postgresql -p 5432 -v ON_ERROR_STOP=1 -X}"
DB=college_logos_test
q() { "${PSQL[@]}" -d "$DB" -Atc "$1"; }
run() { local out; out=$("${PSQL[@]}" -d "$DB" -f "$1" 2>&1) || { echo "$out"; return 1; }; printf '%s\n' "$out"; LAST=$out; }
restore_tsv() { if [[ -f /tmp/lg.bak ]]; then cp /tmp/lg.bak fixes/college-logos-20261119.tsv; rm -f /tmp/lg.bak; fi; }
trap restore_tsv EXIT

"${PSQL[@]}" -d postgres -qc "DROP DATABASE IF EXISTS $DB;" -c "CREATE DATABASE $DB;"
"${PSQL[@]}" -d "$DB" -q -o /dev/null -f tools/verify/local_schema.sql
"${PSQL[@]}" -d "$DB" -q -o /dev/null <<'SQL'
BEGIN;
INSERT INTO dex.license (license_id, name) SELECT x, x FROM unnest(array['cc-by-sa-3.0','gpl','pd','unknown','copyrighted-free-use','cc-by-sa-4.0',
  'fair-use','cc-by-1.0','attribution','cc-by-2.0','cc-by-sa-2.0','cc-by-3.0','cc0-1.0','cc-by-sa-2.5','cc-by-4.0','ogl-om-1.0','cc-by-sa-1.0',
  'fal','cc-by-2.5','gfdl','statcan-ol']) x;
INSERT INTO dex.kind (kind, family, label, kid) OVERRIDING SYSTEM VALUE VALUES
  ('institution', 'institution', 'Institution', 1),
  ('company', 'company', 'Company', 2);
SELECT setval(pg_get_serial_sequence('dex.kind', 'kid'), 2, true);
INSERT INTO dex.source (sid, source_id, title) OVERRIDING SYSTEM VALUE VALUES
  (1, 'fixture-src', 'Synthetic fixture source');
SELECT setval(pg_get_serial_sequence('dex.source', 'sid'), 1, true);
INSERT INTO dex.id_scheme (scheme) VALUES ('ipeds'), ('lei');
COMMIT;
SQL

python3 - > /tmp/college_logos_seed.sql <<'PY'
import csv
rows = list(csv.DictReader(open('fixes/college-logos-20261119.tsv'), delimiter='\t', quoting=csv.QUOTE_NONE))
unmatched = set('''Q1049687 Q1068615 Q126412 Q1298529 Q14705370 Q1515048 Q1702480 Q17032342 Q2878449 Q2926172 Q3298441 Q3378714 Q3443307
 Q3551662 Q3847651 Q4744092 Q4791254 Q4793919 Q4916871 Q4999222 Q5021159 Q5055525 Q5056933 Q5087595 Q5127034 Q5143034 Q5146842 Q5154695
 Q5158955 Q5158999 Q5219048 Q5243247 Q5302745 Q5338120 Q5461282 Q5576249 Q5591402 Q5611381 Q5688765 Q5763774 Q6016225 Q60450 Q6053849
 Q6275220 Q6388894 Q6551158 Q6665223 Q6722050 Q6724878 Q6800145 Q6925339 Q7122577 Q7148347 Q7195264 Q7202471 Q7245134 Q7347822 Q7414125
 Q7417591 Q7417661 Q75478 Q7557691 Q7570604 Q7714387 Q7885779 Q7934331 Q7981631'''.split())
ip_only = {'Q1433199':'151111','Q1783603':'192448','Q4899796':'443702','Q543394':'192448','Q7059119':'232946'}
thumbs = dict(x.split('|')[0:2] for x in '''Q1006950|12778 Q1027869|12785 Q1066989|12803 Q16891666|12936 Q16989569|12952 Q17064955|12957 Q19864730|13007
 Q2822225|13095 Q30263385|13124 Q30266523|13125 Q327361|13143 Q3321306|13147 Q4570025|13197 Q4686323|13211 Q4805015|13228 Q5141289|13278
 Q6040186|13367 Q646842|13405 Q7005138|13444 Q7404130|13499 Q7568720|13518 Q7892258|13551 Q7961606|13561'''.split())
zz = {'Q1047226', 'Q4118040'}
print('begin;')
done = set()
for r in rows:
    q, ip = r['qid'], r['ipeds']
    if q in unmatched or q in done: continue
    done.add(q)
    if q in ip_only:
        if ('ip', ip) in done: continue
        done.add(('ip', ip))
        print(f"insert into dex.org (entity_id, name, kid, country, src) values ('ipeds:{ip}', 'IPEDS {ip}', 1, 'us', 1);")
        continue
    country = 'zz' if q in zz else 'us'
    print(f"insert into dex.org (entity_id, name, kid, country, src, wikidata_q) values ('wikidata:{q}', 'Item {q}', 1, '{country}', 1, {q[1:]});")
    print(f"insert into dex.org_ident (value, nid, sch) select '{ip}', o.nid, s.sch from dex.org o, dex.id_scheme s where o.entity_id='wikidata:{q}' and s.scheme='ipeds';")
    if q in thumbs:
        print(f"insert into dex.image (image_id, nid, role, file, license_id, source_url) overriding system value select {thumbs[q]}, nid, 'logo', 'Existing {q}.svg', 'pd', 'https://commons.wikimedia.org/wiki/File:Existing_{q}.svg' from dex.org where entity_id='wikidata:{q}';")
        print(f"update dex.org set thumb_image_id={thumbs[q]} where entity_id='wikidata:{q}';")
# unrelated orgs: one with a fair-use image (never touched), one college the file does not match
print("insert into dex.org (entity_id, name, kid, country, src, wikidata_q) values ('wikidata:Q1', 'Unrelated', 2, 'us', 1, 1), ('ipeds:999999', 'Unmatched college', 1, 'us', 1, null);")
print("insert into dex.image (image_id, nid, role, file, license_id, public) overriding system value select 20000, nid, 'logo', 'Fair.png', 'fair-use', false from dex.org where entity_id='wikidata:Q1';")
print("select setval(pg_get_serial_sequence('dex.image','image_id'), 20000);")
print('commit;')
PY
"${PSQL[@]}" -d "$DB" -q -o /dev/null -f /tmp/college_logos_seed.sql
echo "-- seeded: $(q "select count(*) from dex.org") orgs, $(q "select count(*) from dex.image") images, $(q "select count(*) from dex.org where thumb_image_id is not null") thumbs"

# expected from the data file: skip the 67 unmatched items, the shared IPEDS id 192448, and the 23 orgs with a thumb
read -r EXP_ORG EXP_IMG EXP_D1 <<<"$(python3 - <<'PY'
import csv, re
rows = list(csv.DictReader(open('fixes/college-logos-20261119.tsv'), delimiter='\t', quoting=csv.QUOTE_NONE))
seed = open('/tmp/college_logos_seed.sql').read()
have = set(re.findall(r"'wikidata:(Q\d+)'", seed)); thumbs = set(re.findall(r"Existing_(Q\d+)", seed))
ok = [r for r in rows if r['qid'] in have and r['qid'] not in thumbs] + [r for r in rows if r['qid'] in ('Q1433199','Q4899796','Q7059119')]
print(len({r['qid'] for r in ok}), len(ok), len({r['qid'] for r in ok if r['ncaa_d1'] == '1'}))
PY
)"
echo "-- expect $EXP_ORG orgs, $EXP_IMG images, $EXP_D1 NCAA D-I orgs"
ORGS_BEFORE=$(q "select count(*) from dex.org")
IMGS_BEFORE=$(q "select count(*) from dex.image")

echo '-- apply'
run migrations/0009_college_logos.sql
echo "$LAST" | grep -q "0009: $EXP_ORG orgs got a thumb, $EXP_IMG images inserted"
test "$(q "select count(*) from dex.change where table_name='image' and action='insert' and source_id='wikidata-commons-logos-2026-11-19'")" = "$EXP_IMG"
test "$(q "select count(*) from dex.change where table_name='org' and action='update' and source_id='wikidata-commons-logos-2026-11-19'")" = "$EXP_ORG"
test "$(q "select count(*) from dex.change")" = "$((EXP_IMG + EXP_ORG))"
test "$(q "select count(*) from dex.org")" = "$ORGS_BEFORE"
test "$(q "select count(*) from dex.image")" = "$((IMGS_BEFORE + EXP_IMG))"
test "$(q "select count(*) from dex.org where thumb_image_id is not null")" = "$((EXP_ORG + 23))"
# one ledger row per new image, record_id = image_id, citation_url = the Commons page, before is null
test "$(q "select count(*) from dex.change c join dex.image i on i.image_id::text=c.record_id where c.table_name='image' and c.action='insert' and c.before is null and c.citation_url=i.source_url and c.after->>'file'=i.file and c.after->>'role'=i.role::text and c.after->>'entity_id'=(select entity_id from dex.org o where o.nid=i.nid) and c.note like '%college-logos-20261119%'")" = "$EXP_IMG"
# one ledger row per thumb, record_id = entity_id, before thumb was null, after thumb is the org's thumb
test "$(q "select count(*) from dex.change c join dex.org o on o.entity_id=c.record_id where c.table_name='org' and c.action='update' and c.before->>'thumb_image_id' is null and (c.after->>'thumb_image_id')::int=o.thumb_image_id and c.citation_url is not null and c.note like '%college-logos-20261119%'")" = "$EXP_ORG"
# the 23 existing thumbs are unchanged; 192448 (two items) and the unrelated orgs got nothing
test "$(q "select count(*) from dex.org o join dex.image i on i.image_id=o.thumb_image_id where i.file like 'Existing %'")" = "23"
test "$(q "select count(*) from dex.org o where o.thumb_image_id is not null and o.entity_id in ('ipeds:192448','ipeds:999999','wikidata:Q1')")" = "0"
test "$(q "select count(*) from dex.image where nid in (select nid from dex.org where entity_id in ('ipeds:192448','wikidata:Q1')) and image_id<>20000")" = "0"
test "$(q "select count(*) from dex.change where record_id in ('ipeds:192448','ipeds:999999','wikidata:Q1') or record_id='20000'")" = "0"
# every new thumb passes the exporter filter (export_snapshot.py: public, not fair-use, https url_full)
test "$(q "select count(*) from dex.org o join dex.image_x i on i.image_id=o.thumb_image_id and i.public and coalesce(i.license_id,'')<>'fair-use' and i.url_full ~ '^https://'")" = "$((EXP_ORG + 23))"
# thumb is the logo when the org has one
test "$(q "select count(*) from dex.org o join dex.image i on i.image_id=o.thumb_image_id where i.role='seal' and exists (select 1 from dex.image l where l.nid=o.nid and l.role='logo')")" = "0"
q "select role, count(*), count(*) filter (where is_trademark) tm, count(*) filter (where attribution is null) no_attr from dex.image where image_id > 20000 group by 1 order by 1"
echo '-- sample'
q "select o.entity_id, i.role, i.file, i.license_id, i.attribution, i.source_url from dex.org o join dex.image i on i.image_id=o.thumb_image_id where o.entity_id in ('wikidata:Q4614','wikidata:Q49108','wikidata:Q13371','wikidata:Q49112','wikidata:Q7005138') order by 1"

echo '-- rerun is a no-op'
CHG=$(q "select count(*) from dex.change")
IMG=$(q "select count(*) from dex.image")
TH=$(q "select count(*) from dex.org where thumb_image_id is not null")
run migrations/0009_college_logos.sql
echo "$LAST" | grep -q '0009: 0 orgs left without a thumb; no-op'
test "$(q "select count(*) from dex.change")" = "$CHG"
test "$(q "select count(*) from dex.image")" = "$IMG"
test "$(q "select count(*) from dex.org where thumb_image_id is not null")" = "$TH"
test "$(q "select count(*) from dex.org")" = "$ORGS_BEFORE"

echo '-- a tampered data file is refused'
cp fixes/college-logos-20261119.tsv /tmp/lg.bak
sed -i '2s/\tpd\t/\tfair-use\t/' fixes/college-logos-20261119.tsv
if "${PSQL[@]}" -d "$DB" -f migrations/0009_college_logos.sql >/tmp/lg.out 2>&1; then restore_tsv; echo 'tamper not refused'; exit 1; fi
restore_tsv
grep -q '1 bad' /tmp/lg.out
test "$(q "select count(*) from dex.change")" = "$CHG"

echo "ok 0009 orgs=$EXP_ORG images=$EXP_IMG d1=$EXP_D1 rerun=no-op"
"${PSQL[@]}" -d postgres -qc "DROP DATABASE $DB;"
