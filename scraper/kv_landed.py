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
  kv_landed.py geofill    # landed rematch + Photon / Nominatim (resumable; --dry to preview)
  kv_landed.py geofill-district  # same, but bounded by the district polygon (not the town radius)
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
    outer = p.get("outer")
    if outer is None:
        outer = p.get("state") == "selangor" and p.get("town_slug") in OUTER
    return 0.13 if outer else B.RADIUS   # outer Brickz towns (Ijok, Kuala Selangor, ...) span 20+ km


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


# ---------------- landed pin matching ----------------
# Synonyms so "Serenia City" can match "Bandar Serenia", "Tmn" = "Taman", etc.
_SYN = {"city": "bandar", "tmn": "taman", "kg": "kampung", "kampong": "kampung",
        "sri": "seri", "baharu": "baru", "gardens": "garden", "residences": "residence",
        "residensi": "residence"}
_PREFIX = {"taman", "bandar", "desa", "kampung", "perumahan", "the", "township"}
_OK_EXTRA = {"phase", "fasa", "seksyen", "section", "lbs", "eco", "kampung", "kampong"}
# A leftover of only these words is too common to accept a looser OSM name.
_WEAK = {"jaya", "indah", "permai", "damai", "utama", "baru", "park", "garden", "alam",
         "impian", "sentosa", "perdana", "mutiara", "mesra", "emas", "bestari", "mewah",
         "bukit", "mas", "idaman", "bayu", "desa", "raya", "sentral", "height", "heights",
         "hills", "residence", "residences", "garden", "gardens", "park", "pelabuhan", "port"}
_NOT_POI = re.compile(
    r"(?i)\b(petron|shell|caltex|petronas|petrol|tesco|giant|aeon|apartment|apartmen|"
    r"kondominium|condominium|flat|pangsapuri)\b")
_BAD_KIND_EXTRA = {"commercial", "retail", "industrial", "warehouse", "office", "hotel"}


def _norm_toks(s):
    return [_SYN.get(t, t) for t in K.toks(s)]


# Optional trailing suffixes stripped on both sides ("Lucky Garden" = "Taman Lucky")
# Not "desa"/"taman": those are part of names like "Taman Orkid Desa".
_SUFFIX = {"garden", "gardens", "park", "township", "bandar"}


def _strip_prefix(toks):
    toks = list(toks)
    if toks and toks[0] in _PREFIX:
        toks.pop(0)
    while len(toks) > 1 and toks[-1] in _SUFFIX:
        toks.pop()
    return toks


def estate_toks(name):
    return _strip_prefix(_norm_toks(search_name(name)))


def _kind_ok(kind, osm_name, proj_name):
    if not kind:
        return False
    if kind.startswith("place/") and kind.split("/", 1)[1] in (
            "neighbourhood", "suburb", "quarter", "village", "hamlet", "locality",
            "town", "island", "city"):
        return True
    if kind.startswith("landuse/residential"):
        return True
    if kind.startswith("building/"):
        b = kind.split("/", 1)[1]
        if b in B.BAD_BUILDING or b in _BAD_KIND_EXTRA:
            return False
        return True
    return False


def accept_landed(name, g, town_en=None):
    """Accept an OSM / Photon / Nominatim hit only when the object's own name matches the
    estate and the pin is not a school, station, petrol station or apartment block.
    Does not require the estate to start with Taman/Desa/Bandar (Alam Impian, Serenia City).
    Never uses a town-centre coordinate as a fallback."""
    if not g or not g[3]:
        return False
    kind, osm = g[2], g[3]
    if kind in ("place/village", "place/hamlet", "place/suburb", "place/quarter", "place/locality"):
        kind = "place/neighbourhood"
        g = [g[0], g[1], kind, osm]
    if not _kind_ok(kind, osm, name):
        return False
    if B.NOT_HOME.search(osm) or B.STATION_CODE.match(osm):
        return False
    if _NOT_POI.search(osm) and not _NOT_POI.search(name):
        return False
    for v in variants(name) + [name]:
        if _tokens_match(v, osm, town_en):
            return True
    return False


