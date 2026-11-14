/** ADR-0449 quick start (frame 03 → 04): the first message with no session prepares a matter draft
 *  and shows the 开工确认卡; 开始执行 converts, adopts 「未关联工作区」, links, selects, then sends.
 *  quick-start.ts owns the route chain; this hook owns only the card's UI state. The confirm card's
 *  交付物/责任方 are user-editable declarations — edited values re-fingerprint the confirmation
 *  before convert, so what the card showed is what the matter records. */
import { useEffect, useRef, useState } from 'react'
import type { DesktopReadState } from './session-controller.js'
import type { DesktopSession, DesktopSessionAction } from './session.js'
import type { ComposerWorkspacePick } from './composer-workspace-pick.js'
import type { QuickStartView } from './desktop-home-content.js'
import { prepareQuickStart, startQuickMatter, QUICK_START_FIELDS, type QuickStartPrepared } from './quick-start.js'

export function useQuickStart({ state, session, actOnSession, refreshNow, setNotice, pendingWorkspace, clearWorkspacePick }: {
  readonly state: DesktopReadState
  readonly session: DesktopSession | undefined
  readonly actOnSession: (kind: DesktopSessionAction['kind']) => Promise<void>
  readonly refreshNow: () => void
  readonly setNotice: (message: string) => void
  readonly pendingWorkspace: ComposerWorkspacePick | null
  readonly clearWorkspacePick: () => void
}): { readonly begin: (text: string) => Promise<void>, readonly view: QuickStartView | undefined } {
  const [quickStart, setQuickStart] = useState<{ readonly phase: 'preparing' } | { readonly phase: 'confirm', readonly prepared: QuickStartPrepared } | { readonly phase: 'starting' } | null>(null)
  const [kickoffFields, setKickoffFields] = useState<{ readonly deliverable: string, readonly responsibility: string }>({ deliverable: QUICK_START_FIELDS.deliverable, responsibility: QUICK_START_FIELDS.responsibility })
  const quickSendPending = useRef(false)
  useEffect(() => {
    if (!quickSendPending.current || session === undefined) return
    quickSendPending.current = false
    setQuickStart(null)
    void actOnSession('send')
  }, [session, actOnSession])
  const begin = async (text: string): Promise<void> => {
    if (quickStart !== null) return
    setKickoffFields({ deliverable: QUICK_START_FIELDS.deliverable, responsibility: QUICK_START_FIELDS.responsibility })
    setQuickStart({ phase: 'preparing' })
    const prepared = await prepareQuickStart(text)
    if (prepared.state === 'refused') {
      setQuickStart(null)
      setNotice(`未能生成开工确认卡（${prepared.step}：${prepared.code}）；草稿已保留。`)
      return
    }
    setQuickStart({ phase: 'confirm', prepared: prepared.value })
  }
  const confirm = async (): Promise<void> => {
    if (quickStart === null || quickStart.phase !== 'confirm') return
    const gen = state.kind === 'read' ? state.activeContext?.contextGeneration ?? null : null
    if (gen === null) { setNotice('当前上下文代次未读到，暂不能开始；请稍后重试。'); return }
    const deliverable = kickoffFields.deliverable.trim()
    const responsibility = kickoffFields.responsibility.trim()
    if (deliverable === '' || responsibility === '') { setNotice('交付物与责任方不能为空。'); return }
    const edited = deliverable !== QUICK_START_FIELDS.deliverable || responsibility !== QUICK_START_FIELDS.responsibility
    setQuickStart({ phase: 'starting' })
    const started = await startQuickMatter(quickStart.prepared, gen, pendingWorkspace?.workspaceId,
      edited ? { deliverable, responsibility } : undefined)
    if (started.state === 'refused') {
      setQuickStart(null)
      setNotice(`开工未受理（${started.step}：${started.code}）；草稿已保留。`)
      return
    }
    clearWorkspacePick()
    quickSendPending.current = true
    refreshNow()
  }
  const view: QuickStartView | undefined = quickStart === null ? undefined
    : quickStart.phase === 'confirm'
      ? { phase: 'confirm', goal: quickStart.prepared.goal,
        deliverable: kickoffFields.deliverable, responsibility: kickoffFields.responsibility,
        onDeliverableChange: (value) => setKickoffFields((current) => ({ ...current, deliverable: value })),
        onResponsibilityChange: (value) => setKickoffFields((current) => ({ ...current, responsibility: value })),
        ...(pendingWorkspace === null ? {} : { workspaceTitle: pendingWorkspace.title }),
        onStart: () => { void confirm() }, onCancel: () => setQuickStart(null) }
      : { phase: quickStart.phase }
  return { begin, view }
}
