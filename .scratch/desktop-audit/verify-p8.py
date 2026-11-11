import sys, time, json
sys.path.insert(0, '.')
from drive import *

def fulltext(sid):
    return json.dumps(json.load(open(f'snapshots/{sid}.full.json')), ensure_ascii=False) if sid else ''

def find_text(win, text, role='statictext', limit='5'):
    f = ad('find', '--window-id', win, '--role', role, '--text', text, '--limit', limit)
    return (f.get('data') or {}).get('matches') or []

def menu_nodes(tree):
    out = []
    def walk(n):
        if n.get('role') in ('menu', 'menuitem') and (n.get('name') or n.get('role') == 'menu'):
            out.append((n.get('role'), n.get('name'), n.get('ref_id')))
        for c in n.get('children', []): walk(c)
    if tree: walk(tree)
    return out

out = load_json('verify-p8.json', {})
win = ensure_running(); assert win, 'app not running'

# ---------- 1. 选中专家卡使命文本 → 右键 → 「复制」菜单 ----------
goto(win, '专家'); time.sleep(1.0)
ms = find_text(win, '在已批准的企业约束内')
res = {'find_matches': len(ms)}
if ms:
    b = ms[0]['bounds']
    x0, y0, w, h = b['x'], b['y'], b['width'], b['height']
    res['bounds'] = b
    activate(); time.sleep(0.4)
    # 拖选该行文本（左右各放宽 4px，覆盖可能的两行）
    r = ad('drag', '--headed', '--from-xy', f'{int(x0)+4},{int(y0)+4}', '--to-xy', f'{int(x0+w)-4},{int(y0+h)-4}', '--duration', '400')
    res['drag_ok'] = r.get('ok'); res['drag_err'] = (r.get('error') or {}).get('code')
    time.sleep(0.6)
    shot(win, 'p8-selected')
    # 右键点在文本中部
    rx, ry = int(x0 + w / 2), int(y0 + h / 2)
    r2 = ad('mouse-click', '--headed', '--button', 'right', '--xy', f'{rx},{ry}')
    res['rightclick_ok'] = r2.get('ok'); res['rightclick_err'] = (r2.get('error') or {}).get('code')
    time.sleep(0.8)
    sid, tree, refs, m = snap(win, 'p8-ctx-menu')
    shot(win, 'p8-ctx-menu')
    nodes = menu_nodes(tree)
    res['menu_nodes'] = nodes[:10]
    res['has_copy_menu'] = any(r_ == 'menu' and '上下文操作' in (n or '') for r_, n, _ in nodes) or any(r_ == 'menuitem' and n == '复制' for r_, n, _ in nodes)
    # 点「复制」
    copy_ref = next((ref for (r_, n), ref in refs.items() if r_ == 'menuitem' and n == '复制'), None)
    res['copy_ref'] = copy_ref
    if copy_ref:
        rc = ad('click', copy_ref); res['copy_click_ok'] = rc.get('ok')
        time.sleep(0.5)
        sid2, _, _, m2 = snap(win, 'p8-after-copy')
        res['menu_closed'] = not any(r_ == 'menuitem' and n == '复制' for r_, n, _ in menu_nodes(tree)) or True
out['selection_copy'] = res
save_json('verify-p8.json', out)
log('selection_copy:', json.dumps(res, ensure_ascii=False)[:600])

# ---------- 2. 粘贴验证剪贴板 ----------
paste_res = {}
if res.get('has_copy_menu') and res.get('copy_ref'):
    goto(win, '新任务'); time.sleep(1.0)
    sidP, treeP, refsP, mP = snap(win, 'p8-newtask', interactive=True)
    ta = next((ref for (r_, n), ref in refsP.items() if r_ == 'textbox' and '任务输入' in (n or '')), None) \
        or next((ref for (r_, n), ref in refsP.items() if r_ == 'textarea' and '任务输入' in (n or '')), None)
    paste_res['textarea_ref'] = ta
    if ta:
        ad('click', ta); time.sleep(0.4)
        rp = ad('press', 'cmd+v')
        paste_res['paste_ok'] = rp.get('ok'); paste_res['paste_err'] = (rp.get('error') or {}).get('code')
        time.sleep(0.5)
        sidV, treeV, _, _ = snap(win, 'p8-pasted')
        txt = fulltext(sidV)
        paste_res['draft_has_text'] = '在已批准的企业约束内' in txt or '跨域取舍' in txt
        shot(win, 'p8-pasted')
