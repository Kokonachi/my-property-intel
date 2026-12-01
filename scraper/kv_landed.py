#!/usr/bin/env python3
"""Landed homes (terrace / semi-D / bungalow / town house / cluster) for KL + Selangor · 有地住宅
=====================================================================================================
Same sources and rules as kv_batch2.py, applied to the landed rows of the cached Brickz index pages:

  * Transacted prices: Brickz KL + Selangor index pages already cached in photo_upgrade/ (no Brickz requests).
    Landed rows only, >= 5 transactions (>= 3 in the outer districts Sepang, Kuala Langat, Kuala Selangor and
    Sabak Bernam, where almost every estate is small). Projects already on the site (Subang / Bangsar South
    full-coverage records in real_projects.json) are skipped.
  * Rents: Mudah `houses-for-rent` first-page keyword search per estate (15 s apart, disk cache, resumable, stops
    on a challenge page, backs off on HTTP 429). An ad counts only when
      - its title names the estate (scrape.title_matches on the estate's name variants),
      - its Mudah location (town) lies within LOC_KM of the estate (or of the Brickz town centre when the estate
        has no map point) -- "Taman Melati" in Gombak is not "Taman Melati" in Jenjarom,
      (no house-type filter: the type on a Brickz index row is the alphabetically first type sold in the estate --
        "Bungalow" for TTDI, "Cluster House" for Bandar Saujana Putra -- not its main type, so it is not shown either;
        the yield is size-matched against the estate's median psf),
      - it is a whole house (room_filter title check; rent >= RM350 and >= RM0.30 psf).
    Gross yield = unchanged size-matched method (median over ads of rent x 12 / (Brickz median psf x ad size)),
    shown only with >= 4 ads and <= 12 %. Estate names that are only a town name get no rents.
  * Coordinates: OSM object whose own name matches the estate (Nominatim bounded to the Brickz town, then an
    offline Overpass extract), via kv_batch2.accept_geo. No match -> not drawn (never a town-centre guess).

Usage:
  kv_landed.py towns      # town centres for Brickz towns not geocoded yet (-> kv_towns.json)
  kv_landed.py mudah      # Mudah search (resumable; touch STOP_LANDED to stop)
  kv_landed.py locs       # geocode Mudah location names seen in the results (-> kv_mudah_locs.json)
  kv_landed.py overpass   # one Overpass query: named residential areas, all of Selangor + KL (cache)
  kv_landed.py geo        # Nominatim per estate (resumable)
  kv_landed.py osm        # offline Overpass match for estates still without a point
  kv_landed.py build      # -> data/kv_landed.json + src/data/kv_landed_site.json
"""
import json, math, re, sys, time, html as htmlmod, collections
from pathlib import Path

import kl_expand as K
import kv_batch2 as B
import scrape
from room_filter import title_says_room

ROOT = Path(__file__).resolve().parent
APP = ROOT.parent
CACHE = ROOT / "cache"
MUDAH_FP = ROOT / "kv_landed_mudah.json"     # {id: {term, status, at, cards:[{title, price, size, rooms, url, loc, kind}]}}
GEO_FP = ROOT / "kv_landed_geo.json"         # {id: [lat, lng, osm kind, osm name] | null}
LOCS_FP = ROOT / "kv_mudah_locs.json"        # {"Ijok, Selangor": [lat, lng] | null}
OVERPASS_FP = CACHE / "overpass_sel_named.json"
OUT = APP / "data" / "kv_landed.json"
SITE_OUT = APP / "src" / "data" / "kv_landed_site.json"
MUDAH_DELAY = 15.0
LOC_KM = 15.0
MIN_RENT_ADS = 4
MAX_GROSS = 12.0

