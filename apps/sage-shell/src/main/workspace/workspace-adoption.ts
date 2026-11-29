/** P0-3: main-owned picker and authorization, with the Host registry as the only write owner.
 * A cancelled native selection never reaches Host. A write is reported as adopted only after
 * the next fresh workspace/follow fold confirms the exact canonical path and workspace id. */
import { isAbsolute, join } from 'node:path'

import type { WorkspaceAdoptOutcome, WorkspaceListStatus } from '../../appservice/contracts.js'
import { overlapsDataRoot } from '../authority/trial-mode.js'

/** The bridge's answer shape, as far as this module is concerned. */
export type BridgeAnswer = { readonly ok: true; readonly result: unknown } | { readonly ok: false; readonly code: string }

export type BridgeCaller = (endpoint: string, payload?: readonly unknown[]) => Promise<unknown>

/**
 * A picker source either yields a path (or null for "cancelled") or refuses with its own named
 * code. Modelling the refusal in the return type is what lets a source refuse for a reason the
 * adoption flow cannot infer — a path-shaped string would otherwise be re-judged as a malformed
 * path and lose the real cause.
 */
export type WorkspaceAdoptMode = 'unassigned'

/** ADR-0449 (frame 03 「未关联工作区」): a matter started from the home composer needs a working
 *  directory without a dialog. It lives under the user's Documents, never under the data root —
 *  the adoption flow refuses any path that overlaps SAGE_ROOT (ADR-0371 D7). */
export async function pickUnassignedWorkspace(documentsDir: string, mkdir: (path: string, options: { recursive: true }) => Promise<unknown>): Promise<PickedDirectory> {
  const unassigned = join(documentsDir, 'Sage', '未关联工作区')
  try {
    await mkdir(unassigned, { recursive: true })
  } catch {
    return { state: 'refused', code: 'unassigned-workspace-unavailable' }
  }
  return { state: 'picked', path: unassigned }
}

export type PickedDirectory =
  | { readonly state: 'picked', readonly path: string | null }
  | { readonly state: 'refused', readonly code: string }

export interface WorkspaceAdoptionPorts {
  /** `unassigned` (ADR-0449): the picker answers Sage's own 「未关联工作区」 directory without a dialog. */
  readonly pickDirectory: (mode?: WorkspaceAdoptMode) => Promise<PickedDirectory>
  readonly realpath: (path: string) => Promise<string>
  readonly stat: (path: string) => Promise<{ isDirectory(): boolean }>
  readonly access: (path: string) => Promise<void>
  readonly readWorkspaces: () => Promise<WorkspaceListStatus>
  readonly authorize: () => Promise<{ readonly state: 'allowed', readonly binding: string } | { readonly state: 'refused', readonly code: string }>
  /** The Sage data root. The adoption flow re-checks overlap against it AFTER its own canonical
   *  resolution — the trial picker checked the raw candidate, and a symlink can be re-pointed
   *  between the two resolutions. Injected, never read from the environment. */
  readonly sageRoot: string
}

function asAnswer(value: unknown): BridgeAnswer {
  if (value !== null && typeof value === 'object' && (value as { ok?: unknown }).ok === true) {
    return { ok: true, result: (value as { result?: unknown }).result }
  }
  if (value !== null && typeof value === 'object' && (value as { ok?: unknown }).ok === false
    && typeof (value as { code?: unknown }).code === 'string') {
    return { ok: false, code: (value as { code: string }).code }
  }
  // An unreadable answer is a refusal with its own code: it is never treated as a path.
  return { ok: false, code: 'bridge-answer-unrecognised' }
}

function readString(value: unknown, key: string): string | undefined {
  if (value === null || typeof value !== 'object') return undefined
  const candidate = (value as Record<string, unknown>)[key]
  return typeof candidate === 'string' && candidate !== '' ? candidate : undefined
}

