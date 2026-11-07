import type { ReactNode } from 'react'
import type { DesktopArtifacts } from './client.js'

/** 交付验收（帧 08）。
 *
 *  设计稿要求「验收通过锁定版本；退回修改须写原因」。当前**没有验收语义**：
 *  `MatterListItem.acceptanceCandidateCount` 的契约注释写着「Count only — the first release
 *  defines no acceptance semantics (US-094)」，也没有验收写入路由。
 *
 *  所以本卡只做两件真事：列出本轮观测到的候选产物（有则显示，无则不出卡），并写明验收动作
 *  尚未接通。它**不显示「通过 / 退回」按钮**——那会是两个按下去没有任何效果的按钮，而用户会
 *  以为自己已经完成验收。
 *
 *  独立成文件是因为 `session-view.tsx` 已贴 800 行上限（ADR-0429 D68/D69）。 */
export function DeliveryAcceptanceCard({ artifacts }: { readonly artifacts?: DesktopArtifacts }): ReactNode {
  if (artifacts === undefined || artifacts.state !== 'read' || artifacts.cards.length === 0) return null
  return <section className="control-card delivery-card" aria-label="交付验收">
    <h3>交付验收</h3>
    <p className="control-note">{`本轮观测到 ${String(artifacts.cards.length)} 个候选产物。`}</p>
    <ul className="workspace-list" aria-label="候选产物">
      {artifacts.cards.map(card => <li key={card.artifactId} className="matter-row">
        <span>{card.name}</span>
        <span className="control-item-badge">{card.state === 'ready' ? '可预览' : card.state === 'absent' ? '已不存在' : '未确认'}</span>
      </li>)}
    </ul>
    <p className="control-note" role="status">
      验收动作尚未接通：不能标记通过或退回。回复结束不等于验收通过。
    </p>
  </section>
}
