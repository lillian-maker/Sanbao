/** W9-B-3 follow-up / ADR-0517: 「添加本机技能」 folder read — bundle paths strip the picked
 *  root, SKILL.md must sit at the bundle root, and every wire bound is pre-checked with a
 *  named refusal instead of a declaration ghost. */
import { describe, expect, it } from 'vitest'

import { readPickedSkillBundle, type PickedFileLike } from '../src/product/app/desktop/local-skill-import.js'

const file = (relativePath: string, content: string, size = content.length): PickedFileLike => ({
  name: relativePath.split('/').at(-1)!,
  size,
  webkitRelativePath: relativePath,
  text: async () => content,
})

const SKILL_MD = ['---', 'name: demo-skill', 'version: 0.3.0', '---', '', '# Demo', ''].join('\n')

describe('readPickedSkillBundle', () => {
  it('strips the picked root and keeps bundle-relative paths', async () => {
    const outcome = await readPickedSkillBundle([
      file('demo/SKILL.md', SKILL_MD),
      file('demo/references/a.md', '# A\n'),
      file('demo/scripts/run.sh', 'echo hi\n'),
    ])
    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.dirName).toBe('demo')
    expect(outcome.files.map((entry) => entry.path)).toEqual(['SKILL.md', 'references/a.md', 'scripts/run.sh'])
    expect(outcome.id).toBe('demo-skill')
    expect(outcome.version).toBe('0.3.0')
    expect(outcome.displayName).toBe('demo')
    expect(outcome.skipped).toEqual([])
  })

  it('skips entries whose inner path cannot satisfy the wire contract', async () => {
    const outcome = await readPickedSkillBundle([
      file('demo/SKILL.md', SKILL_MD),
      file('demo/说明.md', '# 中文\n'),
      file('demo/../escape.md', '# x\n'),
      file('demo//double.md', '# x\n'),
      file('demo/.hidden/secret.md', '# x\n'),
    ])
    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.files).toHaveLength(1)
    expect(outcome.skipped).toHaveLength(4)
  })

  it('refuses when no root SKILL.md exists', async () => {
    const outcome = await readPickedSkillBundle([file('docs/readme.md', '# Readme\n')])
    expect(outcome).toMatchObject({ ok: false, code: 'skill-manifest-missing' })
  })

  it('refuses an empty SKILL.md and an oversized SKILL.md by name', async () => {
    expect(await readPickedSkillBundle([file('demo/SKILL.md', '')])).toMatchObject({ ok: false, code: 'skill-manifest-missing' })
    expect(await readPickedSkillBundle([file('demo/SKILL.md', 'x'.repeat(70_000))])).toMatchObject({ ok: false, code: 'skill-manifest-too-large' })
  })

  it('refuses bundles over the file-count and total-char bounds', async () => {
    const many = Array.from({ length: 17 }, (_, index) => file(`demo/f${String(index)}.md`, `# ${String(index)}\n`))
    many.push(file('demo/SKILL.md', SKILL_MD))
    expect(await readPickedSkillBundle(many)).toMatchObject({ ok: false, code: 'skill-source-too-large' })
    const huge = 'x'.repeat(65_000)
    const total = [file('demo/SKILL.md', SKILL_MD), ...['a', 'b', 'c', 'd', 'e'].map((name) => file(`demo/${name}.md`, huge))]
    expect(await readPickedSkillBundle(total)).toMatchObject({ ok: false, code: 'skill-source-too-large' })
  })

  it('skips empty and oversized non-manifest files instead of sinking the bundle', async () => {
    const outcome = await readPickedSkillBundle([
      file('demo/SKILL.md', SKILL_MD),
      file('demo/empty.md', ''),
      file('demo/big.md', 'y'.repeat(70_000)),
      file('demo/ok.md', '# ok\n'),
    ])
    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.files.map((entry) => entry.path)).toEqual(['SKILL.md', 'ok.md'])
    expect(outcome.skipped).toEqual(['demo/empty.md', 'demo/big.md'])
  })

  it('falls back to a dir-name id when frontmatter name is absent or unsafe', async () => {
    const noName = await readPickedSkillBundle([file('My Cool Skill/SKILL.md', '# No frontmatter\n')])
    expect(noName.ok).toBe(true)
    if (noName.ok) expect(noName.id).toBe('my-cool-skill')
    const unsafe = await readPickedSkillBundle([file('!!!/SKILL.md', '---\nname: "!!!"\n---\n# x\n')])
    expect(unsafe.ok).toBe(true)
    if (unsafe.ok) expect(unsafe.id).toBeNull()
  })

  it('returns the named empty refusal for an empty pick', async () => {
    expect(await readPickedSkillBundle([])).toMatchObject({ ok: false, code: 'skill-source-empty' })
  })
})
