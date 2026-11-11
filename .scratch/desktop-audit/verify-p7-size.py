import sys, time, json, re
sys.path.insert(0, '.')
from drive import *

def bounds_of(ref):
    g = ad('get', ref, '--property', 'bounds')
    if not g.get('ok'): return None
    v = (g.get('data') or {}).get('value')
    return v if isinstance(v, dict) else None

out = load_json('verify-p7.json', {})
win = ensure_running(); assert win

small_controls = []
measured = {'buttons': 0, 'nobounds': 0}
for page in ['新任务', '专家', '工作区', '搜索', '进行中', '全部任务']:
    goto(win, page); time.sleep(0.8)
    sidP, treeP, refsP, mP = snap(win, f'p7-size-{page}', interactive=True)
    for (r_, n), ref in refsP.items():
        if r_ not in ('button', 'checkbox', 'tab', 'link', 'menuitem'): continue
        b = bounds_of(ref)
        if not b: measured['nobounds'] += 1; continue
        measured['buttons'] += 1
        try:
            w, h = float(b.get('width', 0)), float(b.get('height', 0))
        except Exception:
            continue
        if (w and w < 20) or (h and h < 20):
            small_controls.append({'page': page, 'role': r_, 'name': (n or '')[:40], 'w': round(w, 1), 'h': round(h, 1)})
out['small_controls'] = small_controls
out['size_measured'] = measured
save_json('verify-p7.json', out)
log('measured:', measured)
log('small controls (<20px):', len(small_controls))
for s in small_controls[:30]: log(' ', s)
