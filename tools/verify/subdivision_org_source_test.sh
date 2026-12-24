#!/bin/bash
# Local-only check for migrations/0022_subdivision_org_source.sql.
# Throwaway database on local PostgreSQL. Schema: tools/verify/local_schema.sql
# (shared). Rows below are synthetic, not a copy of production. They reproduce
# the production shape Dater found: targets carry org.src 1212 and sibling
# subdivisions carry org_source.sid 481, so the old equality rules match none
# of them. Never reads DATABASE_URL and never connects out.
# Override the client with PSQL="psql -h /tmp -p 5432 -U box -v ON_ERROR_STOP=1 -X".
set -euo pipefail
unset PGHOST PGPORT PGUSER PGPASSWORD PGDATABASE DATABASE_URL NEON_DATABASE_URL || true
cd "$(dirname "$0")/../.."
read -r -a PSQL <<< "${PSQL:-sudo -u postgres psql -h /var/run/postgresql -p 5432 -v ON_ERROR_STOP=1 -X}"
DB=subdivision_org_source_test
M=migrations/0022_subdivision_org_source.sql
q() { "${PSQL[@]}" -d "$DB" -Atc "$1"; }
run() { local out; out=$("${PSQL[@]}" -d "$DB" -f "$M" 2>&1) || { echo "$out"; return 1; }; printf '%s\n' "$out"; LAST=$out; }

if grep -q 'os.sid = o.src' "$M"; then
  echo 'old rule os.sid = o.src is still in 0022'
  exit 1
fi
if grep -E -q 'other\.country' "$M"; then
  echo 'cross-country fallback is still in 0022'
  exit 1
fi

# Same-country targets. Norway is not one of them: it has src 1212 and Sweden
# links sid 481, but no Norway sibling does.
TARGETS="'subdivision:iq-an','subdivision:iq-ba','subdivision:ml-1','subdivision:ml-9'"
NEGATIVES="'subdivision:iq-kr','subdivision:fr-idf','subdivision:no-03','subdivision:no-30','wikidata:Q1'"

# The predicates 0022 used before this fix. They require sibling org.src and
# sibling org_source.sid to equal the target's org.src. On src 1212 / sid 481
# that count is 0.
old_rules() {
  q "select count(*) from dex.org o
     join dex.kind k on k.kid = o.kid and k.kind = 'subdivision'
    where o.entity_id in ($TARGETS)
      and o.country = substr(o.entity_id, 13, 2)
      and o.src is not null
      and not exists (select 1 from dex.org_source s where s.nid = o.nid)
      and (
        exists (
          select 1
            from dex.org sib
            join dex.kind sk on sk.kid = sib.kid and sk.kind = 'subdivision'
            join dex.org_source os
              on os.nid = sib.nid and os.ord = 1 and os.sid = o.src
           where sib.nid <> o.nid
             and sib.country = o.country
             and sib.src = o.src
             and sib.entity_id ~ '^subdivision:'
        )
        or (
          not exists (
            select 1
              from dex.org sib
              join dex.org_source os on os.nid = sib.nid
             where sib.country = o.country
               and sib.entity_id ~ '^subdivision:'
          )
          and exists (
            select 1
              from dex.org other
              join dex.kind ok on ok.kid = other.kid and ok.kind = 'subdivision'
              join dex.org_source os
                on os.nid = other.nid and os.ord = 1 and os.sid = o.src
             where other.country <> o.country
               and other.src = o.src
               and other.entity_id ~ '^subdivision:'
          )
        )
      )"
}

missing_targets() {
  q "select count(*) from dex.org o
      where o.entity_id in ($TARGETS)
        and not exists (select 1 from dex.org_source s where s.nid = o.nid)"
}

"${PSQL[@]}" -d postgres -qc "DROP DATABASE IF EXISTS $DB;" -c "CREATE DATABASE $DB;"
"${PSQL[@]}" -d "$DB" -q -f tools/verify/local_schema.sql

echo '-- empty copy: 0022 is a no-op'
run "$M"
echo "$LAST" | grep -q '0022: 0 iq/ml/no subdivision orgs lack org_source; no-op'
test "$(q "select count(*) from dex.change")" = "0"
test "$(q "select count(*) from dex.org_source")" = "0"

