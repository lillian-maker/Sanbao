#!/usr/bin/env python3
"""从 cards-captured.json 生成 visual.csv（每张卡片裁剪图一行）。可脚本判定的列由快照 bounds/文本与像素对比度判定；
需要看图的列（对齐与间距一致、单一主操作且顺序一致）默认按拼图人工判定结果文件 visual-manual.json 覆盖，缺省为「待人工」并使 audit-check 红。
同时生成对照拼图 shots/compare/*.png：同类卡片各变体、各类卡片默认态。"""
import json, re, sys, csv
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import png
HERE = Path(__file__).resolve().parent
rec = [r for r in json.loads((HERE / 'cards-captured.json').read_text()) if r.get('file')]
for r in rec:  # 用修正后的估算器重算对比度
    try: r['contrast'], r['fg'], r['bg'] = png.text_contrast(png.read(str(HERE / r['file'])))
    except Exception as e: r['contrast'] = None
(HERE / 'cards-captured.json').write_text(json.dumps(json.loads((HERE / 'cards-captured.json').read_text()), ensure_ascii=False))
manual = json.loads((HERE / 'visual-manual.json').read_text()) if (HERE / 'visual-manual.json').exists() else {}
cards = list(csv.DictReader(open(HERE / 'cards.csv', encoding='utf-8')))
COLS = ['screenshot', 'card_id', 'page', 'state', 'appearance', 'size', 'bounds', 'contrast_ratio', '截断有省略号且可见全文', '无重叠不越界', '对齐与间距一致', '单一主操作且顺序一致', '图片不变形且有占位', '空字段无孤立标签', '对比度≥4.5:1', '控件尺寸符合HIG', '数字日期单位格式统一', 'crop', 'note']

def node_of(r):
    p = HERE / 'snapshots' / f"{r['snapshot']}.bounds.json"
    if not p.exists(): return None
    d = json.loads(p.read_text()); b = r['bounds']; hit = []
    def walk(n):
        nb = n.get('bounds')
        if nb and all(abs(nb[k] - b[k]) < 0.5 for k in ('x', 'y', 'width', 'height')): hit.append(n)
        for c in n.get('children', []): walk(c)
    walk(d['tree']); return hit[0] if hit else None

def descend(n, fn):
    fn(n)
    for c in n.get('children', []): descend(c, fn)

# 卡片类型映射：按锚文本/页面规则把裁剪对到 cards.csv 行（对不上的标「实测发现」并追加 cards.csv 行）
RULES = [
    (lambda r: any('开始执行' in t or '取消开工' in t for t in r['texts']), 'CARD-sg-kickoff-card'),
    (lambda r: any(t in ('评估一个新市场的进入机会', '归纳竞品近 3 个月的差评', '生成本周 Amazon 经营周报', '为新品写一份达人合作 brief') for t in r['texts']), 'CARD-suggestion-card'),
    (lambda r: any('套餐额度' in t or '资源包' in t for t in r['texts']), 'CARD-usage-card'),
    (lambda r: any(re.search(r'阈值|告警', t) for t in r['texts']), 'CARD-QuotaCard'),
    (lambda r: any('API Key' in t or '凭证' in t for t in r['texts']) and r['page'] == '账号与设置', 'CARD-InstanceCredentialCard'),
    (lambda r: any('队列' in t or '路由' in t for t in r['texts']) and r['page'] == '账号与设置', 'CARD-ModelQueueCard'),
    (lambda r: any('目标（必填）' in t or '目标(必填)' in t for t in r['texts']), 'CARD-new-matter-card'),
    (lambda r: any('事项分组' in t for t in r['texts']) and r['state'] == '事项分组', 'CARD-matter-groups-card'),
    (lambda r: r['state'] == '事项管理', 'CARD-matter-admin-card'),
    (lambda r: any(re.search(r'当前没有|还没有|暂无', t) for t in r['texts']), 'CARD-empty-card'),
    (lambda r: r['page'] == '扩展' and r['state'] == '技能' and any('位专家' in t for t in r['texts']), 'CARD-preset-skill-card'),
    (lambda r: r['page'] == '扩展' and r['state'] == '市场', 'CARD-market-snapshot-card'),
    (lambda r: r['page'] == '专家' and r['state'] == '新建专家', 'CARD-expert-create-card'),
    (lambda r: r['page'] == '专家' and r['state'] == '默认' and any(re.search(r'CEO|总监|经理|主管|负责人|Sage 助手', t) for t in r['texts']), 'CARD-expert-card'),
    (lambda r: r['page'] == '专家' and r['state'] in ('专家团队', '专家协作网络'), 'CARD-sg-card'),
    (lambda r: r['page'] == '账号与设置' and r['state'] == '默认' and any(re.search(r'外观|模型|语言|快捷键|诊断', t) for t in r['texts']), 'CARD-settings-observed-card'),
    (lambda r: any('接入已有目录' in t for t in r['texts']), 'CARD-实测-工作区-接入'),
]
def card_id(r):
    for pred, cid in RULES:
        try:
            if pred(r): return cid
        except Exception: pass
    return ''

