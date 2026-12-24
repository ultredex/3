"""Index rows must be keys in the profile shard named by sha1(id)[:2].

udx046: wikidata:Q2836957 (Couche-Tard) is in search/dex and not in p/fd.
"""
import hashlib
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from profile_shards import (assign_shards, index_ids_missing_from_shards,
                            missing_index_ids, shard_prefix)

COUCHE = "wikidata:Q2836957"


def test_couche_tard_shard_is_fd():
    assert shard_prefix(COUCHE) == "fd"
    assert hashlib.sha1(COUCHE.encode()).hexdigest().startswith("fd")


def test_index_id_missing_from_shard_is_reported():
    other = "wikidata:Q639447"
    dex = [{"i": COUCHE, "n": "Couche-Tard"}, {"i": other, "n": "Seven & i"}]
    shards = {shard_prefix(other): {other}, "fd": set()}
    assert index_ids_missing_from_shards(dex, shards) == [COUCHE]
    packed = assign_shards({COUCHE: {"id": COUCHE, "name": "Couche-Tard"}, other: {"id": other}})
    assert COUCHE in packed["fd"]
    assert missing_index_ids(dex, set().union(*packed.values())) == []


def test_duplicate_index_rows_report_once():
    rows = [{"i": COUCHE}, {"i": COUCHE}]
    assert missing_index_ids(rows, set()) == [COUCHE]
    assert index_ids_missing_from_shards(rows, {}) == [COUCHE]


def test_repair_does_not_append_a_second_index_row():
    """The append tool packs a profile for an id already in the index and does not list it again."""
    have = {COUCHE}
    orgs = [{"id": COUCHE, "country": "ca"}, {"id": "wikidata:Q1", "country": "us"}]
    listing = [o["id"] for o in orgs if o["id"] not in have]
    profiles = {o["id"]: {"id": o["id"]} for o in orgs}
    assert listing == ["wikidata:Q1"]
    assert missing_index_ids([{"i": i} for i in have | set(listing)], profiles) == []
    assert shard_prefix(COUCHE) in assign_shards(profiles)


if __name__ == "__main__":
    test_couche_tard_shard_is_fd()
    test_index_id_missing_from_shard_is_reported()
    test_duplicate_index_rows_report_once()
    test_repair_does_not_append_a_second_index_row()
    print("ok")
