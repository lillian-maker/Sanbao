import { useEffect, useState, type ReactNode } from 'react'
import { BillingEstimateSection } from './billing-estimate-section.js'
import type { DesktopUsage, DesktopUsageTokens } from '../client/client.js'
import type { Page } from '../desktop-home-content.js'
import { ParameterField } from '../composer/parameter-field.js'
import type { SettingsController, SettingsControllerSnapshot } from './settings-controller.js'
import { decideUsageAlert, usageAlertSentence } from './usage-alert.js'

/** 用量与账单（帧 62/63）。
 *
 *  数据只有一处来源：main 投影的 `usage`（`UsageStatus`）。它有三个诚实答案，本页照实显示：
 *  `read` 给真实数字，`unavailable` 给原因码，`undefined`（尚未读到）给「尚未读取」。
 *  **没有第四个答案「当作 0」**：把缺读数画成 0% 会让人误以为额度充足。
 *
 *  帧 63 的三张汇总卡（本期额度 / 本回合用量 / 账单与发票）共用这一条读数。
 *  本地估算记录走 `/.sage/billing`（Q-L1 本地推算），由 BillingEstimateSection 自取数：
 *  只显示真实生成的 BILL- 估算快照与价目表，不填任何厂商账单金额。
 *  第三方账单、发票与官网加购没有 provider 且按 Q-L2 决策不接入外部支付页——
 *  「账单与发票」卡与「本期消耗明细」只写明缺什么，不显示占位金额或外链。 */

/**
 * ADR-0446: the alert thresholds, edited with the Blender-style field (ADR-0444).
 *
 * Why this section exists at all: before it, the usage page could only *look*. A user reading
 * "remaining 12 / 20" had no way to make Sage speak up before it hit zero — the number was inert.
 *
 * The three states stay apart, exactly like the quota cards above:
 *  - `null` = no alert set. The field shows 未设置, never 0 ("never warn" is a different choice).
 *  - a number = a saved threshold, read back from the route, not from this component's memory.
 *  - `settings === undefined` = the controller is absent for this page, so the section says so
 *    instead of drawing a control that would silently drop every edit.
 *
 * A save publishes only after the authoritative re-read, so a refused POST leaves the stored
 * value on screen rather than the number the user typed.
 */
function UsageThresholds({ settings, usage }: { readonly settings?: SettingsController, readonly usage: DesktopUsage | undefined }): ReactNode {
  const [snapshot, setSnapshot] = useState<SettingsControllerSnapshot | undefined>(() => settings?.snapshot())
  useEffect(() => {
    if (settings === undefined) return undefined
    const unsubscribe = settings.subscribe(setSnapshot)
    void settings.refresh()
    return unsubscribe
  }, [settings])

  if (settings === undefined) {
    return <p className="workspace-note" role="status">告警线暂时不能在这里设置。</p>
  }
  if (snapshot === undefined) return <p className="workspace-note" role="status">还没有读到告警线。</p>
  if (snapshot.read.kind === 'unavailable') {
    return <p className="workspace-note" role="status">
      {'告警线暂时读不出来，这不代表没有告警。'}
    </p>
  }

  const save = settings.saveUsageThresholds
  const stored = snapshot.read.value.usage
  const busy = snapshot.saving
  const note = snapshot.lastSave === 'saved'
    ? '已保存到本机。'
    : snapshot.lastSave === 'refused'
      ? '保存未完成：本机未确认，仍显示上次保存的值。'
      : undefined
  return <>
    <ParameterField label="套餐额度告警阈值" value={stored.planRemainingPercent} min={0} max={100}
      step={1} snap="integer" unit="%" defaultValue={0} disabled={busy || save === undefined}
      onChange={(next) => { void settings.saveUsageThresholds?.({ planRemainingPercent: next }) }}
      {...(note === undefined ? {} : { note })} />
    <ParameterField label="资源包告警阈值" value={stored.resourcesRemainingPercent} min={0} max={100}
      step={1} snap="integer" unit="%" defaultValue={0} disabled={busy || save === undefined}
      onChange={(next) => { void settings.saveUsageThresholds?.({ resourcesRemainingPercent: next }) }} />
    <p className="workspace-note" role="status">
      {save === undefined
        ? '阈值只能读取：本页没有保存端口，编辑不会落盘。'
        : '清空该字段表示暂不告警，与把它设为 0 不是同一件事。'}
    </p>
    <UsageAlertVerdict usage={usage} thresholds={{
      state: 'read',
      planRemainingPercent: stored.planRemainingPercent,
      resourcesRemainingPercent: stored.resourcesRemainingPercent,
    }} />
  </>
}

/**
 * ADR-0447: the verdict, computed from the reading and the threshold the route just returned.
 *
 * Four answers, each with its own sentence so none can be mistaken for another:
 *  - `alerting` names the quota, the reading and the line;
 *  - `clear`    says the check ran and nothing crossed — only when both sides were read;
 *  - `unknown`  names what could not be read (a missing reading is never "you are fine");
 *  - no line    says no threshold is set, which is not "no alert".
 * Nothing is stored: this is a decision over facts the page already holds, so re-reading cannot
 * accumulate duplicate alerts the way a notification record would.
 */
