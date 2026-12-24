#!/usr/bin/env python3
"""Load Ultrevote 2016–2026 top-2 people into dex.person.

Stores only a directory row: name, stated residence, title, and a profile
thumbnail. Residence is the race state (null when the row has no state).
Title is an affiliation (us_senate, governor, us_president) with no party,
cycle, status, vote, or outcome. Thumbnails are attached only for a
public-domain United States Congress portrait, and an existing thumbnail
is left in place.

Matching, in order:
  1. bioguide ident or person_id bioguide:<id>  -> link, no new person
  2. one normalized name whose role state includes the race state -> link
  3. otherwise insert cand:uv-<slug>, or bioguide:<id> when that id is free

Normalized name: lowercase, the accent fold below, punctuation removed,
trailing jr/sr/ii/iii/iv/vi/v removed. Ambiguous names and unique names
whose state does not agree are inserted and listed; they are not merged.
fec: person ids are never rewritten.

The script talks only to a local Postgres socket. It does not take a host,
so it cannot be pointed at Neon.

    python3 tools/load_ultrevote_top2.py --db ultredex_candidates \\
        --review app/review/candidate-name-matches.md
"""
import argparse, csv, os, re, subprocess, sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_CSV = ROOT / "data" / "ultrevote-top2-20261119.csv"
SOURCE_ID = "ultrevote-v3-top2-20261119"
SOURCE_URL = "https://v3.ge0r9b.workers.dev"
BATCH = SOURCE_ID
AS_OF = "2026-11-19"
TITLE_OFFICE = {"U.S. Senator": "us_senate", "Governor": "governor", "President": "us_president"}
OFFICE_RANK = {"governor": 1, "us_senate": 2, "us_president": 3}
FIPS = {
    "AL": "01", "AK": "02", "AZ": "04", "AR": "05", "CA": "06", "CO": "08", "CT": "09",
    "DE": "10", "DC": "11", "FL": "12", "GA": "13", "HI": "15", "ID": "16", "IL": "17",
    "IN": "18", "IA": "19", "KS": "20", "KY": "21", "LA": "22", "ME": "23", "MD": "24",
    "MA": "25", "MI": "26", "MN": "27", "MS": "28", "MO": "29", "MT": "30", "NE": "31",
    "NV": "32", "NH": "33", "NJ": "34", "NM": "35", "NY": "36", "NC": "37", "ND": "38",
    "OH": "39", "OK": "40", "OR": "41", "PA": "42", "RI": "44", "SC": "45", "SD": "46",
    "TN": "47", "TX": "48", "UT": "49", "VT": "50", "VA": "51", "WA": "53", "WV": "54",
    "WI": "55", "WY": "56",
}
_ACCENTS = str.maketrans({
    "á": "a", "à": "a", "ä": "a", "é": "e", "è": "e", "ë": "e",
    "í": "i", "ì": "i", "ï": "i", "ó": "o", "ò": "o", "ö": "o",
    "ú": "u", "ù": "u", "ü": "u", "ñ": "n", "ç": "c",
    "’": "'", "‘": "'", "“": '"', "”": '"', "–": "-", "—": "-",
})
_SUFFIX = {"iii", "ii", "iv", "vi", "jr", "sr", "v"}
_CONGRESS = re.compile(
    r"^https://unitedstates\.github\.io/images/congress/(?:original|225x275|450x550)/([A-Z][0-9]{6})\.jpg$"
)
SOURCE_NOTES = (
    "Live Ultrevote v3 baked packs on https://v3.ge0r9b.workers.dev "
    "(site title Ultrevote US v3, BUILD 202611190732), fetched 2026-11-19. "
    "Packs: /senate-contests/, /governor/candidates/, and the presidential names in /v2/ui.js. "
    "One directory row per person. "
    "State of residence is the statewide race state, stored as person_role.state_fips on an "
    "affiliation row (office us_senate, governor, or us_president). It is the stated residence "
    "for this load, not a verified street address. Rows with no race state, including "
    "presidential-only names, have a null state_fips. "
    "Dates on the source, the person, and dex.change are the 2026-11-19 fetch date of the "
    "directory row, not an election year. "
    "No votes, results, vote shares, party shares, outcomes, parties, cycles, or election years "
    "are stored. "
    "A thumbnail is attached only when the URL is a public-domain United States Congress portrait "
    "(unitedstates.github.io, license pd), rewritten to the 225x275 size already used in dex.image. "
    "The portrait stays an external URL; it is not copied into the repo, the worker assets, or R2. "
    "An existing thumbnail is kept. Any other thumbnail URL, including Ultrevote-hosted files, "
    "is omitted because its license is not known to be public domain, US-government, or CC0. "
    "An existing person is linked, not duplicated, when the bioguide matches, or when the "
    "normalized name matches exactly one person and that person's role state includes the race "
    "state. Other name matches are new people and are listed for review. Existing duplicate "
    "people are not merged and fec: person ids are not re-keyed."
)


