#!/bin/bash
# restart the app-fix21 server on 8913 only (local, static). All output goes to logs, so it never holds a pipe open.
for p in $(ss -ltnpH 'sport = :8913' | grep -o 'pid=[0-9]*' | cut -d= -f2 | sort -u); do pp=$(ps -o ppid= -p $p | tr -d ' '); kill $p; [ -n "$pp" ] && ps -o args= -p $pp | grep -q "tsx src/server.ts" && kill $pp; done
sleep 1
cd /workspace/ultredex/app-fix21 && unset DATABASE_URL NEON_DATABASE_URL PGHOST PGUSER PGPASSWORD PGDATABASE && PORT=8913 setsid nohup node_modules/.bin/tsx src/server.ts >/tmp/udx-fix21-8913.log 2>&1 </dev/null &
sleep 4; curl -s -m 5 127.0.0.1:8913/api/health 2>&1 | tee -a /tmp/udx-fix21-8913-restart.log; echo