# Synthetic src 1212 / sid 481.
# Iraq and Mali: a same-country sibling already links sid 481, and its own
# org.src is 481, not 1212. The old same-country rule wants both equal to
# the target src, so it links 0. The new rule links these four.
# Norway: no Norway subdivision has org_source. Sweden links sid 481. That
# other-country row must not link Oslo or Viken.
# subdivision:iq-kr is Iraq but src 7. Must not link.
# subdivision:fr-idf has src 1212 and a France sibling on sid 481. Outside
# iq/ml/no, so it must not link.
# wikidata:Q1 is an Iraq company with src 1212. Must not link.
"${PSQL[@]}" -d "$DB" -q <<'SQL'
insert into dex.kind (kind, family, label) values
  ('subdivision', 'government', 'Subdivision'),
  ('company', 'company', 'Company');
insert into dex.source (source_id, title, url, sid) overriding system value values
  ('fixture-src-1212', 'Synthetic target org.src', 'https://example.invalid/src-1212', 1212),
  ('fixture-sid-481', 'Synthetic sibling org_source sid', 'https://example.invalid/sid-481', 481),
  ('fixture-decoy', 'Synthetic src no rule may use', 'https://example.invalid/decoy', 7);
insert into dex.org (entity_id, name, country, kid, src) values
  ('subdivision:iq-bg', 'Baghdad', 'iq', (select kid from dex.kind where kind = 'subdivision'), 481),
  ('subdivision:iq-an', 'Al Anbar', 'iq', (select kid from dex.kind where kind = 'subdivision'), 1212),
  ('subdivision:iq-ba', 'Al Basrah', 'iq', (select kid from dex.kind where kind = 'subdivision'), 1212),
  ('subdivision:iq-kr', 'Kurdistan', 'iq', (select kid from dex.kind where kind = 'subdivision'), 7),
  ('subdivision:ml-2', 'Koulikoro', 'ml', (select kid from dex.kind where kind = 'subdivision'), 481),
  ('subdivision:ml-1', 'Kayes', 'ml', (select kid from dex.kind where kind = 'subdivision'), 1212),
  ('subdivision:ml-9', 'Menaka', 'ml', (select kid from dex.kind where kind = 'subdivision'), 1212),
  ('subdivision:se-ab', 'Stockholm', 'se', (select kid from dex.kind where kind = 'subdivision'), 481),
  ('subdivision:no-03', 'Oslo', 'no', (select kid from dex.kind where kind = 'subdivision'), 1212),
  ('subdivision:no-30', 'Viken', 'no', (select kid from dex.kind where kind = 'subdivision'), 1212),
  ('subdivision:fr-ara', 'Auvergne-Rhone-Alpes', 'fr', (select kid from dex.kind where kind = 'subdivision'), 481),
  ('subdivision:fr-idf', 'Ile-de-France', 'fr', (select kid from dex.kind where kind = 'subdivision'), 1212),
  ('wikidata:Q1', 'Not a subdivision', 'iq', (select kid from dex.kind where kind = 'company'), 1212);
insert into dex.org_source (nid, sid, ord)
select nid, 481, 1 from dex.org
 where entity_id in ('subdivision:iq-bg','subdivision:ml-2','subdivision:se-ab','subdivision:fr-ara');
SQL

echo '-- fixture shape'
echo "target src=$(q "select string_agg(distinct src::text, ',') from dex.org where entity_id in ($TARGETS)")"
echo "sibling sid=$(q "select string_agg(distinct os.sid::text, ',') from dex.org_source os join dex.org o on o.nid = os.nid where o.entity_id in ('subdivision:iq-bg','subdivision:ml-2','subdivision:se-ab')")"
test "$(q "select string_agg(distinct src::text, ',') from dex.org where entity_id in ($TARGETS)")" = "1212"
test "$(q "select string_agg(distinct os.sid::text, ',') from dex.org_source os join dex.org o on o.nid = os.nid where o.entity_id in ('subdivision:iq-bg','subdivision:ml-2','subdivision:se-ab','subdivision:fr-ara')")" = "481"

echo '-- old rules'
OLD=$(old_rules)
echo "old rules linked $OLD of 4 targets"
test "$OLD" = "0"
test "$(missing_targets)" = "4"

echo '-- read-only count the new rules would link'
q "select btrim(o.country::text) || '|' ||
          count(*) filter (where o.src = 1212 and exists (
            select 1 from dex.org sib
            join dex.kind sk on sk.kid = sib.kid and sk.kind = 'subdivision'
            join dex.org_source os on os.nid = sib.nid and os.ord = 1 and os.sid = 481
            where sib.nid <> o.nid and sib.country = o.country and sib.entity_id ~ '^subdivision:'
          )) || '|' ||
          count(*) filter (where not (o.src = 1212 and exists (
            select 1 from dex.org sib
            join dex.kind sk on sk.kid = sib.kid and sk.kind = 'subdivision'
            join dex.org_source os on os.nid = sib.nid and os.ord = 1 and os.sid = 481
            where sib.nid <> o.nid and sib.country = o.country and sib.entity_id ~ '^subdivision:'
          )))
     from dex.org o
     join dex.kind k on k.kid = o.kid and k.kind = 'subdivision'
    where o.entity_id ~ '^subdivision:(iq|ml|no)-[a-z0-9]{1,3}$'
      and o.country = substr(o.entity_id, 13, 2)
      and not exists (select 1 from dex.org_source s where s.nid = o.nid)
    group by btrim(o.country::text)
    order by 1"
