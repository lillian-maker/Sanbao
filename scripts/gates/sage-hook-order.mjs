/**
 * sage-hook-order 门禁（P1-T39）。
 *
 * 把 `apps/sage-shell/scripts/check-hook-order.mjs`（P1-T22 的 hooks 顺序检查）接进 gate：
 * 组件内第一个顶层 return 之后出现 hook 调用 = React #300/#310，树会被卸载。一次性修复
 * 不拦复发，所以这条纪律必须有机判据——P-01「把纪律变成机制」。
 *
 * 判据：
 * 1. 脚本对当前 `src/product` 全量扫描必须退出 0（0 violations）。
 * 2. 分母必须非空：0 文件 / 0 组件 = 射程为空，判红而不是通过（P-02 假绿的「没量到」形态）。
 * 3. 退出码与总结行读数必须一致，矛盾即判红。
 * 4. 脚本必须能对注入的违规 fixture 报 1（反向自测见 sage-hook-order.test.mjs）。
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { nodeCommand } from '../lib/real-node.mjs'

const SCRIPT_REL = 'apps/sage-shell/scripts/check-hook-order.mjs'

/** 从脚本 stdout 的总结行解析分母与违规数；解析不出 = 判红（P-02：读不出 ≠ 读到零）。 */
export function parseSummary(stdout) {
  const line = String(stdout ?? '').split('\n').reverse().find((entry) => entry.startsWith('check-hook-order:'))
  if (line === undefined) return undefined
  const matched = /^check-hook-order: (\d+) components scanned in (\d+) files; (\d+) violation\(s\)$/u.exec(line.trim())
  if (matched === null) return undefined
  return {
    components: Number(matched[1]),
    files: Number(matched[2]),
    violations: Number(matched[3]),
  }
}

/** 默认执行器：经 real-node 的 nodeCommand() 起子进程——pnpm 下 process.execPath 是宿主
 *  Electron（ADR-0040），不加 ELECTRON_RUN_AS_NODE 会让子探针「退出 0 且无输出」。argv
 *  数组固定、无 shell、无插值；run 参数仅在自测中替换。 */
function defaultRun(shellRoot) {
  const { command, env } = nodeCommand()
  return spawnSync(command, [join(shellRoot, 'scripts', 'check-hook-order.mjs')], {
    cwd: shellRoot,
    encoding: 'utf8',
    timeout: 120000,
    env,
  })
}

export function checkSageHookOrder({ repoRoot, run = defaultRun }) {
  const scriptPath = join(repoRoot, SCRIPT_REL)
  if (!existsSync(scriptPath)) {
    return { passed: false, violations: [`${SCRIPT_REL} 不存在——hooks 顺序判据的机械面丢失`] }
  }
  const shellRoot = join(repoRoot, 'apps', 'sage-shell')
  const result = run(shellRoot)
  const summary = parseSummary(result.stdout)
  const violations = []
  if (result.error !== undefined) violations.push(`${SCRIPT_REL} 无法执行：${result.error.message}`)
  if (result.status !== 0) {
    const tail = `${result.stdout ?? ''}\n${result.stderr ?? ''}`.trim().split('\n').slice(-8).join(' / ')
    violations.push(`${SCRIPT_REL} 报告违规（退出码 ${String(result.status)}）：${tail}`)
  }
  if (summary === undefined) {
    violations.push(`${SCRIPT_REL} 的总结行缺失或格式漂移——读数不可信，判红（P-02）`)
  } else {
    if (summary.files === 0 || summary.components === 0) {
      violations.push(`${SCRIPT_REL} 扫到 ${String(summary.files)} 文件 / ${String(summary.components)} 组件——射程为空不是通过（P-02）`)
    }
    if (result.status === 0 && summary.violations !== 0) {
      violations.push(`${SCRIPT_REL} 退出 0 但总结行报 ${String(summary.violations)} 个违规——退出码与读数矛盾，判红`)
    }
  }
  return { passed: violations.length === 0, violations }
}

/** 自测用：从磁盘读脚本文本（确认可执行契约仍在），不执行。 */
export function readHookOrderScript(repoRoot) {
  return readFileSync(join(repoRoot, SCRIPT_REL), 'utf8')
}
