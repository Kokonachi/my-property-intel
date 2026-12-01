#!/usr/bin/env python3
"""Batch 2: NEW rate-limited Mudah search pages (scrape.fetch: 6 s/host, disk cache, resumable) for projects that still
have no photo. Phase A: rent search for projects with no cached ads + all landed estates (houses-for-rent).
Phase B: for-sale search for every photo-less project (sale ads more often lead with the building).
Ads are matched with the same rules as batch 1 (mudah_cand.py). Checkpoint: mudah2_cand.json + mudah2_done.json."""
import json, re, sys, time, collections
from pathlib import Path
from common import HERE, APP, scrape, strict_match, key, state
scrape.CACHE = Path("/workspace/my-property-intel/scraper/cache")
P = []
for f in ["real_projects.json", "kl_batch1_site.json", "kv_batch2_site.json", "kv_landed_site.json"]:
    d = json.loads((APP / "src/data" / f).read_text()); P += d["projects"] if isinstance(d, dict) else d
PH = json.loads((APP / "src/data/photos.json").read_text())
had = json.loads((HERE / "mudah_cand.json").read_text())
names = collections.Counter(" ".join(key(p["name"])) for p in P)
DONE_FP, OUT_FP = HERE / "mudah2_done.json", HERE / "mudah2_cand.json"
done = json.loads(DONE_FP.read_text()) if DONE_FP.exists() else {}
out = json.loads(OUT_FP.read_text()) if OUT_FP.exists() else {}
def region(p):
    s = state(p) or ("Selangor" if "selangor" in json.dumps(p.get("sources") or p.get("brickz_url") or "").lower() else None)
    if not s: s = "Selangor" if p.get("district") else "KL"
    return "selangor" if s == "Selangor" else "kuala-lumpur"
def items(html):
    r = []
    for m in re.finditer(r'<script[^>]*application/ld\+json[^>]*>(.*?)</script>', html or "", re.S):
        try: d = json.loads(m.group(1))
        except Exception: continue
        for b in d if isinstance(d, list) else [d]:
            if b.get("@type") != "ItemList": continue
            for el in b.get("itemListElement", []):
                pl = el.get("item", {}).get("itemOffered", {})
                if pl.get("image"): r.append(dict(title=pl.get("name", ""), image=pl["image"]))
    return r
todo = []
nop = [p for p in P if p["id"] not in PH and names[" ".join(key(p["name"]))] == 1 and key(p["name"])]
for p in nop:
    landed = p["type"] == "Landed"
    if landed or p["id"] not in had: todo.append((p, "houses-for-rent" if landed else "apartment-condominium-for-rent"))
for p in nop: todo.append((p, "houses-for-sale" if p["type"] == "Landed" else "apartment-condominium-for-sale"))
print("projects without photo", len(nop), "searches", len(todo), "already done", len(done), flush=True)
blocked = 0
for i, (p, cat) in enumerate(todo):
    k = f"{p['id']}|{cat}"
    if k in done: continue
    url = f"https://www.mudah.my/{region(p)}/{cat}"
    try: html = scrape.fetch(url, params={"q": " ".join(scrape.tokens(re.sub(r'\([^)]*\)', ' ', p['name'])))})
    except Exception as e: print("net", p["id"], type(e).__name__, flush=True); time.sleep(60); continue
    if html is None:
        print("HTTP err, not marking done", p["id"], cat, flush=True); time.sleep(45); continue
    if html and re.search(r"cf-chl|challenge-platform|captcha", html, re.I) and "ItemList" not in html:
        blocked += 1; print("CHALLENGE", p["id"], flush=True)
        if blocked >= 3: print("stopping: Mudah challenge"); break
        time.sleep(300); continue
    hits = [a for a in items(html) if scrape.title_matches(p["name"], a["title"]) and strict_match(p["name"], a["title"])]
    for a in hits:
        a["cat"] = cat
        if a["image"] not in {x["image"] for x in out.get(p["id"], [])}: out.setdefault(p["id"], []).append(a)
    done[k] = len(hits)
    if i % 10 == 0:
        DONE_FP.write_text(json.dumps(done)); OUT_FP.write_text(json.dumps(out, indent=0))
        print(f"[{i}/{len(todo)}] projects with ads {len(out)}", flush=True)
DONE_FP.write_text(json.dumps(done)); OUT_FP.write_text(json.dumps(out, indent=0)); print("DONE", len(out))
