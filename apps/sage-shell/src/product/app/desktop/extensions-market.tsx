import { useEffect, useState, type ReactNode } from 'react'

/** Loop-Q R11 line A + MECE P3 + P04 market details wave: the extension market shell and
 *  observed snapshot/detail views (QDR.P04.market.*).
 *  Top bar, hero brand highlight, observed category chips and sort pair match the Qoder 0.4.4
 *  market reference screenshots; the live provider status stays named (`market-provider-unavailable`),
 *  while a verified `GET /.sage/extensions` read unlocks the observed read-only catalog snapshots
 *  and detail pages (PPT, Deep Research, GitHub, Superpowers folded/expanded, Context7, context7 error). */
export const MARKET_KINDS = ['插件', '技能', '连接器'] as const
export type MarketKind = (typeof MARKET_KINDS)[number]

export type MarketDetailId =
  | 'ppt'
  | 'deep-research'
  | 'github'
  | 'superpowers'
  | 'context7'
  | 'context7-error'

const MARKET_HEADINGS: Record<MarketKind, readonly [string, string]> = {
  插件: ['Plugins', '聚焦 编码、数据分析、设计。'],
  技能: ['Skills', '聚焦 效率提升、内容创作、官方精选。'],
  连接器: ['Connectors', '聚焦 内容创作、知识研究。'],
}

const MARKET_CATEGORIES: Record<MarketKind, readonly string[]> = {
  插件: ['全部', '精选', '办公效率', '内容创作', '代码开发', '代码评审', '安全与测试', '数据库与分析', '运维部署'],
  技能: ['全部', '精选'],
  连接器: ['全部', '精选', '办公效率', '内容创作', '市场营销', '金融财务', '法律', '代码开发', '安全与测试', '数据库与分析'],
}

const MARKET_ADD_NOTE = '创建/上传尚未接通：扩展安装治理链未建立；不会创建或安装。'

const SKILLS_DEFAULT: readonly (readonly [string, string])[] = [
  ['深入研究', '围绕研究主题梳理资料与结论。'],
  ['技术图表生成', '将技术思路整理为图表。'],
  ['智能小Q-数据分析', '分析数据并组织可读报告。'],
  ['前端设计', '构思界面布局与前端呈现。'],
]

const SKILLS_FEATURED: readonly (readonly [string, string])[] = [
  ['创建计划', '围绕创建计划整理任务与工作内容。'],
  ['代码分析', '围绕代码分析整理任务与工作内容。'],
  ['前端开发专家', '围绕前端开发专家整理任务与工作内容。'],
  ['调试助手', '围绕调试助手整理任务与工作内容。'],
]

const SKILLS_LATEST: readonly (readonly [string, string])[] = [
  ['夸克｜图片转 Excel', '围绕夸克｜图片转 Excel 组织资料与操作指引。'],
  ['夸克｜图文解析识别', '围绕夸克｜图文解析识别组织资料与操作指引。'],
  ['DB操作', '围绕 DB操作组织资料与操作指引。'],
  ['SKILL 审查', '围绕 SKILL 审查组织资料与操作指引。'],
]

const PLUGINS_DEFAULT: readonly (readonly [string, string])[] = [
  ['PPT', '演示文稿与汇报内容。'],
  ['Superpowers', '开发工作流相关辅助。'],
  ['Context7', '技术文档与上下文相关指引。'],
]

const CONNECTORS_DEFAULT: readonly (readonly [string, string])[] = [
  ['GitHub', '通过 MCP 获取仓库、Issue、Pull Request 与研发上下文。'],
  ['Context7', '检索匹配版本的技术文档与示例。'],
]

