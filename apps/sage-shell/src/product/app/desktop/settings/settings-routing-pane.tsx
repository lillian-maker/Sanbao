import { useState, type ReactNode } from 'react'

import type { DesktopRoutingPolicy, DesktopRoutingRule } from '../route-metrics-parsers.js'
import type { ModelRoutesController } from '../model-routes.js'
import { EXPERT_PRESET_BUNDLES } from '../../../experts/expert-skill-bundles.js'

/** A17 ①: per-preset model routing. Rules are keyed by the same preset a session already carries,
 *  so the editor never invents a task taxonomy. Extracted from the models pane to stay under the
 *  800-line census cap. */

const PRESET_OPTIONS = Object.entries(EXPERT_PRESET_BUNDLES)
  .map(([expertId, bundle]) => ({ id: bundle.presetId, label: `${expertId} · ${bundle.presetId}` }))
  .sort((left, right) => left.id.localeCompare(right.id))

const splitChoice = (text: string): { readonly provider: string, readonly model: string } | null => {
  const at = text.indexOf('/')
  if (at <= 0 || at === text.length - 1) return null
  return { provider: text.slice(0, at), model: text.slice(at + 1) }
}

const choiceText = (choice: { readonly provider: string, readonly model: string }): string => `${choice.provider}/${choice.model}`

type DraftRule = { readonly preset: string, readonly primary: string, readonly fallbacks: readonly string[] }

const draftOf = (rule: DesktopRoutingRule): DraftRule => ({
  preset: rule.preset,
  primary: choiceText(rule.primary),
  fallbacks: rule.fallbacks.map(choiceText),
})

export function RoutingSection({ routing, modelRoutes }: {
  readonly routing?: DesktopRoutingPolicy
  readonly modelRoutes?: ModelRoutesController
}): ReactNode {
  const [drafts, setDrafts] = useState<readonly DraftRule[] | null>(null)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  if (routing === undefined) return null

  const rules = drafts ?? (routing.state === 'read' ? routing.rules.map(draftOf) : [])
  const set = (next: readonly DraftRule[]): void => { setDrafts(next); setNotice('') }
  const save = async (): Promise<void> => {
    if (modelRoutes === undefined) { setNotice('模型服务未接通，规则没有保存。'); return }
    const parsed: { preset: string, primary: { provider: string, model: string }, fallbacks: { provider: string, model: string }[] }[] = []
    for (const draft of rules) {
      const primary = splitChoice(draft.primary)
      if (primary === null) { setNotice(`「${draft.preset}」的主路由要写成 供应商/模型。`); return }
      const fallbacks: { provider: string, model: string }[] = []
      for (const text of draft.fallbacks) {
        if (text.trim() === '') continue
        const choice = splitChoice(text)
        if (choice === null) { setNotice(`「${draft.preset}」的备用路由要写成 供应商/模型。`); return }
        fallbacks.push(choice)
      }
      parsed.push({ preset: draft.preset, primary, fallbacks })
    }
    setBusy(true)
    try {
      const outcome = await modelRoutes.saveRouting(parsed)
      setNotice(outcome.kind === 'saved' ? '规则已保存。' : outcome.kind === 'unreachable' ? '没有送达模型服务，规则未保存。' : `保存被拒绝：${outcome.code}`)
    } finally { setBusy(false) }
  }

  return <section className="settings-observed-group settings-observed-card" aria-label="按任务选模型">
    <div className="settings-observed-row">
      <span className="settings-row-text"><strong>按任务选模型</strong>
        <small>按专家预设指定主路由与备用顺序；主路由不可用时按顺序降级。写成 供应商/模型</small></span>
    </div>
    {routing.state === 'unavailable'
      ? <p className="settings-observed-note">路由规则读不出来；这不代表没有规则，保存会覆盖现有文件前请先修复。</p>
      : null}
    <ul className="settings-observed-note" aria-label="路由规则列表">
      {rules.map((draft, index) => <li key={`${draft.preset}-${String(index)}`}>
        <select aria-label={`预设 ${String(index + 1)}`} value={draft.preset} disabled={busy}
          onChange={(event) => set(rules.map((entry, at) => at === index ? { ...entry, preset: event.currentTarget.value } : entry))}>
          {PRESET_OPTIONS.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
        </select>
        <input aria-label={`主路由 ${String(index + 1)}`} value={draft.primary} disabled={busy} placeholder="deepseek/deepseek-chat"
          onChange={(event) => set(rules.map((entry, at) => at === index ? { ...entry, primary: event.currentTarget.value } : entry))} />
        <input aria-label={`备用路由 ${String(index + 1)}`} value={draft.fallbacks.join(',')} disabled={busy} placeholder="deepseek/deepseek-chat"
          onChange={(event) => set(rules.map((entry, at) => at === index ? { ...entry, fallbacks: event.currentTarget.value.split(',').slice(0, 3) } : entry))} />
        <button type="button" className="text-button" aria-label={`删除规则 ${String(index + 1)}`} disabled={busy}
          onClick={() => set(rules.filter((_, at) => at !== index))}>删除</button>
      </li>)}
    </ul>
    <div className="settings-observed-row">
      <button type="button" className="text-button" aria-label="添加路由规则" disabled={busy}
        onClick={() => set([...rules, { preset: PRESET_OPTIONS[0]?.id ?? 'standard', primary: '', fallbacks: [] }])}>添加规则</button>
      <button type="button" className="primary-button" aria-label="保存路由规则" disabled={busy} onClick={() => { void save() }}>保存</button>
    </div>
    {notice !== '' ? <p className="settings-observed-note" role="status">{notice}</p> : null}
  </section>
}
