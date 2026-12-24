"""An institution keeps its parent organization in the snapshot.

The brand-country query keeps only company and brand parents, so a campus
whose parent is a system (institution) or a district (school_*) loses that
edge. parent_nid is still exported. A missing parent_nid is filled from
org_relation for institution rows only. A parent outside the exported set
stays, with in_snapshot false.
"""
import json
import shutil
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from institution_parent import institution_parent_link, institution_parent_sql

# Exported rows. school:9999990 is a non-PA district, so it is not in the subset.
# wikidata:Q15 is a non-US company and is not in the subset either.
ORGS = [
    {"nid": 1, "id": "ipeds:100001", "kind": "institution", "name": "State System", "parent_id": None, "parent_name": None},
    {"nid": 2, "id": "ipeds:100002", "kind": "institution", "name": "State Campus", "parent_id": "ipeds:100001", "parent_name": "State System"},
    {"nid": 3, "id": "ipeds:100003", "kind": "institution", "name": "Branch Campus", "parent_id": None, "parent_name": None},
    {"nid": 4, "id": "ipeds:100004", "kind": "institution", "name": "District Campus", "parent_id": None, "parent_name": None},
    {"nid": 5, "id": "ipeds:100005", "kind": "institution", "name": "Lone College", "parent_id": None, "parent_name": None},
    {"nid": 12, "id": "ipeds:100006", "kind": "institution", "name": "Overseas Campus", "parent_id": "wikidata:Q15", "parent_name": "Foreign Owner"},
    {"nid": 14, "id": "ipeds:100007", "kind": "institution", "name": "Corporate Campus", "parent_id": None, "parent_name": None},
    {"nid": 6, "id": "wikidata:Q10", "kind": "company", "name": "Acme Stores", "parent_id": "wikidata:Q11", "parent_name": "Acme Parent"},
    {"nid": 7, "id": "wikidata:Q11", "kind": "company", "name": "Acme Parent", "parent_id": None, "parent_name": None},
    {"nid": 8, "id": "wikidata:Q12", "kind": "company", "name": "Solo Co", "parent_id": None, "parent_name": None},
    {"nid": 9, "id": "wikidata:Q13", "kind": "brand", "name": "Acme Brand", "parent_id": "wikidata:Q11", "parent_name": "Acme Parent"},
    {"nid": 11, "id": "wikidata:Q14", "kind": "nonprofit", "name": "A Fund", "parent_id": "wikidata:Q11", "parent_name": "Acme Parent"},
    {"nid": 10, "id": "school:9999990", "kind": "school_unified", "name": "Out of State District", "parent_id": None, "parent_name": None},
]
SUBSET = {o["id"] for o in ORGS if o["id"] != "school:9999990"}
EDGES = {
    2: [{"c": 2, "rel": "parent_org", "pn": 1, "pid": "ipeds:100001", "pname": "State System", "pkind": "institution"}],
    3: [
        {"c": 3, "rel": "parent", "pn": 10, "pid": "school:9999990", "pname": "Out of State District", "pkind": "school_unified"},
        {"c": 3, "rel": "parent_org", "pn": 1, "pid": "ipeds:100001", "pname": "State System", "pkind": "institution"},
        {"c": 3, "rel": "parent", "pn": 20, "pid": "county:42003", "pname": "Allegheny", "pkind": "county"},
    ],
    4: [{"c": 4, "rel": "parent", "pn": 10, "pid": "school:9999990", "pname": "Out of State District", "pkind": "school_unified"}],
    5: [{"c": 5, "rel": "parent", "pn": 20, "pid": "county:42003", "pname": "Allegheny", "pkind": "county"}],
    8: [{"c": 8, "rel": "parent_org", "pn": 7, "pid": "wikidata:Q11", "pname": "Acme Parent", "pkind": "company"}],
    9: [{"c": 9, "rel": "brand_of", "pn": 7, "pid": "wikidata:Q11", "pname": "Acme Parent", "pkind": "company"}],
    14: [{"c": 14, "rel": "parent_org", "pn": 7, "pid": "wikidata:Q11", "pname": "Acme Parent", "pkind": "company"}],
}

