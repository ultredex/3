#!/usr/bin/env bash
# Local only: apply 0001 to local db ultredex (port 5544, socket /tmp; dex schemas must be absent) and load v3import.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH=$PWD/.mamba/envs/pg/bin:$PATH
P="-h /tmp -p 5544 -U postgres -d ${DB:-ultredex} -v ON_ERROR_STOP=1 -q"
psql $P -f migrations/0001_init.sql
time psql $P -f tools/load_v3.sql
time psql $P -f tools/refresh_profile_map.sql
psql $P -f tools/compact.sql