DISTRICT = {
    "sepang": "Sepang", "cyberjaya": "Sepang", "dengkil": "Sepang",
    "banting": "Kuala Langat", "jenjarom": "Kuala Langat", "tanjong-duabelas": "Kuala Langat",
    "teluk-panglima-garang": "Kuala Langat", "tanjong-sepat": "Kuala Langat",
    "kuala-selangor": "Kuala Selangor", "tanjong-karang": "Kuala Selangor", "bestari-jaya": "Kuala Selangor",
    "ijok": "Kuala Selangor", "jeram": "Kuala Selangor", "ujong-permatang": "Kuala Selangor", "puncak-alam": "Kuala Selangor",
    "sabak-bernam": "Sabak Bernam", "sungai-besar": "Sabak Bernam", "bagan-nakhoda-omar": "Sabak Bernam",
    "pasir-panjang": "Sabak Bernam",
}
OUTER = set(DISTRICT)   # selangor towns in the four outer districts
OUTER_MIN_TX = 3

# Brickz towns with landed rows that are not in kv_batch2.TOWNS / kl_expand.BATCH1: (area id, en, zh)
NEW_TOWNS = {
    ("selangor", "sepang"): ("sepang", "Sepang", "雪邦"),
    ("selangor", "cyberjaya"): ("cyberjaya", "Cyberjaya", "赛城"),
    ("selangor", "banting"): ("banting", "Banting", "万津"),
    ("selangor", "jenjarom"): ("jenjarom", "Jenjarom", "仁嘉隆"),
    ("selangor", "tanjong-duabelas"): ("tjduabelas", "Tanjong Duabelas", "Tanjong Duabelas"),
    ("selangor", "teluk-panglima-garang"): ("telokpg", "Telok Panglima Garang", "直落昂"),
    ("selangor", "tanjong-sepat"): ("tjsepat", "Tanjong Sepat", "丹绒士拔"),
    ("selangor", "kuala-selangor"): ("kualaselangor", "Kuala Selangor", "瓜拉雪兰莪"),
    ("selangor", "tanjong-karang"): ("tjkarang", "Tanjong Karang", "丹绒加弄"),
    ("selangor", "bestari-jaya"): ("bestarijaya", "Bestari Jaya", "Bestari Jaya"),
    ("selangor", "jeram"): ("jeram", "Jeram", "Jeram"),
    ("selangor", "ujong-permatang"): ("ujongpermatang", "Ujong Permatang", "Ujong Permatang"),
    ("selangor", "sabak-bernam"): ("sabakbernam", "Sabak Bernam", "沙白安南"),
    ("selangor", "sungai-besar"): ("sgbesar", "Sungai Besar", "大港"),
    ("selangor", "bagan-nakhoda-omar"): ("bnomar", "Bagan Nakhoda Omar", "Bagan Nakhoda Omar"),
    ("selangor", "kuala-kubu-bharu"): ("kkb", "Kuala Kubu Bharu", "新古毛"),
    ("selangor", "ulu-yam"): ("uluyam", "Ulu Yam", "乌鲁音"),
    ("selangor", "kalumpang"): ("kalumpang", "Kalumpang", "Kalumpang"),
    ("selangor", "kerling"): ("kerling", "Kerling", "Kerling"),
    ("selangor", "rasa"): ("rasa", "Rasa", "Rasa"),
    ("selangor", "batu-arang"): ("batuarang", "Batu Arang", "峇都亚浪"),
    ("selangor", "bandar-bukit-raja"): ("bukitraja", "Bukit Raja", "武吉拉惹"),
    ("selangor", "bandar-kota-raja"): ("kotaraja", "Bandar Kota Raja", "Bandar Kota Raja"),
    ("kuala-lumpur", "seputeh"): ("seputeh", "Seputeh", "泗布爹"),
    ("kuala-lumpur", "taman-desa"): ("tamandesa", "Taman Desa", "Taman Desa"),
    ("kuala-lumpur", "kuchai-lama"): ("kuchai", "Kuchai Lama", "旧古冷"),
    ("kuala-lumpur", "country-heights-damansara"): ("chd", "Country Heights Damansara", "Country Heights Damansara"),
    ("kuala-lumpur", "brickfields"): ("brickfields", "Brickfields", "十五碑"),
    ("kuala-lumpur", "bukit-kiara"): ("bukitkiara", "Bukit Kiara", "Bukit Kiara"),
    ("kuala-lumpur", "sunway-spk"): ("sunwayspk", "Sunway SPK", "Sunway SPK"),
}