# The brand-country filter (export_snapshot.py, company/brand parents only).
BRAND_PARENT_RELATIONS = frozenset({"parent_org", "brand_of", "owned_by", "subsidiary_of"})
BRAND_PARENT_KINDS = frozenset({"company", "brand"})


def brand_filter_keeps(edge):
    return edge["rel"] in BRAND_PARENT_RELATIONS and edge["pkind"] in BRAND_PARENT_KINDS


def links(use_edges):
    out = {}
    for o in ORGS:
        edges = EDGES.get(o["nid"]) if use_edges else ()
        out[o["id"]] = institution_parent_link(o, edges, SUBSET)
    return out


def test_institution_keeps_system_and_district():
    before, after = links(False), links(True)
    assert before["ipeds:100003"] is None
    assert after["ipeds:100003"] == {"id": "ipeds:100001", "name": "State System", "in_snapshot": True}
    assert before["ipeds:100004"] is None
    assert after["ipeds:100004"] == {"id": "school:9999990", "name": "Out of State District", "in_snapshot": False}
    # parent_nid already set: the relation does not replace it
    assert before["ipeds:100002"] == after["ipeds:100002"] == {
        "id": "ipeds:100001", "name": "State System", "in_snapshot": True}
    # parent outside the exported set stays, same shape
    assert before["ipeds:100006"] == after["ipeds:100006"] == {
        "id": "wikidata:Q15", "name": "Foreign Owner", "in_snapshot": False}
    # a company parent_org is a real parent, and the brand walk never copied it onto the campus
    assert before["ipeds:100007"] is None
    assert after["ipeds:100007"] == {"id": "wikidata:Q11", "name": "Acme Parent", "in_snapshot": True}
    # a county `parent` edge is not the campus's organization
    assert before["ipeds:100005"] is None and after["ipeds:100005"] is None
    inst = [o["id"] for o in ORGS if o["kind"] == "institution"]
    n_before = sum(before[i] is not None for i in inst)
    n_after = sum(after[i] is not None for i in inst)
    assert (n_before, n_after) == (2, 5)
    dropped = []
    for edges in EDGES.values():
        for e in edges:
            org = next(o for o in ORGS if o["nid"] == e["c"])
            if org["kind"] == "institution" and not brand_filter_keeps(e):
                dropped.append(e["pid"])
    assert "ipeds:100001" in dropped and "school:9999990" in dropped


def test_other_kinds_unchanged():
    before, after = links(False), links(True)
    diff = []
    for o in ORGS:
        if o["kind"] == "institution":
            continue
        if before[o["id"]] != after[o["id"]]:
            diff.append({"id": o["id"], "kind": o["kind"], "before": before[o["id"]], "after": after[o["id"]]})
    assert diff == []
    # a company known only through parent_org does not gain a parent from this fix
    assert before["wikidata:Q12"] is None and after["wikidata:Q12"] is None
    assert after["wikidata:Q10"] == {"id": "wikidata:Q11", "name": "Acme Parent", "in_snapshot": True}
    assert after["wikidata:Q13"] == {"id": "wikidata:Q11", "name": "Acme Parent", "in_snapshot": True}
    assert after["wikidata:Q14"] == {"id": "wikidata:Q11", "name": "Acme Parent", "in_snapshot": True}
    assert after["school:9999990"] is None


def _psql(sql, db="inst_parent_test"):
    res = subprocess.run(
        ["psql", "-d", db, "-qAt", "-v", "ON_ERROR_STOP=1", "-f", "-"],
        input=sql, capture_output=True, text=True)
    if res.returncode:
        raise RuntimeError(res.stderr.strip()[:2000])
    return [line for line in res.stdout.splitlines() if line.strip()]