def norm_name(name):
    s = name.lower().translate(_ACCENTS)
    s = re.sub(r"[^a-z0-9 ]", "", s)
    s = re.sub(r"\s+", " ", s).strip()
    parts = s.split(" ") if s else []
    while parts and parts[-1] in _SUFFIX:
        parts.pop()
    return " ".join(parts)


def pd_thumb(url):
    """Congress portrait at the directory's 225x275 size, or None."""
    m = _CONGRESS.match(url or "")
    if not m:
        return None
    return f"https://unitedstates.github.io/images/congress/225x275/{m.group(1)}.jpg"


def _slug(text):
    s = text.lower().replace("_", "-")
    s = re.sub(r"[^a-z0-9-]", "", s)
    return re.sub(r"-+", "-", s).strip("-")


def _name_slug(name):
    parts = norm_name(name).split()
    if not parts:
        return "unknown"
    return "-".join([parts[-1], *parts[:-1]])


def quote(v):
    if v is None:
        return "NULL"
    return "'" + str(v).replace("'", "''") + "'"


def psql(db, sql, tuples=False):
    env = os.environ.copy()
    env.pop("PGHOST", None)
    env.pop("PGHOSTADDR", None)
    env.pop("DATABASE_URL", None)
    cmd = ["sudo", "-u", "postgres", "psql", "-h", "/var/run/postgresql", "-d", db,
           "-v", "ON_ERROR_STOP=1", "-X", "-q"]
    if tuples:
        cmd += ["-At", "-F", "\t"]
    proc = subprocess.run(cmd, input=sql, text=True, capture_output=True, env=env)
    if proc.returncode != 0:
        sys.stderr.write(proc.stderr)
        sys.stderr.write(proc.stdout)
        raise SystemExit(f"psql exited {proc.returncode}")
    return proc.stdout


def check_norms():
    expect = {
        "Will Boyd Jr.": "will boyd",
        "Joe O’Dea": "joe odea",
        "Douglas V Mastriano": "douglas v mastriano",
        "Angus S. King, Jr.": "angus s king",
        "Ben Ray Luján": "ben ray lujan",
        '"Jamie" Davis': "jamie davis",
        "Mary “MJ” Hegar": "mary mj hegar",
        "Kevin J. O’Connor": "kevin j oconnor",
        "O'Rourke": "orourke",
        "Gary Chambers Jr": "gary chambers",
        "JD Vance": "jd vance",
    }
    for raw, want in expect.items():
        got = norm_name(raw)
        if got != want:
            raise SystemExit(f"norm_name({raw!r}) = {got!r}, want {want!r}")
    if pd_thumb("https://v3.ge0r9b.workers.dev/img/biden.jpg") is not None:
        raise SystemExit("Ultrevote thumbnail was treated as public domain")
    if pd_thumb("https://unitedstates.github.io/images/congress/original/A000376.jpg") != \
            "https://unitedstates.github.io/images/congress/225x275/A000376.jpg":
        raise SystemExit("congress thumbnail was not rewritten to 225x275")


class Person:
    def __init__(self, person_id, name, source_id, has_thumb, bios, states):
        self.person_id = person_id
        self.name = name
        self.source_id = source_id or ""
        self.has_thumb = has_thumb
        self.bios = set(bios)
        self.states = set(states)
        self.pending = False
        self.office = None
        self.state_fips = None
        self.thumb = None
        self.bioguide = ""


