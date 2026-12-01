#!/usr/bin/env python3
"""og:image (or the first large hero <img>) of hand-checked developer project pages -> dev_og.json + review sheet."""
import json, re, io, time
from pathlib import Path
from curl_cffi import requests
from PIL import Image, ImageDraw
from common import HERE, projects
P = {p["id"]: p for p in projects()}
PAGES = json.loads((HERE / "dev_pages.json").read_text())
W = Path("/workspace/mpi-photos-work/dev"); W.mkdir(parents=True, exist_ok=True)
out = json.loads((HERE / "dev_og.json").read_text()) if (HERE / "dev_og.json").exists() else {}
for pid, url in PAGES.items():
    if pid in out: continue
    try: h = requests.get(url, impersonate="chrome", timeout=30).text
    except Exception: continue
    time.sleep(1)
    imgs = re.findall(r'<meta[^>]+(?:property|name)=["\'](?:og:image|twitter:image)["\'][^>]+content=["\']([^"\']+)', h) + \
           re.findall(r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+(?:property|name)=["\']og:image', h)
    imgs = [requests.compat.urljoin(url, i) if hasattr(requests, "compat") else (i if i.startswith("http") else re.match(r"https?://[^/]+", url).group(0) + i) for i in imgs]
    out[pid] = dict(page=url, og=list(dict.fromkeys(imgs))[:3])
    print(pid, out[pid]["og"][:1], flush=True)
(HERE / "dev_og.json").write_text(json.dumps(out, indent=1))
tiles = []
for i, (pid, r) in enumerate(out.items()):
    if not r["og"]: continue
    u = r["og"][0]; fp = W / (pid + ".img")
    if not fp.exists():
        try: x = requests.get(u, impersonate="chrome", timeout=30); fp.write_bytes(x.content); time.sleep(0.5)
        except Exception: continue
    try: im = Image.open(fp).convert("RGB")
    except Exception: print("bad img", pid, u); continue
    r["w"], r["h"], r["bytes"] = im.width, im.height, fp.stat().st_size
    im.thumbnail((360, 270)); t = Image.new("RGB", (360, 320), "white"); t.paste(im); d = ImageDraw.Draw(t)
    d.text((3, 274), f"#{i} {P[pid]['name'][:44]}", fill="black"); d.text((3, 290), f"{P[pid]['area_en']} | {P[pid]['type']} | {r['w']}x{r['h']}", fill="red")
    d.text((3, 304), r["page"][8:70], fill="blue"); tiles.append(t)
(HERE / "dev_og.json").write_text(json.dumps(out, indent=1))
for s in range(0, len(tiles), 20):
    sh = Image.new("RGB", (360 * 4, 320 * 5), "grey")
    for j, t in enumerate(tiles[s:s + 20]): sh.paste(t, ((j % 4) * 360, (j // 4) * 320))
    sh.save(W / f"d_{s // 20:02d}.jpg", quality=80)
print("tiles", len(tiles))
