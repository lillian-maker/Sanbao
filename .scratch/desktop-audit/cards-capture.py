#!/usr/bin/env python3
"""卡片截图采集：到达各卡片所在状态 → 含 bounds 的全量快照 → 找卡片容器 → 从窗口截图裁剪到 shots/cards/。
每张裁剪记入 cards-captured.json：{file, page, state, anchor, bounds, snapshot, appearance, size, texts}。"""
import json, re, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from drive import ad, activate, ensure_running, goto, snap, shot, find_ref, click, press, load_json, save_json, log, SNAP, SHOTS, walk, main_window
import png

CARDS = SHOTS / 'cards'; CARDS.mkdir(exist_ok=True)
SIZES = {'常用': (1280, 840), '最小': (880, 600)}
SIZES_H = 840

def win_origin(win):
    lw = ad('list-windows'); b = next((w['bounds'] for w in lw.get('data', []) if w['id'] == win), None)
    return (b['x'], b['y']) if b else (0, 0)

def bounded_snapshot(win, tag):
    activate(); r = ad('snapshot', '--window-id', win, '--compact', '--include-bounds')
    if not r.get('ok'): log('bounded snapshot fail', tag, r['error'].get('code')); return None, None
    d = r['data']; (SNAP / f"{d['snapshot_id']}.bounds.json").write_text(json.dumps({'tag': tag, **d}, ensure_ascii=False))
    return d['snapshot_id'], d['tree']

def texts_of(n):
    out = []
    walk(n, lambda x, d: out.append(x['name']) if isinstance(x.get('name'), str) and x.get('role') not in ('group', 'webarea', 'window') else None)
    return out

def candidates(tree, winw):
    """卡片容器候选：有 bounds 的 group/article/listitem/button/region，宽 200–900、高 56–620（逻辑 px），且含 ≥1 文本。去掉包含其他候选的大容器（取最内层满足尺寸的）。"""
    cands = []
    def visit(n, depth):
        b = n.get('bounds')
        if not b or n.get('role') not in ('group', 'article', 'listitem', 'button', 'region', 'figure', 'form', 'dialog'): return
        w, h = b.get('width', 0), b.get('height', 0)
        if n.get('role') == 'main' or n.get('name') in ('Sage 桌面', '桌面侧栏'): return
        if 200 <= w <= min(1100, winw * 0.9) and 56 <= h <= min(620, SIZES_H * 0.6):
            t = texts_of(n)
            if t: cands.append({'node': n, 'bounds': b, 'texts': t, 'depth': depth})
    walk(tree, visit)
    def contains(a, b):
        A, B = a['bounds'], b['bounds']
        return A['x'] <= B['x'] and A['y'] <= B['y'] and A['x'] + A['width'] >= B['x'] + B['width'] and A['y'] + A['height'] >= B['y'] + B['height'] and (A['width'] * A['height'] > B['width'] * B['height'])
    inner = [c for c in cands if not any(contains(c, o) for o in cands if o is not c and o['bounds']['height'] >= 56)]
    # 去重：同 bounds
    seen, out = set(), []
    for c in inner:
        k = (round(c['bounds']['x']), round(c['bounds']['y']), round(c['bounds']['width']), round(c['bounds']['height']))
        if k in seen: continue
        seen.add(k); out.append(c)
    return out

def capture_state(win, page, state, appearance, size, max_cards=14):
    global SIZES_H; SIZES_H = SIZES[size][1]
    rec = load_json('cards-captured.json', [])
    sid, tree = bounded_snapshot(win, f'{page}-{state}')
    if not sid: return
    full = shot(win, f'cards-src-{page}-{state}-{appearance}-{size}')
    if not full: return
    img = png.read(str(Path(__file__).parent / full)); ox, oy = win_origin(win)
    scale = img.shape[1] / SIZES[size][0] if SIZES[size][0] else 2.0
    n = 0
    for c in candidates(tree, SIZES[size][0]):
        if n >= max_cards: break
        b = c['bounds']; x, y = (b['x'] - ox) * scale, (b['y'] - oy) * scale
        crop = png.crop(img, x - 4 * scale, y - 4 * scale, (b['width'] + 8) * scale, (b['height'] + 8) * scale)
        if crop.size == 0: continue
        n += 1
        anchor = re.sub(r'[^\w一-鿿]+', '_', c['texts'][0])[:24]
        fn = f"cards/{re.sub(r'[^\w一-鿿]+', '_', page)}-{re.sub(r'[^\w一-鿿]+', '_', state)}-{appearance}-{size}-{n:02d}-{anchor}.png"
        png.write(str(SHOTS / fn), crop)
        ratio, fg, bg = png.text_contrast(crop)
        rec.append({'file': f'shots/{fn}', 'page': page, 'state': state, 'appearance': appearance, 'size': size, 'snapshot': sid, 'source_shot': full, 'bounds': b, 'texts': c['texts'][:12], 'role': c['node'].get('role'), 'contrast': ratio, 'fg': fg, 'bg': bg, 'ts': time.strftime('%F %T')})
    save_json('cards-captured.json', rec); log('cards', page, state, appearance, size, 'crops', n, 'snapshot', sid)

