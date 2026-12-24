#!/bin/bash
# usage: ttfb.sh URL N -> median/p90 of curl time_starttransfer and time_total (ms); new TLS connection per sample
U=$1; N=${2:-30}
for i in $(seq $N); do curl -s -o /dev/null -H 'accept-encoding: br, gzip' -w '%{time_starttransfer} %{time_total} %{size_download}\n' "$U"; done | python3 -c "
import sys,statistics as st
r=[l.split() for l in sys.stdin]; a=sorted(float(x[0])*1000 for x in r); b=sorted(float(x[1])*1000 for x in r); n=len(a)
p=lambda v,q: v[min(n-1,int(round(q*(n-1))))]
print('%s n=%d ttfb_med=%.0f ttfb_p90=%.0f total_med=%.0f total_p90=%.0f bytes=%s'%('$U',n,st.median(a),p(a,.9),st.median(b),p(b,.9),r[0][2]))"
