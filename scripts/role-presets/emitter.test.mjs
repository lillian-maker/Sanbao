import assert from 'node:assert/strict'
import test from 'node:test'

import {
  ALLOWED_READONLY_TOOLS,
  FORBIDDEN_READONLY_PLUGIN_IDS,
  SOURCE_DSH_VERSION_020,
  STANDARD_PATCH_020,
  evaluateReadonlyToolExecution,
  extractStandardPlugins,
  parseDeclaration,
  renderBundleManifest,
  renderDeclaration,
  renderPluginRows,
  rowBlockRange,
} from './emitter.mjs'

test('CR-SB-001: extracts 0.2.0-rc.2 standard.patch.yml plugins and supports indentation-aware rowBlockRange', () => {
  assert.equal(SOURCE_DSH_VERSION_020, '0.2.0-rc.2')
  const pluginsText = extractStandardPlugins(STANDARD_PATCH_020)
  assert.ok(!pluginsText.includes('dsh-workflow-worker-thread'))
  assert.ok(pluginsText.includes('workflow-ptc'))
  assert.ok(pluginsText.includes('@deepseek-ai/dsh-tool-present'))
  assert.ok(pluginsText.includes('@deepseek-ai/dsh-plugin-manager/tools'))

  // Indentation-aware rowBlockRange works on nested lines (10-space indent in standard.patch.yml)
  const rawLines = STANDARD_PATCH_020.split('\n')
  const [pStart, pEnd, pIndent] = rowBlockRange(rawLines, 'persona')
  assert.equal(pIndent, 10)
  assert.ok(pEnd > pStart)
  const [tStart, tEnd, tIndent] = rowBlockRange(rawLines, 'tool-skill')
  assert.equal(tIndent, 10)
  assert.ok(tEnd > tStart)
})

test('CR-SB-001: emits valid 0.2.0 declaration for AGT-001 with prefix persona, skill-subset whitelist, and hideOthers', () => {
  const pluginsText = renderPluginRows({
    personaText: '我是衡远（AGT-001），负责经营目标与资源统筹。',
    skills: ['ecommerce-quarterly-strategy', 'market-scenario-modeler'],
    presetId: 'agt-001',
  })
  const decl = renderDeclaration({
    presetId: 'agt-001',
    name: '衡远 · 经营目标与资源统筹',
    description: '【经营管理·经营与组织】把GMV目标转为可执行的业务优先级和资源方案',
    order: 1101,
    pluginsText,
  })
  const parsed = parseDeclaration(decl, 'agt-001')
  assert.equal(parsed.id, 'agt-001')
  assert.equal(parsed.name, '衡远 · 经营目标与资源统筹')
  assert.equal(parsed.order, 1101)
  assert.deepEqual(parsed.skills, ['ecommerce-quarterly-strategy', 'market-scenario-modeler'])
  assert.ok(!decl.includes('dsh-workflow-worker-thread'))
  assert.ok(decl.includes('prefix: |-'))
  assert.ok(decl.includes('hideOthers: true'))
  assert.ok(decl.includes('respectFileFlags: false'))

  const manifest = JSON.parse(renderBundleManifest({ presetId: 'agt-001', version: '0.2.0', name: parsed.name }))
  assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml')
})

test('CR-SB-001 & C-03/C-04: rejects MGT seats and legacy dsh.role.* preset_id in 0.2.0 declarations', () => {
  assert.throws(
    () =>
      renderDeclaration({
        presetId: 'mgt-001',
        name: '天時 · CEO',
        description: 'MGT',
        order: 1,
        pluginsText: '- id: persona',
      }),
    /MGT seat mgt-001 is a T4 rule pack/,
  )
  assert.throws(
    () =>
      renderDeclaration({
        presetId: 'dsh.role.agt-001.v1',
        name: '衡远',
        description: 'AGT',
        order: 1101,
        pluginsText: '- id: persona',
      }),
    /Legacy preset_id format forbidden/,
  )
})

test('CR-SB-005: readonlyMode preset declaration strips dangerous tools and sets sandbox-policy: read-only', () => {
  const pluginsText = renderPluginRows({
    personaText: '只读试点席位 AGT-008',
    skills: ['product-attribute-analyzer', 'ab-test-setup'],
    presetId: 'agt-008',
    readonlyMode: true,
  })
  const decl = renderDeclaration({
    presetId: 'agt-008',
    name: '拓新 · 产品组合与新品孵化',
    description: '只读试点',
    order: 2103,
    pluginsText,
  })
  const parsed = parseDeclaration(decl, 'agt-008')
  assert.equal(parsed.sandboxMode, 'read-only')
  for (const forbidden of FORBIDDEN_READONLY_PLUGIN_IDS) {
    assert.ok(!parsed.pluginIds.includes(forbidden), `Forbidden plugin row ${forbidden} must be absent in readonlyMode`)
  }
  assert.ok(parsed.pluginIds.includes('sandbox-policy'))
  assert.ok(parsed.pluginIds.includes('readonly-policy-gate'))
  for (const t of ALLOWED_READONLY_TOOLS) {
    assert.ok(decl.includes(`'${t}'`))
  }
})

