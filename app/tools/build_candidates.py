#!/usr/bin/env python3
"""Build the Ultrevote top-2 candidate shard.

The shard is a people-directory file: name, state of residence, title,
thumbnail, the public Dex id from the #27 load, and the source citation.
It has no votes, results, shares, parties, or outcomes.

Inputs, all in the repo:
  data/ultrevote-top2-20261119.csv
      the 518 candidates staged by PR #27 (BUILD 202611190732, 2026-11-19)
  app/review/candidate-name-matches.md
      the #27 public ids for name matches and for the new people
  data/ultrevote-top2-20261119-photos.json
      license, credit, and photo source Ultrevote records for a thumb URL

A bioguide on the staged row is the public id bioguide:<id>. The #27
read of branch br-twilight-forest-b41lt5zs found exactly one person for
each of these 175 bioguides, and that person's id was bioguide:<id>.
Name-and-state links and the listed new people use the ids in the review.
Every other row mints cand:uv-<slug> by the same rule as
tools/load_ultrevote_top2.py. Two staged rows share bioguide O000170,
so the shard has one directory row for that person.

  python3 tools/build_candidates.py
  python3 tools/build_candidates.py --check
"""
import csv, gzip, json, re, sys
from pathlib import Path

APP = Path(__file__).resolve().parents[1]
ROOT = APP.parent
CSV = ROOT / "data" / "ultrevote-top2-20261119.csv"
REVIEW = APP / "review" / "candidate-name-matches.md"
PHOTOS = ROOT / "data" / "ultrevote-top2-20261119-photos.json"
IDS = ROOT / "data" / "ultrevote-top2-20261119-ids.csv"
OUT = APP / "public" / "candidates.json"

SOURCE_URL = "https://v3.ge0r9b.workers.dev"
SOURCE_ID = "ultrevote-v3-top2-20261119"
BUILD = "202611190732"
AS_OF = "2026-11-19"
CITE = "Ultrevote v3 top-2 candidates (BUILD 202611190732), fetched 2026-11-19"
NOT_RECORDED = "not recorded"
TITLE_OFFICE = {"U.S. Senator": "us_senate", "Governor": "governor", "President": "us_president"}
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
_BANNED = ("vote", "votes", "winner", "result", "share", "party", "cycle", "outcome", "percent")


def norm_name(name):
    s = name.lower().translate(_ACCENTS)
    s = re.sub(r"[^a-z0-9 ]", "", s)
    s = re.sub(r"\s+", " ", s).strip()
    parts = s.split(" ") if s else []
    while parts and parts[-1] in _SUFFIX:
        parts.pop()
    return " ".join(parts)


def _slug(text):
    s = text.lower().replace("_", "-")
    s = re.sub(r"[^a-z0-9-]", "", s)
    return re.sub(r"-+", "-", s).strip("-")


def _name_slug(name):
    parts = norm_name(name).split()
    if not parts:
        return "unknown"
    return "-".join([parts[-1], *parts[:-1]])


def base_id(row):
    if row["bioguide"]:
        return "bioguide:" + row["bioguide"]
    slug = _slug(row["ultrevote_id"]) if row["ultrevote_id"] else _name_slug(row["name"])
    return "cand:uv-" + slug


def read_csv():
    rows = list(csv.DictReader(CSV.open(encoding="utf-8")))
    if len(rows) != 518:
        raise SystemExit(f"{CSV.name} has {len(rows)} rows, want 518")
    if len({r["name"] for r in rows}) != 518:
        raise SystemExit("staged file has duplicate names")
    for r in rows:
        if r["title"] not in TITLE_OFFICE:
            raise SystemExit(f"unknown title {r['title']!r}")
        if r["state"] and r["state"] not in FIPS:
            raise SystemExit(f"unknown state {r['state']!r}")
        for col in ("fec_id", "ocd_person", "party", "cycle", "votes"):
            if col in r and r[col]:
                raise SystemExit(f"staged file still carries {col}")
    return rows


def _table(text, heading):
    out = {}
    grab = False
    for line in text.splitlines():
        if line.startswith("## "):
            grab = line.startswith(heading)
            continue
        if not grab or not line.startswith("| ") or line.startswith("|---") or line.startswith("| Candidate"):
            continue
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        name, state, title, idcell = cells[0], cells[1], cells[2], cells[3]
        m = re.search(r"`([^`]+)`", idcell)
        if not m:
            raise SystemExit(f"no Dex id in {line}")
        state = "" if state == "—" else state
        out[(name, state, title)] = m.group(1)
    return out


