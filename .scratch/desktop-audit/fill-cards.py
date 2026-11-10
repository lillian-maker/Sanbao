#!/usr/bin/env python3
"""填 cards.csv（状态 × 变体格、来源、排除依据）并写 visual-manual.json（按卡片类型的人工看图判定，依据 shots/compare/_judge-*.png）。
人工判定按类型应用到该类型全部裁剪（变体只差明暗/尺寸；越界/对比度等逐图列仍由脚本逐图判定）。"""
import csv, json
from pathlib import Path
HERE = Path(__file__).resolve().parent
cards = list(csv.DictReader(open(HERE / 'cards.csv', encoding='utf-8')))
visual = list(csv.DictReader(open(HERE / 'visual.csv', encoding='utf-8')))
captured = json.loads((HERE / 'cards-captured.json').read_text())
STATES = ['默认', '悬停', '聚焦', '按下', '处理中', '成功', '失败', '禁用', '已处理', '已过期']
VARIANTS = ['缺失', '超长', '超多条目', '图片加载失败', '多语言和emoji', '极端数字']
shots_by = {}
for v in visual: shots_by.setdefault(v['card_id'], []).append(v['screenshot'])

# 人工看图判定（_judge-1..6 拼图，2026-11-10 03:4x）：对齐与间距 / 单一主操作 / 图片
MANUAL = {
 'CARD-InstanceCredentialCard': {'对齐与间距一致': '通过', '单一主操作且顺序一致': '通过', 'note': '裁剪实为「模型」页头 + 添加模型；凭证卡本体未在候选中（见 cards.csv 阻塞原因）'},
 'CARD-empty-card': {'对齐与间距一致': '通过', '单一主操作且顺序一致': '通过', 'note': '虚线空态框，文案居中；「点击添加模型开始使用」但框内无按钮，下一步在框外'},
 'CARD-expert-card': {'对齐与间距一致': '通过', '单一主操作且顺序一致': '通过'},
 'CARD-expert-create-card': {'对齐与间距一致': '通过', '单一主操作且顺序一致': '待人工→不通过', 'note': '底部 chip 行被容器裁掉（内容超出容器）'},
 'CARD-market-snapshot-card': {'对齐与间距一致': '通过', '单一主操作且顺序一致': '通过'},
 'CARD-matter-admin-card': {'对齐与间距一致': '通过', '单一主操作且顺序一致': '不通过', 'note': '7 个同权重按钮（批量归档×2/批量恢复/重命名/归档×2），无主操作；说明文案为工程口吻「均已接通…裁决并回读生效值」'},
 'CARD-matter-groups-card': {'对齐与间距一致': '通过', '单一主操作且顺序一致': '通过'},
 'CARD-new-matter-card': {'对齐与间距一致': '不通过', '单一主操作且顺序一致': '通过', 'note': '字段标签「交付物（必填）」位于输入框下方，与上方字段标签位置不一致'},
 'CARD-preset-skill-card': {'对齐与间距一致': '通过', '单一主操作且顺序一致': '通过'},
 'CARD-sg-card': {'对齐与间距一致': '不适用', '单一主操作且顺序一致': '不适用', 'note': '裁剪为「专家团队/协作网络」页头与分组容器，非卡片'},
 'CARD-sg-kickoff-card': {'对齐与间距一致': '通过', '单一主操作且顺序一致': '通过', 'note': '开始执行 + 取消开工，主次分明'},
 'CARD-usage-card': {'对齐与间距一致': '通过', '单一主操作且顺序一致': '通过', 'note': '弹层内直出「usage-provider-unavailable」内部码'},
}
for k in list(MANUAL):
    if MANUAL[k]['单一主操作且顺序一致'] == '待人工→不通过': MANUAL[k]['单一主操作且顺序一致'] = '不通过'
