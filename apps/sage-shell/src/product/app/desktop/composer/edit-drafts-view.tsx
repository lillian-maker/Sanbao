import { useState, type ReactNode } from 'react'
import { sanitizeListingCompliance, scanListingCompliance } from '../../../commerce/overseas-commerce-engine.js'

import {
  prepareDesktopWriteback,
  readDesktopEditDraftDiff,
  updateDesktopEditDraft,
  writebackDesktopEditDraft,
  type DesktopEditDraft,
  type DesktopEditDraftDiff,
  type DesktopEditDraftSlot,
  type DesktopWritebackCard,
} from './edit-drafts.js'
import { explainRefusal } from '../ui/reason-copy.js'

/**
 * The matter edit-draft shelf: one draft, its diff, and the writeback card.
 *
 * The three facts this block exists to keep straight — all of them are the difference between
 * "the file changed" and "Sage says the file changed":
 *
 *   1. A draft is generated *from* a source version. Generating reads and never writes, so a
 *      draft existing never means the shared file moved.
 *   2. A diff is computed by Sage from the two versions it names. It is not Git, and it is
 *      labelled with both versions precisely so it cannot be mistaken for the current file.
 *   3. Writeback is a named action behind its own confirmation. The card says
 *      `effect:'not-yet-happened'`, and until the write port is wired nothing is written at all —
 *      so no button here may say "已回写".
 *
 * `sourceState` on the draft is main's freshness reading against `basedVersion`. `changed` means
 * the source moved on and the prepared card is dead; this block reports that rather than
 * re-reading the new bytes as if they were the old ones.
 */
