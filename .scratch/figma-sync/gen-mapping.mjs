#!/usr/bin/env node
// 第 2 步映射器：screens/components/styles/data -> 代码侧；生成 extra.csv
// 输入：同目录 7 张台账 CSV + apps/sage-shell 源码（只读）
// 输出：回写 4 张 CSV 的映射列 + extra.csv + mapping-report.json
import fs from 'node:fs'
import path from 'node:path'
import { execSync } from 'node:child_process'

const HERE = path.dirname(new URL(import.meta.url).pathname)
const ROOT = execSync('git rev-parse --show-toplevel', { cwd: HERE }).toString().trim()
const SHELL = path.join(ROOT, 'apps/sage-shell/src')

// ---------- CSV ----------
const parseCsv = (file) => {
  const text = fs.readFileSync(path.join(HERE, file), 'utf8')
  const rows = []
  let row = [], cell = '', q = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++ } else q = false }
      else cell += ch
    } else if (ch === '"') q = true
    else if (ch === ',') { row.push(cell); cell = '' }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = '' }
    else if (ch !== '\r') cell += ch
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row) }
  return rows.filter((r) => r.length > 1 || r[0] !== '')
}
const csvCell = (v) => {
  if (v === null || v === undefined) return ''
  const s = String(v)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
const writeCsv = (name, header, rows) => {
  fs.writeFileSync(path.join(HERE, name), [header.join(','), ...rows.map((r) => r.map(csvCell).join(','))].join('\n') + '\n')
  return rows.length
}

// ---------- 屏幕映射表（人工判定，依据 page.tsx 路由与代码盘点） ----------
// [page_key, code_entry, category]  category: 已有|部分|新增
const DESK = 'product/app/desktop'
const SCREEN_MAP = {
  1: ['auth', 'main/oidc + 账号菜单登录', '部分'],
  2: ['onboarding', '无对应页面', '新增'],
  3: ['新任务', `${DESK}/desktop-home-content.tsx + desktop-composer.tsx`, '已有'],
  4: ['新任务', `${DESK}/desktop-home-content.tsx#QuickStartView`, '已有'],
  5: ['新任务', `${DESK}/session-view.tsx`, '已有'],
  6: ['新任务', `${DESK}/session-view.tsx#并行工作卡(待核)`, '部分'],
  7: ['新任务', `${DESK}/session-view.tsx#过程摘要(待核)`, '部分'],
  8: ['新任务', `${DESK}/delivery-acceptance-card.tsx`, '部分'],
  9: ['新任务', `${DESK}/side-chats.ts + session-view`, '部分'],
  10: ['新任务', `${DESK}/session-fork-menu-item.tsx`, '部分'],
  11: ['新任务', `${DESK}/session-edits.ts + session-view`, '已有'],
  12: ['新任务', `${DESK}/approvals + session-view 授权卡`, '部分'],
  13: ['新任务', `${DESK}/session-artifact-rail.tsx`, '部分'],
  14: ['新任务', `${DESK}/usage-billing + session 额度提示`, '部分'],
  15: ['进行中', `${DESK}/matter-partition-page.tsx`, '部分'],
  16: ['工作区', `${DESK}/workspace-and-matter-pages.tsx#WorkspacePage`, '已有'],
  17: ['工作区', `${DESK}/workspace-and-matter-pages.tsx#规则(待核)`, '部分'],
  18: ['工作区', `${DESK}/workspace-and-matter-pages.tsx#成员权限(待核)`, '部分'],
  19: ['工作区', `${DESK}/main/workspace adopt 流程`, '部分'],
  20: ['全部任务', `${DESK}/all-tasks-page.tsx`, '已有'],
  21: ['编排视图', `${DESK}/orchestration-page.tsx`, '部分'],
  22: ['编排视图', `/.sage/playbook save + orchestration-page`, '部分'],
  23: ['新任务', `内容审核结果卡(待核 session-view)`, '部分'],
  24: ['shell', `${DESK}/desktop-sidebar-shell.tsx`, '已有'],
  25: ['shell', `${DESK}/desktop-sidebar-shell.tsx`, '已有'],
  26: ['搜索', `${DESK}/monitor-and-search-pages.tsx#SearchPage`, '已有'],
  27: ['专家', `${DESK}/experts.tsx`, '已有'],
  28: ['专家', `${DESK}/experts.tsx#资料(待核)`, '部分'],
  29: ['专家协作网络', `${DESK}/expert-teams-page.tsx#ExpertNetworkPage`, '部分'],
  30: ['专家团队', `${DESK}/expert-teams-page.tsx#ExpertTeamsPage`, '部分'],
  31: ['专家团队', `${DESK}/expert-teams-page.tsx#新建团队(待核)`, '部分'],
  32: ['新建专家', `${DESK}/new-expert-wizard-page.tsx`, '部分'],
  33: ['新建专家', `${DESK}/new-expert-wizard-page.tsx`, '部分'],
  34: ['新建专家', `${DESK}/new-expert-wizard-page.tsx`, '部分'],
  35: ['新建专家', `${DESK}/new-expert-wizard-page.tsx`, '部分'],
  36: ['新建专家', `${DESK}/new-expert-wizard-page.tsx`, '部分'],
  37: ['新建专家', `${DESK}/new-expert-wizard-page.tsx`, '部分'],
  38: ['新建专家', `${DESK}/new-expert-wizard-page.tsx`, '部分'],
  39: ['知识中心', `${DESK}/observed-pages.tsx#KnowledgePage`, '已有'],
  40: ['知识中心', `readoutKnowledge 详情(待核)`, '部分'],
  41: ['知识中心', `资料详情(待核)`, '部分'],
  42: ['知识中心', '无对应页面（R9：按屏幕实现）', '新增'],
  43: ['扩展', `${DESK}/monitor-and-search-pages.tsx#ExtensionsPage`, '已有'],
  44: ['扩展', `${DESK}/extensions-market.tsx`, '部分'],
  45: ['扩展', `${DESK}/preset-skills-view.tsx`, '部分'],
  46: ['扩展', `${DESK}/mcp-form.tsx + extensions`, '部分'],
  47: ['收件', `${DESK}/matter-partition-page.tsx`, '部分'],
  48: ['收件', `${DESK}/matter-partition-page.tsx`, '部分'],
  49: ['收件', `${DESK}/matter-partition-page.tsx`, '部分'],
  50: ['收件', `${DESK}/matter-partition-page.tsx`, '部分'],
  51: ['收件', `收件接入引导(待核)`, '部分'],
  52: ['收件', `收件来源与唤醒策略(待核)`, '部分'],
  53: ['收件', `${DESK}/matter-partition-page.tsx`, '部分'],
  54: ['成果', `${DESK}/matter-partition-page.tsx`, '部分'],
  55: ['成果', `成果预览(待核 artifacts)`, '部分'],
  56: ['成果', `成果变更与版本差异(待核 artifact-versions)`, '部分'],
  57: ['自动化', `${DESK}/observed-pages.tsx#AutomationPage`, '已有'],
  58: ['自动化', `${DESK}/automation-form.tsx`, '部分'],
  59: ['自动化', `/.sage/playbook run + automation`, '部分'],
  60: ['自动化', `${DESK}/automation-runs-panel.tsx`, '部分'],
  61: ['通知中心', `${DESK}/notification-center-page.tsx`, '已有'],
  62: ['用量与账单', `${DESK}/usage-billing-page.tsx`, '部分'],
  63: ['用量与账单', `${DESK}/usage-billing-page.tsx`, '部分'],
  64: ['用量与账单', `账单列表(待核)`, '部分'],
  65: ['用量与账单', `加购跳转官网(待核)`, '部分'],
  66: ['用量与账单', `账单详情(待核)`, '部分'],
  67: ['账号与设置', `${DESK}/settings-view.tsx#profile`, '部分'],
  68: ['账号与设置', `${DESK}/settings-view.tsx#appearance`, '已有'],
  69: ['账号与设置', `通知设置(待核 device-preferences)`, '部分'],
  70: ['账号与设置', `记忆设置(待核)`, '部分'],
  71: ['账号与设置', `${DESK}/settings-voice-and-shortcuts.tsx#shortcuts`, '已有'],
  72: ['账号与设置', `${DESK}/settings-models-pane.tsx`, '已有'],
  73: ['账号与设置', `${DESK}/settings-view.tsx#extensions`, '部分'],
  74: ['账号与设置', `${DESK}/settings-view.tsx#security`, '部分'],
  75: ['账号与设置', `${DESK}/settings-view.tsx#enterprise-members`, '部分'],
  76: ['账号与设置', `${DESK}/settings-view.tsx#enterprise-quota`, '部分'],
  77: ['账号与设置', `${DESK}/settings-view.tsx#enterprise-policy`, '部分'],
  78: ['账号与设置', `${DESK}/settings-view.tsx#enterprise-offboarding`, '部分'],
  79: ['账号与设置', `${DESK}/settings-view.tsx#diagnostics`, '已有'],
  80: ['账号与设置', `风格选择(data-sage-style)`, '已有'],
  81: ['账号与设置', `icon-appearance/file-icons 偏好`, '部分'],
  82: ['shared', `确认弹窗/撤销条(散见各页)`, '部分'],
  83: ['shared', `空/加载/错误/无权限 态(散见各页)`, '部分'],
}
// 变体帧继承 variant_of 的映射
const screensRows = parseCsv('screens.csv')
const header = screensRows[0]
const rows = screensRows.slice(1)
const byId = new Map(rows.map((r) => [r[0], r]))
const variantOfIdx = header.indexOf('variant_of')
for (const r of rows) {
  const seq = Number(r[1])
  let map = SCREEN_MAP[seq]
  if (!map && r[7] !== 'base' && r[variantOfIdx]) {
    const base = byId.get(r[variantOfIdx])
    if (base) map = SCREEN_MAP[Number(base[1])]
  }
  if (map) {
    r[10] = map[0]       // page_key
    r[11] = map[1]       // code_entry
    r[12] = map[2]       // category
    r[13] = '已映射'
  } else {
    r[13] = '未映射'
  }
}
writeCsv('screens.csv', header, rows)

// ---------- styles.csv：颜色 -> theme token ----------
// 解析 theme-tokens.ts 提取 name->hex（按 light/dark/overlay）
const tt = fs.readFileSync(path.join(SHELL, 'product/theme-tokens.ts'), 'utf8')
const tokenHex = new Map() // hex(lower) -> [tokenName@scope]
const blockRe = /(LIGHT|DARK)_THEME_TOKENS|SHARP_ELECTRIC|FASHION_EDITORIAL|COMFORTABLE_LEGIBLE|MINIMAL_FOCUS|DARK_MODE_STYLE/g
// 简化：全文找 `name: '#hex'` 与所属对象
const objBlocks = [...tt.matchAll(/const (\w+)(?::[^=]+)? = (?:Object\.freeze\()?\{([\s\S]*?)\}\)?;/g)]
for (const [, objName, body] of objBlocks) {
  const scope = objName.includes('LIGHT') ? 'light' : objName.includes('DARK_THEME') ? 'dark'
    : objName === 'SHARP_ELECTRIC' ? 'sharp-electric' : objName === 'FASHION_EDITORIAL' ? 'fashion-editorial'
    : objName === 'COMFORTABLE_LEGIBLE' ? 'comfortable-legible' : objName === 'MINIMAL_FOCUS' ? 'minimal-focus'
    : objName === 'DARK_MODE_STYLE' ? 'dark-style' : null
  if (!scope) continue
  for (const m of body.matchAll(/'?([\w-]+)'?:\s*'(#[0-9a-fA-F]{6,8})'/g)) {
    const hex = m[2].toLowerCase()
    if (!tokenHex.has(hex)) tokenHex.set(hex, [])
    tokenHex.get(hex).push(`${m[1]}@${scope}`)
  }
}
const normHex = (sig) => {
  const m = /^#([0-9a-fA-F]{6})([0-9a-fA-F]{2})?$/.exec(sig)
  if (!m) return null
  const a = m[2]
  if (a && a.toLowerCase() !== 'ff') return sig.toLowerCase()
  return `#${m[1].toLowerCase()}`
}
const stylesRows = parseCsv('styles.csv')
const sHead = stylesRows[0]
const sRows = stylesRows.slice(1)
const FONT_STACK = /-apple-system|PingFang|Microsoft YaHei|Segoe UI|sans-serif|serif|monospace|Georgia|Songti|SimSun|Noto Serif/i
for (const r of sRows) {
  const kind = r[1], sig = r[2]
  if (kind === 'color') {
    const hex = normHex(sig)
    const hits = hex ? tokenHex.get(hex) : null
    if (hits && hits.length) {
      r[9] = hits.slice(0, 3).join(';')
      r[10] = '一致-已有token'
    } else {
      r[10] = '缺失-token'
    }
  } else if (kind === 'gradient') {
    r[10] = '问我-渐变无token对应'
  } else if (kind === 'font') {
    const fam = sig.split('|')[0] ?? ''
    if (FONT_STACK.test(fam)) { r[9] = 'system-font-stack'; r[10] = '一致-已有字体栈' }
    else { r[10] = '缺失-字体' }
  } else if (kind === 'effect') {
    r[9] = 'shadow token 候选'; r[10] = '待第3步核对'
  } else if (kind === 'radius') {
    const v = sig.replace(/\D/g, '')
    r[9] = `radius:${v || '?'}px`; r[10] = '待第3步核对'
  }
}
writeCsv('styles.csv', sHead, sRows)

// ---------- components.csv：簇 -> 代码组件 ----------
const COMP_MAP = [
  [/sidebar/i, 'desktop-sidebar-shell.tsx#Sidebar'],
  [/definition/i, 'definition-list 标记(各页复用)'],
  [/table/i, 'table 样式(styles-*.ts)'],
  [/heading/i, '标题排版(token+样式)'],
  [/list/i, '列表行(各页)'],
  [/link/i, '链接样式'],
]
const cRaw = parseCsv('components.csv')
const cHead = cRaw[0].concat(['code_component'])
const cRows = cRaw.slice(1)
const compCount = {}
for (const r of cRows) {
  const [kind, name] = [r[4], r[3]]
  let target = ''
  if (kind === 'nav-item/button') target = 'Sidebar 导航行 / .text-button / .send-button'
  else if (kind === 'sidebar') target = 'desktop-sidebar-shell.tsx#Sidebar'
  else if (/^(Container|Main Content|Instance|Frame|Group|Section|.*:margin|.*:align)/.test(name)) target = '布局容器原语(styles-*.ts)'
  else if (/^(Text|Italic Text|Small|Bold Text)/.test(name)) target = '排版原语(token 字体栈)'
  else if (/^(Image|Image:)/.test(name)) target = 'icons.tsx#Icon / 图片资源'
  else if (/^(Table|Table Cell|Table Row)/.test(name)) target = '表格样式(styles-*.ts)'
  else {
    for (const [re, t] of COMP_MAP) if (re.test(name)) { target = t; break }
    if (!target) target = kind === 'widget' || kind === 'card' ? `通用卡片/控件(第5步按屏挂接)` : '待第3步按簇定性'
  }
  compCount[target] = (compCount[target] ?? 0) + 1
  r[11] = target === '待第3步按簇定性' ? '待映射' : '已映射'
  r[12] = target
}
writeCsv('components.csv', cHead, cRows)

// ---------- data.csv：行 -> 候选实体/字段；chrome -> 排除 ----------
// 屏 -> 数据域
const DOMAIN = {}
const fill = (seqs, domain) => seqs.forEach((s) => { DOMAIN[s] = domain })
fill([1, 2], 'account')
fill([3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 23], 'session')
fill([15, 20], 'matterList')
fill([16, 17, 18, 19, 24, 25], 'workspace')
fill([21, 22], 'playbook')
fill([26], 'search')
fill([27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38], 'expert')
fill([39, 40, 41, 42], 'knowledge')
fill([43, 44, 45, 46], 'extension')
fill([47, 48, 49, 50, 51, 52, 53], 'inbox')
fill([54, 55, 56], 'deliverable')
fill([57, 58, 59, 60], 'automation')
fill([61], 'notification')
fill([62, 63, 64, 65, 66], 'billing')
fill([67, 68, 69, 70, 71, 72, 73, 74, 81], 'settings')
fill([75, 76, 77, 78], 'enterprise')
fill([79, 80], 'settings')
fill([82, 83], 'shared')
// 变体帧域继承：每组 3 帧 = 新建任务/工作区/任务详情 -> session/workspace/session
const BASE3 = [3, 16, 5]
for (const s of [...Array(15).keys()].map((i) => 84 + i).concat([...Array(6).keys()].map((i) => 99 + i))) {
  const base = BASE3[(s - (s < 99 ? 84 : 99)) % 3]
  DOMAIN[s] = DOMAIN[base]
}

const FIELD_BY_PATTERN = {
  datetime: 'createdAt/updatedAt 系', count: 'count/total/unread 系', currency: 'amount/credits/price 系',
  percent: 'percent/ratio 系', status: 'status/lifecycle/state 系', contact: 'email 系',
  version: 'version 系', bytes: 'sizeBytes 系',
}
const ENTITY_BY_DOMAIN = {
  account: 'Account/AuthStatus', session: 'BusinessMatter/Session', matterList: 'MatterListItem',
  workspace: 'Workspace', playbook: 'Playbook', search: 'SearchResult', expert: 'Expert/ExpertTeam',
  knowledge: 'KnowledgeBase/KnowledgeItem', extension: 'Extension/Skill/Connector', inbox: 'InboxItem/MatterListItem',
  deliverable: 'Artifact/Deliverable', automation: 'AutomationRule/AutomationRun', notification: 'Notification',
  billing: 'UsageRecord/BillingInvoice/Quota', settings: 'DevicePreference/SettingsLeaf',
  enterprise: 'EnterpriseMember/QuotaPolicy', shared: '共享组件状态',
}
const CHROME_WORDS = new Set(['新任务', '搜索', '专家', '知识中心', '扩展', '收件', '成果', '自动化', '进行中', '工作区', '全部任务', '账号与设置', '更新', '⌘N', '⌘K', '⌘⇧T', '⌘⇧G', '⌘,', '⌘/', '⌘\\', 'G I', 'Esc', '发送', '发送任务', '登录', '退出登录', '登录 Sage', '使用 Google 账号继续'])
const dRows = parseCsv('data.csv')
const dHead = dRows[0]
const dData = dRows.slice(1)
const seqOfScreen = (sid) => Number(sid.slice(1))
let chrome = 0, mapped = 0
for (const r of dData) {
  const screenSeq = seqOfScreen(r[1])
  const domain = DOMAIN[screenSeq] ?? 'unknown'
  const text = r[4]
  const chain = r[3] ?? ''
  const isChrome = CHROME_WORDS.has(text.trim()) || (/^(Sidebar|shell-topline)/.test(chain) && CHROME_WORDS.has(text.trim()))
  if (isChrome) {
    r[9] = '排除-静态文案'
    chrome++
    continue
  }
  r[7] = ENTITY_BY_DOMAIN[domain] ?? domain
  r[8] = FIELD_BY_PATTERN[r[5]] ?? ''
  r[9] = '待映射-候选'
  mapped++
}
writeCsv('data.csv', dHead, dData)

// ---------- extra.csv：代码有、Figma 无 ----------
const extraRows = [
  ['X-001', 'page', '协作', 'collaboration-page.tsx + Page 联合', 'Figma 20 节无协作屏；ADR-0438/计划：并入全部任务筛选', '问我', 'B5-4 mount 未完成，保留待裁决'],
  ['X-002', 'settings-pane', 'voice 语音', 'settings-voice-and-shortcuts.tsx', 'Figma 设置 13 屏无语音页', '问我', ''],
  ['X-003', 'settings-pane', 'task-monitor 任务监控', 'settings-observed.ts', 'Figma 无对应屏', '问我', ''],
  ['X-004', 'settings-pane', 'workspace-index 工作区索引', 'settings-view.tsx', 'Figma 无对应屏', '问我', ''],
  ['X-005', 'settings-pane', 'connections 连接', 'settings-view.tsx', 'Figma 无对应屏（扩展详情与连接 S046 部分覆盖）', '问我', ''],
  ['X-006', 'settings-pane', 'archived-tasks 已归档', 'settings-view.tsx', 'Figma 无对应屏', '问我', ''],
  ['X-007', 'settings-pane', 'audit-ledger 审计与账本', 'ledger-pane.tsx', 'Figma 无对应屏', '问我', ''],
  ['X-008', 'settings-pane', 'general 常规', 'settings-view.tsx', 'Figma 无对应屏', '问我', ''],
  ['X-009', 'page', 'mobile 移动端', 'mobile-page.tsx', 'Figma 无移动端屏（仅设置内提及手机 App）', '问我', ''],
  ['X-010', 'component', 'siteTemplates 站点模板', 'desktop-composer + site-templates', 'Figma 新建任务屏未见站点模板入口', '问我', 'ADR-0448 已删站点/运行模式壳层词，模板能力是否保留待裁决'],
  ['X-011', 'interface', 'collaboration 写接口 /.sage/collaboration', 'appservice route-skeleton', 'Figma 无协作屏', '问我', '随 X-001'],
  ['X-012', 'interface', 'matter-groups /.sage/matter-groups', 'appservice route-skeleton', 'Figma 无任务分组屏', '问我', ''],
  ['X-013', 'interface', 'edit-drafts /.sage/edit-drafts/*', 'appservice route-skeleton', 'Figma 编辑消息屏 S011 覆盖会话内编辑，文件级 edit-draft 未见', '问我', ''],
  ['X-014', 'interface', 'side-chats /.sage/side-chats', 'appservice route-skeleton', 'Figma S009 侧聊屏覆盖', '保留', '有对应屏'],
  ['X-015', 'component', 'diagnostics-export-section', 'diagnostics-export-section.tsx', 'Figma 帮助与诊断 S079 覆盖', '保留', ''],
]
writeCsv('extra.csv', ['extra_id', 'kind', 'name', 'code_location', 'figma_absence', 'decision', 'note'], extraRows)

// ---------- 汇总 ----------
const catCount = {}
for (const r of rows) catCount[r[12]] = (catCount[r[12]] ?? 0) + 1
const styleStat = { token: 0, missing: 0, ask: 0, pending: 0 }
for (const r of sRows) {
  if (r[10] === '一致-已有token' || r[10] === '一致-已有字体栈') styleStat.token++
  else if (r[10] === '缺失-token' || r[10] === '缺失-字体') styleStat.missing++
  else if (r[10]?.startsWith('问我')) styleStat.ask++
  else styleStat.pending++
}
console.log(JSON.stringify({
  screens_category: catCount,
  screens_unmapped: rows.filter((r) => r[13] === '未映射').length,
  styles: styleStat,
  components_targets: Object.keys(compCount).length,
  data: { total: dData.length, chrome_excluded: chrome, candidates: mapped },
  extra: extraRows.length,
}, null, 1))
