import { useRef, useState, type ReactNode } from 'react'
import type { DesktopSideChats, DesktopTerminal } from './session.js'
import type {
  DesktopAnchorLocateOutcome,
  DesktopAnchorOutcome,
  DesktopRunDetail,
  DesktopRunOutcome,
  DesktopSelectedRef,
  DesktopSelectionOutcome,
} from './session-family.js'
import type { DesktopTerminalRead } from './terminal.js'
import {
  createDesktopSideChat,
  readDesktopSideChat,
  returnDesktopSideChat,
  sendDesktopSideChat,
  type DesktopSideChatMessage,
} from './side-chats.js'

/** ADR-0314 (M03): the read-only terminal roster and bounded output pages (the Ticket 043 route).
 *  Opening/closing the output never touches the run, and nothing here writes. */
export function TerminalSection({ terminal, onRead }: {
  readonly terminal: DesktopTerminal
  readonly onRead?: (terminalId: string, range?: { readonly offset?: number; readonly lines?: number }) => Promise<DesktopTerminalRead>
}): ReactNode {
  const [openedId, setOpenedId] = useState<string | null>(null)
  // Review fix: the page carries the terminal it belongs to — a late response for terminal A can
  // never render under terminal B's open state.
  const [page, setPage] = useState<{ readonly terminalId: string, readonly read: DesktopTerminalRead } | null>(null)
  // P1-T22: every hook runs on every render. Moving this ref below the early return changed the
  // hook count when the terminal projection switched between read and no-session/unavailable.
  // Request-sequence token (review fix): a late response for a previous terminal is dropped —
  // it neither renders under another row nor overwrites the current row's page.
  const requestSeq = useRef(0)
  if (terminal.state !== 'read') {
    return <section className="terminal-section" aria-label="集成终端">
      <details className="session-drawer">
        <summary><strong>集成终端（只读运行观察）</strong></summary>
        <div className="session-drawer-body">
          <p className="control-note" role="status">{terminal.state === 'no-session'
            ? '还没有会话：没有终端可读。'
            : `终端不可用（${terminal.reason ?? 'terminal-unavailable'}）。`}</p>
        </div>
      </details>
    </section>
  }
  const toggle = (terminalId: string) => {
    if (openedId === terminalId) { requestSeq.current += 1; setOpenedId(null); setPage(null); return }
    if (onRead === undefined) return
    const seq = ++requestSeq.current
    setOpenedId(terminalId)
    setPage(null)
    void onRead(terminalId).then((result) => { if (requestSeq.current === seq) setPage({ terminalId, read: result }) })
  }
  const showPage = page !== null && openedId !== null && page.terminalId === openedId
  return <section className="terminal-section" aria-label="集成终端">
    <details className="session-drawer" open={terminal.terminals.length > 0}>
      <summary><strong>集成终端（只读运行观察：打开/关闭不影响执行；输出不进对话历史、不作产物）</strong></summary>
      <div className="session-drawer-body">
        {terminal.terminals.length === 0
          ? <p className="control-note" role="status">当前没有被观察到的终端。</p>
          : <ul>{terminal.terminals.map((session) => <li key={session.terminalId}>
            <span className="control-item-text">{session.name ?? session.terminalId} · {session.type}</span>
            <span className="control-item-badge">{session.status.kind === 'exited'
              ? `已退出${session.status.exitCode === null ? '' : `（exitCode ${session.status.exitCode}）`}${session.status.signal === null ? '' : `（${session.status.signal}）`}`
              : '运行中'}</span>
            {onRead !== undefined
              ? <button type="button" className="text-button" aria-label={`${openedId === session.terminalId ? '关闭输出' : '打开输出'} ${session.name ?? session.terminalId}`}
                onClick={() => toggle(session.terminalId)}>{openedId === session.terminalId ? '关闭输出' : '打开输出（只读）'}</button>
              : null}
          </li>)}</ul>}
        {showPage && page !== null
          ? page.read.state === 'read'
            ? <>
              <pre className="terminal-output">{page.read.text}</pre>
              <p className="control-note" role="status">只读运行观察（第 {page.read.lineBegin}–{page.read.lineEnd} 行 / 共 {page.read.totalLines} 行）{page.read.truncated ? '——本页有截断标注' : ''}</p>
              {page.read.truncated && onRead !== undefined
                ? <button type="button" className="text-button" aria-label="读取下一段终端输出"
                  onClick={() => {
                    const seq = ++requestSeq.current
                    const tid = page.terminalId
                    const nextOffset = page.read.state === 'read' ? page.read.lineEnd : 0
                    void onRead(tid, { offset: nextOffset, lines: 200 }).then((result) => {
                      if (requestSeq.current === seq) setPage({ terminalId: tid, read: result })
                    })
                  }}>读取下一段输出</button>
                : null}
            </>
            : <p className="control-note" role="status">输出未受理（{page.read.code}）。</p>
          : null}
      </div>
    </details>
  </section>
}

