#!/usr/bin/env node
/**
 * 进度分类台账（docs/specs/sage-product-progress-taxonomy.json）与 tracked 矩阵的一致性门禁。
 *
 * 为什么需要它：台账是飞书读投影的三级分类唯一来源。它一旦与矩阵脱节，
 * 同步脚本会把「未分类行」静默丢掉（脚本已 fail closed），或者把错的分类灌进表里——
 * 而表本身不持有任何原创事实，所以错分类不会在表里显形，只会让读数骗人。
 *
 * 判据：
 * 1. 台账恰好覆盖矩阵的 206 个 sourceStateId，不重不漏不外部。
 * 2. 每行只有 l1/l2/l3 三个非空字符串字段，不多不少。
 * 3. 三级层级自洽：同一 l2 只能挂一个 l1；同一 l3 只能挂一个 l2。
 * 4. overrides 里每条 ref 必须在矩阵中存在。
 * 5. source 指向 tracked 矩阵路径。
 */
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const TAXONOMY_REL_PATH = 'docs/specs/sage-product-progress-taxonomy.json'
export const MATRIX_REL_PATH = 'docs/specs/2026-09-27-sanbao-to-sage-ui-state-map.json'

const FIELDS = ['l1', 'l2', 'l3']

function readJson(repoRoot, rel) {
  return JSON.parse(readFileSync(join(repoRoot, rel), 'utf8'))
}

function push(issues, code, subject, detail) {
  issues.push({ code, subject, detail })
}

export function validateTaxonomy({ repoRoot, taxonomy, matrix, ledger: ledgerArg } = {}) {
  const root = repoRoot ?? resolve(fileURLToPath(import.meta.url), '..', '..', '..')
  const ledger = ledgerArg ?? taxonomy ?? readJson(root, TAXONOMY_REL_PATH)
  const tracked = matrix ?? readJson(root, MATRIX_REL_PATH)
  const issues = []

  if (ledger.kind !== 'sage.product-progress-taxonomy')
    push(issues, 'kind', null, `${ledger.kind ?? '<missing>'}`)
  if (ledger.source !== MATRIX_REL_PATH)
    push(issues, 'source-ref', null, `${ledger.source ?? '<missing>'}`)

  const entries = ledger.entries ?? {}
  const matrixIds = new Set(tracked.states.map(state => state.sourceStateId))
  const ledgerIds = new Set(Object.keys(entries))

  for (const id of matrixIds) {
    if (!ledgerIds.has(id)) push(issues, 'missing-classification', id, '矩阵行在台账里没有分类')
  }
  for (const id of ledgerIds) {
    if (!matrixIds.has(id)) push(issues, 'external-classification', id, '台账行不在矩阵里')
  }

  const l2ToL1 = new Map()
  const l3ToL2 = new Map()
  for (const [id, entry] of Object.entries(entries)) {
    const keys = Object.keys(entry ?? {}).sort()
    if (keys.join(',') !== FIELDS.join(',')) {
      push(issues, 'entry-shape', id, `期望 l1,l2,l3；实际 ${keys.join(',') || '<empty>'}`)
      continue
    }
    for (const field of FIELDS) {
      const value = entry[field]
      if (typeof value !== 'string' || value.trim() === '') {
        push(issues, 'entry-empty', id, `${field} 为空或非字符串`)
      }
    }
    if (typeof entry.l2 === 'string' && typeof entry.l1 === 'string') {
      const seen = l2ToL1.get(entry.l2)
      if (seen === undefined) l2ToL1.set(entry.l2, entry.l1)
      else if (seen !== entry.l1) push(issues, 'l2-cross-l1', id, `${entry.l2} 同时挂在 ${seen} 与 ${entry.l1}`)
    }
    if (typeof entry.l3 === 'string' && typeof entry.l2 === 'string') {
      const seen = l3ToL2.get(entry.l3)
      if (seen === undefined) l3ToL2.set(entry.l3, entry.l2)
      else if (seen !== entry.l2) push(issues, 'l3-cross-l2', id, `${entry.l3} 同时挂在 ${seen} 与 ${entry.l2}`)
    }
  }

  for (const override of ledger.overrides ?? []) {
    if (!matrixIds.has(override.ref)) push(issues, 'override-unknown-ref', override.ref, 'override 指向的矩阵行不存在')
  }

  return issues
}

export function describeTaxonomy(ledger) {
  const entries = Object.values(ledger.entries ?? {})
  return {
    rows: entries.length,
    l1: new Set(entries.map(e => e.l1)).size,
    l2: new Set(entries.map(e => e.l2)).size,
    l3: new Set(entries.map(e => e.l3)).size,
  }
}
