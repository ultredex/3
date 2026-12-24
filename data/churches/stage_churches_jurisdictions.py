#!/usr/bin/env python3
"""Emit SQL to populate dex_stage.church_jurisdiction from validated CSV or CSV.GZ files.

With no arguments, reads the canonical jurisdiction CSVs next to this script:
  rcc/jurisdictions_rcc.csv
  anglican/jurisdictions_anglican.csv
"""
import csv
import gzip
import sys
from pathlib import Path


def sql_str(val: str) -> str:
    if val is None or val == "":
        return "NULL"
    return "'" + val.replace("'", "''") + "'"


def sql_num(val: str) -> str:
    if val is None or val == "":
        return "NULL"
    return str(float(val))


def sql_date(val: str) -> str:
    if val is None or val == "":
        return "NULL"
    return f"DATE '{val}'"


def default_paths() -> list[Path]:
    root = Path(__file__).resolve().parent
    return [
        root / "rcc/jurisdictions_rcc.csv",
        root / "anglican/jurisdictions_anglican.csv",
    ]


def emit_rows(path: Path, batch: list[str]) -> list[str]:
    opener = gzip.open if path.suffix == ".gz" else open
    with opener(path, "rt", encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        for r in reader:
            vals = (
                f"({sql_str(r['church_id'])}, {sql_str(r['level'])}, {sql_str(r['denomination'])}, "
                f"{sql_str(r['jurisdiction_kind'])}, {sql_str(r['rite'])}, {sql_str(r['name'])}, "
                f"{sql_str(r['parent_id'])}, {sql_str(r['country'])}, {sql_str(r['address'])}, "
                f"{sql_str(r['city'])}, {sql_str(r['admin1'])}, {sql_num(r['lat'])}, {sql_num(r['lon'])}, "
                f"{sql_str(r['website'])}, {sql_str(r['source_url'])}, {sql_date(r['as_of_date'])}, "
                f"{sql_date(r['valid_from'])}, {sql_date(r['valid_to'])}, {sql_str(r['notes'])})"
            )
            batch.append(vals)
            if len(batch) >= 100:
                print("INSERT INTO dex_stage.church_jurisdiction VALUES\n" + ",\n".join(batch) + ";")
                batch = []
    return batch


def main() -> None:
    paths = [Path(arg) for arg in sys.argv[1:]] or default_paths()

    print("CREATE SCHEMA IF NOT EXISTS dex_stage;")
    print("DROP TABLE IF EXISTS dex_stage.church_jurisdiction;")
    print("""CREATE TABLE dex_stage.church_jurisdiction (
  church_id text PRIMARY KEY,
  level text NOT NULL,
  denomination text NOT NULL,
  jurisdiction_kind text NOT NULL,
  rite text,
  name text NOT NULL,
  parent_id text,
  country text NOT NULL,
  address text,
  city text,
  admin1 text,
  lat double precision,
  lon double precision,
  website text,
  source_url text NOT NULL,
  as_of_date date NOT NULL,
  valid_from date,
  valid_to date,
  notes text
);""")

    batch: list[str] = []
    for path in paths:
        batch = emit_rows(path, batch)
    if batch:
        print("INSERT INTO dex_stage.church_jurisdiction VALUES\n" + ",\n".join(batch) + ";")


if __name__ == "__main__":
    main()