const SUPERPOWERS_SKILLS: readonly (readonly [string, string])[] = [
  ['brainstorming', 'Explore a goal, compare options, and clarify the intended design.'],
  ['dispatching-parallel-agents', 'Organize independent tasks for parallel investigation.'],
  ['executing-plans', 'Follow an implementation plan with review points.'],
  ['finishing-a-development-branch', 'Review completed work and prepare the next integration step.'],
  ['receiving-code-review', 'Understand review feedback and check its supporting evidence.'],
  ['requesting-code-review', 'Prepare a focused review of implementation changes.'],
  ['subagent-driven-development', 'Divide implementation work into bounded responsibilities.'],
  ['systematic-debugging', 'Investigate a failure and verify its underlying cause.'],
  ['test-driven-development', 'Connect expected behavior with implementation checks.'],
  ['using-git-worktrees', 'Organize isolated working directories for development.'],
  ['using-superpowers', 'Introduce the suite and its available workflow guidance.'],
  ['verification-before-completion', 'Check the evidence before reporting completion.'],
  ['writing-plans', 'Describe the steps and checks for a development task.'],
  ['writing-skills', 'Organize reusable instructions and examples.'],
]

function detailForEntry(kind: MarketKind, name: string): MarketDetailId | null {
  if (kind === '插件') {
    if (name === 'PPT') return 'ppt'
    if (name === 'Superpowers') return 'superpowers'
    if (name === 'Context7') return 'context7'
  }
  if (kind === '技能' && name === '深入研究') return 'deep-research'
  if (kind === '连接器' && name === 'GitHub') return 'github'
  return null
}

