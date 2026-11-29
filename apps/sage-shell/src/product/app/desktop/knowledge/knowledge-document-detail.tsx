/**
 * F05 (Figma 帧 41 · 638:2 / 2724:651): `资料详情` Document Detail view & `引用关闭态` switch.
 */
import { useState, type ReactNode } from 'react'
import { createDesktopKnowledgeBase } from '../client/client.js'
import { ExtensionDetailShell } from '../extensions/extension-items.js'
import type { DesktopKnowledgeEntry } from '../lifecycle-actions.js'
import { explainRefusal } from '../ui/reason-copy.js'

export function KnowledgeDocumentDetail({
  baseName,
  baseCitationEnabled,
  entry,
  onBack,
  onChanged,
}: {
  readonly baseName: string
  readonly baseCitationEnabled: boolean
  readonly entry: DesktopKnowledgeEntry
  readonly onBack: () => void
  readonly onChanged?: (() => void) | undefined
}): ReactNode {
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const entryEnabled = entry.citationEnabled !== false
  const effectiveEnabled = baseCitationEnabled && entryEnabled
  const estimatedPages = Math.max(1, Math.ceil(entry.content.length / 800))
  const citedCount = entry.citationCount ?? 0

  const toggleCitation = () => {
    if (busy) return
    setBusy(true)
    setNote('')
    void createDesktopKnowledgeBase({
      kind: 'citation-toggle',
      baseId: entry.baseId,
      entryId: entry.entryId,
      citationEnabled: !entryEnabled,
    }).then((outcome) => {
      setBusy(false)
      if (outcome.ok) {
        onChanged?.()
        return
      }
      setNote(explainRefusal('引用状态修改未生效', outcome.code ?? 'knowledge-store-unavailable'))
    })
  }

  const meta = [
    `知识中心 / ${baseName}`,
    `预估页数 ${String(estimatedPages)} 页`,
    effectiveEnabled ? '已索引 · 允许引用' : '引用关闭态',
    `被引用 ${String(citedCount)} 次`,
    `来源 ${entry.sourceRef ?? '手动沉淀'}`,
    `更新于 ${entry.createdAt}`,
  ].join(' · ')

  return <ExtensionDetailShell
    backLabel={baseName === '' ? '知识库' : baseName}
    title={entry.title}
    meta={meta}
    ariaLabel={`资料详情 ${entry.title}`}
    onBack={onBack}>
    <div className="settings-observed-row" aria-label="资料引用设置">
      <span className="settings-row-text">
        <strong>允许在对话中引用</strong>
        <small>
          {!baseCitationEnabled
            ? '所属知识库已暂停对话引用；开启知识库总开关后本资料即可生效。'
            : entryEnabled
              ? '发送消息时，Sage 会按工作区权限与语义相关性自动检索本资料。'
              : '已关闭对话引用：发送消息时不会自动检索或注入本资料。'}
        </small>
      </span>
      <button
        type="button"
        role="switch"
        aria-label={`切换资料引用 ${entry.title}`}
        aria-checked={entryEnabled}
        disabled={busy}
        className={entryEnabled ? 'switch-pill active' : 'switch-pill'}
        onClick={toggleCitation}
      />
    </div>
    {!effectiveEnabled
      ? <p className="page-note" role="status" data-citation="disabled">当前处于引用关闭态：对话检索已跳过此资料。</p>
      : null}
    {note !== '' ? <p className="page-note" role="alert">{note}</p> : null}
    <section className="usage-card" aria-label="资料正文预览">
      <h2>资料正文</h2>
      <p className="knowledge-entry-full">{entry.content.trim() === '' ? '（本条没有正文）' : entry.content}</p>
    </section>
  </ExtensionDetailShell>
}
