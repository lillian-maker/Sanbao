import sys, time, json, re
sys.path.insert(0, '.')
from drive import *
import importlib; cc = importlib.import_module('cards-capture')
win = ensure_running(); assert win
recs = load_json('scenarios.json', [])
sid0, _, refs, m = goto(win, '新任务')
heads = m.get('headings') or []
tf = find_ref(refs, 'textfield', '任务输入') or next((ref for (r, n), ref in refs.items() if r == 'textfield'), None)
recs.append({'page': '新任务', 'action': '再次进入新任务（已有活动事项）', 'before': sid0, 'after': sid0, 'screenshot': shot(win, 'f002-newtask-shows-session'), 'status': '已测', 'note': f'headings={heads[:4]} 有任务输入框={bool(tf)} 首页建议卡存在={bool(find_ref(refs, "button", "评估一个新市场的进入机会"))}', 'finding': 'F-002', 'ts': time.strftime('%F %T')})
long_text = '超长变体：' + '这是一段用于测试超长文本截断与换行表现的任务描述，' * 6 + ' 多语言 English 日本語 한국어 Émojis 🚀📊✅🧪 极端数字 1234567890123456789 99.999% ¥1,000,000'
if tf:
    ad('set-value', tf, long_text); time.sleep(0.6)
    sid1, _, refs1, _ = snap(win, 'variant-typed')
    cc.capture_state(win, '新任务', '变体-超长-多语言emoji-极端数字-输入中', '浅色', '常用')
    send = find_ref(refs1, 'button', '发送任务')
    if send:
        click(send); time.sleep(2.0); sid2, _, refs2, m2 = snap(win, 'variant-sent')
        cc.capture_state(win, '新任务', '变体-超长-多语言emoji-极端数字-已发送', '浅色', '常用')
        recs.append({'page': '新任务', 'action': '发送超长/多语言/emoji/极端数字文本', 'before': sid1, 'after': sid2, 'screenshot': shot(win, 'variant-sent'), 'status': '已测', 'note': f'kickoff 卡出现={bool(find_ref(refs2, "button", "开始执行"))}；若为会话页则作为消息发送', 'ts': time.strftime('%F %T')})
        c = find_ref(refs2, 'button', '取消开工')
        if c: click(c); time.sleep(0.6); recs.append({'page': '新任务', 'action': 'cancel 取消开工（开工确认卡）', 'before': sid2, 'after': snap(win, 'variant-cancelled')[0], 'screenshot': shot(win, 'variant-cancelled'), 'status': '已测', 'card': 'sg-kickoff-card', 'restored': True, 'ts': time.strftime('%F %T')})
        else:
            for i in range(8):
                time.sleep(3); sid3, _, refs3, m3 = snap(win, f'variant-turn-{i}')
                if find_ref(refs3, 'button', contains='前往模型设置') or find_ref(refs3, 'button', contains='恢复失败指令'): break
            cc.capture_state(win, '进行中', '变体-超长消息-回合失败', '浅色', '常用')
            recs.append({'page': '进行中', 'action': '超长消息回合结束', 'before': sid2, 'after': sid3, 'screenshot': shot(win, 'variant-turn-end'), 'status': '已测', 'empty_texts': m3.get('empty_texts'), 'ts': time.strftime('%F %T')})
save_json('scenarios.json', recs)
explore_page(win, '新任务', recs, max_clicks=12)
# 红绿灯 Full Screen 按钮核对（⌃⌘F 无效的交叉验证）
sidf, _, refsf, _ = snap(win, 'before-fs-button'); fs = find_ref(refsf, 'button', 'Full Screen')
if fs:
    click(fs); time.sleep(2.5); lw = ad('list-windows'); b = next((w['bounds'] for w in lw.get('data', []) if w['id'] == win), None)
    sc = shot(win, 'fs-button-after'); sidf2 = snap(win, 'after-fs-button')[0]
    ev = load_json('events.json', {}); ev.setdefault('_global', {})['红绿灯 Full Screen'] = {'before': sidf, 'after': sidf2 or '', 'screenshot': sc, 'verdict': f'点击后窗口 {b["width"]:.0f}x{b["height"]:.0f}' if b else '未知', 'note': 'traffic light zoom button', 'ts': time.strftime('%F %T')}
    save_json('events.json', ev); log('fs button', ev['_global']['红绿灯 Full Screen']['verdict'])
    if b and b['width'] > 1400: press('ctrl+cmd+f'); time.sleep(2.0); ad('resize-window', '--window-id', win, '--width', '1280', '--height', '840')
log('final run done')