function MarketDetailView({ detail, expanded, onToggleExpanded, onOpenContext7Error, onBackToMarket, onBackFromError, onInstallExtension }: {
  readonly detail: MarketDetailId
  readonly expanded: boolean
  readonly onToggleExpanded: () => void
  readonly onOpenContext7Error: () => void
  readonly onBackToMarket: () => void
  readonly onBackFromError: () => void
  readonly onInstallExtension?: (kind: MarketKind, entry: { readonly id: string; readonly displayName: string; readonly version: string; readonly origin: 'user' }) => void
}): ReactNode {
  const [retries, setRetries] = useState(0)
  const [detailNote, setDetailNote] = useState('')

  if (detail === 'ppt') {
    return <section className="extension-detail" aria-label="PPT 插件详情">
      <nav className="extension-detail-breadcrumb" aria-label="插件详情导航">
        <button type="button" className="text-button" aria-label="返回插件市场" onClick={onBackToMarket}>插件</button>
        <span> / </span><span aria-current="page">PPT</span>
      </nav>
      <header className="extension-detail-header">
        <div>
          <h1>PPT</h1>
          <p className="page-note">v0.1.1 · @SanBao 示例 · Content Creation</p>
        </div>
        <button type="button" className="text-button" aria-label="获取 PPT"
          onClick={() => {
            onInstallExtension?.('插件', { id: 'plugin:ppt', displayName: 'PPT', version: '0.1.1', origin: 'user' })
            onInstallExtension?.('技能', { id: 'office', displayName: 'office', version: '0.1.1', origin: 'user' })
            setDetailNote('扩展安装治理链未建立；当前仅展示观测详情结构（已加入本机候选列表：PPT / office）。')
          }}>获取</button>
      </header>
      <p className="page-note">演示文稿的创建与编辑，涵盖内容组织、幻灯片排版与文件产出。</p>
      <section className="extension-detail-section" aria-label="PPT 技能">
        <h2>技能 <span>1</span></h2>
        <div className="extension-detail-skill-row"><strong>office</strong><p>围绕 PPT/PPTX 的创建、读取、检查与编辑，整理演示文稿的内容和版式。</p></div>
      </section>
      <section className="extension-detail-section" aria-label="PPT 连接器">
        <h2>连接器 <span>1</span></h2>
        <button type="button" className="text-button" aria-label="office 连接器"
          onClick={() => setDetailNote('office 连接器详情尚未采集。')}>office</button>
      </section>
      <section className="extension-detail-section" aria-label="PPT 套件说明">
        <h2>套件说明</h2>
        <p>和 AI 一起，把 PPT 做好。产品介绍将初稿准备、预览、手工编辑和对话修改放在同一工作流程中。</p>
      </section>
      {detailNote !== '' ? <p className="page-note" role="status">{detailNote}</p> : null}
    </section>
  }

  if (detail === 'deep-research') {
    return <section className="extension-detail" aria-label="深入研究技能详情">
      <nav className="extension-detail-breadcrumb" aria-label="市场详情导航">
        <button type="button" className="text-button" aria-label="返回技能市场" onClick={onBackToMarket}>技能</button>
        <span> / </span><span aria-current="page">深入研究</span>
      </nav>
      <header className="extension-detail-header">
        <div>
          <h1>深入研究</h1>
          <p className="page-note">v1.0.0 · @Jose-Luis-Nunez · Knowledge</p>
        </div>
        <button type="button" className="text-button" aria-label="获取 深入研究"
          onClick={() => {
            onInstallExtension?.('技能', { id: 'deep-research', displayName: '深入研究', version: '1.0.0', origin: 'user' })
            setDetailNote('扩展安装治理链未建立；当前仅展示观测详情结构（已加入本机技能列表：深入研究）。')
          }}>获取</button>
      </header>
      <p className="page-note">围绕技术主题收集资料，验证来源并进行交叉比对，整理为有引用支持的研究报告。</p>
      <section className="extension-detail-section" aria-label="Skill 说明">
        <h2>Skill 说明</h2>
        <h3>Deep Research</h3>
        <h4>Decision Tree</h4>
        <pre aria-label="Decision Tree代码内容"><code>{'Research question\n├─ Define scope and evidence needs\n├─ Gather and cross-check sources\n└─ Synthesize findings with citations'}</code></pre>
        <h4>Report Template</h4>
        <pre aria-label="Report Template代码内容"><code>{'# Research report\n\n## Question and scope\n## Findings and supporting evidence'}</code></pre>
      </section>
      {detailNote !== '' ? <p className="page-note" role="status">{detailNote}</p> : null}
    </section>
  }

  if (detail === 'github') {
    return <section className="extension-detail" aria-label="GitHub连接器详情">
      <nav className="extension-detail-breadcrumb" aria-label="市场详情导航">
        <button type="button" className="text-button" aria-label="返回连接器市场" onClick={onBackToMarket}>连接器</button>
        <span> / </span><span aria-current="page">GitHub</span>
      </nav>
      <header className="extension-detail-header">
        <div>
          <h1>GitHub</h1>
          <p className="page-note">v1.0.1 · @GitHub · Coding</p>
        </div>
        <button type="button" className="text-button" aria-label="获取 GitHub"
          onClick={() => {
            onInstallExtension?.('连接器', { id: 'mcp:github', displayName: 'GitHub (HTTP)', version: '1.0.1', origin: 'user' })
            setDetailNote('扩展安装治理链未建立；当前仅展示观测详情结构（已加入本机连接器列表：GitHub）。')
          }}>获取</button>
      </header>
      <p className="page-note">通过 MCP 汇集 GitHub 仓库、Issue、Pull Request 与评论等研发上下文。</p>
      <section className="extension-detail-section" aria-label="MCP 服务">
        <h2>MCP 服务 <span>1</span></h2>
        <p>传输协议：HTTP · 认证方式：OAuth · 服务地址：https://api.githubcopilot.com/mcp/</p>
      </section>
      <section className="extension-detail-section" aria-label="Connector 说明">
        <h2>Connector 说明</h2>
        <p>这个市场条目暂时没有提供详细说明。</p>
      </section>
      {detailNote !== '' ? <p className="page-note" role="status">{detailNote}</p> : null}
    </section>
  }

  if (detail === 'superpowers') {
    const visibleSkills = SUPERPOWERS_SKILLS.slice(0, expanded ? 14 : 6)
    return <section className="extension-detail" aria-label="Superpowers插件详情">
      <nav className="extension-detail-breadcrumb" aria-label="插件详情导航">
        <button type="button" className="text-button" aria-label="返回插件市场" onClick={onBackToMarket}>插件</button>
        <span> / </span><span aria-current="page">Superpowers</span>
      </nav>
      <header className="extension-detail-header">
        <div>
          <h1>Superpowers</h1>
          <p className="page-note">v6.3.0 · @Jesse Vincent · Workflow</p>
        </div>
        <button type="button" className="text-button" aria-label="获取 Superpowers"
          onClick={() => {
            onInstallExtension?.('插件', { id: 'plugin:superpowers', displayName: 'Superpowers', version: '6.3.0', origin: 'user' })
            for (const [skName] of SUPERPOWERS_SKILLS) {
              onInstallExtension?.('技能', { id: skName, displayName: skName, version: '6.3.0', origin: 'user' })
            }
            setDetailNote('扩展安装治理链未建立；当前仅展示观测详情结构（已加入本机插件与 14 项技能列表：Superpowers）。')
          }}>获取</button>
      </header>
      <p className="page-note">由 14 项技能组成的开发方法套件，串联需求梳理、计划、实施、调试与审阅。</p>
      <section className="extension-detail-section" aria-label="Superpowers 技能列表">
        <div className="market-plugin-section-heading">
          <h2>技能 <span>14</span></h2>
          <button type="button" className="text-button" aria-label={expanded ? '收起技能列表' : '展开全部'}
            aria-expanded={expanded} onClick={onToggleExpanded}>{expanded ? '收起' : '展开全部'}</button>
        </div>
        <div id="market-plugin-skill-list">
          {visibleSkills.map(([name, summary]) => <div className="extension-detail-skill-row" key={name}>
            <strong>{name}</strong><p>{summary}</p>
          </div>)}
        </div>
      </section>
      {detailNote !== '' ? <p className="page-note" role="status">{detailNote}</p> : null}
    </section>
  }

  if (detail === 'context7') {
    return <section className="extension-detail" aria-label="Context7插件详情">
      <nav className="extension-detail-breadcrumb" aria-label="插件详情导航">
        <button type="button" className="text-button" aria-label="返回插件市场" onClick={onBackToMarket}>插件</button>
        <span> / </span><span aria-current="page">Context7</span>
      </nav>
      <header className="extension-detail-header">
        <div>
          <h1>Context7</h1>
          <p className="page-note">v1.0.0 · @Upstash · Coding</p>
        </div>
        <button type="button" className="text-button" aria-label="获取 Context7"
          onClick={() => {
            onInstallExtension?.('插件', { id: 'plugin:context7', displayName: 'Context7', version: '1.0.0', origin: 'user' })
            onInstallExtension?.('技能', { id: 'context7-mcp', displayName: 'context7-mcp', version: '1.0.0', origin: 'user' })
            setDetailNote('扩展安装治理链未建立；当前仅展示观测详情结构（已加入本机候选列表：Context7）。')
          }}>获取</button>
      </header>
      <p className="page-note">为开发任务提供版本相关的库文档与示例，将文档查找、命令入口和 Context7 连接器放在同一个套件中。</p>
      <section className="extension-detail-section" aria-label="Context7 技能">
        <h2>技能 <span>1</span></h2>
        <div className="extension-detail-skill-row"><strong>context7-mcp</strong><p>Find current library documentation and examples through the Context7 MCP service.</p></div>
      </section>
      <section className="extension-detail-section" aria-label="Context7 命令">
        <h2>命令 <span>1</span></h2>
        <div className="market-plugin-command"><strong>docs</strong><p>Look up documentation for any library</p></div>
      </section>
      <section className="extension-detail-section" aria-label="Context7 连接器">
        <h2>连接器 <span>1</span></h2>
        <button type="button" className="text-button" aria-label="context7 连接器" onClick={onOpenContext7Error}>context7</button>
      </section>
      {detailNote !== '' ? <p className="page-note" role="status">{detailNote}</p> : null}
    </section>
  }

  return <section className="extension-detail" aria-label="context7连接器读取失败">
    <nav className="extension-detail-breadcrumb" aria-label="插件详情导航">
      <button type="button" className="text-button" aria-label="返回 Context7 详情" onClick={onBackFromError}>Context7</button>
      <span> / </span><span aria-current="page">context7</span>
    </nav>
    <header className="extension-detail-header">
      <div>
        <h1>context7</h1>
        <p className="page-note">v1.0.0 · @Upstash · Coding</p>
      </div>
    </header>
    <div className="market-detail-failure" role="region" aria-label="详情读取失败">
      <h2>暂时无法读取详情</h2>
      <p>市场条目的说明没有加载成功。你可以重试，已安装内容不会被改动。</p>
      <button type="button" className="text-button" aria-label="重试读取详情" onClick={() => setRetries((value) => value + 1)}>重试</button>
      {retries > 0 ? <p className="page-note" role="status">{`第 ${String(retries)} 次重试：市场服务未接通（market-provider-unavailable）。`}</p> : null}
    </div>
  </section>
}

