#!/usr/bin/env node
/**
 * 巡检读数：只读、只报。不判红、不改文件、不写正式区。
 *
 * 为什么需要它：仓库已有 47 个门禁守住机械一致性（ADR 编号连续、文档死链、
 * 矩阵形状、豁免台账清零），这些面每 2 小时重跑只会得到同一片绿灯——那是
 * P-02「仪器假绿」。巡检要看的是门禁结构上看不到的四类事实：
 * 一次性产物污染、增量引入的债、声明陈旧、证据腐烂。
 *
 * 明确不做的事：
 *   · 不测「无用代码」——需要 knip 一类真仪器。用行数或 TODO 数冒充死代码
 *     读数是 P-02。本工具只给超长文件与 TODO 两个**代理量**，并在输出里标注。
 *   · 不跑 `pnpm run gate`——实测 quick 436 秒，不属于分钟级巡检射程。
 *   · 不跑 REA 逆向——实测单次 8 分钟以上且会超时。RE 是按需设计输入，
 *     巡检只判定「哪一簇未接线且缺设计输入」并产 ticket。
 *
 * 用法：
 *   node scripts/patrol-readout.mjs --mode incremental [--no-advance] [--json]
 *   node scripts/patrol-readout.mjs --mode full [--json]
 *
 * 退出码：0 = 读数生成成功（无论发现什么）；2 = 用法错误。
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
const STATE_DIR = join(repoRoot, 'tmp', 'patrol')
const STATE_PATH = join(STATE_DIR, 'last-seen.json')
const MATRIX_PATH = 'docs/specs/2026-09-27-sanbao-to-sage-ui-state-map.json'
const RE_EVIDENCE_PATH = 'docs/qoder-static-candidates.md'
const QODER_ASAR = '/Applications/Qoder.app/Contents/Resources/app.asar'

/** 根目录允许出现的文件；其余顶层文件按 CLAUDE.md §6.1 判为污染。 */
const ALLOWED_ROOT_FILES = new Set([
  'AGENTS.md', 'ARCHIVE-MANIFEST.md', 'CHANGELOG.md', 'CONTEXT.md', 'LICENSE',
  'README.md', 'package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml',
  'skills-lock.json', '.gitignore', '.npmrc', '.nvmrc', '.editorconfig',
])

const OVERSIZED_LINES = 800
const STALE_TMP_DAYS = 7

const argv = process.argv.slice(2)
const flagValue = (flag) => {
  const i = argv.indexOf(flag)
  return i >= 0 ? argv[i + 1] : undefined
}
const mode = flagValue('--mode')
const asJson = argv.includes('--json')
const advance = !argv.includes('--no-advance')

if (mode !== 'incremental' && mode !== 'full') {
  process.stderr.write('用法：node scripts/patrol-readout.mjs --mode incremental|full [--no-advance] [--json]\n')
  process.exit(2)
}

const abs = (rel) => join(repoRoot, rel)

