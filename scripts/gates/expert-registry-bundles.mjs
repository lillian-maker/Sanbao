// CR-SB-001 / CR-SB-002 / CR-SB-003 / CR-SB-004 / CR-SB-005 & Track B (ADR-0431 / ADR-0432):
// Sage gate checking expert-registry.json, expert-skill-bundles.ts, Track B pilot skills + add-on,
// 0.2.0 preset declaration emitter, and read-only tool-layer enforcement.
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { validateExpertRegistry } from '../experts/build-expert-registry.mjs'
import { checkSkillBundles } from '../experts/build-skill-bundles.mjs'
import { assertExpertProjectionCurrent } from '../experts/renderer-assets.mjs'
import {
  FORBIDDEN_READONLY_PLUGIN_IDS,
  SOURCE_DSH_VERSION_020,
  STANDARD_PATCH_020,
  extractStandardPlugins,
  parseDeclaration,
  renderDeclaration,
  renderPluginRows,
} from '../role-presets/emitter.mjs'

const repoRoot = resolve(fileURLToPath(new URL('../..', import.meta.url)))

const PILOT_SKILL_NAMES = [
  'market-scenario-modeler',
  'ab-test-setup',
  'product-launch-planner',
  'multichannel-inventory-sync',
  'conflict-of-interest-check',
]

export function checkExpertRegistryAndBundles(options = {}) {
  const registryPath = options.registryPath ?? join(repoRoot, 'assets/experts/expert-registry.json')
  const assetsRoot = options.assetsRoot ?? join(repoRoot, 'assets/experts')
  const projectionPath =
    options.projectionPath ?? join(repoRoot, 'apps/sage-shell/src/product/app/desktop/expert-registry.generated.ts')
  const skillMapPath = options.skillMapPath ?? join(repoRoot, 'scripts/role-presets/skill-map.json')
  const roleAssignmentsPath =
    options.roleAssignmentsPath ??
    join(repoRoot, 'packages/capabilities/dsh-overseas-skills/manifest/role-assignments.json')
  const bundleOutPath =
    options.bundleOutPath ?? join(repoRoot, 'apps/sage-shell/src/product/app/desktop/expert-skill-bundles.ts')
  const pilotSkillsDir =
    options.pilotSkillsDir ?? join(repoRoot, 'packages/capabilities/dsh-overseas-skills/pilot-skills')

  const violations = []

  if (!existsSync(registryPath)) {
    violations.push(`Missing expert-registry.json: ${registryPath}`)
  } else {
    const registry = JSON.parse(readFileSync(registryPath, 'utf8'))
    const regViolations = validateExpertRegistry(registry, {
      projectionPath,
      roleRecordsPath: options.roleRecordsPath,
      presetGenPath: options.presetGenPath,
      sourceDir: options.sourceDir,
    })
    violations.push(...regViolations)

    if (options.checkProjection !== false) {
      try {
        assertExpertProjectionCurrent(assetsRoot, projectionPath)
      } catch (err) {
        violations.push(err instanceof Error ? err.message : String(err))
      }
    }
  }

  const bundleCheck = checkSkillBundles({
    skillMapPath,
    roleAssignmentsPath,
    bundleOutPath,
  })
  if (!bundleCheck.passed) {
    violations.push(...bundleCheck.violations)
  }

  // Track B: verify the 5 pilot skills exist in pilot-skills/ with disable-model-invocation: true
  if (options.checkPilotSkills !== false) {
    for (const skillName of PILOT_SKILL_NAMES) {
      const skillFile = join(pilotSkillsDir, skillName, 'SKILL.md')
      if (!existsSync(skillFile)) {
        violations.push(`Missing pilot skill SKILL.md: ${skillFile}`)
        continue
      }
      const text = readFileSync(skillFile, 'utf8')
      if (!/^disable-model-invocation:\s*true\s*$/m.test(text)) {
        violations.push(`Pilot skill ${skillName} must set disable-model-invocation: true`)
      }
      if (text.includes('references/zh-meta.md')) {
        violations.push(`Pilot skill ${skillName} contains broken reference references/zh-meta.md`)
      }
    }
  }

  // CR-SB-001 & CR-SB-005: verify 0.2.0 declaration emitter and readonly plugin trimming
  if (options.checkEmitter !== false) {
    try {
      if (SOURCE_DSH_VERSION_020 !== '0.2.0-rc.2') {
        violations.push(`Expected SOURCE_DSH_VERSION_020=0.2.0-rc.2, got ${SOURCE_DSH_VERSION_020}`)
      }
      const basePlugins = extractStandardPlugins(STANDARD_PATCH_020)
      const roPlugins = renderPluginRows({
        personaText: 'AGT-001 readonly smoke',
        skills: ['ecommerce-quarterly-strategy', 'market-scenario-modeler'],
        presetId: 'agt-001',
        basePluginsText: basePlugins,
        readonlyMode: true,
      })
      const decl = renderDeclaration({
        presetId: 'agt-001',
        name: '衡远 · 经营目标与资源统筹',
        description: '只读试点声明',
        order: 1101,
        pluginsText: roPlugins,
      })
      const parsed = parseDeclaration(decl, 'agt-001')
      if (parsed.sandboxMode !== 'read-only') {
        violations.push(`Expected readonly declaration sandboxMode=read-only, got ${parsed.sandboxMode}`)
      }
      for (const badId of FORBIDDEN_READONLY_PLUGIN_IDS) {
        if (parsed.pluginIds.includes(badId)) {
          violations.push(`Readonly declaration contains forbidden plugin id: ${badId}`)
        }
      }
    } catch (err) {
      violations.push(`Emitter self-check failed: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  return {
    passed: violations.length === 0,
    violations,
    note:
      violations.length === 0
        ? `expert-registry (53 seats, 12 semantic fields, MGT 12/12 sourceRefs, display_* isolated), expert-skill-bundles (supply∩RA ${bundleCheck.stats?.supplyInRa ?? 0}/${bundleCheck.stats?.supplyTotal ?? 0}, AGT refs ${bundleCheck.stats?.totalAgtSkillRefs ?? 0}, MGT refs ${bundleCheck.stats?.totalMgtSkillRefs ?? 0}), 5 pilot skills, 0.2.0 emitter & readonly gate verified`
        : `expert-registry / skill-bundles check failed (${violations.length} violations)`,
  }
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  const res = checkExpertRegistryAndBundles()
  if (!res.passed) {
    for (const v of res.violations) process.stderr.write(`✗ ${v}\n`)
    process.exit(1)
  }
  process.stdout.write(`✓ ${res.note}\n`)
}
