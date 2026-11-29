import type { ReactNode } from 'react'

import type { DesktopRouteMetrics } from '../route-metrics-parsers.js'

/** A17: the models pane's per-route usage section. Extracted so the pane stays under the 800-line
 *  census cap; it renders only what the reader produced, and says so when nothing is attributed. */
export function RouteMetricsSection({ routeMetrics }: { readonly routeMetrics?: DesktopRouteMetrics | null }): ReactNode {
  if (routeMetrics === undefined || routeMetrics === null) return null
  return <section className="settings-observed-group settings-observed-card" aria-label="按模型路由的用量">
    <div className="settings-observed-row">
      <span className="settings-row-text"><strong>按模型路由的用量</strong>
        <small>按发送时的默认路由归因；本机遥测，只统计已归因的轮次</small></span>
    </div>
    {routeMetrics.routes.length === 0
      ? <p className="settings-observed-note">{routeMetrics.unattributedTurns > 0
        ? `还没有可归因的轮次；有 ${String(routeMetrics.unattributedTurns)} 轮未记录路由。`
        : '还没有可归因的轮次。'}</p>
      : <ul className="settings-observed-note" aria-label="路由用量列表">
        {routeMetrics.routes.map((bucket) => <li key={bucket.route}>
          {`${bucket.route}：${String(bucket.turns)} 轮（失败 ${String(bucket.failedTurns)}） · 输入 ${String(bucket.inputTokens)} · 输出 ${String(bucket.outputTokens)} · 缓存读 ${String(bucket.cacheReadTokens)}`}
          {bucket.failuresByCode.length === 0 ? null : <small className="settings-observed-detail">{`失败码：${bucket.failuresByCode.map((entry) => `${entry.code} ×${String(entry.turns)}`).join(' · ')}${bucket.failureCodesOmitted > 0 ? `（另 ${String(bucket.failureCodesOmitted)} 种未列出）` : ''}`}</small>}
        </li>)}
      </ul>}
    {routeMetrics.routes.length > 0 && routeMetrics.unattributedTurns > 0
      ? <p className="settings-observed-note">{`另有 ${String(routeMetrics.unattributedTurns)} 轮未记录路由，未计入上表。`}</p>
      : null}
  </section>
}
