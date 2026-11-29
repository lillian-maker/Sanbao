/**
 * `figma-surface-alignment.mjs` 的反向自测。
 *
 * 本项守的是「期望值不从实现生成」。所以最要紧的用例是：一份与契约**完全一致**的实现必须绿，
 * 而只改一个地方——多一个侧栏行、多一枚 chip、Page 联合多一个值、契约里混进一个 figmaHits≠0 的
 * 禁止词、契约文件消失——都必须红。只会判绿的判据与没有判据一样（P-02）。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  CONTRACT_REL_PATH,
  checkFigmaSurfaceAlignment,
  extractNavigationLabels,
  extractPageUnion,
  stripComments,
} from './figma-surface-alignment.mjs'

const SIDEBAR = 'apps/sage-shell/src/product/app/desktop/desktop-sidebar-shell.tsx'
const HOME = 'apps/sage-shell/src/product/app/desktop/desktop-home-content.tsx'
const COMPOSER = 'apps/sage-shell/src/product/app/desktop/composer/desktop-composer.tsx'
const PAGE = 'apps/sage-shell/src/product/app/desktop/page.tsx'

function contract(overrides = {}) {
  return {
    sidebar: {
      brandRow: ['新任务'],
      navigation: ['搜索', '专家', '知识中心', '扩展', '收件', '成果', '自动化'],
      belowDivider: ['进行中', '工作区', '全部任务'],
    },
    forbidden: [
      { token: '编程', figmaHits: 0, decision: 'D4' },
      { token: "'通用'", figmaHits: 0, decision: 'Q1-A' },
      { token: "'运行模式'", figmaHits: 0, decision: 'D3' },
      { token: '工作区待接入', figmaHits: 0, decision: 'Q3-A' },
    ],
    requiredHomeTokens: [{ token: '试试这些', frame: '03', figmaHits: 8 }],
    shellFiles: [SIDEBAR, HOME, COMPOSER, PAGE],
    pageUnionFile: HOME,
    sweepPages: [],
    ...overrides,
  }
}

const GOOD_SIDEBAR = `
const navigation = [
  { label: '搜索', icon: 'search' },
  { label: '专家', icon: 'expert' },
  { label: '知识中心', icon: 'book' },
  { label: '扩展', icon: 'puzzle' },
  { label: '收件', icon: 'bell' },
  { label: '成果', icon: 'check' },
  { label: '自动化', icon: 'clock' },
] as const
export function Sidebar() {
  // 旧注释可以提到 运行模式 与 工作区待接入，注释不是渲染
  return <nav>
    <button aria-label="新任务">新任务</button>
    {row('进行中', 'progress')}
    <div className="sidebar-label">工作区<button aria-label="全部任务">全部任务</button></div>
  </nav>
}
`
const GOOD_HOME = `
export type Page = '新任务' | '搜索' | '工作区' | '专家' | '知识中心' | '扩展' | '账号与设置' | '收件' | '进行中' | '成果' | '全部任务'
export type Other = string
export function HomeContent() { return <section><h2>试试这些</h2></section> }
`
const GOOD_COMPOSER = `export function Composer() { return <div className="composer" /> }`
const GOOD_PAGE = `export function DesktopPage() { return <main /> }`

function fs(files) {
  return (rel) => files[rel]
}

function good(extra = {}) {
  return {
    [CONTRACT_REL_PATH]: JSON.stringify(contract()),
    [SIDEBAR]: GOOD_SIDEBAR,
    [HOME]: GOOD_HOME,
    [COMPOSER]: GOOD_COMPOSER,
    [PAGE]: GOOD_PAGE,
    ...extra,
  }
}

test('与契约一致的实现判绿，并报出分母', () => {
  const result = checkFigmaSurfaceAlignment({ repoRoot: '/x', readFile: fs(good()) })
  assert.equal(result.passed, true, result.violations.join('\n'))
  assert.match(result.note, /导航 7 项定序一致/)
  assert.match(result.note, /4 个禁止词 0 出现/)
})

test('侧栏多出 mode-tabs（编程/通用）必须判红', () => {
  const files = good({ [SIDEBAR]: GOOD_SIDEBAR.replace('<nav>', `<nav><div className="mode-tabs"><button>编程</button><button onClick={() => navigate('通用')}>通用</button></div>`) })
  const result = checkFigmaSurfaceAlignment({ repoRoot: '/x', readFile: fs(files) })
  assert.equal(result.passed, false)
  assert.ok(result.violations.some((v) => v.includes('禁止词「编程」') && v.includes(SIDEBAR)))
  assert.ok(result.violations.some((v) => v.includes("禁止词「'通用'」")))
})

test('composer 多一枚「工作区待接入」chip 必须判红，且点名文件与行号', () => {
  const files = good({ [COMPOSER]: `export function Composer() {\n  return <div>{title ?? '工作区待接入'}</div>\n}` })
  const result = checkFigmaSurfaceAlignment({ repoRoot: '/x', readFile: fs(files) })
  assert.equal(result.passed, false)
  assert.ok(result.violations.some((v) => v.includes('禁止词「工作区待接入」') && v.includes(`${COMPOSER}:2`)))
})

test('禁止词只出现在注释里不判红', () => {
  const files = good({ [PAGE]: `/* 曾经有 工作区待接入 与 '运行模式' */\n// 编程 模式已退役\nexport function DesktopPage() { return <main /> }` })
  const result = checkFigmaSurfaceAlignment({ repoRoot: '/x', readFile: fs(files) })
  assert.equal(result.passed, true, result.violations.join('\n'))
})

