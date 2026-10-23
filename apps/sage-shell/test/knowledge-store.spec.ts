import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import { knowledgeBasesIndexPath, readKnowledgeBases, writeKnowledgeBases } from '../src/main/knowledge-store.js'

const roots: string[] = []
const root = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'sage-knowledge-'))
  roots.push(dir)
  return dir
}
afterEach(() => {
  for (const dir of roots.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const BASE = {
  baseId: 'kb-1',
  name: '工程手册',
  scope: 'workspace' as const,
  workspaceRefs: ['w1'],
  documentCount: 2,
  updatedAt: '2026-10-21T00:00:00.000Z',
}

describe('knowledge bases index', () => {
  it('reads an absent index as an honest empty list', () => {
    expect(readKnowledgeBases(root())).toEqual({ state: 'read', bases: [] })
  })

  it('writes 0600 atomically and reads the same bases back', () => {
    const dir = root()
    writeKnowledgeBases(dir, [BASE])
    const file = knowledgeBasesIndexPath(dir)
    expect(statSync(file).mode & 0o777).toBe(0o600)
    expect(statSync(dirname(file)).mode & 0o777).toBe(0o700)
    expect(readKnowledgeBases(dir)).toEqual({ state: 'read', bases: [{ ...BASE, path: join(dir, 'knowledge', 'bases', 'kb-1') }] })
    expect(readdirSync(dirname(file)).filter((name) => name.endsWith('.tmp'))).toEqual([])
  })

  it('leaves the previous index intact when a write is rejected', () => {
    const dir = root()
    writeKnowledgeBases(dir, [BASE])
    expect(() => writeKnowledgeBases(dir, [{ ...BASE, documentCount: -1 }])).toThrow()
    expect(readKnowledgeBases(dir)).toEqual({ state: 'read', bases: [{ ...BASE, path: join(dir, 'knowledge', 'bases', 'kb-1') }] })
  })

  it('rejects an unsafe baseId instead of deriving a path outside the bases directory', () => {
    const dir = root()
    expect(() => writeKnowledgeBases(dir, [{ ...BASE, baseId: '../escape' }])).toThrow()
    // The id names the on-disk directory (readKnowledgeBases derives `path` from it), so two
    // entries sharing an id would claim the same directory. Per-record validation cannot see that:
    // measured before the fix, [kb-1 "A", kb-1 "B"] wrote successfully and both came back.
    expect(() => writeKnowledgeBases(dir, [BASE, { ...BASE, name: '另一个' }])).toThrow(/duplicate/u)
    expect(readKnowledgeBases(dir)).toEqual({ state: 'read', bases: [] })
  })

  it('treats a malformed index as unavailable, not empty', () => {
    const dir = root()
    const file = knowledgeBasesIndexPath(dir)
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
    writeFileSync(file, '{not json', { mode: 0o600 })
    expect(readKnowledgeBases(dir)).toEqual({ state: 'unavailable', reason: 'knowledge-store-unavailable' })
  })

  it('treats a symlinked index as unavailable', () => {
    const dir = root()
    const file = knowledgeBasesIndexPath(dir)
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
    const target = join(dir, 'target.json')
    writeFileSync(target, '{}')
    symlinkSync(target, file)
    expect(readKnowledgeBases(dir)).toEqual({ state: 'unavailable', reason: 'knowledge-store-unavailable' })
  })

  it('accepts an explicitly empty index', () => {
    const dir = root()
    writeKnowledgeBases(dir, [])
    expect(readKnowledgeBases(dir)).toEqual({ state: 'read', bases: [] })
  })
})