def _leading_prefix(s):
    toks = _norm_toks(s)
    return toks[0] if toks and toks[0] in _PREFIX else None


def _tokens_match(proj, osm, town_en):
    raw_pt, ot = estate_toks(proj), _strip_prefix(_norm_toks(osm))
    if not raw_pt or not ot:
        return False
    pt = list(raw_pt)
    town = set(_norm_toks(town_en or ""))
    # "Taman Velox Rawang" in Rawang may match "Taman Velox"; only when the full town
    # name is a trailing suffix, never a single shared word ("Saujana Damansara" in Damansara Damai).
    if town and pt and pt[-1] in town:
        cut = list(pt)
        while cut and cut[-1] in town:
            cut.pop()
        stripped = set(pt) - set(cut)
        if stripped == town and cut and any(t not in _WEAK and not t.isdigit() for t in cut):
            pt = cut
    # Setia Alam precincts are mapped in OSM as "Impian 4", "Indah 9", "Damai 14"
    town_l = " ".join(_norm_toks(town_en or ""))
    if town_l == "setia alam" and pt and pt[0] == "setia" and len(pt) >= 2 and pt[1] in {"impian", "indah", "damai"}:
        pt = pt[1:]
    ps, os_ = set(pt), set(ot)
    pn, on = {t for t in pt if t.isdigit()}, {t for t in ot if t.isdigit()}
    if pn and on and pn != on:          # "Setia Impian 4" is not "Impian 8"
        return False
    missing = ps - os_
    # parent township may omit the phase number only when the rest of the name is the same
    # and still has a distinctive word ("Taman Pelangi Semenyih 2" → "Taman Pelangi Semenyih",
    # but "Setia Indah 9" is not the generic "Taman Indah")
    # Compare the unstripped name so "Setia Indah 9" is not a parent of "Taman Indah"
    raw_rest = set(t for t in raw_pt if not t.isdigit())
    osm_rest = set(t for t in ot if not t.isdigit())
    town_l = set(_norm_toks(town_en or ""))
    # "Subang 2" is not the parent of "Taman Subang" (one leftover town-like word).
    if missing <= pn and raw_rest == osm_rest and len(raw_rest) >= 2:
        missing = set()
    if missing:
        return False
    extra = os_ - ps - _OK_EXTRA - on
    if extra:
        return False
    # "Bangsar Park" / "Kepong Garden" must not collapse to the town itself
    raw = set(_norm_toks(search_name(proj)))
    extra_qual = {t for t in raw if t not in town and t not in _PREFIX and not t.isdigit()}
    if town and set(t for t in pt if not t.isdigit()) <= town and extra_qual:
        return False
    distinctive = [t for t in pt if t not in _WEAK and not t.isdigit()]
    if not distinctive:
        # "Taman Jaya" / "Taman Indah": leftover and the leading prefix must both agree
        a = [t for t in pt if not t.isdigit()]
        b = [t for t in ot if not t.isdigit()]
        if a != b or _leading_prefix(proj) not in (None, _leading_prefix(osm)):
            return False
    return True


def accept(name, g, town_en=None):
    """Landed name match, then the older condo accept_geo (with Taman/Bandar stripped from the
    OSM name) so every pin already on the map still counts."""
    if not g:
        return False
    g = list(g)
    if accept_landed(name, g, town_en):
        return True
    m = re.match(r"(?i)(taman|tmn|bandar)\s+(.+)", g[3] or "")
    if m and m.group(1).lower() not in K.toks(name):
        g = [g[0], g[1], g[2], m.group(2)]
    return any(B.accept_geo(v, g) for v in variants(name))


def in_town(g, p, c):
    return bool(c and g and math.dist(g[:2], c) <= radius(p))


