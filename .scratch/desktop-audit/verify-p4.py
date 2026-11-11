import sys, time, json, re
sys.path.insert(0, '.')
from drive import *
import importlib; cc = importlib.import_module('cards-capture')
def fulltext(sid): return json.dumps(json.load(open(f'snapshots/{sid}.full.json')), ensure_ascii=False) if sid else ''
out = {}
win = ensure_running(); assert win
# F-009：移除工作区 → 原位确认 → 取消
goto(win, '新任务'); sidw, _, refsw, mw = goto(win, '工作区')
rm = next((ref for (r_, n), ref in refsw.items() if r_ == 'button' and n and n.startswith('移除工作区')), None)
click(rm); time.sleep(0.8); sidc, _, refsc, mc = snap(win, 'p4-remove-confirm'); scc = shot(win, 'p4-F009-confirm')
names = sorted({n for (r_, n) in refsc if n})
confirm = find_ref(refsc, 'button', contains='确认移除工作区'); cancel = find_ref(refsc, 'button', '取消移除工作区')
ws_before = sorted({n for (r_, n) in refsw if n and '移除工作区' in n})
if cancel: click(cancel); time.sleep(0.8)
sidc2, _, refsc2, mc2 = snap(win, 'p4-remove-cancelled')
ws_after = sorted({n for (r_, n) in refsc2 if n and '移除工作区' in n})
out['F-009'] = {'before': sidw, 'confirm': sidc, 'after_cancel': sidc2, 'screenshot': scc, 'confirm_shown': bool(confirm), 'confirm_text': [t for t in mc.get('empty_texts', []) if '登记' in t] or [n for n in names if '登记' in n][:1], 'workspace_rows_before': len(ws_before), 'workspace_rows_after_cancel': len(ws_after)}
log('F-009', out['F-009']['confirm_shown'], len(ws_before), '->', len(ws_after))
cc.capture_state(win, '工作区', 'F-009-确认条', '浅色', '常用', max_cards=6) if confirm else None
# F-007：事项管理卡
_, _, refsw3, _ = snap(win, 'p4-ws'); adm = find_ref(refsw3, 'button', '事项管理')
if adm: click(adm); time.sleep(1.2)
sida, _, refsa, ma = snap(win, 'p4-matter-admin'); sca = shot(win, 'p4-F007-admin'); txt = fulltext(sida)
btns = sorted({n for (r_, n) in refsa if r_ == 'button' and n and ('归档' in n or '恢复' in n)})
out['F-007'] = {'snapshot': sida, 'screenshot': sca, 'archive_restore_buttons': btns, 'has_ground_select': bool(find_ref(refsa, 'combobox', '批量归档依据') or find_ref(refsa, 'combobox', '归档依据')), 'engineering_copy_present': '均已接通' in txt, 'user_copy_present': '归档后的事项可以在这里恢复' in txt}
log('F-007', btns, out['F-007']['has_ground_select'], out['F-007']['engineering_copy_present'])
cc.capture_state(win, '工作区', 'F-007-事项管理', '浅色', '常用', max_cards=8)
# F-005：右键编辑菜单（输入框 / 空白处）
goto(win, '新任务'); sidh, _, refsh, mh = snap(win, 'p4-home'); tf = find_ref(refsh, 'textfield', '任务输入')
ad('set-value', tf, '右键菜单验证'); time.sleep(0.3)
r1 = ad('right-click', tf, '--headed'); time.sleep(0.8); menu = ad('snapshot', '--window-id', win, '--surface', 'menu', '--compact'); items = []
if menu.get('ok'):
    (SNAP / f"{menu['data']['snapshot_id']}.json").write_text(json.dumps(menu['data'], ensure_ascii=False))
    walk(menu['data']['tree'], lambda n, d: items.append(n.get('name')) if n.get('ref_id') else None)
scm = shot(win, 'p4-F005-edit-menu'); press('escape'); time.sleep(0.4)
nav = find_ref(refsh, 'button', '专家'); r2 = ad('right-click', nav, '--headed'); time.sleep(0.8); menu2 = ad('snapshot', '--window-id', win, '--surface', 'menu', '--compact')
out['F-005'] = {'textfield_menu_snapshot': menu.get('data', {}).get('snapshot_id'), 'textfield_menu_items': items, 'textfield_click_ok': r1.get('ok'), 'blank_menu_ok': menu2.get('ok'), 'blank_menu_err': (menu2.get('error') or {}).get('code'), 'screenshot': scm}
log('F-005', items, 'blank menu:', menu2.get('ok'), (menu2.get('error') or {}).get('code')); press('escape'); ad('set-value', tf, '')
save_json('verify-p4.json', out); log('verify-p4 done')
