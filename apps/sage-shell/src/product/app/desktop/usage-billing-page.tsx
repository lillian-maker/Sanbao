import type { ReactNode } from 'react'
import type { DesktopUsage, DesktopUsageTokens } from './client.js'
import type { Page } from './desktop-home-content.js'

/** 用量与账单（帧 63）。
 *
 *  数据只有一处来源：main 投影的 `usage`（`UsageStatus`）。它有三个诚实答案，本页照实显示：
 *  `read` 给真实数字，`unavailable` 给原因码，`undefined`（尚未读到）给「尚未读取」。
 *  **没有第四个答案「当作 0」**：把缺读数画成 0% 会让人误以为额度充足。
 *
 *  帧 63 的三张汇总卡（本期额度 / 本回合 Token 消耗 / 账单与发票）共用这一条读数。
 *  账单列表、账单详情、加购与发票都没有 provider（`/.sage/*` 里没有对应路由，Host 也没有
 *  账单端点），因此「本期消耗明细」只画表头骨架并写明缺什么、缺在哪一层，不填任何金额行。
 *  帧 65 的「跳转官网加购」是外部链接动作，不依赖读数，标为未接通而不是假造一个额度包。 */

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

export function UsageBillingPage({ usage, tokens, navigate }: { readonly usage: DesktopUsage | undefined, readonly tokens?: DesktopUsageTokens, readonly navigate: (page: Page) => void }): ReactNode {
  return <section className="welcome-content partition-page" aria-label="用量与账单">
    <header className="partition-header">
      <div>
        <h1>用量与账单</h1>
        <p className="page-note">套餐额度与资源包的读数来自本机运行服务；账单明细尚未接通。</p>
      </div>
      <button type="button" className="text-button" aria-label="返回任务输入" onClick={() => navigate('新任务')}>返回任务输入</button>
    </header>
    <div className="usage-cards">
      <section className="usage-card" aria-label="本期额度">
        <h2>本期额度</h2>
        {usage === undefined
          ? <p className="workspace-note" role="status">用量尚未读取。</p>
          : usage.state === 'unavailable'
            ? <p className="workspace-note" role="status">{`用量读数不可用（原因码 ${usage.reason}）；不据此断言额度充足或耗尽。`}</p>
            : <>
              <QuotaCard title="套餐额度" quota={usage.plan} />
              <QuotaCard title="资源包" quota={usage.resources} />
              <p className="workspace-note" role="status">{`读取时间：${usage.readAt}`}</p>
            </>}
      </section>
      <section className="usage-card" aria-label="本回合消耗">
        <h2>本回合 Token 消耗</h2>
        {tokens === undefined
          ? <p className="workspace-note" role="status">本回合消耗尚未读取。</p>
          : tokens.state === 'unavailable'
            ? <p className="workspace-note" role="status">{`本回合消耗不可用（原因码 ${tokens.reason}）；不据此断言没有消耗。`}</p>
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
      <section className="usage-card" aria-label="账单与发票">
        <h2>账单与发票</h2>
        <p className="workspace-note" role="status">
          账单列表、账单详情与发票申请尚未接通：本机没有账单服务端点，不显示任何占位金额。
        </p>
      </section>
    </div>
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
            <td colSpan={4}>消耗明细尚未接通：本机没有账单服务端点，不显示任何金额。</td>
          </tr>
        </tbody>
      </table>
    </section>
  </section>
}