test('Page 联合仍含禁止值必须判红', () => {
  const files = good({ [HOME]: GOOD_HOME.replace("'新任务' |", "'新任务' | '运行模式' |") })
  const result = checkFigmaSurfaceAlignment({ repoRoot: '/x', readFile: fs(files) })
  assert.equal(result.passed, false)
  assert.ok(result.violations.some((v) => v.includes('Page 联合仍含禁止值「运行模式」')))
})

test('侧栏定序与契约不同必须判红（顺序也算）', () => {
  const files = good({ [SIDEBAR]: GOOD_SIDEBAR.replace("{ label: '搜索', icon: 'search' },\n  { label: '专家', icon: 'expert' },", "{ label: '专家', icon: 'expert' },\n  { label: '搜索', icon: 'search' },") })
  const result = checkFigmaSurfaceAlignment({ repoRoot: '/x', readFile: fs(files) })
  assert.equal(result.passed, false)
  assert.ok(result.violations.some((v) => v.includes('侧栏导航定序与契约不一致')))
})

test('侧栏缺契约要求的入口必须判红', () => {
  const files = good({ [SIDEBAR]: GOOD_SIDEBAR.replace("{row('进行中', 'progress')}", '') })
  const result = checkFigmaSurfaceAlignment({ repoRoot: '/x', readFile: fs(files) })
  assert.equal(result.passed, false)
  assert.ok(result.violations.some((v) => v.includes('缺少契约要求的入口「进行中」')))
})

test('首页缺必备词必须判红', () => {
  const files = good({ [HOME]: GOOD_HOME.replace('试试这些', '从这里开始') })
  const result = checkFigmaSurfaceAlignment({ repoRoot: '/x', readFile: fs(files) })
  assert.equal(result.passed, false)
  assert.ok(result.violations.some((v) => v.includes('首页缺少契约要求的文字「试试这些」')))
})

test('契约里混进 figmaHits≠0 的禁止词必须判红（契约自洽）', () => {
  const bad = contract()
  bad.forbidden.push({ token: '搜索', figmaHits: 93, decision: '误登记' })
  const files = good({ [CONTRACT_REL_PATH]: JSON.stringify(bad) })
  const result = checkFigmaSurfaceAlignment({ repoRoot: '/x', readFile: fs(files) })
  assert.equal(result.passed, false)
  assert.ok(result.violations.some((v) => v.includes('契约自相矛盾') && v.includes('搜索')))
})

test('契约文件消失必须判红而不是报通过', () => {
  const files = good()
  delete files[CONTRACT_REL_PATH]
  const result = checkFigmaSurfaceAlignment({ repoRoot: '/x', readFile: fs(files) })
  assert.equal(result.passed, false)
  assert.ok(result.violations.some((v) => v.includes('契约读不到')))
})

test('壳层文件读不到必须判红', () => {
  const files = good()
  delete files[COMPOSER]
  const result = checkFigmaSurfaceAlignment({ repoRoot: '/x', readFile: fs(files) })
  assert.equal(result.passed, false)
  assert.ok(result.violations.some((v) => v.includes('壳层文件读不到') && v.includes(COMPOSER)))
})

test('navigation 常量找不到必须判红而不是静默跳过', () => {
  const files = good({ [SIDEBAR]: GOOD_SIDEBAR.replace('const navigation', 'const navRows') })
  const result = checkFigmaSurfaceAlignment({ repoRoot: '/x', readFile: fs(files) })
  assert.equal(result.passed, false)
  assert.ok(result.violations.some((v) => v.includes('找不到 `const navigation')))
})

test('辅助函数：注释剥离、导航抽取、Page 抽取', () => {
  assert.equal(stripComments("a // b\n/* c */ d 'https://x' // e").replace(/\s+/g, ' ').trim(), "a d 'https://x'")
  assert.deepEqual(extractNavigationLabels(GOOD_SIDEBAR), ['搜索', '专家', '知识中心', '扩展', '收件', '成果', '自动化'])
  assert.deepEqual(extractPageUnion(GOOD_HOME).slice(0, 3), ['新任务', '搜索', '工作区'])
  assert.equal(extractPageUnion('const x = 1'), undefined)
})

test('真实仓库上的契约可读且自洽（不断言实现是否已对齐）', () => {
  const root = new URL('../../', import.meta.url).pathname
  const result = checkFigmaSurfaceAlignment({ repoRoot: root })
  // 实现可能尚未对齐（这正是本门禁要红的时刻），但契约本身的矛盾不允许存在。
  assert.ok(!result.violations.some((v) => v.includes('契约自相矛盾') || v.includes('契约读不到')), result.violations.join('\n'))
})
