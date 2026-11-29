import test from 'node:test'
import assert from 'node:assert/strict'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  CANONICAL_PRIMITIVES,
  LAYER_EXCEPTIONS,
  LAYER_PREFIXES,
  LAYER_RULES,
  checkSageArchitectureRules,
  collectSageArchitectureFiles,
  extractImports,
  layerOf,
} from './sage-architecture-rules.mjs'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

/** A minimal legal tree: one file per layer, every import along an allowed edge. */
function legalTree() {
  return [
    { path: 'base/record.ts', text: 'export function isRecord(value: unknown): boolean { return value !== null }\n' },
    { path: 'protocol.ts', text: "import { isRecord } from './base/record.js'\nexport const frame = isRecord\n" },
    { path: 'domain/matter.ts', text: 'export const matter = 1\n' },
    { path: 'security/policy.ts', text: "import type { matter } from '../domain/matter.js'\nexport type P = typeof matter\n" },
    { path: 'profile/paths.ts', text: 'export const root = "/"\n' },
    { path: 'persistence/store.ts', text: "import { root } from '../profile/paths.js'\nexport const store = root\n" },
    { path: 'host/index.ts', text: "import { frame } from '../protocol.js'\nexport const host = frame\n" },
    { path: 'product/contracts.ts', text: 'export const PATH = "/.sage/state"\n' },
    { path: 'appservice/contracts.ts', text: "import { PATH } from '../product/contracts.js'\nexport const route = PATH\n" },
    { path: 'product/app/desktop/client.ts', text: "import { route } from '../../../appservice/contracts.js'\nexport const client = route\n" },
    { path: 'main/index.ts', text: "import { route } from '../appservice/contracts.js'\nimport { store } from '../persistence/store.js'\nexport const main = [route, store]\n" },
  ]
}

const NO_EXCEPTIONS = []
const ONE_PRIMITIVE = { isRecord: 'base/record.ts' }

function check(files, overrides = {}) {
  return checkSageArchitectureRules({ files, exceptions: NO_EXCEPTIONS, primitives: ONE_PRIMITIVE, ...overrides })
}

function withFile(files, path, text) {
  return [...files.filter((file) => file.path !== path), { path, text }]
}

test('合法分层树判绿', () => {
  const result = check(legalTree())
  assert.deepEqual(result.violations, [])
  assert.equal(result.passed, true)
})

test('空射程判红（分母 0 不是绿，P-02）', () => {
  assert.equal(check([]).passed, false)
  assert.equal(checkSageArchitectureRules({ files: undefined }).passed, false)
})

test('反向依赖判红：profile 不得 import main', () => {
  const files = withFile(legalTree(), 'profile/paths.ts', "import { main } from '../main/index.js'\nexport const root = main\n")
  const result = check(files)
  assert.equal(result.passed, false)
  assert.ok(result.violations.some((v) => v.includes('profile/paths.ts → main/index') && v.includes('profile 层不得依赖 main 层')), JSON.stringify(result.violations))
})

test('type-only 跨层 import 同样受方向约束', () => {
  const files = withFile(legalTree(), 'domain/matter.ts', "import type { P } from '../security/policy.js'\nexport const matter: P | 1 = 1\n")
  const result = check(files)
  assert.ok(result.violations.some((v) => v.includes('domain 层不得依赖 security 层')), JSON.stringify(result.violations))
})

test('限定接缝：renderer 只能经指名模块进入 appservice', () => {
  const files = [
    ...legalTree(),
    { path: 'appservice/composition.ts', text: 'export const compose = 1\n' },
    { path: 'product/app/desktop/page.tsx', text: "import { compose } from '../../../appservice/composition.js'\nexport const page = compose\n" },
  ]
  const result = check(files)
  assert.ok(result.violations.some((v) => v.includes('product/app/desktop/page.tsx → appservice/composition')), JSON.stringify(result.violations))
})

test('未登记的顶层目录判红', () => {
  const result = check([...legalTree(), { path: 'adapter/handler.ts', text: 'export const h = 1\n' }])
  assert.ok(result.violations.some((v) => v.includes('adapter/handler.ts 不属于任何已声明的层')), JSON.stringify(result.violations))
})

test('base 层出现任何 import 判红（含 node 内置）', () => {
  const files = withFile(legalTree(), 'base/record.ts', "import { join } from 'node:path'\nexport function isRecord(value: unknown): boolean { return join !== value }\n")
  const result = check(files)
  assert.ok(result.violations.some((v) => v.includes('base/record.ts 导入了') && v.includes('node:path')), JSON.stringify(result.violations))
})

test('值导入环判红；type-only 回边不成环', () => {
  const cyclic = [
    ...legalTree(),
    { path: 'main/a.ts', text: "import { b } from './b.js'\nexport const a = b\n" },
    { path: 'main/b.ts', text: "import { a } from './a.js'\nexport const b = a\n" },
  ]
  const red = check(cyclic)
  assert.ok(red.violations.some((v) => v.includes('值导入环') && v.includes('main/a') && v.includes('main/b')), JSON.stringify(red.violations))

  const typeBackEdge = withFile(cyclic, 'main/b.ts', "import type { a } from './a.js'\nexport const b: typeof a | 1 = 1\n")
  assert.deepEqual(check(typeBackEdge).violations, [])
})

