import sys, time, json, re
sys.path.insert(0, '.')
from drive import *
def fulltext(sid): return json.dumps(json.load(open(f'snapshots/{sid}.full.json')), ensure_ascii=False) if sid else ''
out = {}
win = ensure_running(); assert win
# F-018：进行中 → 打开事项 → 会话
goto(win, '新任务'); sidp, _, refsp, mp = goto(win, '进行中')
row = next((ref for (r_, n), ref in refsp.items() if r_ == 'button' and n and n.startswith('打开事项')), None)
click(row); time.sleep(2.5); sids, _, refss, ms = snap(win, 'p3-after-open'); txt = fulltext(sids)
out['F-018'] = {'before': sidp, 'after': sids, 'screenshot': shot(win, 'p3-F018-after-open'), 'has_timeline': any('任务脉络' in (n or '') for (r_, n) in refss), 'notice_opened': '已打开事项' in txt, 'raw_ref_in_notice': bool(re.search(r'已切换到事项 matter:', txt)), 'headings': ms.get('headings')}
log('F-018', out['F-018']['has_timeline'], out['F-018']['notice_opened'], ms.get('headings'))
# F-008：会话内控件名
names = sorted({n for (r_, n) in refss if n})
out['F-008'] = {'snapshot': sids, 'uuid_in_names': [n for n in names if re.search(r'req-sage\.|request:|draft-[0-9a-f]{8}', n)][:5], 'edit_buttons': [n for n in names if n.startswith('编辑消息')][:3]}
log('F-008', out['F-008']['uuid_in_names'][:2], out['F-008']['edit_buttons'][:2])
# F-004：侧栏快捷外观 select 选项
sid, _, refs, m = goto(win, '账号与设置'); tab = find_ref(refs, 'menuitem', '外观') or find_ref(refs, 'button', '外观')
if tab: click(tab); time.sleep(0.8); sid, _, refs, m = snap(win, 'p3-appearance')
cb = find_ref(refs, 'combobox', '明暗模式'); ad('click', cb, '--headed'); time.sleep(0.8)
menu = ad('snapshot', '--window-id', win, '--surface', 'menu', '--compact'); items = []
if menu.get('ok'):
    (SNAP / f"{menu['data']['snapshot_id']}.json").write_text(json.dumps(menu['data'], ensure_ascii=False))
    walk(menu['data']['tree'], lambda n, d: items.append(n.get('name')) if n.get('ref_id') else None)
out['F-004'] = {'menu_snapshot': menu.get('data', {}).get('snapshot_id'), 'items': items, 'screenshot': shot(win, 'p3-F004-theme-menu')}
log('F-004', items); press('escape'); time.sleep(0.4); press('escape')
save_json('verify-p3.json', out); log('verify-p3 done')