def pick_hit(name, hits, p, c, town_en):
    """Prefer an exact name + residential landuse; leave the estate unmapped when several
    equally good hits are more than ~900 m apart."""
    ok = [h for h in hits if in_town(h, p, c) and accept_landed(name, list(h), town_en)]
    if not ok:
        return None

    def exact(h):
        return estate_toks(name) == _strip_prefix(_norm_toks(h[3]))

    pool = [h for h in ok if exact(h)] or ok
    pref = [h for h in pool if (h[2] or "").startswith("landuse/residential")] or \
           [h for h in pool if (h[2] or "").startswith("place/")] or pool
    if max(math.dist(a[:2], b[:2]) for a in pref for b in pref) > 0.008:
        return None
    return min(pref, key=lambda h: (
        0 if exact(h) else 1,
        0 if (h[2] or "").startswith("landuse/residential") else 1,
        math.dist(h[:2], c)))


def query_names(p, town_en, district):
    """A few name variants, with Taman/Bandar/Desa prefixes and town / district qualifiers."""
    base = []
    for v in variants(p["name"].title())[:3]:
        if v and v.lower() not in {x.lower() for x in base}:
            base.append(v)
    n0 = search_name(p["name"]).title()
    if n0 and not re.match(r"(?i)(taman|tmn|bandar|desa|kampung|kampong)\b", n0):
        for pref in ("Taman", "Bandar", "Desa"):
            base.append(f"{pref} {n0}")
    if re.search(r"(?i)\bcity\b", n0):
        stem = re.sub(r"(?i)\bcity\b", "", n0).strip()
        if stem:
            base += [stem, f"Bandar {stem}"]
    st = "Selangor" if p["state"] == "selangor" else "Kuala Lumpur"
    out = []
    for n in base:
        for q in (n, f"{n}, {town_en}", f"{n}, {town_en}, {st}"):
            if district and q == n:
                out.append(f"{n}, {district}")
            if q not in out:
                out.append(q)
    # cap: first raw name, prefixed forms, then qualified (enough for one estate)
    seen, slim = set(), []
    for q in out:
        k = q.lower()
        if k not in seen:
            seen.add(k); slim.append(q)
    return slim[:8]


def photon_hits(q, c):
    scrape.DELAY["photon.komoot.io"] = 1.5
    try:
        js = scrape.fetch("https://photon.komoot.io/api/", kind="json",
                          params={"q": q, "lat": c[0], "lon": c[1], "limit": 8}) or {}
    except Exception as e:
        print(f"  photon error {q!r}: {type(e).__name__}", flush=True)
        time.sleep(15)
        return []
    out = []
    for f in js.get("features", []):
        pr = f.get("properties") or {}
        if pr.get("countrycode") != "MY":
            continue
        lng, lat = f["geometry"]["coordinates"]
        key, val = pr.get("osm_key") or "", pr.get("osm_value") or ""
        if key == "place":
            kind = "place/neighbourhood" if val in (
                "neighbourhood", "suburb", "quarter", "village", "hamlet", "locality",
                "town", "island", "city") else f"place/{val}"
        elif key == "landuse":
            kind = f"landuse/{val}"
        elif key == "building":
            kind = f"building/{val or 'yes'}"
        else:
            continue
        nm = pr.get("name") or ""
        if nm:
            out.append([round(float(lat), 6), round(float(lng), 6), kind, nm])
    return out


def nominatim_hits(q, c, rad):
    vb = f"{c[1] - rad},{c[0] + rad},{c[1] + rad},{c[0] - rad}"
    out = []
    try:
        for h in B.nominatim(q, viewbox=vb, bounded=1):
            nm = (h.get("namedetails") or {}).get("name") or h.get("name") or h.get("display_name", "").split(",")[0]
            cat, typ = h.get("category") or "", h.get("type") or ""
            kind = f"{cat}/{typ}"
            if typ in ("village", "hamlet", "suburb", "quarter", "locality", "town", "island", "city"):
                kind = "place/neighbourhood"
            out.append([round(float(h["lat"]), 6), round(float(h["lon"]), 6), kind, nm])
    except Exception as e:
        print(f"  nominatim error {q!r}: {type(e).__name__}", flush=True)
        time.sleep(15)
    return out


