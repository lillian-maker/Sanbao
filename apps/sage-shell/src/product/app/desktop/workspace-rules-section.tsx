/** Figma 帧 17: per-workspace 「规则」 section — a managed list of convention documents with
 *  append-only version history and rollback, all through `/.sage/workspace-rules`. The read
 *  returns every workspace's rules, so this section filters to its own `workspaceRef`; an
 *  `unavailable` read names itself and never renders as an empty list. Rules are declarative
 *  documents — this surface makes no enforcement claim. */
import { useEffect, useState, type ReactNode } from 'react'

import { fetchWorkspaceRules, postWorkspaceRule, type WorkspaceRuleRecord, type WorkspaceRuleWriteOutcome, type WorkspaceRulesRead } from './workspace-rules.js'

type SectionRead = { readonly kind: 'loading' } | { readonly kind: 'read'; readonly value: WorkspaceRulesRead }

const outcomeNote = (outcome: WorkspaceRuleWriteOutcome | { readonly state: 'unavailable' }): string => {
  if (outcome.state === 'saved') return '已保存。'
  if (outcome.state === 'rejected') return outcome.message
  return '规则存储暂不可用，请稍后重试。'
}

export function WorkspaceRulesSection({ workspaceRef, workspaceTitle }: {
  readonly workspaceRef: string
  readonly workspaceTitle: string
}): ReactNode {
  const [read, setRead] = useState<SectionRead>({ kind: 'loading' })
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [creating, setCreating] = useState(false)
  const [draftTitle, setDraftTitle] = useState('')
  const [draftBody, setDraftBody] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editBody, setEditBody] = useState('')
  const [historyId, setHistoryId] = useState<string | null>(null)

  const reload = async (): Promise<void> => {
    setRead({ kind: 'read', value: await fetchWorkspaceRules() })
  }

  useEffect(() => { void reload() }, [])

  const rules = read.kind === 'read' && read.value.state === 'read'
    ? read.value.rules.filter((rule) => rule.workspaceRef === workspaceRef)
    : []

  const run = async (request: Parameters<typeof postWorkspaceRule>[0]): Promise<void> => {
    setBusy(true); setNote('')
    const outcome = await postWorkspaceRule(request)
    setBusy(false)
    setNote(outcomeNote(outcome))
    if (outcome.state === 'saved') {
      setCreating(false); setEditingId(null); setHistoryId(null)
      setDraftTitle(''); setDraftBody('')
      await reload()
    }
  }

  const startEdit = (rule: WorkspaceRuleRecord): void => {
    setEditingId(rule.ruleId); setEditTitle(rule.title); setEditBody(rule.body); setHistoryId(null)
  }

  return <div className="workspace-rules" aria-label={`工作区规则 ${workspaceTitle}`}>
    {read.kind === 'loading'
      ? <p className="workspace-note" role="status">正在读取规则…</p>
      : read.value.state === 'unavailable'
        ? <p className="workspace-note" role="status">规则存储暂不可用；可以重新打开此区块重试。</p>
        : rules.length === 0 && !creating
          ? <p className="workspace-note" role="status">暂无规则。规则是工作区约定文档，由你声明并可回滚历史版本。</p>
          : <ul className="workspace-rules-list">
            {rules.map((rule) => <li key={rule.ruleId} className="workspace-rule-entry">
              {editingId === rule.ruleId
                ? <div className="workspace-rename" role="group" aria-label={`编辑规则 ${rule.title}`}>
                  <input type="text" aria-label="规则标题" value={editTitle} disabled={busy} onChange={(event) => setEditTitle(event.target.value)} />
                  <textarea aria-label="规则正文" value={editBody} disabled={busy} rows={4} onChange={(event) => setEditBody(event.target.value)} />
                  <button type="button" className="text-button" aria-label={`保存规则 ${rule.title}`} disabled={busy || editTitle.trim() === ''} onClick={() => { void run({ action: 'rule-update', ruleId: rule.ruleId, title: editTitle, body: editBody }) }}>保存</button>
                  <button type="button" className="text-button" aria-label="取消编辑规则" disabled={busy} onClick={() => setEditingId(null)}>取消</button>
                </div>
                : <>
                  <strong>{rule.title}</strong>
                  <p className="workspace-rule-body">{rule.body}</p>
                  <small>{`v${rule.versions.length} · 更新于 ${rule.updatedAt}`}</small>
                  <button type="button" className="text-button" aria-label={`编辑规则 ${rule.title}`} disabled={busy} onClick={() => startEdit(rule)}>编辑</button>
                  <button type="button" className="text-button" aria-label={`查看规则历史 ${rule.title}`} disabled={busy} onClick={() => setHistoryId(historyId === rule.ruleId ? null : rule.ruleId)}>历史</button>
                  <button type="button" className="text-button danger-button" aria-label={`删除规则 ${rule.title}`} disabled={busy} onClick={() => { void run({ action: 'rule-remove', ruleId: rule.ruleId }) }}>删除</button>
                  {historyId === rule.ruleId
                    ? <ol className="workspace-rule-history" aria-label={`规则 ${rule.title} 版本历史`}>
                      {[...rule.versions].reverse().map((version) => <li key={version.version}>
                        <span>{`v${version.version} · ${version.savedAt}`}</span>
                        {version.version !== rule.versions[rule.versions.length - 1]!.version
                          ? <button type="button" className="text-button" aria-label={`回滚到 v${version.version}`} disabled={busy} onClick={() => { void run({ action: 'rule-rollback', ruleId: rule.ruleId, version: version.version }) }}>回滚到此版本</button>
                          : <span className="control-note">当前版本</span>}
                        <details><summary>查看正文</summary><p className="workspace-rule-body">{version.body}</p></details>
                      </li>)}
                    </ol>
                    : null}
                </>}
            </li>)}
          </ul>}
    {creating
      ? <div className="workspace-rename" role="group" aria-label="新建规则">
        <input type="text" aria-label="规则标题" placeholder="规则标题" value={draftTitle} disabled={busy} onChange={(event) => setDraftTitle(event.target.value)} />
        <textarea aria-label="规则正文" placeholder="规则正文" value={draftBody} disabled={busy} rows={4} onChange={(event) => setDraftBody(event.target.value)} />
        <button type="button" className="text-button" aria-label="保存新规则" disabled={busy || draftTitle.trim() === ''} onClick={() => { void run({ action: 'rule-create', workspaceRef, title: draftTitle, body: draftBody }) }}>保存</button>
        <button type="button" className="text-button" aria-label="取消新建规则" disabled={busy} onClick={() => setCreating(false)}>取消</button>
      </div>
      : <button type="button" className="text-button" aria-label={`新建规则 ${workspaceTitle}`} disabled={busy} onClick={() => setCreating(true)}>新建规则</button>}
    {note !== '' ? <p className="control-note" role="status">{note}</p> : null}
  </div>
}