test('规范原语在归属模块外重复定义判红（function 与 const 两种写法）', () => {
  for (const text of [
    'function isRecord(value: unknown): boolean { return value !== null }\nexport const client = isRecord\n',
    'const isRecord = (value: unknown): boolean => value !== null\nexport const client = isRecord\n',
    'export function isRecord(value: unknown): boolean { return value !== null }\n',
  ]) {
    const result = check(withFile(legalTree(), 'product/app/desktop/client.ts', text))
    assert.ok(result.violations.some((v) => v.includes('product/app/desktop/client.ts 自行定义了 isRecord')), text)
  }
})

test('规范原语的归属模块缺失或未定义它判红', () => {
  const missing = check(legalTree().filter((file) => file.path !== 'base/record.ts' && file.path !== 'protocol.ts'))
  assert.ok(missing.violations.some((v) => v.includes('归属模块 base/record.ts 不存在或未定义它')), JSON.stringify(missing.violations))
})

test('注释与字符串里的 import / 定义不误报', () => {
  const files = withFile(
    legalTree(),
    'profile/paths.ts',
    "// import { main } from '../main/index.js'\n/* function isRecord() {} */\nexport const root = \"function isRecord() {}\"\n",
  )
  assert.deepEqual(check(files).violations, [])
})

test('豁免条目命中时放行，过期条目判红（只减不增）', () => {
  const files = [
    ...withFile(legalTree(), 'profile/paths.ts', "import { leaf } from '../main/leaf.js'\nexport const root = leaf\n"),
    { path: 'main/leaf.ts', text: 'export const leaf = "/"\n' },
  ]
  const exception = { from: 'profile/paths.ts', to: 'main/leaf', reason: 'fixture' }
  assert.equal(check(files).passed, false)
  assert.deepEqual(check(files, { exceptions: [exception] }).violations, [])

  const stale = check(legalTree(), { exceptions: [exception] })
  assert.ok(stale.violations.some((v) => v.includes('已无对应 import')), JSON.stringify(stale.violations))
})

test('import 提取覆盖 from / 副作用 / 动态 / require，并识别 type-only', () => {
  const imports = extractImports([
    "import { a } from './a.js'",
    "import type { B } from './b.js'",
    "export { c } from './c.js'",
    "export type { D } from './d.js'",
    "import './e.js'",
    "const f = await import('./f.js')",
    "const g = require('./g.cjs')",
    "import {\n  h,\n  i,\n} from './h.js'",
  ].join('\n'))
  assert.deepEqual(
    imports.map((entry) => `${entry.specifier}:${entry.typeOnly ? 'type' : 'value'}`).sort(),
    ['./a.js:value', './b.js:type', './c.js:value', './d.js:type', './e.js:value', './f.js:value', './g.cjs:value', './h.js:value'],
  )
})

test('层表自洽：每层都有规则，规则只引用已声明的层，且层间允许关系无环', () => {
  const layers = new Set(LAYER_PREFIXES.map(([, layer]) => layer))
  assert.deepEqual([...layers].sort(), Object.keys(LAYER_RULES).sort())
  const edges = new Map()
  for (const [layer, rule] of Object.entries(LAYER_RULES)) {
    const targets = rule.map((entry) => (typeof entry === 'string' ? entry : entry.layer))
    for (const target of targets) assert.ok(layers.has(target), `${layer} → ${target}`)
    edges.set(layer, targets)
  }
  // 层间允许关系必须是 DAG：任何一层都不得经允许边回到自己。
  const state = new Map()
  const visit = (layer, trail) => {
    if (state.get(layer) === 'done') return
    assert.notEqual(state.get(layer), 'open', `层间允许关系成环：${[...trail, layer].join(' → ')}`)
    state.set(layer, 'open')
    for (const target of edges.get(layer)) visit(target, [...trail, layer])
    state.set(layer, 'done')
  }
  for (const layer of layers) visit(layer, [])
  assert.equal(layerOf('product/app/desktop/page.tsx'), 'renderer')
  assert.equal(layerOf('product/contracts.ts'), 'product')
  assert.equal(layerOf('protocol.ts'), 'protocol')
  assert.equal(layerOf('unknown/x.ts'), null)
})

test('当前仓库源码树满足全部架构规则（真实射程非空）', () => {
  const files = collectSageArchitectureFiles(repoRoot)
  assert.ok(files.length > 100, `射程异常：只读到 ${files.length} 个源文件`)
  const result = checkSageArchitectureRules({ files })
  assert.deepEqual(result.violations, [])
  for (const exception of LAYER_EXCEPTIONS) assert.ok(exception.reason.length > 0)
  for (const home of Object.values(CANONICAL_PRIMITIVES)) assert.ok(files.some((file) => file.path === home), home)
})
