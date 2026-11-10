#!/usr/bin/env python3
"""用户授权后的补测：断网/恢复、权限降级（退出登录）、--headed 悬停、系统外观（深色/增强对比度/减弱动态）。
结果写 supp.json，并由本脚本末尾直接更新 events.json / scenarios.json；台账回填由 fill-supp.py 完成。"""
import sys, time, json, subprocess, re
sys.path.insert(0, '.')
from drive import *
import importlib; cc = importlib.import_module('cards-capture')
out = load_json('supp.json', {})
def sh(*a): return subprocess.run(a, capture_output=True, text=True, env=ENV).stdout.strip()
win = ensure_running(); assert win
# ---- A. 断网 → 操作 → 恢复 ----
dev = next((l.split(': ')[1] for l in sh('networksetup', '-listallhardwareports').splitlines() if l.startswith('Device: en')), 'en0')
sid0, _, refs, m = goto(win, '进行中'); row = next((ref for (r, n), ref in refs.items() if r == 'button' and n and '审计用任务' in n), None)
if row: click(row); time.sleep(1.5)
sid1, _, refs1, m1 = snap(win, 'supp-offline-before'); s1 = shot(win, 'supp-offline-00-before')
sh('networksetup', '-setairportpower', dev, 'off'); time.sleep(4)
online = sh('bash', '-c', 'curl -s -m 3 -o /dev/null -w "%{http_code}" https://api.deepseek.com || echo offline')
tf = find_ref(refs1, 'textfield', '任务输入') or next((ref for (r, n), ref in refs1.items() if r == 'textfield'), None)
if tf: ad('set-value', tf, '断网状态下发送的消息'); time.sleep(0.4); send = find_ref(refs1, 'button', '发送任务'); click(send) if send else None; time.sleep(6)
sid2, _, refs2, m2 = snap(win, 'supp-offline-after-send'); s2 = shot(win, 'supp-offline-01-sent-while-offline')
goto(win, '新任务'); r0 = snap(win, 'supp-offline-home'); rr = find_ref(r0[2], 'button', '重新读取状态')
if rr: click(rr); time.sleep(2)
sid3, _, refs3, m3 = snap(win, 'supp-offline-home-reread'); s3 = shot(win, 'supp-offline-02-home-reread')
sh('networksetup', '-setairportpower', dev, 'on'); time.sleep(10)
back = sh('bash', '-c', 'curl -s -m 5 -o /dev/null -w "%{http_code}" https://api.deepseek.com || echo offline')
sid4, _, refs4, m4 = snap(win, 'supp-online-restored'); s4 = shot(win, 'supp-offline-03-restored')
out['offline'] = {'device': dev, 'probe_offline': online, 'probe_restored': back, 'before': sid1, 'sent_offline': sid2, 'home_reread': sid3, 'restored': sid4, 'shots': [s1, s2, s3, s4], 'texts_offline': m2.get('empty_texts'), 'texts_home': m3.get('empty_texts'), 'texts_restored': m4.get('empty_texts'), 'ts': time.strftime('%F %T')}
save_json('supp.json', out); log('offline done', online, back, m2.get('empty_texts'))
# ---- B. 权限降级：退出登录 ----
sid5, _, refs5, m5 = goto(win, '账号与设置'); lo = find_ref(refs5, 'button', '退出登录') or find_ref(refs5, 'menuitem', '退出登录')
if lo:
    click(lo); time.sleep(2.0); sid6, _, refs6, m6 = snap(win, 'supp-signed-out'); s6 = shot(win, 'supp-signedout-00')
    press('escape'); goto(win, '新任务'); sid7, _, refs7, m7 = snap(win, 'supp-signed-out-home'); s7 = shot(win, 'supp-signedout-01-home')
    send_state = next((n.get('states') for n in [] ), None)
    disabled = m7.get('disabled'); names = sorted({n for (r, n) in refs7 if n})[:40]
    tf7 = find_ref(refs7, 'textfield', '任务输入')
    if tf7: ad('set-value', tf7, '未登录时发送'); time.sleep(0.4); s_ = find_ref(refs7, 'button', '发送任务'); click(s_) if s_ else None; time.sleep(2.0)
    sid8, _, refs8, m8 = snap(win, 'supp-signed-out-send'); s8 = shot(win, 'supp-signedout-02-send-attempt')
    out['signed_out'] = {'before': sid5, 'after_logout': sid6, 'home': sid7, 'send_attempt': sid8, 'shots': [s6, s7, s8], 'home_disabled': disabled, 'home_controls': names, 'texts': m8.get('empty_texts'), 'ts': time.strftime('%F %T')}
    save_json('supp.json', out); log('signed-out done', disabled, m8.get('empty_texts'))
    # 恢复：⌘Q 后重开（试用构建自动写入身份）
    press('cmd+q', force=True); time.sleep(3); win = ensure_running(); sid9, _, refs9, m9 = snap(win, 'supp-relaunch-after-logout')
    out['signed_out']['relaunch'] = sid9; out['signed_out']['relaunch_signed_in'] = any(n == '已登录' or (n and '已登录' in n) for (r, n) in refs9) or '已登录' in json.dumps(json.load(open(f'snapshots/{sid9}.full.json')), ensure_ascii=False)
    save_json('supp.json', out)
