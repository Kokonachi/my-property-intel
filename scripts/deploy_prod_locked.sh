#!/bin/bash
# Prod deploy under the shared lock: rebase onto origin/release/kv-full, rebuild, push, deploy. Never deploys a stale tree.
set -e
cd "$(dirname "$0")/.."
exec 9>/workspace/.prod-deploy.lock
flock 9
git fetch -q origin
git rebase --autostash -q origin/release/kv-full
npx vite build > /tmp/landed_vite.log 2>&1
git push -q origin HEAD:release/kv-full
[ "$(git rev-parse HEAD)" = "$(git rev-parse origin/release/kv-full)" ] || { echo "not at origin/release/kv-full"; exit 1; }
vercel --prod --scope asr-9b42 --yes 2>&1 | grep -oE "Production +https://\S+"