def load_index(db):
    raw = psql(db, """
select p.person_id, p.name, coalesce(p.source_id, ''), (p.thumb_image_id is not null)::int,
       coalesce((select string_agg(distinct i.value, ',') from dex.person_ident i
                 where i.pid = p.pid and i.scheme = 'bioguide'), ''),
       coalesce((select string_agg(distinct trim(r.state_fips), ',') from dex.person_role r
                 where r.pid = p.pid and r.state_fips is not null), '')
from dex.person p
order by p.person_id
""", tuples=True)
    people = []
    by_id = {}
    by_bio = defaultdict(list)
    by_name = defaultdict(list)
    for line in raw.splitlines():
        if not line.strip():
            continue
        pid, name, source, thumb, bios, states = line.split("\t")
        person = Person(
            pid, name, source, thumb == "1",
            [b for b in bios.split(",") if b],
            [s for s in states.split(",") if s],
        )
        if pid.startswith("bioguide:"):
            person.bios.add(pid.split(":", 1)[1])
        people.append(person)
        by_id[pid] = person
        for b in person.bios:
            by_bio[b].append(person)
        by_name[norm_name(name)].append(person)
    return people, by_id, by_bio, by_name


def counts(db):
    raw = psql(db, """
select (select count(*) from dex.person),
       (select count(*) from dex.person where thumb_image_id is not null),
       (select count(*) from dex.image where pid is not null and role = 'photo')
""", tuples=True).strip()
    people, thumbs, photos = raw.split("\t")
    return int(people), int(thumbs), int(photos)


def read_csv(path):
    rows = list(csv.DictReader(path.open(encoding="utf-8")))
    if not rows:
        raise SystemExit(f"{path} is empty")
    names = [r["name"] for r in rows]
    if len(names) != len(set(names)):
        raise SystemExit("staged file has duplicate names")
    for r in rows:
        if r["title"] not in TITLE_OFFICE:
            raise SystemExit(f"unknown title {r['title']!r} for {r['name']}")
        if r["state"] and r["state"] not in FIPS:
            raise SystemExit(f"unknown state {r['state']!r} for {r['name']}")
        for col in ("fec_id", "ocd_person", "source_url", "party", "cycle", "votes"):
            if col in r and r[col]:
                raise SystemExit(f"{path} still carries {col}")
    return rows


def base_id(row):
    """Stable id before collision suffixes. Bioguide wins when this row has one."""
    if row["bioguide"]:
        return "bioguide:" + row["bioguide"]
    slug = _slug(row["ultrevote_id"]) if row["ultrevote_id"] else _name_slug(row["name"])
    return "cand:uv-" + slug


def mint_id(row, by_id):
    pid = base_id(row)
    owner = by_id.get(pid)
    # Our own earlier row keeps its id. A different person forces a suffix.
    if owner is None or owner.source_id == SOURCE_ID:
        return pid
    if row["state"]:
        pid2 = f"{pid}-{row['state'].lower()}"
        if pid2 not in by_id or by_id[pid2].source_id == SOURCE_ID:
            return pid2
    n = 2
    while f"{pid}-{n}" in by_id and by_id[f"{pid}-{n}"].source_id != SOURCE_ID:
        n += 1
    return f"{pid}-{n}"


def remember(person, by_id, by_bio, by_name):
    by_id[person.person_id] = person
    for b in person.bios:
        if person not in by_bio[b]:
            by_bio[b].append(person)
    key = norm_name(person.name)
    if person not in by_name[key]:
        by_name[key].append(person)


