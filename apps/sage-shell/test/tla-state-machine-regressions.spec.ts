/**
 * Exhaustive regression tests corresponding 1-to-1 with the 4 TLA+ formal models in
 * `docs/formal/tla/` (RootLockAndLifecycle, AuthSessionCoherence, SessionAttemptAndApprovals,
 * ExtensionPatchAndClientSync) plus the Step 3 P1 state-machine fixes.
 */
import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createIdentitySessionManager } from '../src/main/authority/identity-session-manager.js'
import { createTokenVault, type VaultSession } from '../src/main/authority/token-vault.js'
import { createDeviceAuthFacade } from '../src/main/authority/device-auth-facade.js'
import { createApprovalGrantStore } from '../src/main/authority/approval-grants.js'
import { createDraftStore } from '../src/main/matter/draft-store.js'
import { normalizeHttpHeadersToRefs } from '../src/main/extensions/mcp-config-codec.js'
import { withLocalPatchMutex } from '../src/main/runtime/generation-remint.js'
import { createSessionSendReconcile } from '../src/main/session/session-send-reconcile.js'
import {
  createBusinessMatter,
  enterEvidence,
  projectBusinessMatter,
  recordDecision,
  requestClarification,
  startAttempt,
} from '../src/domain/business-matter.js'
import { createDevicePreferencesController } from '../src/product/app/desktop/settings/device-preferences.js'
import { mutateReviewStore, readReviewStore } from '../src/main/matter/review-store.js'
import { planAutomationTick } from '../src/main/domain/automation-scheduler.js'

const tempDirs: string[] = []
function makeTmp(prefix: string): string {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), prefix)))
  tempDirs.push(dir)
  return dir
}
afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function sampleMatterWithEvidence(matterId = 'm1') {
  const m0 = createBusinessMatter({
    matterId,
    eventId: 'e1',
    occurredAt: '2026-12-06T10:00:00.000Z',
    goal: 'G',
    responsibleParty: { kind: 'human', roleRef: 'role:owner' },
  })
  return enterEvidence(m0, {
    eventId: 'e2',
    occurredAt: '2026-12-06T10:00:01.000Z',
    revisionId: 'r1',
    changeReason: 'init',
    scope: 'US',
    permissionBoundary: 'local',
    dataDestination: 'local',
    evidence: [{ evidenceId: 'ev1', source: 'user', observedAt: '2026-12-06T10:00:00.500Z', status: 'supported' }],
    unknowns: [],
    options: ['go'],
    dependencies: [],
    experienceRefs: [],
    actionPolicies: [
      { actionScope: 'session.send', effectClass: 'local-write', requiresDecision: false },
      { actionScope: 'mcp:write', effectClass: 'external-write', requiresDecision: true },
    ],
  })
}