/** ADR-0316 / ADR-0428 (R16/P15): the side-chat roster and its four admitted actions (create,
 *  send, read, return). Every action posts to `/.sage/side-chats` through `admitSessionCorePrecheck`
 *  and renders the service receipt verbatim. */
export function SideChatsSection({
  sideChats,
  matterRef,
  onChanged,
}: {
  readonly sideChats: DesktopSideChats
  readonly matterRef?: string
  readonly onChanged?: () => void
}): ReactNode {
  const [note, setNote] = useState('')
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<Readonly<Record<string, string>>>({})
  const [viewed, setViewed] = useState<{
    readonly sideChatId: string
    readonly execution: 'idle' | 'executing' | 'not-read'
    readonly messages: readonly DesktopSideChatMessage[]
  } | null>(null)

  if (sideChats.state !== 'read') {
    return <section className="side-chats-section" aria-label="侧聊">
      <details className="session-drawer">
        <summary><strong>侧聊</strong></summary>
        <div className="session-drawer-body">
          <p className="control-note" role="status">侧聊读取不可用（{sideChats.code ?? 'side-chats-unavailable'}）——不据此断言无侧聊。</p>
        </div>
      </details>
    </section>
  }

  const runCreate = async () => {
    if (busyKey !== null) return
    if (matterRef === undefined || matterRef.trim() === '') {
      setNote('当前事项尚未激活，无法新建侧聊。')
      return
    }
    setBusyKey('create')
    try {
      const outcome = await createDesktopSideChat(matterRef)
      if (outcome.kind === 'created') {
        setNote(`已新建侧聊 ${outcome.item.sideChatId}（派生自 ${outcome.item.sessionId}）。`)
        onChanged?.()
      } else if (outcome.kind === 'unknown') {
        setNote('新建侧聊未完成（网络或超时）——请刷新核对。')
      } else {
        setNote(`新建侧聊被拒绝（${outcome.code}）。`)
      }
    } finally {
      setBusyKey(null)
    }
  }

  const runSend = async (sideChatId: string) => {
    if (busyKey !== null) return
    const text = (drafts[sideChatId] ?? '').trim()
    if (text === '') {
      setNote(`请先输入要发送到侧聊 ${sideChatId} 的内容。`)
      return
    }
    setBusyKey(`send:${sideChatId}`)
    try {
      const outcome = await sendDesktopSideChat(sideChatId, text)
      if (outcome.kind === 'accepted') {
        setDrafts((prev) => ({ ...prev, [sideChatId]: '' }))
        setNote(`已发送到侧聊 ${sideChatId}（回执 ${outcome.requestId}）。`)
        if (viewed?.sideChatId === sideChatId) {
          void readDesktopSideChat(sideChatId).then((r) => {
            if (r.kind === 'read') setViewed({ sideChatId, execution: r.execution, messages: r.messages })
          })
        }
        onChanged?.()
      } else if (outcome.kind === 'unknown') {
        setNote(`发送到侧聊 ${sideChatId} 结果未知（网络或超时）——请先单独回看核对，勿直接重发。`)
      } else {
        setNote(`发送到侧聊 ${sideChatId} 被拒绝（${outcome.code}）。`)
      }
    } finally {
      setBusyKey(null)
    }
  }

  const runRead = async (sideChatId: string) => {
    if (busyKey !== null) return
    setBusyKey(`read:${sideChatId}`)
    try {
      const outcome = await readDesktopSideChat(sideChatId)
      if (outcome.kind === 'read') {
        setViewed({ sideChatId, execution: outcome.execution, messages: outcome.messages })
        setNote(`已读取侧聊 ${sideChatId}（共 ${String(outcome.messages.length)} 条消息）。`)
      } else if (outcome.kind === 'unknown') {
        setNote(`回看侧聊 ${sideChatId} 未完成（网络或超时）。`)
      } else {
        setNote(`回看侧聊 ${sideChatId} 被拒绝（${outcome.code}）。`)
      }
    } finally {
      setBusyKey(null)
    }
  }

  const runReturn = async (sideChatId: string) => {
    if (busyKey !== null) return
    const lastViewedAssistant = viewed?.sideChatId === sideChatId
      ? [...viewed.messages].reverse().find((m) => m.role === 'assistant')?.text ?? ''
      : ''
    const text = ((drafts[sideChatId] ?? '').trim() || lastViewedAssistant.trim())
    if (text === '') {
      setNote(`请先在侧聊 ${sideChatId} 输入框填写要带回主对话的结论，或先点击「单独回看」读取侧聊回复。`)
      return
    }
    setBusyKey(`return:${sideChatId}`)
    try {
      const outcome = await returnDesktopSideChat(sideChatId, text)
      if (outcome.kind === 'accepted') {
        setDrafts((prev) => ({ ...prev, [sideChatId]: '' }))
        setNote(`已从侧聊 ${sideChatId} 带回主对话（主会话回执 ${outcome.mainRequestId}）。`)
        onChanged?.()
      } else if (outcome.kind === 'unknown') {
        setNote(`带回主对话结果未确认（${outcome.code}）——主对话可能已收到，请核对主会话消息，切勿直接重发。`)
      } else {
        setNote(`带回主对话被拒绝（${outcome.code}）。`)
      }
    } finally {
      setBusyKey(null)
    }
  }

  return <section className="side-chats-section" aria-label="侧聊">
    <details className="session-drawer" open={sideChats.items.length > 0}>
      <summary><strong>侧聊（{sideChats.items.length}）</strong></summary>
      <div className="session-drawer-body">
        {sideChats.items.length === 0
          ? <p className="control-note" role="status">当前没有侧聊。</p>
          : <ul>{sideChats.items.map((chat) => <li key={chat.sideChatId}>
            <span className="control-item-text">{chat.sideChatId}</span>
            <span className="control-item-badge">{chat.execution === 'executing' ? '执行中' : chat.execution === 'idle' ? '空闲' : '状态未读'}</span>
            <span className="tool-result-note">派生自 {chat.sessionId}{chat.atSeq === null ? '（整段前缀）' : `（锚点 ${String(chat.atSeq)}）`}</span>
            <input
              type="text"
              aria-label={`侧聊输入 ${chat.sideChatId}`}
              placeholder="输入发送到侧聊或带回主对话的内容…"
              value={drafts[chat.sideChatId] ?? ''}
              onChange={(event) => {
                const value = event.target.value
                setDrafts((prev) => ({ ...prev, [chat.sideChatId]: value }))
              }}
            />
            <button type="button" className="text-button" aria-label={`发送到侧聊 ${chat.sideChatId}`} disabled={busyKey !== null} onClick={() => { void runSend(chat.sideChatId) }}>发送到侧聊</button>
            <button type="button" className="text-button" aria-label={`带回主对话 ${chat.sideChatId}`} disabled={busyKey !== null} onClick={() => { void runReturn(chat.sideChatId) }}>带回主对话</button>
            <button type="button" className="text-button" aria-label={`单独回看 ${chat.sideChatId}`} disabled={busyKey !== null} onClick={() => { void runRead(chat.sideChatId) }}>单独回看</button>
          </li>)}</ul>}
        {viewed !== null
          ? <div className="side-chat-transcript" aria-label={`侧聊回看 ${viewed.sideChatId}`}>
            <strong>侧聊 {viewed.sideChatId} 消息记录（{viewed.messages.length}）</strong>
            {viewed.messages.length === 0
              ? <p className="control-note">该侧聊尚无消息。</p>
              : <ul>{viewed.messages.map((msg, idx) => <li key={idx}><strong>{msg.role === 'user' ? '你' : 'Sage'}：</strong>{msg.text}</li>)}</ul>}
          </div>
          : null}
        <button type="button" className="text-button" aria-label="新建侧聊" disabled={busyKey !== null} onClick={() => { void runCreate() }}>新建侧聊（派生主对话）</button>
        {note !== '' ? <p className="control-note" role="status">{note}</p> : null}
      </div>
    </details>
  </section>
}

