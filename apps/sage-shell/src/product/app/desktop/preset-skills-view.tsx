/** Frame 43/45: the skills tab lists Sage's own preset skills by business group, each card saying
 *  「用于 N 位专家」; the detail shows only fields the repository actually holds (title, summary, SOP,
 *  experts). Fields the design draws but no data source carries (前置条件 / 需要的资料 / 产出 / 验收条件)
 *  are not rendered and not placeholdered (ADR-0448 D6). */
import { useState, type ReactNode } from 'react'
import { presetSkillCatalog, type PresetSkill } from './preset-skills.js'

export function PresetSkillsSection({ query }: { readonly query: string }): ReactNode {
  const catalog = presetSkillCatalog()
  const [open, setOpen] = useState<string | null>(null)
  const q = query.trim().toLowerCase()
  const matches = (s: PresetSkill) => q === '' || s.title.toLowerCase().includes(q) || s.id.toLowerCase().includes(q)
    || s.experts.some((e) => e.alias.toLowerCase().includes(q) || e.title.toLowerCase().includes(q))
  const detail = open === null ? undefined : catalog.byId.get(open)
  return <section className="preset-skills" aria-label="预置技能">
    <p className="page-note extensions-section-label">预置技能 · {catalog.total} 项 · 按业务组</p>
    <p className="page-note">随 53 位数字员工的岗位技能包预置；运行时作为提示词方法包注入会话，不是已安装的 SKILL.md。</p>
    {catalog.groups.map((group) => {
      const visible = group.skills.filter(matches)
      if (visible.length === 0) return null
      return <section key={group.group} className="preset-skills-group" aria-label={group.group}>
        <h2>{group.group}<span className="extensions-count">{String(visible.length)}</span></h2>
        <ul className="extensions-list preset-skills-list">
          {visible.map((skill) => <li key={skill.id} className="extensions-row" data-skill-id={skill.id}>
            <button type="button" className="preset-skill-card" aria-label={`技能 ${skill.title}`} aria-expanded={open === skill.id}
              onClick={() => setOpen(open === skill.id ? null : skill.id)}>
              <span className="extensions-row-name">{skill.title}</span>
              <small className="extensions-row-origin">用于 {String(skill.experts.length)} 位专家{skill.hasSop ? ' · 有 SOP' : ''}</small>
            </button>
          </li>)}
        </ul>
      </section>
    })}
    {detail === undefined ? null
      : <article className="preset-skill-detail" aria-label={`技能详情 ${detail.title}`}>
        <header><h2>{detail.title}</h2><small>{detail.id}</small></header>
        {detail.summary === null ? null : <p>{detail.summary}</p>}
        <p className="page-note">使用的专家（{String(detail.experts.length)}）：{detail.experts.map((e) => `${e.alias}（${e.title}）`).join('、')}</p>
        <button type="button" className="text-button" aria-label="关闭技能详情" onClick={() => setOpen(null)}>关闭</button>
      </article>}
  </section>
}
