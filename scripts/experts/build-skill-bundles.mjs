#!/usr/bin/env node
// CR-SB-003 (ADR-0431): deterministic generator & verifier for expert-skill-bundles.ts.
// Invariant I3: bundle = pure function of (skill-map.json, role-assignments.json); never reads itself to generate.
// Usage: node scripts/experts/build-skill-bundles.mjs [--write|--check]
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const repoRoot = fileURLToPath(new URL('../../', import.meta.url))
export const DEFAULT_SKILL_MAP_PATH = join(repoRoot, 'scripts/role-presets/skill-map.json')
export const DEFAULT_ROLE_ASSIGNMENTS_PATH = join(
  repoRoot,
  'packages/capabilities/dsh-overseas-skills/manifest/role-assignments.json',
)
export const DEFAULT_BUNDLE_OUT_PATH = join(
  repoRoot,
  'apps/sage-shell/src/product/app/desktop/expert-skill-bundles.ts',
)

const AGT_IDS = Array.from({ length: 50 }, (_, i) => `AGT-${String(i + 1).padStart(3, '0')}`)
const MGT_IDS = Array.from({ length: 3 }, (_, i) => `MGT-${String(i + 1).padStart(3, '0')}`)

export function buildSkillBundlesFromInputs(skillMapDoc, roleAssignmentsDoc) {
  const smSkills = skillMapDoc?.skills ?? {}
  const raSkills = roleAssignmentsDoc?.skills ?? {}
  const violations = []

  const l3Keys = Object.keys(smSkills)
  const l3Index = new Map(l3Keys.map((k, idx) => [k, idx]))
  const supplySet = new Set()
  for (const entry of Object.values(smSkills)) {
    for (const s of entry?.supply ?? []) {
      supplySet.add(s)
    }
  }

  // Check invariant: skill-map supply ∩ RA == all supply
  const missingInRa = [...supplySet].filter((s) => !(s in raSkills)).sort()
  if (missingInRa.length > 0) {
    violations.push(`skill-map supply missing in role-assignments.json (${missingInRa.length}): ${missingInRa.slice(0, 10).join(', ')}`)
  }

  // Collect per-seat mounts from role-assignments.json verified against skill-map.json
  const seatSkillMapItems = new Map(AGT_IDS.map((id) => [id, []]))
  const seatAddOnItems = new Map(AGT_IDS.map((id) => [id, []]))

  for (const [skillId, rec] of Object.entries(raSkills)) {
    const roles = Array.isArray(rec?.roles) ? rec.roles : []
    for (const r of roles) {
      const seatId = r?.id
      if (MGT_IDS.includes(seatId)) {
        violations.push(`MGT seat ${seatId} must not have runtime skill mounts in role-assignments.json (${skillId})`)
        continue
      }
      if (!seatSkillMapItems.has(seatId)) {
        violations.push(`Unknown seat ${seatId} in role-assignments.json (${skillId})`)
        continue
      }
      const source = r?.source ?? 'assigned'
      if (source === 'skill-map') {
        const resp = r?.responsibility ?? ''
        const l3Entry = smSkills[resp]
        const supplyList = Array.isArray(l3Entry?.supply) ? l3Entry.supply : []
        const posInSupply = supplyList.indexOf(skillId)
        if (posInSupply === -1) {
          violations.push(
            `Stale source=skill-map mount in role-assignments.json: ${skillId} -> ${seatId} (${resp}) is not in skill-map.json[${resp}].supply`,
          )
          continue
        }
        seatSkillMapItems.get(seatId).push({
          skillId,
          l3Order: l3Index.get(resp) ?? 9999,
          supplyOrder: posInSupply,
        })
      } else if (source === 'add-on') {
        if (!String(r?.approved_by ?? '').trim() || !String(r?.note ?? '').trim()) {
          violations.push(`add-on mount ${skillId} -> ${seatId} missing approved_by or note (G6)`)
          continue
        }
        seatAddOnItems.get(seatId).push(skillId)
      }
    }
  }

  const bundles = {}
  for (const agtId of AGT_IDS) {
    const smList = seatSkillMapItems.get(agtId) ?? []
    smList.sort((a, b) => a.l3Order - b.l3Order || a.supplyOrder - b.supplyOrder || a.skillId.localeCompare(b.skillId))
    const addOns = (seatAddOnItems.get(agtId) ?? []).slice().sort()
    const coreSkills = []
    for (const item of smList) {
      if (!coreSkills.includes(item.skillId)) coreSkills.push(item.skillId)
    }
    for (const skillId of addOns) {
      if (!coreSkills.includes(skillId)) coreSkills.push(skillId)
    }
    bundles[agtId] = {
      presetId: agtId.toLowerCase(),
      coreSkills,
    }
  }

  for (const mgtId of MGT_IDS) {
    bundles[mgtId] = {
      presetId: mgtId.toLowerCase(),
      coreSkills: [],
    }
  }

  return {
    bundles,
    stats: {
      supplyTotal: supplySet.size,
      supplyInRa: supplySet.size - missingInRa.length,
      agtSeats: AGT_IDS.length,
      mgtSeats: MGT_IDS.length,
      totalAgtSkillRefs: AGT_IDS.reduce((n, id) => n + bundles[id].coreSkills.length, 0),
      totalMgtSkillRefs: MGT_IDS.reduce((n, id) => n + bundles[id].coreSkills.length, 0),
    },
    violations,
  }
}