def geofill_priority(ps, geo):
    """Yield-but-unmapped first, then Sepang/Cyberjaya/Dengkil, then the rest by transactions."""
    def key(p):
        g = geo.get(p["id"])
        mapped = accept(p["name"], g, town_info(p["state"], p["town_slug"])[1] if town_info(p["state"], p["town_slug"]) else None)
        if mapped:
            return (9, 0)
        sep = p["town_slug"] in ("sepang", "cyberjaya", "dengkil") or "serenia" in p["name"].lower()
        # yield is on the built file; use mudah ads + tx as a stand-in when building from source
        return (0 if sep else 1, -p["tx_count"])
    return [p for p in sorted(ps, key=key)]


def cmd_geofill():
    """Rematch the Overpass extract with landed accept, then Photon + Nominatim for the rest.
    Resumable: writes kv_landed_geo.json as it goes. --dry prints hits and writes nothing."""
    dry = "--dry" in sys.argv
    geo = json.loads(GEO_FP.read_text()) if GEO_FP.exists() else {}
    idx = osm_index()
    ps = landed_projects()
    added = amb = already = 0
    todo_api = []
    for p in ps:
        info = town_info(p["state"], p["town_slug"])
        if not info:
            continue
        aid, en, zh, c = info
        if accept(p["name"], geo.get(p["id"]), en) and in_town(geo.get(p["id"]), p, c):
            already += 1
            continue
        if not c:
            todo_api.append(p); continue
        rad = radius(p)
        nearby = [h for h in idx if abs(h[0] - c[0]) <= rad and abs(h[1] - c[1]) <= rad]
        h = pick_hit(p["name"], nearby, p, c, en)
        if h:
            rec = [round(h[0], 6), round(h[1], 6), h[2], h[3]]
            if not dry:
                geo[p["id"]] = rec
            added += 1
            print(f"  osm {p['name']} [{p['town_slug']}] -> {h[3]} ({h[2]} {h[0]:.4f},{h[1]:.4f})", flush=True)
        else:
            # count ambiguity separately when accept matched more than one far-apart hit
            hits = [x for x in nearby if in_town(x, p, c) and accept_landed(p["name"], list(x), en)]
            if hits:
                amb += 1
                print(f"  amb {p['name']} [{p['town_slug']}]: " +
                      "; ".join(f"{x[3]} ({x[0]:.4f},{x[1]:.4f})" for x in hits[:4]), flush=True)
            else:
                todo_api.append(p)
    if not dry and added:
        GEO_FP.write_text(json.dumps(geo, ensure_ascii=False, indent=0))
    print(f"overpass rematch: {added} new, {amb} ambiguous, {already} already mapped, {len(todo_api)} still open", flush=True)
    if dry:
        print("dry run: stopping before Photon / Nominatim")
        return

    # priority: yield-but-unmapped and Sepang / Cyberjaya / Serenia, then high transaction counts
    yielded = set()
    if OUT.exists():
        yielded = {x["id"] for x in json.loads(OUT.read_text())["projects"] if x.get("yield_display")}
    def prio(p):
        sep = p["town_slug"] in ("sepang", "cyberjaya", "dengkil") or "serenia" in p["name"].lower()
        yld = p["id"] in yielded
        return (0 if (sep or yld) else 1, 0 if sep else 1, -p["tx_count"])
    todo_api.sort(key=prio)
    # keep the session to a deployable batch: stop API work after --limit or 12 minutes
    limit = None
    if "--limit" in sys.argv:
        limit = int(sys.argv[sys.argv.index("--limit") + 1])
    t_api = time.time()
    api_added = 0
    for i, p in enumerate(todo_api):
        if limit is not None and i >= limit:
            print(f"  api limit {limit} reached", flush=True); break
        if time.time() - t_api > 12 * 60:
            print("  api 12-minute budget reached; remaining estates next run", flush=True); break
        aid, en, zh, c = town_info(p["state"], p["town_slug"])
        if not c:
            continue
        if accept(p["name"], geo.get(p["id"]), en) and in_town(geo.get(p["id"]), p, c):
            continue
        rad = radius(p)
        got = None
        qs = query_names(p, en, p.get("district"))
        # Photon first (own rate budget), then Nominatim, first accepted hit wins
        for q in qs[:4]:
            hits = photon_hits(q, c)
            got = pick_hit(p["name"], hits, p, c, en)
            if got:
                src = "photon"; break
        if not got:
            for q in qs[:3]:
                hits = nominatim_hits(q, c, rad)
                got = pick_hit(p["name"], hits, p, c, en)
                if got:
                    src = "nominatim"; break
        if got:
            geo[p["id"]] = [round(got[0], 6), round(got[1], 6), got[2], got[3]]
            api_added += 1
            print(f"  {src} {p['name']} [{p['town_slug']}] -> {got[3]} ({got[2]} {got[0]:.4f},{got[1]:.4f})", flush=True)
        if i % 5 == 0 or i == len(todo_api) - 1:
            GEO_FP.write_text(json.dumps(geo, ensure_ascii=False, indent=0))
            print(f"  api {i + 1}/{len(todo_api)} added {api_added}", flush=True)
    GEO_FP.write_text(json.dumps(geo, ensure_ascii=False, indent=0))
    print(f"geofill api: {api_added} new; geo hits {sum(1 for v in geo.values() if v)} of {len(geo)}")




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
        en_c = town_info(p["state"], p["town_slug"])
        if not en_c:
            continue
        if accept(p["name"], geo.get(p["id"]), en_c[1]):
            continue
        c = en_c[3]
        if not c:
            continue
        rad = radius(p)
        hits = [h for h in idx if abs(h[0] - c[0]) <= rad and abs(h[1] - c[1]) <= rad and math.dist(h[:2], c) <= rad and accept(p["name"], list(h), en_c[1])]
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
        g = geo.get(p["id"]) if accept(p["name"], geo.get(p["id"]), en) else None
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



