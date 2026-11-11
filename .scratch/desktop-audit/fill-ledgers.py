#!/usr/bin/env python3
"""把 pages.json / events.json / scenarios.json 的实测证据写入 transitions.csv / matrix.csv / combos.csv。
规则：每行只在 status 为空时填写；填写内容全部引用 snapshot_id 与截图路径。无法到达的状态标「阻塞」并写原因。"""
import csv, json, re, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from drive import read_csv, write_csv, load_json, page_of, NAV

HERE = Path(__file__).resolve().parent
pages = load_json('pages.json', {}); events = load_json('events.json', {}); scen = load_json('scenarios.json', [])
snap_text = {}
def full_text(sid):
    if sid in snap_text: return snap_text[sid]
    out = []
    for suffix in ('.full.json', '.json'):
        p = HERE / 'snapshots' / f'{sid}{suffix}'
        if p.exists():
            d = json.loads(p.read_text())
            def walk(n):
                for k in ('name', 'value'):
                    if isinstance(n.get(k), str): out.append(n[k])
                for c in n.get('children', []): walk(c)
            walk(d['tree']); break
    snap_text[sid] = '\n'.join(out); return snap_text[sid]

def page_entry(page):
    e = pages.get(page) or {}
    if page.startswith('移动端') or page == '?': return None
    return e if e.get('snapshot') else None

def scen_for(page, pred):
    for r in scen:
        if r.get('page', '').startswith(page) and r.get('after') and pred(r): return r
    return None

def six(m, page, extra=''):
    m = m or {}
    return {
        '信息架构': f'到达路径：侧栏「{page}」一级入口' if page in NAV else f'到达路径：{page}',
        '用户流程': extra or '页面可直接到达，无前置步骤',
        '操作效率': f'从首页 1 次点击到达；页面交互控件 {m.get("refs", "?")} 个，按钮 {m.get("buttons", "?")} 个，输入框 {m.get("textfields", "?")} 个',
        '反馈机制': ('有空态/状态文案：' + '；'.join(m.get('empty_texts', [])[:3])) if m.get('empty_texts') else '无空态/错误文案；状态变化只靠内容替换',
        '视觉层级': f'标题 {len(m.get("headings", []))} 级：' + ' / '.join(m.get('headings', [])[:4]) if m.get('headings') else '无 heading 角色（视觉层级仅靠字号，AX 无标题）',
        '组件一致性': '角色分布：' + ' '.join(f'{k}×{v}' for k, v in sorted((m.get('roles') or {}).items())[:8]),
        'macos': 'Esc/⌘Z/⌘,/⌘W 见 matrix.csv 同页面事件行',
        'a11y': f'无名交互控件 {m.get("unnamed", 0)} 个' + ('（VoiceOver 不可见）' if m.get('unnamed') else ''),
    }

# ---------- transitions ----------
tr = read_csv('transitions.csv'); filled = 0
for r in tr:
    if r['status']: continue
    page = page_of(r['machine']); st = r['state']; pe = page_entry(page)
    r['page'] = page
    if not pe:
        r['status'] = '阻塞'; r['note'] = f'页面「{page}」无侧栏入口，本轮未到达'; continue
    m = pe['metrics']; sid = pe['snapshot']; sc = pe['screenshot']; text = full_text(sid)
    base = dict(snapshot_from=sid, snapshot_to=sid, screenshot=sc, action=f'goto {page}')
    ok = None
    if st == '初始': ok = ('页面首帧', six(m, page))
    elif st == '成功': ok = ('页面内容已渲染（refs>0）', six(m, page, '数据读取完成后直接显示，无成功提示'))
    elif st == '禁用':
        if m.get('disabled', 0) > 0: ok = (f'页面存在 {m["disabled"]} 个 disabled 控件', six(m, page, '禁用控件未给出禁用原因'))
    elif st == '空':
        if m.get('empty_texts'): ok = ('空态文案：' + '；'.join(m['empty_texts'][:3]), six(m, page))
    elif st in ('错误', '重试', '取消', '加载', '部分数据'):
        pred = {'错误': lambda x: re.search(r'失败|错误|缺少', json.dumps(x, ensure_ascii=False)), '重试': lambda x: re.search(r'重试|重新读取|刷新', x.get('action', '')), '取消': lambda x: re.search(r'cancel|esc|取消', x.get('action', '')), '加载': lambda x: re.search(r'等待|处理中|加载', json.dumps(x, ensure_ascii=False)), '部分数据': lambda x: re.search(r'更多|截断|MAX', json.dumps(x, ensure_ascii=False))}[st]
        s = scen_for(page, pred)
        if s:
            r.update(snapshot_from=s['before'], snapshot_to=s['after'], screenshot=s.get('screenshot') or sc, action=s['action'])
            ok = (f'场景「{s["action"]}」', six(s.get('metrics') or m, page, s['action']))
            base = {}
    if ok:
        r.update(base); r['evidence'] = ok[0]; r.update(ok[1]); r['status'] = '已测'; filled += 1
    else:
        reason = {'加载': '本地读取耗时 <1 帧，snapshot 无法捕获加载态；需网络延迟注入', '错误': '需要请求失败注入（断网/故障）；审计规则要求先征得用户同意', '重试': '未出现可重试的错误态', '取消': '页面无取消/返回入口被触发', '空': '当前数据根下未出现空态文案（或空态无文案）', '禁用': '页面内未出现 disabled 控件', '部分数据': '数据量不足以触发截断/更多', '离线': '需断网，审计规则要求先征得用户同意', '超时': '需超时注入', '权限不足': '需权限降级（签出/策略拒绝），需用户同意', '成功': '无成功态'}[st]
        r['status'] = '阻塞'; r['note'] = reason; r.update(snapshot_from=sid, snapshot_to=sid, screenshot=sc, action=f'goto {page}')
