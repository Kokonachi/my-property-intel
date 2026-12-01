#!/usr/bin/env python3
"""Review a frozen Mid-run snapshot (mudah2_cand.snap.json). Uses already-fetched covers only
(no Mudah HTML requests). Batched CLIP on CPU, then numbered contact sheets.
Corroborated rows go to mudah2_sheets/c_*.jpg; singles to mudah2_sheets/s_*.jpg."""
import json, hashlib, collections
from pathlib import Path
import numpy as np, torch, open_clip
from PIL import Image, ImageDraw
from mudah_screen_labels import LABS, KIND

HERE = Path(__file__).resolve().parent
RAW = Path("/workspace/mpi-photos-work/mudah_raw")
W = Path("/workspace/mpi-photos-work/mudah2_sheets_final")
W.mkdir(parents=True, exist_ok=True)
C = json.loads((HERE / "mudah2_cand.snap.json").read_text())
PH = set(json.loads((HERE.parents[1] / "src/data/photos.json").read_text()))
C = {k:v for k,v in C.items() if k not in PH}
print("candidates without photo", len(C), flush=True)
P = {}
for f in ["real_projects.json", "kl_batch1_site.json", "kv_batch2_site.json", "kv_landed_site.json"]:
    d = json.loads((HERE.parents[1] / "src/data" / f).read_text())
    P.update({p["id"]: p for p in (d["projects"] if isinstance(d, dict) else d)})

def fp_of(u):
    return RAW / (hashlib.sha1(u.encode()).hexdigest()[:16] + ".jpg")

# unique existing images, then map back to (pid, ad)
items = []  # (pid, ad, u, fp)
seen_u = set()
for pid, ads in C.items():
    for a in ads:
        u = a["image"].replace("/grids/", "/images/")
        fp = fp_of(u)
        if not fp.exists() or u in seen_u:
            continue
        seen_u.add(u)
        items.append((pid, a, u, fp))
print("unique images on disk", len(items), flush=True)

model, _, pre = open_clip.create_model_and_transforms("ViT-B-32", pretrained="laion2b_s34b_b79k")
model.eval()
tok = open_clip.get_tokenizer("ViT-B-32")
with torch.no_grad():
    tf = model.encode_text(tok(LABS))
    tf /= tf.norm(dim=-1, keepdim=True)

BS = 32
recs, embs = [], []
for i in range(0, len(items), BS):
    batch = items[i:i+BS]
    tensors, ok = [], []
    for pid, a, u, fp in batch:
        try:
            im = Image.open(fp).convert("RGB")
            tensors.append(pre(im))
            ok.append((pid, a, u, fp, im.width, im.height))
        except Exception:
            continue
    if not tensors:
        continue
    x = torch.stack(tensors)
    with torch.no_grad():
        f = model.encode_image(x)
        f /= f.norm(dim=-1, keepdim=True)
        pr = (100 * f @ tf.T).softmax(-1).numpy()
    for j, (pid, a, u, fp, w, h) in enumerate(ok):
        top = int(np.argmax(pr[j]))
        recs.append(dict(pid=pid, image=u, title=a["title"], cat=a.get("cat",""), file=fp.name,
                         w=w, h=h, kind=KIND[top], p_bld=round(float(pr[j][:4].sum()), 3)))
        embs.append(f[j].numpy())
    if (i // BS) % 10 == 0:
        print(f"screened {min(i+BS,len(items))}/{len(items)}", flush=True)

E_ = np.array(embs)
M = E_ @ E_.T
by = collections.defaultdict(list)
for j, r in enumerate(recs):
    by[r["pid"]].append(j)
rows_c, rows_s = [], []
for pid, js in by.items():
    typ = P.get(pid, {}).get("type")
    landed = typ == "Landed"
    want = {"landed", "facade", "aerial"} if landed else {"facade", "aerial", "pool"}
    good = [j for j in js if recs[j]["kind"] in want and recs[j]["p_bld"] >= 0.6
            and not any(recs[k]["pid"] != pid and M[j, k] >= 0.95 for k in range(len(recs)))]
    for j in good:
        recs[j]["support"] = len({recs[k]["title"].lower() for k in js if k != j and M[j, k] >= 0.88 and recs[k]["title"].lower() != recs[j]["title"].lower()})
    good.sort(key=lambda j: (recs[j]["support"] > 0, recs[j]["kind"] != "pool", recs[j]["p_bld"]), reverse=True)
    chosen = [recs[j] for j in good[:2]]
    if any(r["support"] > 0 for r in chosen):
        rows_c.extend(chosen)
    else:
        rows_s.extend(chosen)

(HERE / "mudah2_rows_c.json").write_text(json.dumps(rows_c, indent=0))
(HERE / "mudah2_rows_s.json").write_text(json.dumps(rows_s, indent=0))
print("screened", len(recs), "corroborated_rows", len(rows_c), "projects_c", len({r['pid'] for r in rows_c}),
      "single_rows", len(rows_s), "projects_s", len({r['pid'] for r in rows_s}), flush=True)

def sheets(rows, prefix, note=""):
    for old in W.glob(f"{prefix}_*.jpg"):
        old.unlink()
    for s in range(0, len(rows), 12):
        sh = Image.new("RGB", (420 * 4, 520 * 3), "grey")
        for j, r in enumerate(rows[s:s + 12]):
            im = Image.open(RAW / r["file"]).convert("RGB")
            im.thumbnail((420, 460))
            t = Image.new("RGB", (420, 520), "white")
            t.paste(im, ((420 - im.width) // 2, 0))
            d = ImageDraw.Draw(t)
            p = P[r["pid"]]
            d.text((3, 462), f"#{s + j} {p['name'][:50]} [{p['type']}]", fill="black")
            d.text((3, 478), f"{p.get('area_en')} | {r['kind']} {r['p_bld']} | sup {r['support']} | {r['cat'].split('-')[-1]}", fill="red")
            d.text((3, 494), r["title"][:64], fill="blue")
            sh.paste(t, ((j % 4) * 420, (j // 4) * 520))
        sh.save(W / f"{prefix}_{s // 12:02d}.jpg", quality=82)
    print("sheets", prefix, (len(rows) + 11) // 12, note, flush=True)

sheets(rows_c, "c", "corroborated")
# singles: keep first 120 rows (~10 sheets) for this session; full list is in json
sheets(rows_s[:120], "s", "singles first 120")
print("DONE", flush=True)
