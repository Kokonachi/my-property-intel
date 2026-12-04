"""Build src/data/subarea_polys.json: Parliament constituencies of Selangor, W.P. Kuala Lumpur and W.P. Putrajaya.
Source: Department of Statistics Malaysia (OpenDOSM) open data, electoral_0_parlimen.geojson
  https://raw.githubusercontent.com/dosm-malaysia/data-open/main/datasets/geodata/electoral_0_parlimen.geojson
(OSM has no mukim or KL sub-division polygons that tile the area; Overpass was also unavailable.)
Nothing is hand-drawn: coordinates are rounded to 4 dp, tiny specks dropped, plus a label point (pole of inaccessibility).
Usage: python3 scripts/build_subarea_polys.py /path/to/electoral_0_parlimen.geojson"""
import json, math, sys
from pathlib import Path

SRC = Path(sys.argv[1]); OUT = Path("src/data/subarea_polys.json")
ZH = {"Sabak Bernam": "沙白安南", "Sungai Besar": "双溪比沙", "Hulu Selangor": "乌鲁雪兰莪", "Tanjong Karang": "丹绒加弄",
      "Kuala Selangor": "瓜拉雪兰莪", "Selayang": "士拉央", "Gombak": "鹅唛", "Ampang": "安邦", "Pandan": "班丹",
      "Hulu Langat": "乌鲁冷岳", "Bangi": "万宜", "Puchong": "蒲种", "Subang": "梳邦", "Petaling Jaya": "八打灵再也",
      "Damansara": "白沙罗", "Sungai Buloh": "双溪毛糯", "Shah Alam": "莎阿南", "Kapar": "加埔", "Klang": "巴生",
      "Kota Raja": "哥打拉惹", "Kuala Langat": "瓜拉冷岳", "Sepang": "雪邦", "Kepong": "甲洞", "Batu": "峇都",
      "Wangsa Maju": "旺沙玛朱", "Segambut": "泗岩沫", "Setiawangsa": "蒂蒂旺沙", "Titiwangsa": "蒂蒂旺沙北",
      "Bukit Bintang": "武吉免登", "Lembah Pantai": "班底谷", "Seputeh": "士布爹", "Cheras": "蕉赖",
      "Bandar Tun Razak": "敦拉萨镇", "Putrajaya": "布城"}
# Titiwangsa / Setiawangsa share a stem in Chinese; keep them distinguishable
ZH["Setiawangsa"] = "斯迪亚旺沙"; ZH["Titiwangsa"] = "蒂蒂旺沙"

# Label anchors only (never shapes): nudged to a point still inside the same constituency so mid-zoom English names do not overlap.
LABEL_OVERRIDE = {"Lembah Pantai": (3.12, 101.65), "Bukit Bintang": (3.13, 101.70)}

def pip(x, y, ring):
    ins = False; j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i][:2]; xj, yj = ring[j][:2]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / ((yj - yi) or 1e-18) + xi: ins = not ins
        j = i
    return ins
def seg_d(x, y, a, b):
    (x1, y1), (x2, y2) = a[:2], b[:2]; dx, dy = x2 - x1, y2 - y1; L = dx * dx + dy * dy
    t = 0 if L == 0 else max(0, min(1, ((x - x1) * dx + (y - y1) * dy) / L))
    return math.hypot(x - (x1 + t * dx), y - (y1 + t * dy))
def area(r): return abs(sum(r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1] for i in range(len(r) - 1))) / 2
def label_pt(poly):
    rings = poly
    def dist(x, y):
        if not pip(x, y, poly[0]) or any(pip(x, y, h) for h in poly[1:]): return -1
        return min(seg_d(x, y, r[i], r[i + 1]) for r in rings for i in range(len(r) - 1))
    xs = [p[0] for p in poly[0]]; ys = [p[1] for p in poly[0]]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys); n = 40; best = (-1, None)
    for i in range(n + 1):
        for j in range(n + 1):
            x = x0 + (x1 - x0) * i / n; y = y0 + (y1 - y0) * j / n; d = dist(x, y)
            if d > best[0]: best = (d, (x, y))
    step = max(x1 - x0, y1 - y0) / n; cx, cy = best[1]
    for _ in range(6):
        step /= 2
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                d = dist(cx + dx * step, cy + dy * step)
                if d > best[0]: best = (d, (cx + dx * step, cy + dy * step))
        cx, cy = best[1]
    return best[1]

src = json.loads(SRC.read_text())
out = {"source": "Department of Statistics Malaysia (OpenDOSM) parliamentary constituency boundaries, electoral_0_parlimen.geojson (dosm-malaysia/data-open)", "areas": {}}
for f in src["features"]:
    p = f["properties"]
    if p["state"] not in ("Selangor", "W.P. Kuala Lumpur", "W.P. Putrajaya"): continue
    code, name = p["parlimen"].split(" ", 1)
    g = f["geometry"]; polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
    sp = []
    for poly in polys:
        rings = [[[round(x, 4), round(y, 4)] for x, y in r] for r in poly]
        if area(rings[0]) < 2e-5: continue
        sp.append(rings)
    big = max(sp, key=lambda q: area(q[0])); lx, ly = label_pt(big)
    if name in LABEL_OVERRIDE:
        ly, lx = LABEL_OVERRIDE[name]
    out["areas"][code] = {"name": name, "zh": ZH[name], "state": p["state"], "label": [round(ly, 4), round(lx, 4)], "polys": sp}
    print(code, name, len(sp), [round(ly, 3), round(lx, 3)])
OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
print(OUT.stat().st_size)