def town_info(st, ts):
    """(area id, en, zh, centre) for a Brickz town, or None."""
    if (st, ts) in B.TOWNS:
        aid, en, zh = B.TOWNS[(st, ts)]
        return aid, en, zh, B.centre(st, ts)
    if st == "kuala-lumpur" and ts in K.BATCH1:
        aid, c, en, zh, _ = K.BATCH1[ts]
        return aid, en, zh, c
    if (st, ts) in NEW_TOWNS:
        aid, en, zh = NEW_TOWNS[(st, ts)]
        return aid, en, zh, B.centre(st, ts)
    return None


def existing_landed():
    """Brickz URLs / ids of landed projects already on the site (Subang Jaya and Bangsar South full coverage)."""
    have = set()
    for p in json.loads((APP / "src" / "data" / "real_projects.json").read_text())["projects"]:
        have.add(p["id"])
        for s in p.get("sources", []):
            if "brickz" in (s.get("url") or ""):
                have.add(s["url"].rstrip("/") + "/")
    return have


def landed_projects():
    have = existing_landed()
    best = {}
    for r in B.brickz_rows_all():
        if not r["landed"] or not r["tx_psf_median"] or not r["tx_price_median"]:
            continue
        outer = r["state"] == "selangor" and r["town_slug"] in OUTER
        if r["tx_count"] < (OUTER_MIN_TX if outer else K.MIN_TX):
            continue
        if not town_info(r["state"], r["town_slug"]):
            continue
        pid = "real-" + K.slug(r["name"]) + "-landed"
        if pid in have or r["brickz_url"].rstrip("/") + "/" in have:
            continue
        r = dict(r, id=pid, outer=outer, district=DISTRICT.get(r["town_slug"]) if r["state"] == "selangor" else None)
        if pid not in best or r["tx_count"] > best[pid]["tx_count"]:
            best[pid] = r
    # outer districts first, then by transactions
    return sorted(best.values(), key=lambda r: (not r["outer"], -r["tx_count"]))


# ---------------- names ----------------
ESTATE_WORDS = {"taman", "tmn", "desa", "bandar", "baru", "baharu", "kampung", "kampong", "kg", "perumahan", "seri", "sri",
                "fasa", "phase", "rumah", "murah", "kos", "rendah", "site", "the", "ladang", "and", "dan", "lot", "pl", "sl",
                "rm", "tambahan", "seksyen", "section", "pusat", "new", "town", "township", "city"}


def search_name(name):
    """Name used for the Mudah query: before '(' and ','  ("TAMAN BERLIAN, SABAK BERNAM" -> "TAMAN BERLIAN")."""
    base = re.sub(r"\([^)]*\)", "", name)
    base = re.split(r"[,/]", base)[0].replace("@", " ").strip(" -&")
    return re.sub(r"\s+", " ", base) or name


def _core(s):
    return tuple(t for t in K.toks(s) if t not in ESTATE_WORDS and not t.isdigit() and len(t) > 1)


TOWN_CORES = None


def distinctive(name, town_en):
    """Words of the estate name beyond its own town's name; empty when the name is just a town / section name
    ("PUNCAK ALAM", "SEKSYEN 17", "BANDAR UTAMA") -> no rents for it."""
    global TOWN_CORES
    if TOWN_CORES is None:
        names = [v[1] for v in B.TOWNS.values()] + [v[2] for v in K.BATCH1.values()] + [v[1] for v in NEW_TOWNS.values()]
        TOWN_CORES = {_core(re.sub(r"\([^)]*\)", "", n)) for n in names} | {("tun", "dr", "ismail"), ("ttdi",), ("kl",)}
    core = _core(search_name(name))
    if not core or core in TOWN_CORES:
        return []
    own = set(_core(town_en))
    return [t for t in core if t not in own] or ([] if set(core) <= own else list(core))


def variants(name):
    vs = [search_name(name)] + [v for v in K.name_variants(name, {}) if "," not in v]
    vs += re.findall(r"\(([^)]+)\)", name)
    out = []
    for v in vs:
        v = v.strip()
        if v and v.lower() not in [o.lower() for o in out] and not re.fullmatch(r"[A-Z]/L\s*\d+|R/M.*|S/L\s*\d+", v.upper()):
            out.append(v)
    return out


