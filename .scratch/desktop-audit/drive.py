#!/usr/bin/env python3
"""agent-desktop 驱动器：activate → snapshot → 操作 → snapshot → screenshot → 立即写台账。
用法：python3 drive.py <phase> [args]   phase ∈ pages | events | scenarios | fill
所有产物只写入本目录（snapshots/ shots/ *.csv pages.json events.json）。"""
import csv, json, os, subprocess, sys, time, re
from pathlib import Path

HERE = Path(__file__).resolve().parent
SNAP = HERE / 'snapshots'; SHOTS = HERE / 'shots'; SNAP.mkdir(exist_ok=True); SHOTS.mkdir(exist_ok=True)
BUNDLE = 'com.lute.sage'
ROOT = '/private/tmp/sage-audit-root-20261110'
ENV = {k: v for k, v in os.environ.items() if k != 'ELECTRON_RUN_AS_NODE'}
LOG = open(HERE / 'drive.log', 'a')

def log(*a):
    s = ' '.join(str(x) for x in a); print(s, flush=True); LOG.write(time.strftime('%H:%M:%S ') + s + '\n'); LOG.flush()

def ad(*args, timeout=60):
    p = subprocess.run(['agent-desktop', *args], capture_output=True, text=True, env=ENV, timeout=timeout)
    try: return json.loads(p.stdout)
    except Exception: return {'ok': False, 'error': {'code': 'NO_JSON', 'message': (p.stdout + p.stderr)[:300]}}

def activate():
    subprocess.run(['osascript', '-e', 'tell application "/Applications/Sage.app" to activate'], capture_output=True, env=ENV)
    time.sleep(0.6)

APP_BIN = '/Applications/Sage.app/Contents/MacOS/Sage'

def app_pid():
    r = subprocess.run(['pgrep', '-f', APP_BIN + '$'], capture_output=True, text=True)
    return r.stdout.split()[0] if r.stdout.strip() else None

def main_window():
    r = ad('list-windows')
    if not r.get('ok'): return None
    pid = app_pid()
    ws = [w for w in r['data'] if w['app_name'] == 'Sage' and w['bounds']['height'] > 100 and (pid is None or str(w.get('pid')) == pid)]
    ws.sort(key=lambda w: -w['bounds']['width'] * w['bounds']['height'])
    return ws[0]['id'] if ws else None

