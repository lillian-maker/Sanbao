import type { ReactNode } from 'react'
import type { ExpertRecord } from '../../expert-registry.generated.js'
import { ComposerContextRing } from './composer-context-ring.js'
import { ComposerExpertBinding } from './composer-expert-picker.js'
import { ModelSelector } from './model-selector.js'
import type { ModelRoutesController } from './model-routes.js'
import type { DesktopCompactionView, DesktopContextUsage } from './session-compaction.js'
import type { DesktopExpertRoster } from './expert-runtime-state.js'

/**
 * Figma composer binding row (under the card): 主责 · 模型 on the left,
 * the context-window ring on the right. Readouts, not controls-in-waiting —
 * each binding opens the same picker its toolbar chip does.
 */

/** A07: the newest compaction as one compact line. The released figure is the runtime's
 *  heuristic estimate, not a bill; the title carries the detail the row cannot. */
function CompactionNote({ compaction }: { readonly compaction: DesktopCompactionView }): ReactNode {
  if (compaction.error !== null) {
    return <span className="composer-compaction-note" data-state="failed"
      title={`上次压缩失败：${compaction.error}`}>上次压缩失败</span>
  }
  const time = compaction.at === null ? null : new Date(compaction.at).toTimeString().slice(0, 5)
  const trigger = compaction.trigger === 'manual' ? '手动' : '自动'
  const kind = compaction.kind === 'summary' ? '摘要' : compaction.kind === 'prune' ? '仅裁剪' : '未完成'
  const released = compaction.shadowedTokens === null
    ? null
    : `释放约 ${compaction.shadowedTokens >= 1000 ? `${(compaction.shadowedTokens / 1000).toFixed(1)}k` : String(compaction.shadowedTokens)}`
  const model = compaction.provider !== null && compaction.model !== null ? `${compaction.provider}/${compaction.model}` : null
  const parts = [time, trigger, kind, released, model].filter((part): part is string => part !== null)
  const line = `上次压缩 ${parts.join(' · ')}`
  return <span className="composer-compaction-note" data-state="done"
    title={`${line}；释放量为估算值，不是账单`}>{line}</span>
}

export function ComposerBindingsRow({ activeExpert, onPickExpert, contextUsage, modelRoutesController, catalogDefault, onConfigureModels, presetRoster }: {
  readonly activeExpert: ExpertRecord | null | undefined
  readonly onPickExpert?: (expert: ExpertRecord | null) => void
  readonly presetRoster?: DesktopExpertRoster | undefined
  readonly contextUsage: DesktopContextUsage | null
  readonly modelRoutesController: ModelRoutesController
  readonly catalogDefault?: string
  readonly onConfigureModels?: () => void
}): ReactNode {
  const expertLabel = activeExpert === null || activeExpert === undefined ? 'Sage 助手（自动）' : activeExpert.alias
  return <div className="composer-bindings">
    {onPickExpert !== undefined
      ? <ComposerExpertBinding current={activeExpert} onPick={onPickExpert} presetRoster={presetRoster} />
      : <span className="composer-binding composer-binding-static">主责：{expertLabel}</span>}
    <span className="composer-bindings-sep" aria-hidden="true">·</span>
    <ModelSelector binding controller={modelRoutesController}
      {...(catalogDefault !== undefined ? { initialDefault: catalogDefault } : {})}
      {...(onConfigureModels === undefined ? {} : { onConfigureModels })} />
    <span className="composer-bindings-right">
      {contextUsage?.cacheHitPercent === undefined ? null : <span className="composer-compaction-note" data-state="cache" title={`本轮前缀缓存（KV Cache）命中率 ${String(contextUsage.cacheHitPercent)}%`}>{`缓存 ${String(contextUsage.cacheHitPercent)}%`}</span>}
      {contextUsage?.imageOffloadCount === undefined ? null : <span className="composer-compaction-note" data-state="offload" title={`为保护上下文预算，已自动省略 ${String(contextUsage.imageOffloadCount)} 张早期图片`}>{`已省略图片 ${String(contextUsage.imageOffloadCount)}`}</span>}
      {contextUsage?.compaction === undefined ? null : <CompactionNote compaction={contextUsage.compaction} />}
      <ComposerContextRing
        pressureTokens={contextUsage?.pressureTokens ?? null}
        contextWindow={contextUsage?.contextWindow ?? null} />
    </span>
  </div>
}