# ---------------- Mudah ----------------
def parse_cards(page):
    """ld+json ItemList (price, size, rooms, url, title) + the card text (location line, house type), by title."""
    items = []
    for m in re.finditer(r'<script[^>]*application/ld\+json[^>]*>(.*?)</script>', page, re.S):
        try:
            data = json.loads(m.group(1))
        except Exception:
            continue
        for block in data if isinstance(data, list) else [data]:
            if not isinstance(block, dict) or block.get("@type") != "ItemList":
                continue
            for el in block.get("itemListElement", []):
                it = el.get("item", {}); place = it.get("itemOffered", {})
                props = {p.get("name"): p.get("value") for p in place.get("additionalProperty", [])}
                items.append(dict(title=htmlmod.unescape(place.get("name", "")), price=scrape.num(str(it.get("price") or "")),
                                  size=scrape.num(str(props.get("Floor Size") or "")),
                                  rooms=scrape.num(str(props.get("Number of Rooms") or "")), url=it.get("url") or place.get("url"),
                                  loc=None, kind=None))
    txt = re.sub(r"<[^>]+>", "|", page)
    segs = [htmlmod.unescape(s).strip() for s in re.split(r"\|+", txt)]
    segs = [s for s in segs if s]
    info = {}
    for i, s in enumerate(segs[:-3]):
        if re.fullmatch(r"RM [\d,]+", s) and segs[i + 1] == "per month":
            title, loc = segs[i + 2], segs[i + 3]
            kind = None
            for j in range(i + 4, min(i + 10, len(segs))):
                if re.fullmatch(r"RM [\d,]+", segs[j]):
                    break
                if segs[j].endswith("sq.ft") and j + 1 < len(segs):
                    kind = segs[j + 1]
                    break
            info.setdefault(title, (loc, kind))
    for it in items:
        if it["title"] in info:
            it["loc"], it["kind"] = info[it["title"]]
    return items


def mudah_raw(term, region):
    url = f"https://www.mudah.my/{region}/houses-for-rent"
    page = None
    for attempt in range(3):
        try:
            page = scrape.fetch(url, params={"q": term})
            break
        except Exception as e:
            wait = 60 * 2 ** attempt
            print(f"  network error on {term} (try {attempt + 1}/3): {type(e).__name__}; waiting {wait}s", flush=True)
            time.sleep(wait)
    else:
        return None, "network_error"
    if page is None:
        return None, "http_error"
    if re.search(r"cf-chl|challenge-platform|captcha", page, re.I) and "ItemList" not in page:
        return None, "challenge"
    return parse_cards(page), "ok"


def cmd_mudah():
    scrape.DELAY["www.mudah.my"] = MUDAH_DELAY
    store = json.loads(MUDAH_FP.read_text()) if MUDAH_FP.exists() else {}
    store = {k: v for k, v in store.items() if v.get("status") == "ok"}
    ps = landed_projects()
    todo = [p for p in ps if p["id"] not in store]
    only = sys.argv[2] if len(sys.argv) > 2 else None
    if only == "outer":
        todo = [p for p in todo if p["outer"]]
    print(f"mudah: {len(ps)} landed projects, {len(todo)} to search", flush=True)
    strikes, i = 0, 0
    while i < len(todo):
        p = todo[i]
        if (ROOT / "STOP_LANDED").exists():
            print("stop file found"); break
        _, en, _, _ = town_info(p["state"], p["town_slug"])
        if not distinctive(p["name"], en):
            store[p["id"]] = dict(term=None, status="ok", skipped="town or generic name", cards=[], at=None)
            i += 1; continue
        term = " ".join(scrape.tokens(search_name(p["name"])))
        items, status = mudah_raw(term, p["state"])
        if status == "challenge":
            print("challenge page: stopping (not retried)", flush=True); break
        if status == "network_error":
            print(f"  skipped {p['name']} after 3 network errors", flush=True)
            i += 1; continue
        if status != "ok":
            strikes += 1
            if strikes >= 3:
                print("3 rate-limit responses in a row: stopping; re-run later to continue", flush=True); break
            wait = 120 * 2 ** (strikes - 1)
            print(f"  {status} on {p['name']}: waiting {wait}s", flush=True)
            time.sleep(wait); continue
        strikes = 0
        store[p["id"]] = dict(term=term, status="ok", cards=items, at=time.strftime("%Y-%m-%dT%H:%M+08:00"))
        if i % 5 == 0 or i == len(todo) - 1:
            MUDAH_FP.write_text(json.dumps(store, ensure_ascii=False))
        print(f"  {i + 1}/{len(todo)} {p['name']} [{p['town_slug']}]: {len(items)} results", flush=True)
        i += 1
    MUDAH_FP.write_text(json.dumps(store, ensure_ascii=False))
    print("searched", len(store), "of", len(ps))


