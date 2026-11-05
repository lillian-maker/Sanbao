import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'

import { buildProductionLibrary } from './support/build-production-library.js'

const PROBE_PATH = fileURLToPath(new URL('./support/sage-fixture-projection-probe.mjs', import.meta.url))
const RESULT_PREFIX = 'SAGE_FIXTURE_PROJECTION_RESULT '
const CHILD_TIMEOUT_MS = 90_000
const MAX_OUTPUT_BYTES = 512 * 1024
const activeChildren = new Set<ChildProcessWithoutNullStreams>()

const FIXTURE_STAGES = [
  'created',
  'evidence',
  'clarification',
  'running',
  'artifact-receipt',
  'failed-retry',
] as const
type FixtureStage = (typeof FIXTURE_STAGES)[number]

interface StageExpectation {
  readonly revisionCount: number
  readonly evidenceCount: number
  readonly unknownCount: number
  readonly dependencyCount: number
  readonly pendingClarification: boolean
  readonly decisionIds: readonly string[]
  readonly attempts: readonly { readonly attemptId: string; readonly status: string }[]
  readonly artifactIds: readonly string[]
  readonly receiptIds: readonly string[]
}

interface WireStateEvidence {
  readonly status: number | string
  readonly matterPresent: boolean
  readonly matterId: string | null
  readonly matterGoal: string | null
  readonly matterStage: string | null
  readonly matterConclusion: string | null
  readonly matterRevision: string | null
  readonly revisionCount: number | null
  readonly evidenceCount: number | null
  readonly unknownCount: number | null
  readonly dependencyCount: number | null
  readonly pendingClarification: boolean
  readonly decisionIds: readonly string[]
  readonly attempts: readonly { readonly attemptId: string; readonly status: string }[]
  readonly artifactIds: readonly string[]
  readonly receiptIds: readonly string[]
  readonly actionsBlocked: boolean
  readonly routeCode: string | null
  readonly routeStage: string | null
  readonly routeRetryable: boolean | null
  readonly matterProjectionSource: string | null
  readonly matterActionability: string | null
  readonly matterDenialReason: string | null
  readonly serviceStatus: string | null
  readonly runtimeStatus: string | null
  readonly authStatus: string | null
}

const STAGE_EXPECTATIONS: Readonly<Record<FixtureStage, StageExpectation>> = {
  created: {
    revisionCount: 0,
    evidenceCount: 0,
    unknownCount: 0,
    dependencyCount: 0,
    pendingClarification: false,
    decisionIds: [],
    attempts: [],
    artifactIds: [],
    receiptIds: [],
  },
  evidence: {
    revisionCount: 1,
    evidenceCount: 1,
    unknownCount: 1,
    dependencyCount: 1,
    pendingClarification: false,
    decisionIds: [],
    attempts: [],
    artifactIds: [],
    receiptIds: [],
  },
  clarification: {
    revisionCount: 1,
    evidenceCount: 1,
    unknownCount: 1,
    dependencyCount: 1,
    pendingClarification: true,
    decisionIds: [],
    attempts: [],
    artifactIds: [],
    receiptIds: [],
  },
  running: {
    revisionCount: 1,
    evidenceCount: 1,
    unknownCount: 0,
    dependencyCount: 1,
    pendingClarification: false,
    decisionIds: ['decision:sage.shopify-abi.fixture.approved'],
    attempts: [{ attemptId: 'attempt:sage.shopify-abi.fixture.running', status: 'running' }],
    artifactIds: [],
    receiptIds: [],
  },
  'artifact-receipt': {
    revisionCount: 1,
    evidenceCount: 1,
    unknownCount: 0,
    dependencyCount: 1,
    pendingClarification: false,
    decisionIds: ['decision:sage.shopify-abi.fixture.approved'],
    attempts: [{ attemptId: 'attempt:sage.shopify-abi.fixture.artifact', status: 'succeeded' }],
    artifactIds: ['artifact:sage.shopify-abi.fixture.report'],
    receiptIds: [],
  },
  'failed-retry': {
    revisionCount: 1,
    evidenceCount: 1,
    unknownCount: 0,
    dependencyCount: 1,
    pendingClarification: false,
    decisionIds: ['decision:sage.shopify-abi.fixture.approved'],
    attempts: [
      { attemptId: 'attempt:sage.shopify-abi.fixture.failed', status: 'failed' },
      { attemptId: 'attempt:sage.shopify-abi.fixture.retry', status: 'failed' },
    ],
    artifactIds: [],
    receiptIds: [],
  },
}

