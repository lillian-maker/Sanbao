/** W9-B-2 / ADR-0517 D2–D3: skill bundle materialization into the runtime-discovered root.
 *
 * `<harnessHome>/skills/<id>/SKILL.md` is the one authoritative install root — the same
 * `$DSH_HOME/skills` user-dsh root skill-filesystem scans by default. These specs prove the
 * write lands real files, refuses unsafe payloads under named codes, and that the skills
 * roster treats a declaration row as invocable only while its body exists.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import type { SagePaths } from '../src/profile/paths.js'
import { installSkillFiles, skillBodyExists } from '../src/main/skill-install.js'
import { writeExtensionsCategoryLayer } from '../src/main/extensions.js'
import { buildLocalSkillsRoster, createKnowledgeAndCollaborationWiring } from '../src/main/main-collaboration-knowledge-wiring.js'

const cleanups: Array<() => void> = []
afterEach(() => {
  let cleanup = cleanups.pop()
  while (cleanup !== undefined) {
    cleanup()
    cleanup = cleanups.pop()
  }
})

function freshPaths(): { paths: SagePaths, root: string, harnessHome: string } {
  const root = mkdtempSync(join(tmpdir(), 'sage-skill-install-'))
  cleanups.push(() => rmSync(root, { recursive: true, force: true }))
  const harnessHome = join(root, 'harness')
  const paths = { root, harnessHome } as SagePaths
  return { paths, root, harnessHome }
}

const SKILL_MD = [
  '---',
  'name: deep-research',
  'description: 围绕研究主题收集资料，验证来源并进行交叉比对，整理为有引用支持的研究报告。',
  '---',
  '',
  '# Deep Research',
  '',
].join('\n')

describe('installSkillFiles — materialization into the runtime skills root', () => {
  it('writes SKILL.md and nested resources under <harnessHome>/skills/<id>/', () => {
    const { harnessHome } = freshPaths()
    const outcome = installSkillFiles(harnessHome, 'deep-research', [
      { path: 'SKILL.md', content: SKILL_MD },
      { path: 'references/checklist.md', content: '# Checklist\n' },
    ])
    expect(outcome).toEqual({ state: 'installed' })
    expect(readFileSync(join(harnessHome, 'skills', 'deep-research', 'SKILL.md'), 'utf8')).toBe(SKILL_MD)
    expect(readFileSync(join(harnessHome, 'skills', 'deep-research', 'references', 'checklist.md'), 'utf8')).toBe('# Checklist\n')
    expect(skillBodyExists(harnessHome, 'deep-research')).toBe(true)
    expect(skillBodyExists(harnessHome, 'other-skill')).toBe(false)
  })

  it('is idempotent — reinstall overwrites payload files and leaves unknown files', () => {
    const { harnessHome } = freshPaths()
    installSkillFiles(harnessHome, 'deep-research', [{ path: 'SKILL.md', content: SKILL_MD }])
    const extra = join(harnessHome, 'skills', 'deep-research', 'notes.md')
    writeFileSync(extra, 'user note\n')
    installSkillFiles(harnessHome, 'deep-research', [{ path: 'SKILL.md', content: `${SKILL_MD}v2\n` }])
    expect(readFileSync(join(harnessHome, 'skills', 'deep-research', 'SKILL.md'), 'utf8')).toBe(`${SKILL_MD}v2\n`)
    expect(readFileSync(extra, 'utf8')).toBe('user note\n')
  })

  it('refuses unsafe ids, escaping paths, and oversized payloads under named codes', () => {
    const { harnessHome } = freshPaths()
    expect(installSkillFiles(harnessHome, 'Deep_Research', [{ path: 'SKILL.md', content: SKILL_MD }]))
      .toEqual({ state: 'refused', code: 'skill-id-refused' })
    expect(installSkillFiles(harnessHome, '../escape', [{ path: 'SKILL.md', content: SKILL_MD }]))
      .toEqual({ state: 'refused', code: 'skill-id-refused' })
    expect(installSkillFiles(harnessHome, 'deep-research', [{ path: '../evil.md', content: 'x' }]))
      .toEqual({ state: 'refused', code: 'skill-path-refused' })
    expect(installSkillFiles(harnessHome, 'deep-research', [{ path: 'a//b.md', content: 'x' }]))
      .toEqual({ state: 'refused', code: 'skill-path-refused' })
    expect(installSkillFiles(harnessHome, 'deep-research', [{ path: 'SKILL.md', content: '' }]))
      .toEqual({ state: 'refused', code: 'skill-files-refused' })
    expect(installSkillFiles(harnessHome, 'deep-research', Array.from({ length: 17 }, (_, i) => ({ path: `f${String(i)}.md`, content: 'x' }))))
      .toEqual({ state: 'refused', code: 'skill-files-refused' })
    expect(existsSync(join(harnessHome, 'skills'))).toBe(false)
  })

  it('reports unavailable when the skills root cannot be created', () => {
    const root = mkdtempSync(join(tmpdir(), 'sage-skill-install-fail-'))
    cleanups.push(() => rmSync(root, { recursive: true, force: true }))
    const blocker = join(root, 'blocker')
    writeFileSync(blocker, 'not a directory\n')
    const outcome = installSkillFiles(join(blocker, 'harness'), 'deep-research', [{ path: 'SKILL.md', content: SKILL_MD }])
    expect(outcome).toEqual({ state: 'unavailable', code: 'skill-write-unavailable' })
  })
})

describe('install-extension wiring — files payload materializes, declaration stays a receipt', () => {
  it('writes the bundle to disk AND the declaration row, answering saved', () => {
    const { paths, harnessHome } = freshPaths()
    const wiring = createKnowledgeAndCollaborationWiring(paths)
    const outcome = wiring.knowledgeWiring.knowledgeCreate({
      kind: 'install-extension',
      category: 'skills',
      id: 'deep-research',
      displayName: '深入研究',
      version: '1.0.0',
      files: [{ path: 'SKILL.md', content: SKILL_MD }],
    })
    expect(outcome).toMatchObject({ state: 'saved', baseId: 'ext-declaration' })
    expect(readFileSync(join(harnessHome, 'skills', 'deep-research', 'SKILL.md'), 'utf8')).toBe(SKILL_MD)
  })

  it('keeps a files-less skills write as declaration receipt only — no bundle appears', () => {
    const { paths, harnessHome } = freshPaths()
    const wiring = createKnowledgeAndCollaborationWiring(paths)
    const outcome = wiring.knowledgeWiring.knowledgeCreate({
      kind: 'install-extension',
      category: 'skills',
      id: 'receipt-only',
      displayName: '仅回执',
    })
    expect(outcome).toMatchObject({ state: 'saved' })
    expect(existsSync(join(harnessHome, 'skills'))).toBe(false)
  })

  it('answers the named refusal and writes nothing when the payload is refused', () => {
    const { paths, harnessHome } = freshPaths()
    const wiring = createKnowledgeAndCollaborationWiring(paths)
    const outcome = wiring.knowledgeWiring.knowledgeCreate({
      kind: 'install-extension',
      category: 'skills',
      id: 'Bad_Id',
      displayName: '坏编号',
      files: [{ path: 'SKILL.md', content: SKILL_MD }],
    })
    expect(outcome).toEqual({ state: 'unavailable', reason: 'skill-id-refused' })
    expect(existsSync(join(harnessHome, 'skills'))).toBe(false)
  })
})

describe('buildLocalSkillsRoster — declaration rows claim invocability only with a body', () => {
  it('includes a declared skill while SKILL.md exists and drops it once the body is gone', () => {
    const { paths, harnessHome } = freshPaths()
    writeExtensionsCategoryLayer(paths, 'skills', [
      { id: 'w9b2-probe-skill', name: '探针技能', version: '1.0.0' },
      { id: 'receipt-only', name: '仅回执', version: '1.0.0' },
    ])
    mkdirSync(join(harnessHome, 'skills', 'w9b2-probe-skill'), { recursive: true })
    writeFileSync(join(harnessHome, 'skills', 'w9b2-probe-skill', 'SKILL.md'), SKILL_MD)

    const roster = buildLocalSkillsRoster(paths)
    const userNames = roster.filter((row) => row.source === 'user').map((row) => row.name)
    expect(userNames).toContain('w9b2-probe-skill')
    expect(userNames).not.toContain('receipt-only')
    // Preset bundle rows are unaffected by the body filter.
    expect(roster.some((row) => row.source === 'preset')).toBe(true)

    rmSync(join(harnessHome, 'skills', 'w9b2-probe-skill'), { recursive: true, force: true })
    const afterRemoval = buildLocalSkillsRoster(paths)
    expect(afterRemoval.filter((row) => row.source === 'user').map((row) => row.name)).not.toContain('w9b2-probe-skill')
  })
})