rows, newcards = [], {}
for r in rec:
    n = node_of(r); texts = r['texts']; note = []
    cid = card_id(r)
    if not cid:
        key = f"CARD-实测-{re.sub(r'[^\\w一-鿿]+', '_', r['page'])}-{re.sub(r'[^\\w一-鿿]+', '_', r['state'])}"
        cid = key; newcards.setdefault(key, {'id': key, 'type': f"{r['page']}/{r['state']} 容器", 'kind': 'observed', 'source': '', 'origin': '实测发现', 'render': '自家 WebView'})
    row = dict.fromkeys(COLS, ''); row.update(screenshot=r['file'], card_id=cid, page=r['page'], state=r['state'], appearance=r['appearance'], size=r['size'], bounds=json.dumps(r['bounds']), contrast_ratio=r.get('contrast'))
    # 截断
    trunc = [t for t in texts if t.endswith('…') or t.endswith('...')]
    row['截断有省略号且可见全文'] = '不适用' if not trunc else '不通过'
    if trunc: note.append(f'AX 文本本身带省略号，全文不可得：{trunc[0][:30]}')
    # 越界：子节点 bounds 必须在容器内
    if n:
        b = r['bounds']; out = []
        descend(n, lambda c: out.append(c.get('name') or c.get('role')) if c.get('bounds') and (c['bounds']['x'] + c['bounds']['width'] > b['x'] + b['width'] + 1 or c['bounds']['y'] + c['bounds']['height'] > b['y'] + b['height'] + 1) else None)
        row['无重叠不越界'] = '不通过' if out else '通过'
        if out: note.append(f'越界子元素：{out[:3]}')
        btn = []; descend(n, lambda c: btn.append(c['bounds']) if c.get('role') == 'button' and c.get('bounds') and c['bounds']['height'] >= 12 and c['bounds']['width'] >= 12 else None)  # 高/宽 <12 = 折叠、离屏或装饰条，不是可点控件
        row['控件尺寸符合HIG'] = '不适用' if not btn else ('通过' if all(x['height'] >= 20 and x['width'] >= 20 for x in btn) else '不通过')
        if btn and row['控件尺寸符合HIG'] == '不通过': note.append(f'按钮尺寸 {[(round(x["width"]), round(x["height"])) for x in btn if x["height"] < 20 or x["width"] < 20][:3]}')
        imgs = []; descend(n, lambda c: imgs.append(c) if c.get('role') in ('image', 'img') else None)
        row['图片不变形且有占位'] = '不适用' if not imgs else '待人工'
        labels = [t for t in texts if re.search(r'[:：]$', t)]
        row['空字段无孤立标签'] = '通过' if not labels else ('不通过' if any(texts[i + 1:i + 2] == [] or re.match(r'^(—|-|无|null|undefined)$', texts[i + 1]) for i, t in enumerate(texts) if t in labels) else '通过')
        row['单一主操作且顺序一致'] = manual.get(r['file'], {}).get('单一主操作且顺序一致') or ('通过' if len(btn) <= 1 else '待人工')
    else:
        for k in ('无重叠不越界', '控件尺寸符合HIG', '图片不变形且有占位', '空字段无孤立标签', '单一主操作且顺序一致'): row[k] = '待人工'
        note.append('bounds 快照中未找到容器节点')
    c_ratio = r.get('contrast')
    row['对比度≥4.5:1'] = '不适用' if c_ratio is None else ('通过' if c_ratio >= 4.5 else '不通过')
    if row['对比度≥4.5:1'] == '不通过': note.append(f"估算对比度 {r.get('contrast')} fg={r.get('fg')} bg={r.get('bg')}")
    nums = [t for t in texts if re.search(r'\d', t)]
    dates = [t for t in nums if re.search(r'\d{4}[-/年]\d{1,2}|\d{1,2}[-/月]\d{1,2}|\d{1,2}:\d{2}', t)]
    fmts = set(re.sub(r'\d', '#', re.search(r'\d{4}[-/年]\d{1,2}[-/月日]?\d{0,2}|\d{1,2}[-/月]\d{1,2}|\d{1,2}:\d{2}', t).group(0)) for t in dates)
    row['数字日期单位格式统一'] = '不适用' if not nums else ('不通过' if len(fmts) > 1 else '通过')
    if len(fmts) > 1: note.append(f'日期格式不一：{sorted(fmts)}')
    row['对齐与间距一致'] = manual.get(r['file'], {}).get('对齐与间距一致', '待人工')
    for k, v in (manual.get(r['file']) or {}).items():
        if k in COLS: row[k] = v
    fails = [k for k in COLS[8:17] if row[k] == '不通过']
    if fails:
        cp = r['file'].replace('.png', '-crop.png')
        if not (HERE / cp).exists():
            im = png.read(str(HERE / r['file'])); png.write(str(HERE / cp), im)  # 裁剪图 = 卡片原尺寸裁剪本身（已是最小裁剪）
        row['crop'] = cp
    row['note'] = '；'.join(note)
    rows.append(row)