interface ProbeResult {
  readonly schemaVersion: 1
  readonly outcome: 'pass' | 'no-go' | 'harness-fatal'
  readonly electron: string | null
  readonly chromium: string | null
  readonly processType: string | null
  readonly evidence: {
    readonly startupThemeApply?: {
      readonly state: 'applied' | 'refused'
      readonly requestedTheme: 'system' | 'light' | 'dark' | null
      readonly themeSource?: 'system' | 'light' | 'dark'
      readonly code?: string
    }
    readonly navigationFacts?: {
      readonly requestedStage: string
      readonly queryStage: string
      readonly loadedUrl: string
      readonly queryDocumentStatus: number
      readonly visibleSearch: string
      readonly visibleHash: string
    }
    readonly documentFacts?: {
      readonly desktopMounted: boolean
      readonly desktopRootClass: string | null
      readonly desktopMainLabel: boolean
      readonly desktopSidebarLabel: boolean
      readonly desktopReadState: string | null
      readonly bodyBackground: string
    }
    readonly stateProbe?: WireStateEvidence
    readonly actionsProbe?: { readonly status: number; readonly code: string | null; readonly stage: string | null }
    readonly sageRootEntries?: readonly string[]
    readonly sageRootClean?: boolean
    readonly mutateMode?: boolean
  }
  readonly failures: readonly string[]
  readonly harnessErrors: readonly string[]
  readonly passed: boolean
  readonly fatal?: string
}

interface ProbeRun {
  readonly exitCode: number | null
  readonly signal: NodeJS.Signals | null
  readonly result: ProbeResult
}

function outputBytes(stdout: string, stderr: string): number {
  return Buffer.byteLength(stdout) + Buffer.byteLength(stderr)
}

async function runProbe(extraEnv: Record<string, string>): Promise<ProbeRun> {
  buildProductionLibrary()
  const root = await mkdtemp(join(tmpdir(), 'sage-fixture-projection-'))
  try {
    return await new Promise((resolve, reject) => {
      const env: Record<string, string | undefined> = { ...process.env, ...extraEnv }
      delete env.ELECTRON_RUN_AS_NODE
      env.SAGE_ELECTRON_FIXTURE_PROBE_ROOT = root
      const child = spawn(process.execPath, [PROBE_PATH], {
        cwd: fileURLToPath(new URL('../', import.meta.url)),
        env,
        stdio: ['pipe', 'pipe', 'pipe'],
      })
      activeChildren.add(child)
      child.stdin.end()
      child.stdout.setEncoding('utf8')
      child.stderr.setEncoding('utf8')

      let stdout = ''
      let stderr = ''
      let settled = false
      let timeout: NodeJS.Timeout
      const finish = (action: () => void) => {
        if (settled) return
        settled = true
        clearTimeout(timeout)
        activeChildren.delete(child)
        action()
      }
      const append = (target: 'stdout' | 'stderr', chunk: string) => {
        if (target === 'stdout') stdout += chunk
        else stderr += chunk
        if (outputBytes(stdout, stderr) > MAX_OUTPUT_BYTES) {
          child.kill('SIGKILL')
          finish(() => reject(new Error('Sage fixture-projection window probe exceeded its output budget.')))
        }
      }
      child.stdout.on('data', (chunk: string) => { append('stdout', chunk) })
      child.stderr.on('data', (chunk: string) => { append('stderr', chunk) })
      child.once('error', (error) => { finish(() => reject(error)) })
      child.once('close', (code, signal) => {
        finish(() => {
          const resultLines = stdout.split(/\r?\n/u).filter((line) => line.startsWith(RESULT_PREFIX))
          if (resultLines.length !== 1) {
            reject(new Error(`Sage fixture-projection window probe emitted ${resultLines.length} result records.\n${stderr.trim()}`))
            return
          }
          try {
            resolve({
              exitCode: code,
              signal,
              result: JSON.parse(resultLines[0]!.slice(RESULT_PREFIX.length)) as ProbeResult,
            })
          } catch (error) {
            reject(new Error(`Sage fixture-projection window probe emitted invalid JSON: ${error instanceof Error ? error.message : String(error)}`))
          }
        })
      })
      timeout = setTimeout(() => {
        child.kill('SIGKILL')
        finish(() => reject(new Error(`Sage fixture-projection window probe exceeded ${CHILD_TIMEOUT_MS}ms.\n${stderr.trim()}`)))
      }, CHILD_TIMEOUT_MS)
    })
  } finally {
    await rm(root, { force: true, recursive: true })
  }
}

