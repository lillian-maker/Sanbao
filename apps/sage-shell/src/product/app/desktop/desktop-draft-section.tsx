import { useState, type ReactNode } from 'react'
import { cancelDesktopDraft, type DesktopDrafts } from './client.js'
import { archiveDesktopMatter, renameDesktopMatter, restoreDesktopMatter, type MatterAdminActionResult } from './matter-admin-actions.js'
import { NewMatterPanel, type NewMatterInitialDraft } from './new-matter.js'
import { describeControlRefusal } from './session-controls.js'

/** L1-A.2 (ADR-0320): the real action entries — rename / archive / restore for the CURRENT
 *  matter (the active context's matterRef), all riding the admitted route. The read-backs below
 *  refresh through the page's retry after every attempt; the note vocabulary is the shared
 *  protected-effect refusal copy. */
export function MatterAdminActions({ matterRef, archived, refresh }: {
  readonly matterRef: string
  readonly archived: boolean
  readonly refresh: () => void
}): ReactNode {
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [title, setTitle] = useState('')
  const [ground, setGround] = useState<'completed' | 'stopped'>('completed')
  const run = (action: () => Promise<MatterAdminActionResult>, done: string): void => {
    if (busy) return
    setBusy(true)
    void action().then((result) => {
      setNote(result.ok ? done : describeControlRefusal(result.code) ?? `未受理（${result.code ?? 'unknown'}）。`)
      setBusy(false)
      refresh()
    })
  }
  return <div className="matter-admin-actions" aria-label="事项管理动作">
    <input type="text" aria-label="事项新名称" placeholder="新名称" value={title} disabled={busy}
      onChange={event => setTitle(event.currentTarget.value)} />
    <button type="button" className="text-button" aria-label="重命名当前事项"
      disabled={busy || title.trim() === ''}
      onClick={() => run(() => renameDesktopMatter(matterRef, title.trim()), '重命名已提交（以服务回读为准）。')}>重命名</button>
    {archived
      ? <button type="button" className="text-button" aria-label="恢复当前事项" disabled={busy}
        onClick={() => run(() => restoreDesktopMatter(matterRef), '恢复已提交（以服务回读为准）。')}>恢复</button>
      : <>
        <label className="control-note">归档依据
          <select aria-label="归档依据" value={ground} disabled={busy} onChange={event => setGround(event.currentTarget.value === 'stopped' ? 'stopped' : 'completed')}>
            <option value="completed">已完成</option>
            <option value="stopped">已停止</option>
          </select>
        </label>
        <button type="button" className="text-button" aria-label="归档当前事项" disabled={busy}
          onClick={() => run(() => archiveDesktopMatter(matterRef, ground), '归档已提交（以服务回读为准）。')}>归档</button>
      </>}
    {note !== '' && <p className="workspace-note" role="status">{note}</p>}
  </div>
}

/**
 * The device draft section: the drafts this machine holds, and the one legal cancel.
 *
 * What cancel does and does not do is the whole design of this block:
 *
 *   - it clears an *open, still-pending* creation attempt; the draft's content is untouched
 *   - it is not available for `dispatching` (already in flight), `unknown` (may have landed —
 *     ADR-0211 D5 forbids treating that as cancellable) or `failed`
 *   - a draft with no attempt has nothing to cancel, so no button is drawn rather than a button
 *     that answers a no-op
 *
 * `unavailable` from the admission is a refusal, never "cancelled": the outcome type keeps those
 * apart so this block cannot render one as the other.
 */
export function DraftSection({ drafts, onChanged }: {
  readonly drafts?: DesktopDrafts
  /** Background refresh — a cancel answer must not unmount this section. */
  readonly onChanged?: () => void
}): ReactNode {
  const [busy, setBusy] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [resumingDraft, setResumingDraft] = useState<NewMatterInitialDraft | null>(null)
  const cancel = async (draftId: string) => {
    if (busy !== null) return
    setBusy(draftId); setNote('')
    try {
      const outcome = await cancelDesktopDraft(draftId)
      if (outcome.kind === 'answered') {
        setNote('已取消这次未提交的创建请求；草稿内容没有被删除。')
        onChanged?.()
      } else if (outcome.kind === 'unknown') {
        setNote('取消未完成（网络或超时）——不要重复点击，先重新读取状态。')
      } else {
        setNote(`取消被拒绝（${outcome.code}）——草稿与请求都保持原样。`)
      }
    } finally { setBusy(null) }
  }
  if (drafts === undefined) {
    return <section className="draft-section" aria-label="设备草案">
      <h2>设备草案</h2>
      <p className="workspace-note" role="status">草案尚未读取——不据此断言没有草案。</p>
    </section>
  }
  if (drafts.state === 'unavailable') {
    return <section className="draft-section" aria-label="设备草案">
      <h2>设备草案</h2>
      <p className="workspace-note" role="status">{`草案读取不可用${drafts.code === null ? '' : `（${drafts.code}）`}——不据此断言没有草案。`}</p>
    </section>
  }
  return <section className="draft-section" aria-label="设备草案">
    <h2>设备草案</h2>
    {drafts.state === 'locked'
      ? <p className="workspace-note" role="status">设备草案已锁定（请先登录以读取这台设备的草案）。</p>
      : drafts.drafts.length === 0
      ? <p className="workspace-note" role="status">这台设备还没有草案。</p>
      : <ul className="draft-list" aria-label="草案列表">
        {drafts.drafts.map((draft) => <li key={draft.draftId} className="draft-row" data-draft-attempt={draft.attempt?.state ?? 'none'}>
          <strong>{draft.goal === '' ? '（未填写目标）' : draft.goal}</strong>
          <span className="draft-status">{draft.status === 'converted' ? '已转为事项' : draft.complete ? '可编辑：没有未提交的创建请求' : '可编辑：内容未填完'}</span>
          {draft.attempt === null
            ? null
            : <span className="draft-attempt">{({ pending: '创建请求待确认', dispatching: '创建请求派发中', unknown: '创建结果未知（可能已生效）', failed: '创建失败' } as const)[draft.attempt.state]}</span>}
          {/* Only a `pending` attempt is cancellable; `unknown` may already have landed. */}
          {draft.attempt?.state === 'pending'
            ? <button type="button" className="text-button" aria-label={`取消未提交的确认 ${draft.draftId}`}
              disabled={busy !== null} onClick={() => { void cancel(draft.draftId) }}>
              {busy === draft.draftId ? '取消中…' : '取消未提交的确认'}
            </button>
            : null}
          {draft.status === 'editing' && draft.attempt?.state !== 'dispatching' && draft.attempt?.state !== 'unknown'
            ? <button type="button" className="text-button" aria-label={`继续编辑草案 ${draft.draftId}`}
              disabled={busy !== null}
              onClick={() => setResumingDraft({
                draftId: draft.draftId,
                goal: draft.goal,
                ...(draft.deliverable === undefined ? {} : { deliverable: draft.deliverable }),
                ...(draft.responsibility === undefined ? {} : { responsibility: draft.responsibility }),
                ...(draft.projectRef === undefined ? {} : { projectRef: draft.projectRef }),
              })}>继续编辑</button>
            : null}
        </li>)}
      </ul>}
    {resumingDraft !== null
      ? <NewMatterPanel
        initialDraft={resumingDraft}
        onCreated={() => { setResumingDraft(null); onChanged?.() }}
        onCancel={() => setResumingDraft(null)} />
      : null}
    {note !== '' ? <p className="workspace-note" role="status">{note}</p> : null}
  </section>
}