# ---------------- district-bounded geofill ----------------
DISTRICT_POLY_FP = CACHE / "district_polygons.json"

# Brickz town slug -> OSM administrative district (Selangor daerah, or Kuala Lumpur).
TOWN_ADMIN = {
    "sepang": "Sepang", "cyberjaya": "Sepang", "dengkil": "Sepang",
    "banting": "Kuala Langat", "jenjarom": "Kuala Langat", "tanjong-duabelas": "Kuala Langat",
    "teluk-panglima-garang": "Kuala Langat", "tanjong-sepat": "Kuala Langat",
    "kuala-selangor": "Kuala Selangor", "tanjong-karang": "Kuala Selangor",
    "bestari-jaya": "Kuala Selangor", "ijok": "Kuala Selangor", "jeram": "Kuala Selangor",
    "ujong-permatang": "Kuala Selangor", "puncak-alam": "Kuala Selangor",
    "sabak-bernam": "Sabak Bernam", "sungai-besar": "Sabak Bernam",
    "bagan-nakhoda-omar": "Sabak Bernam", "pasir-panjang": "Sabak Bernam",
    "kuala-kubu-bharu": "Hulu Selangor", "ulu-yam": "Hulu Selangor", "kalumpang": "Hulu Selangor",
    "kerling": "Hulu Selangor", "rasa": "Hulu Selangor", "batu-arang": "Hulu Selangor",
    "batang-kali": "Hulu Selangor", "serendah": "Hulu Selangor", "ulu-bernam": "Hulu Selangor",
    "rawang": "Gombak", "selayang": "Gombak", "batu-caves": "Gombak", "gombak": "Gombak",
    "ulu-kelang": "Gombak", "kepong": "Gombak",
    "kajang": "Hulu Langat", "semenyih": "Hulu Langat", "bangi": "Hulu Langat",
    "cheras": "Hulu Langat", "ulu-langat": "Hulu Langat", "beranang": "Hulu Langat",
    "balakong": "Hulu Langat", "sungai-long": "Hulu Langat", "ampang": "Hulu Langat",
    "klang": "Klang", "kapar": "Klang", "port-klang": "Klang", "pandamaran": "Klang",
    "bukit-raja": "Klang", "bandar-bukit-raja": "Klang",
    "petaling-jaya": "Petaling", "shah-alam": "Petaling", "puchong": "Petaling",
    "seri-kembangan": "Petaling", "kota-damansara": "Petaling", "setia-alam": "Petaling",
    "glenmarie": "Petaling", "sunway": "Petaling", "damansara-damai": "Petaling",
    "damansara-perdana": "Petaling", "bandar-sri-damansara": "Petaling",
    "bandar-kinrara": "Petaling", "sungai-buloh": "Petaling", "subang-jaya": "Petaling",
    "ara-damansara": "Petaling", "mutiara-damansara": "Petaling", "bandar-utama": "Petaling",
    "saujana-utama": "Petaling", "tropicana": "Petaling",
}