def classify(rows, by_id, by_bio, by_name):
    """Return decision dicts. Updates the index so a later row can link to one inserted earlier."""
    out = []
    for row in rows:
        bio = row["bioguide"]
        office = TITLE_OFFICE[row["title"]]
        state_fips = FIPS.get(row["state"], "")
        thumb = pd_thumb(row["thumb_url"])
        hits = by_bio.get(bio, []) if bio else []
        how = "bioguide" if hits else ""
        if not hits:
            named = list(by_name.get(norm_name(row["name"]), []))
            if len(named) == 1 and state_fips and state_fips in named[0].states:
                hits = named
                how = "name-state"
            else:
                proposed = mint_id(row, by_id)
                existing = by_id.get(proposed)
                if existing and existing.source_id == SOURCE_ID:
                    hits = [existing]
                    how = "reload"
                else:
                    reason = ""
                    if len(named) > 1:
                        reason = "ambiguous-name"
                    elif len(named) == 1:
                        reason = "name-state-mismatch"
                    person = Person(proposed, row["name"], SOURCE_ID, bool(thumb),
                                    [bio] if bio else [], [state_fips] if state_fips else [])
                    person.pending = True
                    person.office = office
                    person.state_fips = state_fips
                    person.thumb = thumb or ""
                    person.bioguide = bio
                    remember(person, by_id, by_bio, by_name)
                    out.append({
                        "action": "insert", "how": reason or "no-match", "row": row,
                        "person": person, "hits": named, "thumb": thumb,
                    })
                    continue
        person = hits[0]
        if len(hits) > 1 and how == "bioguide":
            # More than one row owns this bioguide. Do not guess which one.
            proposed = mint_id(row, by_id)
            created = Person(proposed, row["name"], SOURCE_ID, bool(thumb), [], [state_fips] if state_fips else [])
            created.pending = True
            created.office = office
            created.state_fips = state_fips
            created.thumb = thumb or ""
            remember(created, by_id, by_bio, by_name)
            out.append({
                "action": "insert", "how": "ambiguous-bioguide", "row": row,
                "person": created, "hits": hits, "thumb": thumb,
            })
            continue
        if person.pending and OFFICE_RANK[office] > OFFICE_RANK.get(person.office, 0):
            person.office = office
            person.state_fips = state_fips
        action = "already" if person.source_id == SOURCE_ID and not person.pending else (
            "already" if person.pending else "link")
        # A row inserted earlier in this same load is "already", not a pre-existing link.
        if person.pending:
            action = "already"
        attach = thumb if (action == "link" and not person.has_thumb and thumb) else None
        if attach:
            person.has_thumb = True
            person.thumb = attach
        out.append({
            "action": action, "how": how, "row": row, "person": person,
            "hits": hits, "thumb": attach,
        })
    return out


