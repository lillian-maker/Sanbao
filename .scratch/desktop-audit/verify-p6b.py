import sys, time, json
sys.path.insert(0, '.')
from drive import *
out = load_json('verify-p6.json', {})
win = ensure_running(); assert win
goto(win, '工作区'); sid, _, refs, m = snap(win, 'p6b-workspace')
sel = next((ref for (r_, n), ref in refs.items() if r_ == 'combobox' and n == '关联事项'), None)
if sel:
    click(sel); time.sleep(1.2)
    for surf in ('popover', 'window', 'menu'):
        r = ad('snapshot', '--window-id', win, '--surface', surf, '--compact')
        items = []
        if r.get('ok'):
            (SNAP / f"{r['data']['snapshot_id']}-{surf}.json").write_text(json.dumps(r['data'], ensure_ascii=False))
            def collect(n):
                if n.get('role') in ('menuitem','option','listitem','radio','checkbox','statictext'): items.append((n.get('role'), str(n.get('name'))[:60]))
                for c in n.get('children',[]): collect(c)
            collect(r['data'].get('tree', {}))
        log('surface', surf, 'items:', [i for i in items if i[1]][:12])
    press('escape'); time.sleep(0.5)
# 搜索重试：输词后回车 + 等更久，读全部 role
sid2, _, refs2, m2 = goto(win, '搜索'); tf = next((ref for (r_,n),ref in refs2.items() if r_=='textfield'), None)
if tf:
    ad('set-value', tf, '差评'); time.sleep(0.5); press('enter'); time.sleep(3.0)
    sid3, _, refs3, m3 = snap(win, 'p6b-search'); txt = json.dumps(json.load(open(f'snapshots/{sid3}.full.json')), ensure_ascii=False)
    roles = {}
    def cnt(n):
        roles[n.get('role')] = roles.get(n.get('role'),0)+1
        for c in n.get('children',[]): cnt(c)
    d=json.load(open(f'snapshots/{sid3}.full.json')); cnt(d['tree'])
    out['search-landing'] = {'snapshot': sid3, 'screenshot': shot(win,'p6b-search'), 'has_option': '"role": "option"' in txt or 'role\\": \\"option' in txt, 'roles': roles,
        'hit_names': re.findall(r'"role": "option"[^}]*?"name": "([^"]{0,60})', txt)[:5] if 're' in dir() else []}
    import re as _re
    out['search-landing']['hit_names'] = _re.findall(r'"role": "option".{0,400}?"name": "([^"]{0,80})', txt)[:6]
    out['search-landing']['has_matters_section'] = '事项命中' in txt or '事项' in txt
    log('search', out['search-landing']['roles'], out['search-landing']['hit_names'][:4])
save_json('verify-p6.json', out); log('verify-p6b done')
