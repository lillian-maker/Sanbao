import { useEffect, useState, type ReactNode } from 'react'

import {
  MEMORY_CATEGORY_LABELS,
  fetchMemory,
  postMemory,
  type MemoryCategory,
  type MemoryItemEntry,
  type MemoryReadResult,
} from './memory-directory.js'
import { explainRefusal } from '../ui/reason-copy.js'

/** S070 (Figma 设置 › 记忆): the personal-memory pane over `/.sage/memory`.
 *  Every row is a real store record — items grouped by the three Figma categories with
 *  修改/忘掉, the 自动记忆 switch and the 提炼模型 field writing through the same route.
 *  Writes re-read the route afterwards; the write receipt is never painted as the list. */

const CATEGORY_ORDER: readonly MemoryCategory[] = ['about-me', 'recent-projects', 'lessons']

function distillModelLabel(value: string): string {
  return value === 'sage-standard' ? 'Sage 标准' : value
}

function sourceLine(item: MemoryItemEntry): string {
  const date = new Date(item.createdAt)
  const now = new Date()
  const sameDay = date.toDateString() === now.toDateString()
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000).toDateString() === date.toDateString()
  const when = sameDay ? '今天' : yesterday ? '昨天' : `${String(date.getMonth() + 1)}月${String(date.getDate())}日`
  return `${item.source.label === '' ? item.source.kind : item.source.label} · ${when}`
}

