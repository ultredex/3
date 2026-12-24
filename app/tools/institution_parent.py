"""Parent object on an exported org profile.

The brand-country walk in export_snapshot.py keeps only company and brand
parents. A campus whose parent is an institution (a system) or a school
district is dropped by that filter, and the walk is not copied onto profiles.
An institution row keeps its dex.org parent_nid link when that is set, and
otherwise one org_relation parent. A parent that is not in the exported set
stays on the row with in_snapshot false, the same object parent_nid already uses.
Other kinds keep the parent_nid link only, so their profiles do not change.
"""

SCHOOL_KINDS = frozenset({"school_unified", "school_elementary", "school_secondary"})
# Organizational parents of any kind. `parent` is only a system or a district:
# a `parent` edge to a county is not the campus's parent organization.
ORG_PARENT_RELATIONS = frozenset({"parent_org", "owned_by", "subsidiary_of"})
PARENT_RELATION = "parent"
_REL_RANK = {"parent_org": 0, "owned_by": 1, "subsidiary_of": 2, "parent": 3}


def institution_parent_sql():
    """Edges that can fill an institution profile parent. Not the brand-country query."""
    rels = ", ".join(repr(r) for r in sorted(ORG_PARENT_RELATIONS | {PARENT_RELATION}))
    return (
        "select r.child_nid c, r.relation rel, p.nid pn, p.entity_id pid, p.name pname, p.kind pkind "
        "from dex.org_relation r "
        "join dex.org_x c on c.nid=r.child_nid "
        "join dex.org_x p on p.nid=r.parent_nid "
        f"where c.kind='institution' and r.relation in ({rels}) "
        "order by r.child_nid, p.nid, r.relation"
    )


def parent_object(parent_id, parent_name, subset_ids):
    if not parent_id:
        return None
    return {"id": parent_id, "name": parent_name, "in_snapshot": parent_id in subset_ids}


def usable_parent_edge(edge):
    rel = edge.get("rel")
    if rel in ORG_PARENT_RELATIONS:
        return True
    kind = edge.get("pkind")
    return rel == PARENT_RELATION and (kind == "institution" or kind in SCHOOL_KINDS)


def _edge_rank(edge):
    kind = edge.get("pkind")
    if kind == "institution":
        kind_rank = 0
    elif kind in SCHOOL_KINDS:
        kind_rank = 1
    else:
        kind_rank = 2
    return (kind_rank, _REL_RANK[edge.get("rel")], edge.get("pn") or 0, edge.get("rel"))


def institution_parent_link(org, edges, subset_ids):
    """Snapshot parent for one org. Non-institutions ignore edges."""
    link = parent_object(org.get("parent_id"), org.get("parent_name"), subset_ids)
    if org.get("kind") != "institution" or link is not None:
        return link
    chosen = None
    for edge in edges or ():
        if not usable_parent_edge(edge):
            continue
        rank = _edge_rank(edge)
        if chosen is None or rank < chosen[0]:
            chosen = (rank, edge)
    if chosen is None:
        return None
    edge = chosen[1]
    return parent_object(edge.get("pid"), edge.get("pname"), subset_ids)
