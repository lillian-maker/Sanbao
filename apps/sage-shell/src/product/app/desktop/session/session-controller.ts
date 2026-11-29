import { describeControlRefusal } from './session-controls.js'
import { explainRefusal } from '../ui/reason-copy.js'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { DesktopRead } from '../client/client.js'
import { SUBMIT_GATE_SENTENCE, type DesktopSessionContext, type DesktopSessionAction } from './session.js'
import { consumeSessionStream, queryDesktopAttemptStatus, submitDesktopSession, type SessionStreamReasoningBlock } from './session-transport.js'

export type DesktopReadState = DesktopRead | { readonly kind: 'loading' }

/** How often an unbound (no session yet) surface re-reads `/.sage/state`. Slower than the bound
 *  cadence: nothing is executing, so the only thing to learn is that a session now exists. */
const UNBOUND_READ_INTERVAL_MS = 3_000
/** How many of those unbound reads are spent before the surface stops retrying. Bounded so an app
 *  that genuinely has no matter or workspace does not poll for as long as it is open; a fresh
 *  login or context selection re-arms it through the ordinary state publish. */
const UNBOUND_READ_BUDGET = 40

function sameContext(left: DesktopSessionContext, right: DesktopSessionContext): boolean {
  return left.matterRef === right.matterRef && left.revisionRef === right.revisionRef
    && left.workspaceRef === right.workspaceRef && left.workspaceRoot === right.workspaceRoot
    && left.contextGeneration === right.contextGeneration && left.frameGeneration === right.frameGeneration
    && left.sessionId === right.sessionId
}

