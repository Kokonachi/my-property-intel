#!/bin/bash
# kv_landed.py mudah (resumable). After 3x HTTP 429 it stops; this loop waits 30 min and resumes. Never on a challenge page.
cd "$(dirname "$0")/.."
for n in $(seq 1 12); do
  echo "=== pass $n $(date '+%F %T') ==="
  /workspace/.scrapevenv/bin/python -u kv_landed.py mudah > /tmp/landed_pass.log 2>&1
  rc=$?; cat /tmp/landed_pass.log | grep -v "GET "
  grep -q "challenge page" /tmp/landed_pass.log && { echo "challenge: not restarting"; exit 1; }
  [ -e STOP_LANDED ] && exit 0
  grep -q "0 to search" /tmp/landed_pass.log && exit 0
  left=$(grep -o "^searched [0-9]* of [0-9]*" /tmp/landed_pass.log | awk '{print $4-$2}')
  echo "left: $left (rc $rc)"
  [ -n "$left" ] && [ "$left" -le 0 ] && exit 0
  sleep 1800
done
