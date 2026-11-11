import sys, time, json, re
sys.path.insert(0, '.')
from drive import *
def fulltext(sid): return json.dumps(json.load(open(f'snapshots/{sid}.full.json')), ensure_ascii=False) if sid else ''
out = {}
win = ensure_running(); assert win
# F-012：开工确认卡取消按钮名 = 「取消」
sid0, _, refs, m = goto(win, '新任务'); tf = find_ref(refs, 'textfield', '任务输入')
ad('set-value', tf, '复验：取消按钮名'); time.sleep(0.4); click(find_ref(refs, 'button', '发送任务')); time.sleep(1.5)
sid1, _, refs1, m1 = snap(win, 'p5-kickoff'); names = sorted({n for (r_, n) in refs1 if r_ == 'button' and n})
out['F-012'] = {'snapshot': sid1, 'screenshot': shot(win, 'p5-F012-kickoff'), 'has_取消': '取消' in names, 'has_取消开工': '取消开工' in names, 'buttons': [n for n in names if n in ('取消', '取消开工', '开始执行')]}
c = find_ref(refs1, 'button', '取消') or find_ref(refs1, 'button', '取消开工'); click(c) if c else None; time.sleep(0.6)
log('F-012', out['F-012']['buttons'])
# F-020：chip 移除按钮命中区（有专家/技能 chip 的会话页输入舱）；用 bounds 快照量按钮高度
sidp, _, refsp, mp = goto(win, '进行中'); row = next((ref for (r_, n), ref in refsp.items() if r_ == 'button' and n and n.startswith('打开事项')), None)
if row: click(row); time.sleep(2.0)
activate(); rb = ad('snapshot', '--window-id', win, '--compact', '--include-bounds'); sizes = []
if rb.get('ok'):
    (SNAP / f"{rb['data']['snapshot_id']}.bounds.json").write_text(json.dumps(rb['data'], ensure_ascii=False))
    walk(rb['data']['tree'], lambda n, d: sizes.append((n.get('name'), round(n['bounds']['width']), round(n['bounds']['height']))) if n.get('role') == 'button' and n.get('bounds') and n.get('name') and n['name'].startswith(('移除技能', '移除专家')) else None)
out['F-020'] = {'snapshot': rb.get('data', {}).get('snapshot_id'), 'remove_buttons': sizes[:8], 'all_ge_24': bool(sizes) and all(w >= 24 and h >= 24 for _, w, h in sizes), 'screenshot': shot(win, 'p5-F020-chips')}
log('F-020', sizes[:4], out['F-020']['all_ge_24'])
# F-014：退出登录 → 新任务 → 发送 → 通知文案
sid5, _, refs5, m5 = goto(win, '账号与设置'); lo = find_ref(refs5, 'button', '退出登录') or find_ref(refs5, 'menuitem', '退出登录')
if lo:
    click(lo); time.sleep(2.0); press('escape'); sid7, _, refs7, m7 = goto(win, '新任务'); tf7 = find_ref(refs7, 'textfield', '任务输入')
    ad('set-value', tf7, '未登录时发送复验'); time.sleep(0.4); s_ = find_ref(refs7, 'button', '发送任务'); click(s_) if s_ else None; time.sleep(2.0)
    sid8, _, refs8, m8 = snap(win, 'p5-signed-out-send'); txt = fulltext(sid8)
    out['F-014'] = {'snapshot': sid8, 'screenshot': shot(win, 'p5-F014-signedout-send'), 'notice': re.findall(r'"name": "(发送尚未接通[^"]{0,120})"', txt)[:2], 'raw_code': 'identity-refresh-unavailable' in txt}
    log('F-014', out['F-014']['notice'], 'raw code:', out['F-014']['raw_code'])
    press('cmd+q', force=True); time.sleep(3); win = ensure_running(); sid9, _, refs9, m9 = snap(win, 'p5-relaunch')
    out['F-014']['relaunch_signed_in'] = '已登录' in fulltext(sid9)
else: out['F-014'] = {'status': '阻塞', 'note': '未找到退出登录'}
save_json('verify-p5.json', out); log('verify-p5 done')
