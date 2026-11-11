import sys, time, json, re
sys.path.insert(0, '.')
from drive import *

def fulltext(sid):
    return json.dumps(json.load(open(f'snapshots/{sid}.full.json')), ensure_ascii=False) if sid else ''

out = load_json('verify-f013-f021.json', {})
win = ensure_running(); assert win, 'app not running'

# ---------- F-021: search with NO active matter (fresh launch) ----------
goto(win, '搜索')
sid, _, refs, m = snap(win, 'f021-search-page')
tf = next((ref for (r_, n), ref in refs.items() if r_ == 'textfield'), None)
res = {'query_field': bool(tf)}
if tf:
    ad('set-value', tf, '差评'); press('enter'); time.sleep(3.5)
    sid2, _, refs2, m2 = snap(win, 'f021-hits')
    txt = fulltext(sid2)
    hits = [n for (r_, n) in refs2.items() if r_ in ('menuitem', 'option', 'button') and n]
    res.update({
        'snapshot': sid2, 'screenshot': shot(win, 'f021-search-nomatter'),
        'has_unrecognised': 'search-result-unrecognised' in txt,
        'has_unavailable': 'projection-read-unavailable' in txt or '搜索不可用' in txt,
        'hit_rows': [n for n in hits if '差评' in n or '标题' in n or '命中' in n][:6],
        'any_hit': any('差评' in (n or '') for (_, n) in refs2),
    })
    log('F-021', res)
out['f021'] = res
save_json('verify-f013-f021.json', out)

# ---------- F-013: 与 X 对话 must open NEW matter, not current session ----------
# 1) ensure an active matter: 全部任务 → 打开事项
goto(win, '全部任务')
sidA, _, refsA, mA = snap(win, 'f013-tasks')
open_ref = find_ref(refsA, 'button', contains='打开事项')
if open_ref:
    click(open_ref); time.sleep(2.5)
    sidB, _, refsB, mB = snap(win, 'f013-matter-open')
    log('matter opened, headings:', mB.get('headings'))
else:
    log('no 打开事项 button found', [n for (_, n) in refsA if n and '事项' in n][:8])

# 2) 专家 → 与 X 对话
goto(win, '专家')
sidC, _, refsC, mC = snap(win, 'f013-experts')
chat_ref = find_ref(refsC, 'button', contains='对话')
log('chat button', bool(chat_ref))
res13 = {'clicked': False}
if chat_ref:
    click(chat_ref); time.sleep(2.5)
    sidD, _, refsD, mD = snap(win, 'f013-after-chat')
    txtD = fulltext(sidD)
    draft_val = ''
    # composer textarea value
    for (r_, n), ref in refsD.items():
        if r_ == 'textarea':
            g = ad('get', ref, 'value')
            draft_val = ((g.get('data') or {}).get('value') or '') if g.get('ok') else ''
    res13.update({
        'snapshot': sidD, 'screenshot': shot(win, 'f013-after-chat'),
        'clicked': True,
        'shows_session_transcript': ('会话消息' in txtD) or ('任务脉络' in txtD and '已完成' in txtD),
        'shows_new_task_surface': ('新任务' in (mD.get('headings') or []) or '开工' in txtD or '建议' in txtD),
        'draft_has_expert_prompt': len(draft_val) > 10,
        'draft_excerpt': draft_val[:80],
        'headings': mD.get('headings'),
    })
    log('F-013', res13)

    # 3) send → 开工确认卡 → 开始执行 → new matter/session
    send_ref = find_ref(refsD, 'button', name='发送') or find_ref(refsD, 'button', contains='发送')
    if send_ref and draft_val:
        click(send_ref); time.sleep(3.0)
        sidE, _, refsE, mE = snap(win, 'f013-confirm-card')
        txtE = fulltext(sidE)
        res13['confirm_card'] = '开工确认' in txtE or '开始执行' in txtE
        res13['confirm_shot'] = shot(win, 'f013-confirm-card')
        go_ref = find_ref(refsE, 'button', name='开始执行') or find_ref(refsE, 'button', contains='开始执行')
        if go_ref:
            click(go_ref); time.sleep(4.0)
            sidF, _, refsF, mF = snap(win, 'f013-executing')
            txtF = fulltext(sidF)
            res13['executing'] = {
                'snapshot': sidF, 'screenshot': shot(win, 'f013-executing'),
                'has_session': ('会话消息' in txtF) or ('任务脉络' in txtF),
                'has_expert_prompt': '专家' in txtF or '身份' in txtF,
                'headings': mF.get('headings'),
            }
            log('F-013 executing', res13['executing'])
out['f013'] = res13
save_json('verify-f013-f021.json', out)
log('verify-f013-f021 done')
