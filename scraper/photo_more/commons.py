#!/usr/bin/env python3
"""Wikimedia Commons candidates per project: geosearch (<=400 m of the project's point) + text search; a file is a
candidate only if its title carries all the project's distinctive words. Checkpointed to commons_cand.json.
Polite: 1 request/s with a descriptive User-Agent."""
import json, math, time, threading, requests
from concurrent.futures import ThreadPoolExecutor
from common import HERE, projects, strict_match
API = "https://commons.wikimedia.org/w/api.php"
UA = {"User-Agent": "my-property-intel photo matcher/1.0 (https://my-property-intel.vercel.app; low volume)"}
OUT = HERE / "commons_cand.json"
done = json.loads(OUT.read_text()) if OUT.exists() else {}
tl = threading.local()
def q(**p):
    w = 1.0 - (time.time() - getattr(tl, 'last', 0))
    if w > 0: time.sleep(w)
    for a in range(4):
        try:
            r = requests.get(API, params={**p, "format": "json"}, headers=UA, timeout=40); tl.last = time.time()
            if r.status_code == 200: return r.json()
        except Exception: pass
        time.sleep(10 * (a + 1))
    return {}
def dist(a, b, c, d): return 6371000 * math.hypot(math.radians(c - a), math.radians(d - b) * math.cos(math.radians(a)))
P = projects()
lock = threading.Lock()
def one(ip):
    i, p = ip
    titles = set()
    if p.get("lat"):
        r = q(action="query", list="geosearch", gscoord=f"{p['lat']}|{p['lng']}", gsradius=400, gsnamespace=6, gslimit=100)
        titles |= {g["title"] for g in r.get("query", {}).get("geosearch", []) if strict_match(p["name"], g["title"])}
    r = q(action="query", list="search", srsearch=p["name"].replace("@", " "), srnamespace=6, srlimit=20)
    titles |= {s["title"] for s in r.get("query", {}).get("search", []) if strict_match(p["name"], s["title"])}
    c = []
    if titles:
        r = q(action="query", titles="|".join(list(titles)[:30]), prop="imageinfo|coordinates", iiprop="url|size|extmetadata|mime", iiurlwidth=800)
        for pg in r.get("query", {}).get("pages", {}).values():
            ii = (pg.get("imageinfo") or [{}])[0]; md = ii.get("extmetadata", {})
            co = (pg.get("coordinates") or [{}])[0]
            d = dist(p["lat"], p["lng"], co["lat"], co["lon"]) if co.get("lat") and p.get("lat") else None
            c.append(dict(title=pg["title"], page=ii.get("descriptionurl"), thumb=ii.get("thumburl"), w=ii.get("width"), h=ii.get("height"), mime=ii.get("mime"),
                          licence=md.get("LicenseShortName", {}).get("value"), artist=md.get("Artist", {}).get("value"),
                          desc=(md.get("ImageDescription", {}).get("value") or "")[:300], dist_m=round(d) if d is not None else None))
    with lock:
        done[p["id"]] = c
        if c: print(p["id"], [x["title"] for x in c][:5], flush=True)
        if i % 20 == 0: OUT.write_text(json.dumps(done, indent=0)); print(f"[{i}/{len(P)}]", flush=True)
with ThreadPoolExecutor(3) as ex: list(ex.map(one, [(i, p) for i, p in enumerate(P) if p["id"] not in done]))
OUT.write_text(json.dumps(done, indent=0)); print("DONE", sum(bool(v) for v in done.values()))