export function MemoryPane(): ReactNode {
  const [snapshot, setSnapshot] = useState<MemoryReadResult | 'loading'>('loading')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState('')
  const [creatingCategory, setCreatingCategory] = useState<MemoryCategory | null>(null)
  const [createDraft, setCreateDraft] = useState('')
  const [modelDraft, setModelDraft] = useState<string | null>(null)
  // A16: one regression-evidence input per draft proposal, keyed by proposal id.
  const [evidenceRefs, setEvidenceRefs] = useState<Record<string, string>>({})
  // W5 (ADR-0510): irreversible ledger writes arm first, execute on the second click.
  // One pending confirm at a time; the key names which row is armed.
  const [armed, setArmed] = useState<string | null>(null)

  const reload = () => {
    void fetchMemory().then(setSnapshot)
  }
  useEffect(reload, [])

  const write = async (body: Record<string, unknown>) => {
    setBusy(true)
    setNotice(null)
    try {
      const result = await postMemory(body)
      if (result.state === 'saved') {
        reload()
      } else {
        setNotice(result.message ?? explainRefusal('写入未保存', result.code ?? result.state))
      }
    } finally {
      setBusy(false)
    }
  }

  if (snapshot === 'loading') {
    return <section className="settings-observed settings-memory" aria-label="记忆">
      <header><h2>记忆</h2></header>
      <p className="settings-observed-note">正在读取本机记忆…</p>
    </section>
  }
  if (snapshot.state !== 'read') {
    return <section className="settings-observed settings-memory" aria-label="记忆">
      <header><h2>记忆</h2></header>
      <p className="settings-observed-note" data-reason={snapshot.code ?? snapshot.state}>本机记忆暂时读不出来；不显示估算内容。</p>
    </section>
  }

  const { items, settings } = snapshot
  const groups = CATEGORY_ORDER.map((category) => ({
    category,
    label: MEMORY_CATEGORY_LABELS[category],
    rows: items.filter((item) => item.category === category),
  }))

  return <section className="settings-observed settings-memory" aria-label="记忆">
    <header>
      <h2>记忆</h2>
      <span className="settings-observed-state">已保存</span>
    </header>

    <section className="settings-observed-group settings-observed-card" aria-label="自动记忆">
      <div className="settings-observed-row">
        <span className="settings-row-text">
          <strong>自动记忆</strong>
          <small>任务完成后自动提炼稳定信息并经来源、时间、冲突与隐私四项检查进入下方待确认列表，确认后才加入记忆库</small>
        </span>
        <button type="button" role="switch"
          className={`switch-pill${settings.autoMemory ? ' active' : ''}`}
          aria-label="切换 自动记忆"
          aria-checked={settings.autoMemory}
          disabled={busy}
          onClick={() => { void write({ action: 'settings-update', autoMemory: !settings.autoMemory }) }} />
      </div>
    </section>

    {snapshot.candidates === undefined ? null : <section className="settings-observed-group settings-observed-card" aria-label="待确认自动记忆">
      <div className="settings-observed-row">
        <span className="settings-row-text">
          <strong>{`待确认自动记忆${Array.isArray(snapshot.candidates) ? ` · ${String(snapshot.candidates.length)}` : ''}`}</strong>
          <small>采纳前不会参与对话召回；若与既有记忆重叠，采纳时会自动合并更新原条目</small>
        </span>
      </div>
      {snapshot.candidates === null
        ? <p className="settings-observed-note" role="status">待确认记忆列表暂时读不出来。</p>
        : snapshot.candidates.length === 0
          ? <p className="settings-observed-note">当前没有待确认的自动记忆候选。</p>
          : snapshot.candidates.map((cand) => <div className="settings-observed-card settings-memory-item" key={cand.candidateId}>
            <p className="settings-memory-content">{cand.content}</p>
            <div className="settings-observed-row settings-memory-actions">
              <small>
                {`${MEMORY_CATEGORY_LABELS[cand.category]} · ${cand.source.label}`}
                {cand.conflictMemoryId === null ? '' : ` · 合并更新 ${cand.conflictMemoryId}`}
              </small>
              <button type="button" className="text-button" disabled={busy}
                aria-label={`采纳候选记忆 ${cand.candidateId}`}
                onClick={() => { void write({ action: 'candidate-accept', candidateId: cand.candidateId }) }}>
                {cand.conflictMemoryId === null ? '采纳' : '合并采纳'}
              </button>
              <button type="button" className="text-button danger-button" disabled={busy}
                aria-label={`丢弃候选记忆 ${cand.candidateId}`}
                onClick={() => { void write({ action: 'candidate-discard', candidateId: cand.candidateId }) }}>
                丢弃
              </button>
            </div>
          </div>)}
    </section>}

    <section className="settings-observed-group settings-observed-card" aria-label="对话时召回记忆">
      <div className="settings-observed-row">
        <span className="settings-row-text">
          <strong>对话时召回记忆</strong>
          <small>发送前从本机记忆与知识库检索相关条目，随消息一起交给模型；索引只在本机</small>
        </span>
        <button type="button" role="switch"
          className={`switch-pill${settings.recallEnabled ? ' active' : ''}`}
          aria-label="切换 对话时召回记忆"
          aria-checked={settings.recallEnabled}
          disabled={busy}
          onClick={() => { void write({ action: 'settings-update', recallEnabled: !settings.recallEnabled }) }} />
      </div>
    </section>

    <section className="settings-observed-group settings-observed-card" aria-label="记忆提炼模型">
      <div className="settings-observed-row">
        <span className="settings-row-text">
          <strong>记忆提炼使用的模型</strong>
          <small>建议用响应快、成本低的模型</small>
        </span>
        {modelDraft === null
          ? <button type="button" className="text-button" disabled={busy}
            aria-label="修改 记忆提炼使用的模型"
            onClick={() => setModelDraft(settings.distillModel)}>
            {distillModelLabel(settings.distillModel)}
          </button>
          : <label className="settings-inline-input">
            <input type="text" value={modelDraft} aria-label="记忆提炼模型"
              onChange={(event) => setModelDraft(event.currentTarget.value)} />
            <button type="button" className="text-button" disabled={busy || modelDraft.trim() === ''}
              aria-label="保存记忆提炼模型"
              onClick={() => {
                const value = modelDraft.trim() === 'Sage 标准' ? 'sage-standard' : modelDraft.trim()
                void write({ action: 'settings-update', distillModel: value }).then(() => setModelDraft(null))
              }}>
              保存
            </button>
            <button type="button" className="text-button" disabled={busy}
              aria-label="取消修改记忆提炼模型" onClick={() => setModelDraft(null)}>
              取消
            </button>
          </label>}
      </div>
    </section>

    {groups.map((group) => <section className="settings-observed-group settings-memory-group" key={group.category}
      aria-label={group.label}>
      <div className="settings-observed-row">
        <h3>{group.label} · {group.rows.length}</h3>
        {creatingCategory === group.category
          ? null
          : <button type="button" className="text-button" disabled={busy}
            aria-label={`添加记忆 ${group.label}`}
            onClick={() => { setCreatingCategory(group.category); setCreateDraft('') }}>
            + 添加记忆
          </button>}
      </div>
      {creatingCategory === group.category
        ? <label className="settings-inline-input settings-memory-edit">
          <input type="text" value={createDraft} placeholder="输入要记住的事实或偏好…" aria-label={`新建记忆内容 ${group.label}`}
            onChange={(event) => setCreateDraft(event.currentTarget.value)} />
          <button type="button" className="text-button" disabled={busy || createDraft.trim() === ''}
            aria-label={`保存新建记忆 ${group.label}`}
            onClick={() => {
              void write({ action: 'item-create', category: group.category, content: createDraft.trim() }).then(() => {
                setCreatingCategory(null)
                setCreateDraft('')
              })
            }}>
            保存
          </button>
          <button type="button" className="text-button" disabled={busy}
            aria-label="取消新建记忆" onClick={() => { setCreatingCategory(null); setCreateDraft('') }}>
            取消
          </button>
        </label>
        : null}
      {group.rows.map((item) => <div className="settings-observed-card settings-memory-item" key={item.memoryId}>
        {editingId === item.memoryId
          ? <label className="settings-inline-input settings-memory-edit">
            <input type="text" value={editDraft} aria-label={`修改记忆 ${item.memoryId}`}
              onChange={(event) => setEditDraft(event.currentTarget.value)} />
            <button type="button" className="text-button" disabled={busy || editDraft.trim() === ''}
              aria-label="保存记忆修改"
              onClick={() => { void write({ action: 'item-update', memoryId: item.memoryId, content: editDraft.trim() }).then(() => { setEditingId(null); setEditDraft('') }) }}>
              保存
            </button>
            <button type="button" className="text-button" disabled={busy}
              aria-label="取消记忆修改" onClick={() => { setEditingId(null); setEditDraft('') }}>
              取消
            </button>
          </label>
          : <>
            <p className="settings-memory-content">{item.content}</p>
            <div className="settings-observed-row settings-memory-actions">
              <small>{sourceLine(item)}</small>
              <button type="button" className="text-button" disabled={busy}
                aria-label={`修改记忆 ${item.memoryId}`}
                onClick={() => { setEditingId(item.memoryId); setEditDraft(item.content) }}>
                修改
              </button>
              {armed === `forget:${item.memoryId}`
                ? <>
                  <button type="button" className="text-button danger-button" disabled={busy}
                    aria-label={`确认忘掉记忆 ${item.memoryId}`}
                    onClick={() => { setArmed(null); void write({ action: 'item-remove', memoryId: item.memoryId }) }}>
                    确认忘掉
                  </button>
                  <button type="button" className="text-button" disabled={busy}
                    aria-label={`取消忘掉记忆 ${item.memoryId}`}
                    onClick={() => setArmed(null)}>
                    取消
                  </button>
                </>
                : <button type="button" className="text-button danger-button" disabled={busy}
                  aria-label={`忘掉记忆 ${item.memoryId}`}
                  onClick={() => setArmed(`forget:${item.memoryId}`)}>
                  忘掉
                </button>}
            </div>
          </>}
      </div>)}
      {group.rows.length === 0
        ? <p className="settings-observed-note">这一组还没有记忆。</p>
        : null}
    </section>)}

    {snapshot.proposals === undefined ? null : <section className="settings-observed-group settings-observed-card" aria-label="经验提案">
      <div className="settings-observed-row">
        <span className="settings-row-text">
          <strong>经验提案</strong>
          <small>来自编排页的失败聚类草案；草案不参与对话召回，晋级需要 A03 回归证据引用。</small>
        </span>
      </div>
      {snapshot.proposals === null
        ? <p className="settings-observed-note" role="status">提案账本读不出来；这不代表没有提案。</p>
        : snapshot.proposals.length === 0
          ? <p className="settings-observed-note">还没有提案。</p>
          : snapshot.proposals.map((proposal) => <div className="settings-observed-card settings-memory-item" key={proposal.proposalId}>
            <p className="settings-memory-content">{proposal.content}</p>
            <div className="settings-observed-row settings-memory-actions">
              <small>
                {proposal.status === 'draft' ? '草案' : proposal.status === 'promoted' ? `已晋级${proposal.promotedMemoryId === null ? '' : ` → ${proposal.promotedMemoryId}`}` : '已丢弃'}
                {` · ${proposal.clusterKey}`}
                {proposal.regressionEvidenceRef === null ? '' : ` · 回归证据 ${proposal.regressionEvidenceRef}`}
              </small>
            </div>
            {proposal.status !== 'draft' ? null : <label className="settings-inline-input settings-memory-edit">
              <input type="text" placeholder="docs/eval/runs/<run>.json" aria-label={`回归证据 ${proposal.proposalId}`}
                value={evidenceRefs[proposal.proposalId] ?? ''}
                onChange={(event) => setEvidenceRefs({ ...evidenceRefs, [proposal.proposalId]: event.currentTarget.value })} />
              <button type="button" className="text-button" disabled={busy || (evidenceRefs[proposal.proposalId] ?? '').trim() === ''}
                aria-label={`批准晋级 ${proposal.proposalId}`}
                onClick={() => { void write({ action: 'proposal-promote', proposalId: proposal.proposalId, regressionEvidenceRef: (evidenceRefs[proposal.proposalId] ?? '').trim() }) }}>
                批准晋级
              </button>
              {armed === `discard:${proposal.proposalId}`
                ? <>
                  <button type="button" className="text-button danger-button" disabled={busy}
                    aria-label={`确认丢弃提案 ${proposal.proposalId}`}
                    onClick={() => { setArmed(null); void write({ action: 'proposal-discard', proposalId: proposal.proposalId }) }}>
                    确认丢弃
                  </button>
                  <button type="button" className="text-button" disabled={busy}
                    aria-label={`取消丢弃提案 ${proposal.proposalId}`}
                    onClick={() => setArmed(null)}>
                    取消
                  </button>
                </>
                : <button type="button" className="text-button danger-button" disabled={busy}
                  aria-label={`丢弃提案 ${proposal.proposalId}`}
                  onClick={() => setArmed(`discard:${proposal.proposalId}`)}>
                  丢弃
                </button>}
            </label>}
          </div>)}
    </section>}

    {notice !== null ? <p className="settings-observed-note" role="alert">{notice}</p> : null}
    <p className="settings-observed-note">工作区专属的约定写在工作区规则里，不进入个人记忆。企业账号下，个人记忆只有本人可见。对话中的「记住/忘掉」指令与提炼流程尚未接入；请在本页直接管理条目。</p>
  </section>
}
