/** Figma S042 知识图谱: read-only graph view inside 知识中心. Two node families —
 *  business entities (市场/竞品/法规/产品/渠道/任务, persisted stores) and expert
 *  nodes (53 builtin + custom, materialized at read). Edges: five business relations
 *  plus collaboration/handoff computed from flow runs and review reports. All rows
 *  come from `fetchKnowledgeGraph()` — nothing is fabricated in the view. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import {
  fetchKnowledgeGraph,
  type DesktopGraphEntity,
  type DesktopGraphExpertNode,
  type DesktopKnowledgeGraph,
  type GraphEdgeKind,
  type GraphEntityType,
} from './graph-directory.js'

const TYPE_LABEL: Record<GraphEntityType, string> = {
  market: '市场', competitor: '竞品', regulation: '法规',
  product: '产品', channel: '渠道', matter: '任务',
}
const EDGE_LABEL: Record<GraphEdgeKind, string> = {
  'belongs-to': '属于', 'requires': '要求', 'plans-enter': '计划进入',
  channel: '渠道', 'references': '引用',
}
const COMPUTED_LABEL = { collaborates: '协作', handoff: '交接' } as const
const W = 980
const H = 560
const BUSINESS_CX = 330
const BUSINESS_CY = 280
const EXPERT_CX = 800
const EXPERT_CY = 280

type Selected =
  | { readonly family: 'business'; readonly entity: DesktopGraphEntity }
  | { readonly family: 'expert'; readonly node: DesktopGraphExpertNode }

interface PlacedNode {
  readonly id: string
  readonly label: string
  readonly sub: string
  readonly x: number
  readonly y: number
  readonly family: 'business' | 'expert'
  readonly type: GraphEntityType | 'expert'
  readonly status: 'current' | 'superseded'
}

/** Deterministic layout: business entities cluster by type on a ring around the left
 *  centre; expert nodes sit on a ring around the right centre. No physics, no random —
 *  the same projection always paints the same picture. */
function layout(graph: Extract<DesktopKnowledgeGraph, { state: 'read' }>, includeSuperseded: boolean): PlacedNode[] {
  const entities = graph.entities.filter((entity) => includeSuperseded || entity.status === 'current')
  const byType = new Map<GraphEntityType, DesktopGraphEntity[]>()
  for (const entity of entities) {
    const list = byType.get(entity.type) ?? []
    list.push(entity)
    byType.set(entity.type, list)
  }
  const types = [...byType.keys()].sort()
  const nodes: PlacedNode[] = []
  types.forEach((type, typeIndex) => {
    const cluster = byType.get(type) ?? []
    const angle = (typeIndex / Math.max(types.length, 1)) * Math.PI * 2 - Math.PI / 2
    const clusterX = BUSINESS_CX + Math.cos(angle) * 190
    const clusterY = BUSINESS_CY + Math.sin(angle) * 170
    cluster.forEach((entity, index) => {
      const inner = (index / Math.max(cluster.length, 1)) * Math.PI * 2
      const radius = cluster.length <= 1 ? 0 : 46
      nodes.push({
        id: entity.entityId, label: entity.title,
        sub: `${TYPE_LABEL[entity.type]}${entity.status === 'superseded' ? ' · 已被取代' : ''}`,
        x: clusterX + Math.cos(inner) * radius,
        y: clusterY + Math.sin(inner) * radius,
        family: 'business', type: entity.type, status: entity.status,
      })
    })
  })
  graph.expertNodes.forEach((node, index) => {
    const angle = (index / Math.max(graph.expertNodes.length, 1)) * Math.PI * 2 - Math.PI / 2
    nodes.push({
      id: node.nodeId, label: node.alias, sub: `${node.title}${node.origin === 'custom' ? ' · 自建' : ''}`,
      x: EXPERT_CX + Math.cos(angle) * 200,
      y: EXPERT_CY + Math.sin(angle) * 185,
      family: 'expert', type: 'expert', status: 'current',
    })
  })
  return nodes
}

