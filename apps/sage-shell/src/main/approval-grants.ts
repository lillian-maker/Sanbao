/** TODO-B03: the device-local approval-grant ledger.
 *
 * One sealed document at `<root>/approvals/grants.v1` (schema `sage.approval-grants.v1`,
 * mode 0600, shared device key), written with one atomic rename — the same durability
 * contract as the notification ledger. A grant is the user's recorded decision that a
 * class of future approval waits may be answered `allowed-once` without asking again.
 *
 * Honesty boundary (the reason `file` scope and read-only restrictions are absent):
 * a grant only auto-answers a wait when the wait's own facts prove coverage — the
 * matter ref, the matter's trusted default workspace root, or the connector id parsed
 * from the tool name. `file` scope is never registered because the relay wait carries
 * no file reference to match against; registering it would grant nothing it claims.
 *
 * `allowedOnce` grants are single-use: the first covering wait consumes them. `expiresAt`
 * is an ISO instant or null. Revoked and expired grants never cover.
 */
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import type { ApprovalGrantScope, ApprovalGrantView } from '../appservice/contracts.js'

import { createDeviceSealer } from './draft-store.js'

const FILE_VERSION = 'sage.approval-grants.v1'
const MAX_GRANTS = 64
const MAX_FILE_BYTES = 64 * 1024
const MAX_REF_CHARS = 512
const MAX_ID_CHARS = 128

export type ApprovalGrantScopeKind = 'matter' | 'workspace' | 'connector'

export interface ApprovalGrant {
  readonly grantId: string
  readonly scope: ApprovalGrantScopeKind
  /** matter → matterRef; workspace → trusted default workspace root; connector → connector id. */
  readonly ref: string
  readonly allowedOnce: boolean
  readonly expiresAt: string | null
  readonly createdAt: string
  /** The approval request whose answer created this grant — the audit link. */
  readonly sourceRequestId: string
  readonly consumedAt: string | null
  readonly revokedAt: string | null
}

export interface ApprovalGrantStoreDeps {
  readonly file: string
  readonly now: () => string
  readonly nextId: () => string
  readonly randomKey: () => Buffer
}

