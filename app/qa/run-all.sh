#!/bin/bash
# udx.022+: full regression against one port, fresh browser per engine x width (WebKit libstdc++ crash workaround). Logs per run.
# Usage: qa/run-all.sh <build-tag> [port]
# udx.027: then qa/perf.mjs (Chromium, throttled phone, budgets in qa/perf-budgets.json, see PERF.md); the script exits 1 if any
# bugs/qa check fails or a perf budget regresses. UDX_PERF=0 skips perf (e.g. a quick rerun of one width).
TAG=$1; PORT=${2:-8901}; RC=0; L=/workspace/ultredex/logs/$TAG; mkdir -p $L
cd "$(dirname "$0")"
export PLAYWRIGHT_BROWSERS_PATH=/workspace/ms-playwright UDX_URL=http://127.0.0.1:$PORT
WK="LD_LIBRARY_PATH=$(cat /workspace/qa-tools/wkdeps/libpath.txt | tr -d "\n")"
BUGS=${UDX_BUGS:-001,002,003,005,007,008,009,010,018,019,020,021,022,023,024,025,028,029,030,031,032,041,034,035,042,043,044,045,038,040,047,048,049,050,051,052,053,054,055,056,059,L03,L06,L07,L08,L09,L11,L12,L14,L15,L17,L18,L19,L20,L21,L22,L23,L25}
for e in chromium webkit; do
  for w in ${UDX_WIDTHS:-320 390 768 1024 1280}; do
    env $([ $e = webkit ] && echo $WK) UDX_ENGINES=$e UDX_WS=$w UDX_BUGS=$BUGS UDX_SHOTS=$TAG node bugs.mjs > $L/bugs-$e-$w.log 2>&1
    X=$?
    echo "bugs $e $w exit $X pass $(grep -c '^PASS' $L/bugs-$e-$w.log) fail $(grep -c '^FAIL' $L/bugs-$e-$w.log)"
    # udx168: a crash (exit != 0, no FAIL line: renderer stall 'locator.click: Timeout' or WebProcess death 'Target page ...
    # closed') is resumed once from the crashed block in a fresh browser (qa/resume.sh); the gate is the resumed part's result
    if [ $X -ne 0 ] && [ "$(grep -c '^FAIL' $L/bugs-$e-$w.log)" = 0 ]; then ./resume.sh $L/bugs-$e-$w.log $e $w "$BUGS"; X=$?; fi
    [ $X -ne 0 ] && RC=1
  done
  env $([ $e = webkit ] && echo $WK) UDX_ENGINE=$e UDX_SHOTS=$TAG/qa node qa.mjs > $L/qa-$e.log 2>&1
  X=$?; [ $X -ne 0 ] && RC=1
  echo "qa $e exit $X pass $(grep -c '^PASS' $L/qa-$e.log) fail $(grep -c '^FAIL' $L/qa-$e.log)"
done
if [ "${UDX_PERF:-1}" != 0 ]; then
  UDX_PERF_OUT=$L/perf.json node perf.mjs > $L/perf.log 2>&1
  X=$?; [ $X -ne 0 ] && RC=1
  echo "perf exit $X pass $(grep -c '^PASS' $L/perf.log) warn $(grep -c '^WARN' $L/perf.log) fail $(grep -c '^FAIL' $L/perf.log)"
fi
echo DONE rc=$RC
exit $RC
