import type { ReactNode } from 'react'
import type { ExpertRecord } from '../../expert-registry.generated.js'
import { ComposerContextRing } from './composer-context-ring.js'
import { ComposerExpertBinding } from './composer-expert-picker.js'
import { ModelSelector } from './model-selector.js'
import type { ModelRoutesController } from './model-routes.js'

/**
 * Figma composer binding row (under the card): 主责 · 模型 on the left,
 * the context-window ring on the right. Readouts, not controls-in-waiting —
 * each binding opens the same picker its toolbar chip does.
 */
export function ComposerBindingsRow({ activeExpert, onPickExpert, contextUsage, modelRoutesController, catalogDefault, onConfigureModels }: {
  readonly activeExpert: ExpertRecord | null | undefined
  readonly onPickExpert?: (expert: ExpertRecord | null) => void
  readonly contextUsage: { readonly pressureTokens: number | null; readonly contextWindow: number | null } | null
  readonly modelRoutesController: ModelRoutesController
  readonly catalogDefault?: string
  readonly onConfigureModels?: () => void
}): ReactNode {
  const expertLabel = activeExpert === null || activeExpert === undefined ? 'Sage 助手（自动）' : activeExpert.alias
  return <div className="composer-bindings">
    {onPickExpert !== undefined
      ? <ComposerExpertBinding current={activeExpert} onPick={onPickExpert} />
      : <span className="composer-binding composer-binding-static">主责：{expertLabel}</span>}
    <span className="composer-bindings-sep" aria-hidden="true">·</span>
    <ModelSelector binding controller={modelRoutesController}
      {...(catalogDefault !== undefined ? { initialDefault: catalogDefault } : {})}
      {...(onConfigureModels === undefined ? {} : { onConfigureModels })} />
    <span className="composer-bindings-right">
      <ComposerContextRing
        pressureTokens={contextUsage?.pressureTokens ?? null}
        contextWindow={contextUsage?.contextWindow ?? null} />
    </span>
  </div>
}
