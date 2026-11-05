// CR-SB-003 & CR-SB-004 (ADR-0431): Sage gate checking expert-registry.json (12 semantic fields,
// display_* isolation, MGT sourceRefs 12/12, source_snapshot, renderer projection) and
// expert-skill-bundles.ts (supply ∩ RA = 251/251, byte-identical bundle output, 0 out-of-expectation
// refs, 0 dangling refs, MGT coreSkills empty).
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { validateExpertRegistry } from '../experts/build-expert-registry.mjs'
import { checkSkillBundles } from '../experts/build-skill-bundles.mjs'
import { assertExpertProjectionCurrent } from '../experts/renderer-assets.mjs'

const repoRoot = resolve(fileURLToPath(new URL('../..', import.meta.url)))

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

  return {
    passed: violations.length === 0,
    violations,
    note:
      violations.length === 0
        ? `expert-registry (53 seats, 12 semantic fields, MGT 12/12 sourceRefs, display_* isolated) & expert-skill-bundles (supply∩RA ${bundleCheck.stats?.supplyInRa ?? 0}/${bundleCheck.stats?.supplyTotal ?? 0}, AGT refs ${bundleCheck.stats?.totalAgtSkillRefs ?? 0}, MGT refs ${bundleCheck.stats?.totalMgtSkillRefs ?? 0}) verified`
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
