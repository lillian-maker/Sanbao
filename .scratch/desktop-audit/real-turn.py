import sys, time, json, re
sys.path.insert(0, '.')
from drive import *
import importlib; cc = importlib.import_module('cards-capture')
def fulltext(sid): return json.dumps(json.load(open(f'snapshots/{sid}.full.json')), ensure_ascii=False) if sid else ''
out = load_json('verify-p2b.json', {})
win = ensure_running(); sid0, _, refs, m = goto(win, '新任务')
tf = find_ref(refs, 'textfield', '任务输入'); ad('set-value', tf, '请用三句话归纳一家跨境电商过去三个月差评的常见原因，并给出一条改进建议。'); time.sleep(0.4)
click(find_ref(refs, 'button', '发送任务')); time.sleep(1.5); sid1, _, refs1, m1 = snap(win, 'rt-kickoff'); sc1 = shot(win, 'rt-01-kickoff')
start = find_ref(refs1, 'button', '开始执行'); print('kickoff', bool(start))
click(start); time.sleep(2.5); sid2, _, refs2, m2 = snap(win, 'rt-started'); base = fulltext(sid2); t0 = time.time(); frames = []; reply = ''
for i in range(70):
    time.sleep(3); sidx, _, refsx, mx = snap(win, f'rt-turn-{i}'); txt = fulltext(sidx)
    new_ctrl = sorted({n for (r_, n) in refsx if n and (r_, n) not in refs2})[:8]
    cand = [t for t in re.findall(r'"name": "([^"]{40,600})"', txt) if t not in base and '请用三句话' not in t and '审计用' not in t]
    frames.append({'t': round(time.time() - t0), 'snapshot': sidx, 'new': new_ctrl, 'long_new_texts': cand[:2], 'screenshot': shot(win, f'rt-turn-{i:02d}') if i in (0, 1, 2, 4, 8, 15, 30, 50, 69) else ''})
    log('turn', i, frames[-1]['t'], new_ctrl[:3], (cand[0][:70] if cand else ''))
    stopped = any('停止生成' in n for n in new_ctrl)
    if cand and not stopped and i >= 1: reply = cand[0]; break
scf = shot(win, 'rt-final'); sidf, _, refsf, mf = snap(win, 'rt-final'); txt = fulltext(sidf)
out['real_turn'] = {'kickoff': sid1, 'kickoff_shot': sc1, 'started': sid2, 'frames': frames, 'final': sidf, 'screenshot': scf, 'reply_excerpt': reply[:300], 'turn_end': re.findall(r'[^"]{0,4}(?:回合完成|回合结束|已完成 · \d+ 步|回合失败 · \d+ 步|完成 · \d+ 步)[^"]{0,10}', txt)[:3], 'failure': '回合失败' in txt, 'controls': sorted({n for (r_, n) in refsf if n})[:60], 'headings': mf.get('headings')}
log('turn end', out['real_turn']['turn_end'], 'failure', out['real_turn']['failure'], 'reply', reply[:100])
cc.capture_state(win, '进行中', '真实回合-回复', '浅色', '常用', max_cards=14)
save_json('verify-p2b.json', out); log('real-turn done')
