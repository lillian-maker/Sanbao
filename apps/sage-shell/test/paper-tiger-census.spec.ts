import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { afterEach, describe, expect, it } from 'vitest'

import { readExtensionsUserLayer, writeExtensionsCategoryLayer } from '../src/main/extensions.js'
import { createKnowledgeBase, readKnowledgeBases } from '../src/main/knowledge-store.js'
import { createSessionEdits } from '../src/main/session-edits.js'
import { EXPERT_PRESET_BUNDLES } from '../src/product/app/desktop/expert-skill-bundles.js'
import { parseSessionEditRecord } from '../src/product/app/desktop/session-edits.js'

const desktopDir = fileURLToPath(new URL('../src/product/app/desktop', import.meta.url))

const cleanups: Array<() => Promise<void>> = []
afterEach(async () => {
  let fn = cleanups.pop()
  while (fn !== undefined) {
    await fn()
    fn = cleanups.pop()
  }
})

describe('AST paper-tiger census and four-stage closure guard (ADR-0429 D21)', () => {
  it('ensures every role="option" across all 20 desktop TSX files has an explicit click handler', () => {
    const files = readdirSync(desktopDir).filter((f) => f.endsWith('.tsx')).sort()
    expect(files.length).toBeGreaterThanOrEqual(20)

    const optionWithoutClick: string[] = []
    for (const file of files) {
      const src = readFileSync(join(desktopDir, file), 'utf8')
      const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
      const visit = (node: ts.Node): void => {
        if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
          const attrs: Record<string, string> = {}
          for (const prop of node.attributes.properties) {
            if (ts.isJsxAttribute(prop)) {
              attrs[prop.name.getText(sf)] = prop.initializer ? prop.initializer.getText(sf) : 'true'
            }
          }
          const role = (attrs.role ?? '').replace(/^['"]|['"]$/gu, '')
          if (role === 'option' && !attrs.onClick) {
            const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1
            optionWithoutClick.push(`${file}:${String(line)}`)
          }
        }
        ts.forEachChild(node, visit)
      }
      visit(sf)
    }
    expect(optionWithoutClick).toEqual([])
  })

  it('forbids raw JSON.parse(window.name) outside the unified readSessionWindowBag/writeSessionWindowBag container', () => {
    const files = readdirSync(desktopDir).filter((f) => f.endsWith('.tsx')).sort()
    const offenders: string[] = []
    for (const file of files) {
      if (file === 'settings-view.tsx') continue
      const src = readFileSync(join(desktopDir, file), 'utf8')
      if (src.includes('window.name') || src.includes('window?.name')) {
        offenders.push(file)
      }
    }
    expect(offenders).toEqual([])
  })

  it('preserves existing machine entries in cordis.local.patch.yml when writeExtensionsCategoryLayer writes plugins', async () => {
    const root = await mkdtemp(join(tmpdir(), 'sage-ext-merge-'))
    cleanups.push(() => rm(root, { recursive: true, force: true }))
    writeFileSync(
      join(root, 'cordis.local.patch.yml'),
      JSON.stringify([{ insert: [{ id: 'mcp-jev-host', name: 'Jev Host', version: '1.0.0' }] }]),
      'utf8',
    )

    expect(writeExtensionsCategoryLayer({ root } as never, 'plugins', [{ id: 'market-ppt', name: 'C# PPT 制作', version: '0.1.0' }])).toBe(true)
    expect(writeExtensionsCategoryLayer({ root } as never, 'plugins', [{ id: '   ' }])).toBe(false)
    const layer = readExtensionsUserLayer({ root } as never)
    expect(layer.entries.plugins).toEqual({
      state: 'read',
      items: [
        { id: 'mcp-jev-host', displayName: 'Jev Host', version: '1.0.0', origin: 'user' },
        { id: 'market-ppt', displayName: 'C# PPT 制作', version: '0.1.0', origin: 'user' },
      ],
    })
  })

  it('forbids feedback-channel overloading (sage-persist:) and empty-matter selection calls across all desktop TSX files', () => {
    const files = readdirSync(desktopDir).filter((f) => f.endsWith('.tsx')).sort()
    const violations: string[] = []
    for (const file of files) {
      const src = readFileSync(join(desktopDir, file), 'utf8')
      if (src.includes('sage-persist:')) violations.push(`${file}:sage-persist`)
      if (src.includes("onOpenMatter('')")) violations.push(`${file}:empty-onOpenMatter`)
    }
    expect(violations).toEqual([])
  })

  it('creates the physical knowledge base directory on disk when createKnowledgeBase succeeds', async () => {
    const root = await mkdtemp(join(tmpdir(), 'sage-kb-dir-'))
    cleanups.push(() => rm(root, { recursive: true, force: true }))
    const created = createKnowledgeBase(root, { name: '跨境合规库', scope: 'user', workspaceRefs: [] })
    expect(created.state).toBe('saved')
    if (created.state !== 'saved') return

    const baseDir = join(root, 'knowledge', 'bases', created.baseId)
    expect(existsSync(baseDir)).toBe(true)
    const read = readKnowledgeBases(root)
    expect(read.state).toBe('read')
  })

  it('verifies cross-layer seam contracts: createSessionEdits -> parseSessionEditRecord round-trip, pure status() read without eviction, and all 52 expert presetIds', async () => {
    const root = await mkdtemp(join(tmpdir(), 'sage-seam-'))
    cleanups.push(() => rm(root, { recursive: true, force: true }))
    const store = createSessionEdits({
      filePath: join(root, 'edits.json'),
      now: () => '2026-11-01T08:00:00.000Z',
      nextId: () => `seam-${Math.random().toString(36).slice(2, 8)}`,
      transcriptOf: () => [{ role: 'user', text: '原始消息', source: 'echo', messageRef: 'msg-1' }],
      send: async () => ({ state: 'accepted' }),
      callBridge: async () => ({ ok: true, result: { records: [], hasMore: false } }),
      bindingsFile: join(root, 'bindings.json'),
    })
    for (let i = 1; i <= 8; i++) {
      store.save({ matterRef: `matter:${String(i)}`, messageRef: 'msg-1', text: `v-${String(i)}` })
    }
    // Pure read on matter:9 must NOT evict matter:1
    expect(store.status('matter:9').records).toEqual([])
    expect(store.status('matter:1').records).toHaveLength(1)
    const parsed = parseSessionEditRecord(store.status('matter:1').records[0])
    expect(parsed).not.toBeNull()
    expect(typeof parsed?.versions[0]?.requestId).toBe('string')

    const entries = Object.entries(EXPERT_PRESET_BUNDLES)
    expect(entries).toHaveLength(52)
    for (const [, bundle] of entries) {
      const sampleDraft = `请按 ${bundle.presetId} 规范执行`
      const matched = entries.find(([id, b]) => sampleDraft.toLowerCase().includes(id.toLowerCase()) || sampleDraft.toLowerCase().includes(b.presetId.toLowerCase()))
      expect(matched?.[1].presetId).toBe(bundle.presetId)
    }
  })
})
