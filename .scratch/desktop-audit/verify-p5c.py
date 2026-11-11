import sys, time, json, re
sys.path.insert(0, '.')
from drive import *
def fulltext(sid): return json.dumps(json.load(open(f'snapshots/{sid}.full.json')), ensure_ascii=False) if sid else ''
out = load_json('verify-p5.json', {})
win = ensure_running(); assert win
# F-020：chip 在输入舱内；先 scroll-to 再量
sid, _, refs, m = snap(win, 'p5c-current'); chip = next((ref for (r_, n), ref in refs.items() if r_ == 'button' and n and n.startswith(('移除专家', '移除技能'))), None)
if not chip:
    goto(win, '新任务'); sidx, _, refsx, mx = goto(win, '专家'); view = next((ref for (r_, n), ref in refsx.items() if r_ == 'button' and n and n.startswith('查看') and n.endswith('资料')), None)
    if view: click(view); time.sleep(1.2); sidx, _, refsx, mx = snap(win, 'p5c-expert-detail')
    talk = next((ref for (r_, n), ref in refsx.items() if r_ == 'button' and n and n.startswith('与 ') and n.endswith(' 对话')), None)
    if talk: click(talk); time.sleep(2.0)
    sid, _, refs, m = snap(win, 'p5c-after-talk'); chip = next((ref for (r_, n), ref in refs.items() if r_ == 'button' and n and n.startswith(('移除专家', '移除技能'))), None)
if chip: ad('scroll-to', chip); time.sleep(0.8)
activate(); rb = ad('snapshot', '--window-id', win, '--compact', '--include-bounds'); sizes = []
if rb.get('ok'):
    (SNAP / f"{rb['data']['snapshot_id']}.bounds.json").write_text(json.dumps(rb['data'], ensure_ascii=False))
    walk(rb['data']['tree'], lambda n, d: sizes.append((n.get('name'), round(n['bounds']['width']), round(n['bounds']['height']))) if n.get('role') == 'button' and n.get('bounds') and n.get('name') and n['name'].startswith(('移除技能', '移除专家')) else None)
out['F-020'] = {'snapshot': rb.get('data', {}).get('snapshot_id'), 'remove_buttons': sizes[:8], 'all_ge_24': bool(sizes) and all(w >= 24 and h >= 24 for _, w, h in sizes), 'screenshot': shot(win, 'p5c-F020-chips')}
log('F-020', sizes[:4], out['F-020']['all_ge_24'])
# F-014 横幅
press('escape'); goto(win, '新任务'); sid5, _, refs5, m5 = goto(win, '账号与设置'); lo = find_ref(refs5, 'button', '退出登录') or find_ref(refs5, 'menuitem', '退出登录')
if not lo: press('escape'); time.sleep(0.5); sid5, _, refs5, m5 = goto(win, '账号与设置'); lo = find_ref(refs5, 'button', '退出登录') or find_ref(refs5, 'menuitem', '退出登录')
log('logout control', bool(lo), sorted({n for (r_, n) in refs5 if n})[:12])
if lo:
    click(lo); time.sleep(2.0); press('escape'); sid7, _, refs7, m7 = goto(win, '新任务'); txt = fulltext(sid7)
    out['F-014-banner'] = {'snapshot': sid7, 'screenshot': shot(win, 'p5c-F014-banner'), 'raw_code_visible': bool(re.search(r'"name": "[^"]*identity-refresh-unavailable', txt)), 'banner': re.findall(r'"name": "((?:尚未登录|读取被拒绝|状态读取需要登录身份)[^"]{0,80})"', txt)[:3]}
    log('F-014 banner', out['F-014-banner']['banner'], 'raw:', out['F-014-banner']['raw_code_visible'])
    press('cmd+q', force=True); time.sleep(3); win = ensure_running(); sid9, _, _, _ = snap(win, 'p5c-relaunch'); out['F-014-banner']['relaunch_signed_in'] = '已登录' in fulltext(sid9)
save_json('verify-p5.json', out); log('verify-p5c done')
