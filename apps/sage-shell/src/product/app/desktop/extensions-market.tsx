import { useEffect, useState, type ReactNode } from 'react'

/** Loop-Q R11 line A + MECE P3: the extension market shell (QDR.P04.market.*).
 *  Top bar, hero brand highlight, observed category chips and sort pair match the Qoder 0.4.4
 *  market-connectors/market-plugins reference screenshots; the data area keeps the named
 *  not-wired reason with zero fabricated cards. */
export const MARKET_KINDS = ['插件', '技能', '连接器'] as const
export type MarketKind = (typeof MARKET_KINDS)[number]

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

export function ExtensionsMarketView({ kind, onKind, onBack, onAddConnector }: {
  readonly kind: MarketKind
  readonly onKind: (next: MarketKind) => void
  readonly onBack: () => void
  readonly onAddConnector?: () => void
}): ReactNode {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<'热门' | '最新'>('热门')
  const [category, setCategory] = useState<string>('全部')
  const [refreshNote, setRefreshNote] = useState('')
  const [addNote, setAddNote] = useState('')
  useEffect(() => { setCategory('全部'); setAddNote('') }, [kind])
  const [enKind, subtitle] = MARKET_HEADINGS[kind]
  const categories = MARKET_CATEGORIES[kind]
  return <>
    <div className="page-tools market-topbar" aria-label="市场工具">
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
  </>
}
