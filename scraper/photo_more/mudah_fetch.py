#!/usr/bin/env python3
"""Fetch the /images/ (360x480) version of each candidate ad cover into a local work dir for screening only
(not committed, not hosted). img.rnudah.com CDN, 0.5 s between requests, resumable."""
import json, time, hashlib
from pathlib import Path
from curl_cffi import requests
from common import HERE
OUT = Path("/workspace/mpi-photos-work/mudah_raw")
C = json.loads((HERE / "mudah_cand.json").read_text())
st = {}
from concurrent.futures import ThreadPoolExecutor
todo = []
for pid, ads in C.items():
    for a in ads:
        u = a["image"].replace("/grids/", "/images/")
        fp = OUT / (hashlib.sha1(u.encode()).hexdigest()[:16] + ".jpg")
        if not fp.exists(): todo.append((u, fp))
def one(x):
        u, fp = x
        try:
            r = requests.get(u, impersonate="chrome", timeout=30, headers={"Referer": "https://www.mudah.my/"})
            if r.status_code == 200 and r.headers.get("content-type", "").startswith("image"): fp.write_bytes(r.content); st["ok"] = st.get("ok", 0) + 1
            else: st[r.status_code] = st.get(r.status_code, 0) + 1
        except Exception as e: st["err"] = st.get("err", 0) + 1
        time.sleep(0.5)
        if sum(st.values()) % 200 == 0: print(st, flush=True)
with ThreadPoolExecutor(3) as ex: list(ex.map(one, todo))
print("DONE", st)
