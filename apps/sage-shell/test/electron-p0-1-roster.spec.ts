import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'

/**
 * P0-1 Electron acceptance (roster half): the 51-item boundary in a real Electron main process.
 *
 * The unit suites run the derivation in the vitest worker. This runs the identical derivation
 * inside Electron so the ticket's "Electron" line has a falsifiable artifact backed by the
 * pinned runtime rather than the worker's Node. The selection-then-state-reread half still needs
 * the live route admission and stays unverified — this file proves only the roster half.
 */

const PROBE_PATH = fileURLToPath(new URL('./support/electron-p0-1-roster-probe.mjs', import.meta.url))
const RESULT_PREFIX = 'SAGE_P0_1_ROSTER_PROBE_RESULT '
const CHILD_TIMEOUT_MS = 60_000
const MAX_OUTPUT_BYTES = 256 * 1024
const activeChildren = new Set<ChildProcessWithoutNullStreams>()

interface RosterProbeResult {
  readonly schemaVersion: 1
  readonly outcome: 'pass' | 'no-go' | 'harness-fatal'
  readonly versions: {
    readonly electron: string | null
    readonly chromium: string | null
    readonly node: string
    readonly processType?: string | null
    readonly electronRunAsNodePresent?: boolean
  }
  readonly cases: {
    readonly activeSurvivesCap?: { readonly rowCount: number, readonly activePresent: boolean, readonly displaced: boolean }
    readonly noActive?: { readonly rowCount: number }
    readonly emptyGoal?: { readonly title: string | null }
    readonly unavailableFirst?: { readonly state: string, readonly rows: number }
  }
  readonly failures: readonly string[]
  readonly harnessErrors: readonly string[]
  readonly passed: boolean
  readonly fatal?: string
}

interface ProbeRun {
  readonly exitCode: number | null
  readonly signal: NodeJS.Signals | null
  readonly result: RosterProbeResult
}

afterEach(() => {
  for (const child of activeChildren) {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL')
  }
  activeChildren.clear()
})

async function runProbe(): Promise<ProbeRun> {
  const root = await mkdtemp(join(tmpdir(), 'sage-p0-1-roster-'))
  try {
    return await new Promise<ProbeRun>((resolve, reject) => {
      const env = { ...process.env }
      delete env.ELECTRON_RUN_AS_NODE
      env.SAGE_P0_1_ROSTER_PROBE_ROOT = root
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
        if (Buffer.byteLength(stdout) + Buffer.byteLength(stderr) > MAX_OUTPUT_BYTES) {
          child.kill('SIGKILL')
          finish(() => reject(new Error('P0-1 roster probe exceeded its output budget.')))
        }
      }
      child.stdout.on('data', (chunk: string) => { append('stdout', chunk) })
      child.stderr.on('data', (chunk: string) => { append('stderr', chunk) })
      child.once('error', (error) => { finish(() => reject(error)) })
      child.once('close', (code, signal) => {
        finish(() => {
          const lines = stdout.split(/\r?\n/u).filter((line) => line.startsWith(RESULT_PREFIX))
          if (lines.length !== 1) {
            reject(new Error(`P0-1 roster probe emitted ${lines.length} result records.\n${stderr.trim()}`))
            return
          }
          try {
            resolve({ exitCode: code, signal, result: JSON.parse(lines[0]!.slice(RESULT_PREFIX.length)) as RosterProbeResult })
          } catch (error) {
            reject(new Error(`P0-1 roster probe emitted invalid JSON: ${error instanceof Error ? error.message : String(error)}`))
          }
        })
      })
      timeout = setTimeout(() => {
        child.kill('SIGKILL')
        finish(() => reject(new Error(`P0-1 roster probe exceeded ${CHILD_TIMEOUT_MS}ms.\n${stderr.trim()}`)))
      }, CHILD_TIMEOUT_MS)
    })
  } finally {
    await rm(root, { force: true, recursive: true })
  }
}

describe('P0-1 Electron acceptance: the matter roster 51-item boundary in a real Electron process', () => {
  it('keeps the active 51st roster item and never borrows a bare matter ref as a title', async () => {
    const run = await runProbe()
    const { result } = run

    // Surface a harness failure as its own message before asserting the outcome.
    expect(result.harnessErrors, `probe harness errors: ${result.harnessErrors.join('; ')}`).toEqual([])
    expect(result.fatal).toBeUndefined()

    // The probe must run inside Electron, not the vitest worker's Node.
    expect(result.versions.electron, 'probe did not run under Electron').toBeTruthy()
    expect(result.versions.electronRunAsNodePresent).toBe(false)

    expect(result.outcome).toBe('pass')
    expect(result.failures, `probe failures: ${result.failures.join('; ')}`).toEqual([])
    expect(result.passed).toBe(true)

    expect(result.cases.activeSurvivesCap).toMatchObject({
      rowCount: 50,
      activePresent: true,
      displaced: true,
    })
    expect(result.cases.noActive).toMatchObject({ rowCount: 50 })
    expect(result.cases.emptyGoal).toMatchObject({ title: '' })
    expect(result.cases.unavailableFirst).toMatchObject({ state: 'unavailable', rows: 0 })

    expect(run.exitCode).toBe(0)
  }, CHILD_TIMEOUT_MS + 10_000)
})
