#!/usr/bin/env python3
"""Merge the visually reviewed photos into src/data/photos.json (existing entries are never replaced).
Priority per project: Wikimedia Commons (open licence -> hosted 800px webp in public/photos, author+licence kept)
> developer website (official; hotlinked through the wsrv.nl resizer, 800px webp) > Mudah ad cover (hotlinked
360x480 jpg from img.rnudah.com). Every entry records the page it came from."""
import json, re, io, html, requests
from urllib.parse import quote
from PIL import Image
from common import HERE, APP, projects
UA = {"User-Agent": "my-property-intel photo matcher/1.0 (https://my-property-intel.vercel.app; low volume)"}
D = json.loads((HERE / "review_decisions.json").read_text())
PH_FP = APP / "src/data/photos.json"; PH = json.loads(PH_FP.read_text())
P = {p["id"]: p for p in projects()}
new = {}
K = json.loads((HERE / "commons_kept.json").read_text())
for i in D["commons_accept"]:
    c = K[i]; pid = c["pid"]
    if pid in PH or pid in new: continue
    r = requests.get(c["thumb"], headers=UA, timeout=60); r.raise_for_status()
    im = Image.open(io.BytesIO(r.content)).convert("RGB"); im.thumbnail((800, 800))
    im.save(APP / "public/photos" / f"{pid}.webp", "WEBP", quality=76)
    author = html.unescape(re.sub(r"<[^>]+>", "", c.get("artist") or "")).strip() or None
    new[pid] = dict(src=f"photos/{pid}.webp", kind="exterior", source="Wikimedia Commons", url=c["page"], file=c["title"],
                    author=author, licence=c["licence"], w=im.width, h=im.height)
DOG = json.loads((HERE / "dev_og.json").read_text())
for pid in D["dev_accept"]:
    if pid in PH or pid in new: continue
    o = DOG[pid]["og"][0]
    new[pid] = dict(src=f"https://wsrv.nl/?url={quote(o, safe='')}&w=800&output=webp&q=75", kind="exterior", source="Developer website",
                    url=DOG[pid]["page"], orig=o, hotlink=True)
picks = list(json.loads((HERE / "mudah_picks.json").read_text()).items())
singles = json.loads((HERE / "mudah_singles.json").read_text())
mud = [(picks[i][0], picks[i][1], "corroborated by a 2nd ad") for i in D["mudah_picks_accept"]] + \
      [(singles[i]["pid"], singles[i], "single ad, visually checked") for i in D["mudah_singles_accept"]]
for pid, k, tier in mud:
    if pid in PH or pid in new: continue
    u = k["image"].replace("/grids/", "/images/")
    st = "selangor" if "selangor" in json.dumps(P[pid].get("sources")).lower() else "kuala-lumpur"
    new[pid] = dict(src=u, kind="exterior", source="Mudah.my listing", ad_title=k["title"], tier=tier, hotlink=True,
                    url=f"https://www.mudah.my/{st}/apartment-condominium-for-rent?q=" + quote(P[pid]["name"]), w=k.get("w"), h=k.get("h"))
PH.update(new)
PH_FP.write_text(json.dumps(PH, indent=2, ensure_ascii=False) + "\n")
from collections import Counter
print("added", len(new), Counter(v["source"] for v in new.values()), "total", len(PH))