export function createWorkspaceAdoption(
  callBridge: BridgeCaller,
  ports: WorkspaceAdoptionPorts,
): (mode?: WorkspaceAdoptMode) => Promise<WorkspaceAdoptOutcome> {
  let pending: Promise<WorkspaceAdoptOutcome> | null = null
  return (mode?: WorkspaceAdoptMode) => {
    if (pending !== null) return pending
    pending = (async () => {
      const initial = await ports.authorize()
      if (initial.state === 'refused') return { state: 'refused', code: initial.code }
      let picked: PickedDirectory
      try {
        picked = await ports.pickDirectory(mode)
      } catch {
        return { state: 'refused', code: 'workspace-picker-unavailable' }
      }
      // A source that refuses names its own reason; only a picked value is ever judged as a path.
      if (picked.state === 'refused') return { state: 'refused', code: picked.code }
      const path = picked.path
      if (path === null) return { state: 'cancelled' }
      if (!isAbsolute(path) || path.includes('\u0000') || path.length > 4096 || path !== path.trim()) {
        return { state: 'refused', code: 'bridge-path-invalid' }
      }
      const checked = await ports.authorize()
      if (checked.state !== 'allowed' || checked.binding !== initial.binding) {
        return { state: 'refused', code: checked.state === 'refused' ? checked.code : 'workspace-authority-stale' }
      }
      let canonical: string
      try {
        canonical = await ports.realpath(path)
        if (!isAbsolute(canonical) || canonical.includes('\u0000') || canonical.length > 4096
          || canonical !== canonical.trim() || !(await ports.stat(canonical)).isDirectory()) {
          return { state: 'refused', code: 'workspace-directory-invalid' }
        }
        await ports.access(canonical)
      } catch {
        return { state: 'refused', code: 'workspace-directory-unavailable' }
      }
      // ADR-0371 D7: the trial picker judged the RAW candidate and handed it over unchanged; the
      // canonical path above is what actually reaches Host. A symlink re-pointed between the two
      // resolutions would otherwise walk the workspace boundary into Sage's own storage, so the
      // overlap rule runs again on physical paths. Both directions, same predicate as the picker.
      let physicalRoot: string
      try {
        physicalRoot = await ports.realpath(ports.sageRoot)
      } catch {
        return { state: 'refused', code: 'workspace-root-unavailable' }
      }
      if (overlapsDataRoot(canonical, physicalRoot)) {
        return { state: 'refused', code: 'workspace-overlaps-sage-root' }
      }
      const before = await ports.readWorkspaces()
      if (before.state !== 'read' || before.frames === 0 || before.unapplied > 0) {
        return { state: 'refused', code: 'workspace-follow-unavailable' }
      }
      const matches = before.entries.filter((entry) => entry.path === canonical)
      if (matches.length > 1 || before.entries.some((entry) => entry.path === canonical && !before.order.includes(entry.workspaceId))) {
        return { state: 'refused', code: 'workspace-follow-conflict' }
      }
      if (matches.length === 1) {
        const existing = matches[0]!
        const fresh = await ports.authorize()
        if (fresh.state !== 'allowed' || fresh.binding !== checked.binding) {
          return { state: 'refused', code: fresh.state === 'refused' ? fresh.code : 'workspace-authority-stale' }
        }
        return { state: 'adopted', workspaceId: existing.workspaceId, path: existing.path, title: existing.title }
      }
      const fresh = await ports.authorize()
      if (fresh.state !== 'allowed' || fresh.binding !== checked.binding) {
        return { state: 'refused', code: fresh.state === 'refused' ? fresh.code : 'workspace-authority-stale' }
      }
      const created = await callBridge('workspace/create', [{ path: canonical }]).then(asAnswer, (error: unknown) => ({
        ok: false as const,
        code: error !== null && typeof error === 'object' && typeof (error as { code?: unknown }).code === 'string' && (error as { code: string }).code !== ''
          ? (error as { code: string }).code
          : 'bridge-host-not-ready',
      }))
      if (!created.ok) return { state: 'refused', code: created.code }
      const workspace = (created.result as { workspace?: unknown } | null | undefined)?.workspace
      const workspaceId = readString(workspace, 'workspaceId')
      const adoptedPath = readString(workspace, 'path')
      if (workspaceId === undefined || adoptedPath !== canonical) {
        return { state: 'refused', code: 'bridge-answer-unrecognised' }
      }
      const after = await ports.readWorkspaces()
      if (after.state !== 'read' || after.frames === 0 || after.unapplied > 0) {
        return { state: 'refused', code: 'workspace-follow-unavailable' }
      }
      const adopted = after.entries.filter((entry) => entry.path === canonical || entry.workspaceId === workspaceId)
      if (adopted.length !== 1 || adopted[0]?.workspaceId !== workspaceId || adopted[0]?.path !== canonical
        || !after.order.includes(workspaceId)) {
        return { state: 'refused', code: 'workspace-follow-conflict' }
      }
      return { state: 'adopted', workspaceId, path: canonical, title: adopted[0].title }
    })()
    void pending.then(() => { pending = null }, () => { pending = null })
    return pending
  }
}
