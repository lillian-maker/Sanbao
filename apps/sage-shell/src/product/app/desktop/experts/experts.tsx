import { EXPERT_PRESET_BUNDLES } from '../../../experts/expert-skill-bundles.js'
import { deriveExpertDeliverableWorkflow, type ExpertDeliverableWorkflow } from '../../../commerce/overseas-commerce-engine.js'
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

import { EXPERT_REGISTRY, type ExpertRecord } from '../../../expert-registry.generated.js'
import { createDesktopKnowledgeBase, type DesktopReadoutKnowledge } from '../client/client.js'
import { readDesktopMcpServers, type DesktopMcpServer } from '../extensions/mcp-actions.js'
import { explainRefusal } from '../ui/reason-copy.js'
import { fetchCustomExperts, postExpertDirectory, type CustomExpertEntry } from './expert-directory.js'
import { buildExpertKnowledgePanelModel, resolveActiveExpertKnowledgeBaseIds } from './expert-kb-bridge.js'
import { ExpertKnowledgePanel } from './expert-knowledge-panel.js'
import { EXPERT_RUNTIME_LABEL, expertRuntimeState, type DesktopExpertRoster } from './expert-runtime-state.js'
import { isMgtAdvisoryRef } from '../../../experts/mgt-advisory.js'
import { DESKTOP_COPY } from '../ui/copy-catalog.js'
import { Icon } from '../ui/icons.js'

const KIND_LABEL: Record<ExpertRecord['roleKind'], string> = { MGT: '管理身份', AGT: '岗位专家' }

// Frame 28: the profile keeps 资料概览 as the landing tab and puts the registry's group relations
// on the same page, instead of sending the reader back out to the standalone 协作网络 page.
const PROFILE_TABS = [
  { id: 'overview', label: '资料概览' },
  { id: 'network', label: '协作网络' },
] as const
type ProfileTab = (typeof PROFILE_TABS)[number]['id']

export interface ExpertsPageProps {
  /** Option B: clicking 对话 on an expert card or profile view pre-fills the composer draft and
   *  navigates to 新任务, reusing the real session send flow. When omitted (e.g. isolated unit
   *  mounts), the control stays disabled and references #expert-catalogue-note. */
  readonly onStartChat?: (expert: ExpertRecord, promptText: string, agentPreset?: string, boundBaseIds?: readonly string[]) => void
  readonly onStartDeliverableWorkflow?: (expert: ExpertRecord, workflow: ExpertDeliverableWorkflow) => void
  readonly onOpenTeams?: () => void
  readonly onOpenNetwork?: () => void
  readonly onCreateExpert?: () => void
  /** A09 D21: the live preset roster behind the 可运行/仅目录/未核验 marker; absent keeps 未核验. */
  readonly expertRoster?: DesktopExpertRoster
  readonly readoutKnowledge?: DesktopReadoutKnowledge
  readonly mcpServers?: readonly DesktopMcpServer[]
  readonly onKnowledgeChanged?: () => void
  readonly onOpenConnectorSetup?: (baseId: string) => void
}

function splitTraits(personality: string): readonly string[] {
  return personality
    .split(/[、，,/\s]+/u)
    .map((item) => item.trim())
    .filter((item) => item !== '')
}

export function buildExpertAssignmentPrompt(expert: ExpertRecord): string {
  const bundle = EXPERT_PRESET_BUNDLES[expert.id]
  const skillSuffix = bundle !== undefined && bundle.coreSkills.length > 0
    ? `（推荐挂载专属技能包 [${bundle.presetId}]：${bundle.coreSkills.slice(0, 4).join('、')}）`
    : ''
  return `请以「${expert.title}（${expert.alias}）」的岗位职责协助我：${expert.mission}。请先帮我梳理目标、可用资源与关键约束，并列出下一步需要确认的取舍。${skillSuffix}`
}