export function renderSkillBundlesModule(bundles) {
  const serialized = JSON.stringify(bundles, null, 2)
  return `import { SKILL_SOP_BRIEFS_PART_A } from './skill-sop-catalog-a.js'
import { BUILTIN_SITE_TEMPLATES, SKILL_SOP_BRIEFS_PART_B } from './skill-sop-catalog-b.js'
export { BUILTIN_SITE_TEMPLATES }
// Generated by scripts/experts/build-skill-bundles.mjs --write from scripts/role-presets/skill-map.json & packages/capabilities/dsh-overseas-skills/manifest/role-assignments.json. Do not edit by hand.
export const EXPERT_PRESET_BUNDLES: Readonly<Record<string, { readonly presetId: string; readonly coreSkills: readonly string[] }>> = ${serialized}

export const SKILL_SOP_BRIEFS: Readonly<Record<string, { readonly title: string; readonly summary: string; readonly sop: string }>> = /* @__PURE__ */ Object.assign({}, SKILL_SOP_BRIEFS_PART_A, SKILL_SOP_BRIEFS_PART_B)
`
}

export function checkSkillBundles({
  skillMapPath = DEFAULT_SKILL_MAP_PATH,
  roleAssignmentsPath = DEFAULT_ROLE_ASSIGNMENTS_PATH,
  bundleOutPath = DEFAULT_BUNDLE_OUT_PATH,
} = {}) {
  if (!existsSync(skillMapPath)) {
    return { passed: false, violations: [`Missing skill-map.json: ${skillMapPath}`] }
  }
  if (!existsSync(roleAssignmentsPath)) {
    return { passed: false, violations: [`Missing role-assignments.json: ${roleAssignmentsPath}`] }
  }
  if (!existsSync(bundleOutPath)) {
    return { passed: false, violations: [`Missing expert-skill-bundles.ts: ${bundleOutPath}`] }
  }

  const skillMapDoc = JSON.parse(readFileSync(skillMapPath, 'utf8'))
  const roleAssignmentsDoc = JSON.parse(readFileSync(roleAssignmentsPath, 'utf8'))
  const built = buildSkillBundlesFromInputs(skillMapDoc, roleAssignmentsDoc)
  const expectedModule = renderSkillBundlesModule(built.bundles)
  const currentModule = readFileSync(bundleOutPath, 'utf8')

  const violations = [...built.violations]
  if (currentModule !== expectedModule) {
    violations.push(
      'expert-skill-bundles.ts is out of sync with build-skill-bundles.mjs output — run node scripts/experts/build-skill-bundles.mjs --write',
    )
  }

  return {
    passed: violations.length === 0,
    violations,
    stats: built.stats,
    expectedModule,
  }
}

function parseArgs(argv) {
  const args = {
    mode: 'write',
    skillMapPath: DEFAULT_SKILL_MAP_PATH,
    roleAssignmentsPath: DEFAULT_ROLE_ASSIGNMENTS_PATH,
    bundleOutPath: DEFAULT_BUNDLE_OUT_PATH,
  }
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i]
    if (a === '--check') args.mode = 'check'
    else if (a === '--write') args.mode = 'write'
    else if (a === '--skill-map') args.skillMapPath = resolve(argv[++i])
    else if (a === '--role-assignments') args.roleAssignmentsPath = resolve(argv[++i])
    else if (a === '--out') args.bundleOutPath = resolve(argv[++i])
    else {
      console.error(`Usage: build-skill-bundles.mjs [--write|--check] [--skill-map <file>] [--role-assignments <file>] [--out <file>]`)
      process.exit(2)
    }
  }
  return args
}

export function runCli(argv = process.argv.slice(2)) {
  const args = parseArgs(argv)
  if (args.mode === 'check') {
    const res = checkSkillBundles(args)
    if (!res.passed) {
      for (const v of res.violations) console.error(`✗ ${v}`)
      process.exit(1)
    }
    console.log(
      `✓ expert-skill-bundles.ts up to date (supply∩RA ${res.stats.supplyInRa}/${res.stats.supplyTotal}, AGT refs ${res.stats.totalAgtSkillRefs}, MGT refs ${res.stats.totalMgtSkillRefs})`,
    )
    process.exit(0)
  }

  const skillMapDoc = JSON.parse(readFileSync(args.skillMapPath, 'utf8'))
  const roleAssignmentsDoc = JSON.parse(readFileSync(args.roleAssignmentsPath, 'utf8'))
  const built = buildSkillBundlesFromInputs(skillMapDoc, roleAssignmentsDoc)
  if (built.violations.length > 0) {
    for (const v of built.violations) console.error(`✗ ${v}`)
    process.exit(1)
  }
  const mod = renderSkillBundlesModule(built.bundles)
  writeFileSync(args.bundleOutPath, mod, 'utf8')
  console.log(
    `✓ expert-skill-bundles.ts written (supply∩RA ${built.stats.supplyInRa}/${built.stats.supplyTotal}, AGT refs ${built.stats.totalAgtSkillRefs}, MGT refs ${built.stats.totalMgtSkillRefs})`,
  )
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCli()
}
