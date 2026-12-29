#!/bin/bash
set -e

redis-server --bind 127.0.0.1 --maxmemory 200mb --maxmemory-policy noeviction --save "" --appendonly no &
REDIS_PID=$!

until redis-cli -h 127.0.0.1 ping >/dev/null 2>&1; do
  sleep 0.2
done

(cd /app/backend && exec bun src/server.ts) &
API_PID=$!

(cd /app/web && PORT=3000 HOSTNAME=0.0.0.0 exec node server.js) &
WEB_PID=$!

trap 'kill $REDIS_PID $API_PID $WEB_PID 2>/dev/null' TERM INT

wait -n $REDIS_PID $API_PID $WEB_PID
kill $REDIS_PID $API_PID $WEB_PID 2>/dev/null || true
exit 1
