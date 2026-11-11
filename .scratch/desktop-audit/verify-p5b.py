import sys, time, json, re
sys.path.insert(0, '.')
from drive import *
def fulltext(sid): return json.dumps(json.load(open(f'snapshots/{sid}.full.json')), ensure_ascii=False) if sid else ''
out = load_json('verify-p5.json', {})
win = ensure_running(); assert win
# F-020：专家 → 查看资料 → 与 X 对话 → 输入舱出现专家/技能 chip → 量移除按钮
goto(win, '新任务'); sidx, _, refsx, mx = goto(win, '专家')
view = next((ref for (r_, n), ref in refsx.items() if r_ == 'button' and n and n.startswith('查看') and n.endswith('资料')), None)
if view: click(view); time.sleep(1.2); sidx, _, refsx, mx = snap(win, 'p5b-expert-detail')
talk = next((ref for (r_, n), ref in refsx.items() if r_ == 'button' and n and n.startswith('与 ') and n.endswith(' 对话')), None)
if talk: click(talk); time.sleep(2.0)
activate(); rb = ad('snapshot', '--window-id', win, '--compact', '--include-bounds'); sizes = []
if rb.get('ok'):
    (SNAP / f"{rb['data']['snapshot_id']}.bounds.json").write_text(json.dumps(rb['data'], ensure_ascii=False))
    walk(rb['data']['tree'], lambda n, d: sizes.append((n.get('name'), round(n['bounds']['width']), round(n['bounds']['height']))) if n.get('role') == 'button' and n.get('bounds') and n.get('name') and n['name'].startswith(('移除技能', '移除专家')) else None)
out['F-020'] = {'snapshot': rb.get('data', {}).get('snapshot_id'), 'remove_buttons': sizes[:8], 'all_ge_24': bool(sizes) and all(w >= 24 and h >= 24 for _, w, h in sizes), 'screenshot': shot(win, 'p5b-F020-chips')}
log('F-020', sizes[:4], out['F-020']['all_ge_24'])
# F-014 横幅：退出登录 → 首页服务状态横幅文案
sid5, _, refs5, m5 = goto(win, '账号与设置'); lo = find_ref(refs5, 'button', '退出登录') or find_ref(refs5, 'menuitem', '退出登录')
if lo:
    click(lo); time.sleep(2.0); press('escape'); sid7, _, refs7, m7 = goto(win, '新任务'); txt = fulltext(sid7)
    out['F-014-banner'] = {'snapshot': sid7, 'screenshot': shot(win, 'p5b-F014-banner'), 'raw_code_visible': 'identity-refresh-unavailable' in re.sub(r'"data-reason"[^,}]*', '', txt), 'banner': re.findall(r'"name": "((?:尚未登录|读取被拒绝|状态读取需要登录身份)[^"]{0,80})"', txt)[:3]}
    log('F-014 banner', out['F-014-banner']['banner'], 'raw:', out['F-014-banner']['raw_code_visible'])
    press('cmd+q', force=True); time.sleep(3); win = ensure_running(); sid9, _, _, _ = snap(win, 'p5b-relaunch'); out['F-014-banner']['relaunch_signed_in'] = '已登录' in fulltext(sid9)
save_json('verify-p5.json', out); log('verify-p5b done')