export function ExtensionsMarketView({ kind, onKind, onBack, onAddConnector, installedPluginsCount, onInstallExtension }: {
  readonly kind: MarketKind
  readonly onKind: (next: MarketKind) => void
  readonly onBack: () => void
  readonly onAddConnector?: () => void
  readonly installedPluginsCount?: number | null
  readonly onInstallExtension?: (kind: MarketKind, entry: { readonly id: string; readonly displayName: string; readonly version: string; readonly origin: 'user' }) => void
}): ReactNode {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<'热门' | '最新'>('热门')
  const [category, setCategory] = useState<string>('全部')
  const [refreshNote, setRefreshNote] = useState('')
  const [addNote, setAddNote] = useState('')
  const [detail, setDetail] = useState<MarketDetailId | null>(null)
  const [superpowersExpanded, setSuperpowersExpanded] = useState(false)
  useEffect(() => {
    setCategory('全部')
    setSort('热门')
    setQuery('')
    setAddNote('')
    setDetail(null)
    setSuperpowersExpanded(false)
  }, [kind])

  if (detail !== null) {
    return <MarketDetailView
      detail={detail}
      expanded={superpowersExpanded}
      onToggleExpanded={() => setSuperpowersExpanded((value) => !value)}
      onOpenContext7Error={() => setDetail('context7-error')}
      onBackFromError={() => setDetail('context7')}
      onBackToMarket={() => { setDetail(null); setSuperpowersExpanded(false) }}
      {...(onInstallExtension === undefined ? {} : { onInstallExtension })}
    />
  }

  const [enKind, subtitle] = MARKET_HEADINGS[kind]
  const categories = MARKET_CATEGORIES[kind]
  const storeVerified = installedPluginsCount !== null && installedPluginsCount !== undefined
  const PLUGIN_CATEGORY_MAP: Readonly<Record<string, readonly string[]>> = {
    办公效率: ['PPT', 'Superpowers'],
    内容创作: ['PPT'],
    代码开发: ['Superpowers', 'Context7'],
    代码评审: ['Superpowers'],
  }
  const CONNECTOR_CATEGORY_MAP: Readonly<Record<string, readonly string[]>> = {
    代码开发: ['GitHub', 'Context7'],
    内容创作: ['Context7'],
    办公效率: ['GitHub'],
  }
  const baseCatalog = kind === '插件'
    ? (category === '全部' || category === '精选'
      ? (sort === '最新' ? [...PLUGINS_DEFAULT].reverse() : PLUGINS_DEFAULT)
      : PLUGINS_DEFAULT.filter(([name]) => (PLUGIN_CATEGORY_MAP[category] ?? []).includes(name)))
    : kind === '连接器'
      ? (category === '全部' || category === '精选'
        ? (sort === '最新' ? [...CONNECTORS_DEFAULT].reverse() : CONNECTORS_DEFAULT)
        : CONNECTORS_DEFAULT.filter(([name]) => (CONNECTOR_CATEGORY_MAP[category] ?? []).includes(name)))
      : category === '精选'
        ? SKILLS_FEATURED
        : sort === '最新'
          ? SKILLS_LATEST
          : SKILLS_DEFAULT
  const q = query.trim()
  const filteredCatalog = q === ''
    ? baseCatalog
    : baseCatalog.filter(([name, summary]) => name.includes(q) || summary.includes(q))

  return <>
    <div className="page-tools market-topbar" aria-label="市场工具"
      data-installed-plugins-count={!storeVerified ? 'unverified' : String(installedPluginsCount)}>
      <div className="page-tabs market-tabs" role="tablist" aria-label="扩展类型">
        {MARKET_KINDS.map((label) => <button key={label} type="button" role="tab" aria-label={label}
          aria-selected={kind === label} className={kind === label ? 'active' : ''}
          onClick={() => onKind(label)}>{label}</button>)}
      </div>
      <div className="market-topbar-actions">
        <button type="button" className="text-button" aria-label="刷新市场"
          onClick={() => setRefreshNote('刷新尚未接通；市场服务可用后会自动更新。')}>刷新市场</button>
        <input aria-label="搜索市场" placeholder="搜索名称/说明/标签" value={query}
          onChange={(event) => setQuery(event.target.value)} />
        {/* ADR-0437 D7: the clear control keeps its slot so the toolbar height never changes on
            the first keystroke; a hidden button is not tabbable, so this adds no dead stop. */}
        <span className="market-search-slot">
          <button type="button" className="text-button" aria-label="清空市场搜索"
            data-hidden={q === '' ? 'true' : 'false'}
            tabIndex={q === '' ? -1 : 0}
            aria-hidden={q === '' ? true : undefined}
            onClick={() => setQuery('')}>清空搜索</button>
        </span>
        <button type="button" className="market-back" aria-label="已安装" onClick={onBack}>已安装</button>
        <button type="button" className="market-add" aria-label={`添加${kind}`}
          onClick={() => {
            if (kind === '连接器' && onAddConnector !== undefined) onAddConnector()
            else setAddNote(MARKET_ADD_NOTE)
          }}>添加{kind}</button>
      </div>
    </div>
    <h1>发现 <span className="market-kind">{enKind}</span></h1>
    <p className="page-note">{subtitle}</p>
    <div className="market-filter-row">
      <div className="page-tools" aria-label="市场类别">
        {categories.map((label) => <button key={label} type="button"
          aria-pressed={category === label} className={category === label ? 'active' : ''}
          onClick={() => setCategory(label)}>{label}</button>)}
      </div>
      <div className="page-tools market-sort" aria-label="市场排序">
        {(['热门', '最新'] as const).map((label) => <button key={label} type="button"
          aria-pressed={sort === label} className={sort === label ? 'active' : ''}
          onClick={() => setSort(label)}>{label}</button>)}
      </div>
    </div>
    {refreshNote !== '' ? <p className="page-note" role="status">{refreshNote}</p> : null}
    {addNote !== '' ? <p className="page-note" role="status">{addNote}</p> : null}
    <div className="extensions-empty" role="status">市场服务未接通（market-provider-unavailable）</div>
    {storeVerified
      ? (filteredCatalog.length === 0
        ? <div className="market-search-empty" role="region" aria-label="没有匹配的扩展">
          <h2>没有匹配的扩展</h2>
          <p className="page-note">换个关键词，或切换 Skill、Plugin 与 Connector 查看。</p>
        </div>
        : <div className="market-snapshot-grid" role="region" aria-label={`${kind}观测目录快照`}>
          {filteredCatalog.map(([name, summary]) => {
            const targetDetail = detailForEntry(kind, name)
            return <article className="market-snapshot-card" key={name} data-market-entry={name}>
              <strong>{name}</strong>
              <span className="page-note">{summary}</span>
              {targetDetail !== null
                ? <button type="button" className="text-button" aria-label={`查看 ${name} 详情`}
                  onClick={() => setDetail(targetDetail)}>查看详情</button>
                : null}
            </article>
          })}
        </div>)
      : null}
  </>
}