def test_local_postgres_matches_fixture():
    """Same fixture in local Postgres. Skips when no local server is reachable."""
    if shutil.which("psql") is None:
        print("local postgres: skipped (no psql)")
        return
    probe = subprocess.run(["psql", "-d", "postgres", "-qAt", "-c", "select 1"], capture_output=True, text=True)
    if probe.returncode:
        print("local postgres: skipped (no local connection)")
        return
    _psql("drop database if exists inst_parent_test", db="postgres")
    _psql("create database inst_parent_test", db="postgres")
    _psql("""
create schema dex;
create table dex.org_x (nid int primary key, entity_id text, kind text, name text, country text, parent_nid int);
create table dex.org_relation (child_nid int, parent_nid int, relation text);
insert into dex.org_x (nid, entity_id, kind, name, country, parent_nid) values
 (1,'ipeds:100001','institution','State System','us',null),
 (2,'ipeds:100002','institution','State Campus','us',1),
 (3,'ipeds:100003','institution','Branch Campus','us',null),
 (4,'ipeds:100004','institution','District Campus','us',null),
 (5,'ipeds:100005','institution','Lone College','us',null),
 (6,'wikidata:Q10','company','Acme Stores','us',7),
 (7,'wikidata:Q11','company','Acme Parent','us',null),
 (8,'wikidata:Q12','company','Solo Co','us',null),
 (9,'wikidata:Q13','brand','Acme Brand','us',7),
 (10,'school:9999990','school_unified','Out of State District','us',null),
 (11,'wikidata:Q14','nonprofit','A Fund','us',7),
 (12,'ipeds:100006','institution','Overseas Campus','us',13),
 (13,'wikidata:Q15','company','Foreign Owner','de',null),
 (14,'ipeds:100007','institution','Corporate Campus','us',null),
 (20,'county:42003','county','Allegheny','us',null);
insert into dex.org_relation (child_nid, parent_nid, relation) values
 (2,1,'parent_org'),
 (3,10,'parent'),
 (3,1,'parent_org'),
 (3,20,'parent'),
 (4,10,'parent'),
 (5,20,'parent'),
 (8,7,'parent_org'),
 (9,7,'brand_of'),
 (14,7,'parent_org');
""")
    old = _psql("""
select c.nid::text
 from dex.org_relation r
 join dex.org_x c on c.nid=r.child_nid
 join dex.org_x p on p.nid=r.parent_nid
 where c.kind='institution'
   and r.relation in ('parent_org','brand_of','owned_by','subsidiary_of')
   and p.kind in ('company','brand')
 order by c.nid
""")
    # The company/brand filter keeps only the corporate campus. System and district edges are dropped.
    assert old == ["14"]
    loaded = [json.loads(line) for line in _psql(
        "select row_to_json(t) from (" + institution_parent_sql() + ") t")]
    by_child = {}
    for row in loaded:
        by_child.setdefault(row["c"], []).append(row)
    assert set(by_child) == {2, 3, 4, 5, 14}
    parents = {}
    for line in _psql("""
select o.nid::text || '|' || coalesce(par.entity_id,'') || '|' || coalesce(par.name,'')
 from dex.org_x o left join dex.org_x par on par.nid=o.parent_nid
"""):
        nid, pid, pname = line.split("|", 2)
        parents[int(nid)] = (pid or None, pname or None)
    def count(use_edges):
        n = 0
        for o in ORGS:
            if o["kind"] != "institution":
                continue
            pid, pname = parents[o["nid"]]
            org = dict(o, parent_id=pid, parent_name=pname)
            edges = by_child.get(o["nid"]) if use_edges else ()
            if institution_parent_link(org, edges, SUBSET):
                n += 1
        return n
    assert (count(False), count(True)) == (2, 5)
    print("local postgres: institution rows with a parent before 2 after 5; brand filter kept institution children [14]")


if __name__ == "__main__":
    test_institution_keeps_system_and_district()
    test_other_kinds_unchanged()
    test_local_postgres_matches_fixture()
    before, after = links(False), links(True)
    inst = [o for o in ORGS if o["kind"] == "institution"]
    print("institution rows with a parent:",
          sum(before[o["id"]] is not None for o in inst), "->",
          sum(after[o["id"]] is not None for o in inst))
    for o in ORGS:
        if o["kind"] == "institution":
            continue
        assert before[o["id"]] == after[o["id"]]
    print("other kinds parent diff: 0")
    print("ok")