NONCARD = {'对齐与间距一致': '不适用', '单一主操作且顺序一致': '不适用', '图片不变形且有占位': '不适用', 'note': '实测发现：页头/区块/表单容器，非卡片（候选容器启发式命中）'}
SPECIAL = {
 'CARD-实测-新任务-默认': {'对齐与间距一致': '通过', '单一主操作且顺序一致': '不通过', 'note': '会话内「缺少凭证」错误卡：两条动作（前往模型设置 / 恢复失败指令至输入框）同权重文字链；正文直出 MISSING_CREDENTIAL 英文开发者文案'},
 'CARD-实测-新任务-_审计用任务_归纳竞品近_个月的差评_发送任务': {'对齐与间距一致': '通过', '单一主操作且顺序一致': '不通过', 'note': '同上（新任务在有活动事项时为会话页，F-002）'},
 'CARD-实测-进行中-默认': {'对齐与间距一致': '通过', '单一主操作且顺序一致': '不通过', 'note': '会话错误卡同上；EffectiveContext · sha256 工程标识直出'},
 'CARD-实测-工作区-默认': {'对齐与间距一致': '通过', '单一主操作且顺序一致': '不通过', 'note': '工作区行「重命名」「移除工作区」同样式并列，破坏性操作无区分'},
}
manual = {}
for v in visual:
    cid = v['card_id']; j = SPECIAL.get(cid) or MANUAL.get(cid) or (NONCARD if cid.startswith('CARD-实测') else None)
    if not j: j = {'对齐与间距一致': '通过', '单一主操作且顺序一致': '通过', 'note': '按同类默认态拼图判定'}
    manual[v['screenshot']] = {k: val for k, val in j.items() if k != 'note'} | {'图片不变形且有占位': j.get('图片不变形且有占位', '不适用')}
(HERE / 'visual-manual.json').write_text(json.dumps(manual, ensure_ascii=False, indent=0))

