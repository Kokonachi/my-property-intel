#!/usr/bin/env bash
# Prod deploy under the shared lock: never deploy a tree that is behind origin/release/kv-full.
# Usage: scripts/deploy_prod_locked.sh   (run from a worktree whose branch tracks release/kv-full work)
set -euo pipefail
cd "$(dirname "$0")/.."
exec 9>/workspace/.prod-deploy.lock
flock 9
git fetch -q origin
git rebase --autostash -q origin/release/kv-full
test -z "$(git status --porcelain --untracked-files=no)" || { echo "dirty tree"; exit 1; }
npx vite build > /tmp/mpi_vite.log 2>&1
if [ -f scraper/photo_more/check_hotlinks.py ]; then
  /workspace/mpi-photos-venv/bin/python scraper/photo_more/check_hotlinks.py --fix
  if [ -n "$(git status --porcelain src/data/photos.json)" ]; then
    git commit -qm "photos: drop dead hotlinks" src/data/photos.json
    npx vite build > /tmp/mpi_vite.log 2>&1
  fi
fi
git push -q origin HEAD:release/kv-full
git fetch -q origin
test "$(git rev-parse HEAD)" = "$(git rev-parse origin/release/kv-full)" || { echo "behind/ahead origin after push"; exit 1; }
vercel --prod --scope asr-9b42 --yes 2>&1 | tee /tmp/mpi_vercel_prod.log | grep -Eo "https://my-property-intel-[a-z0-9]+-asr-9b42.vercel.app" | head -1
echo "deployed $(git rev-parse --short HEAD)"
