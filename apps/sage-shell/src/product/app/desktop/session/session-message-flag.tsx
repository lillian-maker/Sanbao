import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { setDesktopMessageFlag } from './session-message-flags.js'
import { explainRefusal } from '../ui/reason-copy.js'

/**
 * A2-5 标为重要 + UX-W3-4: the matter's flag projection remains authoritative, while low-risk
 * local toggles render an explicit pending optimistic state (`data-pending="true"`) and roll back
 * immediately on refusal or unknown outcome.
 */

export function MessageFlagBadge({ pending = false }: { readonly pending?: boolean } = {}): ReactNode {
  return <span className="message-flag-badge" aria-label="已标为重要" data-pending={pending ? 'true' : undefined}>重要</span>
}

export function MessageFlagMenuItem({
  visible,
  flagged,
  onSelect,
}: {
  readonly visible: boolean
  readonly flagged: boolean
  readonly onSelect: () => void
}): ReactNode {
  if (!visible) return null
  return <button type="button" role="menuitem" onClick={onSelect}>{flagged ? '取消标为重要' : '标为重要'}</button>
}

export interface SessionMessageFlagControls {
  /** True only when the flag store projection was read for this matter. */
  readonly flagControls: boolean
  /** The assistant reply's flag state, keyed by the producing turn. */
  readonly assistantFlagged: boolean
  /** True while the assistant reply's flag toggle is awaiting persistence confirmation. */
  readonly assistantFlagPending: boolean
  readonly userFlagProps: (index: number) => { readonly flagged?: boolean, readonly flagPending?: boolean, readonly onToggleFlag?: () => Promise<string> }
  /** W8-B: the same props addressed by message ref — the turn stream's user parts carry the
   *  durable requestId, not a transcript index. */
  readonly userFlagPropsForRef: (ref: string | null) => { readonly flagged?: boolean, readonly flagPending?: boolean, readonly onToggleFlag?: () => Promise<string> }
  readonly toggleAssistantFlag: () => void
}

interface PendingFlagEntry {
  readonly desired: boolean
  readonly seq: number
  readonly settled: boolean
}

export function useSessionMessageFlags({
  messageFlags,
  messageEditableRefs,
  assistantTurn,
  onChanged,
  onNote,
}: {
  readonly messageFlags: readonly string[] | undefined
  readonly messageEditableRefs: readonly (string | null)[] | undefined
  readonly assistantTurn: number | null
  readonly onChanged: (() => void) | undefined
  readonly onNote: (message: string) => void
}): SessionMessageFlagControls {
  const flaggedSet = useMemo(() => new Set(messageFlags ?? []), [messageFlags])
  const flagControls = messageFlags !== undefined
  const [pendingFlags, setPendingFlags] = useState<ReadonlyMap<string, PendingFlagEntry>>(() => new Map())
  const seqRef = useRef(0)

  // Clear settled optimistic overrides as soon as the authoritative projection catches up.
  useEffect(() => {
    setPendingFlags((prev) => {
      if (prev.size === 0) return prev
      let changed = false
      const next = new Map(prev)
      for (const [key, entry] of prev.entries()) {
        if (entry.settled && flaggedSet.has(key) === entry.desired) {
          next.delete(key)
          changed = true
        }
      }
      return changed ? next : prev
    })
  }, [flaggedSet])

  const setPending = (key: string, entry: PendingFlagEntry) => {
    setPendingFlags((prev) => {
      const next = new Map(prev)
      next.set(key, entry)
      return next
    })
  }

  const clearPendingIfSeq = (key: string, seq: number) => {
    setPendingFlags((prev) => {
      const current = prev.get(key)
      if (current === undefined || current.seq !== seq) return prev
      const next = new Map(prev)
      next.delete(key)
      return next
    })
  }

  const toggleUserFlag = (messageRef: string, currentlyFlagged: boolean): Promise<string> => {
    const key = `u:${messageRef}`
    const desired = !currentlyFlagged
    const seq = ++seqRef.current
    setPending(key, { desired, seq, settled: false })
    const action = currentlyFlagged ? 'unflag' : 'flag'
    return setDesktopMessageFlag(action, 'user-message', messageRef).then((outcome) => {
      if (outcome.kind === 'settled') {
        setPending(key, { desired: outcome.state === 'flagged', seq, settled: true })
        onChanged?.()
        return outcome.state === 'flagged' ? '已标为重要。' : '已取消重要标记。'
      }
      clearPendingIfSeq(key, seq)
      if (outcome.kind === 'refused') return explainRefusal('标记未受理', outcome.code)
      return '标记结果未知——请核对后重试，勿重复提交。'
    }, () => {
      clearPendingIfSeq(key, seq)
      return '标记结果未知——请核对后重试，勿重复提交。'
    })
  }

  const assistantFlagKey = assistantTurn === null ? null : `a:${String(assistantTurn)}`
  const assistantPendingEntry = assistantFlagKey === null ? undefined : pendingFlags.get(assistantFlagKey)
  const assistantFlagged = assistantFlagKey !== null
    ? (assistantPendingEntry !== undefined ? assistantPendingEntry.desired : flaggedSet.has(assistantFlagKey))
    : false
  const assistantFlagPending = assistantPendingEntry !== undefined && !assistantPendingEntry.settled

  const toggleAssistantFlag = (): void => {
    if (assistantTurn === null || assistantFlagKey === null) return
    const desired = !assistantFlagged
    const seq = ++seqRef.current
    setPending(assistantFlagKey, { desired, seq, settled: false })
    const action = assistantFlagged ? 'unflag' : 'flag'
    void setDesktopMessageFlag(action, 'assistant-reply', String(assistantTurn)).then((outcome) => {
      if (outcome.kind === 'settled') {
        setPending(assistantFlagKey, { desired: outcome.state === 'flagged', seq, settled: true })
        onChanged?.()
        onNote(outcome.state === 'flagged' ? '已标为重要。' : '已取消重要标记。')
      } else {
        clearPendingIfSeq(assistantFlagKey, seq)
        if (outcome.kind === 'refused') onNote(explainRefusal('标记未受理', outcome.code))
        else onNote('标记结果未知——请核对后重试，勿重复提交。')
      }
    }, () => {
      clearPendingIfSeq(assistantFlagKey, seq)
      onNote('标记结果未知——请核对后重试，勿重复提交。')
    })
  }

  const userFlagPropsForRef = (ref: string | null): { readonly flagged?: boolean, readonly flagPending?: boolean, readonly onToggleFlag?: () => Promise<string> } => {
    if (!flagControls || ref === null) return {}
    const key = `u:${ref}`
    const pendingEntry = pendingFlags.get(key)
    const flagged = pendingEntry !== undefined ? pendingEntry.desired : flaggedSet.has(key)
    const flagPending = pendingEntry !== undefined && !pendingEntry.settled
    return { flagged, flagPending, onToggleFlag: () => toggleUserFlag(ref, flagged) }
  }
  const userFlagProps = (index: number): { readonly flagged?: boolean, readonly flagPending?: boolean, readonly onToggleFlag?: () => Promise<string> } =>
    userFlagPropsForRef(messageEditableRefs?.[index] ?? null)

  return { flagControls, assistantFlagged, assistantFlagPending, userFlagProps, userFlagPropsForRef, toggleAssistantFlag }
}
