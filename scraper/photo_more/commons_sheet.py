#!/usr/bin/env python3
"""Filter Commons candidates (near the project point, or text placing it in KL/Selangor/the project's area) and
build numbered contact sheets for visual review. Thumbs cached in the work dir."""
import json, re, io, time, requests
from pathlib import Path
from PIL import Image, ImageDraw
from common import HERE, projects
W = Path("/workspace/mpi-photos-work/commons"); W.mkdir(parents=True, exist_ok=True)
UA = {"User-Agent": "my-property-intel photo matcher/1.0 (https://my-property-intel.vercel.app; low volume)"}
P = {p["id"]: p for p in projects()}
C = json.loads((HERE / "commons_cand.json").read_text())
rows = []
NOISE = re.compile(r"station|lrt|mrt|monorail|ktm|platform|concourse|entrance|link|bridge|mall|shopping|highway|interchange|mosque|masjid|temple|church|school|hospital|bus|train|road|jalan|street|toll|sign|map|logo|interior|lock ?down|grocer|food|restaurant|market|park\\b|hotel|office|plaza|tower block construction|\\.(pdf|svg|webm|ogv)$", re.I)
for pid, cs in C.items():
    p = P[pid]; place = re.compile("|".join(map(re.escape, filter(None, ["malaysia", "kuala lumpur", "selangor", (p.get("area_en") or "").lower(), (p.get("brickz_town") or "").lower()]))), re.I)
    for c in cs:
        if not c.get("thumb") or (c.get("mime") or "").startswith(("video", "application")): continue
        near = c["dist_m"] is not None and c["dist_m"] <= 800
        txt = c["title"] + " " + re.sub("<[^>]+>", " ", c.get("desc") or "")
        if NOISE.search(c["title"]): continue
        if near or (c["dist_m"] is None and place.search(txt)): rows.append((pid, c))
print("candidates kept", len(rows), "projects", len({r[0] for r in rows}))
(HERE / "commons_kept.json").write_text(json.dumps([dict(pid=a, **b) for a, b in rows], indent=0))
tiles = []
for i, (pid, c) in enumerate(rows):
    fp = W / (re.sub(r"[^A-Za-z0-9]+", "_", c["title"])[:80] + ".jpg")
    if not fp.exists():
        r = requests.get(c["thumb"], headers=UA, timeout=40); time.sleep(0.5)
        if r.status_code != 200: continue
        fp.write_bytes(r.content)
    im = Image.open(fp).convert("RGB"); im.thumbnail((360, 270))
    t = Image.new("RGB", (360, 330), "white"); t.paste(im, (0, 0)); d = ImageDraw.Draw(t)
    d.text((3, 272), f"#{i} {P[pid]['name'][:40]} ({P[pid].get('area_en')})", fill="black")
    d.text((3, 288), c["title"][5:60], fill="blue"); d.text((3, 304), f"{c['dist_m']} m  {c.get('licence')}", fill="red")
    tiles.append(t)
for s in range(0, len(tiles), 20):
    sheet = Image.new("RGB", (360 * 4, 330 * 5), "grey")
    for j, t in enumerate(tiles[s:s + 20]): sheet.paste(t, ((j % 4) * 360, (j // 4) * 330))
    sheet.save(W / f"sheet_{s // 20:02d}.jpg", quality=80)
print("sheets", (len(tiles) + 19) // 20)
