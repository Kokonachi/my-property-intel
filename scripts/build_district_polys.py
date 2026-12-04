"""Build src/data/district_polys.json from the OSM administrative polygons the pin validator already uses
(scraper/cache/district_polygons.json, fetched by scraper/kv_landed.py from Nominatim).
Only simplifies (Douglas-Peucker, ~40 m) and rounds coordinates; no shape is drawn by hand.
Also stores a label point per district = the point inside the shape farthest from its edge (pole of inaccessibility)."""
import json, math, sys
from pathlib import Path

SRC = Path(sys.argv[1] if len(sys.argv) > 1 else "scraper/cache/district_polygons.json")
OUT = Path("src/data/district_polys.json")
TOL = 0.0004  # degrees (~44 m)

def dp(pts, tol):
    if len(pts) < 3: return pts
    keep = [False] * len(pts); keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        (x1, y1), (x2, y2) = pts[a][:2], pts[b][:2]
        dx, dy = x2 - x1, y2 - y1
        L = dx * dx + dy * dy
        best, bi = -1, None
        for i in range(a + 1, b):
            x, y = pts[i][:2]
            if L == 0: d = math.hypot(x - x1, y - y1)
            else:
                t = max(0, min(1, ((x - x1) * dx + (y - y1) * dy) / L))
                d = math.hypot(x - (x1 + t * dx), y - (y1 + t * dy))
            if d > best: best, bi = d, i
        if best > tol:
            keep[bi] = True; stack += [(a, bi), (bi, b)]
    return [p for p, k in zip(pts, keep) if k]

def simp_ring(r):
    s = dp([list(p[:2]) for p in r], TOL)
    if len(s) < 4: return None
    return [[round(x, 4), round(y, 4)] for x, y in s]

def pip(x, y, ring):
    ins = False; j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i]; xj, yj = ring[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / ((yj - yi) or 1e-18) + xi: ins = not ins
        j = i
    return ins

def seg_d(x, y, a, b):
    (x1, y1), (x2, y2) = a, b
    dx, dy = x2 - x1, y2 - y1; L = dx * dx + dy * dy
    t = 0 if L == 0 else max(0, min(1, ((x - x1) * dx + (y - y1) * dy) / L))
    return math.hypot(x - (x1 + t * dx), y - (y1 + t * dy))

def label_pt(poly):
    outer, holes = poly[0], poly[1:]
    rings = [outer] + holes
    def dist(x, y):
        if not pip(x, y, outer) or any(pip(x, y, h) for h in holes): return -1
        return min(seg_d(x, y, r[i], r[i + 1]) for r in rings for i in range(len(r) - 1))
    xs = [p[0] for p in outer]; ys = [p[1] for p in outer]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    best = (-1, None)
    n = 40
    for i in range(n + 1):
        for j in range(n + 1):
            x = x0 + (x1 - x0) * i / n; y = y0 + (y1 - y0) * j / n
            d = dist(x, y)
            if d > best[0]: best = (d, (x, y))
    step = max(x1 - x0, y1 - y0) / n
    cx, cy = best[1]
    for _ in range(6):
        step /= 2
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                d = dist(cx + dx * step, cy + dy * step)
                if d > best[0]: best = (d, (cx + dx * step, cy + dy * step))
        cx, cy = best[1]
    return best[1]

def area(r):
    return abs(sum(r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1] for i in range(len(r) - 1))) / 2

# Label anchors only (never shapes): the pole of inaccessibility sits too close to KL for the three districts around it,
# so their labels are nudged to another point that is still inside the same district (asserted below).
LABEL_OVERRIDE = {"Petaling": (3.17, 101.47), "Klang": (3.00, 101.40), "Gombak": (3.36, 101.72), "Hulu Langat": (3.00, 101.76), "Kuala Lumpur": (3.155, 101.72), "Sepang": (2.70, 101.70), "Kuala Langat": (2.85, 101.52)}

src = json.loads(SRC.read_text())
out = {"source": "OpenStreetMap administrative boundaries (Nominatim), same polygons used to validate estate pins in scraper/kv_landed.py; simplified ~44 m", "districts": {}}
for name, v in src.items():
    g = v["geojson"]
    polys = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
    sp = []
    for poly in polys:
        rings = [simp_ring(r) for r in poly]
        if rings[0] is None or area(rings[0]) < 1e-5: continue  # drop specks
        sp.append([r for r in rings if r])
    big = max(sp, key=lambda p: area(p[0]))
    lx, ly = label_pt(big)
    if name in LABEL_OVERRIDE:
        oy, ox = LABEL_OVERRIDE[name]
        assert any(pip(ox, oy, poly[0]) and not any(pip(ox, oy, h) for h in poly[1:]) for poly in sp), name
        lx, ly = ox, oy
    out["districts"][name] = {"osm_id": v["osm_id"], "label": [round(ly, 4), round(lx, 4)], "polys": sp}
    print(name, len(sp), sum(len(r) for p in sp for r in p), out["districts"][name]["label"])
OUT.write_text(json.dumps(out, separators=(",", ":")))
print(OUT.stat().st_size)