// Catalogue metadata is not an active Preset, organization membership or execution grant.
export function ExpertsPage({ onStartChat, onStartDeliverableWorkflow, onOpenTeams, onOpenNetwork, onCreateExpert, expertRoster, readoutKnowledge, mcpServers, onKnowledgeChanged, onOpenConnectorSetup }: ExpertsPageProps = {}): ReactNode {
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<'all' | ExpertRecord['roleKind'] | 'custom'>('all')
  const [domain, setDomain] = useState('all')
  const [selectedExpertId, setSelectedExpertId] = useState<string | null>(null)
  const [profileTab, setProfileTab] = useState<ProfileTab>('overview')
  const [createNoticeOpen, setCreateNoticeOpen] = useState(false)
  const [customExperts, setCustomExperts] = useState<readonly CustomExpertEntry[]>([])
  const [customEditing, setCustomEditing] = useState(false)
  const [customEditDraft, setCustomEditDraft] = useState<{ readonly name: string; readonly role: string; readonly duty: string }>({ name: '', role: '', duty: '' })
  const [customBusy, setCustomBusy] = useState(false)
  const [customNotice, setCustomNotice] = useState<string | null>(null)
  const [loadedMcpServers, setLoadedMcpServers] = useState<readonly DesktopMcpServer[]>([])
  const [kbNotice, setKbNotice] = useState<string | null>(null)
  const createRootRef = useRef<HTMLDivElement>(null)
  const createTriggerRef = useRef<HTMLButtonElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (selectedExpertId === null || mcpServers !== undefined || readoutKnowledge?.state !== 'read') return
    let active = true
    void readDesktopMcpServers().then((cat) => {
      if (active && cat.state === 'read') setLoadedMcpServers(cat.servers)
    })
    return () => { active = false }
  }, [selectedExpertId, mcpServers, readoutKnowledge])

  useEffect(() => {
    let live = true
    void fetchCustomExperts().then((rows) => {
      if (!live) return
      // 同值短路：空目录不触发重渲染，避免测试与运行期的无效更新。
      setCustomExperts((current) => current.length === rows.length
        && current.every((entry, index) => entry.expertId === rows[index]?.expertId) ? current : rows)
    })
    return () => { live = false }
  }, [])

  useEffect(() => {
    if (!createNoticeOpen) return
    const handleOutside = (event: Event) => {
      if (event.target instanceof Node && !createRootRef.current?.contains(event.target)) {
        setCreateNoticeOpen(false)
      }
    }
    const handleKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setCreateNoticeOpen(false)
        createTriggerRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', handleOutside)
    document.addEventListener('click', handleOutside)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('pointerdown', handleOutside)
      document.removeEventListener('click', handleOutside)
      document.removeEventListener('keydown', handleKey)
    }
  }, [createNoticeOpen])

  // 自建专家是目录条目（USR- id，expert-directory store），与内置注册表分开持久化但同页可查。
  // 映射到 ExpertRecord 只为复用卡片/资料渲染；avatar 留空走首字兜底，不借用他人形象。
  const customRecords: readonly ExpertRecord[] = customExperts.map((entry) => ({
    id: entry.expertId,
    roleKind: 'AGT',
    group: entry.group,
    alias: entry.name,
    title: entry.role,
    mission: entry.duty,
    personality: entry.style,
    avatar: '',
    designStatus: 'design_only',
  }))
  const customIds = new Set(customExperts.map((entry) => entry.expertId))
  const directoryExperts: readonly ExpertRecord[] = [...EXPERT_REGISTRY.experts, ...customRecords]

  const q = query.trim().toLocaleLowerCase()
  // 帧 31 「我创建的」: 自建专家（USR-，expert-directory store 持久化）是唯一真实归属维度；
  // 「共享给我」无共享模型，不渲染该筛选。
  const kindPool = directoryExperts.filter(expert =>
    kind === 'custom' ? customIds.has(expert.id) : kind === 'all' || expert.roleKind === kind)
  // 经营域只对内置 AGT 有定义（MGT 的 group 为 null，自建专家的 group 是用户声明值，
  // 两者都不进入域选项，避免把声明值当成注册表域）。
  const isRegistryDomainExpert = (expert: ExpertRecord) =>
    expert.roleKind === 'AGT' && expert.group !== null && !customIds.has(expert.id)
  const domainOptions = kindPool.reduce<readonly { readonly group: string; readonly count: number }[]>((acc, expert) => {
    if (!isRegistryDomainExpert(expert)) return acc
    const existing = acc.find((item) => item.group === expert.group)
    return existing === undefined
      ? [...acc, { group: expert.group!, count: 1 }]
      : acc.map((item) => item.group === expert.group ? { ...item, count: item.count + 1 } : item)
  }, [])
  const experts = kindPool.filter(expert => {
    // 选中具体经营域时只保留该域的注册表 AGT：管理身份与自建专家不属于任何域，如实隐藏。
    if (domain !== 'all' && !(isRegistryDomainExpert(expert) && expert.group === domain)) return false
    return [expert.id, expert.alias, expert.title, expert.mission, expert.group, expert.personality]
      .some(value => value?.toLocaleLowerCase().includes(q))
  })
  const managers = directoryExperts.filter((expert) => expert.roleKind === 'MGT').length
  const agents = directoryExperts.filter((expert) => expert.roleKind === 'AGT').length
  const total = directoryExperts.length
  const builtinTotal = EXPERT_REGISTRY.counts.total
  // 分节顺序取过滤后列表的首次出现序：注册表顺序即 管理身份 → 经营域 → 自建专家。
  const expertSections = experts.reduce<readonly { readonly label: string; readonly members: readonly ExpertRecord[] }[]>((acc, expert) => {
    const label = customIds.has(expert.id) ? '自建专家' : expert.group ?? '管理身份'
    const existing = acc.find((section) => section.label === label)
    return existing === undefined
      ? [...acc, { label, members: [expert] }]
      : acc.map((section) => section.label === label ? { ...section, members: [...section.members, expert] } : section)
  }, [])
  const filters = [
    { kind: 'all', label: `全部 ${total}` },
    { kind: 'MGT', label: `管理身份 ${managers}` },
    { kind: 'AGT', label: `岗位专家 ${agents}` },
    { kind: 'custom', label: `我创建的 ${customExperts.length}` },
  ] as const

  const selectedExpert = selectedExpertId === null
    ? undefined
    : directoryExperts.find((entry) => entry.id === selectedExpertId)

  if (selectedExpert !== undefined) {
    const traits = splitTraits(selectedExpert.personality)
    const promptText = buildExpertAssignmentPrompt(selectedExpert)
    const selectedBoundKbIds = resolveActiveExpertKnowledgeBaseIds(selectedExpert.id, readoutKnowledge)
    const kbModel = buildExpertKnowledgePanelModel(selectedExpert.id, readoutKnowledge, mcpServers ?? loadedMcpServers)
    // Same "group relation" the registry declares: peers share an 经营域; MGT seats carry no group.
    const peers = directoryExperts.filter(peer => peer.id !== selectedExpert.id
      && (selectedExpert.group === null ? peer.roleKind === 'MGT' : peer.group === selectedExpert.group))
    return <section className="experts-page sg-profile-page" aria-label="专家">
      <header className="sg-pagehead">
        <nav className="sg-breadcrumbs" aria-label="面包屑">
          <button type="button" className="text-button sg-breadcrumb-back" aria-label="返回专家目录"
            onClick={() => { setProfileTab('overview'); setSelectedExpertId(null) }}>
            <Icon name="back" size={16} />专家
          </button>
          <Icon name="right" size={16} />
          <span aria-current="page">员工资料</span>
        </nav>
      </header>
      <div className="sg-profile-scroll">
        <div className="page-tabs" role="tablist" aria-label="员工资料视图">
          {PROFILE_TABS.map(tab => <button key={tab.id} type="button" role="tab" aria-selected={profileTab === tab.id}
            className={profileTab === tab.id ? 'active' : ''} onClick={() => setProfileTab(tab.id)}>{tab.label}</button>)}
        </div>
        {profileTab === 'network'
          ? <section className="sg-card" aria-label={`${selectedExpert.alias} 协作网络`}>
            <span className="sg-badge">协作网络</span>
            <h2>{selectedExpert.group === null ? '管理身份同事' : `${selectedExpert.group} · 同事`}</h2>
            <p>同组关系来自注册表的分组字段；这不代表运行时协作，也不代表已交办任务。</p>
            <div className="sg-divider" />
            <ul className="sg-profile-list" aria-label="协作网络同事">
              {peers.map((peer, position) => <li key={peer.id}>
                <span>{String(position + 1).padStart(2, '0')}</span>
                <div><strong>{peer.title}</strong><p>{`${peer.alias} · ${KIND_LABEL[peer.roleKind]}`}</p></div>
                <button type="button" className="text-button" aria-label={`切换到 ${peer.alias} 的资料`}
                  onClick={() => { setProfileTab('overview'); setSelectedExpertId(peer.id) }}>资料</button>
              </li>)}
            </ul>
          </section>
          : <>
        <section className="sg-profile-hero" aria-label={`${selectedExpert.alias} 资料概览`}>
          {customIds.has(selectedExpert.id)
            ? <span className="expert-avatar-initial expert-avatar-initial--128" aria-hidden="true">{selectedExpert.alias.slice(0, 1)}</span>
            : <img className="expert-avatar sg-avatar--128" src={selectedExpert.avatar} alt={selectedExpert.alias} width={128} height={128} />}
          <div className="sg-profile-identity">
            <p className="sg-profile-kicker">{customIds.has(selectedExpert.id) ? '自建专家' : KIND_LABEL[selectedExpert.roleKind]}{selectedExpert.group === null || customIds.has(selectedExpert.id) ? '' : ` · ${selectedExpert.group}`}</p>
            <span className="sg-tag expert-runtime-tag" data-runtime-state={expertRuntimeState(selectedExpert.id, expertRoster)}>{EXPERT_RUNTIME_LABEL[expertRuntimeState(selectedExpert.id, expertRoster)]}</span>
            {isMgtAdvisoryRef(selectedExpert.id) ? <span className="sg-tag" data-mgt-advisory="true">{DESKTOP_COPY.experts.mgtAdvisoryBadge}</span> : null}
            <h1>{selectedExpert.title}</h1>
            <p className="sg-profile-name">{selectedExpert.alias}</p>
            <div className="sg-traits" aria-label="工作风格">
              {traits.map((trait) => <span key={trait} className="sg-tag">{trait}</span>)}
            </div>
          </div>
          <button type="button" className="sg-button"
            aria-label={`与 ${selectedExpert.alias} 对话`}
            aria-describedby="expert-catalogue-note"
            disabled={onStartChat === undefined}
            onClick={() => onStartChat?.(selectedExpert, promptText, EXPERT_PRESET_BUNDLES[selectedExpert.id]?.presetId, ...(selectedBoundKbIds.length === 0 ? [] : [selectedBoundKbIds]))}>
            <Icon name="chat" size={18} />对话
          </button>
          {customIds.has(selectedExpert.id)
            ? <div className="page-tools">
              <button type="button" className="text-button" aria-label={`编辑自建专家 ${selectedExpert.alias}`} disabled={customBusy}
                onClick={() => {
                  setCustomEditDraft({ name: selectedExpert.alias, role: selectedExpert.title, duty: selectedExpert.mission })
                  setCustomEditing((open) => !open)
                  setCustomNotice(null)
                }}>{customEditing ? '取消编辑' : '编辑资料'}</button>
              <button type="button" className="text-button danger-button" aria-label={`删除自建专家 ${selectedExpert.alias}`} disabled={customBusy}
                onClick={() => {
                  setCustomBusy(true)
                  setCustomNotice(null)
                  void postExpertDirectory('/.sage/experts', { action: 'remove', expertId: selectedExpert.id }).then(async (res) => {
                    setCustomBusy(false)
                    if (res.state === 'saved') {
                      const rows = await fetchCustomExperts()
                      setCustomExperts(rows)
                      setSelectedExpertId(null)
                    } else {
                      setCustomNotice(res.message ?? '删除未完成：该专家可能仍被团队引用。')
                    }
                  }).catch(() => { setCustomBusy(false); setCustomNotice('删除未完成。') })
                }}>删除专家</button>
            </div>
            : null}
        </section>
        {customNotice !== null ? <p className="workspace-note" role="status">{customNotice}</p> : null}
        {customEditing && customIds.has(selectedExpert.id)
          ? <section className="sg-card" aria-label="编辑自建专家资料">
            <label className="new-matter-field">专家名称
              <input aria-label="编辑专家名称" value={customEditDraft.name}
                onChange={(event) => setCustomEditDraft((prev) => ({ ...prev, name: event.currentTarget.value }))} />
            </label>
            <label className="new-matter-field">岗位名称
              <input aria-label="编辑岗位名称" value={customEditDraft.role}
                onChange={(event) => setCustomEditDraft((prev) => ({ ...prev, role: event.currentTarget.value }))} />
            </label>
            <label className="new-matter-field">职责描述
              <textarea aria-label="编辑职责描述" rows={2} value={customEditDraft.duty}
                onChange={(event) => setCustomEditDraft((prev) => ({ ...prev, duty: event.currentTarget.value }))} />
            </label>
            <div className="page-tools">
              <button type="button" className="text-button" aria-label="保存自建专家修改"
                disabled={customBusy || customEditDraft.name.trim() === '' || customEditDraft.role.trim() === '' || customEditDraft.duty.trim() === ''}
                onClick={() => {
                  setCustomBusy(true)
                  setCustomNotice(null)
                  void postExpertDirectory('/.sage/experts', {
                    action: 'update',
                    expertId: selectedExpert.id,
                    name: customEditDraft.name.trim(),
                    role: customEditDraft.role.trim(),
                    duty: customEditDraft.duty.trim(),
                  }).then(async (res) => {
                    setCustomBusy(false)
                    if (res.state === 'saved') {
                      setCustomEditing(false)
                      setCustomExperts(await fetchCustomExperts())
                      setCustomNotice('已保存专家资料。')
                    } else {
                      setCustomNotice(res.message ?? '保存未完成。')
                    }
                  }).catch(() => { setCustomBusy(false); setCustomNotice('保存未完成。') })
                }}>保存修改</button>
            </div>
          </section>
          : null}
        <div className="sg-profile-layout">
          <div className="sg-mcp-v2">
          <section className="sg-card" aria-label="负责事项与工作方式">
            <h2>负责事项</h2>
            <p>{selectedExpert.mission}</p>
            {EXPERT_PRESET_BUNDLES[selectedExpert.id] !== undefined
              ? <>
                <div className="sg-divider" />
                <h2>岗位 Preset 与专属垂类技能包（{EXPERT_PRESET_BUNDLES[selectedExpert.id]!.presetId}）</h2>
                <div className="sg-traits" aria-label="专属技能包">
                  {EXPERT_PRESET_BUNDLES[selectedExpert.id]!.coreSkills.map((sk) => <button key={sk} type="button" className="sg-tag text-button" aria-label={`选用专家技能 ${sk}`} disabled={onStartChat === undefined} onClick={() => onStartChat?.(selectedExpert, `[/skill:${sk}] ${promptText}`, EXPERT_PRESET_BUNDLES[selectedExpert.id]?.presetId, ...(selectedBoundKbIds.length === 0 ? [] : [selectedBoundKbIds]))}>{sk}</button>)}
                </div>
              </>
              : null}
            {customIds.has(selectedExpert.id)
              ? (() => {
                  const entry = customExperts.find((item) => item.expertId === selectedExpert.id)
                  const skills = entry?.skills ?? []
                  const tools = entry?.tools ?? []
                  const knowledge = entry?.knowledge ?? ''
                  const hasAny = skills.length > 0 || tools.length > 0 || knowledge.trim() !== ''
                  return !hasAny ? null : <>
                    {skills.length === 0 ? null : <>
                      <div className="sg-divider" />
                      <h2>自建技能</h2>
                      <div className="sg-traits" aria-label="自建技能">
                        {skills.map((sk) => <span key={sk} className="sg-tag">{sk}</span>)}
                      </div>
                    </>}
                    {tools.length === 0 ? null : <>
                      <div className="sg-divider" />
                      <h2>工具与连接</h2>
                      <div className="sg-traits" aria-label="工具与连接">
                        {tools.map((tool) => <span key={tool} className="sg-tag">{tool}</span>)}
                      </div>
                    </>}
                    {knowledge.trim() === '' ? null : <>
                      <div className="sg-divider" />
                      <h2>知识范围</h2>
                      <p>{knowledge}</p>
                    </>}
                    <small className="sg-help">以上为创建时声明的内容；工具与知识范围不代表已授予的运行时能力。</small>
                  </>
                })()
              : null}
            <div className="sg-divider" />
            <h2>工作方式</h2>
            <ul className="sg-profile-list">
              <li><span>01</span><div><strong>先明确目标与边界</strong><p>先确认目标、约束与可用资料，再组织需要讨论的事项。</p></div></li>
              <li><span>02</span><div><strong>让依据与取舍清晰可见</strong><p>保留关键信息来源，将假设、依据与待确认内容分开呈现。</p></div></li>
              <li><span>03</span><div><strong>形成便于继续推进的结果</strong><p>用结论、备选方案和下一步清单组织交付内容。</p></div></li>
            </ul>
            <small className="sg-help">工作方式为资料页内容设计说明，实际进展以任务和交付物为准。</small>
          </section>
          {readoutKnowledge?.state === 'read'
            ? <>
              <ExpertKnowledgePanel
                expertId={selectedExpert.id}
                bindings={kbModel.bindings}
                availableBases={kbModel.availableBases}
                onToggleBinding={(baseId, enabled) => {
                  const cur = kbModel.bindings.find((b) => b.baseId === baseId)
                  setKbNotice(null)
                  void createDesktopKnowledgeBase({
                    kind: 'expert-binding-set',
                    expertId: selectedExpert.id,
                    baseId,
                    role: cur?.role ?? 'secondary',
                    enabled,
                    ...(cur?.origin === undefined ? {} : { origin: cur.origin }),
                  }).then((outcome) => {
                    if (outcome.ok) onKnowledgeChanged?.()
                    else setKbNotice(explainRefusal('专家知识库绑定未生效', outcome.code ?? 'knowledge-store-unavailable'))
                  })
                }}
                onAddBinding={(baseId, role) => {
                  setKbNotice(null)
                  void createDesktopKnowledgeBase({
                    kind: 'expert-binding-set',
                    expertId: selectedExpert.id,
                    baseId,
                    role,
                    enabled: true,
                    origin: 'user',
                  }).then((outcome) => {
                    if (outcome.ok) onKnowledgeChanged?.()
                    else setKbNotice(explainRefusal('添加专家知识库绑定未生效', outcome.code ?? 'knowledge-store-unavailable'))
                  })
                }}
                onRemoveBinding={(baseId) => {
                  setKbNotice(null)
                  void createDesktopKnowledgeBase({ kind: 'expert-binding-remove', expertId: selectedExpert.id, baseId })
                    .then((outcome) => {
                      if (outcome.ok) onKnowledgeChanged?.()
                      else setKbNotice(explainRefusal('移除专家知识库绑定未生效', outcome.code ?? 'knowledge-store-unavailable'))
                    })
                }}
                {...(onOpenConnectorSetup === undefined ? {} : { onOpenConnectorSetup })}
              />
              {kbNotice !== null ? <p className="page-note" role="status">{kbNotice}</p> : null}
            </>
            : null}
          </div>
          <aside className="sg-card sg-assignment-card" aria-label="交办示例">
            <span className="sg-badge">交办示例</span>
            <h2>从一个具体目标开始</h2>
            <p>准备好目标、时间范围和资源约束，可以让首次对话更聚焦。</p>
            <div className="sg-assignment-prompt">{promptText}</div>
            <button type="button" className="sg-button"
              aria-label={`填入 ${selectedExpert.alias} 交办示例并对话`}
              disabled={onStartChat === undefined}
              onClick={() => onStartChat?.(selectedExpert, promptText, EXPERT_PRESET_BUNDLES[selectedExpert.id]?.presetId, ...(selectedBoundKbIds.length === 0 ? [] : [selectedBoundKbIds]))}>
              <Icon name="chat" size={18} />对话
            </button>
            {(() => {
              const wf = deriveExpertDeliverableWorkflow(selectedExpert)
              return <div className="sg-deliverable-workflow" aria-label="专属交付物工作流">
                <div className="sg-divider" />
                <span className="sg-badge">标准交付物：{wf.deliverableName}</span>
                <h2>{wf.planTitle}</h2>
                <ul className="sg-profile-list">
                  {wf.planSteps.map((st, idx) => <li key={idx}><span>{`0${String(idx + 1)}`}</span><div><p>{st}</p></div></li>)}
                </ul>
                <button type="button" className="text-button"
                  aria-label={`生成 ${selectedExpert.alias} 计划与模板`}
                  disabled={onStartChat === undefined && onStartDeliverableWorkflow === undefined}
                  onClick={() => {
                    if (onStartDeliverableWorkflow !== undefined) {
                      onStartDeliverableWorkflow(selectedExpert, wf)
                      return
                    }
                    onStartChat?.(selectedExpert, `${promptText}\n\n【标准三步计划：${wf.planTitle}】\n${wf.planSteps.join('\n')}\n\n【交付物模板：${wf.deliverableName}】\n${wf.deliverableTemplate}`)
                  }}>
                  生成三步计划与模板
                </button>
              </div>
            })()}
            <p id="expert-catalogue-note" className="sg-help">员工形象用于识别身份，实际工作进展以任务和交付物为准。</p>
          </aside>
        </div>
          </>}
      </div>
    </section>
  }

  return <section className="experts-page" aria-label="专家">
    <header className="experts-header sg-heading-row">
      <div>
        <h1>专家</h1>
        <p>了解每位同事的负责事项与工作方式。</p>
      </div>
      <div className="experts-header-actions" ref={createRootRef}>
        <span className="experts-count">内置专家 {builtinTotal}{customExperts.length === 0 ? '' : ` · 自建 ${customExperts.length}`}</span>
        {onOpenTeams === undefined ? null
          : <button type="button" className="text-button" aria-label="专家团队" onClick={onOpenTeams}>团队</button>}
        {onOpenNetwork === undefined ? null
          : <button type="button" className="text-button" aria-label="专家协作网络" onClick={onOpenNetwork}>协作网络</button>}
        <button ref={createTriggerRef} type="button" className="sg-create"
          aria-label="新建专家" aria-expanded={createNoticeOpen} aria-controls="expert-create-notice"
          aria-describedby="expert-catalogue-note"
          onClick={() => setCreateNoticeOpen((open) => !open)}
          onKeyDown={(event: KeyboardEvent<HTMLButtonElement>) => {
            if (event.key === 'Escape' && createNoticeOpen) {
              event.preventDefault()
              setCreateNoticeOpen(false)
            }
          }}>
          <Icon name="plus" size={18} />新建专家
        </button>
        {createNoticeOpen
          ? <section className="sg-popover" id="expert-create-notice" role="status" aria-label="新建专家说明">
            <strong>{onCreateExpert === undefined ? '暂未开放' : '打开七步向导'}</strong>
            <p>{onCreateExpert === undefined
              ? '可先与内置专家对话。'
              : '七步向导可走查完整流程。'}</p>
            {onCreateExpert === undefined ? null
              : <button type="button" className="text-button" aria-label="前往新建专家向导" onClick={onCreateExpert}>前往向导</button>}
          </section>
          : null}
      </div>
    </header>
    <div className="experts-tools sg-toolbar">
      <div className="experts-filters sg-tabs" role="group" aria-label="专家类别">
        {filters.map(filter => <button key={filter.kind} type="button" className="text-button"
          aria-pressed={kind === filter.kind}
          onClick={() => { setKind(filter.kind); if (filter.kind === 'MGT' || filter.kind === 'custom') setDomain('all') }}>{filter.label}</button>)}
      </div>
      <div className="experts-tools-side">
        <label className="experts-search sg-input-wrap">
        <span className="sg-sr-only">搜索专家</span>
        <Icon name="search" size={18} />
        <input ref={searchInputRef} type="search" aria-label="搜索专家" placeholder="搜索名称、岗位或使命"
          value={query} onChange={event => setQuery(event.currentTarget.value)} />
        </label>
        {/* 域筛选排在搜索之后进 tab 序（视觉上仍在左侧，靠 CSS order），保持既有键盘契约。 */}
        {domainOptions.length === 0 ? null
          : <select className="experts-domain-filter" aria-label="按经营域筛选" value={domain}
            onChange={(event) => setDomain(event.target.value)}>
            <option value="all">全部经营域</option>
            {domainOptions.map((item) => <option key={item.group} value={item.group}>{item.group}（{item.count}）</option>)}
          </select>}
      </div>
    </div>
    <section className="usage-card" aria-label="Sage 助手">
      <h2>不确定找谁？先找 Sage 助手</h2>
      <p>写下目标，帮你拆解任务再找对应专家一起做。</p>
    </section>
    <p id="expert-catalogue-note" className="expert-catalogue-note sg-directory-note">
      <Icon name="info" size={16} />
      <span>{DESKTOP_COPY.experts.directorySubtitle}</span>
    </p>
    <p className="experts-result-count" role="status" aria-live="polite">显示 {experts.length} 位专家</p>
    {experts.length === 0
      ? <div className="experts-empty sg-empty">
        <Icon name="search" size={32} />
        <h3>没有匹配的专家</h3>
        <p>试试其他名称、岗位或使命。</p>
        <button type="button" className="text-button sg-button-secondary"
          aria-label="清空搜索" onClick={() => { setQuery(''); setKind('all') }}>清空搜索</button>
      </div>
      : <div className="experts-sections" aria-label="专家目录">
        {expertSections.map((section, sectionIndex) => <section key={section.label} className="experts-group" aria-label={section.label}>
          <h2 className="experts-group-title">{section.label}<span className="extensions-count">{section.members.length}</span></h2>
          <ul className="experts-grid sg-employee-grid" aria-label={`${section.label}专家`}>
        {sectionIndex === 0
          ? <li className="expert-create-card" hidden>
            <button type="button" className="expert-create-button" disabled aria-label="新建专家" aria-describedby="expert-catalogue-note" tabIndex={-1}>
              <span className="expert-create-icon" aria-hidden="true"><Icon name="plus" size={18} /></span>
              <strong>新建专家</strong>
              <span>{DESKTOP_COPY.common.comingSoon}</span>
            </button>
          </li>
          : null}
        {section.members.map(expert => {
          const traits = splitTraits(expert.personality)
          return <li className="expert-card sg-employee-card" key={expert.id} data-expert-id={expert.id} data-role-kind={expert.roleKind}
            onClick={(event) => {
              // 卡片主体进入资料页；卡内按钮（对话、头像）各有自己的动作，不重复触发。
              if ((event.target as HTMLElement).closest('button, a, input, select, textarea, [role="button"], [role="link"]') !== null) return
              setProfileTab('overview'); setSelectedExpertId(expert.id)
            }}>
            <div className="sg-identity">
              <button type="button" className="sg-avatar sg-avatar--88"
                aria-label={`查看${expert.alias}资料`}
                onClick={() => { setProfileTab('overview'); setSelectedExpertId(expert.id) }}>
                {customIds.has(expert.id)
                  ? <span className="expert-avatar-initial" aria-hidden="true">{expert.alias.slice(0, 1)}</span>
                  : <img className="expert-avatar" src={expert.avatar} alt="" width={88} height={88} />}
              </button>
              <div className="sg-identity-text">
                <h2 className="expert-role-heading">{expert.title}</h2>
                <div className="expert-alias sg-employee-name">{expert.alias}</div>
                <span className="expert-title sg-sr-only">{customIds.has(expert.id) ? '自建专家' : KIND_LABEL[expert.roleKind]} · {expert.title}</span>
                <span className="sg-tag">{customIds.has(expert.id)
                  ? `自建专家${expert.group === null ? '' : ` · ${expert.group}`}`
                  : expert.group === null ? `管理身份 · 组织` : `经营域 · ${expert.group}`}</span>
                <span className="sg-tag expert-runtime-tag" data-runtime-state={expertRuntimeState(expert.id, expertRoster)}>{EXPERT_RUNTIME_LABEL[expertRuntimeState(expert.id, expertRoster)]}</span>
              </div>
            </div>
            <p className="expert-mission sg-mission">{expert.mission}</p>
            <div className="expert-personality sg-traits" aria-label="工作风格">
              {traits.map((trait) => <span key={trait} className="sg-tag">{trait}</span>)}
            </div>
            <div className="expert-actions">
              <button type="button" className="sg-button"
                disabled={onStartChat === undefined}
                aria-label={`与 ${expert.alias} 对话`}
                aria-describedby="expert-catalogue-note"
                onClick={() => {
                  const ids = resolveActiveExpertKnowledgeBaseIds(expert.id, readoutKnowledge)
                  onStartChat?.(expert, buildExpertAssignmentPrompt(expert), EXPERT_PRESET_BUNDLES[expert.id]?.presetId, ...(ids.length === 0 ? [] : [ids]))
                }}>
                <Icon name="chat" size={18} />对话
              </button>
            </div>
          </li>
        })}
          </ul>
        </section>)}
      </div>}
  </section>
}