def cmd_locs():
    locs = json.loads(LOCS_FP.read_text()) if LOCS_FP.exists() else {}
    store = json.loads(MUDAH_FP.read_text()) if MUDAH_FP.exists() else {}
    names = sorted({c["loc"] for v in store.values() for c in v.get("cards", []) if c.get("loc")} - {k for k, v in locs.items() if v})
    print("locs to geocode", len(names), flush=True)
    # Photon (komoot, OSM data) so this does not share Nominatim's 1 req/s budget with `geo`; places only, in Malaysia
    scrape.DELAY["photon.komoot.io"] = 1.5
    for n in names:
        try:
            js = scrape.fetch("https://photon.komoot.io/api/", kind="json",
                              params={"q": n + ", Malaysia", "limit": 5, "osm_tag": "place"}) or {}
        except Exception as e:
            print("  photon error", n, type(e).__name__, flush=True); time.sleep(20); continue
        hits = [f for f in js.get("features", []) if f["properties"].get("countrycode") == "MY"
                and re.search(r"Selangor|Kuala Lumpur|Putrajaya|Negeri Sembilan|Perak", f["properties"].get("state") or f["properties"].get("city") or "")]
        locs[n] = [round(hits[0]["geometry"]["coordinates"][1], 4), round(hits[0]["geometry"]["coordinates"][0], 4)] if hits else None
        LOCS_FP.write_text(json.dumps(locs, ensure_ascii=False, indent=0))
    print("geocoded", sum(1 for v in locs.values() if v), "of", len(locs))


# ---------------- town centres / coordinates ----------------
def cmd_towns():
    towns = json.loads(B.TOWNS_FP.read_text())
    for (st, ts), (aid, en, zh) in NEW_TOWNS.items():
        k = f"{st}/{ts}"
        if k in towns and towns[k]:
            continue
        js = B.nominatim(f"{en}, {'Selangor' if st == 'selangor' else 'Kuala Lumpur'}, Malaysia", limit=1)
        towns[k] = [round(float(js[0]["lat"]), 4), round(float(js[0]["lon"]), 4)] if js else None
        print(k, towns[k], flush=True)
    B.TOWNS_FP.write_text(json.dumps(towns, indent=1))


def radius(p):
    return 0.13 if p["outer"] else B.RADIUS   # outer Brickz towns (Ijok, Kuala Selangor, ...) span 20+ km


OVERPASS_Q = """[out:json][timeout:300];
(
  way["landuse"="residential"]["name"](2.55,100.80,3.95,101.98);
  relation["landuse"="residential"]["name"](2.55,100.80,3.95,101.98);
  node["place"~"neighbourhood|suburb|quarter|village|hamlet"]["name"](2.55,100.80,3.95,101.98);
  way["place"~"neighbourhood|suburb|quarter"]["name"](2.55,100.80,3.95,101.98);
);
out center tags;"""


def cmd_overpass():
    if OVERPASS_FP.exists():
        print("cached", OVERPASS_FP); return
    from curl_cffi import requests
    r = requests.post("https://overpass-api.de/api/interpreter", data={"data": OVERPASS_Q},
                      headers={"User-Agent": scrape.UA_NOTE}, timeout=400)
    r.raise_for_status()
    OVERPASS_FP.write_text(r.text)
    print("elements", len(r.json()["elements"]))


