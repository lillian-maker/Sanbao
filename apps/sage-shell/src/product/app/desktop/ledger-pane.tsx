import type { ReactNode } from 'react'
import type { DesktopReadoutDiagnostics, DesktopReadoutDomainStores } from './client.js'

const LEDGER_ROWS: readonly {
  readonly key: keyof DesktopReadoutDomainStores
  readonly label: string
  readonly path: string
  readonly mechanism: string
}[] = [
  { key: 'briefs', label: '会话简报账本 (Session Briefs)', path: 'sessions/briefs.json', mechanism: 'EX-02 · 会话意图与上下文溯源' },
  { key: 'specs', label: '规格契约账本 (Matter Specs)', path: 'matters/specs.json', mechanism: 'UG-03 · Spec 规格驱动契约' },
  { key: 'outcomes', label: '确定性验收账本 (Outcome Rubrics)', path: 'matters/outcomes.json', mechanism: 'CA-05 · Outcome 五类交付验收' },
  { key: 'goals', label: '目标收敛账本 (Matter Goals)', path: 'matters/goals.json', mechanism: 'EX-05 / UG-04 · Goal 目标收敛' },
  { key: 'schedules', label: '错峰巡检账本 (Automation Schedules)', path: 'automations/schedules.json', mechanism: 'EX-07 / CA-04 · Loop 错峰定时任务' },
  { key: 'flowRuns', label: '多专家接力账本 (WakerFlow Runs)', path: 'matters/flow-runs.json', mechanism: 'QW-03 / UG-05 · 多专家交接契约' },
  { key: 'reviews', label: '三视角评审账本 (Ultra Reviews)', path: 'matters/reviews.json', mechanism: 'UG-07 · Ultra Review 三视角评审' },
  { key: 'dreams', label: '知识提炼候选账本 (Memory Dreams)', path: 'knowledge/dreams/dreams.json', mechanism: 'CA-07 · Dreams 候选记忆提炼' },
  { key: 'auditEvents', label: '零内容责任链审计 (Zero-Content Audit)', path: 'audit/audit-log.jsonl', mechanism: 'EN-05 / CA-02 · EffectiveContext 指纹日志' },
  { key: 'metricsIndicators', label: '效能与返工归因指标 (Analytics Metrics)', path: 'analytics/metrics.json', mechanism: 'EN-06 / EX-18 · 个人效能与合规拦截指标' },
]

export function LedgerPane({ domainStores, diagnostics }: {
  readonly domainStores?: DesktopReadoutDomainStores
  readonly diagnostics?: DesktopReadoutDiagnostics
}): ReactNode {
  return <section className="settings-observed" aria-label="审计与账本">
    <header>
      <h2>审计与账本</h2>
      <p>
        {domainStores === undefined
          ? '领域账本读数尚未接通——不据此断言账本为空。'
          : '直接读取本机 $SAGE_ROOT 下 10 大 Qoder 领域账本与零内容审计日志的实时记录条数（0600 原子落盘）。'}
      </p>
    </header>
    {diagnostics !== undefined
      ? <p className="page-note" role="status" data-diagnostics-verified={String(diagnostics.manifestVerified)}>
        本机运行时诊断：Harness <code>{diagnostics.harnessVersion ?? '未核验'}</code> · Profile <code>{diagnostics.profileGeneration ?? '未核验'}</code> · Manifest <code>{diagnostics.manifestSha256Short ?? '未核验'}</code>（{diagnostics.manifestVerified ? '已核验' : '未核验'}）
      </p>
      : null}
    <section className="settings-observed-group" aria-label="Qoder 10 大领域账本">
      <h3>Qoder 10 大领域账本实时读数</h3>
      <ul>
        {LEDGER_ROWS.map((row) => {
          const count = domainStores !== undefined ? domainStores[row.key] : null
          return <li className="settings-observed-row" key={row.key} data-ledger-store={row.key} data-ledger-count={count === null ? 'unverified' : String(count)}>
            <span className="settings-row-text">
              <strong>{row.label}</strong>
              <small><code>$SAGE_ROOT/{row.path}</code> · {row.mechanism}</small>
            </span>
            <span className="settings-observed-state">
              {count === null ? '未核验' : count > 0 ? `已生成 · ${String(count)} 条` : '未生成 · 0 条'}
            </span>
          </li>
        })}
      </ul>
    </section>
  </section>
}
