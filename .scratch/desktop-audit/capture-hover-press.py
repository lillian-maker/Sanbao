#!/usr/bin/env python3
"""悬停/按下状态截图补测（plan.md 第 13 项 --headed 部分）。
对 cards-captured.json 中 (page,state,浅色,常用) 的每个导航单元：到达 → 有界快照 → 候选卡片容器逐个
headed hover（mouse-move）与 pressed（mouse-down→移开→mouse-up，不触发点击）截图并按原 bounds 裁剪。
记录追加到 cards-captured.json，card_state 字段区分。已采过的单元跳过。"""
import importlib.util, json, re, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('cards_capture', HERE / 'cards-capture.py')
cc = importlib.util.module_from_spec(spec); spec.loader.exec_module(cc)
from drive import ad, press, shot, load_json, save_json, log, SHOTS
import png

APPEARANCE, SIZE = '浅色', '常用'
WIN_W = cc.SIZES[SIZE][0]

def units():
    seen = {}
    for r in load_json('cards-captured.json', []):
        if r.get('appearance') == APPEARANCE and r.get('size') == SIZE and r.get('page') and r.get('state'):
            seen[(r['page'], r['state'])] = True
    return sorted(seen)

def already_done():
    done = set()
    for r in load_json('cards-captured.json', []):
        if r.get('card_state') in ('悬停', '按下') and r.get('appearance') == APPEARANCE and r.get('size') == SIZE:
            done.add((r['page'], r['state'], r['card_state']))
    return done

def crop_from(full_path, bounds, ox, oy, scale, suffix):
    img = png.read(str(Path(full_path)))
    x, y = (bounds['x'] - ox) * scale, (bounds['y'] - oy) * scale
    crop = png.crop(img, x - 4 * scale, y - 4 * scale, (bounds['width'] + 8) * scale, (bounds['height'] + 8) * scale)
    if crop.size == 0: return None
    return crop

def capture_unit(win, page, state):
    sid, tree = cc.bounded_snapshot(win, f'{page}-{state}-hp')
    if not sid: log('hp: bounded snapshot fail', page, state); return
    cands = cc.candidates(tree, WIN_W)
    if not cands: log('hp: no candidates', page, state); return
    ox, oy = cc.win_origin(win)
    rec = load_json('cards-captured.json', [])
    n = 0
    for c in cands[:14]:
        b = c['bounds']; sx, sy = int(b['x'] + b['width'] / 2), int(b['y'] + b['height'] / 2)
        n += 1
        anchor = re.sub(r'[^\w一-鿿]+', '_', c['texts'][0])[:24] if c['texts'] else 'card'
        base = f"cards/{re.sub(r'[^\w一-鿿]+', '_', page)}-{re.sub(r'[^\w一-鿿]+', '_', state)}-{APPEARANCE}-{SIZE}-{n:02d}-{anchor}"
        # 悬停
        ad('mouse-move', '--headed', '--xy', f'{sx},{sy}'); time.sleep(0.45)
        full = shot(win, f'hp-src-{page}-{state}-{n}-hover')
        if full:
            img = png.read(str(HERE / full)); scale = img.shape[1] / WIN_W
            crop = crop_from(full, b, ox, oy, scale, 'hover')
            if crop is not None:
                fn = f'{base}-hover.png'; png.write(str(SHOTS / fn), crop)
                rec.append({'file': f'shots/{fn}', 'page': page, 'state': state, 'card_state': '悬停', 'appearance': APPEARANCE, 'size': SIZE,
                            'snapshot': sid, 'source_shot': full, 'bounds': b, 'texts': c['texts'][:12], 'role': c['node'].get('role'), 'ts': time.strftime('%F %T')})
        # 按下（down→移开→up：取消点击，不触发动作）
        ad('mouse-down', '--headed', '--xy', f'{sx},{sy}'); time.sleep(0.2)
        full = shot(win, f'hp-src-{page}-{state}-{n}-pressed')
        if full:
            img = png.read(str(HERE / full)); scale = img.shape[1] / WIN_W
            crop = crop_from(full, b, ox, oy, scale, 'pressed')
            if crop is not None:
                fn = f'{base}-pressed.png'; png.write(str(SHOTS / fn), crop)
                rec.append({'file': f'shots/{fn}', 'page': page, 'state': state, 'card_state': '按下', 'appearance': APPEARANCE, 'size': SIZE,
                            'snapshot': sid, 'source_shot': full, 'bounds': b, 'texts': c['texts'][:12], 'role': c['node'].get('role'), 'ts': time.strftime('%F %T')})
        ad('mouse-move', '--headed', '--xy', f'{sx + 500},{sy + 300}'); time.sleep(0.1)
        ad('mouse-up', '--headed', '--xy', f'{sx + 500},{sy + 300}'); time.sleep(0.25)
    save_json('cards-captured.json', rec)
    log('hp done', page, state, 'cards', n)

def main():
    win = cc.ensure_running(); assert win
    ad('resize-window', '--window-id', win, '--width', str(WIN_W), '--height', str(cc.SIZES[SIZE][1])); time.sleep(0.8)
    ok = cc.set_appearance(win, APPEARANCE)
    log('appearance', APPEARANCE, ok)
    done = already_done()
    us = [u for u in units() if (u[0], u[1], '悬停') not in done]
    log('hover/press units:', len(us), us)
    for page, state in us:
        if cc.reach(win, page, state):
            capture_unit(win, page, state)
            if '发送任务' in state:
                _, _, refs, _ = cc.snap(win, 'hp-kickoff-cancel')
                c = cc.find_ref(refs, 'button', '取消开工')
                if c: cc.click(c); time.sleep(0.6)
        else:
            log('hp reach FAIL', page, state)
        press('escape'); time.sleep(0.3)
    ad('resize-window', '--window-id', win, '--width', '1280', '--height', '840')
    log('hover/press capture done')

if __name__ == '__main__': main()