def admin_district(p):
    if p["state"] == "kuala-lumpur":
        return "Kuala Lumpur"
    return TOWN_ADMIN.get(p["town_slug"]) or p.get("district")


def _pip(lat, lng, ring):
    x, y = lng, lat
    inside = False
    n = len(ring)
    j = n - 1
    for i in range(n):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / ((yj - yi) or 1e-18) + xi:
            inside = not inside
        j = i
    return inside


def _seg_dist(lat, lng, x1, y1, x2, y2):
    """Distance in degrees from (lat,lng) to the segment (x,y are lng,lat)."""
    dx, dy = x2 - x1, y2 - y1
    if dx == 0 and dy == 0:
        return math.hypot(lng - x1, lat - y1)
    t = max(0.0, min(1.0, ((lng - x1) * dx + (lat - y1) * dy) / (dx * dx + dy * dy)))
    return math.hypot(lng - (x1 + t * dx), lat - (y1 + t * dy))


def point_in_geom(lat, lng, geom, buffer=0.02):
    """True if (lat,lng) is inside a GeoJSON Polygon / MultiPolygon, or within `buffer` degrees
    of its boundary (so an estate on a district edge still counts)."""
    if not geom:
        return False
    typ, coords = geom.get("type"), geom.get("coordinates") or []
    polys = [coords] if typ == "Polygon" else coords if typ == "MultiPolygon" else []
    for poly in polys:
        if not poly:
            continue
        outer, holes = poly[0], poly[1:]
        if _pip(lat, lng, outer) and not any(_pip(lat, lng, h) for h in holes):
            return True
        xs = [p[0] for p in outer]; ys = [p[1] for p in outer]
        if not (min(xs) - buffer <= lng <= max(xs) + buffer and min(ys) - buffer <= lat <= max(ys) + buffer):
            continue
        for (x1, y1), (x2, y2) in zip(outer, outer[1:]):
            if _seg_dist(lat, lng, x1, y1, x2, y2) <= buffer:
                return True
    return False


_DISTRICT_POLYS = None


def district_polys():
    global _DISTRICT_POLYS
    if _DISTRICT_POLYS is None:
        _DISTRICT_POLYS = json.loads(DISTRICT_POLY_FP.read_text())
    return _DISTRICT_POLYS


def district_bbox(name):
    geom = district_polys()[name]["geojson"]
    typ, coords = geom["type"], geom["coordinates"]
    pts = [pt for poly in ([coords] if typ == "Polygon" else coords) for ring in poly for pt in ring]
    lngs, lats = [p[0] for p in pts], [p[1] for p in pts]
    return min(lats), min(lngs), max(lats), max(lngs)


def in_district(g, p, buffer=0.02):
    name = admin_district(p)
    if not (g and name and name in district_polys()):
        return False
    return point_in_geom(g[0], g[1], district_polys()[name]["geojson"], buffer=buffer)


