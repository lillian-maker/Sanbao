import sys, time, json, re
sys.path.insert(0, '.')
from drive import *
def fulltext(sid): return json.dumps(json.load(open(f'snapshots/{sid}.full.json')), ensure_ascii=False) if sid else ''
out = load_json('verify-p6.json', {})
win = ensure_running(); assert win
goto(win, '搜索'); sid, _, refs, m = snap(win, 'p6c-search')
tf = next((ref for (r_,n),ref in refs.items() if r_=='textfield'), None)
if tf:
    ad('set-value', tf, '差评'); press('enter'); time.sleep(3.0)
    sid2, _, refs2, m2 = snap(win, 'p6c-hits')
    hit = next((ref for (r_, n), ref in refs2.items() if r_ in ('menuitem','option') and n and '差评' in n), None)
    log('hit found', bool(hit), [n for (r_,n) in refs2 if r_ in ('menuitem','option')][:4])
    if hit:
        click(hit); time.sleep(2.5); sid3, _, refs3, m3 = snap(win, 'p6c-landed')
        txt = fulltext(sid3)
        out['search-landing'] = {'snapshot': sid3, 'screenshot': shot(win,'p6c-search-landing'),
          'landed_session': '会话消息' in txt or '任务脉络' in txt,
          'has_notice': '已打开事项' in txt,
          'landmark': [n for (r_,n) in refs3 if n in ('会话消息','任务脉络','新任务')][:4]}
        log('landing', out['search-landing'])
save_json('verify-p6.json', out); log('verify-p6c done')
