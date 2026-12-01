#!/usr/bin/env python3
"""Batch 2 review prep (clipenv): fetch /images/ covers of mudah2_cand.json ads (3 threads, 0.5 s), CLIP-screen them
(same labels as mudah_screen.py), drop images also seen under another project, keep up to 2 building-like covers per
project (corroborated first) and write numbered review sheets. Output mudah2_rows.json (index = sheet number)."""
import json, hashlib, time, collections
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import numpy as np, torch, open_clip, requests
from PIL import Image, ImageDraw
HERE = Path(__file__).resolve().parent
RAW = Path("/workspace/mpi-photos-work/mudah_raw"); W = Path("/workspace/mpi-photos-work/mudah2_sheets"); W.mkdir(parents=True, exist_ok=True)
C = json.loads((HERE / "mudah2_cand.json").read_text())
P = {}
for f in ["real_projects.json", "kl_batch1_site.json", "kv_batch2_site.json", "kv_landed_site.json"]:
    d = json.loads((HERE.parents[1] / "src/data" / f).read_text()); P.update({p["id"]: p for p in (d["projects"] if isinstance(d, dict) else d)})
fp_of = lambda u: RAW / (hashlib.sha1(u.encode()).hexdigest()[:16] + ".jpg")
todo = [a["image"].replace("/grids/", "/images/") for ads in C.values() for a in ads]
todo = [u for u in dict.fromkeys(todo) if not fp_of(u).exists()]
def get(u):
    try:
        r = requests.get(u, timeout=30, headers={"User-Agent": "Mozilla/5.0", "Referer": "https://www.mudah.my/"})
        if r.status_code == 200 and r.headers.get("content-type", "").startswith("image"): fp_of(u).write_bytes(r.content)
    except Exception: pass
    time.sleep(0.5)
with ThreadPoolExecutor(3) as ex: list(ex.map(get, todo))
print("fetched", len(todo), flush=True)
from mudah_screen_labels import LABS, KIND
model, _, pre = open_clip.create_model_and_transforms("ViT-B-32", pretrained="laion2b_s34b_b79k"); model.eval()
tok = open_clip.get_tokenizer("ViT-B-32")
with torch.no_grad(): tf = model.encode_text(tok(LABS)); tf /= tf.norm(dim=-1, keepdim=True)
recs, embs = [], []
for pid, ads in C.items():
    for a in ads:
        u = a["image"].replace("/grids/", "/images/"); fp = fp_of(u)
        if not fp.exists(): continue
        try: im = Image.open(fp).convert("RGB")
        except Exception: continue
        with torch.no_grad():
            f = model.encode_image(pre(im).unsqueeze(0)); f /= f.norm(dim=-1, keepdim=True); pr = (100 * f @ tf.T).softmax(-1)[0].tolist()
        top = int(np.argmax(pr)); recs.append(dict(pid=pid, image=u, title=a["title"], cat=a["cat"], file=fp.name, w=im.width, h=im.height,
                                                   kind=KIND[top], p_bld=round(sum(pr[:4]), 3))); embs.append(f[0].numpy())
E_ = np.array(embs); M = E_ @ E_.T
by = collections.defaultdict(list)
for j, r in enumerate(recs): by[r["pid"]].append(j)
rows = []
for pid, js in by.items():
    landed = P[pid]["type"] == "Landed"
    want = {"landed", "facade", "aerial"} if landed else {"facade", "aerial", "pool"}
    good = [j for j in js if recs[j]["kind"] in want and recs[j]["p_bld"] >= 0.6
            and not any(recs[k]["pid"] != pid and M[j, k] >= 0.95 for k in range(len(recs)))]
    for j in good:
        recs[j]["support"] = len({recs[k]["title"].lower() for k in js if k != j and M[j, k] >= 0.88 and recs[k]["title"].lower() != recs[j]["title"].lower()})
    good.sort(key=lambda j: (recs[j]["support"] > 0, recs[j]["kind"] != "pool", recs[j]["p_bld"]), reverse=True)
    rows += [recs[j] for j in good[:2]]
(HERE / "mudah2_rows.json").write_text(json.dumps(rows, indent=0))
print("screened", len(recs), "rows", len(rows), "projects", len({r["pid"] for r in rows}))
for s in range(0, len(rows), 12):
    sh = Image.new("RGB", (420 * 4, 520 * 3), "grey")
    for j, r in enumerate(rows[s:s + 12]):
        im = Image.open(RAW / r["file"]).convert("RGB"); im.thumbnail((420, 460))
        t = Image.new("RGB", (420, 520), "white"); t.paste(im, ((420 - im.width) // 2, 0)); d = ImageDraw.Draw(t); p = P[r["pid"]]
        d.text((3, 462), f"#{s + j} {p['name'][:50]} [{p['type']}]", fill="black")
        d.text((3, 478), f"{p['area_en']} | {r['kind']} {r['p_bld']} | sup {r['support']} | {r['cat'].split('-')[-1]}", fill="red")
        d.text((3, 494), r["title"][:64], fill="blue"); sh.paste(t, ((j % 4) * 420, (j // 4) * 520))
    sh.save(W / f"b2_{s // 12:02d}.jpg", quality=82)
print("sheets", (len(rows) + 11) // 12)
