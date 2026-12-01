"""Site counts from the bundled data files (what real.js loads). Usage: count_site.py [repo dir]"""
import json, sys, collections
from pathlib import Path
R = Path(sys.argv[1] if len(sys.argv) > 1 else '.') / 'src' / 'data'
ps = []
for f in ['real_projects.json', 'kl_batch1_site.json', 'kv_batch2_site.json', 'kv_landed_site.json']:
    if (R / f).exists():
        ps += json.loads((R / f).read_text())['projects']
mapped = lambda p: p.get('lat') is not None and p.get('lng') is not None
landed = [p for p in ps if p['type'] == 'Landed']
out = dict(projects=len(ps), landed=len(landed), highrise=len(ps) - len(landed), mapped=sum(map(mapped, ps)),
           with_yield=sum(1 for p in ps if p.get('gross_yield') is not None), areas=len({p['area'] for p in ps}),
           landed_mapped=sum(map(mapped, landed)), landed_yield=sum(1 for p in landed if p.get('gross_yield') is not None))
D = {"Sepang": {"sepang", "cyberjaya", "dengkil"}, "Kuala Langat": {"banting", "jenjarom", "tjduabelas", "telokpg", "tjsepat"},
     "Kuala Selangor": {"kualaselangor", "tjkarang", "bestarijaya", "ijok", "jeram", "ujongpermatang", "puncakalam"},
     "Sabak Bernam": {"sabakbernam", "sgbesar", "bnomar", "pasirpanjang"}}
out['districts'] = {d: dict(projects=sum(1 for p in ps if p['area'] in a), landed=sum(1 for p in landed if p['area'] in a),
                            mapped=sum(1 for p in ps if p['area'] in a and mapped(p)),
                            with_yield=sum(1 for p in ps if p['area'] in a and p.get('gross_yield') is not None)) for d, a in D.items()}
print(json.dumps(out, indent=1))