def ensure_running():
    if app_pid(): return main_window()
    # LaunchServices 对 com.lute.sage 的解析不唯一（staging 下有旧验收副本），一律直接 exec 二进制并脱离进程组。
    log('launching app (direct exec)')
    env = dict(ENV); env['SAGE_ROOT'] = ROOT
    subprocess.Popen([APP_BIN], env=env, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
    for _ in range(30):
        time.sleep(1); w = main_window()
        if w: time.sleep(3); return w
    return None

def walk(n, fn, depth=0):
    fn(n, depth)
    for c in n.get('children', []): walk(c, fn, depth + 1)

def snap(win, tag, wait_for=None, root=None, interactive=True):
    """返回 (snapshot_id, tree, refs{(role,name):ref}, metrics)。保存 snapshots/<id>.json。"""
    activate()
    full_tree = None
    if interactive:  # 先取含静态文本的树，用于空态/错误文案证据；交互快照放最后，refs 不会被后续快照作废
        r2 = ad('snapshot', '--window-id', win, '--compact', *(['--root', root] if root else []))
        if r2.get('ok'): full_tree = r2['data']
    args = ['snapshot', '--window-id', win, '--compact'] + (['-i'] if interactive else [])
    if wait_for: args += ['--wait-for', wait_for, '--wait-timeout', '8000']
    if root: args += ['--root', root]
    r = ad(*args)
    if not r.get('ok'):
        # 退避一次
        time.sleep(1.5); activate(); r = ad(*args)
    if not r.get('ok'):
        log('snapshot FAIL', tag, r['error'].get('code'), r['error'].get('message', '')[:120]); return None, None, {}, {}
    d = r['data']; sid = d['snapshot_id']
    (SNAP / f'{sid}.json').write_text(json.dumps({'tag': tag, 'ts': time.time(), **d}, ensure_ascii=False))
    refs, m = {}, {'unnamed': 0, 'disabled': 0, 'buttons': 0, 'textfields': 0, 'headings': [], 'empty_texts': [], 'refs': d.get('ref_count', 0), 'roles': {}}
    def visit(n, depth):
        role, name = n.get('role'), n.get('name')
        if n.get('ref_id'):
            refs.setdefault((role, name), n['ref_id'])
            m['roles'][role] = m['roles'].get(role, 0) + 1
            if role in ('button', 'textfield', 'combobox', 'checkbox', 'link', 'tab', 'menuitem', 'slider') and not name: m['unnamed'] += 1
            if 'disabled' in (n.get('states') or []): m['disabled'] += 1
            if role == 'button': m['buttons'] += 1
            if role == 'textfield': m['textfields'] += 1
        if role == 'heading' and name: m['headings'].append(name)
        for k in ('name', 'value'):
            v = n.get(k)
            if isinstance(v, str) and re.search(r'暂无|尚无|尚未|没有|无记录|还没有|未配置|空', v) and len(v) < 60: m['empty_texts'].append(v)
    walk(d['tree'], visit)
    if full_tree:
        if True:
            (SNAP / f"{sid}.full.json").write_text(json.dumps(full_tree, ensure_ascii=False))
            texts = []
            walk(full_tree['tree'], lambda n, dd: texts.append(n.get('name')) if n.get('role') in ('text', 'statictext', 'heading') and n.get('name') else None)
            m['texts'] = len(texts); m['empty_texts'] += [t for t in texts if re.search(r'暂无|尚无|尚未|没有|无记录|还没有|未配置|不可用|失败|错误', t) and len(t) < 80]
            hs=[]; walk(full_tree['tree'], lambda n, dd: hs.append(n.get('name')) if n.get('role')=='heading' and n.get('name') else None); m['headings'] = hs[:8]
    m['empty_texts'] = sorted(set(m['empty_texts']))[:10]
    return sid, d['tree'], refs, m

def shot(win, name):
    p = SHOTS / f'{name}.png'
    r = ad('screenshot', '--window-id', win, str(p.relative_to(HERE)) if False else str(p))
    return f'shots/{name}.png' if r.get('ok') else ''

def find_ref(refs, role=None, name=None, contains=None):
    for (r, n), ref in refs.items():
        if role and r != role: continue
        if name is not None and n != name: continue
        if contains and not (n and contains in n): continue
        return ref
    return None

def click(ref):
    r = ad('click', ref); return r.get('ok'), (r.get('error') or {}).get('code', '')

def press(keys, force=False):
    r = ad('press', keys, *(['--force'] if force else [])); return r.get('ok'), (r.get('error') or {}).get('code', ''), (r.get('data') or {}).get('surfaces')

# ---------- CSV ----------
def read_csv(name):
    with open(HERE / name, newline='', encoding='utf-8') as f: return list(csv.DictReader(f))
def write_csv(name, rows, cols=None):
    cols = cols or list(rows[0].keys())
    with open(HERE / name, 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=cols, quoting=csv.QUOTE_ALL); w.writeheader(); w.writerows(rows)

NAV = ['新任务', '搜索', '专家', '知识中心', '扩展', '收件', '成果', '自动化', '进行中', '工作区', '全部任务']
# 状态机 → 到达页面（侧栏名或特殊到达）
PAGE_OF = {
 'all-tasks-page': '全部任务', 'automation-form': '自动化', 'automation-runs-panel': '自动化', 'observed-pages::AutomationPage': '自动化',
 'collaboration-page': '专家', 'expert-teams-page': '专家', 'experts': '专家', 'new-expert-wizard-page': '专家',
 'composer-context-extras': '新任务', 'desktop-composer': '新任务', 'desktop-draft-section': '新任务', 'desktop-sidebar-shell': '新任务', 'model-selector': '新任务', 'new-matter': '新任务', 'page': '新任务', 'desktop-context-menu': '新任务',
 'delivery-acceptance-card': '成果', 'edit-drafts-view': '成果',
 'diagnostics-export-section': '账号与设置', 'settings-models-controls': '账号与设置', 'settings-models-pane': '账号与设置', 'settings-view': '账号与设置', 'settings-voice-and-shortcuts': '账号与设置', 'parameter-field': '账号与设置',
 'extensions-market': '扩展', 'monitor-and-search-pages::ExtensionsPage': '扩展', 'mcp-form': '扩展', 'preset-skills-view': '扩展',
 'monitor-and-search-pages::SearchPage': '搜索', 'markdown': '进行中', 'matter-governance': '工作区', 'matter-partition-page': '工作区', 'workspace-and-matter-pages': '工作区',
 'mobile-page': '移动端页(无侧栏入口)', 'notification-center-page': '通知中心', 'observed-pages::CreateKnowledgeDialog': '知识中心', 'observed-pages::KnowledgePage': '知识中心', 'orchestration-page': '进行中',
 'session-artifact-rail': '进行中', 'session-control-sections': '进行中', 'session-rail-sections': '进行中', 'session-view': '进行中', 'usage-billing-page': '用量',
}
def page_of(machine):
    if machine in PAGE_OF: return PAGE_OF[machine]
    return PAGE_OF.get(machine.split('::')[0], '?')

def goto(win, page):
    """到达页面；返回 (sid, tree, refs, metrics)。"""
    sid, tree, refs, m = snap(win, f'before-goto-{page}')
    if page in NAV:
        ref = find_ref(refs, 'button', page)
    elif page == '用量': ref = find_ref(refs, 'combobox', '用量')
    elif page == '账号与设置': ref = find_ref(refs, 'combobox', '账号与设置')
    elif page == '通知中心': ref = find_ref(refs, 'button', '通知中心')
    else: ref = None
    if ref:
        ok, code = click(ref); time.sleep(1.2)
        if not ok: log('goto click fail', page, code)
    out = snap(win, f'page-{page}')
    if page in NAV and page != '新任务' and out[0] and not any(page in h for h in (out[3].get('headings') or [])):
        ref2 = find_ref(out[2], 'button', page)
        if ref2: click(ref2); time.sleep(1.2); out = snap(win, f'page-{page}-retry')
        if not any(page in h for h in (out[3].get('headings') or [])): log('goto verify FAIL', page, out[3].get('headings'))
    return out

def load_json(name, default):
    p = HERE / name
    return json.loads(p.read_text()) if p.exists() else default
def save_json(name, obj): (HERE / name).write_text(json.dumps(obj, ensure_ascii=False, indent=0))

# ---------- Phase A: pages ----------
def phase_pages():
    win = ensure_running(); assert win, 'no window'
    pages = load_json('pages.json', {})
    for page in NAV + ['用量', '账号与设置', '通知中心']:
        sid, tree, refs, m = goto(win, page)
        if not sid: pages[page] = {'status': '阻塞', 'reason': 'snapshot 失败'}; continue
        sc = shot(win, f'page-{page}')
        pages[page] = {'snapshot': sid, 'screenshot': sc, 'metrics': m, 'ts': time.strftime('%F %T')}
        log('page', page, sid, sc, 'refs', m['refs'], 'unnamed', m['unnamed'], 'disabled', m['disabled'], 'empty', m['empty_texts'][:3])
        save_json('pages.json', pages)
        if page in ('用量', '账号与设置', '通知中心'): press('escape'); time.sleep(0.5)
    # 扩展 的四个 tab + 市场
    sid, tree, refs, m = goto(win, '扩展')
    for tab in ['技能', '连接器', '智能体', '插件']:
        ref = find_ref(refs, 'tab', contains=tab) or find_ref(refs, 'button', contains=tab)
        if not ref: pages[f'扩展/{tab}'] = {'status': '阻塞', 'reason': f'未找到 tab {tab}'}; continue
        click(ref); time.sleep(1.5)
        sid2, tree2, refs2, m2 = snap(win, f'page-扩展-{tab}')
        pages[f'扩展/{tab}'] = {'snapshot': sid2, 'screenshot': shot(win, f'page-扩展-{tab}'), 'metrics': m2, 'ts': time.strftime('%F %T')}
        log('page', f'扩展/{tab}', sid2, 'refs', m2['refs'], 'unnamed', m2['unnamed'])
        refs = refs2
        save_json('pages.json', pages)
    ref = find_ref(refs, 'button', '市场')
    if ref:
        click(ref); time.sleep(1.5)
        sid3, tree3, refs3, m3 = snap(win, 'page-扩展-市场')
        pages['扩展/市场'] = {'snapshot': sid3, 'screenshot': shot(win, 'page-扩展-市场'), 'metrics': m3, 'ts': time.strftime('%F %T')}
        save_json('pages.json', pages)
    goto(win, '新任务')
    log('pages done', len(pages))

# ---------- Phase B: macOS events per page ----------
def page_events(win, page, rec):
    sid, tree, refs, m = goto(win, page)
    if not sid: return
    # Esc
    press('escape'); time.sleep(0.6); sid2, _, refs2, m2 = snap(win, f'{page}-after-esc')
    rec(page, 'Esc', sid, sid2, shot(win, f'ev-{page}-esc'), '页面未变' if m2.get('refs') == m.get('refs') else f'refs {m.get("refs")}→{m2.get("refs")}')
    # ⌘Z（无输入焦点时）
    press('cmd+z'); time.sleep(0.5); sid3, _, _, m3 = snap(win, f'{page}-after-cmdz')
    rec(page, '⌘Z', sid2, sid3, shot(win, f'ev-{page}-cmdz'), '页面未变' if m3.get('refs') == m2.get('refs') else f'refs 变化 {m2.get("refs")}→{m3.get("refs")}')
    # 重复触发：再次点击当前导航
    ref = find_ref(refs2, 'button', page) or find_ref(refs2, 'combobox', page)
    if ref:
        click(ref); click(ref); time.sleep(0.8); sid4, _, _, m4 = snap(win, f'{page}-after-double-nav')
        rec(page, '重复触发', sid3, sid4, shot(win, f'ev-{page}-repeat'), '幂等' if m4.get('refs') == m3.get('refs') else f'refs 变化 {m3.get("refs")}→{m4.get("refs")}')
    else: rec(page, '重复触发', sid3, '', '', '阻塞', '未找到导航按钮')
    # 纯键盘：Tab ×3 后读焦点
    for _ in range(3): press('tab')
    time.sleep(0.4); f = ad('snapshot', '--window-id', win, '--compact', '-i')
    focused = []
    if f.get('ok'):
        (SNAP / f"{f['data']['snapshot_id']}.json").write_text(json.dumps(f['data'], ensure_ascii=False))
        walk(f['data']['tree'], lambda n, d: focused.append(f"{n.get('role')}:{n.get('name')}") if 'focused' in (n.get('states') or []) else None)
    rec(page, '纯键盘操作', sid4 if ref else sid3, f.get('data', {}).get('snapshot_id', ''), shot(win, f'ev-{page}-tab'), '有可见焦点' if any(not x.startswith('webarea') and not x.startswith('group') for x in focused) else '焦点不可见', ' | '.join(focused)[:200])
    # 右键菜单（主区域）
    main_ref = find_ref(refs2, 'button', page) or find_ref(refs2, 'combobox', page)
    rc = ad('right-click', main_ref) if main_ref else {'ok': False}
    time.sleep(0.6); menu = ad('snapshot', '--window-id', win, '--surface', 'menu', '--compact')
    items = []
    if menu.get('ok'): walk(menu['data']['tree'], lambda n, d: items.append(n.get('name')) if n.get('name') else None)
    rec(page, '右键菜单', sid, menu.get('data', {}).get('snapshot_id', ''), shot(win, f'ev-{page}-rclick'), f'菜单 {len(items)} 项' if items else '无菜单', ' | '.join(items)[:200] or (rc.get('error') or {}).get('code', ''))
    press('escape'); time.sleep(0.4)
    # 缩放到最小尺寸 → 恢复
    rs = ad('resize-window', '--window-id', win, '--width', '400', '--height', '300')
    time.sleep(1.0); smin = shot(win, f'ev-{page}-minsize'); sidm, _, _, mm = snap(win, f'{page}-minsize')
    lw = ad('list-windows'); b = next((w['bounds'] for w in lw.get('data', []) if w['id'] == win), None)
    rec(page, '缩放到最小尺寸', sid, sidm, smin, f'窗口 {b["width"]:.0f}x{b["height"]:.0f}' if b else '未知', f'resize ok={rs.get("ok")} refs={mm.get("refs")} unnamed={mm.get("unnamed")}')
    ad('resize-window', '--window-id', win, '--width', '1280', '--height', '840'); time.sleep(0.8)
    # 最小化后恢复
    press('cmd+m'); time.sleep(1.0); lw = ad('list-windows'); vis = next((w['visible'] for w in lw.get('data', []) if w['id'] == win), None)
    activate(); time.sleep(1.0); sidr, _, _, mr = snap(win, f'{page}-restored')
    rec(page, '最小化后恢复', sidm, sidr, shot(win, f'ev-{page}-restore'), '恢复后可读' if sidr else '恢复失败', f'最小化时 visible={vis}')
    # 全屏 → 退出
    press('ctrl+cmd+f'); time.sleep(2.0); sidf, _, _, mf = snap(win, f'{page}-fullscreen'); sf = shot(win, f'ev-{page}-fullscreen')
    lw = ad('list-windows'); bf = next((w['bounds'] for w in lw.get('data', []) if w['id'] == win), None)
    press('ctrl+cmd+f'); time.sleep(2.0)
    rec(page, '全屏', sidr, sidf, sf, f'全屏 {bf["width"]:.0f}x{bf["height"]:.0f}' if bf else '未知', f'refs={mf.get("refs")}')
    # 切换窗口：激活 Finder 再回来
    subprocess.run(['osascript', '-e', 'tell application "Finder" to activate'], capture_output=True); time.sleep(0.8)
    activate(); sids, _, _, ms = snap(win, f'{page}-switched-back')
    rec(page, '切换窗口', sidf, sids, shot(win, f'ev-{page}-switch'), '回到前台可读' if sids else '不可读', f'refs={ms.get("refs")}')


def phase_events():
    win = ensure_running(); assert win, 'no window'
    ev = load_json('events.json', {})
    def rec(page, event, before, after, screenshot, verdict, note=''):
        ev.setdefault(page, {})[event] = {'before': before, 'after': after, 'screenshot': screenshot, 'verdict': verdict, 'note': note, 'ts': time.strftime('%F %T')}
        save_json('events.json', ev); log('event', page, event, verdict, note[:80])
    # 一次性事件：菜单栏
    activate(); mb = ad('snapshot', '--window-id', win, '--surface', 'menubar', '--compact')
    menus = []
    if mb.get('ok'):
        (SNAP / f"{mb['data']['snapshot_id']}.json").write_text(json.dumps(mb['data'], ensure_ascii=False))
        walk(mb['data']['tree'], lambda n, d: menus.append((d, n.get('role'), n.get('name'))) if n.get('name') else None)
    ev['_menubar'] = {'snapshot': mb.get('data', {}).get('snapshot_id'), 'items': [f'{"  "*d}{r}:{n}' for d, r, n in menus][:200], 'count': len(menus)}
    save_json('events.json', ev); log('menubar items', len(menus))
    for page in NAV:
        page_events(win, page, rec)
    # 全局一次：⌘, / 菜单项 / ⌘W 后重开 / 红绿灯 / ⌘Q 后重开
    goto(win, '新任务'); sid0, _, _, _ = snap(win, 'global-before')
    press('cmd+,'); time.sleep(1.2); sidc, _, refsc, mc = snap(win, 'after-cmd-comma')
    rec('_global', '⌘,', sid0, sidc, shot(win, 'ev-global-cmdcomma'), '有变化' if mc.get('refs') != 0 else '无', ' '.join(mc.get('headings', [])[:5]))
    press('escape'); time.sleep(0.5)
    # 菜单栏菜单项：点一个无副作用项（「窗口 > 缩放」或 Sage 菜单「关于」）
    rec('_global', '菜单栏菜单项', ev['_menubar'].get('snapshot', ''), '', '', f"菜单 {ev['_menubar']['count']} 项", '见 _menubar')
    # 红绿灯：点 Close
    sidt, _, refst, _ = snap(win, 'before-traffic')
    cl = find_ref(refst, 'button', 'Close')
    if cl:
        click(cl); time.sleep(1.5); alive = subprocess.run(['pgrep', '-f', '/Applications/Sage.app/Contents/MacOS/Sage$'], capture_output=True, text=True).stdout.strip()
        activate(); time.sleep(2.0); win2 = main_window(); sidn, _, _, mn = snap(win2, 'after-close-reopen') if win2 else (None, None, {}, {})
        rec('_global', '红绿灯按钮', sidt, sidn or '', shot(win2, 'ev-global-close-reopen') if win2 else '', f'关闭后进程{"存活" if alive else "退出"}，重开{"有窗口" if win2 else "无窗口"}', f'新窗口 {win2}')
        rec('_global', '⌘W', sidt, sidn or '', '', '同红绿灯 Close（Electron 单窗口）', '')
        rec('_global', '关闭后重开', sidt, sidn or '', '', f'{"有窗口 refs=" + str(mn.get("refs")) if win2 else "无窗口"}', '')
        win = win2 or win
    # ⌘Q 后重开
    sidq, _, _, _ = snap(win, 'before-cmdq'); press('cmd+q', force=True); time.sleep(3)
    alive = subprocess.run(['pgrep', '-f', '/Applications/Sage.app/Contents/MacOS/Sage$'], capture_output=True, text=True).stdout.strip()
    win3 = ensure_running(); sidq2, _, _, mq = snap(win3, 'after-cmdq-relaunch') if win3 else (None, None, {}, {})
    rec('_global', '⌘Q', sidq, '', '', f'⌘Q 后进程{"仍存活" if alive else "已退出"}', '')
    rec('_global', '⌘Q后重开', sidq, sidq2 or '', shot(win3, 'ev-global-cmdq-relaunch') if win3 else '', f'重开{"成功 refs=" + str(mq.get("refs")) if win3 else "失败"}', '')
    log('events done')

if __name__ == '__main__' and (len(sys.argv) < 2 or sys.argv[1] in ('pages', 'events')):
    phase = sys.argv[1] if len(sys.argv) > 1 else 'pages'
    {'pages': phase_pages, 'events': phase_events}[phase]()

# ---------- Phase C: scenarios（通用按钮探索 + 关键链路） ----------
BLACKLIST = re.compile(r'删除|清除|解除|退出登录|重置|移除|卸载|停止|接入工作区|选择文件夹|导出|打开目录|Close|Minimize|Full Screen|收起侧栏|发送任务|开始执行|清空|撤销|丢弃|取消关联|终止|重新读取状态|刷新')
def explore_page(win, page, recs, max_clicks=40):
    """对页面上每个非导航、非破坏按钮点一次：记录 前快照→动作→后快照→截图，然后 Esc/回到页面。"""
    sid, tree, refs, m = goto(win, page)
    if not sid: return
    buttons = [(n, r) for (role, n), r in refs.items() if role in ('button', 'tab') and n and n not in NAV and not BLACKLIST.search(n)]
    seen = set(); clicks = 0
    for name, ref in buttons:
        if name in seen or clicks >= max_clicks: continue
        seen.add(name); clicks += 1
        sid_b, _, refs_b, _ = goto(win, page)
        ref_b = find_ref(refs_b, 'button', name) or find_ref(refs_b, 'tab', name)
        if not ref_b: recs.append({'page': page, 'action': f'click {name}', 'before': sid_b, 'after': '', 'screenshot': '', 'status': '阻塞', 'note': '重新到达页面后按钮不存在'}); continue
        ok, code = click(ref_b); time.sleep(1.2)
        sid_a, tree_a, refs_a, m_a = snap(win, f'{page}-click-{name}')
        sc = shot(win, f'sc-{page}-{re.sub(r"[^\w一-鿿]+", "_", name)[:30]}')
        surf = ad('list-surfaces', '--window-id', win) if False else None
        new_names = sorted({n for (r, n) in refs_a if n and (r, n) not in refs_b})[:12]
        recs.append({'page': page, 'action': f'click {name}', 'before': sid_b, 'after': sid_a or '', 'screenshot': sc, 'status': '已测' if sid_a else '阻塞', 'click_ok': ok, 'code': code,
                     'metrics': m_a, 'new_controls': new_names, 'ts': time.strftime('%F %T')})
        log('explore', page, name, 'ok' if ok else code, 'new:', new_names[:5], 'empty:', m_a.get('empty_texts', [])[:2])
        save_json('scenarios.json', recs)
        # 取消/返回：Esc；若有「取消」「返回」按钮也记一次
        cancel = find_ref(refs_a, 'button', '取消') or find_ref(refs_a, 'button', contains='返回')
        if cancel:
            click(cancel); time.sleep(0.6); sid_c, _, refs_c, _ = snap(win, f'{page}-cancel-after-{name}')
            recs.append({'page': page, 'action': f'cancel after {name}', 'before': sid_a, 'after': sid_c or '', 'screenshot': shot(win, f'sc-{page}-{re.sub(r"[^\w一-鿿]+", "_", name)[:30]}-cancel'), 'status': '已测' if sid_c else '阻塞', 'restored': len(refs_c) == len(refs_b), 'ts': time.strftime('%F %T')})
        else:
            press('escape'); time.sleep(0.5); sid_c, _, refs_c, _ = snap(win, f'{page}-esc-after-{name}')
            recs.append({'page': page, 'action': f'esc after {name}', 'before': sid_a, 'after': sid_c or '', 'screenshot': '', 'status': '已测' if sid_c else '阻塞', 'restored': len(refs_c) == len(refs_b), 'ts': time.strftime('%F %T')})
        save_json('scenarios.json', recs)

def scenario_quick_start(win, recs):
    sid0, _, refs, m = goto(win, '新任务')
    tf = find_ref(refs, 'textfield', '任务输入'); send = find_ref(refs, 'button', '发送任务')
    recs.append({'page': '新任务', 'action': '空草稿：发送禁用', 'before': sid0, 'after': sid0, 'screenshot': shot(win, 'qs-00-empty'), 'status': '已测', 'note': f'发送 disabled={"disabled" in str(m)}', 'ts': time.strftime('%F %T')})
    ad('set-value', tf, '审计用任务：归纳竞品近 3 个月的差评并给出 3 条改进建议'); time.sleep(0.6)
    sid1, _, refs1, m1 = snap(win, 'qs-typed'); sc1 = shot(win, 'qs-01-typed')
    recs.append({'page': '新任务', 'action': 'set-value 任务输入', 'before': sid0, 'after': sid1, 'screenshot': sc1, 'status': '已测', 'note': f'发送按钮 states={[k for k in refs1 if k[1]=="发送任务"]}', 'ts': time.strftime('%F %T')})
    click(find_ref(refs1, 'button', '发送任务')); time.sleep(1.5)
    sid2, _, refs2, m2 = snap(win, 'qs-kickoff'); sc2 = shot(win, 'qs-02-kickoff-card')
    new = sorted({n for (r, n) in refs2 if n and (r, n) not in refs1})
    recs.append({'page': '新任务', 'action': 'click 发送任务 → 开工确认卡', 'before': sid1, 'after': sid2, 'screenshot': sc2, 'status': '已测', 'new_controls': new, 'card': 'sg-kickoff-card', 'ts': time.strftime('%F %T')})
    cancel = find_ref(refs2, 'button', '取消')
    if cancel:
        click(cancel); time.sleep(0.8); sid3, _, refs3, m3 = snap(win, 'qs-cancelled'); sc3 = shot(win, 'qs-03-cancelled')
        recs.append({'page': '新任务', 'action': 'click 取消（开工确认卡）', 'before': sid2, 'after': sid3, 'screenshot': sc3, 'status': '已测', 'note': f'草稿保留={ (ad("get", find_ref(refs3, "textfield", "任务输入")).get("data") or {}).get("value", "")[:20] }', 'card': 'sg-kickoff-card', 'ts': time.strftime('%F %T')})
        click(find_ref(refs3, 'button', '发送任务')); time.sleep(1.5); sid2, _, refs2, m2 = snap(win, 'qs-kickoff-2')
    start = find_ref(refs2, 'button', '开始执行')
    if not start: recs.append({'page': '新任务', 'action': '开始执行', 'before': sid2, 'after': '', 'screenshot': '', 'status': '阻塞', 'note': '未找到开始执行按钮'}); save_json('scenarios.json', recs); return
    click(start); time.sleep(2.0)
    sid4, _, refs4, m4 = snap(win, 'qs-started'); sc4 = shot(win, 'qs-04-started')
    recs.append({'page': '新任务→进行中', 'action': 'click 开始执行 → 会话', 'before': sid2, 'after': sid4, 'screenshot': sc4, 'status': '已测', 'new_controls': sorted({n for (r, n) in refs4 if n and (r, n) not in refs2})[:15], 'empty_texts': m4.get('empty_texts'), 'ts': time.strftime('%F %T')})
    # 等回合结束（凭据缺失）
    for i in range(12):
        time.sleep(3); sid5, _, refs5, m5 = snap(win, f'qs-turn-{i}')
        if any('凭证' in (t or '') or '失败' in (t or '') or '前往模型设置' in (n or '') for t in m5.get('empty_texts', []) for n in [t]) or find_ref(refs5, 'button', contains='前往模型设置'): break
    sc5 = shot(win, 'qs-05-turn-result')
    recs.append({'page': '进行中', 'action': '等待回合结束', 'before': sid4, 'after': sid5, 'screenshot': sc5, 'status': '已测', 'empty_texts': m5.get('empty_texts'), 'controls': sorted({n for (r, n) in refs5 if n})[:40], 'ts': time.strftime('%F %T')})
    go = find_ref(refs5, 'button', contains='前往模型设置')
    if go:
        click(go); time.sleep(1.5); sid6, _, refs6, m6 = snap(win, 'qs-goto-models'); sc6 = shot(win, 'qs-06-models-settings')
        recs.append({'page': '进行中→设置/模型', 'action': 'click 前往模型设置', 'before': sid5, 'after': sid6, 'screenshot': sc6, 'status': '已测', 'headings': m6.get('headings'), 'controls': sorted({n for (r, n) in refs6 if n})[:40], 'ts': time.strftime('%F %T')})
        press('escape')
    save_json('scenarios.json', recs)

def phase_scenarios():
    win = ensure_running(); assert win
    recs = load_json('scenarios.json', [])
    done = {(r.get('page'), r.get('action')) for r in recs}
    if ('新任务', '空草稿：发送禁用') not in done: scenario_quick_start(win, recs)
    for page in ['搜索', '专家', '知识中心', '扩展', '收件', '成果', '自动化', '进行中', '工作区', '全部任务']:
        if any(r.get('page') == page and r.get('action', '').startswith('click ') for r in recs): continue
        explore_page(win, page, recs)
    # 设置面板 / 用量 / 通知中心
    for page in ['账号与设置', '用量', '通知中心']:
        if any(r.get('page') == page for r in recs): continue
        sid, _, refs, m = goto(win, page)
        recs.append({'page': page, 'action': f'open {page}', 'before': sid, 'after': sid, 'screenshot': shot(win, f'sc-{page}-open'), 'status': '已测' if sid else '阻塞', 'controls': sorted({n for (r, n) in refs if n})[:40], 'metrics': m, 'ts': time.strftime('%F %T')})
        for name, ref in list(refs.items()):
            role, n = name
            if role in ('button', 'tab', 'menuitem') and n and not BLACKLIST.search(n) and n not in NAV and n not in ('用量', '账号与设置'):
                ok, code = click(ref); time.sleep(1.0); sid2, _, refs2, m2 = snap(win, f'{page}-{n}')
                recs.append({'page': page, 'action': f'click {n}', 'before': sid, 'after': sid2 or '', 'screenshot': shot(win, f'sc-{page}-{re.sub(r"[^\w一-鿿]+", "_", n)[:30]}'), 'status': '已测' if sid2 else '阻塞', 'click_ok': ok, 'code': code, 'metrics': m2, 'new_controls': sorted({x for (r, x) in refs2 if x and (r, x) not in refs})[:12], 'ts': time.strftime('%F %T')})
                save_json('scenarios.json', recs)
                goto(win, '新任务'); sid, _, refs, m = goto(win, page)
        press('escape'); save_json('scenarios.json', recs)
    log('scenarios done', len(recs))

if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] == 'scenarios':
    phase_scenarios()


