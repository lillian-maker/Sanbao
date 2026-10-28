#!/usr/bin/env node
/**
 * 把 tracked 矩阵投影到飞书多维表格（按「事项ID」幂等 upsert）。
 *
 * 为什么需要它：矩阵是唯一权威源，飞书表只是读投影。没有同步时，表会在半天内过期——
 * 2026-10-25 一天内 integrated 就从 130 涨到 148。
 *
 * 一条事实一个家：分类归属在 docs/specs/sage-product-progress-taxonomy.json，
 * 状态/证据/票据从矩阵现取；飞书表不持有任何原创事实，只有投影。
 *
 * 用法：
 *   FEISHU_APP_ID=... FEISHU_APP_SECRET=... node scripts/sync-feishu-progress.mjs [--dry-run] [--prune]
 *
 * 环境变量：
 *   FEISHU_APP_ID / FEISHU_APP_SECRET        必填（凭证不落仓库）
 *   FEISHU_BITABLE_APP_TOKEN / _TABLE_ID     可选，缺省用已建表的 token
 *
 * 退出码：0 = 同步成功或无可同步；1 = 失败；2 = 用法错误。
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const MATRIX_REL = 'docs/specs/2026-09-27-sanbao-to-sage-ui-state-map.json'
const TAXONOMY_REL = 'docs/specs/sage-product-progress-taxonomy.json'
const DEFAULT_APP_TOKEN = 'D1pubUrX7atU3CsXzzMcNTGZnJc'
const DEFAULT_TABLE_ID = 'tblMzipdQYQyEwYw'
const BATCH = 100
const DIMENSIONS = ['ui', 'applicationService', 'hostIntegration', 'electronAcceptance', 'visualAcceptance']
const ISO_DATE = /20\d{2}-\d{2}-\d{2}/

const readJson = (rel) => JSON.parse(readFileSync(join(repoRoot, rel), 'utf8'))

/**
 * 矩阵行 → 完成状态。与矩阵 integrationStatus 同词汇，不另造词。
 *
 * 伞行（applicability=unreviewed 且 id 以 .scope.unexpanded 结尾）单独记「待展开」：
 * 它们的 applicationService 一律 blocked，但那是「组未展开、没有叶可派」的结构状态，
 * 不是交付被卡住。按 ADR-0379 D1，伞行不进 required 分母——
 * 把它们报成「阻塞」会让 55 行占位冒充满屏 P0 阻塞项。
 */
export function deriveStatus(row) {
  const d = row.delivery ?? {}
  if (d.integrationStatus === 'integrated') return '已完成'
  if (d.integrationStatus === 'not-applicable') return '不适用'
  if (isUnexpandedScope(row)) return '待展开'
  if (d.applicationService?.status === 'blocked') return '阻塞'
  if (DIMENSIONS.some(k => d[k]?.status === 'verified')) return '进行中'
  return '未开始'
}

/** 组级范围占位（ADR-0379 D1）：无自身 UI，核销只能由组内叶状态表达。 */
export function isUnexpandedScope(row) {
  return row.delivery?.applicability === 'unreviewed'
    && typeof row.sourceStateId === 'string'
    && row.sourceStateId.endsWith('.scope.unexpanded')
}

/** 实际完成日期：证据文件名里的最新日期；无证据则 null（不猜）。 */
export function lastEvidenceDate(row) {
  const dates = []
  for (const k of DIMENSIONS) {
    for (const ref of row.delivery?.[k]?.evidenceRefs ?? []) {
      const m = ISO_DATE.exec(ref?.ref ?? '')
      if (m) dates.push(m[0])
    }
  }
  return dates.sort().at(-1) ?? null
}

/**
 * blockerFor：只有「阻塞」行才带 blocker 文本。
 *
 * 已完成行的 blocker 是历史备注（实测 18 行已脱节，例如仍写着「Application Service 仍 blocked」
 * 而该行的 AS 早已 verified）。待展开伞行的 blocker 是「组内有几叶、还差哪叶」的展开说明，
 * 不是阻塞原因——它们也不得被当成 P0 阻塞项导入。
 */
export function blockerFor(status, row) {
  return status === '阻塞' ? (row.delivery?.blockers ?? []).join('') || null : null
}