/**
 * The cold-archive rail: cold runs, message anchors and the per-request input selections.
 *
 * Everything here is a read the user explicitly asks for. Nothing is fetched on mount, because
 * a background read would make an unasked question look answered. Each action keeps its own
 * busy key so one slow read cannot disable another, and every non-`read` answer keeps the
 * service's code on screen — `runs: []` is only "no runs" under `kind: 'read'`.
 */
export function SessionArchiveSection({
  runs, anchors, selected, onReadRuns, onMoreRuns, onReadDetail, onReadAnchors, onLocate, onSelect, onClear,
}: {
  readonly runs: DesktopRunOutcome | null
  readonly anchors: DesktopAnchorOutcome | null
  readonly selected: readonly DesktopSelectedRef[]
  readonly onReadRuns?: () => Promise<DesktopRunOutcome>
  readonly onMoreRuns?: (beforeSeq: number) => Promise<DesktopRunOutcome>
  readonly onReadDetail?: (runSeq: number) => Promise<DesktopRunDetail>
  readonly onReadAnchors?: () => Promise<DesktopAnchorOutcome>
  readonly onLocate?: (runSeq: number) => Promise<DesktopAnchorLocateOutcome>
  readonly onSelect?: (kind: 'skill' | 'plugin', ref: string) => Promise<DesktopSelectionOutcome>
  readonly onClear?: (kind: 'skill' | 'plugin', ref?: string) => Promise<DesktopSelectionOutcome>
}): ReactNode {
  const [busy, setBusy] = useState<string | null>(null)
  const [detail, setDetail] = useState<DesktopRunDetail | null>(null)
  const [located, setLocated] = useState<DesktopAnchorLocateOutcome | null>(null)
  const [note, setNote] = useState('')
  // The reads live here rather than in the page: a history/anchor answer is this section's own
  // fact, and hoisting it would make the page re-render every other pane on each keystroke of
  // a pagination cursor.
  const [runState, setRunState] = useState<DesktopRunOutcome | null>(runs)
  const [anchorState, setAnchorState] = useState<DesktopAnchorOutcome | null>(anchors)

  const guarded = async (key: string, run: () => Promise<void>) => {
    if (busy !== null) return
    setBusy(key)
    setNote('')
    try {
      await run()
    } finally {
      setBusy(null)
    }
  }

  const readRuns = () => guarded('runs', async () => {
    if (onReadRuns === undefined) return
    const outcome = await onReadRuns()
    setRunState(outcome)
    if (outcome.kind === 'unknown') setNote('历史运行读取未完成（网络或超时）——这不表示没有历史。')
  })

  const moreRuns = (beforeSeq: number) => guarded('more', async () => {
    if (onMoreRuns === undefined) return
    const outcome = await onMoreRuns(beforeSeq)
    // A stale cursor is a determinate answer about the page, not a permanent failure: the
    // recovery is to re-read from the top, which the button below offers.
    if (outcome.kind === 'refused' && outcome.code === 'history-cursor-stale') {
      setNote('这个游标已过期（会话在翻页期间前进过）——请重新从头读取。')
      return
    }
    if (outcome.kind === 'unknown') setNote('继续读取未完成（网络或超时）。')
    // Append the older page; the cursor and hasMore come from the newest answer.
    if (outcome.kind === 'read' && runState !== null && runState.kind === 'read') {
      setRunState({ ...outcome, runs: [...runState.runs, ...outcome.runs] })
    } else {
      setRunState(outcome)
    }
  })

  const readDetail = (runSeq: number) => guarded(`detail:${String(runSeq)}`, async () => {
    if (onReadDetail === undefined) return
    setDetail(await onReadDetail(runSeq))
  })

  const readAnchors = () => guarded('anchors', async () => {
    if (onReadAnchors === undefined) return
    const outcome = await onReadAnchors()
    setAnchorState(outcome)
    if (outcome.kind === 'unknown') setNote('锚点读取未完成（网络或超时）。')
  })

  const locate = (runSeq: number) => guarded(`locate:${String(runSeq)}`, async () => {
    if (onLocate === undefined) return
    setLocated(await onLocate(runSeq))
  })

  const toggleSelection = (kind: 'skill' | 'plugin', ref: string) => guarded(`sel:${ref}`, async () => {
    const already = selected.some((entry) => entry.kind === kind && entry.ref === ref)
    const outcome = already
      ? await onClear?.(kind, ref)
      : await onSelect?.(kind, ref)
    if (outcome === undefined) return
    if (outcome.kind === 'unknown') setNote('选择未确认（网络或超时）——以服务快照为准。')
    else if (outcome.kind === 'refused') setNote(`选择被拒绝（${outcome.code}）。`)
  })

  const archiveOpen = runState !== null || anchorState !== null || selected.length > 0 || detail !== null
  return <section className="session-archive-section" aria-label="会话档案">
    <details className="session-drawer" open={archiveOpen}>
      <summary><strong>会话档案</strong></summary>
      <div className="session-drawer-body">
        <div className="archive-group">
          <div className="archive-head">
            <span>历史运行</span>
            <button type="button" className="text-button" aria-label="读取历史运行"
              disabled={busy !== null || onReadRuns === undefined} onClick={() => { void readRuns() }}>
              {busy === 'runs' ? '读取中…' : '读取历史运行'}
            </button>
          </div>
          {runs === null
            ? <p className="control-note">尚未读取——历史需要显式读取，不在此处断言有没有。</p>
            : runs.kind === 'read'
              ? (runs.runs.length === 0
                ? <p className="control-note" role="status">没有历史运行。</p>
                : <>
                  <ul className="archive-runs">{runs.runs.map((run) => <li key={run.runSeq}>
                    <span className="control-item-text">运行 @{String(run.runSeq)}</span>
                    <span className="control-item-badge">{run.provider !== null && run.model !== null ? `${run.provider}/${run.model}` : '未记录请求头模型'}</span>
                    <span className="tool-result-note">{run.endReason ?? (run.endSeq === null ? '进行中' : '已结束')} · {String(run.messages)} 条</span>
                    <button type="button" className="text-button" aria-label={`展开详情 运行 @${String(run.runSeq)}`}
                      disabled={busy !== null || onReadDetail === undefined}
                      onClick={() => { void readDetail(run.runSeq) }}>展开详情</button>
                  </li>)}</ul>
                  {runs.hasMore
                    ? <button type="button" className="text-button" aria-label="加载更早运行"
                      disabled={busy !== null || runs.nextBeforeSeq === null || onMoreRuns === undefined}
                      onClick={() => { if (runs.nextBeforeSeq !== null) void moreRuns(runs.nextBeforeSeq) }}>加载更早运行</button>
                    : null}
                </>)
              : runs.kind === 'no-session'
                ? <p className="control-note" role="status">当前事项还没有会话。</p>
                : runs.kind === 'unknown'
                  ? <p className="control-note" role="status">读取未完成——历史未核验。</p>
                  : <p className="control-note" role="status">历史读取被拒绝（{runs.code}）——不据此断言没有历史。</p>}
        </div>

        {detail !== null
          ? <div className="archive-group">
            <div className="archive-head"><span>运行详情</span></div>
            <RunDetailBody detail={detail} />
          </div>
          : null}

        <div className="archive-group">
          <div className="archive-head">
            <span>消息锚点</span>
            <button type="button" className="text-button" aria-label="读取锚点"
              disabled={busy !== null || onReadAnchors === undefined} onClick={() => { void readAnchors() }}>
              {busy === 'anchors' ? '读取中…' : '读取锚点'}
            </button>
          </div>
          {anchors === null
            ? <p className="control-note">尚未读取。</p>
            : anchors.kind === 'read'
              ? (anchors.anchors.length === 0
                ? <p className="control-note" role="status">没有锚点。</p>
                : <ul className="archive-anchors">{anchors.anchors.map((anchor) => <li key={anchor.runSeq}>
                  <span className="control-item-text">运行 @{String(anchor.runSeq)}{anchor.turn === null ? '' : `·第 ${String(anchor.turn)} 轮`}</span>
                  {anchor.promptPreview !== null ? <span className="tool-result-note">{anchor.promptPreview}</span> : null}
                  <button type="button" className="text-button" aria-label={`定位 运行 @${String(anchor.runSeq)}`}
                    disabled={busy !== null || onLocate === undefined}
                    onClick={() => { void locate(anchor.runSeq) }}>定位到此轮消息</button>
                </li>)}</ul>)
              : anchors.kind === 'no-session'
                ? <p className="control-note" role="status">当前事项还没有会话。</p>
                : anchors.kind === 'unknown'
                  ? <p className="control-note" role="status">读取未完成——锚点未核验。</p>
                  : <p className="control-note" role="status">锚点不可用（{'code' in anchors ? anchors.code : 'unknown'}）——不据此断言没有锚点。</p>}
          {located !== null
            ? <p className="control-note" role="status">{located.kind === 'located'
              ? `已定位到运行 @${String(located.runSeq)}${located.turn === null ? '' : `·第 ${String(located.turn)} 轮`}${located.promptPreview === null ? '' : `：${located.promptPreview}`}`
              : located.kind === 'missing' ? `该运行读不到（${located.code}）——列表保持原样。`
                : located.kind === 'no-session' ? '当前事项还没有会话。'
                  : located.kind === 'unknown' ? '定位未完成（网络或超时）。'
                    : `定位被拒绝（${located.code}）。`}</p>
            : null}
        </div>

        <div className="archive-group">
          <div className="archive-head"><span>本次请求的技能与插件</span></div>
          <p className="control-note">选择只是随下一次发送携带的引用，不是启用，也不代表能力可用。</p>
          {selected.length === 0
            ? <p className="control-note" role="status">当前没有已选引用。</p>
            : <ul className="archive-selected">{selected.map((entry) => <li key={`${entry.kind}:${entry.ref}`}>
              <span className="control-item-text">{entry.kind === 'skill' ? '技能' : '插件'} · {entry.ref}</span>
              <button type="button" className="text-button" aria-label={`清除引用 ${entry.ref}`}
                disabled={busy !== null || onClear === undefined}
                onClick={() => { void toggleSelection(entry.kind, entry.ref) }}>清除</button>
            </li>)}</ul>}
        </div>

        {note !== '' ? <p className="control-note" role="status">{note}</p> : null}
      </div>
    </details>
  </section>
}