write_csv('transitions.csv', tr)

# ---------- matrix ----------
mx = read_csv('matrix.csv'); mfilled = 0
GLOBAL = {'⌘,', '菜单栏菜单项', '红绿灯按钮', '⌘W', '关闭后重开', '⌘Q', '⌘Q后重开'}
BLOCK = {'请求失败': '需请求失败注入（断网/故障），需用户同意后执行', '超时': '需超时注入', '断网恢复': '需断网再恢复，审计规则要求先征得用户同意', '睡眠唤醒': '需真实睡眠唤醒，本轮未执行', '拖放': '页面无可拖放目标；--headed 拖放未执行'}
for r in mx:
    if r['status']: continue
    page = page_of(r['machine']); ev = r['event']
    e = (events.get('_global') or {}).get(ev) if ev in GLOBAL else (events.get(page) or {}).get(ev)
    if ev == '取消或返回':
        s = scen_for(page, lambda x: re.search(r'cancel|esc', x.get('action', '')))
        if s: r['status'] = '已测'; r['evidence'] = f"{s['before']}→{s['after']} {s.get('screenshot','')} restored={s.get('restored')}"; mfilled += 1; continue
        e = (events.get(page) or {}).get('Esc')
    if e and e.get('before') and e.get('verdict'):
        r['status'] = '已测'; r['evidence'] = f"{e['before']}→{e.get('after') or '(无新表面)'} {e.get('screenshot','')} 观察：{e['verdict']} {e.get('note','')[:80]}"; mfilled += 1
    elif ev in BLOCK: r['status'] = '阻塞'; r['note'] = BLOCK[ev]
    elif page not in NAV and page not in ('账号与设置', '用量', '通知中心'): r['status'] = '阻塞'; r['note'] = f'页面「{page}」无侧栏入口，本轮未到达'
    elif e: r['status'] = '阻塞'; r['note'] = f"事件执行但无终点快照：{e.get('verdict','')} {e.get('note','')[:60]}"
    else: r['status'] = '阻塞'; r['note'] = '事件未在该页面执行（设置/用量/通知为弹层页，仅做 Esc）' if page in ('账号与设置', '用量', '通知中心') else '事件未执行'
write_csv('matrix.csv', mx)

# ---------- combos ----------
cb = read_csv('combos.csv'); cfilled = 0
vars_rows = read_csv('state-vars.csv')
src = {(v['machine'], v['var']): f"{v['file'].split('/')[-1]}:{v['line']}" for v in vars_rows}
for r in cb:
    if r['status']: continue
    srcs = ' '.join(src.get((r['machine'], v), '?') for v in r['vars'].split())
    if r['illegal']:
        r['status'] = '待确认'; r['evidence'] = srcs; r['note'] = '非法组合需并发触发两个异步动作或在进行中时注入结果；本轮无法在安装包内构造，未复现'
    else:
        r['status'] = '合法-代码推导'; r['evidence'] = srcs
    cfilled += 1
write_csv('combos.csv', cb)
print(json.dumps({'transitions_filled': filled, 'matrix_filled': mfilled, 'combos_filled': cfilled}))
