import { constants as fsConstants, mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { access, realpath, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { createUnavailableFirstService } from '../src/appservice/composition.js'
import { handleSageServiceRequest } from '../src/appservice/route-skeleton.js'
import { createWorkspaceAdoption, type WorkspaceAdoptionPorts } from '../src/main/workspace-adoption.js'
import { decideTrialWorkspace } from '../src/main/trial-mode.js'
import { renderSageDocument } from '../src/product/renderer.js'
import { withProjectionReadTestAdmission } from './support/projection-read-test-runner.js'

/**
 * Ticket 010, adoption chain (US-057~062). The order is the contract: pick first, create only when
 * a path came back. A cancelled pick must not reach the create call at all — "the user closed the
 * picker" can never leave a record — and every refusal keeps its own machine code.
 */

const ADOPT_PATH = 'dsh-app://app/.sage/workspace/adopt'

type RecordedCall = { endpoint: string; payload: readonly unknown[] }

// OFF-4: adoption bridges must never consult the Host directory/pick endpoint — the native picker
// is main's own dialog.showOpenDialog (src/main/index.ts), and directory/pick stays registered on
// the Host only for compatibility. Every bridge built here is re-checked after its test below.
const recordedBridges: RecordedCall[][] = []

function recordingBridge(answers: Record<string, unknown>) {
  const calls: RecordedCall[] = []
  const call = async (endpoint: string, payload: readonly unknown[] = []) => {
    calls.push({ endpoint, payload })
    return answers[endpoint]
  }
  recordedBridges.push(calls)
  return { call, calls }
}

afterEach(() => {
  for (const calls of recordedBridges.splice(0)) {
    expect(
      calls.map((entry) => entry.endpoint),
      'adoption must never fall back to the Host directory/pick endpoint',
    ).not.toContain('directory/pick')
  }
})

const adoptedAnswer = { ok: true, result: { workspace: { workspaceId: 'ws-1', path: '/Users/someone/project', title: 'project', createdAt: '2026-10-02T00:00:00Z' } } }
const canonicalPath = '/Users/someone/project'
const SAGE_ROOT = '/sage/data/root'
const workspaceRow = { workspaceId: 'ws-1', path: canonicalPath, title: 'project', sessionCount: 0, createdAt: '2026-10-02T00:00:00Z', updatedAt: '2026-10-02T00:00:00Z' }
function nativePorts(override: Partial<WorkspaceAdoptionPorts> = {}): WorkspaceAdoptionPorts {
  let reads = 0
  return {
    sageRoot: SAGE_ROOT,
    pickDirectory: async () => ({ state: 'picked', path: canonicalPath }),
    realpath: async (path) => path,
    stat: async () => ({ isDirectory: () => true }),
    access: async () => undefined,
    readWorkspaces: async () => {
      const entries = reads++ === 0 ? [] : [workspaceRow]
      return { source: 'workspace-follow', state: 'read', reason: null, entries, order: entries.map((entry) => entry.workspaceId), archivedSessions: 0, frames: 1, unapplied: 0 }
    },
    authorize: async () => ({ state: 'allowed', binding: 'session:one|policy:one|frame:one' }),
    ...override,
  }
}

describe('adoption asks to pick first and only then asks to create', () => {
  it('refuses before the native picker when main cannot resolve an action grant', async () => {
    const bridge = recordingBridge({ 'workspace/create': adoptedAnswer })
    let picked = false
    const adopt = createWorkspaceAdoption(bridge.call, nativePorts({
      sageRoot: SAGE_ROOT,
      pickDirectory: async () => { picked = true; return { state: 'picked', path: canonicalPath } },
      authorize: async () => ({ state: 'refused', code: 'workspace-authority-unavailable' }),
    }))
    expect(await adopt()).toEqual({ state: 'refused', code: 'workspace-authority-unavailable' })
    expect(picked, 'the picker must not open when authority is already refused').toBe(false)
    expect(bridge.calls).toEqual([])
  })

  it('uses the main-owned picker and cancels without a Host call or a workspace write', async () => {
    const bridge = recordingBridge({})
    const adopt = createWorkspaceAdoption(bridge.call, {
      sageRoot: SAGE_ROOT,
      pickDirectory: async () => ({ state: 'picked', path: null }),
      realpath: async (path: string) => path,
      stat: async () => ({ isDirectory: () => true }),
      access: async () => undefined,
      readWorkspaces: async () => ({ state: 'read', entries: [], order: [], frames: 1, unapplied: 0 }),
      authorize: async () => ({ state: 'allowed', binding: 'session:one|policy:one|frame:one' }),
    })
    expect(await adopt()).toEqual({ state: 'cancelled' })
    expect(bridge.calls).toEqual([])
  })

  it('refuses missing main-owned authorization before opening the picker or touching Host', async () => {
    const bridge = recordingBridge({ 'workspace/create': adoptedAnswer })
    let picked = 0
    const adopt = createWorkspaceAdoption(bridge.call, {
      sageRoot: SAGE_ROOT,
      pickDirectory: async () => { picked += 1; return { state: 'picked', path: '/Users/someone/project' } },
      realpath: async (path: string) => path,
      stat: async () => ({ isDirectory: () => true }),
      access: async () => undefined,
      readWorkspaces: async () => ({ source: 'workspace-follow', state: 'read', reason: null, entries: [], order: [], archivedSessions: 0, frames: 1, unapplied: 0 }),
      authorize: async () => ({ state: 'refused', code: 'workspace-authority-unavailable' }),
    })
    expect(await adopt()).toEqual({ state: 'refused', code: 'workspace-authority-unavailable' })
    expect(picked).toBe(0)
    expect(bridge.calls).toEqual([])
  })

  it('rejects an unreadable or non-directory selection without creating a registration', async () => {
    const bridge = recordingBridge({ 'workspace/create': adoptedAnswer })
    for (const invalid of [
      { realpath: async () => { throw new Error('missing') }, stat: async () => ({ isDirectory: () => true }) },
      { realpath: async (p) => (p === SAGE_ROOT ? SAGE_ROOT : '/Users/someone/project'), stat: async () => ({ isDirectory: () => false }) },
    ]) {
      const adopt = createWorkspaceAdoption(bridge.call, {
        sageRoot: SAGE_ROOT,
        pickDirectory: async () => ({ state: 'picked', path: '/Users/someone/project' }),
        ...invalid,
        access: async () => undefined,
        readWorkspaces: async () => ({ source: 'workspace-follow', state: 'read', reason: null, entries: [], order: [], archivedSessions: 0, frames: 1, unapplied: 0 }),
        authorize: async () => ({ state: 'allowed', binding: 'session:one|policy:one|frame:one' }),
      })
      expect(await adopt()).toMatchObject({ state: 'refused' })
    }
    expect(bridge.calls).toEqual([])
  })

  it('is idempotent for an already registered canonical directory', async () => {
    const bridge = recordingBridge({ 'workspace/create': adoptedAnswer })
    const readWorkspaces = async () => ({
      source: 'workspace-follow' as const, state: 'read' as const, reason: null,
      entries: [{ workspaceId: 'ws-1', path: '/Users/someone/project', title: 'project', sessionCount: 0, createdAt: '2026-10-02T00:00:00Z', updatedAt: '2026-10-02T00:00:00Z' }],
      order: ['ws-1'], archivedSessions: 0, frames: 1, unapplied: 0,
    })
    const adopt = createWorkspaceAdoption(bridge.call, {
      sageRoot: SAGE_ROOT,
      pickDirectory: async () => ({ state: 'picked', path: '/Users/someone/project' }),
      realpath: async (p) => (p === SAGE_ROOT ? SAGE_ROOT : '/Users/someone/project'),
      stat: async () => ({ isDirectory: () => true }),
      access: async () => undefined,
      readWorkspaces,
      authorize: async () => ({ state: 'allowed', binding: 'session:one|policy:one|frame:one' }),
    })
    expect(await adopt()).toEqual({ state: 'adopted', workspaceId: 'ws-1', path: '/Users/someone/project', title: 'project' })
    expect(await adopt()).toEqual({ state: 'adopted', workspaceId: 'ws-1', path: '/Users/someone/project', title: 'project' })
    expect(bridge.calls).toEqual([])
  })

  it('rejects a canonical directory when main lacks read and write access before create', async () => {
    const bridge = recordingBridge({ 'workspace/create': adoptedAnswer })
    const adopt = createWorkspaceAdoption(bridge.call, {
      sageRoot: SAGE_ROOT,
      pickDirectory: async () => ({ state: 'picked', path: '/Users/someone/project' }),
      realpath: async (p) => (p === SAGE_ROOT ? SAGE_ROOT : '/Users/someone/project'),
      stat: async () => ({ isDirectory: () => true }),
      access: async () => { throw new Error('permission denied') },
      readWorkspaces: async () => ({ source: 'workspace-follow', state: 'read', reason: null, entries: [], order: [], archivedSessions: 0, frames: 1, unapplied: 0 }),
      authorize: async () => ({ state: 'allowed', binding: 'session:one|policy:one|frame:one' }),
    })
    expect(await adopt()).toEqual({ state: 'refused', code: 'workspace-directory-unavailable' })
    expect(bridge.calls).toEqual([])
  })

  it('rejects an identity or policy change before Host write even when the picker succeeded', async () => {
    const bridge = recordingBridge({ 'workspace/create': adoptedAnswer })
    let checks = 0
    const adopt = createWorkspaceAdoption(bridge.call, {
      sageRoot: SAGE_ROOT,
      pickDirectory: async () => ({ state: 'picked', path: '/Users/someone/project' }),
      realpath: async (p) => (p === SAGE_ROOT ? SAGE_ROOT : '/Users/someone/project'),
      stat: async () => ({ isDirectory: () => true }),
      access: async () => undefined,
      readWorkspaces: async () => ({ source: 'workspace-follow', state: 'read', reason: null, entries: [], order: [], archivedSessions: 0, frames: 1, unapplied: 0 }),
      authorize: async () => ({ state: 'allowed', binding: `session:one|policy:${++checks}|frame:one` }),
    })
    expect(await adopt()).toEqual({ state: 'refused', code: 'workspace-authority-stale' })
    expect(bridge.calls).toEqual([])
  })

  it('coalesces two concurrent adoption requests into one picker and one Host create', async () => {
    let release: ((value: { readonly state: 'picked', readonly path: string | null }) => void) | undefined
    const pickDirectory = () => new Promise<{ readonly state: 'picked', readonly path: string | null }>((resolve) => { release = resolve })
    const bridge = recordingBridge({ 'workspace/create': adoptedAnswer })
    let reads = 0
    const adopt = createWorkspaceAdoption(bridge.call, {
      sageRoot: SAGE_ROOT,
      pickDirectory,
      realpath: async (p) => (p === SAGE_ROOT ? SAGE_ROOT : '/Users/someone/project'),
      stat: async () => ({ isDirectory: () => true }),
      access: async () => undefined,
      readWorkspaces: async () => {
        const entries = reads++ === 0 ? [] : [{ workspaceId: 'ws-1', path: '/Users/someone/project', title: 'project', sessionCount: 0, createdAt: '2026-10-02T00:00:00Z', updatedAt: '2026-10-02T00:00:00Z' }]
        return { source: 'workspace-follow', state: 'read', reason: null, entries, order: entries.map((entry) => entry.workspaceId), archivedSessions: 0, frames: 1, unapplied: 0 }
      },
      authorize: async () => ({ state: 'allowed', binding: 'session:one|policy:one|frame:one' }),
    })
    const first = adopt()
    const second = adopt()
    await Promise.resolve()
    expect(release).toBeDefined()
    release!({ state: 'picked', path: '/Users/someone/project' })
    expect(await Promise.all([first, second])).toEqual([
      { state: 'adopted', workspaceId: 'ws-1', path: '/Users/someone/project', title: 'project' },
      { state: 'adopted', workspaceId: 'ws-1', path: '/Users/someone/project', title: 'project' },
    ])
    expect(bridge.calls.filter((entry) => entry.endpoint === 'workspace/create')).toHaveLength(1)
  })

  it('rejects duplicate workspace paths and conflicting create read-back without inventing success', async () => {
    const selectedPath = '/Users/someone/project'
    const entry = (workspaceId: string, path: string) => ({ workspaceId, path, title: 'project', sessionCount: 0, createdAt: '2026-10-02T00:00:00Z', updatedAt: '2026-10-02T00:00:00Z' })
    const scenarios = [
      [[entry('ws-1', selectedPath), entry('ws-2', selectedPath)]],
      [[], [entry('ws-1', selectedPath), entry('ws-2', selectedPath)]],
      [[], [entry('ws-other', selectedPath)]],
      [[], [entry('ws-1', '/Users/someone/other')]],
    ]
    for (const [before, after = before] of scenarios) {
      const bridge = recordingBridge({ 'workspace/create': adoptedAnswer })
      let reads = 0
      const adopt = createWorkspaceAdoption(bridge.call, {
        sageRoot: SAGE_ROOT,
        pickDirectory: async () => ({ state: 'picked', path: selectedPath }),
        realpath: async (p) => (p === SAGE_ROOT ? SAGE_ROOT : selectedPath),
        stat: async () => ({ isDirectory: () => true }),
        access: async () => undefined,
        readWorkspaces: async () => {
          const entries = reads++ === 0 ? before : after
          return { source: 'workspace-follow', state: 'read', reason: null, entries, order: entries.map((item) => item.workspaceId), archivedSessions: 0, frames: 1, unapplied: 0 }
        },
        authorize: async () => ({ state: 'allowed', binding: 'session:one|policy:one|frame:one' }),
      })
      expect(await adopt()).toEqual({ state: 'refused', code: 'workspace-follow-conflict' })
      expect(bridge.calls.filter((entry) => entry.endpoint === 'workspace/create')).toHaveLength(before.length ? 0 : 1)
    }
  })

  it('refuses a post-create fold that cannot be read instead of reporting the Host ack as adoption', async () => {
    const bridge = recordingBridge({ 'workspace/create': adoptedAnswer })
    let reads = 0
    const adopt = createWorkspaceAdoption(bridge.call, {
      sageRoot: SAGE_ROOT,
      pickDirectory: async () => ({ state: 'picked', path: '/Users/someone/project' }),
      realpath: async (p) => (p === SAGE_ROOT ? SAGE_ROOT : '/Users/someone/project'),
      stat: async () => ({ isDirectory: () => true }),
      access: async () => undefined,
      readWorkspaces: async () => ({ source: 'workspace-follow', state: reads++ === 0 ? 'read' : 'unavailable', reason: reads === 1 ? null : 'bridge-host-not-ready', entries: [], order: [], archivedSessions: 0, frames: reads === 1 ? 1 : 0, unapplied: 0 }),
      authorize: async () => ({ state: 'allowed', binding: 'session:one|policy:one|frame:one' }),
    })
    expect(await adopt()).toEqual({ state: 'refused', code: 'workspace-follow-unavailable' })
  })

  it('reads a fresh Host fold before and after create, and adopts only the exact canonical path and id', async () => {
    const bridge = recordingBridge({ 'workspace/create': adoptedAnswer })
    let reads = 0
    const adopt = createWorkspaceAdoption(bridge.call, {
      sageRoot: SAGE_ROOT,
      pickDirectory: async () => ({ state: 'picked', path: '/Users/someone/project' }),
      realpath: async (p) => (p === SAGE_ROOT ? SAGE_ROOT : '/Users/someone/project'),
      stat: async () => ({ isDirectory: () => true }),
      access: async () => undefined,
      readWorkspaces: async () => {
        reads += 1
        return {
          source: 'workspace-follow' as const, state: 'read' as const, reason: null,
          entries: reads === 1 ? [] : [{ workspaceId: 'ws-1', path: '/Users/someone/project', title: 'project', sessionCount: 0, createdAt: '2026-10-02T00:00:00Z', updatedAt: '2026-10-02T00:00:00Z' }],
          order: reads === 1 ? [] : ['ws-1'], archivedSessions: 0, frames: 1, unapplied: 0,
        }
      },
      authorize: async () => ({ state: 'allowed', binding: 'session:one|policy:one|frame:one' }),
    })
    expect(await adopt()).toEqual({ state: 'adopted', workspaceId: 'ws-1', path: '/Users/someone/project', title: 'project' })
    expect(reads).toBe(2)
    expect(bridge.calls).toEqual([{ endpoint: 'workspace/create', payload: [{ path: '/Users/someone/project' }] }])
  })

  it('stops after a cancelled main picker — no create call, nothing to record', async () => {
    const bridge = recordingBridge({ 'workspace/create': adoptedAnswer })
    const adopt = createWorkspaceAdoption(bridge.call, nativePorts({ pickDirectory: async () => ({ state: 'picked', path: null }) }))
    expect(await adopt()).toEqual({ state: 'cancelled' })
    expect(bridge.calls).toEqual([])
  })

  it('never creates when the native picker fails', async () => {
    const bridge = recordingBridge({ 'workspace/create': adoptedAnswer })
    const adopt = createWorkspaceAdoption(bridge.call, nativePorts({ pickDirectory: async () => { throw new Error('picker failed') } }))
    expect(await adopt()).toEqual({ state: 'refused', code: 'workspace-picker-unavailable' })
    expect(bridge.calls).toEqual([])
  })

  it('adopts with the selected path and reports only the matching workspace from Host follow', async () => {
    const bridge = recordingBridge({ 'workspace/create': adoptedAnswer })
    const adopt = createWorkspaceAdoption(bridge.call, nativePorts())
    expect(await adopt()).toEqual({ state: 'adopted', workspaceId: 'ws-1', path: canonicalPath, title: 'project' })
    expect(bridge.calls).toEqual([{ endpoint: 'workspace/create', payload: [{ path: canonicalPath }] }])
  })

  it('does not treat a malformed non-cancelled picker response as a cancellation', async () => {
    const bridge = recordingBridge({ 'workspace/create': adoptedAnswer })
    const adopt = createWorkspaceAdoption(bridge.call, nativePorts({ pickDirectory: async () => ({ state: 'picked', path: '' }) }))
    expect(await adopt()).toEqual({ state: 'refused', code: 'bridge-path-invalid' })
    expect(bridge.calls).toEqual([])
  })

  it('refuses a picker result that is not an absolute path before any create call', async () => {
    const bridge = recordingBridge({ 'workspace/create': adoptedAnswer })
    const outcome = await createWorkspaceAdoption(bridge.call, nativePorts({ pickDirectory: async () => ({ state: 'picked', path: 'relative/project' }) }))()
    expect(outcome).toEqual({ state: 'refused', code: 'bridge-path-invalid' })
    expect(bridge.calls).toEqual([])
  })

  it('refuses when the custodian omits its canonical path instead of trusting the picker fallback', async () => {
    const bridge = recordingBridge({ 'workspace/create': { ok: true, result: { workspace: { workspaceId: 'ws-1', title: 'project' } } } })
    const outcome = await createWorkspaceAdoption(bridge.call, nativePorts())()
    expect(outcome).toEqual({ state: 'refused', code: 'bridge-answer-unrecognised' })
  })

  it('refuses when the custodian reports a path different from the selected directory', async () => {
    const bridge = recordingBridge({ 'workspace/create': { ok: true, result: { workspace: { workspaceId: 'ws-1', path: '/Users/someone/other', title: 'other' } } } })
    const outcome = await createWorkspaceAdoption(bridge.call, nativePorts())()
    expect(outcome).toEqual({ state: 'refused', code: 'bridge-answer-unrecognised' })
  })

  it('carries a Host refusal code back instead of a workspace', async () => {
    const refused = recordingBridge({ 'workspace/create': { ok: false, code: 'bridge-path-invalid' } })
    expect(await createWorkspaceAdoption(refused.call, nativePorts())()).toEqual({ state: 'refused', code: 'bridge-path-invalid' })

    const shapeless = recordingBridge({ 'workspace/create': { ok: true, result: { workspace: { path: canonicalPath } } } })
    expect(await createWorkspaceAdoption(shapeless.call, nativePorts())()).toEqual({ state: 'refused', code: 'bridge-answer-unrecognised' })

    const nonsense = recordingBridge({ 'workspace/create': 'not an answer' })
    expect(await createWorkspaceAdoption(nonsense.call, nativePorts())()).toEqual({ state: 'refused', code: 'bridge-answer-unrecognised' })
  })
})

describe('every adoption scenario stays off the Host directory/pick endpoint', () => {
  it('reaches at most workspace/create even when a Host picker answer would succeed', async () => {
    // A decoy Host answer that would silently satisfy a fallback: if adoption ever consulted the
    // Host picker, the call would succeed and this decoy path would flow into the create payload.
    const decoy = {
      'directory/pick': { ok: true, result: { path: '/Users/someone/decoy' } },
      'workspace/create': adoptedAnswer,
    }
    const registered = {
      source: 'workspace-follow' as const, state: 'read' as const, reason: null,
      entries: [workspaceRow], order: ['ws-1'], archivedSessions: 0, frames: 1, unapplied: 0,
    }
    const scenarios: Array<{
      name: string
      answers: Record<string, unknown>
      ports: Partial<WorkspaceAdoptionPorts>
      outcome: unknown
      calls: string[]
    }> = [
      { name: 'grant refusal before the picker', answers: decoy, ports: { authorize: async () => ({ state: 'refused', code: 'workspace-authority-unavailable' }) }, outcome: { state: 'refused', code: 'workspace-authority-unavailable' }, calls: [] },
      { name: 'native picker cancelled', answers: decoy, ports: { pickDirectory: async () => ({ state: 'picked', path: null }) }, outcome: { state: 'cancelled' }, calls: [] },
      { name: 'native picker failed', answers: decoy, ports: { pickDirectory: async () => { throw new Error('picker failed') } }, outcome: { state: 'refused', code: 'workspace-picker-unavailable' }, calls: [] },
      { name: 'unusable picked path', answers: decoy, ports: { pickDirectory: async () => ({ state: 'picked', path: 'relative/project' }) }, outcome: { state: 'refused', code: 'bridge-path-invalid' }, calls: [] },
      { name: 'unreadable directory', answers: decoy, ports: { realpath: async () => { throw new Error('missing') } }, outcome: { state: 'refused', code: 'workspace-directory-unavailable' }, calls: [] },
      { name: 'already registered directory', answers: decoy, ports: { readWorkspaces: async () => registered }, outcome: { state: 'adopted', workspaceId: 'ws-1', path: canonicalPath, title: 'project' }, calls: [] },
      { name: 'fresh create', answers: decoy, ports: {}, outcome: { state: 'adopted', workspaceId: 'ws-1', path: canonicalPath, title: 'project' }, calls: ['workspace/create'] },
      { name: 'Host refuses the create', answers: { ...decoy, 'workspace/create': { ok: false, code: 'bridge-path-invalid' } }, ports: {}, outcome: { state: 'refused', code: 'bridge-path-invalid' }, calls: ['workspace/create'] },
    ]
    for (const scenario of scenarios) {
      const bridge = recordingBridge(scenario.answers)
      const outcome = await createWorkspaceAdoption(bridge.call, nativePorts(scenario.ports))()
      expect(outcome, scenario.name).toEqual(scenario.outcome)
      expect(bridge.calls.map((entry) => entry.endpoint), scenario.name).toEqual(scenario.calls)
    }
  })
})

describe('the adoption route and its projection', () => {
  async function post(providers: unknown, method = 'POST') {
    const response = await handleSageServiceRequest(new Request(ADOPT_PATH, { method }), {
      callerBinding: { correlation: 'c-010' },
      providers,
    } as never)
    // A transport denial carries no body on purpose; only a served answer is parsed.
    const body = response.status === 200 ? await response.json() as Record<string, unknown> : null
    return { status: response.status, body }
  }

  it('answers only POST and reports an unwired custodian instead of doing nothing', async () => {
    const providers = withProjectionReadTestAdmission(createUnavailableFirstService(null, {}))
    const wrongMethod = await post(providers, 'GET')
    expect(wrongMethod.status).toBe(405)
    expect(wrongMethod.body).toBeNull()
    const denied = await post(providers)
    expect(denied.status).toBe(200)
    expect(denied.body).toEqual({ state: 'refused', code: 'workspace-adoption-unavailable' })

    const state = await handleSageServiceRequest(new Request('dsh-app://app/.sage/state', { method: 'GET' }), {
      callerBinding: { correlation: 'c-010' },
      providers,
    } as never)
    expect((await state.json() as { workspaceAdoption: unknown }).workspaceAdoption)
      .toEqual({ state: 'refused', code: 'workspace-adoption-unavailable' })
  })

  it('projects the last attempt so the surface can show what happened', async () => {
    let outcome = { state: 'cancelled' as const }
    const providers = withProjectionReadTestAdmission(
      createUnavailableFirstService(null, { adoptWorkspace: async () => outcome }),
    )
    expect((await post(providers)).body).toEqual({ state: 'cancelled' })

    const state = await handleSageServiceRequest(new Request('dsh-app://app/.sage/state', { method: 'GET' }), {
      callerBinding: { correlation: 'c-010' },
      providers,
    } as never)
    expect((await state.json() as { workspaceAdoption: unknown }).workspaceAdoption).toEqual({ state: 'cancelled' })

    outcome = { state: 'adopted' as never }
    expect((await post(providers)).body).toEqual({ state: 'adopted' })
  })

  it('turns a throwing adopt provider into a refusal rather than an unhandled route error', async () => {
    const providers = createUnavailableFirstService(null, {
      adoptWorkspace: async () => { throw new Error('boom') },
    })
    expect((await post(providers)).body).toEqual({ state: 'refused', code: 'workspace-adoption-failed' })
  })
})

// --- served-document harness ---------------------------------------------------------------

interface StubNode {
  textContent: string
  className: string
  hidden: boolean
  disabled: boolean
  dataset: Record<string, string>
  children: StubNode[]
  addEventListener: (type: string, handler: () => void) => void
  setAttribute: () => void
  appendChild: (child: StubNode) => void
  classList: { toggle: () => void }
}

function stubNode(): StubNode {
  const node: StubNode = {
    textContent: '', className: '', hidden: true, disabled: false, dataset: {}, children: [],
    addEventListener: () => undefined, setAttribute: () => undefined,
    appendChild: (child) => { node.children.push(child) },
    classList: { toggle: () => undefined },
  }
  return node
}

async function renderState(workspaceAdoption: unknown) {
  const nodes: Record<string, StubNode> = {
    '#state-title': stubNode(), '#state-message': stubNode(), '#retry': stubNode(),
    '#reconcile': stubNode(), '#command-note': stubNode(), '#login': stubNode(),
    '#capability-source': stubNode(), '#capability-rows': stubNode(), '#capability-note': stubNode(),
    '#model-rows': stubNode(), '#model-test': stubNode(), '#model-note': stubNode(),
    '#adopt-workspace': stubNode(), '#workspace-note': stubNode(),
  }
  const document = {
    querySelector: (selector: string): StubNode => nodes[selector] ?? stubNode(),
    querySelectorAll: (): StubNode[] => [],
    createElement: (): StubNode => stubNode(),
  }
  const script = renderSageDocument().match(/<script>([\s\S]*)<\/script>/u)?.[1]
  expect(script, 'embedded script must be extractable').toBeTruthy()
  const run = new Function('document', 'fetch', 'setInterval', script as string)
  run(document, async () => ({ ok: true, json: async () => ({ service: { status: 'unavailable', reason: 'authenticated', correlation: 'c', auth: { status: 'signed-out', displayName: null }, command: null }, runtime: null, matter: null, capability: null, modelConfig: null, workspaceAdoption }) }), () => 0)
  for (let i = 0; i < 4; i += 1) await new Promise((resolve) => setTimeout(resolve, 0))
  return nodes
}

describe('the adopt entry says exactly what happened', () => {
  it('names the adopted workspace, and claims nothing was recorded for a cancellation', async () => {
    const adopted = await renderState({ state: 'adopted', workspaceId: 'ws-1', path: '/Users/someone/project', title: 'project' })
    expect(adopted['#workspace-note']!.textContent).toContain('已采纳')
    expect(adopted['#workspace-note']!.textContent).toContain('/Users/someone/project')

    const cancelled = await renderState({ state: 'cancelled' })
    expect(cancelled['#workspace-note']!.textContent).toContain('已取消选择')
    expect(cancelled['#workspace-note']!.textContent).toContain('没有创建或记录')
  })

  it('words each refusal from the machine code and offers no directory-creating control', async () => {
    const refused = await renderState({ state: 'refused', code: 'bridge-path-invalid' })
    expect(refused['#workspace-note']!.textContent).toContain('不是可以采纳的绝对路径')

    const document = renderSageDocument()
    const card = document.slice(
      document.indexOf('class="sage-card sage-workspace-adoption"'),
      document.indexOf('class="sage-card sage-file-references"'),
    )
    // 首版只采纳已有目录：这张卡只有一个按钮，且它是"选择已有目录"——说明句里提到"没有新建目录的入口"
    // 是解释，不是控件，所以这里按控件清点而不是按字样搜。
    const buttons = [...card.matchAll(/<button[^>]*>([^<]*)</gu)].map((match) => match[1])
    expect(buttons).toEqual(['选择已有目录'])
  })
})

describe('a symlink flipped between the two resolutions cannot reach the data root', () => {
  const roots: string[] = []
  afterEach(() => {
    while (roots.length > 0) rmSync(roots.pop() as string, { recursive: true, force: true })
  })

  function fixture() {
    const base = mkdtempSync(join(tmpdir(), 'adopt-flip-'))
    roots.push(base)
    const root = join(base, 'sage-root')
    mkdirSync(root, { recursive: true, mode: 0o700 })
    const outside = join(base, 'outside')
    mkdirSync(outside)
    const inside = join(root, 'harness')
    mkdirSync(inside)
    const link = join(base, 'workspace-link')
    symlinkSync(outside, link)
    return { root, outside, inside, link }
  }

  function portsFor(root: string, link: string, rowPath: string): WorkspaceAdoptionPorts {
    let reads = 0
    const row = { workspaceId: 'ws-1', path: rowPath, title: 'outside', sessionCount: 0, createdAt: '2026-10-02T00:00:00Z', updatedAt: '2026-10-02T00:00:00Z' }
    return {
      pickDirectory: async () => ({ state: 'picked', path: link }),
      realpath,
      stat,
      access: (path) => access(path, fsConstants.R_OK | fsConstants.W_OK | fsConstants.X_OK),
      readWorkspaces: async () => {
        reads += 1
        const entries = reads === 1 ? [] : [row]
        return { source: 'workspace-follow', state: 'read', reason: null, entries, order: entries.map((entry) => entry.workspaceId), archivedSessions: 0, frames: 1, unapplied: 0 }
      },
      authorize: async () => ({ state: 'allowed', binding: 'session:one|policy:one|frame:one' }),
      sageRoot: root,
    }
  }

  it('refuses when the link now points inside the data root', async () => {
    const { root, inside, link } = fixture()
    // The trial picker judges the RAW candidate and accepts it.
    expect(await decideTrialWorkspace({
      trialActive: true,
      env: { SAGE_TRIAL_WORKSPACE: link },
      sageRoot: root,
      realpath,
    })).toEqual({ state: 'accepted', path: link })

    // Flip the link between the picker's resolution and adoption's own.
    rmSync(link)
    symlinkSync(inside, link)

    const bridge = recordingBridge({
      'workspace/create': { ok: true, result: { workspace: { workspaceId: 'ws-1', path: inside, title: 'harness' } } },
    })
    const adopt = createWorkspaceAdoption(bridge.call, portsFor(root, link, inside))
    expect(await adopt()).toEqual({ state: 'refused', code: 'workspace-overlaps-sage-root' })
    // The whole point: the Host write never happens.
    expect(bridge.calls).toEqual([])
  })

  it('adopts the same flow when the link stays outside the data root (positive control)', async () => {
    const { root, outside, link } = fixture()
    const outsideReal = await realpath(outside)
    expect(await decideTrialWorkspace({
      trialActive: true,
      env: { SAGE_TRIAL_WORKSPACE: link },
      sageRoot: root,
      realpath,
    })).toEqual({ state: 'accepted', path: link })

    const bridge = recordingBridge({
      'workspace/create': { ok: true, result: { workspace: { workspaceId: 'ws-1', path: outsideReal, title: 'outside' } } },
    })
    const adopt = createWorkspaceAdoption(bridge.call, portsFor(root, link, outsideReal))
    expect(await adopt()).toEqual({ state: 'adopted', workspaceId: 'ws-1', path: outsideReal, title: 'outside' })
    expect(bridge.calls).toEqual([{ endpoint: 'workspace/create', payload: [{ path: outsideReal }] }])
  })
})