def set_appearance(win, mode):
    """通过应用内设置切换外观；返回是否成功。mode ∈ 浅色/深色。"""
    press('escape'); goto(win, '新任务')
    sid, _, refs, m = goto(win, '账号与设置')
    tab = find_ref(refs, 'tab', contains='外观') or find_ref(refs, 'button', contains='外观') or find_ref(refs, 'menuitem', contains='外观')
    if not tab:
        press('escape'); time.sleep(0.5); sid, _, refs, m = goto(win, '账号与设置')
        tab = find_ref(refs, 'menuitem', contains='外观') or find_ref(refs, 'button', contains='外观')
    if tab: click(tab); time.sleep(0.8); sid, _, refs, m = snap(win, 'appearance-pane')
    cb = find_ref(refs, 'combobox', '明暗模式')
    if not cb: log('appearance control not found for', mode, [n for (r, n) in refs if n][:30]); press('escape'); return False
    value = {'深色': 'dark', '浅色': 'light', '系统': 'system'}[mode]
    ad('click', cb, '--headed'); time.sleep(0.8)
    menu = ad('snapshot', '--window-id', win, '--surface', 'menu', '--compact'); items = []
    if menu.get('ok'): walk(menu['data']['tree'], lambda n, d: items.append((n.get('name'), n.get('ref_id'))) if n.get('ref_id') else None)
    target = next((ref for name, ref in items if name == value), None)
    if target: ad('click', target); time.sleep(1.0)
    else: press('escape')
    got = (ad('get', cb, '--property', 'value').get('data') or {}).get('value')
    log('appearance set', mode, 'menu items', [n for n, _ in items], 'value=', got)
    press('escape'); time.sleep(0.5); return got == value

def reach(win, page, state):
    """到达 (page,state)。state 为按钮名链（用 › 分隔），'默认' 表示直达页面。返回 True/False。"""
    sid, _, refs, m = goto(win, page)
    if state == '默认': return bool(sid)
    for step in state.split('›'):
        step = step.strip()
        if step.startswith('set-value:'):
            tf = find_ref(refs, 'textfield', '任务输入'); ad('set-value', tf, step.split(':', 1)[1]); time.sleep(0.5)
        else:
            ref = find_ref(refs, 'button', step) or find_ref(refs, 'tab', step) or find_ref(refs, 'radiobutton', step) or find_ref(refs, 'button', contains=step) or find_ref(refs, 'combobox', step)
            if not ref: log('reach: no control', page, step, [n for (r, n) in refs if n][:25]); return False
            click(ref); time.sleep(1.2)
        sid, _, refs, m = snap(win, f'reach-{page}-{step[:12]}')
    return bool(sid)

PLAN = [  # (page, state 链)
    ('新任务', '默认'), ('新任务', 'set-value:审计用任务：归纳竞品近 3 个月的差评 › 发送任务'),
    ('收件', '默认'), ('成果', '默认'), ('进行中', '默认'), ('全部任务', '默认'), ('自动化', '默认'), ('知识中心', '默认'), ('搜索', '默认'),
    ('专家', '默认'), ('专家', '专家团队'), ('专家', '专家协作网络'), ('专家', '新建专家'),
    ('扩展', '默认'), ('扩展', '技能'), ('扩展', '连接器'), ('扩展', '智能体'), ('扩展', '市场'),
    ('工作区', '默认'), ('工作区', '事项管理'), ('工作区', '事项分组'), ('工作区', '新建事项'),
    ('用量', '默认'), ('账号与设置', '默认'), ('账号与设置', '模型'), ('通知中心', '默认'),
]

def main(appearances=('浅色', '深色'), sizes=('常用', '最小')):
    win = ensure_running(); assert win
    done = {(r['page'], r['state'], r['appearance'], r['size']) for r in load_json('cards-captured.json', [])}
    for appearance in appearances:
        if appearance == '深色' and not set_appearance(win, '深色'):
            log('appearance 深色 unavailable; skip'); continue
        for size in sizes:
            ad('resize-window', '--window-id', win, '--width', str(SIZES[size][0]), '--height', str(SIZES[size][1])); time.sleep(0.8)
            for page, state in PLAN:
                if (page, state, appearance, size) in done: continue
                if reach(win, page, state):
                    capture_state(win, page, state, appearance, size)
                    if '发送任务' in state:
                        _, _, refs, _ = snap(win, 'kickoff-cancel'); c = find_ref(refs, 'button', '取消开工')
                        if c: click(c); time.sleep(0.6)
                else:
                    rec = load_json('cards-captured.json', []); rec.append({'file': '', 'page': page, 'state': state, 'appearance': appearance, 'size': size, 'status': '阻塞', 'note': '到达失败（控件不存在）'}); save_json('cards-captured.json', rec)
                press('escape'); time.sleep(0.3)
        if appearance == '深色': set_appearance(win, '系统')
    ad('resize-window', '--window-id', win, '--width', '1280', '--height', '840')
    log('cards capture done')

if __name__ == '__main__': main()
