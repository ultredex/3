"""Profile-shard ids for the Dex snapshot.

Search rows and person rows open a profile from p/<sha1(id)[:2]>.json. The same
id has to be a key in that object. udx046 shipped wikidata:Q2836957 (Couche-Tard)
in search/dex and not in p/fd, because an append treated "already in the index"
as exported and never packed the profile.
"""
import collections
import hashlib


def shard_prefix(entity_id):
    """First two hex chars of SHA-1(utf-8 id). Matches the app's sha1hex(id).slice(0, 2)."""
    return hashlib.sha1(entity_id.encode()).hexdigest()[:2]


def assign_shards(profiles):
    """hh -> {id: profile}. One bucket per prefix; the id is the object key."""
    shards = collections.defaultdict(dict)
    for pid, rec in profiles.items():
        shards[shard_prefix(pid)][pid] = rec
    return shards


def missing_index_ids(rows, present):
    """Index rows whose id is not a profile key. Each id once, in row order."""
    have = present if isinstance(present, set) else set(present)
    missing, seen = [], set()
    for row in rows:
        i = row["i"] if isinstance(row, dict) else row
        if i in have or i in seen:
            continue
        seen.add(i)
        missing.append(i)
    return missing


def index_ids_missing_from_shards(rows, keys_by_prefix):
    """rows: dex or people index. keys_by_prefix: shard hh -> set of profile ids."""
    missing, seen = [], set()
    for row in rows:
        i = row["i"] if isinstance(row, dict) else row
        if i in seen:
            continue
        seen.add(i)
        keys = keys_by_prefix.get(shard_prefix(i))
        if not keys or i not in keys:
            missing.append(i)
    return missing
