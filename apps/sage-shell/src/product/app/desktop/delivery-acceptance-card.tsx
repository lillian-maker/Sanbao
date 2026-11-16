import { useState, type ReactNode } from 'react'

import type { DesktopArtifactCard, DesktopArtifacts } from './client.js'
import { decideDesktopAcceptance, type DesktopAcceptance, type DesktopAcceptanceDecideOutcome } from './lifecycle-actions.js'
import { explainRefusal } from './reason-copy.js'

/** 交付验收（帧 08）。
 *
 *  验收是显式用户动作：卡片只在「验收通过 / 确认退回」被点击时调用
 *  `POST /.sage/acceptance/decide`。没有任何 effect——流式结束或回合结束都不会自行写入
 *  accepted。路由未就绪（unavailable / refused）时显示具名原因，绝不显示成功。
 *
 *  独立成文件是因为 `session-view.tsx` 已贴 800 行上限（ADR-0429 D68/D69）。 */

type DecisionNote =
  | { readonly kind: 'accepted'; readonly locked: boolean; readonly version: string }
  | { readonly kind: 'returned' }
  | { readonly kind: 'refused'; readonly code: string }
  | { readonly kind: 'unavailable' }
  | { readonly kind: 'unbound' }

const REFUSAL_COPY: Record<string, string> = {
  'acceptance-locked': '该事项的版本已锁定，不能再做验收决定。',
  'acceptance-reason-required': '退回必须填写原因；未写入任何决定。',
  'acceptance-invalid': '验收请求不成立（缺少版本或原因）；未写入任何决定。',
}

function noteText(note: DecisionNote): string {
  switch (note.kind) {
    case 'accepted':
      return note.locked
        ? `已验收，版本已锁定（版本 ${note.version}）。`
        : `已验收，版本未锁定（版本 ${note.version}）；后续仍可做验收决定。`
    case 'returned': return '已退回修改，原因已记录；版本未锁定。'
    case 'refused': return REFUSAL_COPY[note.code] ?? explainRefusal('验收未受理', note.code, '；未写入任何决定。')
    case 'unavailable': return '验收服务暂时不可用，未写入任何决定。'
    case 'unbound': return '当前会话未绑定事项，无法记录验收；未写入任何决定。'
  }
}

export function DeliveryAcceptanceCard({ artifacts, matterRef, acceptance, onDecided }: {
  readonly artifacts?: DesktopArtifacts
  readonly matterRef?: string
  readonly acceptance?: DesktopAcceptance
  readonly onDecided?: () => void
}): ReactNode {
  const [returningFor, setReturningFor] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<DecisionNote | null>(null)
  if (artifacts === undefined || artifacts.state !== 'read' || artifacts.cards.length === 0) return null
  const boundMatter = matterRef?.trim() ?? ''
  const unbound = boundMatter === ''
  const storedLock = !unbound && acceptance?.state === 'read'
    ? acceptance.locks.find((lock) => lock.matterRef === boundMatter) ?? null
    : null
  const storedDecision = !unbound && acceptance?.state === 'read'
    ? acceptance.decisions.filter((decision) => decision.matterRef === boundMatter).at(-1) ?? null
    : null
  const effectiveNote: DecisionNote | null = note !== null
    ? note
    : storedLock !== null
      ? { kind: 'accepted', locked: true, version: storedLock.artifactVersion }
      : storedDecision !== null
        ? (storedDecision.outcome === 'accepted'
          ? { kind: 'accepted', locked: false, version: storedDecision.artifactVersion ?? '当前版本' }
          : { kind: 'returned' })
        : null
  const accepted = (effectiveNote?.kind === 'accepted' && effectiveNote.locked) || storedLock !== null
  const disabled = busy || accepted || unbound

  const decide = async (card: DesktopArtifactCard, outcome: 'accepted' | 'returned', written: string): Promise<void> => {
    if (disabled) return
    setBusy(true)
    const result: DesktopAcceptanceDecideOutcome = await decideDesktopAcceptance({
      matterRef: boundMatter, outcome, reason: written, artifactVersion: card.artifactId,
      ...(outcome === 'accepted' ? { lock: true } : {}),
    })
    setNote(result.kind === 'saved'
      ? result.outcome === 'accepted'
        ? { kind: 'accepted', locked: result.locked, version: card.artifactId }
        : { kind: 'returned' }
      : result.kind === 'refused' ? { kind: 'refused', code: result.code } : { kind: 'unavailable' })
    if (result.kind === 'saved') onDecided?.()
    setReturningFor(null)
    setReason('')
    setBusy(false)
  }

  return <section className="control-card delivery-card" aria-label="交付验收">
    <h3>交付验收</h3>
    <p className="control-note">{`本轮观测到 ${String(artifacts.cards.length)} 个候选产物。仅在点击验收动作后记录结论。`}</p>
    <ul className="workspace-list" aria-label="候选产物">
      {artifacts.cards.map(card => <li key={card.artifactId} className="matter-row delivery-candidate">
        <span className="delivery-candidate-name">{card.name}</span>
        <span className="control-item-badge">{card.state === 'ready' ? '可预览' : card.state === 'absent' ? '已不存在' : '未确认'}</span>
        <span className="delivery-card-actions">
          <button type="button" className="text-button" aria-label={`验收通过 ${card.name}`}
            disabled={disabled} onClick={() => { void decide(card, 'accepted', '') }}>验收通过</button>
          <button type="button" className="text-button" aria-label={`退回修改 ${card.name}`}
            disabled={disabled} aria-expanded={returningFor === card.artifactId}
            onClick={() => {
              setReturningFor(returningFor === card.artifactId ? null : card.artifactId)
              setReason('')
            }}>退回修改</button>
        </span>
        {returningFor === card.artifactId
          ? <div className="delivery-card-reason">
            <label className="control-note" htmlFor={`delivery-reason-${card.artifactId}`}>退回原因</label>
            <textarea id={`delivery-reason-${card.artifactId}`} rows={2} value={reason}
              aria-label={`退回原因 ${card.name}`}
              onChange={(event) => { setReason(event.target.value) }} />
            <small className="control-note" role="status">退回必须填写原因；原因为空时不能提交。</small>
            <button type="button" className="text-button" aria-label={`确认退回 ${card.name}`}
              disabled={disabled || reason.trim() === ''}
              onClick={() => { void decide(card, 'returned', reason.trim()) }}>确认退回</button>
          </div>
          : null}
      </li>)}
    </ul>
    {effectiveNote !== null
      ? <p className="control-note" role="status" data-acceptance-result={effectiveNote.kind}>{noteText(effectiveNote)}</p>
      : null}
    {unbound
      ? <p className="control-note" role="status">当前会话未绑定事项：验收按钮已禁用，不会写入任何决定。</p>
      : null}
  </section>
}
