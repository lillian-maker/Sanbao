import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { DesktopArtifacts } from './client.js'
import { Icon } from './icons.js'
import type { DesktopObserveOutcome } from './run-log.js'
import type { DesktopTurnProcess } from './session.js'
import { readGeneralToggle } from './settings-view.js'

function formatDuration(ms: number): string {
  if (ms < 1000) return '<1s'
  if (ms < 60_000) return `${Math.round(ms / 1000)}s`
  const minutes = Math.floor(ms / 60_000)
  const seconds = Math.round((ms % 60_000) / 1000)
  return `${minutes}m${seconds}s`
}


// ADR-0314 (M03): the network tools' display names — the map applies only to names that
// actually arrive from the base log; no item is ever synthesized from these keys.
const TOOL_VERB: Record<string, string> = {
  write: '写入', edit: '编辑', apply_patch: '编辑',
  WebFetch: '打开网页', WebSearch: '搜索网页', web_fetch: '打开网页', web_search: '搜索网页',
}

/** ADR-0301: the live file activity row — elapsed counts from the moment Sage observed the run. */
export function LiveProcessRow({ item }: { readonly item: DesktopTurnProcess['fileWrites'][number] }): ReactNode {
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setElapsed((value) => value + 1), 1000)
    return () => clearInterval(timer)
  }, [])
  return <div className="process-live" role="status">
    正在{TOOL_VERB[item.name] ?? item.name} {item.file ?? '文件'}… · {elapsed}s
  </div>
}

/** ADR-0302: one bounded hunk rendered as removed/added lines (red/green, monospace). */
function DiffHunk({ hunk, index }: {
  readonly hunk: DesktopTurnProcess['fileWrites'][number]['hunks'][number]
  readonly index: number
}): ReactNode {
  return <div className="diff-hunk" key={index}>
    {hunk.old !== null
      ? <pre className="diff-old">{hunk.old.split('\n').map((line, lineIndex) => <div key={lineIndex}>{`- ${line}`}</div>)}</pre>
      : null}
    {hunk.new !== null
      ? <pre className="diff-new">{hunk.new.split('\n').map((line, lineIndex) => <div key={lineIndex}>{`+ ${line}`}</div>)}</pre>
      : null}
  </div>
}

/** ADR-0301: the settled or running turn's process card — outcome, duration, iterations and the file list.
 *  ADR-0302 adds the round's change summary and the review surface (审阅 opens the same list). */
