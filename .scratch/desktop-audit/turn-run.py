import sys, time, json, os, re
sys.path.insert(0, '.')
from drive import *
import importlib; cc = importlib.import_module('cards-capture')
KEY = os.environ['SAGE_TEST_KEY']; out = load_json('turn.json', {})
win = ensure_running(); assert win
sid, _, refs, m = goto(win, '账号与设置'); pg = find_ref(refs, 'menuitem', '账号与设置页') or find_ref(refs, 'button', '账号与设置页')
if pg: click(pg); time.sleep(1.2); sid, _, refs, m = snap(win, 'turn-settings-page')
tab = find_ref(refs, 'button', '设置项 模型')
if tab: click(tab); time.sleep(1.0)
sid1, _, refs1, m1 = snap(win, 'turn-models-pane'); sc1 = shot(win, 'turn-00-models-pane')
fields = [(r, n) for (r, n) in refs1 if r == 'textfield']; btn = find_ref(refs1, 'button', contains='保存实例 API Key')
save_json('turn.json', out); out['models_pane'] = {'snapshot': sid1, 'textfields': [n for r, n in fields], 'save_button': bool(btn), 'controls': sorted({n for (r, n) in refs1 if n})[:40]}
tf = find_ref(refs1, 'textfield', '实例 API Key 输入') or (refs1[fields[0]] if fields else None)
if tf and btn:
    ad('set-value', tf, KEY); time.sleep(0.4); click(btn); time.sleep(2.5)
    sid2, _, refs2, m2 = snap(win, 'turn-key-saved'); sc2 = shot(win, 'turn-01-key-saved')
    txt = json.dumps(json.load(open(f'snapshots/{sid2}.full.json')), ensure_ascii=False)
    out['key_saved'] = {'snapshot': sid2, 'screenshot': sc2, 'status_texts': [t for t in m2.get('empty_texts', [])], 'key_visible_in_tree': KEY in txt, 'mentions': re.findall(r'[^"]{0,30}(?:已保存|已配置|凭证|API Key)[^"]{0,30}', txt)[:6]}
    log('key saved?', out['key_saved']['mentions'][:3], 'visible:', KEY in txt)
save_json('turn.json', out); _, _, rb, _ = snap(win, 'turn-back'); back = find_ref(rb, 'button', '返回应用'); click(back) if back else press('escape'); time.sleep(0.8); goto(win, '新任务')
# 进入会话并发送
sid3, _, refs3, m3 = goto(win, '进行中'); row = next((ref for (r, n), ref in refs3.items() if r == 'button' and n and '审计用任务' in n), None)
if row: click(row); time.sleep(1.5)
sid4, _, refs4, m4 = snap(win, 'turn-session-before'); tf4 = find_ref(refs4, 'textfield', '任务输入') or next((ref for (r, n), ref in refs4.items() if r == 'textfield'), None)
if not tf4:
    out['session_reach'] = {'snapshot': sid4, 'controls': sorted({n for (r, n) in refs4 if n})[:40]}; save_json('turn.json', out)
    ws = find_ref(refs4, 'button', contains='未关联工作区');
    if ws: click(ws); time.sleep(1.5)
    sid4, _, refs4, m4 = snap(win, 'turn-session-before-2'); tf4 = find_ref(refs4, 'textfield', '任务输入') or next((ref for (r, n), ref in refs4.items() if r == 'textfield'), None)
assert tf4, f"no textfield: {sorted({n for (r, n) in refs4 if n})[:30]}"
ad('set-value', tf4, '请用三句话归纳一家跨境电商过去三个月差评的常见原因，并给出一条改进建议。'); time.sleep(0.4)
click(find_ref(refs4, 'button', '发送任务')); t0 = time.time()
frames = []
for i in range(40):
    time.sleep(3); sidx, _, refsx, mx = snap(win, f'turn-poll-{i}'); scx = shot(win, f'turn-poll-{i:02d}') if i in (0, 1, 2, 4, 8, 16, 30) else ''
    txt = json.dumps(json.load(open(f'snapshots/{sidx}.full.json')), ensure_ascii=False)
    done = bool(re.search(r'回合完成|回合结束|已完成 · \d+ 步|回合失败', txt)); busy = bool(re.search(r'生成中|思考中|处理中|正在|进行中 · ', txt))
    frames.append({'t': round(time.time() - t0, 1), 'snapshot': sidx, 'screenshot': scx, 'done': done, 'busy_text': busy, 'texts': mx.get('empty_texts'), 'controls_new': sorted({n for (r, n) in refsx if n and (r, n) not in refs4})[:10]})
    log('poll', i, round(time.time() - t0), 'done', done, 'busy', busy, frames[-1]['controls_new'][:4])
    if done and i >= 1: break
scf = shot(win, 'turn-99-final'); sidf, _, refsf, mf = snap(win, 'turn-final')
txt = json.dumps(json.load(open(f'snapshots/{sidf}.full.json')), ensure_ascii=False)
out['turn'] = {'frames': frames, 'final': sidf, 'screenshot': scf, 'final_has_failure': '回合失败' in txt, 'final_has_credential_error': '凭证' in txt and '没有可用' in txt, 'assistant_like_text_len': len(txt), 'controls': sorted({n for (r, n) in refsf if n})[:60]}
cc.capture_state(win, '进行中', '真实回合-完成', '浅色', '常用', max_cards=12)
save_json('turn.json', out); log('turn done', out['turn']['final_has_failure'], out['turn']['final_has_credential_error'])
