import sys, time, json, re, subprocess, os
sys.path.insert(0, '.')
from drive import *

def fulltext(sid):
    return json.dumps(json.load(open(f'snapshots/{sid}.full.json')), ensure_ascii=False) if sid else ''

def bounds_of(ref):
    g = ad('get', ref, 'bounds')
    if not g.get('ok'): return None
    d = g.get('data') or {}
    return d.get('bounds') or d.get('value') or d

out = load_json('verify-p7.json', {})
win = ensure_running(); assert win, 'app not running'

# ---------- 专家卡正文点击 → 详情页 ----------
goto(win, '专家')
sid, _, refs, m = snap(win, 'p7-experts')
shot(win, 'p7-experts')
head_before = list(m.get('headings', [])[:4])

# 卡片 <li> 无 AX 角色；用 find 取卡内描述文本的 bounds，headed 物理点击该坐标（冒泡到 li onClick）。
f = ad('find', '--window-id', win, '--role', 'statictext', '--text', '职责', '--limit', '10')
matches = (f.get('data') or {}).get('matches') or []
card_pt = None
for mt in matches:
    b = mt.get('bounds') or {}
    # 点在文本块中部偏左，避开右侧按钮区
    if b.get('width', 0) > 60:
        card_pt = (b['x'] + 30, b['y'] + b['height'] / 2); break
res_card = {'find_matches': len(matches), 'click_pt': card_pt}
if card_pt:
    activate(); time.sleep(0.4)
    r = ad('mouse-click', '--headed', str(int(card_pt[0])), str(int(card_pt[1])))
    res_card['click_ok'] = r.get('ok'); res_card['click_err'] = (r.get('error') or {}).get('code')
    time.sleep(2.0)
    sid2, _, refs2, m2 = snap(win, 'p7-expert-detail')
    shot(win, 'p7-expert-detail')
    txt = fulltext(sid2)
    res_card.update({'snapshot': sid2, 'screenshot': 'shots/p7-expert-detail.png',
        'headings_before': head_before, 'headings_after': m2.get('headings', [])[:6],
        'has_detail_markers': any(k in txt for k in ('专长', '技能', '简介', '擅长', '能力', '资料', '岗位')),
        'same_directory': m2.get('headings', [])[:2] == head_before[:2]})
out['expert_card_click'] = res_card
save_json('verify-p7.json', out)
log('expert card:', res_card)

# ---------- 控件尺寸复测 ----------
small_controls = []
for page in ['新任务', '专家', '工作区', '搜索']:
    goto(win, page); time.sleep(0.8)
    sidP, treeP, refsP, mP = snap(win, f'p7-size-{page}', interactive=True)
    for (r_, n), ref in refsP.items():
        if r_ not in ('button', 'checkbox', 'tab', 'link', 'menuitem'): continue
        b = bounds_of(ref)
        if not b: continue
        try:
            w, h = float(b.get('width', 0)), float(b.get('height', 0))
        except Exception:
            continue
        if (w and w < 20) or (h and h < 20):
            small_controls.append({'page': page, 'role': r_, 'name': (n or '')[:40], 'w': round(w, 1), 'h': round(h, 1)})
out['small_controls'] = small_controls
save_json('verify-p7.json', out)
log('small controls (<20px):', len(small_controls), small_controls[:15])