else:
    out['signed_out'] = {'status': '阻塞', 'note': '未找到退出登录控件', 'controls': sorted({n for (r, n) in refs5 if n})[:30]}; save_json('supp.json', out); press('escape')
# ---- C. --headed 悬停 ----
hov = {}
def hover_card(page, state_chain, target_name, tag):
    if not cc.reach(win, page, state_chain): hov[tag] = {'status': '阻塞', 'note': '到达失败'}; return
    sid, _, refs, m = snap(win, f'supp-hover-{tag}-before'); ref = find_ref(refs, 'button', target_name) or find_ref(refs, 'button', contains=target_name)
    if not ref: hov[tag] = {'status': '阻塞', 'note': f'未找到 {target_name}'}; return
    r = ad('hover', ref, '--headed'); time.sleep(0.8); sc = shot(win, f'supp-hover-{tag}')
    cc.capture_state(win, page, f'悬停-{tag}', '浅色', '常用', max_cards=6)
    hov[tag] = {'hover_ok': r.get('ok'), 'err': (r.get('error') or {}).get('code'), 'before': sid, 'screenshot': sc, 'ts': time.strftime('%F %T')}
    log('hover', tag, r.get('ok'), (r.get('error') or {}).get('code'))
hover_card('新任务', '默认', '评估一个新市场的进入机会', 'suggestion-card')
hover_card('新任务', 'set-value:审计用任务：悬停验证 › 发送任务', '开始执行', 'sg-kickoff-card')
_, _, rk, _ = snap(win, 'supp-kickoff-cancel'); c = find_ref(rk, 'button', '取消开工'); click(c) if c else None
hover_card('扩展', '技能', '电商分析主控', 'preset-skill-card')
hover_card('专家', '默认', 'Sage 助手', 'expert-card')
hover_card('扩展', '市场', '查看详情', 'market-snapshot-card')
out['hover'] = hov; save_json('supp.json', out)
# ---- D. 系统外观：系统深色 / 增强对比度 / 减弱动态 ----
sysd = {}
sh('osascript', '-e', 'tell application "System Events" to tell appearance preferences to set dark mode to true'); time.sleep(2.5)
goto(win, '新任务'); sidd, _, _, md = snap(win, 'supp-sys-dark'); sysd['system_dark'] = {'snapshot': sidd, 'screenshot': shot(win, 'supp-sys-dark-home')}
cc.capture_state(win, '新任务', '系统深色', '深色', '常用', max_cards=6)
sh('osascript', '-e', 'tell application "System Events" to tell appearance preferences to set dark mode to false'); time.sleep(2)
for key, label in (('increaseContrast', '增强对比度'), ('reduceMotion', '减弱动态效果')):
    w = subprocess.run(['defaults', 'write', 'com.apple.universalaccess', key, '-bool', 'true'], capture_output=True, text=True)
    time.sleep(1.5); press('cmd+q', force=True); time.sleep(3); win = ensure_running(); goto(win, '新任务')
    sidx, _, _, mx = snap(win, f'supp-sys-{key}'); sysd[key] = {'defaults_write_ok': w.returncode == 0, 'err': w.stderr.strip()[:120], 'snapshot': sidx, 'screenshot': shot(win, f'supp-sys-{key}-home')}
    if key == 'increaseContrast': cc.capture_state(win, '新任务', label, '浅色', '常用', max_cards=6)
    subprocess.run(['defaults', 'write', 'com.apple.universalaccess', key, '-bool', 'false'], capture_output=True)
out['system'] = sysd; save_json('supp.json', out); log('supp done')
