import sys, time, json, re
sys.path.insert(0, '.')
from drive import *
import importlib; cc = importlib.import_module('cards-capture')
out = load_json('verify-p2b.json', {})
def fulltext(sid): return json.dumps(json.load(open(f'snapshots/{sid}.full.json')), ensure_ascii=False) if sid else ''
win = ensure_running(); assert win
if 'help_item' not in out:
    raise SystemExit('expected prior results')
# 真实回合：进入会话页
sidp, _, refsp, mp = goto(win, '进行中'); row = next((ref for (r_, n), ref in refsp.items() if r_ == 'button' and n and n.startswith('打开事项')), None)
sids = None
for attempt in range(3):
    if row: click(row); time.sleep(2.5)
    sids, _, refss, ms = snap(win, f'p2b-session-{attempt}')
    if any('任务脉络' in (n or '') for (r_, n) in refss): break
    sidp, _, refsp, mp = goto(win, '进行中'); row = next((ref for (r_, n), ref in refsp.items() if r_ == 'button' and n and n.startswith('打开事项')), None)
has_tl = any('任务脉络' in (n or '') for (r_, n) in refss); tfs = find_ref(refss, 'textfield', '任务输入')
out['session'] = {'snapshot': sids, 'has_timeline': has_tl, 'screenshot': shot(win, 'p2b-session'), 'headings': ms.get('headings')}
log('session reached', has_tl, ms.get('headings'))
if tfs:
    base = fulltext(sids)
    ad('set-value', tfs, '请用三句话归纳一家跨境电商过去三个月差评的常见原因，并给出一条改进建议。'); time.sleep(0.4); click(find_ref(refss, 'button', '发送任务')); t0 = time.time(); frames = []; reply = ''
    for i in range(60):
        time.sleep(3); sidx, _, refsx, mx = snap(win, f'p2b-turn-{i}'); txt = fulltext(sidx)
        new_ctrl = sorted({n for (r_, n) in refsx if n and (r_, n) not in refss})[:8]
        cand = [t for t in re.findall(r'"name": "([^"]{40,400})"', txt) if t not in base and '请用三句话' not in t]
        frames.append({'t': round(time.time() - t0), 'snapshot': sidx, 'new': new_ctrl, 'long_new_texts': cand[:2], 'screenshot': shot(win, f'p2b-turn-{i:02d}') if i in (0, 1, 2, 4, 8, 15, 30, 59) else ''})
        log('turn', i, frames[-1]['t'], new_ctrl[:3], (cand[0][:60] if cand else ''))
        if cand and '停止生成' not in new_ctrl and i >= 1: reply = cand[0]; break
    scf = shot(win, 'p2b-turn-final'); sidf, _, refsf, mf = snap(win, 'p2b-turn-final'); txt = fulltext(sidf)
    out['turn'] = {'frames': frames, 'final': sidf, 'screenshot': scf, 'reply_excerpt': reply[:200], 'failure': '回合失败' in txt and '回合失败' not in base, 'turn_end': re.findall(r'[^"]{0,4}(?:回合完成|回合结束|已完成 · \d+ 步|回合失败 · \d+ 步)[^"]{0,10}', txt)[:3], 'controls': sorted({n for (r_, n) in refsf if n})[:60]}
    log('turn end', out['turn']['turn_end'], 'reply', reply[:80])
    cc.capture_state(win, '进行中', '真实回合-回复', '浅色', '常用', max_cards=14)
save_json('verify-p2b.json', out); log('verify-p2b done')
