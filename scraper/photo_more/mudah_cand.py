#!/usr/bin/env python3
"""Mudah cover-photo candidates from search pages ALREADY cached by the rent scrapers (no new Mudah page requests).
An ad counts for a project only if its title matches the project's name (scrape.title_matches AND all distinctive
words), names shared by two projects are skipped, and an ad matching several projects goes to the most specific one."""
import json, re, collections
from pathlib import Path
from common import HERE, projects, scrape, strict_match, key
CACHE = Path("/workspace/my-property-intel/scraper/cache")
ads = {}
for fp in CACHE.glob("*.html"):
    h = fp.read_text(errors="ignore")
    if "rnudah" not in h: continue
    for m in re.finditer(r'<script[^>]*application/ld\+json[^>]*>(.*?)</script>', h, re.S):
        try: d = json.loads(m.group(1))
        except Exception: continue
        for b in d if isinstance(d, list) else [d]:
            if b.get("@type") != "ItemList": continue
            for el in b.get("itemListElement", []):
                pl = el.get("item", {}).get("itemOffered", {})
                if pl.get("image"): ads[pl["image"]] = dict(title=pl.get("name", ""), image=pl["image"], state=pl.get("address", {}).get("addressLocality"))
print("cached ads with image:", len(ads))
P = projects()
names = collections.Counter(" ".join(key(p["name"])) for p in P)
out = collections.defaultdict(list)
for a in ads.values():
    hits = [p for p in P if names[" ".join(key(p["name"]))] == 1 and scrape.title_matches(p["name"], a["title"]) and strict_match(p["name"], a["title"])]
    if not hits: continue
    hits.sort(key=lambda p: -len(key(p["name"])))
    if len(hits) > 1 and len(key(hits[0]["name"])) == len(key(hits[1]["name"])): continue
    out[hits[0]["id"]].append(a)
(HERE / "mudah_cand.json").write_text(json.dumps(out, indent=0))
print("projects with >=1 ad:", len(out), ">=2:", sum(len(v) >= 2 for v in out.values()), "ads:", sum(map(len, out.values())))