export function useDesktopSession(readState: () => Promise<DesktopRead>) {
  const [state, setState] = useState<DesktopReadState>({ kind: 'loading' })
  const stateRef = useRef<DesktopReadState>(state)
  const [draft, setDraft] = useState('')
  const draftRef = useRef({ text: '', revision: 0 })
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const inFlight = useRef<symbol | null>(null)
  const uncertainMatters = useRef(new Set<string>())
  const [, setUncertaintyRevision] = useState(0)
  const epoch = useRef(0)
  const sequence = useRef(0)
  const mounted = useRef(false)
  /** Background reads spent while no session was bound. Reset as soon as one appears, so the
   *  budget bounds a genuinely empty app rather than the app's whole lifetime. */
  const unboundReads = useRef(0)

  const changeDraft = (text: string) => {
    draftRef.current = { text, revision: draftRef.current.revision + 1 }
    setDraft(text)
  }
  // ADR-0297: one read-only reconciliation query per background read while the matter is
  // uncertain. It settles the gate ONLY on positive evidence — no active attempt answers — and
  // anything else (unavailable, another matter, still active) keeps the conservative block.
  const resolvingUncertainty = useRef(false)
  const resolveUncertainty = useCallback(async (matterRef: string): Promise<void> => {
    if (resolvingUncertainty.current) return
    resolvingUncertainty.current = true
    try {
      const status = await queryDesktopAttemptStatus()
      if (!mounted.current || status.kind !== 'read' || status.matterRef !== matterRef) return
      if (status.active !== null || !uncertainMatters.current.has(matterRef)) return
      uncertainMatters.current.delete(matterRef)
      setUncertaintyRevision(value => value + 1)
      setNotice(status.last === null
        ? '已核对：没有进行中的发送。'
        : `已核对：上一条发送已结算（${status.last.status === 'failed' ? '失败' : '成功'}），以会话记录为准。`)
    } finally {
      resolvingUncertainty.current = false
    }
  }, [])
  const publish = useCallback((next: DesktopReadState) => {
    stateRef.current = next
    setState(next)
  }, [])
  // Foreground reads (first load, explicit retry) clear the surface while they run; background
  // reads (polling, pre/post-action checks) keep the last projection so the session view is not
  // unmounted every couple of seconds. A failed read still publishes its result and withdraws the
  // previous operable context.
  const refresh = useCallback(async (mode: 'foreground' | 'background'): Promise<DesktopRead | null> => {
    const capturedEpoch = epoch.current
    const request = ++sequence.current
    if (mode === 'foreground') publish({ kind: 'loading' })
    let result: DesktopRead
    try {
      result = await readState()
    } catch {
      result = { kind: 'unavailable' }
    }
    if (!mounted.current || capturedEpoch !== epoch.current || request !== sequence.current) return null
    publish(result)
    if (result.kind === 'read' && result.session !== undefined
      && uncertainMatters.current.has(result.session.context.matterRef)) {
      void resolveUncertainty(result.session.context.matterRef)
    }
    return result
  }, [readState, publish, resolveUncertainty])

  useEffect(() => {
    mounted.current = true
    epoch.current += 1
    void refresh('foreground')
    return () => { mounted.current = false; epoch.current += 1; sequence.current += 1 }
  }, [refresh])

  // Inbox acceptance can precede turn/start, so idle bound sessions must also be observed.
  //
  // The unbound case is polled too, on a slower cadence and a bounded budget. Gating the whole
  // effect on `state.session !== undefined` made it self-locking: the mount-time read reports the
  // state that exists *before* a session is bound, the effect then returns without arming a
  // timer, and nothing else can ever publish a new state — `state.session` was the one thing that
  // could have changed the effect's own dependency. Measured on the packaged app 2026-10-23: the
  // host delivered the projection and `classifyDesktopState` parsed it, but the composer chip
  // stayed absent because the renderer still held its mount-time snapshot.
  //
  // The budget keeps a genuinely empty app (no matter, no workspace) from polling forever; it
  // resets the moment a session appears so a later unbind re-arms it.
  useEffect(() => {
    if (busy || state.kind === 'loading' || state.kind === 'blocked') return
    const bound = state.kind === 'read' && state.session !== undefined
    if (bound) {
      unboundReads.current = 0
    } else if (unboundReads.current >= UNBOUND_READ_BUDGET) {
      return
    }
    const timer = setTimeout(() => {
      if (!bound) unboundReads.current += 1
      void refresh('background')
    }, bound ? 2000 : UNBOUND_READ_INTERVAL_MS)
    return () => clearTimeout(timer)
  }, [state, busy, refresh])

  // ADR-0298: the live stream follows the executing window only — the subscription starts when
  // a read reports the turn executing and ends (aborted) the moment it reports idle, paused or a
  // different matter. Presentation only: the durable read still renders the final reply.
  const [streamingText, setStreamingText] = useState<string | null>(null)
  // Reasoning deltas accumulate per model block index so each 思考过程 block renders on its own.
  const [streamingReasoning, setStreamingReasoning] = useState<readonly SessionStreamReasoningBlock[]>([])
  const streamingAbort = useRef<AbortController | null>(null)
  const liveSession = state.kind === 'read' ? state.session : undefined
  const streamKey = liveSession !== undefined && liveSession.execution === 'executing'
    ? liveSession.context.matterRef
    : null
  useEffect(() => {
    if (streamKey === null) {
      streamingAbort.current?.abort()
      streamingAbort.current = null
      setStreamingText(null)
      setStreamingReasoning([])
      return
    }
    if (streamingAbort.current !== null) return
    const abort = new AbortController()
    streamingAbort.current = abort
    setStreamingText('')
    setStreamingReasoning([])
    void consumeSessionStream(abort.signal, (text) => {
      if (!mounted.current) return
      setStreamingText(previous => (previous ?? '') + text)
    }, (text, blockIndex) => {
      if (!mounted.current) return
      setStreamingReasoning(previous => {
        const position = previous.findIndex((block) => block.index === blockIndex)
        if (position < 0) return [...previous, { index: blockIndex, text }]
        return previous.map((block, at) => at === position ? { index: block.index, text: block.text + text } : block)
      })
    }).finally(() => {
      if (streamingAbort.current === abort) {
        streamingAbort.current = null
        // Presentation only: the live text clears and the next poll renders the durable fold.
        setStreamingText(null)
        setStreamingReasoning([])
      }
    })
    return () => {
      abort.abort()
      if (streamingAbort.current === abort) streamingAbort.current = null
    }
  }, [streamKey, refresh])

  const retry = () => {
    if (inFlight.current !== null || stateRef.current.kind === 'loading') return
    void refresh('foreground')
  }
  /** ADR-0300: artifact actions answer through their own routes; the caller pulls the fresh
   *  projection without clearing the surface. */
  const refreshNow = useCallback(() => { void refresh('background') }, [refresh])

  const actOnSession = async (kind: DesktopSessionAction['kind']): Promise<void> => {
    if (inFlight.current !== null || (kind === 'send' && draftRef.current.text.trim() === '')) return
    const read = stateRef.current
    const current = read.kind === 'read' ? read.session : undefined
    if (current === undefined) {
      if (read.kind === 'blocked') {
        setNotice(read.code.startsWith('identity')
          ? '发送尚未接通：尚未登录或登录状态未就绪，打开「账号与设置」完成登录后重新发送，草稿已保留。'
          : '发送尚未接通：状态读取被拒绝，本次未发送，草稿已保留。可在「帮助与诊断」查看原因。')
      } else if (read.kind === 'read' && read.activeContext?.state === 'active') {
        setNotice('发送尚未接通：当前没有可用会话上下文（会话投影不可读或格式不合法），本次未发送，草稿已保留。')
      } else {
        setNotice('发送尚未接通：当前没有活动事项。先接入工作区并创建事项，本次未发送，草稿已保留。')
      }
      return
    }
    if (uncertainMatters.current.has(current.context.matterRef)) {
      setNotice('结果未知：仅可重新读取核对，不能重复发送；草稿已保留。')
      return
    }
    if (!current.canSubmit) {
      // The named gate reason, never one flat sentence: the user must be able to tell what to fix.
      setNotice(SUBMIT_GATE_SENTENCE[current.submitBlocked ?? 'matter-not-ready'])
      return
    }
    const operation = Symbol(kind)
    inFlight.current = operation
    setBusy(true)
    const startedEpoch = epoch.current
    const submitted = draftRef.current
    try {
      // The pre-submit freshness check must not race the 2s poll for the shared sequence guard: a
      // poll whose read started later would discard this read (null) and turn a valid context into
      // a false "context changed" refusal. Polling is suspended by busy, so read directly, guard
      // only on epoch/mount, and publish the fresh projection (including a withdrawn context) —
      // any read that completes later is at least as fresh, so last writer wins is safe here.
      let freshRead: DesktopRead
      try {
        freshRead = await readState()
      } catch {
        freshRead = { kind: 'unavailable' }
      }
      if (!mounted.current || startedEpoch !== epoch.current) return
      publish(freshRead)
      const fresh = freshRead?.kind === 'read' ? freshRead.session : undefined
      if (fresh === undefined || !sameContext(current.context, fresh.context)) {
        setNotice('上下文已失效或发生变化，本次未提交，草稿已保留。')
        return
      }
      // The context still matches, so a fresh gate refusal has its own named cause — reporting it
      // as a changed context would send the user to inspect a context that did not move.
      if (!fresh.canSubmit) {
        setNotice(SUBMIT_GATE_SENTENCE[fresh.submitBlocked ?? 'matter-not-ready'])
        return
      }
      const action: DesktopSessionAction = kind === 'send' ? { kind, text: submitted.text } : { kind }
      let outcome = await submitDesktopSession(fresh, action)
      // On a cold root, the first send right after kickoff can arrive before the background
      // runtime-inventory scan settles (`runtime-inventory-pending`). Wait briefly and retry
      // while the context has not moved, so the user's first message is not dropped into a refusal.
      for (let retryAttempt = 0; outcome.kind === 'refused' && outcome.code === 'runtime-inventory-pending' && retryAttempt < 6; retryAttempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 1500))
        if (!mounted.current || startedEpoch !== epoch.current) return
        const latest = stateRef.current.kind === 'read' ? stateRef.current.session : undefined
        if (latest !== undefined && !sameContext(current.context, latest.context)) return
        outcome = await submitDesktopSession(fresh, action)
      }
      if (outcome.kind === 'unknown') uncertainMatters.current.add(current.context.matterRef)
      if (!mounted.current || startedEpoch !== epoch.current) return
      const latest = stateRef.current.kind === 'read' ? stateRef.current.session : undefined
      if (latest === undefined || !sameContext(current.context, latest.context)) return
      if (outcome.kind === 'unknown') {
        setUncertaintyRevision(value => value + 1)
        setNotice('结果未知：不能确认是否已受理，禁止重发；草稿已保留。')
      } else if (outcome.kind === 'refused') {
        setNotice(describeControlRefusal(outcome.code) ?? explainRefusal('本次操作未受理', outcome.code, '草稿已保留。'))
      } else if (outcome.kind === 'accepted' || outcome.kind === 'deferred') {
        if (draftRef.current.revision === submitted.revision) changeDraft('')
        setNotice(outcome.kind === 'accepted' ? '已进入收件箱，执行进度以会话记录为准。' : '已保留到待继续队列，尚未派发。')
      } else {
        setNotice(outcome.interrupted ? '恢复过程中再次暂停，以最新会话状态为准。' : '已收到操作回执，正在核对最新会话状态。')
      }
      await refresh('background')
    } finally {
      if (inFlight.current === operation) {
        inFlight.current = null
        if (mounted.current) setBusy(false)
      }
    }
  }

  const session = state.kind === 'read' ? state.session : undefined
  // uncertainMatters is a ref, so re-rendering on it needs a state bump (setUncertaintyRevision);
  // the bump itself carries no value.
  const uncertain = session === undefined
    ? uncertainMatters.current.size > 0 : uncertainMatters.current.has(session.context.matterRef)
  // Logout withdraws immediately: supersede every in-flight read or submission (epoch and
  // sequence bumps) and re-pull even while the surface is loading — the retry guard above must
  // not swallow the withdrawal.
  const withdraw = () => {
    epoch.current += 1
    sequence.current += 1
    void refresh('foreground')
  }
  return { state, session, draft, changeDraft, notice, setNotice, busy, uncertain,
    streamingText, streamingReasoning, refreshNow, retry, withdraw, actOnSession }
}
