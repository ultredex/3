#!/bin/bash
# udx168: resume a bugs.mjs run that CRASHED (exit != 0, no FAIL lines, uncaught exception: e.g. 'locator.click: Timeout' when
# the renderer stalls, or 'Target page, context or browser has been closed' when WPEWebProcess dies). Finds the bug block that
# was running from the outermost bugs.mjs:LINE frame in the stack (blocks = `if (BUGS.includes("NNN"))` in source order) and
# reruns that block plus every later block of the original list, in a fresh browser. Usage:
#   qa/resume.sh <crashed-log> <engine> <width> [bug-list]   (env UDX_URL, UDX_SHOTS as for bugs.mjs; writes <log%.log>-resume.log)
# Prints "resume <engine> <width> from NNN exit X pass P fail F". Exit 0 only if the resumed part passes with no FAIL.
LOG=$1; E=$2; W=$3; cd "$(dirname "$0")"
BUGS=${4:-${UDX_BUGS:-001,002,003,005,007,008,009,010,018,019,020,021,022,023,024,025,028,029,030,031,032,041,034,035,042,043,044,045,038,040,047,048,049,050,051,052,053,054,055,056,059}}
[ "$(grep -c '^FAIL' $LOG)" -ne 0 ] && { echo "resume $E $W: log has FAIL lines, not a crash; no resume"; exit 1; }
# udx174 (UDX-036): if the resumed run crashes again (exit != 0, no FAIL), resume again from that crash point, up to
# UDX_RESUME_MAX (default 2) attempts in total; each attempt's output is appended to <log>-resume.log (PASS/FAIL counts sum
# over the attempts, a block that crashed is rerun from its start). A hard hang is cut by timeout ${UDX_RESUME_TIMEOUT:-1500} s.
ORDER=$(grep -n 'if (BUGS.includes("' bugs.mjs | sed -E 's/^([0-9]+):.*includes\("([0-9]+)"\).*/\1 \2/')
OUT=${LOG%.log}-resume.log; : > $OUT; SRC=$LOG; N=0; MAX=${UDX_RESUME_MAX:-2}; FROMS=""
WK="LD_LIBRARY_PATH=$(cat /workspace/qa-tools/wkdeps/libpath.txt | tr -d "\n")"
export PLAYWRIGHT_BROWSERS_PATH=/workspace/ms-playwright
while :; do
  LINE=$(grep -oE 'bugs\.mjs:[0-9]+' $SRC | cut -d: -f2 | awk '$1>=58' | tail -1)
  [ -z "$LINE" ] && { echo "resume $E $W: no bugs.mjs frame in $SRC; no resume"; exit 1; }
  FROM=$(echo "$ORDER" | awk -v l=$LINE '$1<=l{b=$2} END{print b}')
  REST=$(echo "$ORDER" | awk -v f=$FROM 'go||$2==f{go=1; print $2}' | while read b; do echo ",$BUGS," | grep -q ",$b," && echo $b; done | paste -sd,)
  N=$((N+1)); FROMS="$FROMS${FROMS:+,}$FROM@$LINE"; T=${LOG%.log}-resume-a$N.tmp
  echo "== resume attempt $N from $FROM (crash at bugs.mjs:$LINE)" >> $OUT
  env $([ $E = webkit ] && echo $WK) UDX_ENGINES=$E UDX_WS=$W UDX_BUGS=$REST timeout ${UDX_RESUME_TIMEOUT:-1500} node bugs.mjs > $T 2>&1; X=$?
  cat $T >> $OUT; F1=$(grep -c '^FAIL' $T); rm -f $T.keep; mv $T ${LOG%.log}-resume-a$N.log
  [ $X -eq 0 ] || [ $F1 -ne 0 ] || [ $N -ge $MAX ] && break
  SRC=${LOG%.log}-resume-a$N.log
done
P=$(grep -c '^PASS' $OUT); F=$(grep -c '^FAIL' $OUT)
echo "resume $E $W from $FROMS attempts $N (last blocks $REST) exit $X pass $P fail $F"
[ $X -eq 0 ] && [ $F -eq 0 ]
