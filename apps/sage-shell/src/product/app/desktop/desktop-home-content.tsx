import { useState, type ReactNode } from 'react'
import { EXPERT_REGISTRY, type ExpertRecord } from './expert-registry.generated.js'
import { buildExpertAssignmentPrompt } from './experts.js'
import { Icon, TreeStamp } from './icons.js'

export type Page = '新任务' | '通用' | '搜索' | '工作区' | '专家' | '知识中心' | '协作' | '站点' | '自动化' | '扩展' | '账号与设置' | '移动端' | '运行模式'
export type WorkspaceSummaryCard = { readonly bound: true; readonly title: string; readonly path: string } | { readonly bound: false }

export function HomeContent({ navigate, suggest, workspace, availableWorkspaces = [], boundWorkspaceId, onSelectWorkspace, resumableMatters = [], onResumeMatter, onPickExpert, taskMode = '编程', credentialStatus, onConfigureModels }: {
  readonly navigate: (page: Page) => void
  readonly suggest: (text: string) => void
  readonly workspace: WorkspaceSummaryCard
  readonly availableWorkspaces?: readonly { readonly workspaceId: string; readonly title: string }[]
  readonly boundWorkspaceId?: string
  readonly onSelectWorkspace?: (workspaceId: string) => void
  readonly resumableMatters?: readonly { readonly matterRef: string; readonly title: string }[]
  readonly onResumeMatter?: (matterRef: string) => void
  readonly onPickExpert?: (expert: ExpertRecord) => void
  readonly taskMode?: '编程' | '通用'
  readonly credentialStatus?: { readonly kind: 'configured'; readonly source: string | null; readonly writable: boolean } | { readonly kind: 'unconfigured' } | { readonly kind: 'unavailable' }
  readonly onConfigureModels?: () => void
}): ReactNode {
  const [tab, setTab] = useState<'会话' | 'Credits'>('会话')
  const featuredColleagues: readonly ExpertRecord[] = EXPERT_REGISTRY.experts.filter((e) => e.roleKind === 'AGT').slice(0, 3)
  return <div className="welcome-content" data-task-mode={taskMode}>
    <div className="welcome-heading">
      <TreeStamp />
      <p className="sg-task-kicker">{taskMode === '通用' ? '通用办公与跨部门协作模式：整理文档、提炼纪要、生成周报与运营复盘。' : '与数字同事一起，把事情推进。描述目标，补充资料，让每一次交办有清晰的起点。'}</p>
    </div>
    {credentialStatus !== undefined
      ? <div className="workspace-chips" aria-label="对话就绪条件">
        <span>{credentialStatus.kind === 'configured'
          ? (credentialStatus.source === 'env' ? '模型凭据：已配置（启动环境变量；只读）' : '模型凭据：已配置')
          : credentialStatus.kind === 'unconfigured'
            ? '模型凭据：未配置'
            : '模型凭据：状态未知'}</span>
        {credentialStatus.kind !== 'configured' && onConfigureModels !== undefined
          ? <button type="button" className="workspace-chip" aria-label="配置模型凭据" onClick={onConfigureModels}>配置模型凭据</button>
          : null}
        {!workspace.bound
          ? <button type="button" className="workspace-chip" aria-label="前往接入工作区" onClick={() => navigate('工作区')}>{availableWorkspaces.length > 0 ? '关联工作区并选择事项' : '接入工作区'}</button>
          : null}
      </div>
      : null}
    <div className="workspace-summary" role="button" tabIndex={0} aria-label={workspace.bound ? '当前绑定的workspace' : '工作区状态未知'} onClick={() => navigate('工作区')} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate('工作区') } }}>
      <span className="workspace-mark"><Icon name="folder" size={14} /></span>
      {workspace.bound
        ? <><div><strong>{workspace.title}</strong><span>{workspace.path}</span></div><small>已绑定</small></>
        : <><div><strong>工作区待接入</strong><span>绑定状态未知</span></div><small>尚未读取</small></>}
    </div>
    {availableWorkspaces.length > 0
      ? <div className="workspace-chips" aria-label="可用工作区">
        {availableWorkspaces.map((entry) => <button key={entry.workspaceId} type="button" className="workspace-chip"
          aria-label={`打开工作区 ${entry.title}`}
          aria-current={boundWorkspaceId === entry.workspaceId ? 'true' : undefined}
          onClick={() => { if (onSelectWorkspace === undefined) navigate('工作区'); else onSelectWorkspace(entry.workspaceId) }}><Icon name="folder" size={12} />{entry.title}</button>)}
      </div>
      : null}
    {resumableMatters.length > 0 && onResumeMatter !== undefined
      ? <div className="workspace-chips" aria-label="继续已有事项">
        {resumableMatters.map((item) => <button key={item.matterRef} type="button" className="workspace-chip"
          aria-label={`恢复事项 ${item.title}`}
          onClick={() => onResumeMatter(item.matterRef)}><Icon name="chat" size={12} />继续：{item.title}</button>)}
      </div>
      : null}
    <section className="activity-card" aria-label="活动概览">
      <div className="activity-heading"><div className="activity-tabs" aria-label="活动类型">
        {(['会话', 'Credits'] as const).map(label => <button key={label} className={tab === label ? 'active' : ''}
          aria-pressed={tab === label} onClick={() => setTab(label)}>{label}</button>)}
      </div></div>
      {/* Keep the heatmap footprint, never synthesize contribution cells or zero counts. */}
      <div className="activity-unavailable" role="status"><span>{tab}活动数据不可用</span><small>活动统计准备好后会自动显示</small></div>
      <div className="activity-caption"><span>从一个想法，开始新的探索</span><span>数据接入后自动显示</span></div>
    </section>
    <div className="welcome-prompts">
      <button type="button" aria-label="新建事项" onClick={() => navigate('工作区')}><Icon name="plus" size={15} />新建事项</button>
      {taskMode === '通用'
        ? <>
          <button onClick={() => suggest('帮我整理一份跨部门会议纪要与行动项')}><Icon name="chat" size={15} />整理一份会议纪要</button>
          <button onClick={() => suggest('帮我起草一份跨境店铺周报与复盘提纲')}><Icon name="file" size={15} />起草一份周报复盘</button>
        </>
        : <>
          <button onClick={() => suggest('帮我梳理一个想法')}><Icon name="chat" size={15} />帮我梳理一个想法</button>
          <button onClick={() => suggest('制作一个小工具')}><Icon name="code" size={15} />制作一个小工具</button>
        </>}
      <button onClick={() => navigate('自动化')}><Icon name="clock" size={15} />新建自动化草稿</button>
    </div>
    <section className="sg-recent-colleagues" aria-label="从熟悉的同事开始">
      <div className="sg-recent-colleagues-head">
        <h2>从熟悉的同事开始</h2>
        <button type="button" className="text-button" aria-label="查看全部专家" onClick={() => navigate('专家')}>全部专家 <Icon name="right" size={13} /></button>
      </div>
      <div className="sg-recent-colleagues-grid">
        {featuredColleagues.map((colleague) => <button key={colleague.id} type="button" className="sg-colleague-card"
          aria-label={`交办给 ${colleague.alias}（${colleague.title}）`}
          onClick={() => { onPickExpert?.(colleague); suggest(buildExpertAssignmentPrompt(colleague)) }}>
          <img className="sg-avatar sg-avatar--48" src={colleague.avatar} alt={colleague.alias} width={48} height={48} />
          <span>
            <strong>{colleague.alias}</strong>
            <small>{colleague.title}</small>
          </span>
          <Icon name="right" size={14} />
        </button>)}
      </div>
    </section>
  </div>
}

