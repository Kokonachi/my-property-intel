#!/usr/bin/env python3
"""Collect URLs from Malaysian developers' public sitemaps, then keep pages whose URL slug carries all of a project's
distinctive words. Output dev_cand.json {pid: [urls]}. 1 s between requests per host."""
import json, re, time
from curl_cffi import requests
from common import HERE, projects, strict_match, key
DOMS = """www.sunwayproperty.com www.setiaworld.com setiaworld.com www.mahsing.com.my www.ioiproperties.com.my ecoworld.my www.uemsunrise.com
gamudaland.com.my www.simedarbyproperty.com www.paramount-property.com www.tropicanacorp.com.my www.uoa.com.my www.exsim.com.my
pvcorp.com.my www.ijmland.com www.glomac.com.my www.mrcb.com www.lbs.com.my www.skyworld.my www.sunsuria.com www.guocoland.com.my
www.ytlland.com www.oskproperty.com.my www.naza.com.my www.titijaya.com.my www.eupe.com.my www.agile.com.my www.kerjaya.com
www.mkland.com.my www.bukitjalil.com.my www.malton.com.my www.mammoth.com.my www.pavilion-residences.com www.spsetia.com
www.ekovest.com.my www.tambun.com.my www.hapsengland.com www.mitraland.com.my www.binapuri.com.my www.ireka.com.my
www.encorp.com.my www.symphonylife.my www.ken.com.my www.bukitkiara.com.my www.nadayu.com.my www.ldsgroup.com.my
www.sdb.com.my www.dkls.com.my www.wcthb.com www.crescendo.com.my www.yongtai.com.my www.mudajaya.com www.salcon.com.my
www.ksl.my www.hcrsb.com www.ookproperty.com www.ooak.com.my www.metrokajang.com.my www.mahsing.com www.ecoworld.my""".split()
OUT = HERE / "dev_sitemap_urls.json"
urls = json.loads(OUT.read_text()) if OUT.exists() else {}
def get(u):
    try:
        r = requests.get(u, impersonate="chrome", timeout=25)
        time.sleep(1)
        return r.text if r.status_code == 200 else None
    except Exception: return None
for d in DOMS:
    if d in urls: continue
    found, seen = set(), set()
    queue = []
    rb = get(f"https://{d}/robots.txt") or ""
    queue += re.findall(r"(?im)^sitemap:\s*(\S+)", rb)
    queue += [f"https://{d}/sitemap.xml", f"https://{d}/sitemap_index.xml", f"https://{d}/wp-sitemap.xml"]
    while queue and len(seen) < 60 and len(found) < 20000:
        sm = queue.pop(0)
        if sm.startswith("/"): sm = f"https://{d}{sm}"
        if sm in seen: continue
        seen.add(sm); x = get(sm)
        if not x or "<loc" not in x: continue
        for loc in re.findall(r"<loc>\s*(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?\s*</loc>", x):
            (queue if re.search(r"sitemap.*\.xml|\.xml(\?|$)", loc) else found).append(loc) if isinstance(queue, list) and re.search(r"sitemap.*\.xml|\.xml(\?|$)", loc) else found.add(loc)
    urls[d] = sorted(found); OUT.write_text(json.dumps(urls)); print(d, len(found), flush=True)
P = projects(); cand = {}
skip = re.compile(r"\.(jpg|png|pdf|webp)$|/(news|blog|press|media|career|investor|tag|category|author)/", re.I)
for p in P:
    if len(key(p["name"])) < 1: continue
    hits = [u for d, us in urls.items() for u in us if not skip.search(u) and strict_match(p["name"], re.sub(r"https?://[^/]+", "", u).replace("-", " ").replace("_", " "))]
    if hits: cand[p["id"]] = hits[:8]
(HERE / "dev_cand.json").write_text(json.dumps(cand, indent=1)); print("projects with dev url:", len(cand))
