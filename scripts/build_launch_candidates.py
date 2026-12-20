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
# --- PropLaunch area guides, Dec 2026 (data/proplaunch_area_guides_2026-12.tsv) ---
import csv
AREA_ZH = {'Petaling Jaya': '八打灵再也', 'Shah Alam': '莎阿南', 'Kajang': '加影', 'Cheras': '蕉赖', 'Pudu': '半山芭', 'Puchong': '蒲种',
           'Cyberjaya': '赛城', 'Kepong': '甲洞', 'Old Klang Road': '旧巴生路', 'Bukit Jalil': '武吉加里尔', 'Setapak': '文良港',
           'TRX': '敦拉萨国际贸易中心', 'Kuchai Lama': '古仔', 'Taman Desa': '大城堡', 'Sentul': '冼都', 'Ampang': '安邦', 'Segambut': '泗岩沫'}
LOC = {  # (area, locality) -> anchor; area-level fallback under key (area, None)
    ('Petaling Jaya', 'Bandar Sri Damansara'): (3.2010, 101.6200), ('Petaling Jaya', 'Damansara Damai'): (3.2140, 101.5940),
    ('Petaling Jaya', 'Mutiara Damansara'): (3.1580, 101.6090), ('Petaling Jaya', 'Ara Damansara'): (3.1180, 101.5850),
    ('Petaling Jaya', 'PJU 4 Zenia'): (3.1700, 101.6000), ('Petaling Jaya', 'Kota Damansara PJU 5'): (3.1640, 101.5850),
    ('Petaling Jaya', 'Taman SEA'): (3.0960, 101.6230), ('Petaling Jaya', 'Bandar Utama'): (3.1440, 101.6140),
    ('Petaling Jaya', 'Kelana Jaya'): (3.1050, 101.5950), ('Petaling Jaya', 'Petaling Jaya Selatan'): (3.0880, 101.6350),
    ('Petaling Jaya', 'Seksyen 51A'): (3.0960, 101.6410), ('Petaling Jaya', 'Glenmarie'): (3.0940, 101.5900), ('Petaling Jaya', 'TTDI'): (3.1360, 101.6300),
    ('Shah Alam', 'Elmina'): (3.1840, 101.5200), ('Shah Alam', 'Seksyen U16'): (3.1620, 101.5100), ('Shah Alam', 'Setia Alam'): (3.1050, 101.4600),
    ('Shah Alam', 'Alam Impian'): (3.0080, 101.5050), ('Shah Alam', 'Bukit Jelutong'): (3.1000, 101.5300), ('Shah Alam', 'Kwasa Damansara'): (3.1800, 101.5700),
    ('Shah Alam', 'Kota Kemuning'): (3.0050, 101.5350), ('Shah Alam', 'Seksyen 17'): (3.0500, 101.5000), ('Shah Alam', 'Seksyen U13'): (3.1100, 101.4800),
    ('Shah Alam', 'Seksyen 13'): (3.0800, 101.5200), ('Shah Alam', 'Seksyen U5'): (3.1600, 101.5300), ('Shah Alam', 'Seksyen 32'): (3.0000, 101.5100),
    ('Kajang', 'Kajang 2'): (2.9500, 101.7900), ('Kajang', 'Bandar Sungai Long'): (3.0300, 101.7950), ('Kajang', 'Taman Sekamat'): (3.0050, 101.7650),
    ('Kajang', 'Taman Ramal Suria'): (2.9900, 101.7850), ('Kajang', 'Taman Universiti'): (2.9600, 101.7750), ('Kajang', 'Kajang'): (2.9930, 101.7900),
    ('Cheras', 'Cheras'): (3.0900, 101.7400), ('Cheras', 'Bandar Mahkota Cheras'): (3.0500, 101.7900), ('Cheras', 'Balakong'): (3.0350, 101.7500),
    ('Cheras', 'Bandar Damai Perdana'): (3.0490, 101.7400), ('Cheras', 'Desa Aman Cheras'): (3.0850, 101.7450),
    ('Pudu', 'Pudu'): (3.1360, 101.7150), ('Pudu', 'Jalan Peel'): (3.1290, 101.7250), ('Pudu', 'Cheras / Pudu'): (3.1250, 101.7200),
    ('Puchong', 'Bandar Kinrara'): (3.0500, 101.6450), ('Puchong', 'Taman Kinrara'): (3.0560, 101.6420), ('Puchong', 'Wawasan 3'): (3.0160, 101.6100),
    ('Puchong', 'Kampung Sri Puchong'): (3.0300, 101.6200), ('Puchong', 'Bandar Puteri Puchong'): (3.0220, 101.6150), ('Puchong', 'Puchong Jaya'): (3.0300, 101.6150),
    ('Puchong', 'Puchong Perdana'): (2.9900, 101.6200), ('Puchong', 'Bandar Puchong Utama'): (2.9800, 101.6000), ('Puchong', "D'Island"): (2.9700, 101.6150),
    ('Puchong', 'Taman Saujana Puchong'): (3.0150, 101.6050), ('Puchong', 'Bandar Bukit Puchong'): (2.9750, 101.6250), ('Puchong', 'Puchong'): (3.0250, 101.6180),
    ('Cyberjaya', 'Cyberjaya'): (2.9220, 101.6550), ('Cyberjaya', 'Cyber 4'): (2.9300, 101.6450), ('Cyberjaya', 'Cyber 6'): (2.9150, 101.6600),
    ('Cyberjaya', 'Cyber 9'): (2.9050, 101.6400), ('Cyberjaya', 'Cyber 10'): (2.9000, 101.6350), ('Cyberjaya', 'Cyber 11'): (2.9100, 101.6300),
    ('Cyberjaya', 'Cyber 12'): (2.9200, 101.6350), ('Cyberjaya', 'Selangor Cyber Valley'): (2.8950, 101.6600), ('Cyberjaya', 'Cyber Valley'): (2.8960, 101.6610),
    ('Cyberjaya', 'Taman Pinggiran Cyber'): (2.9000, 101.6600),
    ('Kepong', 'Taman Intan Baiduri'): (3.2300, 101.6300), ('Kepong', 'Bandar Menjalara'): (3.1950, 101.6300), ('Kepong', 'Laman Rimbunan'): (3.2150, 101.6450),
    ('Kepong', 'Jinjang'): (3.2100, 101.6600), ('Kepong', 'Kiara Bay'): (3.2000, 101.6550),
    ('Old Klang Road', 'Old Klang Road'): (3.0850, 101.6750), ('Old Klang Road', 'Taman OUG'): (3.0750, 101.6650), ('Old Klang Road', 'Pantai Sentral'): (3.1080, 101.6670),
    ('Bukit Jalil', 'Bukit Jalil'): (3.0580, 101.6900), ('Bukit Jalil', 'Bandar Kinrara'): (3.0530, 101.6600),
    ('Setapak', 'Setapak'): (3.2000, 101.7200), ('Setapak', 'Taman Melati'): (3.2200, 101.7300), ('Setapak', 'Titiwangsa'): (3.1750, 101.7050), ('Setapak', 'Setiawangsa'): (3.1800, 101.7350),
    ('TRX', 'TRX'): (3.1430, 101.7190), ('Kuchai Lama', 'Kuchai Lama'): (3.0900, 101.6870), ('Taman Desa', 'Taman Desa'): (3.1020, 101.6850),
    ('Sentul', 'Batu'): (3.2050, 101.6800), ('Sentul', 'Taman Kok Lian'): (3.2000, 101.6900), ('Sentul', 'Sentul Bahagia'): (3.1900, 101.6900),
    ('Sentul', 'Taman Kosmo Jaya'): (3.2050, 101.6950), ('Sentul', 'Sentul'): (3.1850, 101.6930),
    ('Ampang', 'Jelatek'): (3.1680, 101.7350), ('Ampang', 'Taman Bukit Ampang'): (3.1500, 101.7800), ('Ampang', 'Bukit Antarabangsa'): (3.1950, 101.7650),
    ('Ampang', 'Kemensah'): (3.2050, 101.7500), ('Ampang', 'Ampang'): (3.1500, 101.7600),
    ('Segambut', 'Segambut'): (3.1850, 101.6650), ('Segambut', 'Dutamas'): (3.1750, 101.6650), ('Segambut', 'Sri Putramas'): (3.2000, 101.6700), ('Segambut', 'Batu'): (3.2150, 101.6800),
}
OFFS2 = [(0, 0)] + [(0.0012 * ((i // 2) % 4 + 1) * (1 if i % 2 else -1), 0.0011 * ((i // 3) % 4 + 1) * (1 if (i // 2) % 2 else -1)) for i in range(1, 40)]
def money(x):
    m = re.match(r'^([\d.]+)([km])?$', x); v = float(m.group(1))
    return int(round(v * (1e6 if m.group(2) == 'm' else 1e3 if m.group(2) == 'k' else 1)))
def norm(s): return re.sub(r'[^a-z0-9]', '', s.lower())
seen = {norm(q['name']) for q in out} | {norm(n) for n in re.findall(r"name: '([^']+)'", (root / 'src/data/launches.js').read_text())}
ids = {q['id'] for q in out} | live
used2 = {}; n_guide = 0
for r in csv.DictReader((root / 'data/proplaunch_area_guides_2026-12.tsv').open(), delimiter='\t'):
    k = norm(r['name'])
    if k in seen: continue
    seen.add(k)
    pid = 'nl-' + r['slug']
    if pid in ids: continue
    ids.add(pid)
    lo, hi = (r['price'].split('-') + [None])[:2]
    a = LOC.get((r['area'], r['locality']))
    if not a: sys.exit(f"no anchor for {r['area']} / {r['locality']}")
    i = used2.get(a, 0); used2[a] = i + 1
    dlat, dlng = OFFS2[i % len(OFFS2)]
    out.append({
        'id': pid, 'name': r['name'], 'developer': r['developer'] or None, 'developer_parent': None,
        'area': norm(r['area']), 'area_en': r['area'], 'area_zh': AREA_ZH[r['area']], 'locality': r['locality'], 'tenure': None,
        'property_type': r['type'] or None, 'status': 'launching_soon' if r['status'] == 'upcoming' else 'selling',
        'expected_completion_year': int(r['ready']) if r['ready'].isdigit() else None,
        'total_units': int(r['total']) if r['total'].isdigit() else None, 'units_left': int(r['avail']) if r['avail'].isdigit() else None,
        'units_left_as_of': '2026-12' if r['avail'].isdigit() else None,
        'list_price_min': money(lo), 'list_price_max': money(hi) if hi else None,
        'open_market_from_rm': None, 'open_market_from_size': None, 'open_market_from_type': None, 'entry_psf': None,
        'indicative_gross_pct': None, 'indicative_yield_caveat': None, 'affordable_scheme': None,
        'source_url': f"https://proplaunch.my/projects/{r['slug']}", 'source_name': 'PropLaunch area guide (Dec 2026)',
        'lat': round(a[0] + dlat, 6), 'lng': round(a[1] + dlng, 6), 'loc_approx': True,
    })
    n_guide += 1
print(n_guide, 'added from Dec 2026 area guides')
doc = {'generated_at': '2026-12-20', 'note': 'Research list: PropLaunch.my area guides (2026-11 and 2026-12) + project pages. Locations approximate.', 'projects': out}
# Sources stay in data/ for our own checks; the shipped file carries none (the site does not link out).
(root / 'data/launch_candidates_sources.json').write_text(json.dumps({q['id']: {'source_url': q.pop('source_url'), 'source_name': q.pop('source_name')} for q in out}, ensure_ascii=False, indent=0))
(root / 'src/data/launch_candidates.json').write_text(json.dumps(doc, ensure_ascii=False, indent=0))
print(len(out), 'candidates')
