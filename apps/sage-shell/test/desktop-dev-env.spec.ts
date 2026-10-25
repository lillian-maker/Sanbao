import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'

const captured = vi.hoisted(() => ({
  spawn: vi.fn(() => ({ stdout: { on: vi.fn() }, stderr: { on: vi.fn() }, on: vi.fn(), kill: vi.fn() })),
}))
vi.mock('node:child_process', () => ({ spawn: captured.spawn }))
vi.mock('node:fs', () => ({
  existsSync: vi.fn(() => false), mkdirSync: vi.fn(), rmSync: vi.fn(), writeFileSync: vi.fn(),
  createWriteStream: vi.fn(() => ({ write: vi.fn(), end: vi.fn() })),
}))

const argv = process.argv
const signalListeners = { SIGINT: process.listeners('SIGINT'), SIGTERM: process.listeners('SIGTERM') }
afterEach(() => {
  process.argv = argv
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    for (const listener of process.listeners(signal)) {
      if (!signalListeners[signal].includes(listener)) process.off(signal, listener)
    }
  }
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('development GUI process environment', () => {
  const path = fileURLToPath(new URL('../scripts/dev-debug.mjs', import.meta.url))

  /** Re-imports the script fresh so its top-level code runs again under this argv/env. */
  async function runScript(argvTail: readonly string[], stubs: Readonly<Record<string, string>> = {}): Promise<NodeJS.ProcessEnv> {
    vi.resetModules()
    for (const [name, value] of Object.entries(stubs)) vi.stubEnv(name, value)
    process.argv = [process.execPath, path, ...argvTail]
    vi.spyOn(console, 'log').mockImplementation(() => {})
    await import('../scripts/dev-debug.mjs')
    expect(captured.spawn).toHaveBeenCalled()
    const [command, args, options] = captured.spawn.mock.calls.at(-1) as unknown as [string, string[], { env: NodeJS.ProcessEnv }]
    expect(command).toMatch(/electron$/)
    expect(args).toContain('.')
    return options.env
  }

  it('launches real GUI mode without inherited fixture or auxiliary-surface flags', async () => {
    for (const name of ['ELECTRON_RUN_AS_NODE', 'SAGE_FIXTURE_PROJECTION', 'SAGE_FIXTURE_STAGE', 'SAGE_SANBAO_SURFACE', 'SAGE_SANBAO_SURFACE_ROOT']) {
      vi.stubEnv(name, 'inherited-canary')
    }
    const env = await runScript(['--no-build', '--no-materialize'])
    for (const name of ['ELECTRON_RUN_AS_NODE', 'SAGE_FIXTURE_PROJECTION', 'SAGE_FIXTURE_STAGE', 'SAGE_SANBAO_SURFACE', 'SAGE_SANBAO_SURFACE_ROOT']) {
      expect(env[name], name).toBeUndefined()
    }
    expect(env.SAGE_DEVTOOLS).toBe('1')
    expect(env.SAGE_ROOT).toContain('Sage Dev')
  })

  it('defaults the desktop to trial mode so dev:debug starts signed-in with the generated trial policy', async () => {
    const env = await runScript(['--no-build', '--no-materialize'])
    expect(env.SAGE_TRIAL_MODE).toBe('1')
  })

  it('drops trial mode on --no-trial even when the environment asks for it', async () => {
    const env = await runScript(['--no-build', '--no-materialize', '--no-trial'], { SAGE_TRIAL_MODE: '1' })
    expect(env.SAGE_TRIAL_MODE).toBeUndefined()
  })

  it('respects an explicit SAGE_TRIAL_MODE=0 from the environment', async () => {
    const env = await runScript(['--no-build', '--no-materialize'], { SAGE_TRIAL_MODE: '0' })
    expect(env.SAGE_TRIAL_MODE).toBe('0')
  })
})