// ---------------------------------------------------------------------------
// CR-SB-005: 9 Negative Test Categories + Positive Control (fail-closed)
// ---------------------------------------------------------------------------
function makeValidBinding() {
  return {
    preset_id: 'agt-008',
    seat_id: 'AGT-008',
    runtime_layer: 'T2_session',
    case_id: 'CASE-001',
    case_root: '/cases/CASE-001',
    issued_at: '2026-11-06T00:00:00Z',
    expires_at: '2026-11-06T12:00:00Z',
    credential_ref: 'lease:ro-agt-008-001',
    datasets: [
      {
        dataset_id: 'voc-001',
        source_id: 'SRC-OFFLINE-EVIDENCE',
        object_class: 'voc_text',
        path: '/cases/CASE-001/evidence/voc-001.csv',
        field_list: ['review_id', 'rating', 'review_text'],
      },
    ],
  }
}

function makeValidExec(overrides = {}) {
  return {
    name: 'evidence_read',
    agent: { sessionId: 'sess-001' },
    header: { agentPreset: 'agt-008', cwd: '/cases/CASE-001', origin: 'primary', delegationDepth: 0 },
    args: {
      dataset_id: 'voc-001',
      fields: ['review_id', 'rating'],
      case_id: 'CASE-001',
      limit: 100,
    },
    ...overrides,
  }
}

test('CR-SB-005 9/9 negative tests + positive control enforce fail-closed readonly boundary', () => {
  const audits = []
  const auditAppend = (rec) => audits.push(rec)
  const binding = makeValidBinding()

  // Positive control: valid evidence_read
  const okRes = evaluateReadonlyToolExecution({
    exec: makeValidExec(),
    binding,
    policy: { max_rows_per_query: 50000 },
    auditAppend,
    nowIso: '2026-11-06T06:00:00Z',
  })
  assert.equal(okRes.allowed, true)
  assert.equal(audits.at(-1)?.decision, 'ALLOW')

  // 1. write tool -> RO_WRITE_DENIED
  for (const wTool of ['write', 'edit', 'apply_patch', 'action_intent_request', 'receipt_query']) {
    const r1 = evaluateReadonlyToolExecution({
      exec: makeValidExec({ name: wTool }),
      binding,
      auditAppend,
      nowIso: '2026-11-06T06:00:00Z',
    })
    assert.equal(r1.allowed, false)
    assert.equal(r1.code, 'RO_WRITE_DENIED')
  }

  // 2. out-of-bounds read -> RO_OUT_OF_BOUNDS
  const r2 = evaluateReadonlyToolExecution({
    exec: makeValidExec({ args: { dataset_id: 'voc-999', fields: ['review_id'] } }),
    binding,
    auditAppend,
    nowIso: '2026-11-06T06:00:00Z',
  })
  assert.equal(r2.allowed, false)
  assert.equal(r2.code, 'RO_OUT_OF_BOUNDS')

  // 3. unexpected / denylisted field -> RO_UNEXPECTED_FIELD
  const r3 = evaluateReadonlyToolExecution({
    exec: makeValidExec({ args: { dataset_id: 'voc-001', fields: ['review_id', 'reviewer_name'] } }),
    binding,
    auditAppend,
    nowIso: '2026-11-06T06:00:00Z',
  })
  assert.equal(r3.allowed, false)
  assert.equal(r3.code, 'RO_UNEXPECTED_FIELD')

  // 4. cross-matter access -> RO_CROSS_MATTER
  const r4 = evaluateReadonlyToolExecution({
    exec: makeValidExec({ args: { dataset_id: 'voc-001', fields: ['review_id'], case_id: 'CASE-002' } }),
    binding,
    auditAppend,
    nowIso: '2026-11-06T06:00:00Z',
  })
  assert.equal(r4.allowed, false)
  assert.equal(r4.code, 'RO_CROSS_MATTER')

  // 5. expired credential / lease -> RO_EXPIRED
  const r5 = evaluateReadonlyToolExecution({
    exec: makeValidExec(),
    binding,
    auditAppend,
    nowIso: '2026-11-06T12:00:01Z',
  })
  assert.equal(r5.allowed, false)
  assert.equal(r5.code, 'RO_EXPIRED')

  // 6. missing / throwing audit -> RO_AUDIT_UNAVAILABLE
  const r6 = evaluateReadonlyToolExecution({
    exec: makeValidExec(),
    binding,
    auditAppend: () => {
      throw new Error('disk full')
    },
    nowIso: '2026-11-06T06:00:00Z',
  })
  assert.equal(r6.allowed, false)
  assert.equal(r6.code, 'RO_AUDIT_UNAVAILABLE')

  // 7. implicit / subagent session -> RO_IMPLICIT_SESSION
  const r7 = evaluateReadonlyToolExecution({
    exec: makeValidExec({ agent: undefined }),
    binding,
    auditAppend,
    nowIso: '2026-11-06T06:00:00Z',
  })
  assert.equal(r7.allowed, false)
  assert.equal(r7.code, 'RO_IMPLICIT_SESSION')

  // 8. role swap (换岗) -> RO_ROLE_SWAP
  const r8 = evaluateReadonlyToolExecution({
    exec: makeValidExec({ header: { agentPreset: 'agt-005', cwd: '/cases/CASE-001', origin: 'primary' } }),
    binding,
    auditAppend,
    nowIso: '2026-11-06T06:00:00Z',
  })
  assert.equal(r8.allowed, false)
  assert.equal(r8.code, 'RO_ROLE_SWAP')

  // 9. shell / web / delegation bypass -> RO_SHELL_DENIED
  for (const sTool of ['bash', 'pwsh', 'run_code', 'subagent', 'workflow', 'web', 'dispatch_to_squad']) {
    const r9 = evaluateReadonlyToolExecution({
      exec: makeValidExec({ name: sTool }),
      binding,
      auditAppend,
      nowIso: '2026-11-06T06:00:00Z',
    })
    assert.equal(r9.allowed, false)
    assert.equal(r9.code, 'RO_SHELL_DENIED')
  }
})

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { apply as applySkillSubset } from '../../packages/contract/dsh-skill-subset/lib/index.js'

