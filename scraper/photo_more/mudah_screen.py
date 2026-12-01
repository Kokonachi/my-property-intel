#!/usr/bin/env python3
"""CLIP (ViT-B-32, local CPU) screen of Mudah ad covers: exterior/aerial/facility vs interior/plan/brochure, plus image
embeddings so a building photo can be corroborated by a second, different ad of the same project. Run with clipenv."""
import json, hashlib
from pathlib import Path
import numpy as np, torch, open_clip
from PIL import Image
HERE = Path(__file__).resolve().parent
RAW = Path("/workspace/mpi-photos-work/mudah_raw")
LABS = ["a photograph of the exterior facade of a residential condominium or apartment tower",
        "an aerial or distant photograph of an apartment building or housing estate",
        "the street-facing exterior of a terrace house or landed home",
        "a condominium swimming pool or garden with the building behind it",
        "the interior of a room, bedroom, living room, kitchen or empty unit",
        "a bathroom or toilet", "an architectural floor plan or unit layout diagram",
        "a marketing poster or advert with lots of text", "a close-up of furniture, a door, a wall or a ceiling fan",
        "a car park, lift lobby, corridor or staircase"]
KIND = ["facade", "aerial", "landed", "pool"] + ["other"] * 6
C = json.loads((HERE / "mudah_cand.json").read_text())
model, _, pre = open_clip.create_model_and_transforms("ViT-B-32", pretrained="laion2b_s34b_b79k"); model.eval()
tok = open_clip.get_tokenizer("ViT-B-32")
with torch.no_grad():
    tf = model.encode_text(tok(LABS)); tf /= tf.norm(dim=-1, keepdim=True)
res, embs = {}, []
for pid, ads in C.items():
    for a in ads:
        u = a["image"].replace("/grids/", "/images/"); fp = RAW / (hashlib.sha1(u.encode()).hexdigest()[:16] + ".jpg")
        if not fp.exists() or u in res: continue
        try: im = Image.open(fp).convert("RGB")
        except Exception: continue
        with torch.no_grad():
            f = model.encode_image(pre(im).unsqueeze(0)); f /= f.norm(dim=-1, keepdim=True)
            pr = (100 * f @ tf.T).softmax(-1)[0].tolist()
        top = int(np.argmax(pr))
        res[u] = dict(pid=pid, title=a["title"], file=fp.name, w=im.width, h=im.height, kind=KIND[top], conf=round(pr[top], 3),
                      p_bld=round(sum(pr[:4]), 3), emb=len(embs))
        embs.append(f[0].numpy())
np.save(HERE / "mudah_emb.npy", np.array(embs)); (HERE / "mudah_screen.json").write_text(json.dumps(res))
print("screened", len(res), "building-like", sum(r["p_bld"] >= 0.6 for r in res.values()))