def sql_for(decisions):
    inserts = [d for d in decisions if d["action"] == "insert"]
    attaches = [d for d in decisions if d["action"] == "link" and d["thumb"]]
    lines = [
        "begin;",
        "insert into dex.country (iso2, name) values ('us', 'United States') on conflict do nothing;",
        "insert into dex.license (license_id, name, commercial_ok, attribution_required, share_alike)",
        "values ('pd', 'Public domain (including U.S. government works)', true, false, false)",
        "on conflict do nothing;",
        "insert into dex.id_scheme (scheme, label, pattern, url_template) values",
        "('bioguide', 'Congress Bioguide id', '^[A-Z][0-9]{6}$', 'https://bioguide.congress.gov/search/bio/{v}')",
        "on conflict do nothing;",
        "insert into dex.source (source_id, title, publisher, url, retrieved_at, notes) values (",
        f"{quote(SOURCE_ID)},",
        "'Ultrevote v3 top-2 candidates (U.S. Senate, Governor, President)',",
        "'Ultrevote',",
        f"{quote(SOURCE_URL)},",
        f"{quote(AS_OF)},",
        f"{quote(SOURCE_NOTES)})",
        "on conflict (source_id) do nothing;",
    ]
    if inserts:
        lines.append(
            "create temp table _new (person_id text, name text, office text, state_fips text, "
            "bioguide text, thumb_url text) on commit drop;"
        )
        lines.append("insert into _new (person_id, name, office, state_fips, bioguide, thumb_url) values")
        vals = []
        for d in inserts:
            p = d["person"]
            vals.append("(" + ", ".join([
                quote(p.person_id), quote(p.name), quote(p.office),
                quote(p.state_fips or None), quote(p.bioguide or None), quote(p.thumb or None),
            ]) + ")")
        lines.append(",\n".join(vals) + ";")
        lines.append(f"""
insert into dex.person (person_id, name, country, valid_from, source_id, updated_at)
select person_id, name, 'us', {quote(AS_OF)}::date, {quote(SOURCE_ID)}, {quote(AS_OF)}::timestamptz
from _new order by person_id;
insert into dex.person_ident (scheme, value, pid)
select 'bioguide', n.bioguide, p.pid
from _new n join dex.person p using (person_id)
where n.bioguide is not null
on conflict (scheme, value) do nothing;
insert into dex.person_role (pid, role_type, office, state_fips, source_id)
select p.pid, 'affiliation', n.office, n.state_fips, {quote(SOURCE_ID)}
from _new n join dex.person p using (person_id);
insert into dex.image (pid, role, url, license_id, attribution, source_url, public, is_trademark, retrieved_at)
select p.pid, 'photo', n.thumb_url, 'pd',
       'Official photograph, United States Congress (public domain)',
       n.thumb_url, true, false, {quote(AS_OF)}::date
from _new n join dex.person p using (person_id)
where n.thumb_url is not null;
update dex.person p set thumb_image_id = i.image_id
from dex.image i
where i.pid = p.pid and i.role = 'photo' and p.thumb_image_id is null
  and p.person_id in (select person_id from _new);
""")
    if attaches:
        lines.append("create temp table _att (person_id text, url text) on commit drop;")
        lines.append("insert into _att (person_id, url) values")
        lines.append(",\n".join(
            f"({quote(d['person'].person_id)}, {quote(d['thumb'])})" for d in attaches
        ) + ";")
        lines.append(f"""
insert into dex.image (pid, role, url, license_id, attribution, source_url, public, is_trademark, retrieved_at)
select p.pid, 'photo', a.url, 'pd',
       'Official photograph, United States Congress (public domain)',
       a.url, true, false, {quote(AS_OF)}::date
from _att a join dex.person p using (person_id)
where p.thumb_image_id is null;
update dex.person p set thumb_image_id = i.image_id, updated_at = {quote(AS_OF)}::timestamptz
from _att a, dex.image i
where p.person_id = a.person_id and i.pid = p.pid and i.url = a.url and i.role = 'photo'
  and p.thumb_image_id is null;
""")
    if inserts:
        # Dated change log. 0001 uses subject/op; 0005 uses table_name/record_id/action.
        lines.append(f"""
do $chg$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'dex' and table_name = 'change' and column_name = 'subject'
  ) then
    insert into dex.change (effective, subject, op, before, after, source_id, batch)
    select {quote(AS_OF)}::date, n.person_id, 'insert', null,
           jsonb_build_object('name', n.name, 'office', n.office, 'state_fips', n.state_fips,
                              'thumb', n.thumb_url),
           {quote(SOURCE_ID)}, {quote(BATCH)}
    from _new n;
  elsif exists (
    select 1 from information_schema.columns
    where table_schema = 'dex' and table_name = 'change' and column_name = 'table_name'
  ) then
    insert into dex.change (table_name, record_id, action, before, after, source_id, note)
    select 'person', n.person_id, 'insert', null,
           jsonb_build_object('name', n.name, 'office', n.office, 'state_fips', n.state_fips,
                              'thumb', n.thumb_url),
           {quote(SOURCE_ID)}, 'directory row; no election data'
    from _new n;
  end if;
end
$chg$;
""")
    lines.append("""
-- rows from this source carry no party, cycle, status, or challenge code
do $chk$
begin
  if exists (
    select 1 from dex.person_role r
    where r.source_id = '""" + SOURCE_ID + """'
      and (r.party is not null or r.cycle is not null or r.status is not null
           or r.incumbent_challenge is not null)
  ) then
    raise exception 'ultrevote load wrote election fields';
  end if;
  if exists (
    select 1 from dex.image i
    join dex.person p on p.pid = i.pid
    where p.source_id = '""" + SOURCE_ID + """'
      and (i.license_id is distinct from 'pd'
           or i.url not like 'https://unitedstates.github.io/images/congress/225x275/%.jpg')
  ) then
    raise exception 'ultrevote load wrote a thumbnail that is not a public-domain congress portrait';
  end if;
end
$chk$;
commit;
""")
    return "\n".join(lines)


_USPS = {v: k for k, v in FIPS.items()}


def _states(states):
    labels = [_USPS.get(s, s) for s in sorted(states)]
    return ", ".join(labels) if labels else "—"


def _hits_text(hits):
    parts = []
    for h in hits:
        parts.append(f"`{h.person_id}` ({h.name}; {_states(h.states)})")
    return "; ".join(parts)


