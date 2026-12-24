#!/usr/bin/env python3
"""Stream churches_parishes_validated.csv(.gz) into dex_stage.church_parish via psql COPY.

Usage:
    python3 stage_churches_parishes.py churches_parishes_validated.csv.gz | psql "$DATABASE_URL" -v ON_ERROR_STOP=1
"""
import gzip
import sys

COLS = [
    "parish_id", "denomination", "name", "site_type", "rite",
    "address_1", "city", "admin1", "postal_code", "country",
    "lat", "lon", "county_fips", "parent_id", "diocese_method",
    "website", "confidence", "geocode_quality", "flags",
    "source_key", "source_url", "source_license", "as_of",
    "cra_bn", "irs_ein", "osm_url",
]

# text NOT NULL DEFAULT '' columns: empty CSV fields must stay '' rather than NULL.
FORCE_NOT_NULL = [
    "site_type", "rite", "address_1", "city", "admin1", "postal_code",
    "county_fips", "diocese_method", "website", "confidence",
    "geocode_quality", "flags", "cra_bn", "irs_ein", "osm_url",
]

DDL = """CREATE SCHEMA IF NOT EXISTS dex_stage;
DROP TABLE IF EXISTS dex_stage.church_parish;
CREATE TABLE dex_stage.church_parish (
  parish_id       text NOT NULL PRIMARY KEY,
  denomination    text NOT NULL,
  name            text NOT NULL,
  site_type       text NOT NULL DEFAULT '',
  rite            text NOT NULL DEFAULT '',
  address_1       text NOT NULL DEFAULT '',
  city            text NOT NULL DEFAULT '',
  admin1          text NOT NULL DEFAULT '',
  postal_code     text NOT NULL DEFAULT '',
  country         text NOT NULL,
  lat             float8 NOT NULL,
  lon             float8 NOT NULL,
  county_fips     text NOT NULL DEFAULT '',
  parent_id       text NOT NULL,
  diocese_method  text NOT NULL DEFAULT '',
  website         text NOT NULL DEFAULT '',
  confidence      text NOT NULL DEFAULT '',
  geocode_quality text NOT NULL DEFAULT '',
  flags           text NOT NULL DEFAULT '',
  source_key      text NOT NULL,
  source_url      text NOT NULL,
  source_license  text NOT NULL,
  as_of           date NOT NULL,
  cra_bn          text NOT NULL DEFAULT '',
  irs_ein         text NOT NULL DEFAULT '',
  osm_url         text NOT NULL DEFAULT ''
);
"""


def main() -> None:
    if len(sys.argv) < 2:
        sys.stderr.write("usage: stage_churches_parishes.py <churches_parishes_validated.csv[.gz]>\n")
        sys.exit(2)
    path = sys.argv[1]
    sys.stdout.write(DDL)
    sys.stdout.write(
        "COPY dex_stage.church_parish ("
        + ", ".join(COLS)
        + ") FROM STDIN WITH (FORMAT csv, HEADER true, FORCE_NOT_NULL ("
        + ", ".join(FORCE_NOT_NULL)
        + "));\n"
    )
    opener = gzip.open if path.endswith(".gz") else open
    with opener(path, "rt", encoding="utf-8") as f:
        for line in f:
            line = line.replace("\r\n", "\n").replace("\r", "\n")
            if not line.endswith("\n"):
                line += "\n"
            sys.stdout.write(line)
    sys.stdout.write("\\.\n")


if __name__ == "__main__":
    main()