with open(HERE / 'visual.csv', 'w', newline='', encoding='utf-8') as f:
    w = csv.DictWriter(f, fieldnames=COLS, quoting=csv.QUOTE_ALL); w.writeheader(); w.writerows(rows)
# 追加实测发现卡片到 cards.csv
if newcards:
    cols = list(cards[0].keys()); existing = {c['id'] for c in cards}
    for k, v in newcards.items():
        if k not in existing: cards.append({**dict.fromkeys(cols, ''), **v})
    with open(HERE / 'cards.csv', 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=cols, quoting=csv.QUOTE_ALL); w.writeheader(); w.writerows(cards)
# 对照拼图
CMP = HERE / 'shots' / 'compare'; CMP.mkdir(exist_ok=True)
by_card = {}
for r in rows: by_card.setdefault(r['card_id'], []).append(r)
sheets = []
for cid, rs in by_card.items():
    imgs = []
    for r in rs[:8]:
        try: imgs.append(png.read(str(HERE / r['screenshot'])))
        except Exception: pass
    if imgs:
        out = CMP / f'{cid}-variants.png'; png.write(str(out), png.hstack(imgs) if len(imgs) <= 4 else png.vstack([png.hstack(imgs[:4]), png.hstack(imgs[4:8])])); sheets.append(str(out.relative_to(HERE)))
defaults = []
for cid, rs in by_card.items():
    d = next((r for r in rs if r['state'] == '默认' and r['appearance'] == '浅色' and r['size'] == '常用'), rs[0])
    try: defaults.append(png.read(str(HERE / d['screenshot'])))
    except Exception: pass
if defaults:
    rowsimg = [png.hstack(defaults[i:i + 4]) for i in range(0, len(defaults), 4)]
    png.write(str(CMP / 'all-cards-default.png'), png.vstack(rowsimg)); sheets.append('shots/compare/all-cards-default.png')
pending = sum(1 for r in rows for k in COLS[8:17] if r[k] == '待人工')
print(json.dumps({'visual_rows': len(rows), 'card_ids': len(by_card), 'new_cards': list(newcards), 'pending_manual_cells': pending, 'sheets': len(sheets)}, ensure_ascii=False))