/** git 读数；失败即抛，不吞成空串（P-35：管道不得替换退出码语义） */
function git(...args) {
  const r = spawnSync('git', args, { cwd: repoRoot, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} 失败：${(r.stderr || '').trim()}`)
  return r.stdout
}

const findings = []
const add = (id, level, title, evidence) => findings.push({ id, level, title, evidence })

function lastCommitDate(rel) {
  const r = spawnSync('git', ['log', '-1', '--format=%ad', '--date=short', '--', rel], {
    cwd: repoRoot, encoding: 'utf8',
  })
  return (r.stdout || '').trim() || null
}

function lineCount(p) {
  try {
    const text = readFileSync(p, 'utf8')
    let n = 1
    for (let i = 0; i < text.length; i += 1) if (text.charCodeAt(i) === 10) n += 1
    return text.length ? n : 0
  } catch {
    return null
  }
}

/** Qoder asar 指纹与 RE 证据记录是否仍一致（P-01：未验证的事实不得留在出货面） */
function reEvidenceFreshness() {
  if (!existsSync(QODER_ASAR)) return { ok: null, detail: '本机没有 Qoder.app，无法比对' }
  if (!existsSync(abs(RE_EVIDENCE_PATH))) return { ok: null, detail: `缺少 ${RE_EVIDENCE_PATH}` }
  const text = readFileSync(abs(RE_EVIDENCE_PATH), 'utf8')
  const size = /本次检查大小为 `(\d+)` 字节/.exec(text)
  const sha = /B1 的 SHA-256：`([a-f0-9]{64})`/.exec(text)
  const actual = statSync(QODER_ASAR).size
  const recorded = size ? Number(size[1]) : null
  if (!recorded || !sha) {
    return { ok: false, detail: `${RE_EVIDENCE_PATH} 未记录 asar 大小或 B1 指纹，无法证明证据对应当前安装` }
  }
  if (recorded !== actual) {
    return { ok: false, detail: `asar 已变化：记录 ${recorded} 字节，当前 ${actual} 字节（差 ${actual - recorded}）` }
  }
  return { ok: true, detail: `asar ${actual} 字节，与记录一致` }
}

// ──────────────────────────── incremental ────────────────────────────

function readBaseline() {
  if (!existsSync(STATE_PATH)) return null
  try {
    const saved = JSON.parse(readFileSync(STATE_PATH, 'utf8'))
    if (!saved || typeof saved.rev !== 'string') return null
    // 基线可能因 rebase 消失；消失就当没有基线，别拿不存在的 rev 去 diff（P-37）
    const probe = spawnSync('git', ['cat-file', '-e', `${saved.rev}^{commit}`], { cwd: repoRoot })
    return probe.status === 0 ? saved.rev : null
  } catch {
    return null
  }
}

/** 已提交区间内的变更 */
function changedEntries(range) {
  const out = []
  for (const line of git('diff', '--name-status', '-M', range).split('\n')) {
    if (!line.trim()) continue
    const parts = line.split('\t')
    const status = parts[0][0]
    const path = status === 'R' ? parts[2] : parts[1]
    if (path) out.push({ status, path })
  }
  return out
}

/**
 * 工作树里的未提交改动。
 * 为什么单独取：巡检按 2 小时跑，而提交是不定时的。只看 baseline..HEAD 会漏掉
 * 「正在写的这一批」——阳性对照实测：改一个接口文件不提交，仪器报 0 发现。
 * 巡检要回答的是「现在仓库里有什么在漂」，不是「已提交的历史漂了什么」。
 */
/** 工作树里新增且未被跟踪的文件（白名单目录内才会有，如 docs/**） */
function untrackedInWhitelist() {
  return git('ls-files', '--others', '--exclude-standard').split('\n')
    .filter(Boolean)
    .map(path => ({ status: 'A', path }))
}

function workingTreeEntries() {
  return changedEntries('HEAD')
}

/** 只取 diff 的 + 行里的标记，不看存量 */
function newTodoMarkers(range) {
  const r = spawnSync('git', ['diff', '-U0', range, '--', '*.ts', '*.tsx', '*.mjs'], {
    cwd: repoRoot, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024,
  })
  const hits = []
  let file = null
  for (const line of (r.stdout || '').split('\n')) {
    const m = /^\+\+\+ b\/(.+)$/.exec(line)
    if (m) { file = m[1]; continue }
    if (!line.startsWith('+') || line.startsWith('+++')) continue
    if (/\b(TODO|FIXME|HACK|XXX)\b/.test(line)) hits.push(`${file ?? '?'} :: ${line.slice(1).trim().slice(0, 120)}`)
  }
  return hits
}

/** 根目录污染：直接读目录，不依赖 git——白名单模式下 git 看不见未加白文件 */
function scanRootPollution() {
  const trackable = (name) => !name.startsWith('.')
  let names
  try { names = readdirSync(repoRoot, { withFileTypes: true }) } catch { return }
  for (const ent of names) {
    if (!ent.isFile() || !trackable(ent.name)) continue
    if (ALLOWED_ROOT_FILES.has(ent.name)) continue
    const st = statSync(join(repoRoot, ent.name))
    add('root-pollution', 'high', `根目录出现非约定文件：${ent.name}`,
      `${(st.size / 1024).toFixed(0)} KB，最后修改 ${new Date(st.mtimeMs).toISOString().slice(0, 10)}；CLAUDE.md §6.1 只允许入口与系统配置`)
  }
}

function runIncremental() {
  const rev = git('rev-parse', 'HEAD').trim()
  const saved = readBaseline()
  const hasParent = spawnSync('git', ['rev-parse', '--verify', 'HEAD~1'], { cwd: repoRoot }).status === 0
  const baseline = saved ?? (hasParent ? git('rev-parse', 'HEAD~1').trim() : null)
  const baselineKind = saved ? 'last-seen' : baseline ? 'first-run(HEAD~1)' : 'no-baseline'
  const range = baseline ? `${baseline}..${rev}` : null

  const committed = range ? changedEntries(range) : []
  const working = [...workingTreeEntries(), ...untrackedInWhitelist()]
  const seen = new Set()
  const entries = []
  for (const e of [...committed, ...working]) {
    if (seen.has(e.path)) continue
    seen.add(e.path)
    entries.push(e)
  }
  // 仓库 .gitignore 用 `*` 做白名单，`git ls-files --others` 对未加白文件恒为空
  // （阳性对照实测：根目录放一个文件，git 完全看不见）。所以新文件只能扫文件系统。
  const untracked = working.filter(e => e.status === 'A').map(e => e.path)

  scanRootPollution()

  const todos = [...(range ? newTodoMarkers(range) : []), ...newTodoMarkers('HEAD')]
  if (todos.length) add('new-todo', 'low', `本轮新增 ${todos.length} 条 TODO/FIXME`, todos.slice(0, 8).join(' | '))

  const oversized = []
  for (const e of entries) {
    if (!/\.(ts|tsx)$/.test(e.path) || e.status === 'D' || !existsSync(abs(e.path))) continue
    const n = lineCount(abs(e.path))
    if (n !== null && n > OVERSIZED_LINES) oversized.push(`${e.path}（${n} 行）`)
  }
  if (oversized.length) {
    add('oversized-touched', 'low', `本轮触碰 ${oversized.length} 个超 ${OVERSIZED_LINES} 行文件`, oversized.join(' | '))
  }

  const ifacePaths = entries.filter(e => /^apps\/sage-shell\/src\/appservice\//.test(e.path)).map(e => e.path)
  const touchedNote = entries.some(e => /^docs\/(notes\/.*|adr\/ADR-\d+)\.md$/.test(e.path))
  if (ifacePaths.length && !touchedNote) {
    add('note-missing', 'medium', '接口面有改动，同批没有 Note 或 ADR', ifacePaths.slice(0, 6).join(' | '))
  }

  if (entries.some(e => /^docs\/qoder-.*\.md$/.test(e.path))) {
    const fresh = reEvidenceFreshness()
    add('re-evidence-touched', fresh.ok ? 'info' : 'high',
      fresh.ok ? 'RE 证据随 asar 一同更新' : 'RE 证据被改动，但记录的指纹与当前 asar 不符', fresh.detail)
  }

  if (advance) {
    mkdirSync(STATE_DIR, { recursive: true })
    writeFileSync(STATE_PATH, `${JSON.stringify({ rev, advancedAt: new Date().toISOString() }, null, 2)}\n`)
  }
  return { mode, rev, baseline, baselineKind, committed: committed.length, working: working.length, changed: entries.length, untracked: untracked.length, findings, entries }
}

// ─────────────────────────────── full ───────────────────────────────

function tmpReadings() {
  const root = abs('tmp')
  if (!existsSync(root)) return { bytes: 0, files: 0, stale: 0 }
  let bytes = 0, files = 0, stale = 0
  const cutoff = Date.now() - STALE_TMP_DAYS * 86400_000
  const stack = [root]
  while (stack.length) {
    const dir = stack.pop()
    let names
    try { names = readdirSync(dir, { withFileTypes: true }) } catch { continue }
    for (const ent of names) {
      const p = join(dir, ent.name)
      if (ent.isDirectory()) { stack.push(p); continue }
      if (!ent.isFile()) continue
      try {
        const st = statSync(p)
        bytes += st.size
        files += 1
        if (st.mtimeMs < cutoff) stale += 1
      } catch { /* 并发删除：跳过，不为完整性让整轮停机 */ }
    }
  }
  return { bytes, files, stale }
}

function codeReadings() {
  const skip = /(^|\/)(node_modules|vendor|dist|\.git|tmp|worktrees)\//
  let files = 0, lines = 0
  const oversized = []
  const stack = [repoRoot]
  while (stack.length) {
    const dir = stack.pop()
    let names
    try { names = readdirSync(dir, { withFileTypes: true }) } catch { continue }
    for (const ent of names) {
      const p = join(dir, ent.name)
      const rel = p.slice(repoRoot.length + 1)
      if (ent.isDirectory()) {
        if (!skip.test(`${rel}/`)) stack.push(p)
        continue
      }
      if (!ent.isFile() || !/\.(ts|tsx)$/.test(ent.name)) continue
      const n = lineCount(p)
      if (n === null) continue
      files += 1
      lines += n
      if (n > OVERSIZED_LINES) oversized.push({ path: rel, lines: n })
    }
  }
  oversized.sort((a, b) => b.lines - a.lines)
  return { files, lines, oversized }
}

/**
 * TODO 存量（代理量，不是死代码读数）。
 *
 * 剔除本文件自身：注释里讨论 TODO 判据的那几行会把仪器自己数进去
 * （阳性对照实测：26 条里有 7 条是自己）。仪器不得把自己算进被测对象。
 */
function todoCount() {
  const r = spawnSync('grep', [
    '-rE', '\\b(TODO|FIXME|HACK|XXX)\\b',
    '--include=*.ts', '--include=*.tsx', '--include=*.mjs',
    '--exclude-dir=node_modules', '--exclude-dir=vendor', '--exclude-dir=dist',
    '--exclude-dir=.git', '--exclude-dir=worktrees', '--exclude-dir=tmp', '.',
  ], { cwd: repoRoot, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  // grep 以 `.` 为 cwd 时输出 `./scripts/patrol-readout.mjs:…`（带 `./` 前缀）。
  // 过滤器必须照抄这个前缀——少两个字符就一条都剔不掉（阳性对照实测）。
  const selfPrefix = './scripts/patrol-readout.mjs:'
  return (r.stdout || '')
    .split('\n')
    .filter(Boolean)
    .filter(line => !line.startsWith(selfPrefix))
    .length
}

function noteReadings() {
  const walk = (rel) => {
    const dir = abs(rel)
    if (!existsSync(dir)) return []
    const out = []
    const stack = [dir]
    while (stack.length) {
      const d = stack.pop()
      let names
      try { names = readdirSync(d, { withFileTypes: true }) } catch { continue }
      for (const ent of names) {
        const p = join(d, ent.name)
        if (ent.isDirectory()) { stack.push(p); continue }
        if (!ent.isFile() || !ent.name.endsWith('.md')) continue
        out.push({ path: p.slice(repoRoot.length + 1), mtimeMs: statSync(p).mtimeMs })
      }
    }
    return out
  }
  const proposed = walk('docs/notes/proposed').sort((a, b) => a.mtimeMs - b.mtimeMs)
  return {
    proposed: proposed.length,
    implemented: walk('docs/notes/implemented').length,
    oldestProposed: proposed[0]
      ? {
        path: proposed[0].path,
        since: new Date(proposed[0].mtimeMs).toISOString().slice(0, 10),
        days: Math.floor((Date.now() - proposed[0].mtimeMs) / 86400_000),
      }
      : null,
  }
}

/** 矩阵只取进度与未接线簇；形状由门禁 sage-sanbao-state-matrix 守，不在此重复 */
function matrixReadings() {
  if (!existsSync(abs(MATRIX_PATH))) return null
  const states = JSON.parse(readFileSync(abs(MATRIX_PATH), 'utf8')).states ?? []
  const blocked = states.filter(row => row.delivery?.applicationService?.status === 'blocked')
  const clusters = {}
  for (const row of blocked) {
    const key = row.sourceStateId.split('.').slice(0, 2).join('.')
    clusters[key] = (clusters[key] ?? 0) + 1
  }
  const topClusters = Object.entries(clusters)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([id, count]) => {
      const sample = blocked.find(row => row.sourceStateId.startsWith(`${id}.`))
      return {
        id, count,
        page: sample?.source?.page ?? '?',
        owner: sample?.delivery?.ownerTicket ?? '?',
        titles: blocked.filter(r => r.sourceStateId.startsWith(`${id}.`)).slice(0, 3).map(r => r.source?.title),
      }
    })
  const dim = (name) => {
    const acc = {}
    for (const row of states) {
      const v = row.delivery?.[name]?.status ?? 'none'
      acc[v] = (acc[v] ?? 0) + 1
    }
    return acc
  }
  return {
    rows: states.length,
    dimensions: {
      applicationService: dim('applicationService'),
      hostIntegration: dim('hostIntegration'),
      electronAcceptance: dim('electronAcceptance'),
      visualAcceptance: dim('visualAcceptance'),
    },
    blockedTotal: blocked.length,
    blockedClusters: Object.keys(clusters).length,
    topClusters,
  }
}

/**
 * 设计输入缺口：未接线且没有真机观察的行。
 *
 * 为什么单列：这些行 applicationService 是 blocked，而 sourceKind 只有 static-only
 * ——意思是「这个功能在 Qoder 里确实存在，但没人真机走过它」。缺的不是代码，是
 * 设计输入。RE 逆向（rea-agents 对 app.asar）是补它的手段，但实测单次 8 分钟以上
 * 且会超时，不属于分钟级巡检射程。所以巡检只产 ticket，RE 由认领时按需触发。
 */
function designInputGaps() {
  if (!existsSync(abs(MATRIX_PATH))) return null
  const states = JSON.parse(readFileSync(abs(MATRIX_PATH), 'utf8')).states ?? []
  const gaps = states.filter(row =>
    row.delivery?.applicationService?.status === 'blocked'
    && row.source?.sourceKind === 'static-only')
  return {
    count: gaps.length,
    rows: gaps.map(row => ({
      id: row.sourceStateId,
      title: row.source?.title ?? '',
      page: row.source?.page ?? '?',
      owner: row.delivery?.ownerTicket ?? '?',
      anchor: (row.source?.evidence ?? '').slice(0, 100),
    })),
  }
}

function branchReadings() {
  const local = git('for-each-ref', '--format=%(committerdate:short) %(refname:short)', 'refs/heads/')
    .split('\n').filter(Boolean)
  const merged = git('branch', '--merged', 'main').split('\n').filter(Boolean).length
  const cutoff = new Date(Date.now() - 14 * 86400_000).toISOString().slice(0, 10)
  return { local: local.length, merged, stale: local.filter(l => l.slice(0, 10) < cutoff).map(l => l.slice(11)) }
}

/**
 * AGENTS.md 声明的「当前任务入口」是否还活着、是否跟得上 main。
 *
 * 只取分号前的部分：同一行分号后挂的是「异机交接与本轮清理的恢复 / 续作步骤见
 * [交接记录]」——那是历史交接的指路，不是当前入口。整行都当入口来量，会让一个
 * 本来陈旧的历史链接反复报 anchor-stale（每日巡检实测的假阳性）。
 */
function anchorReadings() {
  const agents = abs('AGENTS.md')
  if (!existsSync(agents)) return null
  const line = readFileSync(agents, 'utf8').split('\n').find(l => l.includes('当前任务入口'))
  if (!line) return null
  const currentSegment = line.split('；')[0]
  const anchors = []
  const re = /\[([^\]]+)\]\(([^)#]+)\)/g
  let m
  while ((m = re.exec(currentSegment)) !== null) {
    anchors.push({ title: m[1], path: m[2], exists: existsSync(abs(m[2])), lastCommit: lastCommitDate(m[2]) })
  }
  return { headDate: git('log', '-1', '--format=%ad', '--date=short').trim(), anchors }
}

function runFull() {
  const rev = git('rev-parse', 'HEAD').trim()
  scanRootPollution()
  const tmp = tmpReadings()
  const code = codeReadings()
  const notes = noteReadings()
  const matrix = matrixReadings()
  const branches = branchReadings()
  const anchors = anchorReadings()
  const re = reEvidenceFreshness()

  // 只有确实偏离的才进发现区；其余进读数区。巡检不产告警噪音。
  if (re.ok === false) add('re-evidence-stale', 'high', 'RE 证据与当前 Qoder 安装不符，逆向结论已不可引用', re.detail)
  if (tmp.stale > 20_000) {
    add('tmp-growth', 'medium', `tmp 有 ${tmp.stale} 个文件超 ${STALE_TMP_DAYS} 天未动`,
      `tmp 共 ${(tmp.bytes / 1024 ** 3).toFixed(2)} GB / ${tmp.files} 文件`)
  }
  for (const a of anchors?.anchors ?? []) {
    if (!a.exists) { add('anchor-missing', 'high', `任务入口不存在：${a.path}`, '目标锚点已失效'); continue }
    if (!a.lastCommit || !anchors.headDate) continue
    const days = Math.floor((new Date(anchors.headDate) - new Date(a.lastCommit)) / 86400_000)
    if (days >= 7) {
      add('anchor-stale', 'medium', `任务入口「${a.title}」已 ${days} 天未更新，main 已到 ${anchors.headDate}`,
        `${a.path} 最后提交 ${a.lastCommit}`)
    }
  }
  if (notes.oldestProposed && notes.oldestProposed.days >= 21) {
    add('proposed-aging', 'low', `最早的 proposed Note 已放置 ${notes.oldestProposed.days} 天`,
      `${notes.oldestProposed.path}（${notes.oldestProposed.since}）`)
  }
  if (branches.stale.length >= 10) {
    add('branch-drift', 'low', `有 ${branches.stale.length} 个分支超 14 天未提交`, branches.stale.slice(0, 10).join(', '))
  }

  return { mode, rev, findings, readings: { tmp, code, notes, matrix, designInput: designInputGaps(), branches, anchors, re, todo: todoCount() } }
}

// ─────────────────────────────── 输出 ───────────────────────────────

function human(report) {
  const L = []
  L.push(`# 巡检读数 · ${report.mode}`)
  L.push('')
  L.push(`- 生成：${new Date().toISOString()}`)
  L.push(`- HEAD：\`${report.rev.slice(0, 12)}\``)
  if (report.baseline) {
    L.push(`- 基线：\`${report.baseline.slice(0, 12)}\`（${report.baselineKind}）`)
    L.push(`- 变更：已提交 ${report.committed} / 工作树 ${report.working}`)
  }
  L.push('')
  L.push(`## 发现（${report.findings.length}）`)
  L.push('')
  if (!report.findings.length) {
    L.push('无。本轮改动未引入门禁结构上看不到的问题。')
  } else {
    for (const f of report.findings) {
      L.push(`### [${f.level}] ${f.id} · ${f.title}`)
      L.push('')
      L.push(f.evidence)
      L.push('')
    }
  }

  if (report.mode === 'full') {
    const r = report.readings
    L.push('## 读数')
    L.push('')
    L.push('| 项 | 值 |')
    L.push('| --- | --- |')
    L.push(`| tmp | ${(r.tmp.bytes / 1024 ** 3).toFixed(2)} GB / ${r.tmp.files} 文件 / ${r.tmp.stale} 个超 ${STALE_TMP_DAYS} 天 |`)
    L.push(`| 代码规模 | ${r.code.files} 个 ts/tsx，${r.code.lines} 行 |`)
    L.push(`| 超 ${OVERSIZED_LINES} 行文件 | ${r.code.oversized.length} 个 |`)
    L.push(`| TODO 存量（代理量） | ${r.todo} |`)
    L.push(`| Note | proposed ${r.notes.proposed} / implemented ${r.notes.implemented} |`)
    L.push(`| 本地分支 | ${r.branches.local} 个，已并入 main ${r.branches.merged}，超 14 天 ${r.branches.stale.length} |`)
    L.push(`| RE 证据 | ${r.re.ok === true ? '一致' : r.re.ok === false ? '不一致' : '无法判定'}——${r.re.detail} |`)
    if (r.matrix) L.push(`| 矩阵 | ${r.matrix.rows} 行；applicationService blocked ${r.matrix.blockedTotal} 行 / ${r.matrix.blockedClusters} 簇 |`)
    L.push('')

    if (r.code.oversized.length) {
      L.push(`### 超 ${OVERSIZED_LINES} 行文件 Top 12`)
      L.push('')
      for (const f of r.code.oversized.slice(0, 12)) L.push(`- ${f.path}（${f.lines} 行）`)
      L.push('')
    }
    if (r.matrix?.topClusters?.length) {
      L.push('### 未接线最大簇（applicationService blocked）')
      L.push('')
      L.push('| 簇 | 行数 | 页面 | 归属票据 | 代表行 |')
      L.push('| --- | --- | --- | --- | --- |')
      for (const c of r.matrix.topClusters) {
        L.push(`| ${c.id} | ${c.count} | ${c.page} | ${c.owner} | ${(c.titles || []).join(' / ')} |`)
      }
      L.push('')
    }
    if (r.designInput?.count) {
      L.push('### 设计输入缺口（blocked × static-only）')
      L.push('')
      L.push(`共 ${r.designInput.count} 行：功能在源产品里存在，但没有真机观察。补它需要 RE 或走查，不是改代码。`)
      L.push('')
      L.push('| 行 | 页面 | 归属票据 | 标题 |')
      L.push('| --- | --- | --- | --- |')
      for (const row of r.designInput.rows.slice(0, 15)) {
        L.push(`| ${row.id} | ${row.page} | ${row.owner} | ${row.title} |`)
      }
      if (r.designInput.count > 15) L.push(`\n（其余 ${r.designInput.count - 15} 行见 --json 输出）`)
      L.push('')
    }
    if (r.anchors?.anchors?.length) {
      L.push('### 目标锚点新鲜度')
      L.push('')
      for (const a of r.anchors.anchors) {
        L.push(`- ${a.title} → \`${a.path}\`：${a.exists ? `最后提交 ${a.lastCommit}` : '**不存在**'}`)
      }
      L.push('')
    }
  }
  return `${L.join('\n')}\n`
}

const report = mode === 'incremental' ? runIncremental() : runFull()

if (asJson) {
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
} else {
  const d = new Date()
  const p2 = (n) => String(n).padStart(2, '0')
  const stamp = `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}`
  mkdirSync(STATE_DIR, { recursive: true })
  const outPath = join(STATE_DIR, `tmp-patrol-${mode}-${stamp}.md`)
  const text = human(report)
  writeFileSync(outPath, text)
  process.stdout.write(text)
  process.stdout.write(`\n报告：${outPath.slice(repoRoot.length + 1)}\n`)
}