export function TurnProcessFooter({ lastTurnEnd, turnProcess }: {
  readonly lastTurnEnd: string | null
  readonly turnProcess: DesktopTurnProcess
}): ReactNode {
  const [open, setOpen] = useState(() => readGeneralToggle('默认展开工具调用', false) || !readGeneralToggle('折叠回复过程', true))
  const label = lastTurnEnd === null ? '正在执行'
    : lastTurnEnd === 'completed' ? '已完成'
    : lastTurnEnd === 'error' ? '回合失败'
      : lastTurnEnd === 'aborted' ? '已停止'
        : lastTurnEnd === 'blocked' ? '被阻断结束'
          : '本轮已结束'
  const meta: string[] = []
  if (turnProcess.durationMs !== null && lastTurnEnd !== null && lastTurnEnd !== 'error' && lastTurnEnd !== 'aborted') {
    meta.push(`耗时 ${formatDuration(turnProcess.durationMs)}`)
  }
  if (turnProcess.iterations !== null) meta.push(`${turnProcess.iterations} 步`)
  if (turnProcess.retries !== null && turnProcess.retries > 0) meta.push(`重试 ${String(turnProcess.retries)}`)
  if (readGeneralToggle('显示工具调用次数', false)) meta.push(`工具调用 ${String(turnProcess.fileWrites.length)} 次`)
  const changed = turnProcess.fileWrites.filter((item) => item.added !== null || item.removed !== null)
  const fileCount = new Set(turnProcess.fileWrites.map((item) => item.file).filter((file): file is string => file !== null)).size
  const addedTotal = changed.reduce((sum, item) => sum + (item.added ?? 0), 0)
  const removedTotal = changed.reduce((sum, item) => sum + (item.removed ?? 0), 0)
  return <div className="turn-process" {...(lastTurnEnd !== null ? { 'data-turn-end': lastTurnEnd } : { 'data-turn-process': 'running' })}>
    <span className="turn-process-label" role="status">{label}{meta.length === 0 ? '' : ` · ${meta.join(' · ')}`}</span>
    {changed.length > 0
      ? <span className="turn-process-summary">
        本轮文件修改摘要：{fileCount} 个文件 · +{addedTotal}/-{removedTotal}
        {' '}
        <button className="text-button" aria-label="审阅本轮修改" onClick={() => setOpen((value) => !value)}>审阅</button>
      </span>
      : null}
    {turnProcess.fileWrites.length > 0
      ? <div className="turn-process-files">
        <button className="text-button turn-process-toggle" aria-label="执行过程" aria-expanded={open} onClick={() => setOpen((value) => !value)}><Icon name={open ? 'down' : 'chevron'} size={12} />执行过程（{turnProcess.fileWrites.length}）</button>
        {open
          ? <ul>
            {turnProcess.fileWrites.map((item, index) => <li key={index}>
              <div className="turn-item-head">
                {TOOL_VERB[item.name] ?? item.name} {item.file ?? '文件'} · {item.state === 'done' ? '完成' : item.state === 'failed' ? '失败' : '进行中'}
                {item.durationMs !== null ? ` · ${formatDuration(item.durationMs)}` : ''}
                {item.added !== null || item.removed !== null ? ` · +${item.added ?? 0}/-${item.removed ?? 0}` : ''}
              </div>
              {item.hunks.length > 0
                ? <details className="turn-item-diff">
                  <summary>查看本次修改</summary>
                  {item.hunks.map((hunk, hunkIndex) => <DiffHunk hunk={hunk} index={hunkIndex} key={hunkIndex} />)}
                </details>
                : null}
            </li>)}
          </ul>
          : null}
      </div>
      : null}
  </div>
}

// Review fix: every refusal code the failed state can carry gets its own sentence — the raw
// identifier never reaches the user (walkthrough step 17); unknown codes keep the identifier as
// the honest fallback.
const ARTIFACT_FAILURE_SENTENCE: Readonly<Record<string, string>> = {
  'artifact-source-absent': '文件已不在工作区',
  'artifact-version-changed': '文件版本已变化——不会静默切到新版本',
  'artifact-not-text': '非文本内容，无法预览',
  'artifact-too-large': '文件超过预览上限，未读取',
  'artifact-format-deferred': '原格式预览尚未接通',
  'artifact-format-unsupported': '不支持预览',
  'artifact-csv-parse-failed': '表格解析未通过',
  'artifact-load-failed': '预览装载失败',
  'artifact-preview-window-unavailable': '预览窗口不可用',
  'artifact-window-closed': '预览窗口已关闭',
  'artifact-window-load-failed': '预览窗口装载失败',
}