describe('TLA+ formal model regressions (P0/P1)', () => {
  it('BUG-2.2a: successful OIDC refresh passes reason=refreshed and never ends deviceAuth with identity-lost', async () => {
    let refs = 0
    const vault = createTokenVault({ mintSessionRef: () => `ref-${String(++refs)}` })
    const flow = vault.beginPending()!
    const NOW = 1_800_000_000
    const base: VaultSession = {
      accessToken: 'at-1', idToken: 'it-1', displayName: 'Alice', identityHandle: 'h1',
      issuer: 'https://issuer.example', authenticatedAt: new Date((NOW - 100) * 1000).toISOString(),
      expiresAt: new Date((NOW - 10) * 1000).toISOString(), refreshToken: 'rt-1',
      verifiedClaims: { issuer: 'https://issuer.example', subject: 's1', audience: ['c1'] },
    }
    vault.signIn(flow, base)
    const deviceAuth = createDeviceAuthFacade({ isRootActive: () => true, isSignedIn: () => vault.identitySession() !== null })
    deviceAuth.beginSession()
    const reasons: Array<string | undefined> = []
    const mgr = createIdentitySessionManager({
      vault,
      refresh: async () => ({ ok: true, accessToken: 'at-2', expiresIn: 600, refreshToken: 'rt-2' }),
      now: () => NOW,
      invalidate: (reason) => {
        reasons.push(reason)
        if (reason !== 'refreshed') deviceAuth.endSession('identity-lost')
      },
    })
    expect(await mgr.ensureFresh()).toEqual({ state: 'fresh' })
    expect(reasons).toEqual(['refreshed'])
    expect(deviceAuth.businessGate()).toEqual({ state: 'available' })
  })

  it('BUG-2.2b: malformed expiresAt fails closed and triggers refresh instead of staying fresh forever', async () => {
    const vault = createTokenVault({ mintSessionRef: () => 'ref-1' })
    const flow = vault.beginPending()!
    vault.signIn(flow, {
      accessToken: 'at-1', idToken: 'it-1', displayName: 'A', identityHandle: 'h1',
      issuer: 'https://issuer.example', authenticatedAt: '2026-12-06T00:00:00.000Z',
      expiresAt: 'not-a-timestamp', refreshToken: 'rt-1',
      verifiedClaims: { issuer: 'https://issuer.example', subject: 's1', audience: ['c1'] },
    })
    const refresh = vi.fn().mockResolvedValue({ ok: true, accessToken: 'at-2', expiresIn: 600 })
    const mgr = createIdentitySessionManager({ vault, refresh, now: () => 1_800_000_000, invalidate: () => undefined })
    expect(await mgr.ensureFresh()).toEqual({ state: 'fresh' })
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('BUG-2.3a: approval-grants compares numeric epoch ms (rejects expired second-precision UTC Z vs ms .500Z)', () => {
    const dir = makeTmp('sage-grant-exp-')
    let now = '2026-12-06T11:59:00.000Z'
    const store = createApprovalGrantStore({
      file: join(dir, 'grants.bin'),
      now: () => now,
      nextId: () => '1',
      randomKey: () => Buffer.alloc(32, 9),
    })
    // Register with second-precision UTC 'Z' (valid at 11:59:00), then advance to 12:00:00.500Z
    // where raw ASCII string compare ('Z' > '.') would wrongly treat it as unexpired!
    const created = store.register({
      scope: 'matter', ref: 'm1', allowedOnce: false,
      expiresAt: '2026-12-06T12:00:00Z', sourceRequestId: 'req-1',
    })
    expect(created).not.toBeNull()
    now = '2026-12-06T12:00:00.500Z'
    expect(store.list()).toEqual([])
    expect(store.covers({ matterRef: 'm1', workspaceRoot: undefined, toolName: 'read_file' })).toBeNull()
    // Reject non-parseable expiresAt strings such as "never"
    expect(store.register({
      scope: 'matter', ref: 'm1', allowedOnce: false,
      expiresAt: 'never', sourceRequestId: 'req-2',
    })).toBeNull()
  })

  it('BUG-4.2: prepared draft whose conversion entered unknown state settles cleanly via settleAttempt', () => {
    const dir = makeTmp('sage-draft-unknown-')
    let seq = 0
    const store = createDraftStore({
      draftsDir: dir,
      now: () => '2026-12-06T12:00:00.000Z',
      nextId: () => `draft-${String(++seq)}`,
      randomKey: () => Buffer.alloc(32, 7),
    })
    const created = store.create('Build ROAS fix', true)
    expect(created?.state).toBe('ready')
    if (created?.state !== 'ready') return
    const draftId = created.drafts[0]!.draftId
    store.update(draftId, {
      fields: { goal: 'Build ROAS fix', deliverable: 'Report', responsibility: 'Owner', projectRef: '' },
    }, true)
    const prep = store.prepareConversion(draftId, true)
    expect(prep.state).toBe('ready')
    if (prep.state !== 'ready') return
    expect(store.beginAttempt(draftId, 'corr-1', prep.request)).toBeDefined()
    expect(store.markDispatched(draftId, 'corr-1')).toBeDefined()
    expect(store.noteAttempt(draftId, 'corr-1', 'unknown')).toBeDefined()
    const settled = store.settleAttempt(draftId, 'corr-1', 'matter-99')
    expect(settled?.status).toBe('converted')
    expect(settled?.matterRef).toBe('matter-99')
  })

  it('BUG-3.3: orphan attempt on a brand-new matter (fold.state=no-session) reconciles after process restart', async () => {
    const closeOrphanUnknown = vi.fn().mockResolvedValue(undefined)
    const mEv = sampleMatterWithEvidence('m-new')
    const id = (n: string) => ({ identity: n, version: '1', digest: 'a'.repeat(64) })
    const withAttempt = startAttempt(mEv, {
      eventId: 'e3',
      occurredAt: '2026-12-06T10:00:02.000Z',
      attemptId: 'att-1',
      observedTurnEndEdge: null,
      revisionId: 'r1',
      actionScopes: ['session.send'],
      decisionIds: [],
      executionSnapshot: {
        provider: id('p'), model: id('m'), agent: id('a'), preset: id('pr'), capabilities: [],
      },
      compatibility: { outcome: 'equivalent', matrixId: 'mx-1', reason: 'ok' },
    })
    const reconcile = createSessionSendReconcile({
      attempts: { readMatter: () => ({ matter: withAttempt }) },
      readChannel: async () => ({ state: 'no-session', execution: 'idle', lastTurnEnd: null, lastTurnEndEdge: null }),
      close: async () => false,
      closeOrphanUnknown,
      processStartedAt: '2026-12-06T11:00:00.000Z',
    })
    await reconcile({ matterRef: 'm-new' })
    expect(closeOrphanUnknown).toHaveBeenCalledTimes(1)
    expect(closeOrphanUnknown).toHaveBeenCalledWith(expect.objectContaining({
      matterRef: 'm-new',
      attemptId: 'att-1',
    }))
  })

  it('BUG-4.3a: rejected decision clears pendingClarification when moving to failed-retry', () => {
    const mEv = sampleMatterWithEvidence('m-clar')
    const m1 = requestClarification(mEv, {
      eventId: 'e3', occurredAt: '2026-12-06T10:00:02.000Z',
      revisionId: 'r1', actionScope: 'mcp:write', reason: 'need confirm',
    })
    const m2 = recordDecision(m1, {
      eventId: 'e4', occurredAt: '2026-12-06T10:00:03.000Z',
      decisionId: 'd1', revisionId: 'r1', actionScope: 'mcp:write',
      outcome: 'rejected', actor: { kind: 'human', roleRef: 'role:owner' },
      reason: 'nope',
    })
    const projected = projectBusinessMatter(m2)
    expect(projected.stage).toBe('failed-retry')
    expect(projected.pendingClarification).toBeUndefined()
  })

  it('BUG-5.4a: normalizeHttpHeadersToRefs preserves Bearer prefix on credential references', () => {
    const res = normalizeHttpHeadersToRefs('kb-prod', {
      Authorization: 'Bearer ${credential:MCP_KB_PROD_AUTH}',
      'X-Api-Key': '${credential:MCP_KB_PROD_KEY}',
    })
    expect(res.sanitizedHeaders.Authorization).toBe('Bearer ${credential:MCP_KB_PROD_AUTH}')
    expect(res.sanitizedHeaders['X-Api-Key']).toBe('${credential:MCP_KB_PROD_KEY}')
    expect(res.credentialRefs).toEqual(['MCP_KB_PROD_AUTH', 'MCP_KB_PROD_KEY'])
  })

  it('BUG-5.3: withLocalPatchMutex strictly serializes concurrent writers for the same root', async () => {
    const order: string[] = []
    let releaseFirst!: () => void
    const firstGate = new Promise<void>((r) => { releaseFirst = r })
    const p1 = withLocalPatchMutex('/root-a', async () => {
      order.push('a-start')
      await firstGate
      order.push('a-end')
    })
    const p2 = withLocalPatchMutex('/root-a', async () => {
      order.push('b-start')
      order.push('b-end')
    })
    await Promise.resolve()
    releaseFirst()
    await Promise.all([p1, p2])
    expect(order).toEqual(['a-start', 'a-end', 'b-start', 'b-end'])
  })

  it('BUG-6.1: DevicePreferencesController coalesces concurrent preference patches instead of dropping them', async () => {
    const posted: Array<Record<string, unknown>> = []
    let releaseFirst!: () => void
    const firstPostGate = new Promise<void>((r) => { releaseFirst = r })
    let postCount = 0
    const requested = {
      theme: 'light', language: 'zh', density: 'comfortable', fontStyle: 'sans', contentWidth: 'standard',
      terminalTheme: 'follow', fileIcons: 'product', iconAppearance: 'system', style: 'sage',
    }
    const fetcher = vi.fn(async (_input: string | URL | Request, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      if (method === 'POST') {
        const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>
        posted.push(body)
        postCount += 1
        if (postCount === 1) await firstPostGate
        Object.assign(requested, body)
        return new Response(JSON.stringify({ state: 'saved' }), { status: 200 })
      }
      return new Response(JSON.stringify({
        requested: { ...requested },
        savedAt: '2026-12-06T12:00:00.000Z',
        effectiveTheme: requested.theme === 'dark' ? 'dark' : 'light',
      }), { status: 200 })
    })
    const ctrl = createDevicePreferencesController({ fetcher: fetcher as unknown as typeof fetch, root: null })
    // 1. Synchronous same-tick patches coalesce into one merged POST (zero dropped fields, same promise).
    const s1 = ctrl.save({ theme: 'dark' })
    const s2 = ctrl.save({ density: 'compact' })
    expect(s2).toBe(s1)
    // Wait until the first POST is actually in flight, then issue a late mid-flight patch.
    await vi.waitFor(() => expect(postCount).toBe(1))
    const s3 = ctrl.save({ fontStyle: 'serif' })
    expect(s3).toBe(s1)
    releaseFirst()
    const [r1, r2, r3] = await Promise.all([s1, s2, s3])
    expect(r1.outcome).toBe('saved')
    expect(r2.outcome).toBe('saved')
    expect(r3.outcome).toBe('saved')
    expect(posted).toEqual([{ theme: 'dark', density: 'compact' }, { fontStyle: 'serif' }])
    expect(requested.theme).toBe('dark')
    expect(requested.density).toBe('compact')
    expect(requested.fontStyle).toBe('serif')
  })

  it('P1 review-store: finding-update validates inputs and finding-revert preserves sourceText synthesis', () => {
    const root = makeTmp('sage-review-')
    const created = mutateReviewStore(root, {
      kind: 'report-create',
      matterId: 'm1',
      verdict: 'needs-edits',
      expertIds: ['exp-1'],
      findings: [
        { category: 'tone', severity: 'high', quote: 'bad-a', suggestion: 'good-a' },
        { category: 'fact', severity: 'low', quote: 'bad-b', suggestion: 'good-b' },
      ],
    })
    expect(created.state).toBe('saved')
    if (created.state !== 'saved') return
    const snap = readReviewStore(root)
    expect(snap.state).toBe('read')
    if (snap.state !== 'read') return
    const [f1, f2] = snap.findings
    // Invalid empty category must be rejected, not persisted to brick the store.
    const badUpdate = mutateReviewStore(root, { kind: 'finding-update', findingId: f1!.findingId, category: '   ' })
    expect(badUpdate.state).toBe('rejected')
    expect(readReviewStore(root).state).toBe('read')

    // Apply all with sourceText, then revert f2: rewrittenText must re-synthesize from sourceText!
    mutateReviewStore(root, { kind: 'report-apply-all', reportId: created.id, sourceText: 'Hello bad-a and bad-b.' })
    const reverted = mutateReviewStore(root, { kind: 'finding-revert', findingId: f2!.findingId })
    expect(reverted.state).toBe('saved')
    const after = readReviewStore(root)
    expect(after.state).toBe('read')
    if (after.state === 'read') {
      expect(after.reports[0]?.rewrittenText).toBe('Hello good-a and bad-b.')
    }
  })

  it('P1 automation-scheduler: corrupt nextRunAt fails closed and rebases instead of firing immediately', () => {
    const plan = planAutomationTick(
      '2026-12-06T12:00:00.000Z',
      [{
        definitionId: 'def-1',
        name: 'Daily',
        enabled: true,
        playbookRef: 'pb-1',
        schedule: { kind: 'minutes', everyMinutes: 15 },
        nextRunAt: 'not-a-date',
        createdAt: '2026-12-06T10:00:00.000Z',
        updatedAt: '2026-12-06T10:00:00.000Z',
        executor: null,
      }],
      () => 'run-1',
    )
    expect(plan.runs).toEqual([])
    expect(plan.definitions[0]?.nextRunAt).toBe('2026-12-06T12:15:00.000Z')
  })
})