export function KnowledgeGraphView(): ReactNode {
  const [graph, setGraph] = useState<DesktopKnowledgeGraph | null>(null)
  const [query, setQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState<GraphEntityType | 'all'>('all')
  const [includeSuperseded, setIncludeSuperseded] = useState(false)
  const [selected, setSelected] = useState<Selected | null>(null)
  const seq = useRef(0)

  const load = () => {
    const ticket = ++seq.current
    void fetchKnowledgeGraph().then((result) => { if (seq.current === ticket) setGraph(result) })
  }
  useEffect(load, [])

  const typeCounts = useMemo(() => {
    const counts = new Map<GraphEntityType, number>()
    if (graph?.state === 'read') {
      for (const entity of graph.entities) {
        if (!includeSuperseded && entity.status !== 'current') continue
        counts.set(entity.type, (counts.get(entity.type) ?? 0) + 1)
      }
    }
    return counts
  }, [graph, includeSuperseded])

  const visibleEntities = useMemo(() => {
    if (graph?.state !== 'read') return []
    const needle = query.trim().toLowerCase()
    return graph.entities.filter((entity) => {
      if (!includeSuperseded && entity.status !== 'current') return false
      if (typeFilter !== 'all' && entity.type !== typeFilter) return false
      if (needle === '') return true
      return entity.title.toLowerCase().includes(needle)
        || entity.summary?.toLowerCase().includes(needle) === true
        || entity.facts.some((fact) => fact.text.toLowerCase().includes(needle))
    })
  }, [graph, query, typeFilter, includeSuperseded])

  const placed = useMemo(
    () => graph?.state === 'read' ? layout(graph, includeSuperseded) : [],
    [graph, includeSuperseded],
  )
  const visibleIds = useMemo(() => new Set(visibleEntities.map((entity) => entity.entityId)), [visibleEntities])
  const businessEdges = useMemo(() => {
    if (graph?.state !== 'read') return []
    return graph.edges.filter((edge) => visibleIds.has(edge.fromId) && visibleIds.has(edge.toId))
  }, [graph, visibleIds])
  const expertCollab = useMemo(() => {
    if (graph?.state !== 'read') return []
    const ids = new Set(graph.expertNodes.map((node) => node.nodeId))
    return graph.collaborationEdges.filter((edge) => ids.has(edge.fromId) && ids.has(edge.toId))
  }, [graph])

  const nodeById = useMemo(() => new Map(placed.map((node) => [node.id, node])), [placed])
  const entityById = useMemo(() => {
    const map = new Map<string, DesktopGraphEntity>()
    if (graph?.state === 'read') for (const entity of graph.entities) map.set(entity.entityId, entity)
    return map
  }, [graph])

  const selectedDetail = useMemo(() => {
    if (selected === null || graph?.state !== 'read') return null
    if (selected.family === 'business') {
      const entity = entityById.get(selected.entity.entityId) ?? selected.entity
      // Facts render current-first so the newest source leads; superseded facts stay
      // visible under the validity toggle with their own marker — never silently dropped.
      const facts = [...entity.facts].sort((a, b) => (a.status === b.status ? 0 : a.status === 'current' ? -1 : 1))
      const related = graph.edges.filter((edge) => edge.fromId === entity.entityId || edge.toId === entity.entityId)
        .map((edge) => {
          const otherId = edge.fromId === entity.entityId ? edge.toId : edge.fromId
          const other = entityById.get(otherId)
          return { kind: EDGE_LABEL[edge.kind], other: other?.title ?? otherId }
        })
      const sources = [...new Set(facts.map((fact) => fact.source).filter((s): s is string => s !== null))]
      return { kind: 'business' as const, entity, facts, related, sources }
    }
    const node = graph.expertNodes.find((candidate) => candidate.nodeId === selected.node.nodeId) ?? selected.node
    const links = expertCollab.filter((edge) => edge.fromId === node.nodeId || edge.toId === node.nodeId)
      .map((edge) => {
        const otherId = edge.fromId === node.nodeId ? edge.toId : edge.fromId
        const other = graph.expertNodes.find((candidate) => candidate.nodeId === otherId)
        return { kind: COMPUTED_LABEL[edge.kind], other: other?.alias ?? otherId, count: edge.count }
      })
    return { kind: 'expert' as const, node, links }
  }, [selected, graph, entityById, expertCollab])

  if (graph === null) {
    return <section className="knowledge-graph" aria-label="知识图谱"><p className="page-note" role="status">正在读取知识图谱…</p></section>
  }
  if (graph.state === 'unavailable') {
    return <section className="knowledge-graph" aria-label="知识图谱">
      <p className="page-note" role="alert" data-reason={graph.code}>知识图谱暂时读不出来。</p>
      <button type="button" className="text-button" onClick={load}>重试</button>
    </section>
  }

  const pickNode = (node: PlacedNode) => {
    if (node.family === 'business') {
      const entity = entityById.get(node.id)
      if (entity !== undefined) setSelected({ family: 'business', entity })
    } else {
      const expert = graph.expertNodes.find((candidate) => candidate.nodeId === node.id)
      if (expert !== undefined) setSelected({ family: 'expert', node: expert })
    }
  }

  const total = graph.entities.filter((entity) => includeSuperseded || entity.status === 'current').length
    + graph.expertNodes.length
  const edgeTotal = businessEdges.length + expertCollab.length

  return <section className="knowledge-graph" aria-label="知识图谱">
    <div className="knowledge-graph-toolbar">
      <input aria-label="搜索实体" placeholder="搜索实体，如“WEEE”" value={query}
        onChange={(event) => setQuery(event.target.value)} />
      <span className="knowledge-graph-count">{total} 个实体</span>
      <span className="knowledge-graph-readonly">只读 · 首期</span>
      <button type="button" className="text-button" aria-label="刷新图谱" onClick={load}>刷新</button>
    </div>
    <div className="knowledge-graph-filters" role="group" aria-label="实体类型筛选">
      <button type="button" aria-pressed={typeFilter === 'all'} className={typeFilter === 'all' ? 'active' : ''}
        onClick={() => setTypeFilter('all')}>全部 {total}</button>
      {(Object.keys(TYPE_LABEL) as GraphEntityType[]).map((type) => (
        <button key={type} type="button" aria-pressed={typeFilter === type}
          className={typeFilter === type ? 'active' : ''} onClick={() => setTypeFilter(typeFilter === type ? 'all' : type)}>
          {TYPE_LABEL[type]} {typeCounts.get(type) ?? 0}
        </button>
      ))}
      <button type="button" aria-pressed={includeSuperseded} className={includeSuperseded ? 'active' : ''}
        onClick={() => setIncludeSuperseded((value) => !value)}>包含已被取代的事实</button>
    </div>
    <div className="knowledge-graph-body">
      <div className="knowledge-graph-canvas">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`知识图谱：${total} 个实体，${edgeTotal} 条关系`}>
          {businessEdges.map((edge) => {
            const from = nodeById.get(edge.fromId)
            const to = nodeById.get(edge.toId)
            if (from === undefined || to === undefined) return null
            const mx = (from.x + to.x) / 2
            const my = (from.y + to.y) / 2
            return <g key={edge.edgeId}>
              <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} className="kg-edge kg-edge-business" />
              <text x={mx} y={my - 4} className="kg-edge-label" textAnchor="middle">{EDGE_LABEL[edge.kind]}</text>
            </g>
          })}
          {expertCollab.map((edge) => {
            const from = nodeById.get(edge.fromId)
            const to = nodeById.get(edge.toId)
            if (from === undefined || to === undefined) return null
            return <line key={`${edge.fromId}-${edge.toId}-${edge.kind}`}
              x1={from.x} y1={from.y} x2={to.x} y2={to.y}
              className={edge.kind === 'handoff' ? 'kg-edge kg-edge-handoff' : 'kg-edge kg-edge-collab'} />
          })}
          {placed.filter((node) => node.family === 'business' ? visibleIds.has(node.id) : true).map((node) => (
            <g key={node.id} className="kg-node" role="button" tabIndex={0}
              aria-label={`${node.label}（${node.sub}）`}
              onClick={() => pickNode(node)}
              onKeyDown={(event) => { if (event.key === 'Enter') pickNode(node) }}>
              <circle cx={node.x} cy={node.y} r={node.family === 'expert' ? 13 : 17}
                className={`kg-node-circle kg-node-${node.family === 'expert' ? 'expert' : node.type}${node.status === 'superseded' ? ' kg-node-superseded' : ''}${selected?.family === node.family && (selected.family === 'business' ? selected.entity.entityId === node.id : selected.node.nodeId === node.id) ? ' kg-node-selected' : ''}`} />
              <text x={node.x} y={node.y + (node.family === 'expert' ? 4 : 5)} className="kg-node-label" textAnchor="middle">
                {node.family === 'expert' ? node.label.slice(0, 2) : node.label.slice(0, 4)}
              </text>
              <text x={node.x} y={node.y + 30} className="kg-node-sub" textAnchor="middle">{node.label.length > 8 ? `${node.label.slice(0, 8)}…` : node.label}</text>
            </g>
          ))}
        </svg>
      </div>
      <aside className="knowledge-graph-detail" aria-label="实体详情">
        {selectedDetail === null
          ? <p className="page-note">选择一个实体查看事实、来源与关联任务。</p>
          : selectedDetail.kind === 'business'
            ? <>
              <h3>{selectedDetail.entity.title}</h3>
              <p className="kg-detail-meta">{TYPE_LABEL[selectedDetail.entity.type]} · {selectedDetail.entity.status === 'current' ? '当前有效' : '已被取代'}</p>
              {selectedDetail.entity.summary !== null ? <p>{selectedDetail.entity.summary}</p> : null}
              {selectedDetail.entity.facts.length > 0
                ? <ul className="kg-facts">
                  {selectedDetail.entity.facts.map((fact, index) => (
                    <li key={index} className={fact.status === 'superseded' ? 'kg-fact-superseded' : ''}>
                      <span>{fact.text}</span>
                      <em>{[fact.source, fact.at?.slice(0, 10), fact.status === 'superseded' ? '已被取代' : ''].filter(Boolean).join(' · ')}</em>
                    </li>
                  ))}
                </ul>
                : <p className="page-note">暂无事实记录。</p>}
              {selectedDetail.related.length > 0
                ? <div><h4>关联关系</h4><ul>{selectedDetail.related.map((row, index) => <li key={index}>{row.kind} → {row.other}</li>)}</ul></div>
                : null}
              {selectedDetail.sources.length > 0
                ? <div><h4>来源</h4><ul>{selectedDetail.sources.map((source) => <li key={source}>{source}</li>)}</ul></div>
                : null}
            </>
            : <>
              <h3>{selectedDetail.node.alias}</h3>
              <p className="kg-detail-meta">{selectedDetail.node.title} · {selectedDetail.node.origin === 'builtin' ? '内置专家' : '自建专家'}</p>
              <p className="page-note">专家节点由注册表与自建目录物化；协作关系按 flow runs 与审核报告在 90 天窗口内读时计算。</p>
              {selectedDetail.links.length > 0
                ? <div><h4>协作关系</h4><ul>{selectedDetail.links.map((row, index) => <li key={index}>{row.kind} → {row.other}{row.count > 1 ? `（${row.count} 次）` : ''}</li>)}</ul></div>
                : <p className="page-note">90 天内暂无协作记录。</p>}
            </>}
      </aside>
    </div>
  </section>
}
