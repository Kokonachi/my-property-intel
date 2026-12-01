#!/usr/bin/env python3
"""Pick one Mudah cover per project: a building-like cover (facade/aerial; pool only with the building in shot) that is
CORROBORATED by a near-identical cover in a second, differently-titled ad of the same project, and that does not also
appear under another project (stock / mis-tagged). Writes mudah_picks.json + numbered review sheets."""
import json, collections
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from common import HERE, projects
RAW = Path("/workspace/mpi-photos-work/mudah_raw"); W = Path("/workspace/mpi-photos-work/mudah_sheets"); W.mkdir(exist_ok=True)
S = json.loads((HERE / "mudah_screen.json").read_text()); E = np.load(HERE / "mudah_emb.npy")
P = {p["id"]: p for p in projects()}
by = collections.defaultdict(list)
for u, r in S.items(): by[r["pid"]].append((u, r))
allu = list(S); M = E @ E.T
picks = {}
for pid, rs in by.items():
    want = {"landed"} if P[pid]["type"] == "Landed" else {"facade", "aerial", "pool"}
    good = [(u, r) for u, r in rs if r["kind"] in want and r["p_bld"] >= 0.6]
    best = None
    for u, r in good:
        sims = M[r["emb"]]
        support = {S[v]["title"].lower() for v, q in rs if v != u and sims[q["emb"]] >= 0.88 and q["title"].lower() != r["title"].lower()}
        foreign = [S[v]["pid"] for v in allu if S[v]["pid"] != pid and sims[S[v]["emb"]] >= 0.95]
        if not support or foreign: continue
        score = (r["kind"] != "pool", len(support), r["p_bld"], r["w"] * r["h"])
        if best is None or score > best[0]: best = (score, u, r, sorted(support))
    if best: picks[pid] = dict(image=best[1], title=best[2]["title"], kind=best[2]["kind"], p_bld=best[2]["p_bld"], w=best[2]["w"], h=best[2]["h"], file=best[2]["file"], support=best[3])
(HERE / "mudah_picks.json").write_text(json.dumps(picks, indent=1))
print("projects screened", len(by), "picked", len(picks))
tiles = []
for i, (pid, k) in enumerate(picks.items()):
    im = Image.open(RAW / k["file"]).convert("RGB"); im.thumbnail((300, 300))
    t = Image.new("RGB", (300, 350), "white"); t.paste(im, ((300 - im.width) // 2, 0)); d = ImageDraw.Draw(t)
    d.text((3, 302), f"#{i} {P[pid]['name'][:42]}", fill="black"); d.text((3, 316), f"{P[pid].get('area_en')} | {k['kind']}", fill="red")
    d.text((3, 330), k["title"][:48], fill="blue"); tiles.append(t)
for s in range(0, len(tiles), 24):
    sh = Image.new("RGB", (300 * 6, 350 * 4), "grey")
    for j, t in enumerate(tiles[s:s + 24]): sh.paste(t, ((j % 6) * 300, (j // 6) * 350))
    sh.save(W / f"m_{s // 24:02d}.jpg", quality=80)
print("sheets", (len(tiles) + 23) // 24)