def write_review(path, decisions, summary):
    linked = [d for d in decisions if d["action"] == "link" and d["how"] == "name-state"]
    mismatch = [d for d in decisions if d["action"] == "insert" and d["how"] == "name-state-mismatch"]
    ambiguous = [d for d in decisions if d["action"] == "insert" and d["how"] == "ambiguous-name"]
    lines = []
    a = lines.append
    a("# Ultrevote top-2 name matches")
    a("")
    a("Name-only and ambiguous matches between the staged Ultrevote top-2 file and existing `dex.person` rows. Bioguide matches are linked and are not listed one by one. Nothing here was merged, and no `fec:` id was re-keyed.")
    a("")
    a("The counts below are from `tools/load_ultrevote_top2.py` against a local Postgres built from `migrations/0001_init.sql`. The existing people in that database are the bioguide matches and the name hits found by a read-only query of Neon branch `br-twilight-forest-b41lt5zs` (`churches-readonly-check`, a copy of production `br-sparkling-river-b445pvqb`). Production was not written.")
    a("")
    a("The state test uses each Dex person's `person_role.state_fips` values. The candidate state is the race state, which this load stores as the stated residence. A blank race state does not agree with any Dex state.")
    a("")
    a("Normalized name: lowercase, accents folded, punctuation removed, trailing suffix (jr, sr, ii, iii, iv, vi, v) removed.")
    a("")
    a("## Counts from this load")
    a("")
    a(f"- Staged rows: {summary['rows']}")
    a(f"- New people: {summary['inserted']}")
    a(f"- Linked to an existing person: {summary['linked_rows']} rows, {summary['linked_people']} people (bioguide {summary['linked_bioguide']}, name and state {summary['linked_name']})")
    a(f"- Thumbnails attached: {summary['thumbs_attached']}")
    a(f"- Existing thumbnails kept: {summary['thumbs_kept']}")
    a(f"- Thumbnail URLs omitted (license not public domain, US-government, or CC0): {summary['thumbs_skipped']}")
    a("")
    a("No votes, results, vote shares, party shares, outcomes, or election years are stored.")
    a("")
    a(f"## Linked by unique name and agreeing state ({len(linked)})")
    a("")
    a("| Candidate | State | Title | Dex person | Dex name | Dex states |")
    a("|---|---|---|---|---|---|")
    for d in sorted(linked, key=lambda d: d["row"]["name"].lower()):
        h = d["person"]
        a(f"| {d['row']['name']} | {d['row']['state'] or '—'} | {d['row']['title']} | `{h.person_id}` | {h.name} | {_states(h.states)} |")
    a("")
    a(f"## Unique name, state does not agree ({len(mismatch)})")
    a("")
    a("A new person was created. The existing row was not changed.")
    a("")
    a("| Candidate | State | Title | New person | Existing Dex person | Existing name | Existing states |")
    a("|---|---|---|---|---|---|---|")
    for d in sorted(mismatch, key=lambda d: d["row"]["name"].lower()):
        h = d["hits"][0]
        a(f"| {d['row']['name']} | {d['row']['state'] or '—'} | {d['row']['title']} | `{d['person'].person_id}` | `{h.person_id}` | {h.name} | {_states(h.states)} |")
    a("")
    a(f"## Ambiguous name ({len(ambiguous)})")
    a("")
    a("Each name matched two existing rows. A new person was created. The two existing rows were not merged.")
    a("")
    a("| Candidate | State | Title | New person | Existing rows |")
    a("|---|---|---|---|---|")
    for d in sorted(ambiguous, key=lambda d: d["row"]["name"].lower()):
        a(f"| {d['row']['name']} | {d['row']['state'] or '—'} | {d['row']['title']} | `{d['person'].person_id}` | {_hits_text(d['hits'])} |")
    a("")
    a("## Thumbnails")
    a("")
    a(f"{summary['thumbs_attached']} thumbnail(s) were attached by this load. "
      f"{summary['thumbs_kept']} linked people already had a thumbnail and it was kept, including existing bioguide portraits. "
      f"{summary['thumbs_skipped']} staged thumbnail URL(s) were left off because the URL is not a public-domain Congress portrait. "
      "Ultrevote-hosted files (`v3.ge0r9b.workers.dev`) are in that omitted set.")
    a("")
    presidents = [d for d in decisions if d["action"] == "insert" and not d["row"]["state"] and d["row"]["title"] == "President"]
    if presidents:
        a("## Presidential rows with no race state")
        a("")
        a("These rows have no state, so they cannot pass the state test, and their normalized names did not match a Dex person. They were added as new people: "
          + ", ".join(f"{d['row']['name']} (`{d['person'].person_id}`)" for d in presidents)
          + ".")
        a("")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def summarize(rows, decisions):
    inserted = [d for d in decisions if d["action"] == "insert"]
    linked = [d for d in decisions if d["action"] == "link"]
    skipped = 0
    kept = 0
    attached = 0
    for d in decisions:
        url = d["row"]["thumb_url"]
        if d["action"] == "insert" and d["person"].thumb:
            attached += 1
        elif d["action"] == "link" and d["thumb"]:
            attached += 1
        elif d["action"] == "link" and d["person"].has_thumb and url:
            kept += 1
        elif url and not pd_thumb(url) and d["action"] in ("insert", "link"):
            skipped += 1
        elif url and pd_thumb(url) and d["action"] == "link" and d["person"].has_thumb:
            kept += 1
    # The kept counter double-counts when has_thumb and a pd url. Recompute simply.
    kept = len({d["person"].person_id for d in linked if d["person"].has_thumb and not d["thumb"]})
    attached = sum(1 for d in decisions if (d["action"] == "insert" and d["person"].thumb) or (d["action"] == "link" and d["thumb"]))
    skipped = sum(1 for d in decisions if d["row"]["thumb_url"] and not pd_thumb(d["row"]["thumb_url"]) and d["action"] in ("insert", "link", "already"))
    return {
        "rows": len(rows),
        "inserted": len(inserted),
        "linked_rows": len(linked),
        "linked_people": len({d["person"].person_id for d in linked}),
        "linked_bioguide": sum(1 for d in linked if d["how"] == "bioguide"),
        "linked_name": sum(1 for d in linked if d["how"] == "name-state"),
        "already": sum(1 for d in decisions if d["action"] == "already"),
        "thumbs_attached": attached,
        "thumbs_kept": kept,
        "thumbs_skipped": skipped,
        "name_mismatch": sum(1 for d in inserted if d["how"] == "name-state-mismatch"),
        "ambiguous": sum(1 for d in inserted if d["how"] == "ambiguous-name"),
        "no_match": sum(1 for d in inserted if d["how"] == "no-match"),
    }


