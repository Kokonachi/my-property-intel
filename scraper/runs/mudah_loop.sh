#!/bin/bash
# Re-runs kv_batch2.py mudah (resumable) after a 30-min pause when it stops on 3x HTTP 429; never on a challenge page.
cd "$(dirname "$0")/.."
for n in 1 2 3 4 5 6; do
  echo "=== pass $n $(date '+%F %T') ===" 
  /workspace/.scrapevenv/bin/python -u kv_batch2.py mudah
  rc=$?
  tail -n 5 /tmp/b2_mudah3.log | grep -q "challenge page" && { echo "challenge: not restarting"; exit 1; }
  [ -e STOP_MUDAH ] && exit 0
  left=$(/workspace/.scrapevenv/bin/python -c "
import kv_batch2 as B, json
st={k for k,v in json.load(open('kv_mudah_matched.json')).items() if v.get('status')=='ok'}
print(sum(1 for p in B.batch2_projects() if p['id'] not in st))")
  echo "left: $left (rc $rc)"
  [ "$left" -le 5 ] && exit 0
  sleep 1800
done