afterEach(() => {
  for (const child of activeChildren) {
    child.kill('SIGKILL')
  }
  activeChildren.clear()
})

function expectPassingProbe(run: ProbeRun): void {
  expect(run, JSON.stringify(run.result, null, 2)).toMatchObject({ exitCode: 0, signal: null })
  expect(run.result).toMatchObject({
    schemaVersion: 1,
    outcome: 'pass',
    passed: true,
    electron: '43.3.0',
    processType: 'browser',
  })
  expect(run.result.fatal).toBeUndefined()
  expect(run.result.failures).toEqual([])
  expect(run.result.harnessErrors).toEqual([])
}

function expectFixtureStage(run: ProbeRun, stage: FixtureStage): void {
  expectPassingProbe(run)
  const { result } = run
  const expected = STAGE_EXPECTATIONS[stage]

  expect(result.evidence.navigationFacts).toMatchObject({
    requestedStage: stage,
    loadedUrl: 'dsh-app://app/index.html',
    queryDocumentStatus: 403,
  })
  expect(result.evidence.navigationFacts?.queryStage).not.toBe(stage)
  expect(result.evidence.navigationFacts?.visibleSearch).toBe(`?stage=${result.evidence.navigationFacts?.queryStage}`)
  expect(result.evidence.navigationFacts?.visibleHash).toBe(`#stage=${result.evidence.navigationFacts?.queryStage}`)
  expect(result.evidence.stateProbe).toMatchObject({
    status: 200,
    matterPresent: true,
    matterId: 'matter:sage.shopify-abi.fixture',
    matterStage: stage,
    matterConclusion: null,
    revisionCount: expected.revisionCount,
    evidenceCount: expected.evidenceCount,
    unknownCount: expected.unknownCount,
    dependencyCount: expected.dependencyCount,
    pendingClarification: expected.pendingClarification,
    decisionIds: expected.decisionIds,
    attempts: expected.attempts,
    artifactIds: expected.artifactIds,
    receiptIds: expected.receiptIds,
    actionsBlocked: true,
    matterProjectionSource: 'fixture',
    matterActionability: 'blocked',
    matterDenialReason: 'fixture-only',
  })
  expect(result.evidence.stateProbe?.matterRevision).toBe(stage === 'created'
    ? null
    : 'revision:sage.shopify-abi.fixture.1')

  expect(result.evidence.documentFacts).toMatchObject({
    desktopMounted: true,
    desktopRootClass: 'sage-desktop',
    desktopMainLabel: true,
    desktopSidebarLabel: true,
  })
  expect(result.evidence.documentFacts?.bodyBackground).not.toBe('rgba(0, 0, 0, 0)')
}

