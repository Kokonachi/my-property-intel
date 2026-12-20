"""Build src/data/launch_candidates.json from data/new_launches_candidates.json for the map.

Coordinates are APPROXIMATE (locality anchors, small offsets so pins do not overlap); the UI says so.
Projects already in src/data/launches.js (full analysis) are skipped.
"""
import json, re, sys, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
src = json.loads((root / 'data/new_launches_candidates.json').read_text())
live = set(re.findall(r"id: '(nl-[^']+)'", (root / 'src/data/launches.js').read_text()))

ANCHORS = [  # (regex on locality+name, lat, lng)
    (r'ss ?15', 3.0757, 101.5862), (r'sjcc|ss ?16|subang 16', 3.0827, 101.5915),
    (r'usj ?7|trybe', 3.0505, 101.5856), (r'hype', 3.0560, 101.5850), (r'usj ?25|avenue 25|alora', 3.0354, 101.5747),
    (r'usj ?1|damaisari', 3.0414, 101.5985), (r'metropark|southplace', 3.0717, 101.5575), (r'batu tiga|amika', 3.0700, 101.5625),
    (r'bandar sunway|galaksi', 3.0680, 101.6050), (r'glades', 3.0101, 101.5755), (r'putra heights', 2.9960, 101.5755),
    (r'kerinchi|bangsar south', 3.1120, 101.6650),
    (r'maia', 3.1630, 101.6560), (r'kiara 5|aosis', 3.1705, 101.6560), (r'kiaramas|dedaun|kysa|mlima', 3.1660, 101.6430),
    (r'mont ?kiara', 3.1690, 101.6530),
    (r'dang wangi|hujung pasir', 3.1585, 101.7020), (r'mayang', 3.1575, 101.7145), (r'ramlee', 3.1545, 101.7050),
    (r'tnb|khaya', 3.1335, 101.6830), (r'federal hill|parkside', 3.1370, 101.6815), (r'bangsar lrt|lentera', 3.1280, 101.6795),
    (r'bangsar hill park', 3.1345, 101.6705), (r'damansara mrt|pinnacle', 3.1400, 101.6655),
    (r'times square', 3.1420, 101.7105), (r'conlay|enklaf', 3.1570, 101.7120), (r'ceylon', 3.1480, 101.7055),
    (r'raja chulan|pavilion square', 3.1495, 101.7105), (r'imbi|branniganz', 3.1455, 101.7140), (r'bukit bintang', 3.1460, 101.7110),
]
OFFS = [(0, 0), (0.0007, 0.0005), (-0.0006, 0.0007), (0.0005, -0.0008), (-0.0008, -0.0004), (0.0011, 0.0), (0, 0.0012), (-0.0012, 0.0002)]
used = {}
out = []
for p in src['projects']:
    if p['id'] in live:
        continue
    key = f"{p.get('locality') or ''} {p['name']}".lower()
    a = next((a for a in ANCHORS if re.search(a[0], key)), None)
    if not a:
        sys.exit(f'no anchor for {p["id"]}: {key}')
    n = used.get(a[0], 0); used[a[0]] = n + 1
    dlat, dlng = OFFS[n % len(OFFS)]
    keep = ['id', 'name', 'developer', 'developer_parent', 'area', 'area_en', 'area_zh', 'locality', 'tenure', 'property_type',
            'status', 'expected_completion_year', 'total_units', 'units_left', 'units_left_as_of', 'list_price_min', 'list_price_max',
            'open_market_from_rm', 'open_market_from_size', 'open_market_from_type', 'entry_psf', 'indicative_gross_pct',
            'indicative_yield_caveat', 'affordable_scheme', 'source_url', 'source_name']
    q = {k: p.get(k) for k in keep}
    q['lat'] = round(a[1] + dlat, 6); q['lng'] = round(a[2] + dlng, 6); q['loc_approx'] = True
    out.append(q)
doc = {'generated_at': src['generated_at'], 'note': 'Research list (PropLaunch.my area guides + project pages, cross-checked where noted). Locations approximate.', 'projects': out}
(root / 'src/data/launch_candidates.json').write_text(json.dumps(doc, ensure_ascii=False, indent=0))
print(len(out), 'candidates', src['generated_at'])
