import sys, time, json, subprocess, re
sys.path.insert(0, '.')
from drive import *
out = {}
# F-001：不带 SAGE_ROOT 启动（默认根含旧 policy）→ 读对话框文字
subprocess.run(['pkill', '-f', '/Applications/Sage.app/Contents/MacOS/Sage'], capture_output=True); time.sleep(1.5)
p = subprocess.Popen(['/Applications/Sage.app/Contents/MacOS/Sage'], env=ENV, stdout=subprocess.PIPE, stderr=subprocess.PIPE); time.sleep(6)
lw = ad('list-windows'); dlg = [w for w in lw.get('data', []) if w['app_name'] == 'Sage' and w['bounds']['height'] < 600]
sc = ad('screenshot', '--window-id', dlg[0]['id'], 'shots/fix-F001-dialog.png') if dlg else {'ok': False}
r = ad('snapshot', '--app', 'Sage', '--surface', 'alert')
out['F-001'] = {'dialog_windows': len(dlg), 'screenshot': sc.get('ok'), 'alert_snapshot_ok': r.get('ok'), 'alert_err': (r.get('error') or {}).get('code')}
p.kill(); time.sleep(1); subprocess.run(['pkill', '-f', '/Applications/Sage.app/Contents/MacOS/Sage'], capture_output=True); time.sleep(1.5)
# 正常启动（审计根，已有活动事项）
win = ensure_running(); assert win
sid, _, refs, m = goto(win, '新任务')
has_home = bool(find_ref(refs, 'button', '评估一个新市场的进入机会')); has_session = any('任务脉络' in (n or '') for (r, n) in refs)
out['F-002'] = {'snapshot': sid, 'home_suggestions': has_home, 'session_visible': has_session, 'screenshot': shot(win, 'fix-F002-newtask-home')}
# F-003：进入会话（进行中 → 第一条事项），读错误卡文字
sid2, _, refs2, m2 = goto(win, '进行中')
row = next((ref for (r, n), ref in refs2.items() if r == 'button' and n and '审计用任务' in n), None)
if row: click(row); time.sleep(1.5)
sid3, _, refs3, m3 = snap(win, 'fix-F003-session')
text = json.dumps(json.load(open(f'snapshots/{sid3}.full.json')), ensure_ascii=False) if sid3 else ''
out['F-003'] = {'snapshot': sid3, 'raw_code_in_session': 'MISSING_CREDENTIAL' in text, 'deepseek_in_session': 'DEEPSEEK_API_KEY' in text, 'sha_chip': 'sha256:' in text, 'screenshot': shot(win, 'fix-F003-session')}
goto(win, '用量'); sid4, _, refs4, m4 = snap(win, 'fix-F003-usage')
text4 = json.dumps(json.load(open(f'snapshots/{sid4}.full.json')), ensure_ascii=False) if sid4 else ''
out['F-003-usage'] = {'snapshot': sid4, 'raw_code': 'usage-provider-unavailable' in text4, 'screenshot': shot(win, 'fix-F003-usage')}
press('escape')
save_json('verify-fixes.json', out); print(json.dumps(out, ensure_ascii=False))
