import sys, time, json, re
sys.path.insert(0, '.')
from drive import *
import importlib; cc = importlib.import_module('cards-capture')
out = {}
win = ensure_running(); assert win
goto(win, '新任务'); activate()
# 1) 菜单栏
mb = ad('snapshot', '--window-id', win, '--surface', 'menubar', '--compact'); items = []
if mb.get('ok'):
    (SNAP / f"{mb['data']['snapshot_id']}.json").write_text(json.dumps(mb['data'], ensure_ascii=False))
    walk(mb['data']['tree'], lambda n, d: items.append((d, n.get('role'), n.get('name'), n.get('ref_id'))) if n.get('name') else None)
top = [n for d, r, n, ref in items if d == 1 or (r == 'menuitem' and d <= 2 and n in ('Sage', '文件', '编辑', '显示', '窗口', '帮助', 'Apple'))]
out['menubar'] = {'snapshot': mb.get('data', {}).get('snapshot_id'), 'top': sorted(set(top)), 'has': {k: any(n == k for _, _, n, _ in items) for k in ('进入全屏', 'Sage 帮助与诊断', '设置…', '新任务', '退出 Sage', 'Toggle Developer Tools', 'About Sage')}, 'count': len(items)}
log('menubar', out['menubar']['top'], out['menubar']['has'])
# 2) ⌃⌘F
sid0, _, _, _ = snap(win, 'p2-before-fs'); press('ctrl+cmd+f'); time.sleep(2.5)
lw = ad('list-windows'); b = next((w['bounds'] for w in lw.get('data', []) if w['id'] == win), None); scf = shot(win, 'p2-fullscreen')
press('ctrl+cmd+f'); time.sleep(2.5); lw2 = ad('list-windows'); b2 = next((w['bounds'] for w in lw2.get('data', []) if w['id'] == win), None)
out['fullscreen'] = {'before': sid0, 'bounds_fs': b, 'bounds_after_exit': b2, 'screenshot': scf}; log('fullscreen', b, '->', b2)
ad('resize-window', '--window-id', win, '--width', '1280', '--height', '840'); time.sleep(0.8)
# 3) 帮助菜单项 → 帮助与诊断
help_ref = next((ref for d, r, n, ref in items if n == 'Sage 帮助与诊断' and ref), None)
if help_ref:
    r = ad('click', help_ref); time.sleep(1.5); sidh, _, refsh, mh = snap(win, 'p2-help-pane'); sch = shot(win, 'p2-help-pane')
    txt = json.dumps(json.load(open(f'snapshots/{sidh}.full.json')), ensure_ascii=False)
    out['help_item'] = {'click_ok': r.get('ok'), 'err': (r.get('error') or {}).get('code'), 'snapshot': sidh, 'screenshot': sch, 'diagnostics_visible': '帮助与诊断' in txt or '诊断' in txt, 'headings': mh.get('headings')}
    log('help item', out['help_item']['click_ok'], out['help_item']['diagnostics_visible'], mh.get('headings'))
    _, _, rb, _ = snap(win, 'p2-help-back'); back = find_ref(rb, 'button', '返回应用'); click(back) if back else press('escape'); time.sleep(0.8)
else: out['help_item'] = {'status': '阻塞', 'note': '菜单项无 ref'}
# 4) composeNew 回归：新任务 → 工作区 → 工作区页发送 → 不应生成草案/应进会话或被拒
goto(win, '新任务'); sidw, _, refsw, mw = goto(win, '工作区'); tfw = find_ref(refsw, 'textfield', '任务输入')
drafts_before = sorted({n for (r, n) in refsw if n and '继续编辑草案' in n})
if tfw:
    ad('set-value', tfw, '回归验证：工作区页发送'); time.sleep(0.4); sw = find_ref(refsw, 'button', '发送任务'); click(sw) if sw else None; time.sleep(4)
sidw2, _, refsw2, mw2 = snap(win, 'p2-workspace-after-send'); scw = shot(win, 'p2-workspace-after-send')
drafts_after = sorted({n for (r, n) in refsw2 if n and '继续编辑草案' in n})
out['composeNew_regression'] = {'before': sidw, 'after': sidw2, 'screenshot': scw, 'drafts_before': len(drafts_before), 'drafts_after': len(drafts_after), 'headings_after': mw2.get('headings'), 'texts': mw2.get('empty_texts')}
log('composeNew regression', len(drafts_before), '->', len(drafts_after), mw2.get('headings'))
# 5) 真实回合：进行中 → 事项 → 会话页（标题含 任务脉络）→ 发送 → 等回复
sidp, _, refsp, mp = goto(win, '进行中'); row = next((ref for (r, n), ref in refsp.items() if r == 'button' and n and '审计用任务' in n), None)
if row: click(row); time.sleep(1.5)
sids, _, refss, ms = snap(win, 'p2-session'); 
if not any('任务脉络' in (n or '') for (r, n) in refss):
    ws = find_ref(refss, 'button', contains='未关联工作区'); click(ws) if ws else None; time.sleep(1.5); sids, _, refss, ms = snap(win, 'p2-session-2')
tfs = find_ref(refss, 'textfield', '任务输入'); out['session_reached'] = {'snapshot': sids, 'has_timeline': any('任务脉络' in (n or '') for (r, n) in refss), 'textfield': bool(tfs)}
if tfs:
    ad('set-value', tfs, '请用三句话归纳一家跨境电商过去三个月差评的常见原因，并给出一条改进建议。'); time.sleep(0.4); click(find_ref(refss, 'button', '发送任务')); t0 = time.time(); frames = []
    for i in range(50):
        time.sleep(3); sidx, _, refsx, mx = snap(win, f'p2-turn-{i}'); txt = json.dumps(json.load(open(f'snapshots/{sidx}.full.json')), ensure_ascii=False)
        new = sorted({n for (r, n) in refsx if n and (r, n) not in refss})[:8]
        hit = re.findall(r'[^"]{0,20}(?:差评|改进建议|回合完成|回合失败|已完成|生成中|思考|正在)[^"]{0,40}', txt)[:5]
        frames.append({'t': round(time.time() - t0), 'snapshot': sidx, 'new': new, 'hit': hit, 'screenshot': shot(win, f'p2-turn-{i:02d}') if i in (0, 1, 3, 6, 10, 20, 35) else ''})
        log('turn', i, frames[-1]['t'], new[:3], hit[:2])
        if any('回合完成' in h or '回合失败' in h or ('已完成' in h and '步' in h) for h in hit) and i >= 2: break
    scf = shot(win, 'p2-turn-final'); sidf, _, refsf, mf = snap(win, 'p2-turn-final'); txt = json.dumps(json.load(open(f'snapshots/{sidf}.full.json')), ensure_ascii=False)
    out['turn'] = {'frames': frames, 'final': sidf, 'screenshot': scf, 'failure': '回合失败' in txt, 'credential_error': '没有可用的凭证' in txt and txt.count('没有可用的凭证') > 2, 'reply_hit': re.findall(r'[^"]{0,10}(?:差评|改进建议)[^"]{0,80}', txt)[:4], 'controls': sorted({n for (r, n) in refsf if n})[:60]}
    cc.capture_state(win, '进行中', '真实回合', '浅色', '常用', max_cards=12)
save_json('verify-p2.json', out); log('verify-p2 done')
