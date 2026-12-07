import { afterEach, describe, expect, it, vi } from 'vitest'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { createRootEligibility } from '../src/base/root-eligibility.js'
import { DEFAULT_DISPLAY_PREFERENCE_VALUES } from '../src/appservice/contracts.js'
import { handleSageServiceRequest } from '../src/appservice/route-skeleton.js'
import { createSageAppServiceProviders } from '../src/main/app-service.js'
import { wrapStateResponseWithEtag } from '../src/main/main-boot-resilience.js'
import { ShellHostProcess } from '../src/main/runtime/host-process.js'
import { createSessionUxWiring } from '../src/main/session/session-ux-wiring.js'
import { ROOT_OWNER_FILE, readRootOwner, rootOwnerPath } from '../src/main/authority/root-owner.js'
import { createQuitDrain } from '../src/main/shell/quit-drain.js'
import { evaluateStartupRootActivation, prepareCleanRootRestart } from '../src/main/shell/root-boot-controller.js'
import { createRootLifecycleController, handleBootFailureShutdown } from '../src/main/shell/root-lifecycle.js'
import {
  ROOT_OWNER_LOCK_SCHEMA,
  executeControlledRecovery,
  executeLegacyRootMigration,
  executeMappingDeletion,
  readMappingDeletionLock,
  rootOwnerLockPath,
} from '../src/main/shell/root-migration.js'
import { createStopCoordinator } from '../src/main/shell/root-stop-coordinator.js'
import { activateSafeModeFallback, verifyRollbackTargetCompatibility } from '../src/main/shell/safe-mode.js'
import { DATA_FILES } from '../src/persistence/data-files.js'
import { writeActivePointer } from '../src/profile/materialize.js'
import {
  PROFILE_MANIFEST_FILE,
  ensureSageDirectoriesSync,
  generationProfileDir,
  readActiveProfilePointer,
  resolveSagePaths,
} from '../src/profile/paths.js'
import { REMINT_CONTEXT_FILE } from '../src/profile/remint-context.js'
import { TRIAL_ROOT_MARKER_FILE, TRIAL_ROOT_MARKER_SCHEMA } from '../src/profile/trial-root-marker.js'

const tempDirs: string[] = []
function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    rmSync(dir, { recursive: true, force: true })
  }
})

const caller = { correlation: 'bc18-caller' } as const

function makePolicyAndVault(rootDir: string) {
  const preferences = () => ({
    requested: { ...DEFAULT_DISPLAY_PREFERENCE_VALUES, theme: 'dark' as const },
    savedAt: null,
    effectiveTheme: 'dark' as const,
    systemDark: null,
    applies: 'live' as const,
  })
  return {
    preferences,
    vault: {
      status: () => 'signed-in' as const,
      snapshot: () => ({ status: 'signed-in' as const, displayName: 'Alice' }),
      identitySession: () => ({ sessionRef: 'sess-1', identityHandle: 'handle-1' }),
      refreshMaterial: () => null,
      sessionLease: () => null,
      clearIfCurrent: () => false,
      signOut: () => undefined,
    } as never,
    adapter: {
      startLogin: async () => ({ ok: true as const, displayName: 'Alice' }),
      revokeRefreshToken: async () => undefined,
    } as never,
    framePolicySnapshot: () => ({ ready: true, contaminated: false, generation: 1, sessionRef: 'sess-1' }) as never,
    rootDir,
  }
}

