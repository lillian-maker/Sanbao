import { useState, type ReactNode } from 'react'

import type { DesktopToolCatalogEntry, DesktopToolsCatalog } from '../tools-catalog-parser.js'

/** A11: the read-only tool catalog. It shows exactly what the host registry proves — the
 *  global layer's model-visible tools, the `mcp__` name convention as the only source split,
 *  and connector-scope approval grants as the only per-tool approval fact. Builtin vs preset
 *  is not rendered as a distinction because the registry carries no origin field. */
const FILTERS = [
  { id: 'all', label: '全部' },
  { id: 'mcp', label: 'MCP' },
  { id: 'shared', label: '非 MCP' },
] as const

type SourceFilter = typeof FILTERS[number]['id']

function approvalText(entry: DesktopToolCatalogEntry): string {
  if (entry.connectorId === null) return '审批：按事项或工作区授权逐次判定'
  if (entry.connectorGrants === null) return `连接器 ${entry.connectorId}：授权状态未读`
  return entry.connectorGrants === 0
    ? `连接器 ${entry.connectorId}：无连接器授权`
    : `连接器 ${entry.connectorId}：连接器授权 ${String(entry.connectorGrants)} 条`
}

function parameterText(entry: DesktopToolCatalogEntry): string {
  if (entry.parameterNames.length === 0) return '参数：无'
  const required = new Set(entry.requiredParameters)
  const parts = entry.parameterNames.map((name) => (required.has(name) ? `${name}（必填）` : name))
  return `参数：${parts.join('、')}`
}

export function ToolsCatalogPane({ toolsCatalog }: { readonly toolsCatalog?: DesktopToolsCatalog | null }): ReactNode {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<SourceFilter>('all')
  if (toolsCatalog === undefined || toolsCatalog === null) {
    return <section className="settings-observed" aria-label="工具目录">
      <h2>工具目录</h2>
      <p className="settings-observed-note">尚未读取工具目录。</p>
    </section>
  }
  if (toolsCatalog.state === 'unavailable') {
    return <section className="settings-observed" aria-label="工具目录">
      <h2>工具目录</h2>
      <p className="settings-observed-note" role="status" data-reason={toolsCatalog.code}>
        工具目录暂时读不出来；不显示估算内容。
      </p>
    </section>
  }
  const q = query.trim().toLowerCase()
  const entries = toolsCatalog.entries.filter((entry) =>
    (filter === 'all' || entry.source === filter)
    && (q === '' || entry.name.toLowerCase().includes(q) || entry.description.toLowerCase().includes(q)))
  const mcpCount = toolsCatalog.entries.filter((entry) => entry.source === 'mcp').length
  return <section className="settings-observed" aria-label="工具目录">
    <header>
      <h2>工具目录</h2>
      <p>{`共 ${String(toolsCatalog.entries.length)} 个工具（全局层），其中 MCP ${String(mcpCount)} 个。`}</p>
    </header>
    <div className="settings-observed-group settings-observed-card">
      <div className="settings-observed-row">
        <label className="settings-row-text">
          <strong>搜索工具</strong>
          <input type="search" value={query} aria-label="搜索工具名或说明"
            placeholder="工具名或说明" onChange={(event) => setQuery(event.currentTarget.value)} />
        </label>
        <span role="group" aria-label="按来源筛选">
          {FILTERS.map((item) => <button key={item.id} type="button" className="text-button"
            aria-pressed={filter === item.id} onClick={() => setFilter(item.id)}>{item.label}</button>)}
        </span>
      </div>
      {toolsCatalog.grantsState === 'unavailable'
        ? <p className="settings-observed-note" role="status">授权账本读不出来，连接器授权数显示为未读。</p>
        : null}
      {entries.length === 0
        ? <p className="settings-observed-note">没有匹配的工具。</p>
        : <ul className="settings-observed-note" aria-label="工具列表">
          {entries.map((entry) => <li className="settings-observed-row" key={entry.name}>
            <span className="settings-row-text">
              <strong>{entry.name}</strong>
              {entry.description === '' ? null : <small>{entry.description}</small>}
              <small>{parameterText(entry)}</small>
              <small>{approvalText(entry)}</small>
            </span>
            <span className="settings-observed-state">{entry.source === 'mcp' ? 'MCP' : '非 MCP'}</span>
          </li>)}
        </ul>}
      <p className="settings-observed-note">来源按工具名判定：mcp__ 前缀记为 MCP；其余为运行时全局注册，内置与预设无法区分。目录只列全局层；预设若在自身作用域注册工具，不在此列。</p>
    </div>
  </section>
}