test "$(q "select count(*) filter (where o.src = 1212 and exists (
            select 1 from dex.org sib
            join dex.kind sk on sk.kid = sib.kid and sk.kind = 'subdivision'
            join dex.org_source os on os.nid = sib.nid and os.ord = 1 and os.sid = 481
            where sib.nid <> o.nid and sib.country = o.country and sib.entity_id ~ '^subdivision:'
          ))
     from dex.org o
     join dex.kind k on k.kid = o.kid and k.kind = 'subdivision'
    where o.entity_id ~ '^subdivision:(iq|ml|no)-[a-z0-9]{1,3}$'
      and o.country = substr(o.entity_id, 13, 2)
      and not exists (select 1 from dex.org_source s where s.nid = o.nid)
      and btrim(o.country::text) = 'no'")" = "0"

echo '-- apply new rules'
run "$M"
echo "$LAST" | grep -q '0022: linked 4 subdivision orgs (iq 2, ml 2, no 0); left 3 not matched by src 1212 and a same-country sibling sid 481'
NEW=$(q "select count(*) from dex.org_source os join dex.org o on o.nid = os.nid where o.entity_id in ($TARGETS) and os.ord = 1 and os.sid = o.src and os.sid = 1212")
echo "new rules linked $NEW of 4 targets"
test "$NEW" = "4"
test "$(missing_targets)" = "0"
echo "cross-country negative (Norway has src 1212, Sweden has sid 481, no Norway sibling does): $(q "select count(*) from dex.org_source os join dex.org o on o.nid = os.nid where o.entity_id in ('subdivision:no-03','subdivision:no-30')") linked"

test "$(q "select count(*) from dex.org_source os join dex.org o on o.nid = os.nid where o.entity_id in ($NEGATIVES)")" = "0"
test "$(q "select count(*) from dex.org_source os join dex.org o on o.nid = os.nid where o.entity_id in ('subdivision:iq-bg','subdivision:ml-2','subdivision:se-ab','subdivision:fr-ara') and os.sid = 481 and os.ord = 1")" = "4"
test "$(q "select count(*) from dex.change where table_name = 'org_source' and action = 'insert'")" = "4"
test "$(q "select count(*) from dex.change")" = "4"
test "$(q "select count(*) from dex.change where before is null and after->>'ord' = '1' and after->>'source_id' = 'fixture-src-1212' and source_id = 'fixture-src-1212' and citation_url = 'https://example.invalid/src-1212' and note like '0022:%'")" = "4"
test "$(q "select count(*) from dex.change where record_id in ($TARGETS)")" = "4"
test "$(q "select count(*) from dex.change where record_id in ($NEGATIVES) or record_id in ('subdivision:iq-bg','subdivision:ml-2','subdivision:se-ab','subdivision:fr-ara')")" = "0"
test "$(q "select count(*) from dex.source")" = "3"
test "$(q "select count(*) from dex.org")" = "13"
test "$(q "select os.sid = o.src and os.sid = 1212 from dex.org_source os join dex.org o on o.nid = os.nid where o.entity_id in ($TARGETS) group by 1")" = "t"

echo '-- rerun is a no-op'
CHANGES_BEFORE=$(q "select count(*) from dex.change")
LINKS_BEFORE=$(q "select count(*) from dex.org_source")
run "$M"
echo "$LAST" | grep -q '0022: linked 0 subdivision orgs (iq 0, ml 0, no 0); left 3 not matched by src 1212 and a same-country sibling sid 481'
test "$(q "select count(*) from dex.change")" = "$CHANGES_BEFORE"
test "$(q "select count(*) from dex.org_source")" = "$LINKS_BEFORE"
test "$(q "select count(*) from dex.org_source os join dex.org o on o.nid = os.nid where o.entity_id in ($NEGATIVES)")" = "0"
test "$(missing_targets)" = "0"
echo "rerun change_rows=$(q "select count(*) from dex.change") org_source_rows=$(q "select count(*) from dex.org_source") (unchanged)"

echo "ok 0022 old=$OLD new=$NEW rerun=noop negatives_unlinked=5"
"${PSQL[@]}" -d postgres -qc "DROP DATABASE $DB;"
