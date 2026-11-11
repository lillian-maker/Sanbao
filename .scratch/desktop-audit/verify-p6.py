import sys, time, json, re
sys.path.insert(0, '.')
from drive import *
def fulltext(sid): return json.dumps(json.load(open(f'snapshots/{sid}.full.json')), ensure_ascii=False) if sid else ''
out = {}
win = ensure_running(); assert win, 'no window'
# F-019：进会话看工具结果折叠。先从进行中打开最近事项
goto(win, '进行中'); sid0, _, refs0, m0 = snap(win, 'p6-roster')
row = next((ref for (r_, n), ref in refs0.items() if r_ == 'button' and n and n.startswith('打开事项')), None)
if row: click(row); time.sleep(2.5)
sid1, _, refs1, m1 = snap(win, 'p6-session')
txt = fulltext(sid1)
out['F-019'] = {'snapshot': sid1, 'screenshot': shot(win, 'p6-F019-session'),
  'has_raw_disclosure': '原始输出' in txt, 'has_ls_dump_inline': 'drwxr-xr-x' in txt and '原始输出' not in txt,
  'tool_section': '工具结果' in txt}
# 展开 details 验证证据仍在
det = next((ref for (r_, n), ref in refs1.items() if r_ == 'button' and n and '原始输出' in n), None) or next((ref for (r_, n), ref in refs1.items() if n and '原原始输出' in n or (n and '原始输出' in n)), None)
log('F-019', out['F-019'], 'disclosure ref:', bool(det))
# F-004 残留：工作区页 select 弹层
goto(win, '工作区'); sid2, _, refs2, m2 = snap(win, 'p6-workspace')
sel = next((ref for (r_, n), ref in refs2.items() if r_ == 'combobox' and n == '关联事项'), None)
out['F-004-select'] = {'snapshot': sid2}
if sel:
    click(sel); time.sleep(1.0)
    menu = ad('snapshot', '--window-id', win, '--surface', 'menu', '--compact')
    items = []
    if menu.get('ok'):
        (SNAP / f"{menu['data']['snapshot_id']}.json").write_text(json.dumps(menu['data'], ensure_ascii=False))
        def collect(n):
            if n.get('role') in ('menuitem','option','radio','checkbox'): items.append((n.get('role'), n.get('name')))
            for c in n.get('children',[]): collect(c)
        collect(menu['data'].get('tree', {}))
    out['F-004-select'].update({'snapshot_popup': menu.get('data',{}).get('snapshot_id'), 'items': items[:10], 'screenshot': shot(win, 'p6-F004-popup')})
    press('escape'); time.sleep(0.5)
else:
    out['F-004-select']['note'] = '未找到 关联事项 combobox（可能无候选事项）'
    log('F-004-select', 'combobox not found; buttons:', sorted({n for (r_,n) in refs2 if n and '关联' in n or n and '选择' in n})[:8])
# 搜索落点：搜一个事项标题 → 点命中 → 应落在会话
goto(win, '搜索'); sid3, _, refs3, m3 = snap(win, 'p6-search')
tf = find_ref(refs3, 'textfield', None) or next((ref for (r_,n),ref in refs3.items() if r_=='textfield'), None)
if tf:
    ad('set-value', tf, '差评'); time.sleep(1.5); sid4, _, refs4, m4 = snap(win, 'p6-search-results')
    hit = next((ref for (r_, n), ref in refs4.items() if r_ == 'option'), None)
    if hit:
        click(hit); time.sleep(2.5); sid5, _, refs5, m5 = snap(win, 'p6-search-opened')
        out['search-landing'] = {'snapshot': sid5, 'screenshot': shot(win, 'p6-search-landing'),
          'landed_session': '会话消息' in fulltext(sid5) or '任务脉络' in fulltext(sid5), 'page_names': sorted({n for (r_,n) in refs5 if n})[:14]}
        log('search-landing', out['search-landing'])
    else: out['search-landing'] = {'note': '无事项命中', 'snapshot': sid4}
else: out['search-landing'] = {'note': '无搜索框', 'snapshot': sid3}
save_json('verify-p6.json', out); log('verify-p6 done')
