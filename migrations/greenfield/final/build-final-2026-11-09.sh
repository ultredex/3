# Local-only rebuild of the finalized Ultredex payload (never Neon). Source $D (default udx_next2_20261104) -> $S (default udx_final_20261109).
set -euo pipefail
export PATH=/workspace/ultredex/.mamba/envs/pg/bin:$PATH PGHOST=${PGHOST:-/tmp} PGPORT=${PGPORT:-5544} PGUSER=${PGUSER:-postgres}
export D=${D:-udx_next2_20261104} S=${S:-udx_final_20261109}
cd "$(dirname "$0")/.."
createdb "$S"
psql -d "$S" -v ON_ERROR_STOP=1 -q -f bootstrap-greenfield-draft-2026-11-08.sql
bash load_scratch-v2-2026-11-08.sh
(cd viewwork && psql -d "$S" -v ON_ERROR_STOP=1 -q -f view-layer-draft-2026-11-08.sql && bash load_extras.sh)
psql -d "$S" -v ON_ERROR_STOP=1 -f final/trim-2026-11-09.sql
pg_dump -d "$S" -Fc -Z zstd:19 --no-owner --no-privileges -f "final/$S.dump"
psql -d "$S" -At -f preflight/postflight-hash.sql | grep -P '\t' | sort > final/manifest-final-2026-11-09.tsv