def main():
    check_norms()
    ap = argparse.ArgumentParser(description="Load Ultrevote top-2 people into a local dex database")
    ap.add_argument("--db", required=True, help="local Postgres database name")
    ap.add_argument("--csv", type=Path, default=DEFAULT_CSV)
    ap.add_argument("--review", type=Path, help="write the name-match review markdown")
    ap.add_argument("--dry-run", action="store_true", help="classify and report; do not write")
    args = ap.parse_args()
    if not re.fullmatch(r"[A-Za-z0-9_]+", args.db):
        raise SystemExit("database name must be a local identifier")
    rows = read_csv(args.csv)
    before = counts(args.db)
    _, by_id, by_bio, by_name = load_index(args.db)
    decisions = classify(rows, by_id, by_bio, by_name)
    summary = summarize(rows, decisions)
    if not args.dry_run:
        psql(args.db, sql_for(decisions))
        after = counts(args.db)
    else:
        after = before
    if args.review:
        write_review(args.review, decisions, summary)
    print(f"before people={before[0]} thumbs={before[1]} photos={before[2]}")
    print(f"after people={after[0]} thumbs={after[1]} photos={after[2]}")
    print(
        f"rows={summary['rows']} new_people={summary['inserted']} "
        f"linked_rows={summary['linked_rows']} linked_people={summary['linked_people']} "
        f"linked_bioguide={summary['linked_bioguide']} linked_name={summary['linked_name']} "
        f"already={summary['already']} "
        f"name_mismatch={summary['name_mismatch']} ambiguous={summary['ambiguous']} "
        f"no_match={summary['no_match']} "
        f"thumbs_attached={summary['thumbs_attached']} thumbs_kept={summary['thumbs_kept']} "
        f"thumbs_skipped={summary['thumbs_skipped']}"
    )
    if not args.dry_run and after[0] - before[0] != summary["inserted"]:
        raise SystemExit("person count delta does not match new people")


if __name__ == "__main__":
    main()
