"""Shared helpers for the 2026-12 photo coverage pass (no PropertyGuru, nothing paid)."""
import json, re, sys
from pathlib import Path
HERE = Path(__file__).resolve().parent
APP = HERE.parents[1]
sys.path.insert(0, str(APP / "scraper"))
try:
    import scrape  # noqa  (tokens, title_matches)
except ImportError:  # CLIP venv without the scraper deps: only tokens() is needed there
    import types, unicodedata
    scrape = types.SimpleNamespace(tokens=lambda n: re.findall(r"[a-z0-9]+", unicodedata.normalize("NFKD", n).lower()))

def projects():
    P = []
    for f in ["real_projects.json", "kl_batch1_site.json", "kv_batch2_site.json"]:
        P += json.loads((APP / "src/data" / f).read_text())["projects"]
    return P

SEL_AREAS_HINT = ("(Selangor)",)
def state(p):
    for s in p.get("sources") or []:
        u = s.get("url") or ""
        if "/selangor/" in u: return "Selangor"
        if "/kuala-lumpur/" in u: return "KL"
    return None

GENERIC = set("""the at residence residences residensi residency condominium condominiums condo kondominium apartment apartments
pangsapuri servis service serviced suite suites tower towers menara blok block phase fasa park court villa heights garden gardens
taman desa sri seri bandar jalan kuala lumpur selangor kl and of de by on @ flat flats rumah kediaman home homes avenue""".split())

def toks(s): return scrape.tokens(re.sub(r"\([^)]*\)", " ", s))
def key(name): return [t for t in toks(name) if t not in GENERIC and len(t) > 1]

def strict_match(name, title):
    """All of the project's distinctive words appear in the title (and >=1 of them non-numeric, >=3 chars)."""
    k = key(name); tt = set(scrape.tokens(title))
    if not k or not any(len(t) >= 3 and not t.isdigit() for t in k): return False
    if all(t.isdigit() or len(t) <= 3 for t in k):
        return " ".join(toks(name)) in " ".join(scrape.tokens(title))
    return all(t in tt for t in k)