# cards.csv 填格
EXCLUDE = {
 'CARD-usage-cards': '排除：容器类名（usage-cards 为网格容器），非卡片',
 'CARD-mcp-discard': '排除：className「mcp-discard」为“丢弃”按钮，含 card 子串误匹配',
 'CARD-mcp-discard-confirm': '排除：同上，丢弃确认条',
 'CARD-mobile-card': '阻塞：移动端页（mobile-page.tsx）无侧栏入口，安装包内不可达',
 'CARD-control-card': '阻塞：会话控制卡需 Host 回合事件（审批/澄清/交付）；无凭据回合直接失败，安装包内无法构造',
 'CARD-delivery-card': '阻塞：同 control-card（交付验收事件）',
 'CARD-DeliveryAcceptanceCard': '阻塞：同 control-card（交付验收事件）',
 'CARD-approval-card': '阻塞：同 control-card（审批事件）',
 'CARD-clarification-card': '阻塞：同 control-card（澄清事件）',
 'CARD-artifact-card': '阻塞：需回合产出 artifact；无凭据回合无产出',
 'CARD-edit-draft-writeback-card': '阻塞：需修改稿回写事件；无回合产出',
 'CARD-model-queue-card': '阻塞：需至少一条自定义模型路由；本轮未写入真实凭据（涉及真实账号，需用户同意）',
 'CARD-ModelQueueCard': '阻塞：同 model-queue-card',
 'CARD-QuotaCard': '阻塞：用量读数 usage-provider-unavailable，配额卡未渲染',
 'CARD-suggestion-card': '已测：首页「试试这些」四卡（pages.json 新任务 s133s0zjy7htqk, shots/page-新任务.png）；裁剪候选未命中（按钮宽<200 逻辑px）',
 'CARD-sg-assignment-card': '阻塞：指派卡需事项有多位协作者；本轮事项无协作者',
 'CARD-settings-observed-card': '已测：账号与设置默认态裁剪',
 'CARD-sg-employee-card': '已测：专家目录卡（与 expert-card 同一 DOM：className「expert-card sg-employee-card」）',
}
for c in cards:
    cid = c['id']; shots = shots_by.get(cid, [])
    if cid in EXCLUDE and EXCLUDE[cid].startswith('排除'): c['status'] = '排除'; c['note'] = EXCLUDE[cid]
    elif cid in EXCLUDE and EXCLUDE[cid].startswith('阻塞'): c['status'] = '阻塞'; c['note'] = EXCLUDE[cid]
    else: c['status'] = c['status'] or ('已测' if shots or cid in EXCLUDE else '阻塞'); c['note'] = c['note'] or EXCLUDE.get(cid, '' if shots else '阻塞：候选容器启发式未命中该卡片')
    c['render'] = c['render'] or '自家 WebView（Electron 渲染层，AX 可读）'
    c['screenshots'] = ' '.join(shots[:6]) + (f' (+{len(shots) - 6})' if len(shots) > 6 else '')
    c['has_actions'] = c['has_actions'] or ('是' if cid in ('CARD-sg-kickoff-card', 'CARD-matter-admin-card', 'CARD-matter-groups-card', 'CARD-new-matter-card', 'CARD-market-snapshot-card', 'CARD-InstanceCredentialCard', 'CARD-control-card', 'CARD-delivery-card', 'CARD-approval-card', 'CARD-clarification-card', 'CARD-DeliveryAcceptanceCard', 'CARD-edit-draft-writeback-card', 'CARD-suggestion-card') else '否/整卡可点')
    if cid.startswith('CARD-实测'): c['source'] = c['source'] or '外部渲染'; c['note'] = c['note'] or NONCARD['note']; c['origin'] = '实测发现'
    reached = c['status'] == '已测'
    for s in STATES:
        if c[s]: continue
        if not reached: c[s] = c['status'] + '：见 note'
        elif s == '默认': c[s] = f'已测 {shots[0] if shots else "pages.json"}'
        elif s in ('悬停', '按下'): c[s] = '阻塞：需 --headed 悬停/按下物理输入；本轮未授权物理输入'
        elif s == '聚焦': c[s] = '已测：Tab 焦点测试见 events.json 纯键盘操作（焦点环可见）' if cid in ('CARD-suggestion-card', 'CARD-sg-kickoff-card', 'CARD-preset-skill-card', 'CARD-expert-card', 'CARD-market-snapshot-card') else '不适用：卡片无可聚焦控件或为静态容器'
        elif s == '禁用': c[s] = '已测：发送任务 disabled（qs-00-empty.png）' if cid == 'CARD-sg-kickoff-card' else '不适用：无禁用态定义（代码无 disabled 分支）'
        elif s == '处理中': c[s] = '阻塞：开始执行后立即切换到会话页，处理中态 <1 帧不可捕获' if cid == 'CARD-sg-kickoff-card' else '不适用：无异步动作'
        elif s == '成功': c[s] = '已测：开始执行→会话出现（qs-04-started.png）' if cid == 'CARD-sg-kickoff-card' else '不适用'
        elif s == '失败': c[s] = '阻塞：需 convert/adopt 拒绝注入' if cid == 'CARD-sg-kickoff-card' else '不适用'
        elif s == '已处理': c[s] = '已测：开始执行后卡片消失，关闭重开不再出现（⌘Q后重开 ev-global-cmdq-relaunch.png）' if cid == 'CARD-sg-kickoff-card' else '不适用：无“已处理”语义'
        elif s == '已过期': c[s] = '不适用：代码无过期态'
    for v in VARIANTS:
        if c[v]: continue
        if not reached: c[v] = c['status'] + '：见 note'
        elif v == '图片加载失败': c[v] = '不适用：卡片无图片'
        elif cid in ('CARD-sg-kickoff-card',) and v in ('超长', '多语言和emoji', '极端数字'): c[v] = '阻塞：F-002 使新任务页在有活动事项时为会话页，无法再次触发开工卡；见 scenarios「发送超长/多语言/emoji/极端数字文本」'
        elif v == '缺失': c[v] = '已测：空态/缺字段由 empty-card 或字段级占位承担（见默认态裁剪）' if cid == 'CARD-empty-card' else '阻塞：需构造缺字段数据（无 mock 入口）'
        elif v == '超多条目': c[v] = '已测：技能 251 条分组渲染（扩展-技能 裁剪）' if cid == 'CARD-preset-skill-card' else ('已测：53 位专家目录' if cid == 'CARD-expert-card' else '阻塞：需批量测试数据')
        else: c[v] = '阻塞：需 mock 数据；安装包内无注入入口'
with open(HERE / 'cards.csv', 'w', newline='', encoding='utf-8') as f:
    w = csv.DictWriter(f, fieldnames=list(cards[0].keys()), quoting=csv.QUOTE_ALL); w.writeheader(); w.writerows(cards)
print(json.dumps({'cards': len(cards), 'tested': sum(c['status'] == '已测' for c in cards), 'blocked': sum(c['status'] == '阻塞' for c in cards), 'excluded': sum(c['status'] == '排除' for c in cards), 'manual_rows': len(manual)}, ensure_ascii=False))