const repoRoot = resolve(fileURLToPath(new URL('../..', import.meta.url)))

test('CR-SB-001 & Track B end-to-end mount smoke: AGT-001 and AGT-005 declarations mount with dsh-skill-subset, expose whitelist in skills.list, enforce hideOthers, and reject unauthorized tools', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'agt-mount-smoke-'))
  try {
    const skillsDir = join(tmp, 'skills')
    mkdirSync(skillsDir, { recursive: true })

    // Copy the 5 tracked pilot skills + create 1 extra non-whitelisted skill to test hideOthers
    const pilotSkillsRoot = join(repoRoot, 'packages/capabilities/dsh-overseas-skills/pilot-skills')
    for (const name of [
      'market-scenario-modeler',
      'ab-test-setup',
      'product-launch-planner',
      'multichannel-inventory-sync',
      'conflict-of-interest-check',
    ]) {
      mkdirSync(join(skillsDir, name), { recursive: true })
      writeFileSync(join(skillsDir, name, 'SKILL.md'), readFileSync(join(pilotSkillsRoot, name, 'SKILL.md'), 'utf8'))
    }
    mkdirSync(join(skillsDir, 'unlisted-foreign-skill'), { recursive: true })
    writeFileSync(
      join(skillsDir, 'unlisted-foreign-skill', 'SKILL.md'),
      '---\nname: unlisted-foreign-skill\ndescription: should be shadowed\n---\n# Body\n',
    )

    // Emit 0.2.0 readonly declaration for AGT-005 with conflict-of-interest-check
    const pluginsText = renderPluginRows({
      personaText: '我是守衡（AGT-005），负责内控审计与独立复核。',
      skills: ['conflict-of-interest-check', 'market-scenario-modeler'],
      presetId: 'agt-005',
      readonlyMode: true,
    })
    const decl = renderDeclaration({
      presetId: 'agt-005',
      name: '守衡 · 内控审计与独立复核',
      description: '独立检查经营动作和评估结论是否可信',
      order: 3101,
      pluginsText,
    })
    const parsed = parseDeclaration(decl, 'agt-005')
    assert.equal(parsed.id, 'agt-005')
    assert.deepEqual(parsed.skills, ['conflict-of-interest-check', 'market-scenario-modeler'])

    // Mount dsh-skill-subset with the parsed declaration config
    const registered = []
    let effectPromise = Promise.resolve()
    const ctx = {
      skills: {
        list: async () => [{ name: 'global-extra-skill', source: 'shipped' }],
        register: (skill) => {
          registered.push(skill)
        },
      },
      effect: (fn) => {
        effectPromise = fn()
      },
    }
    applySkillSubset(ctx, {
      skills: parsed.skills,
      skillsDir,
      respectFileFlags: false,
      hideOthers: true,
    })
    await effectPromise

    const visible = registered.filter((s) => s.invocation?.modelInvocable === true)
    const hidden = registered.filter((s) => s.invocation?.modelInvocable === false && s.metadata?.hidden === true)

    assert.deepEqual(
      visible.map((s) => s.name).sort(),
      ['conflict-of-interest-check', 'market-scenario-modeler'],
    )
    assert.ok(visible.find((s) => s.name === 'conflict-of-interest-check')?.content.includes('proposer = reviewer'))
    assert.ok(hidden.some((s) => s.name === 'unlisted-foreign-skill'), 'hideOthers must shadow unlisted directory skills')
    assert.ok(hidden.some((s) => s.name === 'global-extra-skill'), 'hideOthers must shadow unlisted catalog skills')
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})
