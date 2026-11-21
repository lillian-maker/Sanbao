import { useEffect, useState, type ReactNode } from 'react'

import { PluginMarketBoard } from './plugin-market.js'
import type { ExtensionsRuntimeRead } from './extensions-controller.js'
import { writeDesktopMcp } from './lifecycle-actions.js'
import { explainRefusal } from './reason-copy.js'

/** Loop-Q R11 line A + MECE P3 + P04 market details wave + T16 (ADR-0477): the extension
 *  market shell. The 插件 tab is the real Sage plugin market — curated cards projected
 *  from plugin-market-registry plus the proxied community catalog; the observed
 *  PPT/Superpowers/Context7 snapshot was retired because it was never verified market
 *  data. 技能/连接器 keep their observed snapshots and the named provider status. */
export const MARKET_KINDS = ['插件', '技能', '连接器'] as const
export type MarketKind = (typeof MARKET_KINDS)[number]

export type MarketDetailId =
  | 'deep-research'
  | 'github'

const MARKET_HEADINGS: Record<MarketKind, readonly [string, string]> = {
  插件: ['Plugins', '预装与策展插件；社区目录只做发现与兼容性预审。'],
  技能: ['Skills', '聚焦 效率提升、内容创作、官方精选。'],
  连接器: ['Connectors', '聚焦 内容创作、知识研究。'],
}

const MARKET_CATEGORIES: Record<MarketKind, readonly string[]> = {
  插件: ['全部', '精选', '电商运营', '数据分析', '自动化', '社媒与客服', '内容创作', '效率工具'],
  技能: ['全部', '精选'],
  连接器: ['全部', '精选', '办公效率', '内容创作', '市场营销', '金融财务', '法律', '代码开发', '安全与测试', '数据库与分析'],
}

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
  ['DB操作', '围绕 DB操作整理资料与操作指引。'],
  ['SKILL 审查', '围绕 SKILL 审查整理资料与操作指引。'],
]

const CONNECTORS_DEFAULT: readonly (readonly [string, string])[] = [
  ['GitHub', '通过 MCP 获取仓库、议题、Pull Request 与研发上下文。'],
  ['Context7', '检索匹配版本的技术文档与示例。'],
]

/** ADR-0517 D1/D5: the GitHub connector's install payload — one real `mcp-client` row
 *  (`streamable-http` + endpoint), written through the governed `/.sage/extensions/mcp`
 *  save. No credential material rides the payload; auth is a static `Authorization`
 *  header the user adds afterwards (the client has no OAuth flow). */
const GITHUB_MCP_SAVE = {
  action: 'save',
  serverName: 'github',
  transport: 'streamable-http',
  url: 'https://api.githubcopilot.com/mcp/',
} as const

/** ADR-0517 D2 / W9-B-2: the deep-research skill bundle — the same Decision Tree and
 *  Report Template the detail page documents, materialized as `SKILL.md` so
 *  skill-filesystem discovers it under the Sage harness skills root. */
const DEEP_RESEARCH_SKILL_FILES: readonly { readonly path: string, readonly content: string }[] = [{
  path: 'SKILL.md',
  content: [
    '---',
    'name: deep-research',
    'description: 围绕研究主题收集资料，验证来源并进行交叉比对，整理为有引用支持的研究报告。',
    '---',
    '',
    '# Deep Research',
    '',
    '## Decision Tree',
    '',
    '```',
    'Research question',
    '├─ Define scope and evidence needs',
    '├─ Gather and cross-check sources',
    '└─ Synthesize findings with citations',
    '```',
    '',
    '## Report Template',
    '',
    '```',
    '# Research report',
    '',
    '## Question and scope',
    '## Findings and supporting evidence',
    '```',
    '',
  ].join('\n'),
}]

function detailForEntry(kind: MarketKind, name: string): MarketDetailId | null {
  if (kind === '技能' && name === '深入研究') return 'deep-research'
  if (kind === '连接器' && name === 'GitHub') return 'github'
  return null
}

