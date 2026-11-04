import { execFileSync } from 'node:child_process'

export function checkSageReleaseWorktreeClean(repoRoot) {
  if (typeof repoRoot !== 'string' || repoRoot.trim() === '') {
    return { passed: false, violations: ['发布工作树检查缺少 repoRoot 输入'] }
  }
  try {
    execFileSync('git', ['cat-file', '-e', 'HEAD:apps/sage-shell/package.json'], {
      cwd: repoRoot, stdio: ['ignore', 'pipe', 'pipe'],
    })
    const status = execFileSync('git', [
      '-c', 'core.excludesFile=/dev/null',
      'status', '--porcelain=v1', '--untracked-files=all', '--', 'apps/sage-shell',
    ], { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
    const violations = status.trimEnd().split('\n').filter(Boolean)
    return {
      passed: violations.length === 0,
      violations,
      note: violations.length === 0
        ? 'apps/sage-shell tracked/untracked 工作树干净'
        : 'apps/sage-shell 含未提交内容，不能作为冻结发布基线',
    }
  } catch (error) {
    return {
      passed: false,
      violations: [`无法读取发布工作树：${error.message}`],
    }
  }
}