def review_ids(rows):
    text = REVIEW.read_text(encoding="utf-8")
    linked = _table(text, "## Linked by unique name")
    mismatch = _table(text, "## Unique name, state does not agree")
    ambiguous = _table(text, "## Ambiguous name")
    if (len(linked), len(mismatch), len(ambiguous)) != (102, 16, 3):
        raise SystemExit(f"review tables changed: {len(linked)} {len(mismatch)} {len(ambiguous)}")
    presidents = {
        "Joe Biden": "cand:uv-biden-joe",
        "Hillary Clinton": "cand:uv-clinton-hillary",
        "Donald Trump": "cand:uv-trump-donald",
    }
    for name, pid in presidents.items():
        if f"{name} (`{pid}`)" not in text:
            raise SystemExit(f"review no longer records {name} as {pid}")
    assigned = []
    for row in rows:
        key = (row["name"], row["state"], row["title"])
        if row["bioguide"]:
            pid, how = "bioguide:" + row["bioguide"], "bioguide"
        elif key in linked:
            pid, how = linked[key], "name-state"
        elif key in mismatch:
            pid, how = mismatch[key], "name-mismatch"
        elif key in ambiguous:
            pid, how = ambiguous[key], "ambiguous"
        else:
            pid, how = base_id(row), "mint"
        if how in ("mint", "name-mismatch", "ambiguous") and pid != base_id(row):
            raise SystemExit(f"{row['name']} id {pid} is not the #27 mint {base_id(row)}")
        if how == "mint" and row["title"] == "President" and presidents.get(row["name"]) not in (None, pid):
            raise SystemExit(f"president id changed for {row['name']}")
        assigned.append({**row, "person_id": pid, "how": how})
    return assigned


def group(assigned):
    order = []
    buckets = {}
    for row in assigned:
        pid = row["person_id"]
        if pid not in buckets:
            order.append(pid)
            buckets[pid] = []
        buckets[pid].append(row)
    people = []
    for pid in order:
        rows = buckets[pid]
        states = {r["state"] for r in rows}
        if len(states) != 1:
            raise SystemExit(f"{pid} has more than one residence state: {states}")
        state = next(iter(states))
        names = []
        for r in rows:
            if r["name"] not in names:
                names.append(r["name"])
        display = max(names, key=len)
        aliases = [n for n in names if n != display and norm_name(n) != norm_name(display)]
        titles, offices = [], []
        for r in rows:
            if r["title"] not in titles:
                titles.append(r["title"])
                offices.append(TITLE_OFFICE[r["title"]])
        thumbs = [r["thumb_url"] for r in rows if r["thumb_url"]]
        distinct = list(dict.fromkeys(thumbs))
        if len(distinct) > 1:
            raise SystemExit(f"{pid} has more than one thumbnail URL")
        people.append({
            "id": pid,
            "n": display,
            "al": aliases,
            "st": state,
            "sf": FIPS.get(state, ""),
            "titles": titles,
            "o": offices,
            "th": distinct[0] if distinct else "",
            "how": rows[0]["how"] if len({r["how"] for r in rows}) == 1 else "bioguide",
            "rows": len(rows),
        })
    return people


def photo_for(url, photos):
    if not url:
        return None
    rec = photos["by_url"].get(url)
    if not rec:
        return {"lic": NOT_RECORDED, "credit": NOT_RECORDED, "psrc": url, "recorded": False}
    credit = (rec.get("credit") or "").strip()
    license_ = (rec.get("license") or "").strip()
    source = (rec.get("source_url") or "").strip()
    return {
        "lic": license_ or NOT_RECORDED,
        "credit": credit or NOT_RECORDED,
        "psrc": source or url,
        "recorded": bool(license_ or credit or source),
    }