export function EditDraftsSection({ slot, onChanged, matterSelected = true }: {
  /** False when no matter is selected: the slot is then unavailable by design, which is an
   *  instruction to the user (pick a matter), not a failed read. */
  readonly matterSelected?: boolean
  readonly slot?: DesktopEditDraftSlot
  /** Background refresh — a save or diff answer must not unmount this section. */
  readonly onChanged?: () => void
}): ReactNode {
  const [busy, setBusy] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // The working copy lives here while the user types: saving sends it, and a refused save must
  // leave the typed text alone rather than silently reverting to main's copy.
  const [draftText, setDraftText] = useState<Record<string, string>>({})
  const [diff, setDiff] = useState<DesktopEditDraftDiff | null>(null)
  const [card, setCard] = useState<DesktopWritebackCard | null>(null)

  if (slot === undefined) {
    return <section className="edit-drafts-section" aria-label="事项修改稿">
      <h2>事项修改稿</h2>
      <p className="workspace-note" role="status">还没有读到修改稿。</p>
    </section>
  }
  if (slot.state !== 'read') {
    return <section className="edit-drafts-section" aria-label="事项修改稿">
      <h2>事项修改稿</h2>
      <p className="workspace-note" role="status">{matterSelected ? '修改稿暂时读不出来，可以稍后重试。' : '选择一个事项后，这里显示它的修改稿。'}</p>
    </section>
  }

  const selected = slot.drafts.find((entry) => entry.draftId === selectedId) ?? null

  const save = async (draft: DesktopEditDraft) => {
    if (busy !== null) return
    const text = draftText[draft.draftId] ?? draft.proposedText
    setBusy(`save:${draft.draftId}`); setNote('')
    try {
      const outcome = await updateDesktopEditDraft(draft.draftId, text)
      if (outcome.kind === 'updated') {
        setNote('已保存修改稿；共享文件没有变化——回写是另一个动作。')
        // Any prepared card belonged to the old bytes.
        setCard(null); setDiff(null)
        onChanged?.()
      } else if (outcome.kind === 'unknown') {
        setNote('保存未完成（网络或超时）——不要重复提交，先重新读取。')
      } else {
        setNote(explainRefusal('保存被拒绝', outcome.code, '——修改稿内容保持原样。'))
      }
    } finally { setBusy(null) }
  }

  const showDiff = async (draft: DesktopEditDraft) => {
    if (busy !== null) return
    setBusy(`diff:${draft.draftId}`); setNote('')
    try {
      const outcome = await readDesktopEditDraftDiff(draft.draftId)
      if (outcome.kind === 'read') {
        setDiff(outcome.diff)
        setNote(outcome.diff.sourceChanged
          ? '源文件相对所依据版本已变化——这份 Diff 比较的仍是所依据版本，不是当前文件。'
          : '')
      } else if (outcome.kind === 'unknown') {
        setNote('Diff 未完成（网络或超时）——没有可显示的差异。')
      } else {
        setNote(explainRefusal('Diff 被拒绝', outcome.code, '——不据此断言没有差异。'))
        setDiff(null)
      }
    } finally { setBusy(null) }
  }

  const confirmWriteback = async (draftId: string, confirmationId: string) => {
    if (busy !== null) return
    setBusy(`wb:${draftId}`); setNote('')
    try {
      const outcome = await writebackDesktopEditDraft(draftId, confirmationId)
      if (outcome.kind === 'written') {
        setCard(null)
        setNote(`已回写源文件（回执 ${outcome.receiptRef}）。`)
        onChanged?.()
      } else if (outcome.kind === 'not-ready') {
        setNote(explainRefusal('回写端口未就绪', outcome.code, '——未改动共享文件。'))
      } else if (outcome.kind === 'unknown') {
        setNote('回写结果未知（网络或超时）——请先重新读取核对源文件。')
      } else {
        setCard(null)
        setNote(writebackRefusalNote(outcome.code))
      }
    } finally { setBusy(null) }
  }

  const prepare = async (draft: DesktopEditDraft) => {
    if (busy !== null) return
    setBusy(`prepare:${draft.draftId}`); setNote('')
    try {
      const outcome = await prepareDesktopWriteback(draft.draftId)
      if (outcome.kind === 'prepared') {
        setCard(outcome.card)
        setNote('已生成回写确认卡：这只表示「尚未发生」。')
      } else if (outcome.kind === 'unknown') {
        setNote('准备回写未完成（网络或超时）——没有确认卡。')
      } else {
        setNote(explainRefusal('准备回写被拒绝', outcome.code, '——没有确认卡。'))
        setCard(null)
      }
    } finally { setBusy(null) }
  }

  return <section className="edit-drafts-section" aria-label="事项修改稿">
    <h2>事项修改稿</h2>
    <p className="workspace-note">修改稿基于工作区文件的<b>某一版本</b>生成：生成只读不改。Diff 由 Sage 按所依据版本逐行比较，不依赖 Git。</p>
    {slot.drafts.length === 0
      ? <p className="workspace-note" role="status">当前事项没有修改稿。在输入区的「工作区文件」里先建立引用，再生成修改稿。</p>
      : <ul className="edit-drafts-list" aria-label="修改稿列表">
        {slot.drafts.map((draft) => <li key={draft.draftId} className="edit-draft-row" data-source-state={draft.sourceState}>
          <button type="button" className="text-button" aria-label={`展开修改稿 ${draft.name}`}
            onClick={() => { setSelectedId(draft.draftId === selectedId ? null : draft.draftId); setDiff(null); setCard(null) }}>
            {draft.name}
          </button>
          {draft.path !== draft.name ? <span className="edit-draft-path">{draft.path}</span> : null}
          <span className="edit-draft-state">{draft.sourceState === 'unchanged' ? '源未变更'
            : draft.sourceState === 'changed' ? '源已变更（确认卡将失效）'
              : draft.sourceState === 'not-readable' ? '源读不到'
                : '源状态未核对'}</span>
          {draft.writeback.state === 'written'
            ? <span className="edit-draft-writeback">已回写</span>
            : draft.writeback.state === 'prepared' ? <span className="edit-draft-writeback">已备卡（未回写）</span>
              : null}
        </li>)}
      </ul>}

    {selected !== null
      ? <div className="edit-draft-detail" aria-label="修改稿详情">
        <p className="workspace-note">基于版本 <code>{selected.basedVersion.slice(0, 12)}</code>（不透明令牌，只比较不解析）</p>
        <label className="edit-draft-field">修改稿内容
          <textarea aria-label="修改稿内容" rows={8}
            value={draftText[selected.draftId] ?? selected.proposedText}
            disabled={busy !== null}
            onChange={(event) => setDraftText((previous) => ({ ...previous, [selected.draftId]: event.target.value }))} />
        </label>
        <div className="edit-draft-actions">
          <button type="button" className="text-button" aria-label="保存修改稿" disabled={busy !== null}
            onClick={() => { void save(selected) }}>
            {busy === `save:${selected.draftId}` ? '保存中…' : '保存修改稿'}
          </button>
          <button type="button" className="text-button" aria-label="查看 Diff" disabled={busy !== null}
            onClick={() => { void showDiff(selected) }}>
            {busy === `diff:${selected.draftId}` ? '比较中…' : '查看 Diff（按所依据版本）'}
          </button>
          <button type="button" className="text-button" aria-label="准备回写" disabled={busy !== null}
            onClick={() => { void prepare(selected) }}>
            {busy === `prepare:${selected.draftId}` ? '准备中…' : '准备回写'}
          </button>
        </div>
        <div className="edit-draft-compliance-slot">
        {(() => {
          const curText = draftText[selected.draftId] ?? selected.proposedText
          const scan = scanListingCompliance(curText)
          return (scan.riskLevel === 'high' || scan.riskLevel === 'medium')
            ? <div className="workspace-note compliance-warning" data-risk={scan.riskLevel} aria-label="修改稿合规红线预警">
              <span>合规红线预警：{scan.summary}</span>
              <button type="button" className="text-button" aria-label="一键替换为合规词"
                onClick={() => {
                  const cleaned = sanitizeListingCompliance(curText)
                  setDraftText((prev) => ({ ...prev, [selected.draftId]: cleaned.sanitizedText }))
                  setNote(`已执行 Listing v1.1 合规准入净化：替换 ${String(cleaned.replacedCount)} 处违规词，当前风险等级为 ${cleaned.afterRiskLevel.toUpperCase()}。`)
                }}>一键替换为合规词</button>
            </div>
            : null
        })()}
        </div>
      </div>
      : null}

    {diff !== null
      ? <div className="edit-draft-diff" aria-label="Diff 结果">
        <p className="workspace-note">
          依据版本 <code>{diff.basedVersion.slice(0, 12)}</code>
          {' → '}
          {diff.currentVersion === null ? '当前版本读不到' : <code>{diff.currentVersion.slice(0, 12)}</code>}
          {`　+${String(diff.addedLines)} / −${String(diff.removedLines)}`}
          {diff.sourceChanged ? '　（源已变更）' : ''}
        </p>
        <pre className="edit-draft-diff-body">{diff.lines.map((line) => `${line.kind === 'add' ? '+' : line.kind === 'remove' ? '-' : ' '} ${line.text}`).join('\n')}
          {diff.truncated ? '\n…（已截断）' : ''}</pre>
      </div>
      : null}

    {card !== null
      ? <div className="edit-draft-writeback-card" aria-label="回写确认卡">
        <strong>回写确认卡</strong>
        <p className="workspace-note">目标：{card.target.matterRef} · {card.target.path}</p>
        <p className="workspace-note">动作：改动共享文件（{card.action}）</p>
        <p className="workspace-note">准备时目标版本 <code>{card.targetVersion.slice(0, 12)}</code>{card.currentVersion === null ? '；当前版本读不到' : ` · 当前版本 ${card.currentVersion.slice(0, 12)}`}</p>
        <p className="workspace-note">影响：+{String(card.impact.addedLines ?? 0)} / −{String(card.impact.removedLines ?? 0)} 行</p>
        <p className="workspace-note">费用影响：{card.costEstimate.state === 'unavailable' ? '无法预估' : card.costEstimate.note}</p>
        {/* The card's own word: it exists, the write has not happened. And the port is unwired,
            so there is deliberately no confirm button — a button that can only answer
            `writeback-unavailable` would dress a missing action as a present one. */}
        <p className="workspace-note" role="status">此卡只表示「尚未发生」。点击下方「确认回写源文件」后才执行原子写回。</p>
        <div className="edit-draft-actions">
          <button type="button" className="text-button" aria-label="确认回写源文件" disabled={busy !== null}
            onClick={() => { void confirmWriteback(card.target.draftId, card.confirmationId) }}>
            {busy === `wb:${card.target.draftId}` ? '回写中…' : '确认回写源文件'}
          </button>
          <button type="button" className="text-button" aria-label="取消回写确认卡" disabled={busy !== null}
            onClick={() => setCard(null)}>取消确认</button>
        </div>
      </div>
      : null}

    {note !== '' ? <p className="workspace-note" role="status">{note}</p> : null}
  </section>
}

export function writebackRefusalNote(code: string): string {
  if (code === 'listing-compliance-blocked') {
    return '回写已被 Listing v1.1 合规硬闸门拦截（未改动源文件，已记入返工归因账本）：请依次点击 ① 一键替换为合规词 → ② 保存修改稿 → ③ 准备回写 → ④ 确认回写。'
  }
  return explainRefusal('回写被拒绝', code, '——未改动共享文件。')
}
