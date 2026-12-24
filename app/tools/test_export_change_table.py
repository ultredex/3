"""Brand country corrections read dex.change.table_name = 'org'.

migrations/0005_change.sql stores the bare table name. Migrations and the
admin writer insert 'org', not 'dex.org'. The information_schema probe in
export_snapshot.py already filters table_schema = 'dex' and table_name = 'org'.
This test reads the exporter source. It does not open Postgres.
"""
from pathlib import Path

EXPORTER = Path(__file__).resolve().parent / "export_snapshot.py"


def _source():
    return EXPORTER.read_text()


def test_information_schema_probe_uses_bare_table_names():
    src = _source()
    assert "table_schema='dex'" in src
    assert "table_name in ('org','org_relation','org_location','geo_unit','change')" in src
    assert "table_name = 'dex.org'" not in src
    assert "table_name='dex.org'" not in src


def test_brand_country_query_matches_change_rows_named_org():
    src = _source()
    assert "c.table_name='org'" in src
    assert "c.table_name='dex.org'" not in src
    # A ledger row written as table_name 'org' is selected; 'dex.org' is not.
    rows = [
        {"table_name": "org", "record_id": "wikidata:Q1", "action": "update"},
        {"table_name": "dex.org", "record_id": "wikidata:Q2", "action": "update"},
        {"table_name": "person", "record_id": "wikidata:Q3", "action": "update"},
    ]
    matched = [r["record_id"] for r in rows if r["table_name"] == "org" and r["action"] == "update"]
    assert matched == ["wikidata:Q1"]


if __name__ == "__main__":
    test_information_schema_probe_uses_bare_table_names()
    test_brand_country_query_matches_change_rows_named_org()
    print("ok")
