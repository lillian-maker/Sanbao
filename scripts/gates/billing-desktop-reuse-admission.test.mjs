import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { checkBillingDesktopReuseAdmission, MAP_PATH, ASSETS_PATH } from './billing-desktop-reuse-admission.mjs'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../..')
const read = (path) => readFileSync(join(repoRoot, path), 'utf8')
function check(mutate = () => {}, extra = {}) {
  const map = JSON.parse(read(MAP_PATH))
  const assets = JSON.parse(read(ASSETS_PATH))
  mutate(map, assets)
  return checkBillingDesktopReuseAdmission({ repoRoot, readFile: (path) => {
    if (path === MAP_PATH) return JSON.stringify(map)
    if (path === ASSETS_PATH) return JSON.stringify(assets)
    return Object.hasOwn(extra, path) ? extra[path] : read(path)
  } })
}

test('冻结基线完整且迁移 pending 时，仅准入台账通过', () => {
  const result = check()
  assert.equal(result.passed, true, result.violations.join('\n'))
  assert.deepEqual(result.counts, { routes: 60, routeFrames: 218, overlayFrames: 11, uniqueFrames: 229, pending: 229, verified: 0 })
  assert.match(result.note, /不证明产品运行/u)
})

const mutations = [
  ['漏 route', (m) => m.routes.pop(), /route/u],
  ['重复 route', (m) => { m.routes[1].route = m.routes[0].route }, /route/u],
  ['漏 frame', (m) => m.routes[0].frames.pop(), /frame/u],
  ['重复 frame', (m) => { m.routes[1].frames[0].id = m.routes[0].frames[0].id }, /frame/u],
  ['同步伪缩分母', (m, a) => { m.routes.pop(); m.denominator.routes--; a.surfaceWitness.routes.pop() }, /见证|分母/u],
  ['未知 ticket', (m) => { m.routes[0].primaryTicket = 'BR-99' }, /ticket/u],
  ['挪到另一已知主责', (m) => { m.routes[0].primaryTicket = 'BR-07' }, /ticket/u],
  ['frame 状态缺失', (m) => { delete m.routes[0].frames[0].migration.verification }, /verification/u],
  ['frame 假 verified', (m) => { m.routes[0].frames[0].migration.verification = 'verified' }, /证据|implementation/u],
  ['deferred 变 ready', (m) => { m.routes[7].plan.exposure = 'product-ready' }, /deferred/u],
  ['design 板开放', (m) => { m.routes[42].plan.exposure = 'product-ready' }, /design-only/u],
  ['暂缓无原因', (m) => { m.routes[7].plan.reason = '' }, /reason/u],
  ['frame 覆盖逃逸暂缓', (m) => { m.routes[7].frames[0].migration.disposition = 'adapt' }, /disposition/u],
  ['demo 放行', (m) => { m.admissionPolicy.demo = 'allowed' }, /demo/u],
  ['资产映射缺失', (m, a) => { delete a.groups[0].files[Object.keys(a.groups[0].files)[0]] }, /资产/u],
  ['资产许可缺失', (m, a) => { delete a.groups[0].license }, /许可/u],
  ['项目权利扩张为公开再授权', (m, a) => { a.rights.scope = '允许任何第三方公开分发与商业再授权' }, /权利范围/u],
  ['页面顶层伪完成', (m) => { m.status = 'product-ready' }, /status/u],
  ['资产顶层伪完成', (m, a) => { a.status = 'migrated-and-verified' }, /status/u],
  ['页面顶层状态缺失', (m) => { delete m.status }, /status/u],
  ['资产顶层状态缺失', (m, a) => { delete a.status }, /status/u],
  ['字体许可缺失', (m, a) => { delete a.fontLicenses[0].evidence }, /OFL/u],
  ['历史头像误准入', (m, a) => { a.exclusions[0].admission = 'admitted' }, /excluded-unselected/u],
  ['来源 ref 改变', (m) => { m.source.ref = '0'.repeat(40) }, /来源/u],
  ['未知帧替换而数量不变', (m) => { m.routes[0].frames[0].id = '999:999' }, /frame/u],
]
for (const [name, mutate, pattern] of mutations) {
  test(name + ' 必须拒绝', () => {
    const result = check(mutate)
    assert.equal(result.passed, false)
    assert.match(result.violations.join('\n'), pattern)
  })
}