function RunDetailBody({ detail }: { readonly detail: DesktopRunDetail }): ReactNode {
  if (detail.kind === 'read') {
    return <>
      <p className="tool-result-note">运行 @{String(detail.runSeq)} · {detail.provider !== null && detail.model !== null ? `${detail.provider}/${detail.model}` : '未记录请求头模型'}
        {detail.retries === null ? '' : ` · 重试 ${String(detail.retries)} 次`}</p>
      {detail.errorCode !== null
        ? <p className="control-note" role="status">本轮失败（{detail.errorCode}）{detail.errorMessage === null ? '' : `：${detail.errorMessage}`}</p>
        : null}
      {detail.userTexts.length === 0
        ? <p className="control-note" role="status">该运行没有记录用户输入。</p>
        : <ol className="archive-user-texts">{detail.userTexts.map((text, index) => <li key={index}>{text}</li>)}</ol>}
      {detail.outputPreview !== null
        ? <pre className="archive-output">{detail.outputPreview}{detail.outputTruncated ? '\n…（已截断）' : ''}</pre>
        : null}
      {detail.clarifications.length === 0 ? null : <ul className="archive-clarifications">
        {detail.clarifications.map((item, index) => <li key={index}>
          <span className="control-item-text">{item.question}</span>
          <span className="tool-result-note">{item.answered ? `已回答：${item.selected.join('、') || item.custom || '（空）'}` : '未回答'}</span>
        </li>)}
      </ul>}
    </>
  }
  if (detail.kind === 'missing') return <p className="control-note" role="status">该运行读不到（{detail.code}）。</p>
  if (detail.kind === 'no-session') return <p className="control-note" role="status">当前事项还没有会话。</p>
  if (detail.kind === 'unknown') return <p className="control-note" role="status">读取未完成——详情未核验。</p>
  return <p className="control-note" role="status">详情读取被拒绝（{detail.code}）。</p>
}