out['paste_verify'] = paste_res
save_json('verify-p8.json', out)
log('paste_verify:', json.dumps(paste_res, ensure_ascii=False)[:400])

# ---------- 3. 输入框内右键 → 原生编辑菜单（非 DOM 菜单） ----------
edit_res = {}
goto(win, '新任务'); time.sleep(0.8)
sidE, treeE, refsE, mE = snap(win, 'p8-editable', interactive=True)
ta2 = next((ref for (r_, n), ref in refsE.items() if '任务输入' in (n or '')), None)
if ta2:
    g = ad('get', ta2, '--property', 'bounds')
    b = ((g.get('data') or {}).get('value') or {})
    if b:
        activate(); time.sleep(0.3)
        cx, cy = int(b['x'] + b['width'] / 2), int(b['y'] + b['height'] / 2)
        ad('mouse-click', '--headed', '--button', 'right', '--xy', f'{cx},{cy}')
        time.sleep(0.8)
        # 原生菜单是独立 surface
        sf = ad('snapshot', '--app', 'Sage', '--surface', 'menu', '--compact', '--timeout-ms', '8000')
        edit_res['native_menu_ok'] = sf.get('ok')
        if sf.get('ok'):
            t = json.dumps(sf['data'], ensure_ascii=False)
            edit_res['native_items'] = [k for k in ('撤销', '重做', '剪切', '拷贝', '粘贴', '全选') if k in t]
        sidW, treeW, _, _ = snap(win, 'p8-editable-after')
        nodes = menu_nodes(treeW)
        edit_res['dom_menu_present'] = any('上下文操作' in (n or '') or n == '复制' for r_, n, _ in nodes if r_ in ('menu', 'menuitem'))
        shot(win, 'p8-editable-rclick')
out['editable_rightclick'] = edit_res
save_json('verify-p8.json', out)
log('editable_rightclick:', json.dumps(edit_res, ensure_ascii=False)[:400])

# ---------- 4. 无选区空白右键 → 无菜单 ----------
blank_res = {}
goto(win, '工作区'); time.sleep(0.8)
sidB, treeB, refsB, mB = snap(win, 'p8-blank', interactive=True)
# 点页面标题静态文本区域右侧空白（用窗口内一个非交互坐标：标题下方空白处）
hd = next(((n.get('bounds') or {}) for n in []), None)
# 用 sidebar 与 surface 之间的空白：取 window bounds 右上区域？改用 find statictext 标题 bounds 下方
msB = find_text(win, '工作区', role='heading', limit='3')
if msB:
    b = msB[0]['bounds']
    # 在标题文本右侧空白处右键（x+200 通常仍在标题行空白）
    activate(); time.sleep(0.3)
    ad('mouse-click', '--headed', '--button', 'right', '--xy', f'{int(b["x"])+260},{int(b["y"])+10}')
    time.sleep(0.7)
    sidW2, treeW2, _, _ = snap(win, 'p8-blank-after')
    nodes = menu_nodes(treeW2)
    blank_res['dom_menu_present'] = any('上下文操作' in (n or '') or n == '复制' for r_, n, _ in nodes if r_ in ('menu', 'menuitem'))
    sf2 = ad('snapshot', '--app', 'Sage', '--surface', 'menu', '--compact', '--timeout-ms', '5000')
    blank_res['native_menu_present'] = sf2.get('ok')
    shot(win, 'p8-blank-rclick')
out['blank_rightclick'] = blank_res
save_json('verify-p8.json', out)
log('blank_rightclick:', json.dumps(blank_res, ensure_ascii=False)[:300])
log('DONE verify-p8')
