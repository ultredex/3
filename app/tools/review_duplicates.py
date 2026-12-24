"""Duplicate-people review (data review only; nothing is merged).
Groups person profiles in a snapshot (1) by exact display name + role state and (2) by a shared FEC id (UDX-006):
any FEC id that appears on more than one person, on the profile's identifiers or on a candidacy row's source id.
Writes review/duplicate-people.csv/.md.
Usage: python3 tools/review_duplicates.py [DV]   (default: dataset_version in public/current.json)"""
import collections, csv, difflib, glob, hashlib, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DV = sys.argv[1] if len(sys.argv) > 1 else (lambda c: c.get("dv") or c.get("dataset_version"))(json.load(open(f"{ROOT}/public/current.json")))
D = f"{ROOT}/public/snap/{DV}/"
M = json.load(open(glob.glob(D + "manifest.*.json")[0]))
shard_cache = {}


def prof(i):
    h = hashlib.sha1(i.encode()).hexdigest()[:2]
    if h not in shard_cache:
        shard_cache[h] = json.load(open(D + M["shards"][h]))
    return shard_cache[h][i]


people = json.load(open(glob.glob(D + "search/people.*.json")[0]))
OFFICE = {"us_house": "U.S. House", "us_senate": "U.S. Senate"}
by = collections.defaultdict(list)
P = {}
for e in people:
    p = prof(e["i"])
    P[p["id"]] = p
    for st in sorted({r.get("state") for r in p.get("roles", []) if r.get("state")}):
        by[(p["name"], st)].append(p["id"])
groups = [(k, sorted(v)) for k, v in sorted(by.items()) if len(v) > 1]


def fec_ids(p):
    return [v for k, v in sorted(p["ids"].items(), key=lambda kv: (len(kv[0]), kv[0])) if re.fullmatch(r"fec(_\d+)?", k)]


def role_fec(r):
    return [x for x in (r.get("fec_ids") or [r.get("fec_id")]) if x]


# (2) shared FEC id groups (udx.013, UDX-006): one group per FEC id held by more than one person
held = collections.defaultdict(lambda: collections.defaultdict(set))  # fec id -> person -> {"profile", "source row", "name_state row"}
for i, p in P.items():
    for x in fec_ids(p):
        held[x][i].add("profile")
    for r in p["roles"]:
        for x in role_fec(r):
            held[x][i].add("name_state row" if r.get("fec_match") == "name_state" else "source row")
shared = {x: h for x, h in sorted(held.items()) if len(h) > 1}


def surname(n):
    return re.sub(r"[^a-z]", "", (n or "").lower().replace(" jr", "").split(",")[0].split()[-1] if n else "")


def shared_pattern(x, h):
    ids = sorted(h)
    names = [P[i]["name"] for i in ids]
    if any("name_state row" in h[i] and "profile" not in h[i] for i in ids):
        return "id from a name_state source row (another candidate's id; not on the profile since udx.013)"
    sim = min(difflib.SequenceMatcher(None, surname(a), surname(b)).ratio() for a in names for b in names)
    kinds = "member vs FEC-only candidate" if any(i.startswith("bioguide:") for i in ids) and any(i.startswith("fec:") for i in ids) else "two profiles"
    if sim >= 0.75:
        return f"{kinds}, same FEC id, name spelling variant"
    return f"{kinds}, same FEC id, different names (source row likely carries another candidate's id)"


def pattern(ids):
    ps = [P[i] for i in ids]
    if any(i.startswith("cand:") for i in ids) and any(i.startswith("fec:") for i in ids):
        return "FEC vs Senate-manifest candidate"
    if any(i.startswith("bioguide:") for i in ids) and any(i.startswith("fec:") for i in ids):
        return "member vs FEC-only candidate"
    if any(i.startswith("bioguide:") for i in ids) and all(i.startswith("bioguide:") for i in ids):
        return "two bioguide ids"
    seen = collections.Counter(x for p in ps for x in set(fec_ids(p)))
    if any(n > 1 for n in seen.values()):
        return "shared FEC id on two profiles"
    if any(r.get("fec_ids") for p in ps for r in p["roles"]):
        return "split multi-ID FEC cell, no shared id"
    if all(i.startswith("fec:") for i in ids):
        return "FEC re-issued candidate ID"
    return "other"


ALL = [("name_state", (name, st), ids, pattern(ids), {st}) for (name, st), ids in groups]
for x, h in shared.items():
    sts = {r.get("state") for i in h for r in P[i]["roles"] if x in role_fec(r)} or {r.get("state") for i in h for r in P[i]["roles"]}
    names = " / ".join(dict.fromkeys(P[i]["name"] for i in sorted(h)))
    ALL.append(("shared_fec", (names, "/".join(sorted(s for s in sts if s))), sorted(h), shared_pattern(x, h), sts, x))