export function evidenceFor(row) {
  const set = new Set()
  for (const k of DIMENSIONS) for (const ref of row.delivery?.[k]?.evidenceRefs ?? []) {
    if (ref?.ref) set.add(ref.ref)
  }
  const tracked = [...set].slice(0, 12).join('\n')
  // An umbrella row answers a different question than a leaf: not "what proves this is done"
  // (it cannot be done — it carries no UI of its own) but "how big is this group and what is
  // blocking it". Its ui dimension can be verified by derivation from leaves, so sorting by
  // evidence would surface test paths and bury the tier. 2026-10-27: 37 of 55 umbrellas showed
  // test paths instead of their tier for exactly this reason.
  if (isUnexpandedScope(row)) return row.legacyUi00Review?.rationale ?? tracked
  if (tracked !== '') return tracked
  // A row with no tracked evidence still has something to say when it is deferred: the reason it
  // is deferred. Putting it here (not in 阻塞原因) keeps the two facts apart — 阻塞原因 answers
  // "what stops this row", while a deferral answers "why we are not doing it yet".
  return row.legacyUi00Review?.rationale ?? null
}

const dateMs = (iso) => (iso ? new Date(`${iso}T00:00:00+08:00`).getTime() : null)

/** 矩阵 + 台账 → 目标记录（18 字段）。unclassified 行不静默丢弃，交调用方报错。 */
export function buildDesiredRows(matrix, taxonomy) {
  const rows = []
  const unclassified = []
  for (const state of matrix.states) {
    const cls = taxonomy.entries[state.sourceStateId]
    if (!cls) { unclassified.push(state.sourceStateId); continue }
    const status = deriveStatus(state)
    const done = lastEvidenceDate(state)
    rows.push({
      '事项ID': state.sourceStateId,
      '一级分类': cls.l1,
      '二级分类': cls.l2,
      '三级分类': cls.l3,
      '事项明细': state.source.title,
      '完成状态': status,
      '优先级': status === '阻塞' ? 'P0' : status === '不适用' || status === '待展开' ? 'P3' : 'P2',
      '预计完成日期': null, // 仓库无此事实，留空待人填
      '实际完成日期': dateMs(done),
      'UI 状态': state.delivery?.ui?.status ?? null,
      '应用服务状态': state.delivery?.applicationService?.status ?? null,
      'Host 接入状态': state.delivery?.hostIntegration?.status ?? null,
      '桌面验收状态': state.delivery?.electronAcceptance?.status ?? null,
      '视觉验收状态': state.delivery?.visualAcceptance?.status ?? null,
      '归属票据': state.delivery?.ownerTicket ?? null,
      '阻塞原因': blockerFor(status, state),
      '实现与证据': evidenceFor(state),
      '最后同步': Date.now(),
    })
  }
  return { rows, unclassified }
}

/** 飞书读回的文本字段可能是富文本段数组；统一成字符串再比较。 */
function normalizeValue(v) {
  if (v === undefined || v === null || v === '') return null
  if (Array.isArray(v)) {
    const text = v.map(s => (typeof s === 'string' ? s : s?.text ?? '')).join('')
    return text === '' ? null : text
  }
  return v
}

export function normalizeRecord(fields) {
  const out = {}
  for (const key of Object.keys(fields)) out[key] = normalizeValue(fields[key])
  return out
}

/** 三方分类：create / update / unchanged。比较只看我们拥有的 18 个键。 */
export function diffRows(desired, existing) {
  const byId = new Map(existing.map(r => [normalizeValue(r.fields?.['事项ID']), r]))
  const create = []
  const update = []
  let unchanged = 0
  const desiredIds = new Set()
  for (const row of desired) {
    desiredIds.add(row['事项ID'])
    const found = byId.get(row['事项ID'])
    if (!found) { create.push(row); continue }
    const current = normalizeRecord(found.fields ?? {})
    const same = Object.keys(row).every(k => {
      const a = row[k]
      const b = current[k] ?? null
      if (k === '最后同步') return true // 时间戳不参与相等判断，否则每轮都算变更
      if (k === '实际完成日期') return (a ?? null) === (b ?? null)
      return (a ?? null) === (b ?? null)
    })
    if (same) unchanged += 1
    else update.push({ recordId: found.record_id, fields: row })
  }
  const stale = existing
    .filter(r => !desiredIds.has(normalizeValue(r.fields?.['事项ID'])))
    .map(r => r.record_id)
  return { create, update, unchanged, stale }
}

// ─────────────────────────── 飞书 API ───────────────────────────

