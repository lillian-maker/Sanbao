#!/usr/bin/env node
/**
 * 把一轮进度同步的结果作为富文本消息推到飞书群。
 *
 * 为什么需要它：多维表格是读数，群消息是通知。两者不是同一件事——
 * 每天没人会打开表逐行看，但群里的三行总结会被看到。
 * 这个脚本只读矩阵与台账，不写任何仓库文件，也不写表（表由 sync-feishu-progress 负责）。
 *
 * 用法：
 *   FEISHU_APP_ID=... FEISHU_APP_SECRET=... FEISHU_CHAT_ID=... node scripts/notify-feishu-progress.mjs [--dry-run]
 *
 * 环境变量：
 *   FEISHU_APP_ID / FEISHU_APP_SECRET   必填（凭证不落仓库）
 *   FEISHU_CHAT_ID                      必填，目标群 chat_id
 *
 * 退出码：0 = 已发送或 dry-run；1 = 失败；2 = 用法或凭证错误。
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { buildDesiredRows } from './sync-feishu-progress.mjs'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const MATRIX_REL = 'docs/specs/2026-09-27-sanbao-to-sage-ui-state-map.json'
const TAXONOMY_REL = 'docs/specs/sage-product-progress-taxonomy.json'
const DIMENSIONS = ['ui', 'applicationService', 'hostIntegration', 'electronAcceptance', 'visualAcceptance']

const readJson = (rel) => JSON.parse(readFileSync(join(repoRoot, rel), 'utf8'))

const DIMENSION_LABEL = {
  ui: 'UI',
  applicationService: '应用服务',
  hostIntegration: 'Host 接入',
  electronAcceptance: '桌面验收',
  visualAcceptance: '视觉验收',
}

/** 单维在 required 行上的读数。整行 N/A 与该维自身 N/A（ADR-0379 D2 / ADR-0380）均不进分母。 */
export function dimensionReading(matrix, dimension) {
  const required = matrix.states.filter(state =>
    state.delivery?.applicability === 'required'
    && state.delivery?.[dimension]?.status !== 'not-applicable')
  const verified = required.filter(state => state.delivery?.[dimension]?.status === 'verified').length
  return { verified, required: required.length }
}

/**
 * 总结消息的正文行。纯函数，便于单测；不读环境变量、不发请求。
 * 只陈述矩阵与台账里有的事实，不写推断。
 */
export function buildSummaryLines(matrix, taxonomy) {
  const { rows } = buildDesiredRows(matrix, taxonomy)
  const status = {}
  for (const row of rows) status[row['完成状态']] = (status[row['完成状态']] ?? 0) + 1

  const required = matrix.states.filter(state => state.delivery?.applicability === 'required')
  const integrated = required.filter(state => state.delivery?.integrationStatus === 'integrated').length
  const pct = required.length === 0 ? '0.0' : ((integrated / required.length) * 100).toFixed(1)

  const dims = DIMENSIONS.map(dimension => {
    const { verified, required: total } = dimensionReading(matrix, dimension)
    return `${DIMENSION_LABEL[dimension]} ${verified}/${total}`
  }).join(' · ')

  const blocking = rows.filter(row => row['完成状态'] === '阻塞')
  const pending = rows.filter(row => row['完成状态'] === '待展开')

  const lines = [
    `【Sage 进度】required ${required.length} 行 · integrated ${integrated}/${required.length}（${pct}%）`,
    `状态分布：已完成 ${status['已完成'] ?? 0} · 待展开 ${status['待展开'] ?? 0} · 不适用 ${status['不适用'] ?? 0} · 阻塞 ${blocking.length}`,
    `五维读数：${dims}`,
    pending.length > 0
      ? `待展开：${pending.length} 条组级占位（ADR-0379 D1 不进 required 分母）`
      : '待展开：0 条',
    blocking.length > 0 ? `阻塞：${blocking.length} 条` : '阻塞：0 条',
  ]
  return lines
}

async function tenantToken(appId, appSecret) {
  const res = await fetch('https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ app_id: appId, app_secret: appSecret }),
  })
  const json = await res.json()
  if (json.code !== 0) throw new Error(`取 token 失败：code=${json.code} msg=${json.msg}`)
  return json.tenant_access_token
}

async function sendText(token, chatId, text) {
  const res = await fetch('https://open.feishu.cn/open-apis/im/v1/messages?receive_id_type=chat_id', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ receive_id: chatId, msg_type: 'text', content: JSON.stringify({ text }) }),
  })
  const json = await res.json()
  if (json.code !== 0) throw new Error(`发送失败：code=${json.code} msg=${json.msg}`)
  return json.data?.message_id
}

async function main(argv) {
  const dryRun = argv.includes('--dry-run')
  const unknown = argv.filter(a => a !== '--dry-run')
  if (unknown.length) { process.stderr.write(`未知参数：${unknown.join(' ')}\n`); return 2 }

  const lines = buildSummaryLines(readJson(MATRIX_REL), readJson(TAXONOMY_REL))
  const text = lines.join('\n')

  if (dryRun) {
    process.stdout.write(`${text}\n`)
    return 0
  }

  const appId = process.env.FEISHU_APP_ID
  const appSecret = process.env.FEISHU_APP_SECRET
  const chatId = process.env.FEISHU_CHAT_ID
  if (!appId || !appSecret || !chatId) {
    process.stderr.write('缺少 FEISHU_APP_ID / FEISHU_APP_SECRET / FEISHU_CHAT_ID\n')
    return 2
  }

  const token = await tenantToken(appId, appSecret)
  const messageId = await sendText(token, chatId, text)
  process.stdout.write(`已推送群消息 message_id=${messageId}\n`)
  return 0
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main(process.argv.slice(2)).then(code => process.exit(code)).catch(err => {
    process.stderr.write(`${err.message}\n`)
    process.exit(1)
  })
}