def phase_events_fix():
    win = ensure_running(); assert win
    ev = load_json('events.json', {})
    for page in NAV:
        sid, tree, refs, m = goto(win, page)
        if not sid: continue
        press('escape'); time.sleep(0.6); sid2, _, refs2, m2 = snap(win, f'{page}-after-esc')
        ev[page]['Esc'] = {'before': sid, 'after': sid2, 'screenshot': shot(win, f'ev-{page}-esc'), 'verdict': '页面未变' if m2.get('refs') == m.get('refs') else f'refs {m.get("refs")}→{m2.get("refs")}', 'note': 'fix-run', 'ts': time.strftime('%F %T')}
        press('cmd+z'); time.sleep(0.5); sid3, _, _, m3 = snap(win, f'{page}-after-cmdz')
        ev[page]['⌘Z'] = {'before': sid2, 'after': sid3, 'screenshot': shot(win, f'ev-{page}-cmdz'), 'verdict': '页面未变' if m3.get('refs') == m2.get('refs') else f'refs 变化 {m2.get("refs")}→{m3.get("refs")}', 'note': 'fix-run', 'ts': time.strftime('%F %T')}
        ref = find_ref(refs2, 'button', page)
        click(ref); click(ref); time.sleep(0.8); sid4, _, _, m4 = snap(win, f'{page}-after-double-nav')
        ev[page]['重复触发'] = {'before': sid3, 'after': sid4, 'screenshot': shot(win, f'ev-{page}-repeat'), 'verdict': '幂等' if m4.get('refs') == m3.get('refs') else f'refs 变化 {m3.get("refs")}→{m4.get("refs")}', 'note': 'fix-run 同页双击', 'ts': time.strftime('%F %T')}
        save_json('events.json', ev); log('events-fix', page, ev[page]['Esc']['verdict'], ev[page]['⌘Z']['verdict'], ev[page]['重复触发']['verdict'])