def accept(name, g):
    """kv_batch2.accept_geo, plus the estate names after '@' / ',' (e.g. "HAMLET@THE MEADOWS")."""
    if not g:
        return False
    g = list(g)
    m = re.match(r"(?i)(taman|tmn|bandar)\s+(.+)", g[3] or "")
    if m and m.group(1).lower() not in K.toks(name):   # "Taman Alam Perdana" (OSM) is the estate "ALAM PERDANA"
        g[3] = m.group(2)
    return any(B.accept_geo(v, g) for v in variants(name))


def geocode(p, c):
    rad = radius(p)
    vb = f"{c[1] - rad},{c[0] + rad},{c[1] + rad},{c[0] - rad}"
    for q in variants(p["name"].title())[:2]:
        for h in B.nominatim(q, viewbox=vb, bounded=1):
            nm = (h.get("namedetails") or {}).get("name") or h.get("name")
            g = [round(float(h["lat"]), 6), round(float(h["lon"]), 6), f"{h.get('category')}/{h.get('type')}", nm]
            if math.dist(g[:2], c) <= rad and accept(p["name"], g):
                return g
    return None


def cmd_geo():
    geo = json.loads(GEO_FP.read_text()) if GEO_FP.exists() else {}
    todo = [p for p in landed_projects() if p["id"] not in geo]
    print(f"geo: {len(todo)} to do", flush=True)
    for i, p in enumerate(todo):
        c = town_info(p["state"], p["town_slug"])[3]
        geo[p["id"]] = geocode(p, c) if c else None
        if i % 10 == 0 or i == len(todo) - 1:
            GEO_FP.write_text(json.dumps(geo, ensure_ascii=False, indent=0))
            print(f"  {i + 1}/{len(todo)} {p['name']}: {geo[p['id']]}", flush=True)
    GEO_FP.write_text(json.dumps(geo, ensure_ascii=False, indent=0))
    print("hits", sum(1 for v in geo.values() if v), "of", len(geo))


def osm_index():
    out = []
    for fp in (B.OVERPASS_FP, OVERPASS_FP):
        if not fp.exists():
            continue
        for e in json.loads(fp.read_text())["elements"]:
            t = e.get("tags", {})
            lat, lng = (e.get("lat"), e.get("lon")) if e["type"] == "node" else ((e.get("center") or {}).get("lat"), (e.get("center") or {}).get("lon"))
            if lat is None or not t.get("name"):
                continue
            kind = ("building/" + t["building"]) if "building" in t else ("landuse/" + t["landuse"]) if "landuse" in t else ("place/" + t.get("place", ""))
            if kind in ("place/village", "place/hamlet", "place/suburb", "place/quarter"):
                kind = "place/neighbourhood"   # village-level estates ("Kampung ...") are areas, treated like neighbourhoods
            out.append((lat, lng, kind, t["name"]))
    return out


def cmd_osm():
    geo = json.loads(GEO_FP.read_text()) if GEO_FP.exists() else {}
    idx = osm_index()
    added = amb = 0
    for p in landed_projects():
        if accept(p["name"], geo.get(p["id"])):
            continue
        c = town_info(p["state"], p["town_slug"])[3]
        if not c:
            continue
        rad = radius(p)
        hits = [h for h in idx if abs(h[0] - c[0]) <= rad and abs(h[1] - c[1]) <= rad and math.dist(h[:2], c) <= rad and accept(p["name"], list(h))]
        if not hits:
            continue
        pref = [h for h in hits if not h[2].startswith("place/")] or hits
        if max(math.dist(a[:2], b[:2]) for a in pref for b in pref) > 0.008:
            amb += 1
            continue
        h = min(pref, key=lambda h: (not h[2].startswith(("landuse/residential", "building/")), math.dist(h[:2], c)))
        geo[p["id"]] = [round(h[0], 6), round(h[1], 6), h[2], h[3]]
        added += 1
    GEO_FP.write_text(json.dumps(geo, ensure_ascii=False, indent=0))
    print(f"overpass: {added} new points, {amb} ambiguous (left unmapped)")


# ---------------- build ----------------
def km(a, b):
    return math.dist(a, b) * 111.0


