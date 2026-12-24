"""Kind for churches_all.csv rows.

udx046 packs every church: row as kind institution. Migration 0006 gives
that kind to IPEDS colleges, so a church can no longer share it. There is
no church or religious kind in KIND_RANK, topic labels, or the icon map
(the religious topic is the tag tag:religious). The kind is church.

Churches stay in the institution family, same as a school district or a
nonprofit. The Dex filter gains institution/church ("Church"). IPEDS rows
keep dex.kind from the database; this module is only the church CSV.
"""

CHURCH_KIND = "church"
CHURCH_FAMILY = "institution"
CHURCH_SLUG = CHURCH_FAMILY + "/" + CHURCH_KIND
CHURCH_LABEL = "Church"
# Same DEX_ORDER band as institution and nonprofit.
CHURCH_RANK = 6


def church_fields(row):
    """Kind, family, profile label, and topic slugs for one church CSV row."""
    raw = row.get("jurisdiction_kind") or row.get("level") or CHURCH_KIND
    return {
        "kind": CHURCH_KIND,
        "family": CHURCH_FAMILY,
        "kind_label": raw.replace("_", " ").capitalize(),
        "topics": [CHURCH_FAMILY, CHURCH_SLUG],
    }


def church_topic(kind_count):
    """Level-2 Dex filter row. Absent when the export has no church rows."""
    n = kind_count.get(CHURCH_SLUG) or 0
    if not n:
        return None
    return {"slug": CHURCH_SLUG, "label": CHURCH_LABEL, "level": 2, "parent": CHURCH_FAMILY, "n": n}
