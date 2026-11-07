import { useState, type ReactNode } from 'react'
import { EXPERT_REGISTRY, type ExpertRecord } from './expert-registry.generated.js'
import { Icon } from './icons.js'

/** 专家团队（帧 30）与专家协作网络（帧 29）。
 *
 *  两者都只呈现注册表里**真实存在**的结构，不做推断：
 *  - 团队 = `assets/experts/expert-registry.json` 的 `groups`（8 个经营域）加 3 席无组的
 *    管理身份。成员数与注册表逐条对应，不另算一份。
 *  - 协作网络 = 同一 group 的成员关系（组织事实），加上 MGT 对全部业务组的「管理身份」边
 *    （注册表用 `group: null` 表达它们不属于任何一个经营域，这是它唯一的真实含义）。
 *
 *  两者**都不表示**运行时协作或交办关系：注册表是 `design_only`，`productionAuthorized` 为
 *  false（构建脚本会拒绝其它值）。所以这里不画「正在协作」「已交办」这类需要运行时事实的
 *  状态——那会是一条假的关系。 */

const UNGROUPED_LABEL = '管理身份（不属于单一经营域）'

function groupsOf(experts: readonly ExpertRecord[]): { readonly name: string, readonly members: readonly ExpertRecord[] }[] {
  const order: string[] = []
  const byGroup = new Map<string, ExpertRecord[]>()
  for (const expert of experts) {
    const key = expert.group ?? UNGROUPED_LABEL
    if (!byGroup.has(key)) { byGroup.set(key, []); order.push(key) }
    byGroup.get(key)?.push(expert)
  }
  return order.map(name => ({ name, members: byGroup.get(name) ?? [] }))
}

export function ExpertTeamsPage({ onOpenExpert }: { readonly onOpenExpert?: (expert: ExpertRecord) => void }): ReactNode {
  const [openGroup, setOpenGroup] = useState<string | null>(null)
  const groups = groupsOf(EXPERT_REGISTRY.experts)
  const { managers, agents, total } = EXPERT_REGISTRY.counts
  return <section className="welcome-content partition-page" aria-label="专家团队">
    <header className="partition-header">
      <div>
        <h1>专家团队</h1>
        <p className="page-note">{`按经营域分组的内置专家，共 ${String(total)} 位（管理身份 ${String(managers)} · 岗位专家 ${String(agents)}）。`}</p>
      </div>
    </header>
    <p className="workspace-note" role="status">
      目录为设计目录：分组来自注册表的组织事实，不代表权限、在岗状态或已交办任务。
    </p>
    <ul className="workspace-list partition-list" aria-label="专家分组">
      {groups.map(group => {
        const open = openGroup === group.name
        return <li key={group.name} className="matter-row partition-row team-row">
          <div className="partition-row-main">
            <strong>{group.name}</strong>
            <small>{`${String(group.members.length)} 位`}</small>
          </div>
          <button type="button" className="text-button" aria-label={`展开 ${group.name}`} aria-expanded={open}
            onClick={() => setOpenGroup(open ? null : group.name)}>{open ? '收起' : '展开'}</button>
          {open
            ? <ul className="workspace-list team-members" aria-label={`${group.name} 成员`}>
              {group.members.map(member => <li key={member.id} className="matter-row">
                <span>{member.title}</span>
                <small>{member.alias}</small>
                {onOpenExpert === undefined
                  ? null
                  : <button type="button" className="text-button" aria-label={`查看 ${member.alias} 资料`} onClick={() => onOpenExpert(member)}>资料</button>}
              </li>)}
            </ul>
            : null}
        </li>
      })}
    </ul>
  </section>
}

export function ExpertNetworkPage({ onOpenExpert }: { readonly onOpenExpert?: (expert: ExpertRecord) => void }): ReactNode {
  const groups = groupsOf(EXPERT_REGISTRY.experts)
  const managers = EXPERT_REGISTRY.experts.filter(expert => expert.roleKind === 'MGT')
  return <section className="welcome-content partition-page" aria-label="专家协作网络">
    <header className="partition-header">
      <div>
        <h1>专家协作网络</h1>
        <p className="page-note">管理身份与各经营域的对应关系，以及同一经营域内的同事关系。</p>
      </div>
    </header>
    <p className="workspace-note" role="status">
      关系来自注册表的分组字段：同一经营域互为同事，管理身份不属于单一经营域。这不是运行时协作记录。
    </p>
    <section className="usage-card" aria-label="管理身份">
      <h2>管理身份</h2>
      <ul className="workspace-list" aria-label="管理身份列表">
        {managers.map(manager => <li key={manager.id} className="matter-row">
          <span>{manager.title}</span>
          <small>{manager.alias}</small>
          {onOpenExpert === undefined
            ? null
            : <button type="button" className="text-button" aria-label={`查看 ${manager.alias} 资料`} onClick={() => onOpenExpert(manager)}>资料</button>}
        </li>)}
      </ul>
    </section>
    <section className="usage-card" aria-label="经营域">
      <h2>经营域</h2>
      <ul className="workspace-list" aria-label="经营域列表">
        {groups.filter(group => group.name !== UNGROUPED_LABEL).map(group => <li key={group.name} className="matter-row partition-row">
          <div className="partition-row-main">
            <strong>{group.name}</strong>
            <small>{group.members.map(member => member.alias).join(' · ')}</small>
          </div>
          <Icon name="expert" size={14} />
        </li>)}
      </ul>
    </section>
  </section>
}
