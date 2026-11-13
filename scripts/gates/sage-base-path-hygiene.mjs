/**
 * Sage BASE 的本机路径卫生判据。
 *
 * Tier E 退役后，活动入口只剩 scripts/gate.mjs；历史文档、第三方 provenance
 * 和 legacy fixture 不在本项射程内。当前 Sage、iCloud、恢复集和 worktree
 * 路径不得成为任何活动脚本的默认值。
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export const SAGE_BASE_PATH_FILES = [
  'scripts/gate.mjs',
]

const FORBIDDEN_ACTIVE_PATHS = [
  '/Users/lute/project/Sage',
  '/Users/lute/Library/Mobile Documents/com~apple~CloudDocs/Sage_hub/Sage',
  '/Users/lute/project/Sage-recovery-',
  '/.codex/worktrees/',
]

/**
 * @param {{files: Array<{path: string, text: string}>}} input
 * @returns {{passed: boolean, violations: string[], note: string}}
 */
export function checkSageBasePathHygiene({ files }) {
  const byPath = new Map(files.map((file) => [file.path, file.text]))
  const violations = []

  for (const path of SAGE_BASE_PATH_FILES) {
    const text = byPath.get(path)
    if (text === undefined) {
      violations.push(`${path} 不存在或不可读`)
      continue
    }
    for (const forbidden of FORBIDDEN_ACTIVE_PATHS) {
      if (text.includes(forbidden)) {
        violations.push(`${path} 写死活动路径 ${JSON.stringify(forbidden)}`)
      }
    }
  }

  const gateText = byPath.get('scripts/gate.mjs')
  if (gateText !== undefined && !gateText.includes('fileURLToPath(import.meta.url)')) {
    violations.push('scripts/gate.mjs 必须从 import.meta.url 发现仓根')
  }

  return {
    passed: violations.length === 0,
    violations,
    note: `核对 ${SAGE_BASE_PATH_FILES.length} 个 BASE 活动入口`,
  }
}

/** @param {string} repoRoot */
export function collectSageBasePathFiles(repoRoot) {
  return SAGE_BASE_PATH_FILES.flatMap((path) => {
    const absolute = join(repoRoot, path)
    return existsSync(absolute) ? [{ path, text: readFileSync(absolute, 'utf8') }] : []
  })
}
