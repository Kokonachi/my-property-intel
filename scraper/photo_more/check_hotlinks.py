#!/usr/bin/env python3
"""Pre-deploy check: every hotlinked photo still answers 200 image/*; dead ones are dropped from photos.json."""
import json, sys, time, requests
from common import APP
fp = APP / "src/data/photos.json"; PH = json.loads(fp.read_text()); dead = []
for pid, v in PH.items():
    if not v["src"].startswith("http"): continue
    try:
        r = requests.get(v["src"], timeout=40, headers={"User-Agent": "Mozilla/5.0"}); ok = r.status_code == 200 and r.headers.get("content-type", "").startswith("image")
    except Exception: ok = False
    if not ok: dead.append(pid)
    time.sleep(0.3)
for pid in dead: PH.pop(pid)
if "--fix" in sys.argv: fp.write_text(json.dumps(PH, indent=2, ensure_ascii=False) + "\n")
print("dead", dead)