def match_ads(p, cards, ref, locs):
    vs = variants(p["name"].title())
    keep, seen, why = [], set(), collections.Counter()
    for it in cards:
        if not any(scrape.title_matches(v, it["title"]) for v in vs):
            why["title"] += 1; continue
        # 700 sqft floor: a 450–650 sqft "1/2-bed" is a condo or a room, not a house.
        # Ads with 0–1 rooms are the same (studio / 1-bed apartment).
        if not (it["price"] and it["size"] and 700 <= it["size"] <= 10000):
            why["size"] += 1; continue
        if it.get("rooms") is not None and it["rooms"] < 2:
            why["not a house"] += 1; continue
        lc = locs.get(it.get("loc") or "")
        if not lc or km(lc, ref) > LOC_KM:
            why["location"] += 1; continue
        if re.search(r"(?i)condo|apartment|flat|service|soho|studio", it.get("kind") or ""):
            why["not a house"] += 1; continue
        if title_says_room(it["title"]) or it["price"] < 350 or it["price"] / it["size"] < 0.30 or it["price"] / it["size"] > 15:
            why["room/price"] += 1; continue
        k = it["url"] or (it["title"], it["price"], it["size"])
        if k in seen:
            continue
        seen.add(k); keep.append(it)
    return keep, why