function expectUnavailableProjection(run: ProbeRun): void {
  expectPassingProbe(run)
  expect(run.result.evidence.navigationFacts).toMatchObject({
    loadedUrl: 'dsh-app://app/index.html',
    queryDocumentStatus: 403,
  })
  expect(run.result.evidence.navigationFacts?.visibleSearch).toBe(`?stage=${run.result.evidence.navigationFacts?.queryStage}`)
  expect(run.result.evidence.navigationFacts?.visibleHash).toBe(`#stage=${run.result.evidence.navigationFacts?.queryStage}`)
  expect(run.result.evidence.stateProbe).toMatchObject({
    status: 200,
    matterPresent: false,
    matterStage: null,
    matterProjectionSource: null,
    routeCode: 'projection-read-unavailable',
    routeStage: 'caller',
    routeRetryable: true,
    serviceStatus: null,
    runtimeStatus: null,
    authStatus: null,
  })
  expect(run.result.evidence.documentFacts).toMatchObject({
    desktopMounted: true,
    desktopRootClass: 'sage-desktop',
    desktopMainLabel: true,
    desktopSidebarLabel: true,
  })
  expect(run.result.evidence.sageRootClean).toBe(true)
  expect(run.result.evidence.sageRootEntries).toEqual([])
}

describe('Sage fixture projection over the real window (WT-02D.1 / B4-2)', () => {
  it('serves the fixture matter slot over the real protocol wire and leaves the Sage root untouched', async () => {
    const run = await runProbe({ SAGE_FIXTURE_PROJECTION: '1' })
    const { result } = run

    expectFixtureStage(run, 'clarification')

    expect(result.evidence.stateProbe).toMatchObject({
      status: 200,
      matterProjectionSource: 'fixture',
      matterActionability: 'blocked',
      matterDenialReason: 'fixture-only',
      serviceStatus: 'unavailable',
      runtimeStatus: 'ready',
      authStatus: 'signed-out',
    })
    expect(result.evidence.actionsProbe).toEqual({ status: 200, code: 'identity-unavailable', stage: 'identity-policy' })
    expect(result.evidence.sageRootClean).toBe(true)
    expect(result.evidence.sageRootEntries).toEqual([])
  }, 120_000)

  for (const stage of FIXTURE_STAGES.filter((candidate) => candidate !== 'clarification')) {
    it(`drives the ${stage} fixture through the production wire`, async () => {
      const run = await runProbe({
        SAGE_FIXTURE_PROJECTION: '1',
        SAGE_FIXTURE_STAGE: stage,
      })

      expectFixtureStage(run, stage)
      expect(run.result.evidence.sageRootClean).toBe(true)
      expect(run.result.evidence.sageRootEntries).toEqual([])
    }, 120_000)
  }

  it('fails closed for an unknown fixture stage even when the URL asks for a valid stage', async () => {
    const run = await runProbe({
      SAGE_FIXTURE_PROJECTION: '1',
      SAGE_FIXTURE_STAGE: 'unknown-stage',
      SAGE_FIXTURE_PROBE_EXPECTATION: 'unavailable',
    })

    expectUnavailableProjection(run)
    expect(run.result.evidence.navigationFacts?.queryStage).toBe('failed-retry')
  }, 120_000)

  it('keeps production matter null when a stage token and conflicting URL query are supplied without the fixture switch', async () => {
    const run = await runProbe({
      SAGE_FIXTURE_STAGE: 'running',
      SAGE_FIXTURE_PROBE_EXPECTATION: 'unavailable',
    })

    expectUnavailableProjection(run)
    expect(run.result.evidence.navigationFacts).toMatchObject({
      requestedStage: 'running',
      queryStage: 'failed-retry',
    })
  }, 120_000)

  it('negative control: a write into the Sage root turns the zero-write assertion red', async () => {
    const run = await runProbe({ SAGE_FIXTURE_PROJECTION: '1', SAGE_FIXTURE_PROBE_MUTATE: '1' })
    const { result } = run

    expect(run.exitCode).toBe(2)
    expect(result.outcome).toBe('no-go')
    expect(result.evidence.mutateMode).toBe(true)
    expect(result.evidence.sageRootClean).toBe(false)
    expect(result.evidence.sageRootEntries).toEqual(['canary.txt'])
    expect(result.failures).toHaveLength(1)
    expect(result.failures[0]).toContain('the designated Sage root gained entries')
    expect(result.evidence.stateProbe).toMatchObject({ matterProjectionSource: 'fixture' })
  }, 120_000)
})