function MarketDetailView({ detail, onBackToMarket, onInstallExtension }: {
  readonly detail: MarketDetailId
  readonly onBackToMarket: () => void
  readonly onInstallExtension?: (kind: MarketKind, entry: { readonly id: string; readonly displayName: string; readonly version: string; readonly origin: 'user', readonly files?: readonly { readonly path: string, readonly content: string }[] }, onRecorded?: (ok: boolean, code: string | null) => void) => void
}): ReactNode {
  const [detailNote, setDetailNote] = useState('')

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
            if (onInstallExtension === undefined) {
              setDetailNote('安装通道未接通；当前仅展示观测详情结构。')
              return
            }
            setDetailNote('技能包写入运行时技能根进行中。')
            onInstallExtension('技能', { id: 'deep-research', displayName: '深入研究', version: '1.0.0', origin: 'user', files: DEEP_RESEARCH_SKILL_FILES }, (ok, code) => {
              setDetailNote(ok
                ? '已安装深入研究：技能文件已写入运行时技能根，技能快照刷新后即可在选择器调用；声明回执已登记。'
                : `技能安装未生效：${explainRefusal('技能包未写入', code)}`)
            })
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
          setDetailNote('正在保存 GitHub 连接器…')
          void writeDesktopMcp(GITHUB_MCP_SAVE).then((outcome) => {
            if (outcome.kind === 'saved') {
              setDetailNote(`已保存 ${outcome.server.serverName}；下次启动时挂载。该服务需要认证——请在「添加自定义 MCP」中以同名重新保存并补充 Authorization 请求头（Bearer <token>）。`)
              return
            }
            if (outcome.kind === 'refused') {
              setDetailNote(explainRefusal('保存被拒绝', outcome.code))
              return
            }
            if (outcome.kind === 'unavailable') {
              setDetailNote(explainRefusal('MCP 服务不可用', outcome.code, '本次没有生效。'))
              return
            }
            setDetailNote('保存结果异常——请在「添加自定义 MCP」中核对后再试。')
          })
        }}>获取</button>
    </header>
    <p className="page-note">通过 MCP 汇集 GitHub 仓库、议题、Pull Request 与评论等研发上下文。</p>
    <section className="extension-detail-section" aria-label="MCP 服务">
      <h2>MCP 服务 <span>1</span></h2>
      <p>传输协议：Streamable HTTP · 认证方式：Authorization 请求头（Bearer token）· 服务地址：https://api.githubcopilot.com/mcp/</p>
    </section>
    <section className="extension-detail-section" aria-label="Connector 说明">
      <h2>Connector 说明</h2>
      <p>这个市场条目暂时没有提供详细说明。</p>
    </section>
    {detailNote !== '' ? <p className="page-note" role="status">{detailNote}</p> : null}
  </section>
}

export function ExtensionsMarketView({ kind, onKind, onBack, onAddConnector, installedPluginsCount, onInstallExtension, pluginRuntime }: {
  readonly kind: MarketKind
  readonly onKind: (next: MarketKind) => void
  readonly onBack: () => void
  readonly onAddConnector?: () => void
  readonly installedPluginsCount?: number | null
  readonly onInstallExtension?: (kind: MarketKind, entry: { readonly id: string; readonly displayName: string; readonly version: string; readonly origin: 'user', readonly files?: readonly { readonly path: string, readonly content: string }[] }, onRecorded?: (ok: boolean, code: string | null) => void) => void
  /** T16 (ADR-0477): the host pluginManager inventory fold — preinstalled cards cite it as
   *  mount evidence; absent/unavailable keeps the honest "运行时未观测" line. */
  readonly pluginRuntime?: ExtensionsRuntimeRead | undefined
}): ReactNode {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<'热门' | '最新'>('热门')
  const [category, setCategory] = useState<string>('全部')
  const [detail, setDetail] = useState<MarketDetailId | null>(null)
  useEffect(() => {
    setCategory('全部')
    setSort('热门')
    setQuery('')
    setDetail(null)
  }, [kind])

  if (detail !== null) {
    return <MarketDetailView
      detail={detail}
      onBackToMarket={() => setDetail(null)}
      {...(onInstallExtension === undefined ? {} : { onInstallExtension })}
    />
  }

  const [enKind, subtitle] = MARKET_HEADINGS[kind]
  const categories = MARKET_CATEGORIES[kind]
  const storeVerified = installedPluginsCount !== null && installedPluginsCount !== undefined
  const CONNECTOR_CATEGORY_MAP: Readonly<Record<string, readonly string[]>> = {
    代码开发: ['GitHub', 'Context7'],
    内容创作: ['Context7'],
    办公效率: ['GitHub'],
  }
  const baseCatalog = kind === '连接器'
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
        {kind === '连接器' && onAddConnector !== undefined
          ? <button type="button" className="market-add" aria-label="添加连接器"
            onClick={onAddConnector}>添加连接器</button>
          : null}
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
      {kind !== '插件'
        ? <div className="page-tools market-sort" aria-label="市场排序">
          {(['热门', '最新'] as const).map((label) => <button key={label} type="button"
            aria-pressed={sort === label} className={sort === label ? 'active' : ''}
            onClick={() => setSort(label)}>{label}</button>)}
        </div>
        : null}
    </div>
    {kind === '插件'
      ? <PluginMarketBoard query={q} category={category} pluginRuntime={pluginRuntime} />
      : <>
        <div className="extensions-empty" role="status" data-reason="market-provider-unavailable">市场服务未接通，本版本未开放。</div>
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
      </>}
  </>
}