def yield_block(p, rents):
    """kl_expand.yield_block (same size-matched gross); landed: no maintenance, quit rent + insurance RM550/yr."""
    med = lambda xs: (sorted(xs)[len(xs) // 2] if len(xs) % 2 else sum(sorted(xs)[len(xs) // 2 - 1:len(xs) // 2 + 1]) / 2) if xs else None
    psf = p["tx_psf_median"]
    if not rents or not psf:
        return None, None, None
    gross = round(med([r["price"] * 12 / (psf * r["size"]) * 100 for r in rents]), 2)
    size_ref = med([r["size"] for r in rents]); value_ref = round(psf * size_ref)
    d_vac, d_assess = gross / 12, gross * 0.04
    d_fixed = 550 / value_ref * 100
    net = round(gross - d_vac - d_assess - d_fixed, 2)
    costs = dict(vacancy_months=1, assessment_rate=0.04, maint_psf=0, fixed_rm_yr=550, ref_size=size_ref,
                 ref_value=value_ref, ref_rent=med([r["price"] for r in rents]),
                 pts=dict(vacancy=round(d_vac, 3), assessment=round(d_assess, 3), maintenance=0.0, quit_rent_insurance=round(d_fixed, 3)))
    return gross, net, costs


def cmd_build():
    geo = json.loads(GEO_FP.read_text()) if GEO_FP.exists() else {}
    mudah = json.loads(MUDAH_FP.read_text()) if MUDAH_FP.exists() else {}
    locs = json.loads(LOCS_FP.read_text()) if LOCS_FP.exists() else {}
    ps = landed_projects()
    if "--searched" in sys.argv:   # batch deploys: only estates whose Mudah search is finished
        ps = [p for p in ps if p["id"] in mudah]
    if "--outer" in sys.argv:      # first batch: the four outer districts only
        ps = [p for p in ps if p["outer"]]
    # an ad matched by several estates counts only for the one(s) with the most distinctive words
    spec = {}
    for p in ps:
        spec[p["id"]] = len(distinctive(p["name"], town_info(p["state"], p["town_slug"])[1]))
    matched, best = {}, {}
    for p in ps:
        aid, en, zh, c = town_info(p["state"], p["town_slug"])
        g = geo.get(p["id"]) if accept(p["name"], geo.get(p["id"])) else None
        ref = g[:2] if g else c
        m = mudah.get(p["id"]) or {}
        ads, why = (match_ads(p, m.get("cards", []), ref, locs) if ref and spec[p["id"]] else ([], collections.Counter()))
        matched[p["id"]] = (ads, why, g)
        for a in ads:
            k = a["url"] or a["title"]
            best[k] = max(best.get(k, 0), spec[p["id"]])
    out, keep = [], []
    for p in ps:
        aid, en, zh, c = town_info(p["state"], p["town_slug"])
        ads, why, g = matched[p["id"]]
        ads = [a for a in ads if spec[p["id"]] >= best[a["url"] or a["title"]]]
        gross, net, costs = yield_block(p, ads)
        n = len(ads)
        show = gross is not None and n >= MIN_RENT_ADS and gross <= MAX_GROSS
        conf = "high" if n >= 8 and p["tx_count"] >= 15 else "medium" if n >= MIN_RENT_ADS and p["tx_count"] >= 5 else "low"
        m = mudah.get(p["id"]) or {}
        rec = dict(
            id=p["id"], name=p["name"].title(), area=aid, area_en=en, area_zh=zh, brickz_town=en, region="kv",
            district=p["district"], state=p["state"], lat=g[0] if g else None, lng=g[1] if g else None, on_map=bool(g),
            geo_source="osm" if g else "none", geo_precision=("estate" if g[2].startswith(("place/", "landuse/")) else "building") if g else None,
            geo_detail=(GEO_DETAIL + f" · {g[3]}") if g else None,
            excluded=None, rent_method="listings" if show else None, rent_estimate=None,
            tenure=p["tenure"], type="Landed", brickz_type=p["brickz_type"],
            tx=dict(psf_median=p["tx_psf_median"], psf_q=p["tx_psf_q"], price_median=p["tx_price_median"],
                    price_q=p["tx_price_q"], count=p["tx_count"], period=p["tx_period"]),
            ask_sale=dict(price_median=None, psf_median=None, count=0),
            ask_rent=dict(count=n if show else n, by_source=dict(PropertyGuru=0, Mudah=n),
                          rent_median=costs["ref_rent"] if costs else None, size_median=costs["ref_size"] if costs else None,
                          rent_psf_median=None,
                          samples=[dict(rent=a["price"], size=a["size"], rooms=a["rooms"], src="Mudah") for a in ads][:40]),
            gross_yield=gross if show else None, net_yield=net if show else None, net_costs=costs if show else None,
            gross_yield_vs_asking=None, yield_display=show, confidence=conf if show else "low",
            sources=[dict(name="Brickz.my (transacted)", url=p["brickz_url"]),
                     *([dict(name="Mudah.my (rent listings)", url=f"https://www.mudah.my/{p['state']}/houses-for-rent?q=" + "+".join((m.get('term') or '').split()))] if n else [])],
            scraped_at=m.get("at") if n else None, mudah_searched=bool(m), batch="kv-landed",
            drop_reasons=dict(why))
        out.append(rec)
        if rec["on_map"] or show:
            keep.append({k: v for k, v in rec.items() if k not in ("yield_display", "mudah_searched", "state", "drop_reasons")})
    summ = lambda xs: dict(projects=len(xs), searched=sum(x["mudah_searched"] for x in xs),
                           with_ads=sum(1 for x in xs if x["ask_rent"]["count"]), on_map=sum(x["on_map"] for x in xs),
                           yield_display=sum(x["yield_display"] for x in xs),
                           shown=sum(1 for x in xs if x["on_map"] or x["yield_display"]))
    summary = dict(summ(out), by_district={d: summ([x for x in out if x["district"] == d]) for d in sorted(set(DISTRICT.values()))})
    OUT.write_text(json.dumps(dict(generated_at=K.NOW.isoformat(timespec="minutes"), batch="kv-landed", summary=summary,
                                   projects=out), ensure_ascii=False, indent=1))
    SITE_OUT.write_text(json.dumps(dict(generated_at=K.NOW.isoformat(timespec="minutes"), batch="kv-landed", projects=keep),
                                   ensure_ascii=False, separators=(",", ":")))
    print(json.dumps(summary, ensure_ascii=False, indent=1))


GEO_DETAIL = "OpenStreetMap object whose own name matches the estate (Nominatim / Overpass, inside the Brickz town, 2026-12-01)"

if __name__ == "__main__":
    {"towns": cmd_towns, "mudah": cmd_mudah, "locs": cmd_locs, "overpass": cmd_overpass, "geo": cmd_geo,
     "osm": cmd_osm, "build": cmd_build}[sys.argv[1]]()
