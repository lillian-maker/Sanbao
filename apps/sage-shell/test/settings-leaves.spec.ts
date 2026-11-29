import { describe, expect, it } from 'vitest'

import { listSettingsLeaves, SETTINGS_LEAF_IDS } from '../src/main/settings/settings-leaves.js'

/**
 * Ticket 046 (US-209~219): eleven read-only leaf pages.
 *
 * Per-page source annotations, no write entries anywhere, and a workspace-index page that reads the
 * folded registry observation — never a filesystem scan (D-090 / US-219).
 */

const facts = (overrides: Partial<Parameters<typeof listSettingsLeaves>[0]> = {}) => ({
  host: { kind: 'active' as const },
  organizationRef: 'org-north',
  workspaceCount: 2,
  workspaceFoldRead: true,
  memory: { state: 'read' as const, itemCount: 3, autoMemory: true },
  ...overrides,
})

describe('the leaf registry', () => {
  it('lists exactly the eleven leaves, each with a title, a source and no write entry', () => {
    const leaves = listSettingsLeaves(facts())
    expect(leaves.map((leaf) => leaf.leafId)).toEqual([...SETTINGS_LEAF_IDS])
    expect(leaves).toHaveLength(11)
    for (const leaf of leaves) {
      expect(leaf.title, leaf.leafId).not.toBe('')
      expect(leaf.source, leaf.leafId).not.toBe('')
      expect(leaf.note, leaf.leafId).not.toBe('')
      // The contract has no write slot that could be filled: 046 ships zero write entries.
      expect(leaf.writeEntry, leaf.leafId).toBeNull()
    }
  })

  it('sources the four leaves main can prove, and says unwired — never disabled — for the rest', () => {
    const leaves = listSettingsLeaves(facts())
    const byId = new Map(leaves.map((leaf) => [leaf.leafId, leaf]))
    expect(byId.get('connection')).toMatchObject({ state: 'read', source: '运行时启动观察' })
    expect(byId.get('security')).toMatchObject({ state: 'read', source: '实例策略文件' })
    expect(byId.get('security')?.note).toContain('org-north')
    expect(byId.get('workspace-index')).toMatchObject({ state: 'read', source: '工作区登记观察（follow 折叠）' })
    expect(byId.get('workspace-index')?.note).toContain('2 个工作区')
    expect(byId.get('workspace-index')?.note).toContain('不触发全量扫描')
    expect(byId.get('memory')).toMatchObject({ state: 'read', source: '本机记忆存储' })
    expect(byId.get('memory')?.note).toContain('3 条记忆')
    expect(byId.get('memory')?.note).toContain('自动记忆已开启')

    const unwired = leaves.filter((leaf) => leaf.state === 'unavailable')
    expect(unwired).toHaveLength(7)
    for (const leaf of unwired) {
      expect(leaf.note, leaf.leafId).toContain('未接线')
      expect(leaf.note, leaf.leafId).not.toMatch(/已停用|已关闭/u)
    }
  })

  it('keeps each absence its own sentence: an unread fold is not "zero workspaces"', () => {
    const unread = listSettingsLeaves(facts({ workspaceFoldRead: false, workspaceCount: 0 }))
    const index = unread.find((leaf) => leaf.leafId === 'workspace-index')
    expect(index).toMatchObject({ state: 'unavailable' })
    expect(index?.note).toContain('还没有读到工作区登记观察')
    const noPolicy = listSettingsLeaves(facts({ organizationRef: null }))
    expect(noPolicy.find((leaf) => leaf.leafId === 'security')).toMatchObject({ state: 'unavailable' })
    const noHost = listSettingsLeaves(facts({ host: { kind: 'unavailable' } }))
    expect(noHost.find((leaf) => leaf.leafId === 'connection')).toMatchObject({ state: 'unavailable' })
  })

  it('keeps the memory leaf honest: an unreadable store is 未核验, never a fabricated count', () => {
    const unread = listSettingsLeaves(facts({ memory: { state: 'unavailable' } }))
    const leaf = unread.find((leaf) => leaf.leafId === 'memory')
    expect(leaf).toMatchObject({ state: 'unavailable', source: '本机记忆存储' })
    expect(leaf?.note).toContain('未核验')
    expect(leaf?.note).not.toMatch(/已停用|已关闭/u)
    const absent = listSettingsLeaves(facts({ memory: undefined }))
    expect(absent.find((leaf) => leaf.leafId === 'memory')).toMatchObject({ state: 'unavailable' })
  })
})

describe('the workspace-index page reads an observation, never a scan (US-219)', () => {
  it('names no file-surface call in its source or its wiring', async () => {
    const { readFile } = await import('node:fs/promises')
    const source = await readFile(new URL('../src/main/settings/settings-leaves.ts', import.meta.url), 'utf8')
    const wiring = await readFile(new URL('../src/main/index.ts', import.meta.url), 'utf8')
    const start = wiring.indexOf('settingsLeaves: () =>')
    const end = wiring.indexOf('...preferenceWiring,', start)
    expect(start).toBeGreaterThan(0)
    expect(end).toBeGreaterThan(start)
    const slice = wiring.slice(start, end)
    expect(slice).toContain('lastWorkspaceFold')
    for (const banned of ['workspaceFiles', 'readdir', 'scandir', 'readdirSync']) {
      expect(source.includes(banned), `source: ${banned}`).toBe(false)
      expect(slice.includes(banned), `wiring: ${banned}`).toBe(false)
    }
    // The fold the index reads is the same follow-stream reader every workspace read uses, and the
    // state projection reads through that same fold (no second read path for the same fact).
    expect(wiring).toContain('readWorkspaceList((endpoint, payload, onFrame) => host.bridgeStream(endpoint, payload, onFrame))')
    expect(wiring).toContain('workspaceList: () => foldWorkspaces(),')
  })
})
