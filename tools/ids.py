#!/usr/bin/env python3
"""python3 tools/ids.py <明文資料夾>
讀 <資料夾>/assets.json：{"market":"<檔案編號>",...14 個資料集, "watch":<文件版本>, "positions":<文件版本>}
寫出 ids.json，並列出需要重新加密的檔案與要下載的資料集。"""
import hashlib, json, os, sys
P = sys.argv[1]; R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CORE = ['market', 'inst', 'margin', 'valuation', 'taiex', 'monthly_rev', 'calendar', 'brief', 'thesis', 'catalysts', 'sectors', 'themes']
a = json.load(open(P + '/assets.json', encoding='utf-8'))
miss = [k for k in CORE + ['history', 'long_history', 'watch', 'positions'] if not a.get(k)]
if miss: sys.exit('assets.json 缺少：' + ', '.join(miss))
core = [a[k] for k in CORE] + [f"watch{a['watch']}", f"positions{a['positions']}"]
ids = {'core': hashlib.sha256(' '.join(core).encode()).hexdigest()[:24], 'history': a['history'], 'long': a['long_history']}
json.dump(ids, open(P + '/ids.json', 'w'))
try: old = json.load(open(R + '/docs/data/index.json'))['f']
except Exception: old = {}
need = [k for k in ids if (old.get(k) or {}).get('id') != ids[k]]
files = (CORE + ['watch', 'positions'] if 'core' in need else []) + (['history'] if 'history' in need else []) + (['long_history'] if 'long' in need else [])
print(json.dumps({'changed': need, 'files': files}, ensure_ascii=False))
