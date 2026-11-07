/** ADR-0441 / B6: the Playbook store behind frames 22 (save) and 59 (run).
 *
 *  The risks this file guards:
 *    - a Playbook silently copying matter/expert facts instead of referencing them,
 *    - a save that "succeeds" while the file was never written,
 *    - a run that claims more than "this was started" (there is no execution runtime),
 *    - an unknown ref being treated as a runnable Playbook.
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { afterEach, describe, expect, it } from 'vitest'
import { createPlaybookStore } from '../src/main/playbook-store.js'

const roots: string[] = []
afterEach(() => { for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true }) })

function store(options: { readonly writable?: boolean } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'sage-playbook-'))
  roots.push(root)
  let n = 0
  return {
    root,
    filePath: join(root, 'playbooks.json'),
    runsFilePath: join(root, 'runs.json'),
    store: createPlaybookStore({
      ...(options.writable === false ? {} : { filePath: join(root, 'playbooks.json'), runsFilePath: join(root, 'runs.json') }),
      now: () => '2026-11-07T00:00:00.000Z',
      nextId: () => `playbook-${String(++n)}`,
    }),
  }
}

describe('the Playbook store (ADR-0441 / B6)', () => {
  it('saves a named Playbook with its ordered steps and where it came from', () => {
    const h = store()
    const outcome = h.store.save({
      name: '上架前检查',
      savedFrom: 'delivery',
      steps: [{ instruction: '核对库存', expertRef: 'expert:pricing' }, { instruction: '生成文案', expertRef: null }],
    })
    expect(outcome.state).toBe('saved')
    if (outcome.state !== 'saved') return
    expect(outcome.playbook.name).toBe('上架前检查')
    expect(outcome.playbook.savedFrom).toBe('delivery')
    // Ordinals are assigned from array order so a reorder is visible, never implied.
    expect(outcome.playbook.steps.map(step => step.ordinal)).toEqual([1, 2])
    expect(outcome.playbook.steps[0]?.expertRef).toBe('expert:pricing')
    expect(h.store.list().playbooks).toHaveLength(1)
  })

  it('actually writes the file, so a save is not just an in-memory claim', () => {
    const h = store()
    h.store.save({ name: 'A', steps: [{ instruction: 'do one thing' }] })
    const written = JSON.parse(readFileSync(h.filePath, 'utf8')) as unknown[]
    expect(Array.isArray(written)).toBe(true)
    expect(written).toHaveLength(1)
    // A fresh store over the same file sees it — this is the restart check.
    const reopened = createPlaybookStore({ filePath: h.filePath, runsFilePath: h.runsFilePath, now: () => 't' })
    expect(reopened.list().playbooks.map(book => book.name)).toEqual(['A'])
  })

  it('refuses a malformed Playbook instead of saving a shorter one', () => {
    const h = store()
    expect(h.store.save({}).state).toBe('refused')
    expect(h.store.save({ name: '', steps: [{ instruction: 'x' }] })).toMatchObject({ code: 'invalid-playbook-name' })
    expect(h.store.save({ name: 'A', steps: [] })).toMatchObject({ code: 'invalid-playbook-steps' })
    expect(h.store.save({ name: 'A', steps: [{ instruction: '' }] })).toMatchObject({ code: 'invalid-playbook-steps' })
    expect(h.store.save({ name: 'A', steps: [{ instruction: 'ok' }, { nope: 1 }] })).toMatchObject({ code: 'invalid-playbook-steps' })
    // One bad step invalidates the whole Playbook: no partial adoption.
    expect(h.store.list().playbooks).toHaveLength(0)
  })

  it('records a run as started, and never claims it finished', () => {
    const h = store()
    const saved = h.store.save({ name: 'B', steps: [{ instruction: 'one' }, { instruction: 'two' }] })
    if (saved.state !== 'saved') throw new Error('setup failed')
    const outcome = h.store.run({ playbookRef: saved.playbook.playbookRef })
    expect(outcome.state).toBe('started')
    if (outcome.state !== 'started') return
    expect(outcome.run.stepCount).toBe(2)
    expect(outcome.run.playbookName).toBe('B')
    // The record carries no completion field at all — absence is the honest shape.
    expect(Object.keys(outcome.run)).toEqual(['runRef', 'playbookRef', 'playbookName', 'stepCount', 'startedAt'])
    expect(h.store.runs()).toHaveLength(1)
  })

  it('refuses a run for an unknown ref exactly like a malformed one', () => {
    const h = store()
    expect(h.store.run({ playbookRef: 'playbook-does-not-exist' })).toMatchObject({ code: 'playbook-not-found' })
    expect(h.store.run({})).toMatchObject({ code: 'invalid-playbook-run' })
    expect(h.store.runs()).toHaveLength(0)
  })

  it('reads as unavailable when no store path is wired, rather than as an empty list', () => {
    const h = store({ writable: false })
    const listed = h.store.list()
    expect(listed.state).toBe('unavailable')
    expect(listed.reason).toBe('playbook-store-unavailable')
    // A save with nowhere to write is refused, not silently accepted.
    expect(h.store.save({ name: 'A', steps: [{ instruction: 'x' }] })).toMatchObject({ code: 'playbook-write-failed' })
    expect(h.store.list().playbooks).toHaveLength(0)
  })

  it('keeps the run log in a different file from the Playbooks', () => {
    const h = store()
    const saved = h.store.save({ name: 'C', steps: [{ instruction: 'x' }] })
    if (saved.state !== 'saved') throw new Error('setup failed')
    h.store.run({ playbookRef: saved.playbook.playbookRef })
    expect(h.filePath).not.toBe(h.runsFilePath)
    expect(JSON.parse(readFileSync(h.filePath, 'utf8'))).toHaveLength(1)
    expect(JSON.parse(readFileSync(h.runsFilePath, 'utf8'))).toHaveLength(1)
  })
})