async function api(token, method, path, body) {
  const res = await fetch(`https://open.feishu.cn/open-apis${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=utf-8' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const json = await res.json().catch(() => ({ code: -1, msg: 'non-json response' }))
  if (json.code !== 0) throw new Error(`${method} ${path} → code=${json.code} msg=${json.msg}`)
  return json.data
}

async function tenantToken(appId, appSecret) {
  // 这个接口把 token 放在顶层而不是 data 里，不能走 api() 的统一解包。
  const res = await fetch('https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ app_id: appId, app_secret: appSecret }),
  })
  const json = await res.json()
  if (json.code !== 0) throw new Error(`取 token 失败：code=${json.code} msg=${json.msg}`)
  return json.tenant_access_token
}

async function listRecords(token, appToken, tableId) {
  const out = []
  let pageToken = ''
  for (;;) {
    const q = new URLSearchParams({ page_size: '500' })
    if (pageToken) q.set('page_token', pageToken)
    const data = await api(token, 'GET', `/bitable/v1/apps/${appToken}/tables/${tableId}/records?${q}`)
    out.push(...(data.items ?? []))
    if (!data.has_more) break
    pageToken = data.page_token
  }
  return out
}

const chunk = (arr, n) => arr.reduce((acc, x, i) => (i % n ? acc : [...acc, arr.slice(i, i + n)]), [])

async function apply(token, appToken, tableId, diff) {
  for (const part of chunk(diff.create.map(fields => ({ fields })), BATCH)) {
    await api(token, 'POST', `/bitable/v1/apps/${appToken}/tables/${tableId}/records/batch_create`, { records: part })
  }
  for (const part of chunk(diff.update, BATCH)) {
    await api(token, 'POST', `/bitable/v1/apps/${appToken}/tables/${tableId}/records/batch_update`, {
      records: part.map(r => ({ record_id: r.recordId, fields: r.fields })),
    })
  }
}

async function main(argv) {
  const dryRun = argv.includes('--dry-run')
  const prune = argv.includes('--prune')
  const unknown = argv.filter(a => !['--dry-run', '--prune'].includes(a))
  if (unknown.length) { process.stderr.write(`未知参数：${unknown.join(' ')}\n`); return 2 }

  const matrix = readJson(MATRIX_REL)
  const taxonomy = readJson(TAXONOMY_REL)
  const { rows, unclassified } = buildDesiredRows(matrix, taxonomy)
  if (unclassified.length) {
    // 未分类行不得静默丢弃：新行进矩阵但没进台账时，这里必须红。
    process.stderr.write(`台账缺少 ${unclassified.length} 行分类：${unclassified.slice(0, 8).join(', ')}\n`)
    return 1
  }

  const appToken = process.env.FEISHU_BITABLE_APP_TOKEN || DEFAULT_APP_TOKEN
  const tableId = process.env.FEISHU_BITABLE_TABLE_ID || DEFAULT_TABLE_ID

  if (dryRun) {
    process.stdout.write(`dry-run：目标 ${rows.length} 行，表 ${appToken}/${tableId}\n`)
    process.stdout.write(`样例：${JSON.stringify(rows[0], null, 1).slice(0, 400)}\n`)
    return 0
  }

  const appId = process.env.FEISHU_APP_ID
  const appSecret = process.env.FEISHU_APP_SECRET
  if (!appId || !appSecret) { process.stderr.write('缺少 FEISHU_APP_ID / FEISHU_APP_SECRET\n'); return 2 }

  const token = await tenantToken(appId, appSecret)
  const existing = await listRecords(token, appToken, tableId)
  const diff = diffRows(rows, existing)
  process.stdout.write(`现表 ${existing.length} 行 → 目标 ${rows.length} 行：新增 ${diff.create.length} 更新 ${diff.update.length} 未变 ${diff.unchanged} 多余 ${diff.stale.length}\n`)
  await apply(token, appToken, tableId, diff)

  if (prune && diff.stale.length) {
    for (const part of chunk(diff.stale, BATCH)) {
      await api(token, 'POST', `/bitable/v1/apps/${appToken}/tables/${tableId}/records/batch_delete`, { records: part })
    }
    process.stdout.write(`已删除 ${diff.stale.length} 行（--prune）\n`)
  } else if (diff.stale.length) {
    process.stdout.write(`有多余 ${diff.stale.length} 行未删；确认后用 --prune\n`)
  }
  return 0
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main(process.argv.slice(2)).then(code => process.exit(code)).catch(err => {
    process.stderr.write(`${err.message}\n`)
    process.exit(1)
  })
}
