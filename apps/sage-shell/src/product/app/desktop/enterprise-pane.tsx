import type { ReactNode } from 'react'

/** 企业管理（帧 75-78）。
 *
 *  设计稿要求四个 pane：成员与部门、额度、策略与审计、办理离职，且「仅管理员可见」。
 *
 *  当前产品**没有任何企业组织域事实**：`contracts.ts` 里唯一带成员概念的是事项分组
 *  （`TaskGroup.memberIds`，那是任务分组不是组织），账号投影只有 `role: 'user' | 'assistant'`
 *  这一条消息角色，没有管理员身份、部门、企业额度池或离职流程。
 *
 *  所以这里**不画成员行、不画额度数字、不画离职表单**。帧 75 的席位汇总条与成员表头只作为
 *  结构骨架出现，数值一律「未接通」，表体写明不含任何成员行；画出任何一项都只能是假数据，
 *  而企业域的错误假数据代价最高（会让人以为权限或配额存在）。其余三个 pane 用同一块诚实
 *  说明，把「缺什么、缺在哪一层」一次讲清。
 *
 *  管理员门控也做不了：没有判定依据就无法诚实隐藏，与其假装门控，不如明说它未建立。 */

const ENTERPRISE_PANES = [
  { id: 'members', title: '成员与部门', needs: '组织成员名册、部门层级、成员角色（管理员 / 所有者 / 普通成员）' },
  { id: 'quota', title: '额度', needs: '企业额度池、部门额度分配、个人额度下限与调剂开关' },
  { id: 'policy', title: '策略与审计', needs: '审批规则、策略命中记录与近 90 天审计日志导出' },
  { id: 'offboarding', title: '办理离职', needs: '接手人选择、交接清单、离职确认与事项移交' },
] as const

const SEAT_FIELDS = ['总席位', '已分配', '邀请预留', '可分配'] as const
const MEMBER_COLUMNS = ['成员', '部门', '角色', '状态'] as const

export function EnterprisePane({ id }: { readonly id: (typeof ENTERPRISE_PANES)[number]['id'] }): ReactNode {
  const pane = ENTERPRISE_PANES.find(entry => entry.id === id) ?? ENTERPRISE_PANES[0]
  return <section className="settings-pane" aria-label={pane.title}>
    <h1>{pane.title}</h1>
    {pane.id === 'members'
      ? <>
        <section className="usage-card" aria-label="席位分配汇总">
          <h2>席位分配</h2>
          <div className="usage-cards">
            {SEAT_FIELDS.map(field => <div key={field} className="usage-card">
              <span className="page-note">{field}</span>
              <strong>未接通</strong>
            </div>)}
          </div>
        </section>
        <section className="usage-card" aria-label="成员表头骨架">
          <h2>成员表头骨架</h2>
          <table>
            <thead>
              <tr>{MEMBER_COLUMNS.map(column => <th key={column} scope="col">{column}</th>)}</tr>
            </thead>
            <tbody>
              <tr><td colSpan={MEMBER_COLUMNS.length}>组织成员名册尚未接通，表格不含任何成员行。</td></tr>
            </tbody>
          </table>
        </section>
      </>
      : null}
    <p className="workspace-note" role="status">
      企业管理尚未接通：本机没有组织域数据，本页不显示任何成员、额度或离职记录。
    </p>
    <section className="usage-card" aria-label="需要的数据">
      <h2>这个页面需要什么</h2>
      <p className="page-note">{pane.needs}</p>
    </section>
    <p className="workspace-note" role="status">
      管理员可见性也未建立：没有角色来源就无法诚实隐藏，因此四个企业管理页对当前账号一律可见但为空。
    </p>
  </section>
}