for (const [name, readFile] of [
  ['空输入', () => ''],
  ['不可读', () => { throw new Error('unreadable fixture') }],
  ['空对象', () => '{}'],
]) {
  test(name + ' 不得假绿或抛出未处理异常', () => {
    const result = checkBillingDesktopReuseAdmission({ repoRoot, readFile })
    assert.equal(result.passed, false)
    assert.ok(result.violations.length > 0)
  })
}

const hash = (text) => createHash('sha256').update(text).digest('hex')
function completion(mutateProof = () => {}, mutateMigration = () => {}) {
  const sourcePath = 'apps/sage-shell/src/product/app/desktop/desktop-composer.tsx'
  const proofPath = 'docs/evidence/br01-test-completion.json'
  const proof = { schemaVersion: 1, sourceRef: 'aecc23cbe39d7fb6e8e64454ac7a3592fa9e93f7', frameId: '663:2', ticket: 'BR-06',
    implementationFiles: [{ path: sourcePath, sha256: hash(read(sourcePath)) }],
    verification: { kind: 'runtime', result: 'pass', exitCode: 0, command: 'fixture-only-not-real-product-evidence' } }
  mutateProof(proof)
  const raw = JSON.stringify(proof)
  return check((m) => {
    const state = { implementation: 'implemented', verification: 'verified', exposure: 'product-ready', evidence: { path: proofPath, sha256: hash(raw) } }
    mutateMigration(state)
    m.routes[0].frames[0].migration = state
  }, { [proofPath]: raw })
}

test('未来 implemented/verified 可携同版本仓内证据记录，不永久锁 pending', () => {
  const result = completion()
  assert.equal(result.passed, true, result.violations.join('\n'))
  assert.equal(result.counts.verified, 1)
})

for (const [name, mutate] of [
  ['错 frame', (p) => { p.frameId = 'wrong' }],
  ['错源版本', (p) => { p.sourceRef = '0'.repeat(40) }],
  ['实现已漂移', (p) => { p.implementationFiles[0].sha256 = '0'.repeat(64) }],
  ['实现路径越界', (p) => { p.implementationFiles[0].path = '../outside' }],
  ['只有源码检查', (p) => { p.verification.kind = 'source' }],
]) {
  test(name + ' 的完成证据必须拒绝', () => { assert.equal(completion(mutate).passed, false) })
}
test('完成证据不得依赖 tmp 或仓外路径', () => {
  for (const path of ['tmp/proof.json', '../proof.json', '/proof.json']) {
    assert.equal(completion(() => {}, (m) => { m.evidence.path = path }).passed, false)
  }
})
test('用户归属声明文件不可读必须拒绝', () => {
  const result = check(() => {}, { 'docs/notes/proposed/architecture/2026-11-26-billing-accounts-desktop-reuse.md': '' })
  assert.equal(result.passed, false)
})

for (const [name, from, to] of [
  ['票据正文挪走主责', 'BR-03、BR-05；05、10。', 'BR-03、BR-05；05。'],
  ['票据正文重复主责', 'BR-03、BR-05；05、10。', 'BR-03、BR-05；01、05、10。'],
]) {
  test(name + ' 必须与 map 对账', () => {
    const path = 'docs/plans/2026-11-26-billing-accounts-desktop-reuse-tickets.md'
    const baseline = read(path)
    assert.ok(baseline.includes(from))
    const result = check(() => {}, { [path]: baseline.replace(from, to) })
    assert.equal(result.passed, false)
    assert.match(result.violations.join('\n'), /ticket/u)
  })
}
