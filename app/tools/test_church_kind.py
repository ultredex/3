"""Churches export as kind church. None stay kind institution.

Live udx046 search/dex has 365 church: rows and 365 kind=institution rows,
and those two sets are the same rows. IPEDS colleges are company or
nonprofit there. This checks the exporter mapping, not a live fetch.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from church_kind import (CHURCH_FAMILY, CHURCH_KIND, CHURCH_LABEL, CHURCH_RANK,
                         CHURCH_SLUG, church_fields, church_topic)

ROOT = Path(__file__).resolve().parents[2]
LIVE_CHURCH_ROWS = 365


def _row(jid, kind="", level=""):
    return {"church_id": jid, "jurisdiction_kind": kind, "level": level, "denomination": "episcopal"}


def test_church_rows_are_kind_church():
    samples = [
        _row("church:tec-pennsylvania", "diocese", "diocese"),
        _row("church:rcc", "", "denomination"),
        _row("church:province", "ecclesiastical_province", "province"),
        _row("church:bare"),
    ]
    batch = [_row(f"church:{i}", "diocese" if i % 3 == 0 else "", "province" if i % 5 == 0 else "") for i in range(LIVE_CHURCH_ROWS)]
    rows = samples + batch
    kinds = []
    for row in rows:
        fields = church_fields(row)
        kinds.append(fields["kind"])
        assert fields["kind"] == CHURCH_KIND
        assert fields["family"] == CHURCH_FAMILY
        assert fields["topics"] == [CHURCH_FAMILY, CHURCH_SLUG]
        assert "institution" not in (fields["kind"],)
        assert CHURCH_SLUG != "institution/institution"
    assert kinds.count(CHURCH_KIND) == len(rows)
    assert "institution" not in kinds
    assert church_fields(samples[0])["kind_label"] == "Diocese"
    assert church_fields(samples[2])["kind_label"] == "Ecclesiastical province"
    assert church_fields(samples[3])["kind_label"] == "Church"


def test_church_filter_is_its_own_kind():
    counts = {"institution/institution": 2450, CHURCH_SLUG: LIVE_CHURCH_ROWS, "institution/nonprofit": 549}
    topic = church_topic(counts)
    assert topic == {"slug": CHURCH_SLUG, "label": CHURCH_LABEL, "level": 2, "parent": CHURCH_FAMILY, "n": LIVE_CHURCH_ROWS}
    assert church_topic({"institution/institution": 2450}) is None
    assert counts["institution/institution"] == 2450


def test_exporter_does_not_hardcode_church_as_institution():
    text = (Path(__file__).resolve().parent / "export_snapshot.py").read_text()
    start = text.index("# r2s churches")
    end = text.index("# ---------------------------------------------------------------- People")
    block = text[start:end]
    assert "church_fields(r)" in block
    assert "institution" not in block
    assert '"kind": o["kind"]' in text
    assert '"k": o["kind"]' in text
    assert "CHURCH_KIND: 6" in text
    assert church_topic({CHURCH_SLUG: 1})["parent"] == "institution"


def test_kind_rank_lists_church_with_institution():
    main = (ROOT / "app/src/web/main.ts").read_text()
    app = (ROOT / "app/public/app.js").read_text()
    assert f"institution: 6, church: {CHURCH_RANK}, nonprofit: 6" in main
    assert f"institution:6,church:{CHURCH_RANK},nonprofit:6" in app
    assert CHURCH_RANK == 6


if __name__ == "__main__":
    test_church_rows_are_kind_church()
    test_church_filter_is_its_own_kind()
    test_exporter_does_not_hardcode_church_as_institution()
    test_kind_rank_lists_church_with_institution()
    print("ok", LIVE_CHURCH_ROWS, "church rows ->", CHURCH_KIND)