def pick_hit_in(name, hits, p, c, town_en, where):
    """Like pick_hit, but `where(g)` decides whether a candidate is in the allowed area.
    Name match is applied first (cheap) so we do not point-in-polygon every OSM object."""
    named = [h for h in hits if accept_landed(name, list(h), town_en)]
    ok = [h for h in named if where(h)]
    if not ok:
        return None

    def exact(h):
        return estate_toks(name) == _strip_prefix(_norm_toks(h[3]))

    pool = [h for h in ok if exact(h)] or ok
    pref = [h for h in pool if (h[2] or "").startswith("landuse/residential")] or \
           [h for h in pool if (h[2] or "").startswith("place/")] or pool
    if max(math.dist(a[:2], b[:2]) for a in pref for b in pref) > 0.008:
        return None
    return min(pref, key=lambda h: (
        0 if exact(h) else 1,
        0 if (h[2] or "").startswith("landuse/residential") else 1,
        math.dist(h[:2], c) if c else 0))


def nominatim_hits_bbox(q, bbox):
    minlat, minlng, maxlat, maxlng = bbox
    vb = f"{minlng},{maxlat},{maxlng},{minlat}"
    out = []
    try:
        for h in B.nominatim(q, viewbox=vb, bounded=1):
            nm = (h.get("namedetails") or {}).get("name") or h.get("name") or h.get("display_name", "").split(",")[0]
            typ = h.get("type") or ""
            kind = f"{h.get('category') or ''}/{typ}"
            if typ in ("village", "hamlet", "suburb", "quarter", "locality", "town", "island", "city"):
                kind = "place/neighbourhood"
            out.append([round(float(h["lat"]), 6), round(float(h["lon"]), 6), kind, nm])
    except Exception as e:
        print(f"  nominatim error {q!r}: {type(e).__name__}", flush=True)
        time.sleep(15)
    return out


def _exact_name(proj, osm):
    ot = _strip_prefix(_norm_toks(osm))
    return any(estate_toks(v) == ot for v in variants(proj) + [proj])


def district_ok(h, p, c, town_en):
    """Name already matched. The pin must sit in the administrative district, and if it is
    outside the town radius it must be an exact name (or a Seksyen N of that town) and no
    more than ~20 km from the town centre — common names in the same district stay unmapped."""
    if not in_district(h, p):
        return False
    if in_town(h, p, c):
        return True
    if not c or math.dist(h[:2], c) > 0.18:
        return False
    if _exact_name(p["name"], h[3] or ""):
        return True
    m1 = re.search(r"(?i)seksyen\s+(\d+)", p["name"])
    m2 = re.search(r"(?i)seksyen\s+(\d+)", h[3] or "")
    return bool(m1 and m2 and m1.group(1) == m2.group(1))