export interface ApprovalGrantStore {
  /** Grants that could cover a wait for this matter — the revocation surface's read. */
  readonly list: () => readonly ApprovalGrantView[] | null
  readonly register: (input: {
    readonly scope: ApprovalGrantScopeKind
    readonly ref: string
    readonly allowedOnce: boolean
    readonly expiresAt: string | null
    readonly sourceRequestId: string
  }) => ApprovalGrant | null
  /** The covering grant for one wait, or null. A covering `allowedOnce` grant is consumed
   *  by the match itself — coverage is the use. */
  readonly covers: (input: {
    readonly matterRef: string
    readonly workspaceRoot: string | undefined
    readonly toolName: string
  }) => ApprovalGrant | null
  readonly revoke: (grantId: string) => boolean
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const SCOPES: readonly ApprovalGrantScopeKind[] = ['matter', 'workspace', 'connector']

/** `mcp__<connector>__<tool>` — the connector id is the middle segment; anything else has none. */
export function approvalConnectorId(toolName: string): string | null {
  const parts = toolName.split('__')
  return parts.length >= 3 && parts[0] === 'mcp' && parts[1] !== '' && parts[1] !== undefined ? parts[1]! : null
}

function parseGrant(value: unknown): ApprovalGrant | null {
  if (!isRecord(value)) return null
  const { grantId, scope, ref, allowedOnce, expiresAt, createdAt, sourceRequestId, consumedAt, revokedAt } = value
  if (typeof grantId !== 'string' || grantId === '' || grantId.length > MAX_ID_CHARS) return null
  if (typeof scope !== 'string' || !(SCOPES as readonly string[]).includes(scope)) return null
  if (typeof ref !== 'string' || ref.trim() === '' || ref.length > MAX_REF_CHARS) return null
  if (typeof allowedOnce !== 'boolean') return null
  if (expiresAt !== null && (typeof expiresAt !== 'string' || expiresAt === '')) return null
  if (typeof createdAt !== 'string' || createdAt === '') return null
  if (typeof sourceRequestId !== 'string' || sourceRequestId === '' || sourceRequestId.length > MAX_ID_CHARS) return null
  if (consumedAt !== null && (typeof consumedAt !== 'string' || consumedAt === '')) return null
  if (revokedAt !== null && (typeof revokedAt !== 'string' || revokedAt === '')) return null
  return {
    grantId, scope: scope as ApprovalGrantScopeKind, ref, allowedOnce, expiresAt, createdAt,
    sourceRequestId, consumedAt, revokedAt,
  }
}

const live = (grant: ApprovalGrant, now: string): boolean =>
  grant.revokedAt === null && grant.consumedAt === null
  && (grant.expiresAt === null || grant.expiresAt > now)

const viewOf = (grant: ApprovalGrant): ApprovalGrantView => ({
  grantId: grant.grantId,
  scope: grant.scope,
  ref: grant.ref,
  allowedOnce: grant.allowedOnce,
  expiresAt: grant.expiresAt,
  createdAt: grant.createdAt,
})

export function createApprovalGrantStore(deps: ApprovalGrantStoreDeps): ApprovalGrantStore {
  const directory = join(deps.file, '..')
  const sealer = createDeviceSealer({ keyFile: join(directory, '.device-key'), directory, randomKey: deps.randomKey })

  /** `null` is the named unavailable state: every non-absent failure folds here, never to empty. */
  const read = (): readonly ApprovalGrant[] | null => {
    if (!existsSync(deps.file)) return []
    try {
      if (statSync(deps.file).size > MAX_FILE_BYTES) return null
      const opened = sealer.open(readFileSync(deps.file))
      if (!isRecord(opened) || opened.schemaVersion !== FILE_VERSION) return null
      if (!Array.isArray(opened.items)) return null
      const items: ApprovalGrant[] = []
      for (const entry of opened.items) {
        const grant = parseGrant(entry)
        if (grant === null) return null
        items.push(grant)
      }
      return items
    } catch {
      return null
    }
  }

  const write = (items: readonly ApprovalGrant[]): boolean => {
    const temporary = `${deps.file}.${randomUUID()}.tmp`
    try {
      mkdirSync(directory, { recursive: true, mode: 0o700 })
      writeFileSync(temporary, sealer.seal({ schemaVersion: FILE_VERSION, items }), { mode: 0o600, flag: 'wx' })
      renameSync(temporary, deps.file)
      return true
    } catch {
      return false
    } finally {
      try { rmSync(temporary, { force: true }) } catch {}
    }
  }

  /** Keep the newest MAX_GRANTS; revoked entries are evicted before live ones. */
  const capped = (items: readonly ApprovalGrant[]): readonly ApprovalGrant[] => {
    if (items.length <= MAX_GRANTS) return items
    const ranked = items.map((grant, index) => ({ grant, index }))
    ranked.sort((left, right) => {
      const leftDead = left.grant.revokedAt !== null || left.grant.consumedAt !== null ? 0 : 1
      const rightDead = right.grant.revokedAt !== null || right.grant.consumedAt !== null ? 0 : 1
      if (leftDead !== rightDead) return leftDead - rightDead
      if (left.grant.createdAt === right.grant.createdAt) return left.index - right.index
      return left.grant.createdAt < right.grant.createdAt ? -1 : 1
    })
    return ranked.slice(-MAX_GRANTS).map((entry) => entry.grant)
  }

  const coversMatch = (grant: ApprovalGrant, input: {
    readonly matterRef: string
    readonly workspaceRoot: string | undefined
    readonly toolName: string
  }): boolean => {
    if (grant.scope === 'matter') return grant.ref === input.matterRef
    if (grant.scope === 'workspace') return input.workspaceRoot !== undefined && grant.ref === input.workspaceRoot
    return approvalConnectorId(input.toolName) === grant.ref
  }

  return {
    list() {
      const items = read()
      if (items === null) return null
      return items.filter((grant) => live(grant, deps.now())).map(viewOf)
    },
    register(input) {
      const items = read()
      if (items === null) return null
      if (!SCOPES.includes(input.scope)
        || input.ref.trim() === '' || input.ref.length > MAX_REF_CHARS
        || input.sourceRequestId.trim() === '' || input.sourceRequestId.length > MAX_ID_CHARS
        || (input.expiresAt !== null && input.expiresAt === '')) {
        return null
      }
      const duplicate = items.find((grant) => grant.scope === input.scope && grant.ref === input.ref
        && grant.allowedOnce === input.allowedOnce && grant.expiresAt === input.expiresAt
        && grant.revokedAt === null && grant.consumedAt === null)
      if (duplicate !== undefined) return duplicate
      const grant: ApprovalGrant = {
        grantId: `grant-${deps.nextId()}`,
        scope: input.scope,
        ref: input.ref,
        allowedOnce: input.allowedOnce,
        expiresAt: input.expiresAt,
        createdAt: deps.now(),
        sourceRequestId: input.sourceRequestId,
        consumedAt: null,
        revokedAt: null,
      }
      return write(capped([...items, grant])) ? grant : null
    },
    covers(input) {
      const items = read()
      if (items === null) return null
      const now = deps.now()
      for (const grant of items) {
        if (!live(grant, now) || !coversMatch(grant, input)) continue
        if (grant.allowedOnce) {
          const consumed: ApprovalGrant = { ...grant, consumedAt: now }
          const next = items.map((entry) => entry.grantId === grant.grantId ? consumed : entry)
          if (!write(next)) return null
          return consumed
        }
        return grant
      }
      return null
    },
    revoke(grantId) {
      const items = read()
      if (items === null) return false
      const index = items.findIndex((grant) => grant.grantId === grantId)
      if (index < 0) return false
      const existing = items[index]
      if (existing === undefined || existing.revokedAt !== null) return false
      const revoked: ApprovalGrant = { ...existing, revokedAt: deps.now() }
      return write(items.map((entry, entryIndex) => entryIndex === index ? revoked : entry))
    },
  }
}

const clipNoticeText = (text: string): string => (text.length > 200 ? `${text.slice(0, 200)}…` : text)

/** B03: the two approval-lifecycle hooks index.ts used to assemble inline — kept here so the
 *  grant ledger's coverage check and ref verification live next to the store they drive.
 *
 *  `onApprovalPending` fires once per newly-observed wait: a covering grant answers it
 *  `allowed-once` through the normal answer path (`via: 'grant'`, no notification — nothing
 *  is being asked); an uncovered wait notifies exactly as before. `onApprovalGrantScopes`
 *  fires after an accepted answer carrying scopes: every scope's ref must equal the value
 *  main resolves from the matter's own facts, so a client-asserted ref grants nothing. */
export function createApprovalGrantHooks(deps: {
  readonly grants: ApprovalGrantStore
  readonly workspaceRootOf: (matterRef: string) => string | undefined
  readonly answer: (request: {
    readonly matterRef: string
    readonly requestId: string
    readonly outcome: 'allowed-once'
    readonly via: 'grant'
  }) => Promise<unknown>
  readonly deliver: (notice: {
    readonly category: 'needsAction'
    readonly kind: 'task'
    readonly title: string
    readonly body: string
  }) => void
}) {
  return {
    onApprovalPending(event: {
      readonly matterRef: string
      readonly requestId: string
      readonly toolName: string
      readonly reason: string | null
    }): void {
      const covered = deps.grants.covers({
        matterRef: event.matterRef,
        workspaceRoot: deps.workspaceRootOf(event.matterRef),
        toolName: event.toolName,
      })
      if (covered !== null) {
        void deps.answer({ matterRef: event.matterRef, requestId: event.requestId, outcome: 'allowed-once', via: 'grant' })
        return
      }
      const reason = event.reason === null || event.reason === '' ? '' : ` — ${clipNoticeText(event.reason)}`
      deps.deliver({ category: 'needsAction', kind: 'task', title: '需要你批准', body: `${clipNoticeText(event.toolName)}${reason}` })
    },
    onApprovalGrantScopes(input: {
      readonly scopes: readonly ApprovalGrantScope[]
      readonly matterRef: string
      readonly requestId: string
      readonly toolName: string
    }): void {
      const workspaceRoot = deps.workspaceRootOf(input.matterRef)
      const connectorId = approvalConnectorId(input.toolName)
      for (const scope of input.scopes) {
        // `file` never registers: the wait carries no file reference to match against.
        if (scope.scope === 'file') continue
        const ref = scope.scope === 'matter' ? input.matterRef
          : scope.scope === 'workspace' ? workspaceRoot
          : connectorId
        if (ref === undefined || scope.ref !== ref) continue
        deps.grants.register({
          scope: scope.scope,
          ref,
          allowedOnce: scope.allowedOnce,
          expiresAt: scope.expiresAt,
          sourceRequestId: input.requestId,
        })
      }
    },
  }
}