function bytesLabel(bytes: number | null): string {
  if (bytes === null) return '大小未知'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/** Q3-25 + ADR-0459: the rail's fixed categories — Figma frames 05/13 name them 进度/成果. */
const RAIL_TABS = [
  { id: 'thread', label: '进度' },
  { id: 'artifacts', label: '成果' },
] as const

/** ADR-0459: Figma frame 13's "最多同时打开 6 个标签" constrains its opened-panel strip — a
 *  multi-panel model Sage does not have. Our strip is a fixed category set (进度/成果/资料/编排/
 *  侧聊/终端/档案), so the cap is the fixed set's own size, not Figma's six. */
export const ARTIFACT_RAIL_TAB_LIMIT = 7

/** ADR-0458: session-owned panels (side chats, integrated terminal, archive) join the same
 *  tab strip as caller-supplied content; the rail stays the single right-side owner. */
export interface ArtifactRailExtraTab {
  readonly id: string
  readonly label: string
  readonly content: ReactNode
}

/** ADR-0300 + WP-3e: the right rail — task thread, artifacts, and caller-supplied panels. */
export function ArtifactRail({ title, turnProcess, artifacts, onArtifactOpen, onArtifactRetry, onArtifactClose, onArtifactFullscreen, onArtifactWindow, onObserve, observeBusy, observeNote, extraTabs }: {
  readonly title: string
  readonly turnProcess?: DesktopTurnProcess
  /** Absent means the state slot was never read — NOT that there are no artifacts. The two
   *  must never be drawn the same way: an empty list under `read` is a fact, an absent slot
   *  is an open question. */
  readonly artifacts?: DesktopArtifacts
  readonly onArtifactOpen?: (artifactId: string) => void | Promise<unknown>
  readonly onArtifactRetry?: () => void
  readonly onArtifactClose?: () => void
  readonly onArtifactFullscreen?: (on: boolean) => void
  readonly onArtifactWindow?: (action: 'open' | 'close') => void
  /** Ask the service to observe file changes; the cards arrive on the next state read. */
  readonly onObserve?: () => Promise<DesktopObserveOutcome>
  readonly observeBusy?: boolean
  readonly observeNote?: string | null
  readonly extraTabs?: readonly ArtifactRailExtraTab[]
}): ReactNode {
  const preview = artifacts?.preview ?? { state: 'closed' as const }
  const extra = (extraTabs ?? []).slice(0, Math.max(0, ARTIFACT_RAIL_TAB_LIMIT - RAIL_TABS.length))
  const tabs: ReadonlyArray<{ id: string, label: string }> = [...RAIL_TABS, ...extra]
  // Frame 13: a tab count is a fact only when the artifact slot was actually read; an unread
  // slot shows no badge rather than a fabricated 0.
  const artifactCount = artifacts?.state === 'read' ? artifacts.cards.length : undefined
  const [activeTab, setActiveTab] = useState<string>('thread')
  // A panel can disappear when its backing slot goes unread; never leave the strip pointing
  // at a tab that no longer exists.
  const shownTab = tabs.some((tab) => tab.id === activeTab) ? activeTab : 'thread'
  const tabRefs = useRef<Array<HTMLDivElement | null>>([])
  const onTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const current = tabs.findIndex((tab) => tab.id === shownTab)
    const delta = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (delta === 0 && event.key !== 'Home' && event.key !== 'End') return
    event.preventDefault()
    const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (current + delta + tabs.length) % tabs.length
    const next = tabs[nextIndex]
    if (next === undefined) return
    setActiveTab(next.id)
    tabRefs.current[nextIndex]?.focus()
  }
  return <aside className="artifact-rail" aria-label="会话侧栏">
    <div className="page-tabs artifact-rail-tabs" role="tablist" aria-label="会话侧栏视图" onKeyDown={onTabKeyDown}>
      {tabs.map((tab, index) => <div key={tab.id} role="tab"
        id={`artifact-rail-tab-${tab.id}`} aria-selected={shownTab === tab.id}
        aria-controls={`artifact-rail-panel-${tab.id}`} tabIndex={shownTab === tab.id ? 0 : -1}
        className={shownTab === tab.id ? 'active' : ''}
        {...(tab.id === 'artifacts' && artifactCount !== undefined ? { 'data-count': String(artifactCount) } : {})}
        ref={(node) => { tabRefs.current[index] = node }}
        onClick={() => setActiveTab(tab.id)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return
          event.preventDefault()
          setActiveTab(tab.id)
        }}>{tab.label}</div>)}
    </div>
    <section className="rail-section rail-thread" aria-label="进度" role="region"
      id="artifact-rail-panel-thread" aria-labelledby="artifact-rail-tab-thread" hidden={shownTab !== 'thread'}>
      <h2>进度</h2>
      <p className="rail-thread-title">{title}</p>
      <p className="rail-thread-updated">{turnProcess?.endedAt !== null && turnProcess?.endedAt !== undefined
        ? `更新于 ${new Date(turnProcess.endedAt).toLocaleString('zh-CN', { hour12: false })}`
        : '尚无已结束回合'}</p>
    </section>
    <section className="rail-section rail-artifacts" aria-label="成果" role="region"
      id="artifact-rail-panel-artifacts" aria-labelledby="artifact-rail-tab-artifacts" hidden={shownTab !== 'artifacts'}>
      <header className="artifact-rail-header">
        <strong>成果</strong>
        {onObserve === undefined ? null : <button className="text-button" aria-label="观察本次运行的文件变化"
          disabled={observeBusy === true} onClick={() => { void onObserve() }}>
          {observeBusy === true ? '观察中…' : '观察文件变化'}
        </button>}
      </header>
      {observeNote !== undefined && observeNote !== null ? <p className="artifact-rail-note" role="status">{observeNote}</p> : null}
      {artifacts === undefined
        ? <p className="artifact-empty rail-empty">产物尚未读取</p>
        : artifacts.state !== 'read'
          ? <p className="artifact-empty rail-empty">产出物读取不可用</p>
          : artifacts.cards.length === 0
            ? <p className="artifact-empty rail-empty">尚无观察到产出物</p>
            : artifacts.cards.map((card) => <div className="artifact-card" key={card.artifactId}>
          <div className="artifact-card-title"><span className="artifact-name">{card.name}</span><span className="artifact-kind">{card.kind}</span></div>
          {card.kind === 'office'
            ? <div className="artifact-kind-note">原格式预览尚未接通</div>
            : card.kind === 'binary'
              ? <div className="artifact-kind-note">不支持预览</div>
              : null}
          <div className="artifact-card-meta">{card.state === 'ready' ? bytesLabel(card.bytes) : card.state === 'absent' ? '已不在工作区' : '尚未确认'}</div>
          <div className="artifact-card-actions">
            <button className="text-button" aria-label={`面板打开 ${card.name}`} onClick={() => onArtifactOpen?.(card.artifactId)}>打开</button>
          </div>
          <details className="artifact-menu">
            <summary aria-label={`更多文件操作 ${card.name}`}>更多操作</summary>
            <div className="artifact-menu-body">
              <button className="text-button" aria-label={`面板打开选项 ${card.name}`} onClick={() => onArtifactOpen?.(card.artifactId)}>面板打开</button>
              <button
                className="text-button"
                aria-label={`独立窗口 ${card.name}`}
                disabled={preview.state === 'opening'}
                onClick={() => {
                  if ((preview.state !== 'ready' || preview.artifactId !== card.artifactId) && onArtifactOpen !== undefined) {
                    void Promise.resolve(onArtifactOpen(card.artifactId)).then(() => { onArtifactWindow?.('open') })
                    return
                  }
                  onArtifactWindow?.('open')
                }}
              >独立窗口</button>
            </div>
          </details>
        </div>)}
      {preview.state === 'opening'
        ? <div className="artifact-preview-status" data-artifact-preview="opening" role="status">正在打开：{preview.name}</div>
        : null}
      {preview.state === 'ready'
        ? <div className="artifact-preview-status" data-artifact-preview="ready" role="status">
          <p>已在右侧打开：{preview.name}</p>
          <div className="artifact-card-actions">
            <button className="text-button" aria-label="关闭预览" onClick={() => onArtifactClose?.()}>关闭预览</button>
            <button className="text-button" aria-label={preview.expanded ? '退出全屏' : '全屏查看'} onClick={() => onArtifactFullscreen?.(!preview.expanded)}>{preview.expanded ? '退出全屏' : '全屏查看'}</button>
            {preview.window
              ? <button className="text-button" aria-label="关闭独立窗口" onClick={() => onArtifactWindow?.('close')}>关闭独立窗口</button>
              : <button className="text-button" aria-label="打开独立窗口" onClick={() => onArtifactWindow?.('open')}>独立窗口</button>}
          </div>
        </div>
        : null}
      {preview.state === 'failed'
        ? <div className="artifact-preview-status" data-artifact-preview="failed" role="status">
          <p>打开失败：{ARTIFACT_FAILURE_SENTENCE[preview.code] ?? preview.code}</p>
          {preview.retryable ? <button className="text-button" aria-label="重试打开" onClick={() => onArtifactRetry?.()}>重试</button> : null}
        </div>
        : null}
    </section>
    {extra.map((tab) => <section key={tab.id} className="rail-section" role="region"
      id={`artifact-rail-panel-${tab.id}`} aria-labelledby={`artifact-rail-tab-${tab.id}`}
      hidden={shownTab !== tab.id}>{tab.content}</section>)}
  </aside>
}