def build_doc(people, photos):
    rows = []
    with_thumb = recorded = not_recorded = 0
    for person in people:
        state = person["st"]
        line = " · ".join(person["titles"] + ([state] if state else []))
        row = {
            "id": person["id"],
            "n": person["n"],
            "st": state or None,
            "sf": person["sf"] or None,
            "titles": person["titles"],
            "o": person["o"],
            "line": line,
            "src": SOURCE_URL,
            "srcn": CITE,
            "asof": AS_OF,
        }
        if person["al"]:
            row["al"] = person["al"]
        if person["th"]:
            meta = photo_for(person["th"], photos)
            row["th"] = person["th"]
            row["lic"] = meta["lic"]
            row["credit"] = meta["credit"]
            row["psrc"] = meta["psrc"]
            with_thumb += 1
            if meta["recorded"]:
                recorded += 1
            else:
                not_recorded += 1
        rows.append(row)
    rows.sort(key=lambda r: (norm_name(r["n"]), r["id"]))
    without = len(rows) - with_thumb
    return {
        "v": 1,
        "source_id": SOURCE_ID,
        "src": SOURCE_URL,
        "build": BUILD,
        "retrieved": AS_OF,
        "photo_src": photos["source"],
        "photo_build": photos["build"],
        "photo_retrieved": photos["retrieved"],
        "candidates": sum(p["rows"] for p in people),
        "people": len(rows),
        "with_thumb": with_thumb,
        "without_thumb": without,
        "without_reason": "The 2026-11-19 Ultrevote top-2 file has no thumb_url on these rows.",
        "license_recorded": recorded,
        "license_not_recorded": not_recorded,
        "license_missing": NOT_RECORDED,
        "rows": rows,
    }, {
        "with_thumb": with_thumb,
        "without": without,
        "recorded": recorded,
        "not_recorded": not_recorded,
    }


def assert_clean(doc):
    blob = json.dumps(doc)
    for word in _BANNED:
        if re.search(rf"\b{word}\b", blob, re.I):
            raise SystemExit(f"shard contains {word!r}")
    ids = [r["id"] for r in doc["rows"]]
    if len(ids) != len(set(ids)):
        raise SystemExit("shard has a repeated Dex id")
    if doc["candidates"] != 518 or doc["people"] != 517:
        raise SystemExit(f"counts {doc['candidates']} candidates, {doc['people']} people")
    if doc["with_thumb"] + doc["without_thumb"] != doc["people"]:
        raise SystemExit("thumbnail counts do not add up")
    if doc["license_recorded"] + doc["license_not_recorded"] != doc["with_thumb"]:
        raise SystemExit("license counts do not add up")


def load_photos():
    photos = json.loads(PHOTOS.read_text(encoding="utf-8"))
    for key in ("source", "build", "retrieved", "by_url"):
        if key not in photos:
            raise SystemExit(f"photo file missing {key}")
    return photos


def write_ids(assigned):
    with IDS.open("w", encoding="utf-8", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=["name", "state", "title", "person_id", "how"])
        w.writeheader()
        for row in assigned:
            w.writerow({
                "name": row["name"], "state": row["state"], "title": row["title"],
                "person_id": row["person_id"], "how": row["how"],
            })


def build(write=True):
    assigned = review_ids(read_csv())
    people = group(assigned)
    doc, counts = build_doc(people, load_photos())
    assert_clean(doc)
    text = json.dumps(doc, ensure_ascii=False, separators=(",", ":"))
    if write:
        write_ids(assigned)
        OUT.write_text(text, encoding="utf-8")
    raw = len(text.encode("utf-8"))
    gz = len(gzip.compress(text.encode("utf-8"), compresslevel=6))
    return doc, counts, raw, gz


def main():
    check = "--check" in sys.argv
    doc, counts, raw, gz = build(write=not check)
    if check:
        current = OUT.read_text(encoding="utf-8")
        fresh = json.dumps(doc, ensure_ascii=False, separators=(",", ":"))
        if current != fresh:
            raise SystemExit("candidates.json does not match the builder")
        ids = list(csv.DictReader(IDS.open(encoding="utf-8")))
        if len(ids) != 518:
            raise SystemExit(f"id file has {len(ids)} rows")
        want = {(r["name"], r["person_id"]) for r in review_ids(read_csv())}
        got = {(r["name"], r["person_id"]) for r in ids}
        if want != got:
            raise SystemExit("id file does not match the #27 assignment")
    print(json.dumps({
        "out": str(OUT),
        "candidates": doc["candidates"],
        "people": doc["people"],
        "with_thumb": counts["with_thumb"],
        "without_thumb": counts["without"],
        "license_recorded": counts["recorded"],
        "license_not_recorded": counts["not_recorded"],
        "bytes": raw,
        "gzip6": gz,
        "check": check,
    }, indent=2))


if __name__ == "__main__":
    main()
