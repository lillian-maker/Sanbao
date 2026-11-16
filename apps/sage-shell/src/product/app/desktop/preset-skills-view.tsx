/** Frame 43/45 + ADR-0491 D12: the skills tab lists Sage's own preset skills by business group
 *  as matrix cards; tapping a card opens a full-page detail showing only fields the repository
 *  actually holds (title, summary, SOP brief, experts). Fields the design draws but no data
 *  source carries (前置条件 / 需要的资料 / 产出 / 验收条件) are not rendered and not
 *  placeholdered (ADR-0448 D6). */
import type { ReactNode } from 'react'
import { presetSkillCatalog, type PresetSkill } from './preset-skills.js'
import { SKILL_SOP_BRIEFS } from './expert-skill-bundles.js'
import { ExtensionCard, ExtensionDetailShell } from './extension-items.js'

export function presetSkillMatchesQuery(skill: PresetSkill, q: string): boolean {
  return q === '' || skill.title.toLowerCase().includes(q) || skill.id.toLowerCase().includes(q)
    || skill.experts.some((e) => e.alias.toLowerCase().includes(q) || e.title.toLowerCase().includes(q))
}

export function PresetSkillGroups({ query, onOpen }: {
  readonly query: string
  readonly onOpen: (skill: PresetSkill) => void
}): ReactNode {
  const catalog = presetSkillCatalog()
  const q = query.trim().toLowerCase()
  return <section className="preset-skills" aria-label="预置技能">
    <p className="page-note extensions-section-label">预置技能 · {catalog.total} 项 · 按业务组</p>
    <p className="page-note">随 53 位数字员工的岗位技能包预置；运行时作为提示词方法包注入会话，不是已安装的 SKILL.md。</p>
    {catalog.groups.map((group) => {
      const visible = group.skills.filter((skill) => presetSkillMatchesQuery(skill, q))
      if (visible.length === 0) return null
      return <section key={group.group} className="preset-skills-group" aria-label={group.group}>
        <h2>{group.group}<span className="extensions-count">{String(visible.length)}</span></h2>
        <div className="market-snapshot-grid" role="region" aria-label={`${group.group}技能`}>
          {visible.map((skill) => <ExtensionCard key={skill.id} id={skill.id} title={skill.title}
            badges={[
              { label: '预置', badge: 'origin' },
              ...(skill.hasSop ? [{ label: '有 SOP', badge: 'info' as const }] : []),
            ]}
            note={`用于 ${String(skill.experts.length)} 位专家`}
            onOpen={() => onOpen(skill)} />)}
        </div>
      </section>
    })}
  </section>
}

export function PresetSkillDetail({ skill, onBack }: {
  readonly skill: PresetSkill
  readonly onBack: () => void
}): ReactNode {
  const brief = SKILL_SOP_BRIEFS[skill.id]
  return <ExtensionDetailShell backLabel="技能" title={skill.title}
    meta={`预置 · ${skill.id}${skill.hasSop ? ' · 有 SOP' : ''}`}
    ariaLabel={`技能详情 ${skill.title}`} onBack={onBack}>
    {skill.summary !== null ? <p className="page-note">{skill.summary}</p> : null}
    <section className="extension-detail-section" aria-label="使用专家">
      <h2>使用专家 <span>{String(skill.experts.length)}</span></h2>
      <p className="page-note">{skill.experts.map((e) => `${e.alias}（${e.title} · ${e.group}）`).join('、')}</p>
    </section>
    {brief !== undefined
      ? <section className="extension-detail-section" aria-label="SOP 简报">
        <h2>SOP 简报</h2>
        <pre aria-label="SOP 简报内容"><code>{brief.sop}</code></pre>
      </section>
      : null}
  </ExtensionDetailShell>
}
