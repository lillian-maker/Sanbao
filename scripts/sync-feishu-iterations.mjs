#!/usr/bin/env node
/**
 * 把 docs/plans/agent-modules.json 同步到飞书「迭代记录」表。
 *
 * 为什么需要它：事项进度表记的是页面完成度，回答不了「这一版加了什么能力」。迭代记录表
 * 由本脚本按 id upsert，表本身不是事实源——仓库里的 JSON 才是（一份事实一个家）。
 *
 * 用法：
 *   FEISHU_APP_ID=... FEISHU_APP_SECRET=... FEISHU_BITABLE_APP_TOKEN=... \
 *     node scripts/sync-feishu-iterations.mjs [--dry-run]
 *
 * 退出码：0 = 已同步或 dry-run；1 = 失败；2 = 用法或凭证错误。
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const MODULES_PATH = join(here, '..', 'docs', 'plans', 'agent-modules.json')
const TABLE_ID = process.env.FEISHU_ITERATION_TABLE_ID || 'tblKykRl8CD9tsp9'
const COLUMNS = [
  ['编号', 'id'], ['能力', 'name'], ['功能是什么', 'what'], ['有什么用', 'why'],
  ['场景', 'scenario'], ['状态', 'status'], ['引入版本', 'version'], ['提交', 'commits'], ['验收证据', 'evidence'],
]

const api = async (path, init, token) => {
  const response = await fetch(`https://open.feishu.cn/open-apis${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...(token === undefined ? {} : { authorization: `Bearer ${token}` }), ...(init?.headers ?? {}) },
  })
  return response.json()
}

async function main(argv) {
  const dryRun = argv.includes('--dry-run')
  const unknown = argv.filter((a) => a !== '--dry-run')
  if (unknown.length > 0) { process.stderr.write(`未知参数：${unknown.join(' ')}\n`); return 2 }
  const appId = process.env.FEISHU_APP_ID
  const appSecret = process.env.FEISHU_APP_SECRET
  const appToken = process.env.FEISHU_BITABLE_APP_TOKEN
  if (!appId || !appSecret || !appToken) { process.stderr.write('缺少 FEISHU_APP_ID / FEISHU_APP_SECRET / FEISHU_BITABLE_APP_TOKEN\n'); return 2 }

  const modules = JSON.parse(readFileSync(MODULES_PATH, 'utf8')).modules
  if (!Array.isArray(modules) || modules.length === 0) { process.stderr.write('agent-modules.json 没有 modules\n'); return 2 }

  if (dryRun) {
    process.stdout.write(`dry-run：${String(modules.length)} 条 → 表 ${TABLE_ID}\n`)
    return 0
  }

  const tokenRes = await api('/auth/v3/tenant_access_token/internal', { method: 'POST', body: JSON.stringify({ app_id: appId, app_secret: appSecret }) })
  if (tokenRes.code !== 0) { process.stderr.write(`取 token 失败：${String(tokenRes.code)} ${String(tokenRes.msg)}\n`); return 1 }
  const token = tokenRes.tenant_access_token

  const listed = await api(`/bitable/v1/apps/${appToken}/tables/${TABLE_ID}/records?page_size=100`, undefined, token)
  if (listed.code !== 0) { process.stderr.write(`读表失败：${String(listed.code)} ${String(listed.msg)}\n`); return 1 }
  const existing = new Map()
  for (const item of listed.data.items) {
    const id = item.fields['编号']
    if (typeof id === 'string') existing.set(id, item.record_id)
  }

  const toCreate = []
  const toUpdate = []
  for (const module of modules) {
    const fields = Object.fromEntries(COLUMNS.map(([column, key]) => [column, String(module[key] ?? '')]))
    const recordId = existing.get(module.id)
    if (recordId === undefined) toCreate.push({ fields })
    else toUpdate.push({ record_id: recordId, fields })
    existing.delete(module.id)
  }

  if (toUpdate.length > 0) {
    const updated = await api(`/bitable/v1/apps/${appToken}/tables/${TABLE_ID}/records/batch_update`, { method: 'POST', body: JSON.stringify({ records: toUpdate }) }, token)
    if (updated.code !== 0) { process.stderr.write(`更新失败：${String(updated.code)} ${String(updated.msg)}\n`); return 1 }
  }
  if (toCreate.length > 0) {
    const created = await api(`/bitable/v1/apps/${appToken}/tables/${TABLE_ID}/records/batch_create`, { method: 'POST', body: JSON.stringify({ records: toCreate }) }, token)
    if (created.code !== 0) { process.stderr.write(`新增失败：${String(created.code)} ${String(created.msg)}\n`); return 1 }
  }
  process.stdout.write(`迭代记录：更新 ${String(toUpdate.length)} 新增 ${String(toCreate.length)} 未变 ${String(existing.size)}\n`)
  return 0
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main(process.argv.slice(2)).then((code) => process.exit(code)).catch((error) => { process.stderr.write(`${String(error)}\n`); process.exit(1) })
}
