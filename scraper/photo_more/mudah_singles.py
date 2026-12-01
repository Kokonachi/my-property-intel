#!/usr/bin/env python3
"""Second tier for visual review: projects without a corroborated pick; up to 2 best building-like covers each
(not seen under another project). Large tiles so a name sign on the building can be read."""
import json, collections
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from common import HERE, projects
RAW = Path("/workspace/mpi-photos-work/mudah_raw"); W = Path("/workspace/mpi-photos-work/mudah_singles"); W.mkdir(exist_ok=True)
S = json.loads((HERE / "mudah_screen.json").read_text()); E = np.load(HERE / "mudah_emb.npy")
picks = json.loads((HERE / "mudah_picks.json").read_text())
P = {p["id"]: p for p in projects()}; M = E @ E.T
by = collections.defaultdict(list)
for u, r in S.items(): by[r["pid"]].append((u, r))
rows = []
for pid, rs in by.items():
    if pid in picks: continue
    want = {"landed"} if P[pid]["type"] == "Landed" else {"facade", "aerial", "pool"}
    good = [(u, r) for u, r in rs if r["kind"] in want and r["p_bld"] >= 0.7
            and not any(S[v]["pid"] != pid and M[r["emb"], S[v]["emb"]] >= 0.95 for v in S)]
    good.sort(key=lambda x: (x[1]["kind"] != "pool", x[1]["p_bld"]), reverse=True)
    for u, r in good[:2]: rows.append((pid, u, r))
(HERE / "mudah_singles.json").write_text(json.dumps([dict(c, image=b) for a, b, c in rows], indent=0))
print("rows", len(rows), "projects", len({r[0] for r in rows}))
for s in range(0, len(rows), 12):
    sh = Image.new("RGB", (420 * 4, 520 * 3), "grey")
    for j, (pid, u, r) in enumerate(rows[s:s + 12]):
        im = Image.open(RAW / r["file"]).convert("RGB"); im.thumbnail((420, 460))
        t = Image.new("RGB", (420, 520), "white"); t.paste(im, ((420 - im.width) // 2, 0)); d = ImageDraw.Draw(t)
        d.text((3, 462), f"#{s + j} {P[pid]['name'][:52]}", fill="black"); d.text((3, 478), f"{P[pid]['area_en']} | {r['kind']} {r['p_bld']}", fill="red")
        d.text((3, 494), r["title"][:64], fill="blue"); sh.paste(t, ((j % 4) * 420, (j // 4) * 520))
    sh.save(W / f"s_{s // 12:02d}.jpg", quality=82)
print("sheets", (len(rows) + 11) // 12)
