#!/usr/bin/env python3
"""Shown projects / on map / with yield / areas, split KL vs Selangor. Usage: region_split.py [git-ref]"""
import json, subprocess, sys, collections
sys.path.insert(0, "scraper")
import kv_batch2 as B
ref = sys.argv[1] if len(sys.argv) > 1 else None
def load(fp):
    txt = subprocess.run(["git", "show", f"{ref}:{fp}"], capture_output=True, text=True).stdout if ref else open(fp).read()
    return json.loads(txt)["projects"] if txt else []
state = {"sj": "Selangor"}
for (st, _), (aid, *_r) in B.TOWNS.items():
    if state.get(aid) != "Selangor":
        state[aid] = "Selangor" if st == "selangor" else "KL"
ps = load("src/data/real_projects.json") + load("src/data/kl_batch1_site.json") + load("src/data/kv_batch2_site.json")
t = collections.defaultdict(lambda: dict(projects=0, on_map=0, with_yield=0, areas=set()))
for p in ps:
    s = state.get(p["area"], "KL")
    for k in (s, "ALL"):
        t[k]["projects"] += 1; t[k]["on_map"] += bool(p.get("on_map")); t[k]["with_yield"] += p.get("gross_yield") is not None
        t[k]["areas"].add(p["area"])
for k in ("ALL", "KL", "Selangor"):
    print(k, {**t[k], "areas": len(t[k]["areas"])})