def cmd_geofill_district():
    """Photon / Nominatim / Overpass rematch bounded by the administrative district polygon
    (not the tight town radius). Resumable. --dry prints hits and writes nothing."""
    dry = "--dry" in sys.argv
    geo = json.loads(GEO_FP.read_text()) if GEO_FP.exists() else {}
    polys = district_polys()
    idx = osm_index()
    ps = landed_projects()
    added = amb = already = skipped = 0
    todo_api = []
    for p in ps:
        info = town_info(p["state"], p["town_slug"])
        if not info:
            continue
        aid, en, zh, c = info
        dist = admin_district(p)
        if not dist or dist not in polys:
            skipped += 1
            todo_api.append(p)
            continue
        if accept(p["name"], geo.get(p["id"]), en) and (in_town(geo.get(p["id"]), p, c) or in_district(geo.get(p["id"]), p)):
            already += 1
            continue
        bbox = district_bbox(dist)
        pad = 0.02
        nearby = [h for h in idx if bbox[0] - pad <= h[0] <= bbox[2] + pad and bbox[1] - pad <= h[1] <= bbox[3] + pad]
        where = lambda h, p=p, c=c, en=en: district_ok(h, p, c, en)
        h = pick_hit_in(p["name"], nearby, p, c, en, where)
        if h:
            rec = [round(h[0], 6), round(h[1], 6), h[2], h[3]]
            if not dry:
                geo[p["id"]] = rec
            added += 1
            print(f"  osm {p['name']} [{p['town_slug']}/{dist}] -> {h[3]} ({h[2]} {h[0]:.4f},{h[1]:.4f})", flush=True)
        else:
            hits = [x for x in nearby if accept_landed(p["name"], list(x), en) and where(x)]
            if hits:
                amb += 1
                print(f"  amb {p['name']} [{p['town_slug']}/{dist}]: " +
                      "; ".join(f"{x[3]} ({x[0]:.4f},{x[1]:.4f})" for x in hits[:4]), flush=True)
            else:
                todo_api.append(p)
    if not dry and added:
        GEO_FP.write_text(json.dumps(geo, ensure_ascii=False, indent=0))
    print(f"district overpass: {added} new, {amb} ambiguous, {already} already mapped, {len(todo_api)} still open, {skipped} no polygon", flush=True)
    if dry:
        print("dry run: stopping before Photon / Nominatim")
        return

    yielded = set()
    if OUT.exists():
        yielded = {x["id"] for x in json.loads(OUT.read_text())["projects"] if x.get("yield_display")}

    def prio(p):
        sep = p["town_slug"] in ("sepang", "cyberjaya", "dengkil") or "serenia" in p["name"].lower()
        yld = p["id"] in yielded
        return (0 if (sep or yld) else 1, 0 if sep else 1, -p["tx_count"])

    todo_api.sort(key=prio)
    limit = int(sys.argv[sys.argv.index("--limit") + 1]) if "--limit" in sys.argv else None
    budget = 15 * 60
    t_api = time.time()
    api_added = 0
    for i, p in enumerate(todo_api):
        if limit is not None and i >= limit:
            print(f"  api limit {limit} reached", flush=True); break
        if time.time() - t_api > budget:
            print("  api 15-minute budget reached; remaining estates next run", flush=True); break
        info = town_info(p["state"], p["town_slug"])
        if not info:
            continue
        aid, en, zh, c = info
        dist = admin_district(p)
        if accept(p["name"], geo.get(p["id"]), en) and (in_town(geo.get(p["id"]), p, c) or in_district(geo.get(p["id"]), p)):
            continue
        if not dist or dist not in polys:
            continue
        bbox = district_bbox(dist)
        where = lambda h, p=p, c=c, en=en: district_ok(h, p, c, en)
        got, src = None, None
        qs = query_names(p, en, dist)
        # two Photon queries, then two Nominatim in the district box
        for q in qs[:2]:
            hits = photon_hits(q, c or [(bbox[0] + bbox[2]) / 2, (bbox[1] + bbox[3]) / 2])
            got = pick_hit_in(p["name"], hits, p, c, en, where)
            if got:
                src = "photon"; break
        if not got:
            for q in qs[:2]:
                hits = nominatim_hits_bbox(q, bbox)
                got = pick_hit_in(p["name"], hits, p, c, en, where)
                if got:
                    src = "nominatim"; break
        if got:
            geo[p["id"]] = [round(got[0], 6), round(got[1], 6), got[2], got[3]]
            api_added += 1
            print(f"  {src} {p['name']} [{p['town_slug']}/{dist}] -> {got[3]} ({got[2]} {got[0]:.4f},{got[1]:.4f})", flush=True)
        if i % 5 == 0 or i == len(todo_api) - 1:
            GEO_FP.write_text(json.dumps(geo, ensure_ascii=False, indent=0))
            print(f"  api {i + 1}/{len(todo_api)} added {api_added}", flush=True)
    GEO_FP.write_text(json.dumps(geo, ensure_ascii=False, indent=0))
    print(f"geofill district api: {api_added} new; geo hits {sum(1 for v in geo.values() if v)} of {len(geo)}")



GEO_DETAIL = "OpenStreetMap object whose own name matches the estate (Nominatim / Overpass, inside the Brickz town, 2026-12-01)"

if __name__ == "__main__":
    {"towns": cmd_towns, "mudah": cmd_mudah, "locs": cmd_locs, "overpass": cmd_overpass, "geo": cmd_geo,
     "osm": cmd_osm, "geofill": cmd_geofill, "geofill-district": cmd_geofill_district, "build": cmd_build}[sys.argv[1]]()