function UsageAlertVerdict({ usage, thresholds }: {
  readonly usage: DesktopUsage | undefined
  readonly thresholds: { readonly state: 'read', readonly planRemainingPercent: number | null, readonly resourcesRemainingPercent: number | null }
}): ReactNode {
  if (thresholds.planRemainingPercent === null && thresholds.resourcesRemainingPercent === null) {
    return <p className="workspace-note" role="status">还没有设置告警线，因此不会提示。</p>
  }
  if (usage === undefined) return <p className="workspace-note" role="status">还没有读到用量，读到后才会判断是否告警。</p>

  const decision = decideUsageAlert({ usage, thresholds })
  if (decision.state === 'alerting') {
    return <div className="usage-alert" role="alert" aria-label="额度告警">
      {decision.alerts.map((alert) => <p key={alert.quota} className="usage-alert-line">{usageAlertSentence(alert)}</p>)}
    </div>
  }
  if (decision.state === 'unknown') {
    return <p className="workspace-note" role="status">
      {'告警线已设置，但用量暂时读不出来，这不代表额度充足。'}
    </p>
  }
  return <p className="workspace-note" role="status">当前剩余比例高于告警线，没有告警。</p>
}

function percentOf(quota: { readonly remaining: number, readonly total: number }): number | null {
  if (quota.total <= 0) return null
  return Math.round((quota.remaining / quota.total) * 100)
}

function QuotaCard({ title, quota }: { readonly title: string, readonly quota: { readonly remaining: number, readonly total: number } }): ReactNode {
  const percent = percentOf(quota)
  return <section className="usage-card" aria-label={title}>
    <h2>{title}</h2>
    <p className="usage-figure">
      <strong>{String(quota.remaining)}</strong>
      <span>{` / ${String(quota.total)}`}</span>
    </p>
    {percent === null ? null : <div className="usage-bar" role="img" aria-label={`剩余 ${String(percent)}%`}>
      <span style={{ width: `${String(percent)}%` }} />
    </div>}
  </section>
}

export function UsageBillingPage({ usage, tokens, navigate, settings }: { readonly usage: DesktopUsage | undefined, readonly tokens?: DesktopUsageTokens, readonly navigate: (page: Page) => void, readonly settings?: SettingsController }): ReactNode {
  return <section className="welcome-content partition-page" aria-label="用量与账单">
    <header className="partition-header">
      <div>
        <h1>用量与账单</h1>
        <p className="page-note">查看套餐额度与资源包的用量；账单明细本版本暂未开放。</p>
      </div>
      <button type="button" className="text-button" aria-label="返回任务输入" onClick={() => navigate('新任务')}>返回任务输入</button>
    </header>
    <div className="usage-cards">
      <section className="usage-card" aria-label="本期额度">
        <h2>本期额度</h2>
        {usage === undefined
          ? <p className="workspace-note" role="status">还没有读到用量。</p>
          : usage.state === 'unavailable'
            ? <p className="workspace-note" role="status" data-reason={usage.reason}>{'用量暂时读不出来，这不代表额度充足或已用完。'}</p>
            : <>
              <QuotaCard title="套餐额度" quota={usage.plan} />
              <QuotaCard title="资源包" quota={usage.resources} />
              <p className="workspace-note" role="status">{`读取时间：${usage.readAt}`}</p>
            </>}
      </section>
      <section className="usage-card" aria-label="本回合消耗">
        <h2>本回合用量</h2>
        {tokens === undefined
          ? <p className="workspace-note" role="status">还没有读到本回合消耗。</p>
          : tokens.state === 'unavailable'
            ? <p className="workspace-note" role="status" data-reason={tokens.reason}>{'本回合消耗暂时读不出来，这不代表没有消耗。'}</p>
            : <>
              <p className="usage-figure">
                <strong>{tokens.pressureTokens === null ? '未提供' : String(tokens.pressureTokens)}</strong>
                {tokens.contextWindow === null ? null : <span>{` / ${String(tokens.contextWindow)} tokens（上下文窗口）`}</span>}
              </p>
              <p className="workspace-note" role="status">
                这是模型上下文占用量，来自本机回合投影；它不等于套餐额度，也不代表账单金额。
              </p>
            </>}
      </section>
      <section className="usage-card" aria-label="额度告警阈值">
        <h2>额度告警阈值</h2>
        <UsageThresholds {...(settings === undefined ? {} : { settings })} usage={usage} />
      </section>
      <section className="usage-card" aria-label="账单与发票">
        <h2>账单与发票</h2>
        <p className="workspace-note" role="status">
          第三方账单、发票申请与官网加购未接入：本版本不跳转外部支付页，也不显示任何占位金额；本机估算记录见下方「本地用量估算」。
        </p>
      </section>
    </div>
    <BillingEstimateSection />
    <section className="usage-card" aria-label="本期消耗明细">
      <h2>本期消耗明细</h2>
      <table>
        <thead>
          <tr>
            <th scope="col">时间</th>
            <th scope="col">类型</th>
            <th scope="col">用量</th>
            <th scope="col">来源</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td colSpan={4}>按任务的消耗明细暂无数据源：本机台账只按事件类型汇总（见上方「本地用量估算」的账期明细），不按任务拆分，不显示任何金额。</td>
          </tr>
        </tbody>
      </table>
    </section>
  </section>
}
