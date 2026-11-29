/**
 * F02c (Long-session upward pagination): Inline earlier-runs history loader at the top of
 * `.message-scroll`. Consumes `POST /.sage/session/history` (`readDesktopRuns` + `readDesktopRunDetail`)
 * when a session reaches the 12-turn active window (`MAX_STREAM_TURNS`), preserving the user's
 * scroll position (`scrollTop += newScrollHeight - prevScrollHeight`) on prepend.
 */
import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { MarkdownText } from '../../markdown.js'
import { explainRefusal } from '../ui/reason-copy.js'
import { readDesktopRunDetail, readDesktopRuns } from './session-family.js'

interface PrependedHistoricalRun {
  readonly runSeq: number
  readonly userTexts: readonly string[]
  readonly outputPreview: string | null
}

export function SessionHistoryBanner({
  turnsCount,
  scrollerRef,
  forceShow = false,
}: {
  readonly turnsCount: number
  readonly scrollerRef?: RefObject<HTMLDivElement | null> | undefined
  readonly forceShow?: boolean | undefined
}): ReactNode {
  const [prepended, setPrepended] = useState<readonly PrependedHistoricalRun[]>([])
  const [cursor, setCursor] = useState<number | undefined>(undefined)
  const [exhausted, setExhausted] = useState(false)
  const [loading, setLoading] = useState(false)
  const [note, setNote] = useState('')
  const prevHeightRef = useRef<number | null>(null)

  useLayoutEffect(() => {
    const prevHeight = prevHeightRef.current
    const el = scrollerRef?.current
    if (prevHeight !== null && el !== null && el !== undefined) {
      const delta = el.scrollHeight - prevHeight
      if (delta > 0) el.scrollTop += delta
    }
    prevHeightRef.current = null
  }, [prepended, scrollerRef])

  if (!forceShow && turnsCount < 12 && prepended.length === 0) return null

  const loadEarlier = async () => {
    if (loading || exhausted) return
    setLoading(true)
    setNote('')
    const runsOut = await readDesktopRuns(cursor)
    if (runsOut.kind !== 'read') {
      setLoading(false)
      setNote(runsOut.kind === 'refused'
        ? explainRefusal('加载更早对话未完成', runsOut.code)
        : '暂时无法读取更早的对话记录。')
      return
    }
    const existingSeqs = new Set(prepended.map((p) => p.runSeq))
    const candidateRuns = runsOut.runs.filter((r) => !existingSeqs.has(r.runSeq)).slice(0, 4)
    if (candidateRuns.length === 0) {
      setExhausted(true)
      setLoading(false)
      setNote('已到达最早对话起点。')
      return
    }
    const details: PrependedHistoricalRun[] = []
    for (const r of candidateRuns) {
      const detail = await readDesktopRunDetail(r.runSeq)
      if (detail.kind === 'read') {
        details.push({
          runSeq: detail.runSeq,
          userTexts: detail.userTexts,
          outputPreview: detail.outputPreview,
        })
      }
    }
    prevHeightRef.current = scrollerRef?.current?.scrollHeight ?? null
    // Sort ascending by runSeq so oldest appears at top
    const combined = [...details, ...prepended].sort((a, b) => a.runSeq - b.runSeq)
    setPrepended(combined)
    setCursor(runsOut.nextBeforeSeq ?? undefined)
    if (!runsOut.hasMore) setExhausted(true)
    setLoading(false)
  }

  return (
    <div className="session-history-banner" aria-label="更早对话历史">
      {!exhausted ? (
        <button
          type="button"
          className="text-button"
          disabled={loading}
          aria-label="加载更早对话记录"
          onClick={() => { void loadEarlier() }}>
          {loading ? '正在加载更早对话…' : '↑ 加载更早对话记录'}
        </button>
      ) : null}
      {note !== '' ? <p className="control-note" role="status">{note}</p> : null}
      {prepended.map((run) => (
        <div key={`hist:${String(run.runSeq)}`} className="turn-stream historical-turn" data-historical-run={run.runSeq}>
          {run.userTexts.map((txt, idx) => (
            <div key={`hu:${String(run.runSeq)}:${String(idx)}`} className="user-message">
              <span>{txt}</span>
            </div>
          ))}
          {run.outputPreview !== null && run.outputPreview !== '' ? (
            <div className="assistant-message">
              <div className="assistant-heading">
                <strong>Sage</strong>
                <small className="page-note">{` · 历史第 ${String(run.runSeq)} 轮`}</small>
              </div>
              <div className="reply-body">
                <MarkdownText text={run.outputPreview} />
              </div>
            </div>
          ) : null}
        </div>
      ))}
    </div>
  )
}