rows, pats, md, kinds = [], collections.Counter(), [], collections.Counter()
for g, grp in enumerate(ALL, 1):
    kind, (name, st), ids, pat, sts = grp[:5]
    xid = grp[5] if len(grp) > 5 else ""
    kinds[kind] += 1
    pats[pat] += 1
    cyc = []
    for i in ids:
        p = P[i]
        srcs = " | ".join(s["name"] for s in p.get("sources", []))
        for r in p["roles"]:
            if r.get("state") not in sts:
                continue
            term = r["role"] == "office_term"
            when = f"{r.get('from')}–{r.get('to')}" if term else str(r.get("cycle") or "")
            src = ("people/congress_member_terms.csv" if term else
                   "r2s-copy/senate_photos_manifest.csv" if i.startswith("cand:") else "people/congress_candidates_source.csv")
            rows.append([g, p["name"] if kind == "shared_fec" else name, r.get("state") or "", i, p["ids"].get("bioguide", ""), "; ".join(fec_ids(p)),
                         "member term" if term else r["role"], OFFICE.get(r["office"], r["office"]), r.get("district") or "",
                         when, r.get("party_raw") or r.get("party") or "", src, srcs, kind, xid,
                         "; ".join(role_fec(r)) if not term else "", r.get("fec_match") or ""])
            cyc.append(f"{OFFICE.get(r['office'], r['office'])}{' ' + r['district'] if r.get('district') else ''} {when}")
    md.append(f"| {g} | {'shared FEC `' + xid + '`' if xid else 'name + state'} | {name} | {st} | " + "<br>".join(f"`{i}`" for i in ids) + f" | {'; '.join(sorted(set(cyc)))} | {pat} |")

os.makedirs(f"{ROOT}/review", exist_ok=True)
with open(f"{ROOT}/review/duplicate-people.csv", "w", newline="") as f:
    w = csv.writer(f)
    w.writerow("group,name,state,person_id,bioguide,fec_id,role,office,district,cycle_or_term,party,row_source,profile_sources,group_by,shared_fec_id,row_fec_id,row_fec_match".split(","))
    w.writerows(rows)
bad = [i for i in P if "," in i or " " in i]
n_name, n_fec = kinds["name_state"], kinds["shared_fec"]
rows_name = sum(1 for r in rows if r[13] == "name_state")
with open(f"{ROOT}/review/duplicate-people.md", "w") as f:
    f.write(f"""# Duplicate people review (data review only, not a build)

Source: snapshot `public/snap/{DV}` ({len(P):,} people), built from the People Oct 20 CSVs. Regenerated after udx.013 (UDX-005: FEC ids only from a person's own source cell) with the UDX-006 shared-FEC-id grouping. There are **{len(ALL)} groups and {len(rows)} role rows** in `duplicate-people.csv`, one row per person id × role in the group's state(s):
- **By exact display name + role state:** {n_name} groups, {rows_name} rows.
- **By a shared FEC id (UDX-006):** {n_fec} groups, {len(rows) - rows_name} rows. An id counts when it is on more than one person, either in the profile's identifiers or as a candidacy row's source id. Since udx.013, {sum(1 for h in shared.values() if sum('profile' in v for v in h.values()) > 1)} of these ids appear on more than one profile.

Regenerate with `python3 tools/review_duplicates.py [DV]`. `tools/check_fec_ids.py` fails if an FEC id sits on more than one profile without being listed here.

**Nothing was merged, by name or by id.** FIX-003 only joins a split FEC cell onto a profile that already carries one of that cell's ids, an id match taken from the source row itself. Since udx.013, a person's extra FEC ids (fec_2, fec_3) come only from that person's own split cell. A source row joined by `name_state` adds none, and its id stays on the candidacy row (`row_fec_match` = name_state).

Malformed person ids (containing `,` or a space): **{len(bad)}**.

Columns:
- `group`, `name`, `state`, `person_id`, `bioguide`
- `fec_id`: all FEC ids on the profile, separated by `; `
- `role`: member term or candidacy
- `office`, `district`, `cycle_or_term`, `party`
- `row_source`: the file that row came from
- `profile_sources`: all sources on that profile
- `group_by`: `name_state` or `shared_fec`
- `shared_fec_id`
- `row_fec_id`: the candidacy row's own source id(s)
- `row_fec_match`: `name_state` when the source joined the row to a bioguide id by name

## Pattern counts

""" + "\n".join(f"- {k}: {v}" for k, v in pats.most_common()) + """

## Groups

| # | Grouped by | Name | State | Ids | Office · cycles | Pattern |
|---|---|---|---|---|---|---|
""" + "\n".join(md) + """

## Notes

- **Split multi-ID FEC cell, no shared id.** The row's ids were split (FIX-003) but match none of the other profile's ids. These are probably FEC re-issued ids; confirming them needs an FEC candidate crosswalk.
- **Senate-manifest candidates** without a bioguide id get `cand:<candidate_id>` ids, so they can never match an `fec:` id for the same person.
- **Shared FEC id, name spelling variant** (for example Norcross/Norcoss and Sherrill/Sherril). The 2022 or 2024 FEC list misspells the name, so that row did not join the member's bioguide id. These are probably one person; nothing is merged until it's confirmed.
- **Shared FEC id, different names** (for example Preston Nouri carrying Glenn Thompson's H8PA05071). The source row probably carries another candidate's id. It's listed for review; the snapshot does not change it.
- **Id from a name_state source row.** The source joined a row to a member by name, but the row's FEC id belongs to another candidate (UDX-005). Since udx.013 the id is no longer on that member's profile; it remains only on the candidacy row as source data.
""")
print(DV, "people", len(P), "groups", len(ALL), "rows", len(rows), "name_state groups", n_name, "rows", rows_name,
      "shared_fec groups", n_fec, "rows", len(rows) - rows_name, dict(pats), "malformed", len(bad))