describe('BC-18 BR-72..78 root-ownership local wiring', () => {
  it('BR-72: blocks projection reads when root is ineligible and rejects mid-flight TOCTOU generation bumps', async () => {
    const rootDir = makeTempDir('bc18-br72-')
    const eligibility = createRootEligibility()
    const base = makePolicyAndVault(rootDir)
    const searchSpy = vi.fn(async () => ({ items: [] }))

    const providers = createSageAppServiceProviders({
      viewState: { status: 'ready', message: 'ok', retryable: false },
      vault: base.vault,
      adapter: base.adapter,
      callerBinding: caller,
      framePolicySnapshot: base.framePolicySnapshot,
      preferences: base.preferences as never,
      rootEligibility: eligibility,
      activeMatterContext: { snapshot: () => null, projection: () => null, contextGeneration: () => 0, invalidate: () => undefined } as never,
      search: searchSpy as never,
    })

    // 1. Ineligible root refuses search before raw search runner runs.
    const deniedRes = await handleSageServiceRequest(
      new Request('dsh-app://app/.sage/search', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query: 'policy' }),
      }),
      { callerBinding: caller, providers },
    )
    expect(deniedRes.status).toBe(200)
    expect(await deniedRes.json()).toMatchObject({ state: 'unavailable', code: 'root-not-eligible', retryable: false })
    expect(searchSpy).not.toHaveBeenCalled()

    // 2. Generation bump mid-read on state.read triggers post-read freshness refusal instead of stale data.
    eligibility.activate('/root-a')
    const providersWithReadout = createSageAppServiceProviders({
      viewState: { status: 'ready', message: 'ok', retryable: false },
      vault: base.vault,
      adapter: base.adapter,
      callerBinding: caller,
      framePolicySnapshot: base.framePolicySnapshot,
      preferences: base.preferences as never,
      rootEligibility: eligibility,
      activeMatterContext: { snapshot: () => null, projection: () => null, contextGeneration: () => 0, invalidate: () => undefined } as never,
      workspaceList: async () => {
        eligibility.activate('/root-b')
        return { state: 'read', entries: [] }
      },
    })
    const staleRes = await handleSageServiceRequest(new Request('dsh-app://app/.sage/state'), { callerBinding: caller, providers: providersWithReadout })
    expect(staleRes.status).toBe(200)
    expect(await staleRes.json()).toMatchObject({ state: 'stale', code: 'root-generation-stale', stage: 'post-read-freshness', retryable: false })
  })

  it('BR-72: aborts SSE streams and stops emitting deltas when root invalidates or generation bumps, and binds ETag to generation', async () => {
    const eligibility = createRootEligibility()
    const wiring = createSessionUxWiring({
      scopedMatterRef: () => 'matter-1',
      sessionChannel: {
        read: async () => ({ state: 'no-session', sessionId: null, execution: 'idle', turns: [], transcript: [], reply: { kind: 'idle', text: null }, lastTurnEnd: null, lastTurnEndEdge: null, agentPreset: null } as never),
        followLive: async ({ signal, onDelta }) => {
          onDelta('first-chunk')
          eligibility.activate('/switched-root')
          onDelta('stale-chunk')
          await new Promise<void>((resolve) => {
            if (signal.aborted) { resolve(); return }
            signal.addEventListener('abort', () => resolve(), { once: true })
          })
        },
      } as never,
      callBridge: async () => ({ ok: true, result: null }),
      scratchDir: '/tmp/unused',
      readPromptSuggestionsEnabled: () => false,
      nextId: () => 'id-1',
      rootEligibility: eligibility,
    })

    // Closed root gets 503 root-not-eligible.
    const blocked = await wiring.sessionStream()
    expect(blocked.status).toBe(503)
    expect(await blocked.json()).toMatchObject({ code: 'root-not-eligible' })

    // Active root streams first-chunk, drops stale-chunk & aborts after generation bump.
    eligibility.activate('/root-a')
    const streamRes = await wiring.sessionStream()
    expect(streamRes.status).toBe(200)
    const text = await streamRes.text()
    expect(text).toContain('first-chunk')
    expect(text).not.toContain('stale-chunk')
    expect(wiring.activeStreamCount()).toBe(0)

    // ETag incorporates rootGeneration and disables caching when null.
    const body = JSON.stringify({ same: 'payload' })
    const r1 = await wrapStateResponseWithEtag(new Request('dsh-app://app/.sage/state'), '/.sage/state', new Response(body, { headers: { 'content-type': 'application/json' } }), 1)
    const etag1 = r1.headers.get('etag')
    expect(etag1).toBeTruthy()
    const r2 = await wrapStateResponseWithEtag(
      new Request('dsh-app://app/.sage/state', { headers: { 'if-none-match': etag1! } }),
      '/.sage/state',
      new Response(body, { headers: { 'content-type': 'application/json' } }),
      2,
    )
    expect(r2.status).toBe(200)
    const rClosed = await wrapStateResponseWithEtag(
      new Request('dsh-app://app/.sage/state', { headers: { 'if-none-match': etag1! } }),
      '/.sage/state',
      new Response(body, { headers: { 'content-type': 'application/json' } }),
      null,
    )
    expect(rClosed.status).toBe(200)
    expect(rClosed.headers.get('etag')).toBeNull()
  })

  it('BR-73..75: drains dispatch owners in order, classifies real host stop facts, keeps lock on failure, and re-arms on restart', async () => {
    const order: string[] = []
    let releaseCalls = 0
    const failedCoordinator = createQuitDrain({
      stopInbox: async () => { order.push('inbox') },
      stopAutomation: () => { order.push('automation') },
      revokeMobileBridge: async () => { order.push('mobile-bridge') },
      closeOidcLoopback: async () => { order.push('oidc-loopback') },
      abortSessionStreams: () => { order.push('session-streams') },
      disposeCompanionBrowser: () => { order.push('companion-browser') },
      stopHost: async () => undefined,
      stopHostManaged: async () => ({ state: 'failed', reason: 'exit code 1' }),
      releaseLock: () => { releaseCalls += 1 },
    })
    const kept = await failedCoordinator.stop('quit')
    expect(order).toEqual(['inbox', 'automation', 'mobile-bridge', 'oidc-loopback', 'session-streams', 'companion-browser'])
    expect(kept).toEqual({ state: 'lock-kept', branch: 'quit', failures: ['host: exit code 1'] })
    expect(releaseCalls).toBe(0)

    // Boot-failure helper keeps lock on unknown/failed host stop and releases on clean stopped.
    let bootLocksReleased = 0
    const bootKept = await handleBootFailureShutdown({
      host: { stopWithFacts: async () => ({ state: 'unknown', reason: 'stop exceeded its budget' }) },
      releaseLock: () => { bootLocksReleased += 1 },
    })
    expect(bootKept.state).toBe('lock-kept')
    expect(bootLocksReleased).toBe(0)

    const unstartedHost = new ShellHostProcess({
      node: process.execPath,
      entry: '/tmp/nonexistent-host-entry.js',
      sageRoot: '/tmp/unused',
      profileDir: '/tmp/unused',
      expectedProfileGeneration: 'gen-1',
      expectedManifestSha256: 'a'.repeat(64),
      env: {},
    })
    expect(await unstartedHost.stopWithFacts()).toEqual({ state: 'stopped' })
    expect(unstartedHost.readStopFacts()).toEqual({ exited: true, exitCode: 0, signal: null, timedOut: false })

    const bootReleased = await handleBootFailureShutdown({
      host: unstartedHost,
      releaseLock: () => { bootLocksReleased += 1 },
    })
    expect(bootReleased).toEqual({ state: 'released', branch: 'boot-failure' })
    expect(bootLocksReleased).toBe(1)

    // RootLifecycleController: sync invalidation on logout/identity-lost + awaited drain + restart on login.
    let signedIn = true
    const lifecycleEvents: string[] = []
    const controller = createRootLifecycleController({
      isSignedIn: () => signedIn,
      invalidateActiveMatterContext: () => lifecycleEvents.push('matter-invalidated'),
      abortSessionStreams: () => lifecycleEvents.push('sse-aborted'),
      closeCompanionBrowser: () => { lifecycleEvents.push('companion-closed') },
      stopInbox: async () => { lifecycleEvents.push('inbox-stopped') },
      stopAutomation: () => { lifecycleEvents.push('automation-stopped') },
      revokeMobileBridge: async () => { lifecycleEvents.push('mobile-revoked') },
      closeOidcLoopback: async () => { lifecycleEvents.push('oidc-closed') },
      restartDispatchers: () => { lifecycleEvents.push('dispatchers-restarted') },
    })
    controller.activate('/root-1')
    expect(controller.businessAvailability()).toEqual({ available: true })
    expect(controller.currentRootGeneration()).toBe(1)

    signedIn = false
    const drainPromise = controller.onSessionEnded('sign-out')
    expect(controller.businessAvailability()).toEqual({ available: false, code: 'root-not-eligible' })
    expect(controller.currentRootGeneration()).toBeNull()
    expect(lifecycleEvents.slice(0, 3)).toEqual(['matter-invalidated', 'sse-aborted', 'companion-closed'])
    expect(await drainPromise).toEqual({ state: 'drained' })

    signedIn = true
    controller.onSessionStarted('/root-1')
    expect(controller.businessAvailability()).toEqual({ available: true })
    expect(controller.currentRootGeneration()).toBe(2)
    expect(lifecycleEvents.at(-1)).toBe('dispatchers-restarted')
  })

  it('BR-76: executes mapping deletion (lock before clear, idempotent, zero subject), controlled recovery & legacy migration', () => {
    const root = makeTempDir('bc18-br76-')
    const seal = (plain: string) => `sealed:${Buffer.from(plain, 'utf8').toString('base64')}`

    // Initial controlled recovery writes sealed owner record.
    const refusedNoProof = executeControlledRecovery({
      canonicalRoot: root,
      lockHeld: true,
      independentOwnershipProof: false,
      mode: 'formal',
      identity: 'issuer:subj-secret-123',
      sealIdentity: seal,
    })
    expect(refusedNoProof).toEqual({ state: 'refused', code: 'recovery-proof-missing' })

    const recovered = executeControlledRecovery({
      canonicalRoot: root,
      lockHeld: true,
      independentOwnershipProof: true,
      mode: 'formal',
      identity: 'issuer:subj-secret-123',
      sealIdentity: seal,
    })
    expect(recovered.state).toBe('recovered')
    expect(existsSync(rootOwnerPath(root))).toBe(true)

    // Mapping deletion writes lock record first (without raw subject) then removes owner file.
    const deleted = executeMappingDeletion({ canonicalRoot: root, revision: 'rev-1', now: () => '2026-12-07T00:00:00.000Z' })
    expect(deleted).toEqual({ state: 'deleted', steps: ['write-lock-record', 'clear-ciphertext'] })
    expect(existsSync(rootOwnerPath(root))).toBe(false)
    const lockRaw = readFileSync(rootOwnerLockPath(root), 'utf8')
    expect(lockRaw).toContain(ROOT_OWNER_LOCK_SCHEMA)
    expect(lockRaw).not.toContain('subj-secret-123')
    expect(readMappingDeletionLock(root)).toMatchObject({ state: 'locked', record: { revision: 'rev-1' } })

    // Same-revision re-entry is idempotent; deleting missing ciphertext without lock enters recovery-required.
    expect(executeMappingDeletion({ canonicalRoot: root, revision: 'rev-1' })).toEqual({ state: 'already-complete' })
    const emptyRoot = makeTempDir('bc18-br76-empty-')
    expect(executeMappingDeletion({ canonicalRoot: emptyRoot, revision: 'rev-2' })).toEqual({
      state: 'recovery-required',
      reason: 'ciphertext-missing-without-lock-record',
    })

    // Legacy root migration requires lock + operator approval + all 4 checks.
    const legacyRoot = makeTempDir('bc18-br76-legacy-')
    writeFileSync(join(legacyRoot, 'legacy-marker.txt'), 'data')
    expect(executeLegacyRootMigration({
      canonicalRoot: legacyRoot,
      lockHeld: true,
      operatorApproved: true,
      checks: { pathVerified: true, modeConfirmed: true, backupRecorded: false, ownerIdentityVerified: true },
      mode: 'formal',
      identity: 'device:migrated-1',
      sealIdentity: seal,
    })).toEqual({ state: 'refused', code: 'migration-checks-incomplete' })

    const migrated = executeLegacyRootMigration({
      canonicalRoot: legacyRoot,
      lockHeld: true,
      operatorApproved: true,
      checks: { pathVerified: true, modeConfirmed: true, backupRecorded: true, ownerIdentityVerified: true },
      mode: 'formal',
      identity: 'device:migrated-1',
      sealIdentity: seal,
    })
    expect(migrated.state).toBe('migrated')
    expect(readRootOwner(legacyRoot, (p) => readFileSync(p, 'utf8')).state).toBe('valid')
  })

  it('BR-77: blocks Safe Mode generation downgrade when rollback target lacks root-owner or root-lock guard', async () => {
    const base = makeTempDir('bc18-br77-')
    const paths = resolveSagePaths({ home: join(base, 'home'), platform: 'darwin', root: join(base, 'sage-root') })
    ensureSageDirectoriesSync(paths)
    const baseGen = 'gen-old01'
    const remintGen = 'remint-bad01'
    mkdirSync(generationProfileDir(paths, baseGen), { recursive: true })
    mkdirSync(generationProfileDir(paths, remintGen), { recursive: true })
    const baseManifest = '{"schemaVersion":1,"generation":"gen-old01","files":[]}\n'
    writeFileSync(join(generationProfileDir(paths, baseGen), PROFILE_MANIFEST_FILE), baseManifest)
    const remintCtxBody = `${JSON.stringify({ schemaVersion: 1, localPatchSha256: 'e'.repeat(64), baseGeneration: baseGen })}\n`
    writeFileSync(join(generationProfileDir(paths, remintGen), REMINT_CONTEXT_FILE), remintCtxBody)
    const remintCtxSha = createHash('sha256').update(remintCtxBody).digest('hex')
    const remintManifest = `${JSON.stringify({ schemaVersion: 1, generation: remintGen, files: [{ path: REMINT_CONTEXT_FILE, sha256: remintCtxSha }] })}\n`
    writeFileSync(join(generationProfileDir(paths, remintGen), PROFILE_MANIFEST_FILE), remintManifest)
    const remintSha = createHash('sha256').update(remintManifest).digest('hex')
    await writeActivePointer(paths, { generation: remintGen, manifestSha256: remintSha, activatedAt: '2026-12-07T00:00:00.000Z' })

    expect(verifyRollbackTargetCompatibility({ version: '0.1.0', readsRootOwner: false, holdsRootLock: true })).toEqual({
      state: 'refused',
      code: 'target-lacks-root-guard',
      missing: ['root-owner'],
    })

    const blocked = await activateSafeModeFallback(paths, new Date('2026-12-07T00:00:00.000Z'), {
      rollbackTargetFacts: { version: baseGen, readsRootOwner: false, holdsRootLock: false },
    })
    expect(blocked.restoredGeneration).toBeNull()
    expect(blocked.rollbackRefused).toEqual({ code: 'target-lacks-root-guard', missing: ['root-owner', 'root-lock'] })
    expect((await readActiveProfilePointer(paths))?.generation).toBe(remintGen)
  })

  it('BR-78: evaluates startup root activation fail-closed and blocks clean-root restart when non-empty or lock-kept', async () => {
    const root = makeTempDir('bc18-br78-root-')
    // Malformed root-owner.json refuses boot.
    writeFileSync(join(root, DATA_FILES.rootOwner), '{broken-json')
    expect(evaluateStartupRootActivation({ paths: { root }, trialMode: false, isPackaged: false })).toMatchObject({
      state: 'refused',
      code: 'root-owner-invalid',
    })

    // Mapping deletion lock without owner refuses boot with migration-required.
    rmSync(join(root, DATA_FILES.rootOwner))
    writeFileSync(join(root, DATA_FILES.rootOwnerLock), JSON.stringify({
      schemaVersion: ROOT_OWNER_LOCK_SCHEMA,
      revision: 'rev-boot',
      lockedAt: '2026-12-07T00:00:00.000Z',
    }))
    expect(evaluateStartupRootActivation({ paths: { root }, trialMode: false, isPackaged: false })).toMatchObject({
      state: 'refused',
      code: 'root-migration-required',
    })

    // Trial marker inside formal root refuses boot with root-mixed-state (after sealed owner is written -> mixed).
    rmSync(join(root, DATA_FILES.rootOwnerLock))
    writeFileSync(join(root, TRIAL_ROOT_MARKER_FILE), JSON.stringify({
      schemaVersion: TRIAL_ROOT_MARKER_SCHEMA,
      mode: 'trial',
      createdAt: '2026-12-07T00:00:00.000Z',
    }))
    expect(evaluateStartupRootActivation({ paths: { root }, trialMode: false, isPackaged: true, enforcePackagedSeal: true, sealIdentity: (v) => `ok:${v}` })).toMatchObject({
      state: 'refused',
      code: 'root-mixed-state',
    })

    // Clean trial root activates cleanly (using explicit sentinel formalRoot inside controller).
    const trialRoot = makeTempDir('bc18-br78-trial-')
    expect(evaluateStartupRootActivation({ paths: { root: trialRoot }, trialMode: true, isPackaged: false })).toMatchObject({
      state: 'ready',
      ownerDecision: { state: 'deferred' },
    })

    // prepareCleanRootRestart: refuses non-empty target root and lock-kept stop; succeeds when empty + released.
    const nonEmptyTarget = makeTempDir('bc18-br78-nonempty-')
    writeFileSync(join(nonEmptyTarget, 'data.txt'), 'keep')
    const emptyTarget = makeTempDir('bc18-br78-empty-')
    const relaunched: string[] = []

    const coordinatorKept = createStopCoordinator({
      drain: async () => ({ drain: { state: 'drained' }, host: { state: 'failed', reason: 'stuck' } }),
      releaseLock: () => undefined,
    })
    expect(await prepareCleanRootRestart({
      stopCoordinator: coordinatorKept,
      branch: 'quit',
      targetRoot: nonEmptyTarget,
      currentFormalRoot: root,
      relaunch: (target) => { relaunched.push(target) },
    })).toEqual({ state: 'refused', code: 'target-root-not-empty' })

    expect(await prepareCleanRootRestart({
      stopCoordinator: coordinatorKept,
      branch: 'quit',
      targetRoot: emptyTarget,
      currentFormalRoot: root,
      relaunch: (target) => { relaunched.push(target) },
    })).toEqual({ state: 'refused', code: 'previous-root-lock-kept', failures: ['host: stuck'] })

    const coordinatorOk = createStopCoordinator({
      drain: async () => ({ drain: { state: 'drained' }, host: { state: 'stopped' } }),
      releaseLock: () => undefined,
    })
    expect(await prepareCleanRootRestart({
      stopCoordinator: coordinatorOk,
      branch: 'quit',
      targetRoot: emptyTarget,
      currentFormalRoot: root,
      relaunch: (target) => { relaunched.push(target) },
    })).toEqual({ state: 'relaunching', targetRoot: emptyTarget })
    expect(relaunched).toEqual([emptyTarget])
    expect(ROOT_OWNER_FILE).toBe(DATA_FILES.rootOwner)
  })
})