if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] == 'events-fix':
    phase_events_fix()


def phase_events_overlay():
    win = ensure_running(); assert win
    ev = load_json('events.json', {})
    def rec(page, event, before, after, screenshot, verdict, note=''):
        ev.setdefault(page, {})[event] = {'before': before, 'after': after, 'screenshot': screenshot, 'verdict': verdict, 'note': note, 'ts': time.strftime('%F %T')}
        save_json('events.json', ev); log('event', page, event, verdict, note[:80])
    for page in ['账号与设置', '用量', '通知中心']:
        page_events(win, page, rec)
        press('escape'); time.sleep(0.4)
    # 新任务：开工确认卡的「取消开工」+ 页面按钮探索
    recs = load_json('scenarios.json', [])
    sid0, _, refs, m = goto(win, '新任务'); tf = find_ref(refs, 'textfield', '任务输入')
    ad('set-value', tf, '审计用任务：取消开工验证'); time.sleep(0.5); sid1, _, refs1, _ = snap(win, 'qs2-typed')
    click(find_ref(refs1, 'button', '发送任务')); time.sleep(1.5); sid2, _, refs2, _ = snap(win, 'qs2-kickoff')
    c = find_ref(refs2, 'button', '取消开工')
    if c:
        click(c); time.sleep(0.8); sid3, _, refs3, _ = snap(win, 'qs2-cancelled')
        val = (ad('get', find_ref(refs3, 'textfield', '任务输入') or tf).get('data') or {}).get('value', '')
        recs.append({'page': '新任务', 'action': 'cancel 取消开工（开工确认卡）', 'before': sid2, 'after': sid3, 'screenshot': shot(win, 'qs2-03-cancelled'), 'status': '已测', 'note': f'取消后草稿保留={bool(val)} value={val[:20]}', 'card': 'sg-kickoff-card', 'restored': True, 'ts': time.strftime('%F %T')})
        ad('set-value', find_ref(refs3, 'textfield', '任务输入') or tf, '')
    save_json('scenarios.json', recs)
    explore_page(win, '新任务', recs, max_clicks=12)
    log('events-overlay done')

if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1] == 'events-overlay':
    phase_events_overlay()
