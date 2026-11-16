import { useState, type ReactNode } from 'react'
import type { Page } from './desktop-home-content.js'
import type { DesktopPlaybook } from './client.js'
import { EXPERT_REGISTRY } from '../../expert-registry.generated.js'
import { explainRefusal } from './reason-copy.js'

/** 编排视图（帧 21）与存为 Playbook（帧 22）。
 *
 *  ADR-0441 / B6 之后 Playbook 域已存在：`PlaybookRecord`（name + steps[{ordinal,instruction,
 *  expertRef}] + savedFrom）经 `POST /.sage/playbook` 存取，自动化定义可绑定并发起运行记录。
 *  仍缺的是编排运行时：没有多专家并行执行记录，Playbook 的「运行」目前只写运行行、不逐步执行。
 *  所以本页不画泳道画布；「存为 Playbook」只在 store 可写时启用。 */

export function OrchestrationPage({ navigate, playbooks, onSaved }: {
  readonly navigate?: (page: Page) => void
  readonly playbooks?: readonly DesktopPlaybook[]
  /** Present only when the store is writable; absent keeps the honest "not wired" answer. */
  readonly onSaved?: (request: { readonly name: string; readonly steps: readonly { readonly instruction: string, readonly expertRef: string | null }[] }) => Promise<string | null>
}): ReactNode {
  const [name, setName] = useState('')
  const [steps, setSteps] = useState('')
  const [stepExperts, setStepExperts] = useState<Record<number, string>>({})
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const parsedSteps = steps.split('\n').map(line => line.trim()).filter(line => line !== '')
  const resolveStepExpert = (instruction: string, idx: number): { readonly instruction: string, readonly expertRef: string | null } => {
    const picked = stepExperts[idx]
    if (picked !== undefined && picked !== '') return { instruction, expertRef: picked }
    const m = instruction.match(/^@([^\s:：]+)[:：\s]+(.+)$/u)
    if (m !== null) {
      const target = m[1]!.trim()
      const found = EXPERT_REGISTRY.experts.find((e) => e.id === target || e.alias === target || e.title === target)
      if (found !== undefined) return { instruction: m[2]!.trim(), expertRef: found.id }
    }
    return { instruction, expertRef: null }
  }
  const canSave = onSaved !== undefined && name.trim() !== '' && parsedSteps.length > 0 && !busy
  return <section className="welcome-content partition-page" aria-label="编排视图">
    <header className="partition-header">
      <div>
        <h1>编排视图</h1>
        <p className="page-note">多位专家如何协作推进同一件事。</p>
      </div>
      {navigate === undefined
        ? null
        : <button type="button" className="text-button" aria-label="返回任务输入" onClick={() => navigate('新任务')}>返回任务输入</button>}
    </header>
    <p className="workspace-note" role="status">
      编排视图尚未接通：本机没有多专家并行执行的运行时记录。Playbook 可以保存与运行，见下方。
    </p>
    <section className="usage-card" aria-label="存为 Playbook">
      <h2>存为 Playbook</h2>
      <p className="page-note">把一段编排存下来，之后在自动化编辑里选中并运行。</p>
      <label className="workspace-create-field">名称
        <input aria-label="Playbook 名称" value={name} disabled={onSaved === undefined || busy}
          placeholder="例如：每晚上架前检查" onChange={event => setName(event.currentTarget.value)} />
      </label>
      <label className="workspace-create-field">步骤（每行一步，支持 @专家别名 指定或下方选择）
        <textarea aria-label="Playbook 步骤" rows={4} value={steps} disabled={onSaved === undefined || busy}
          placeholder={'核对库存与价格\n生成上架文案\n交付前复核资质'} onChange={event => setSteps(event.currentTarget.value)} />
      </label>
      {parsedSteps.length > 0 && onSaved !== undefined
        ? <ul className="workspace-list" aria-label="步骤专家绑定">
          {parsedSteps.map((stepText, idx) => <li key={idx} className="matter-row">
            <span className="control-item-badge">{`步骤 ${String(idx + 1)}`}</span>
            <small className="partition-row-note">{stepText}</small>
            <select aria-label={`步骤 ${String(idx + 1)} 负责专家`} value={stepExperts[idx] ?? ''} disabled={busy}
              onChange={(event) => { const val = event.currentTarget.value; setStepExperts((prev) => ({ ...prev, [idx]: val })) }}>
              <option value="">默认通道（自动分派）</option>
              {EXPERT_REGISTRY.experts.map((expert) => <option key={expert.id} value={expert.id}>{`${expert.alias} · ${expert.title}`}</option>)}
            </select>
          </li>)}
        </ul>
        : null}
      <button type="button" className="primary-button" aria-label="存为 Playbook"
        disabled={!canSave}
        onClick={() => {
          if (onSaved === undefined) return
          setBusy(true); setNote('')
          void onSaved({
            name: name.trim(),
            steps: parsedSteps.map((instruction, idx) => resolveStepExpert(instruction, idx)),
          }).then((code) => {
            setBusy(false)
            if (code === null) { setNote('已保存。可以在自动化编辑里选中它。'); setName(''); setSteps(''); setStepExperts({}) }
            else setNote(explainRefusal('保存被拒绝', code))
          })
        }}>存为 Playbook</button>
      {onSaved === undefined
        ? <p className="workspace-note" role="status">Playbook 存储不可用，因此不能保存。</p>
        : null}
      {note !== '' ? <p className="workspace-note" role="status">{note}</p> : null}
      <p className="page-note">
        {playbooks === undefined
          ? '已保存的 Playbook 尚未读取。'
          : playbooks.length === 0
            ? '还没有保存过 Playbook。'
            : `已有 ${String(playbooks.length)} 个 Playbook：${playbooks.map(book => book.name).join('、')}。`}
      </p>
      {playbooks !== undefined && playbooks.length > 0
        ? <ul className="workspace-list" aria-label="已保存 Playbook 列表">
          {playbooks.map((book) => <li key={book.playbookRef} className="matter-row partition-row">
            <div className="partition-row-main">
              <strong>{book.name}</strong>
              <small>{book.steps.map((st) => {
                const exp = st.expertRef === null ? null : EXPERT_REGISTRY.experts.find((e) => e.id === st.expertRef)
                return `${st.ordinal}. ${exp !== undefined && exp !== null ? `[${exp.alias}] ` : ''}${st.instruction}`
              }).join(' → ')}</small>
            </div>
            <span className="control-item-badge">{`${String(book.steps.length)} 步`}</span>
          </li>)}
        </ul>
        : null}
    </section>
    <section className="usage-card" aria-label="现在可以做什么">
      <h2>现在可以做什么</h2>
      <ul className="style-matrix-list">
        <li>在新建任务里用 @ 指定一位专家，交办目标会带入该专家的技能与工作方式。</li>
        <li>在输入区「编排」菜单里生成编排草稿：那是一段提示词文本，不是可保存的编排对象。</li>
        <li>做好的编排如果想留用，目前只能复制文本自行保存。</li>
      </ul>
    </section>
    <section className="usage-card" aria-label="还需要什么">
      <h2>编排视图与 Playbook 还需要什么</h2>
      <ul className="style-matrix-list">
        <li>泳道编排：每位专家的步骤、依赖与产出位置的可视化与编辑。</li>
        <li>步骤执行：Playbook 运行目前只产生运行记录，不逐步执行步骤。</li>
        <li>运行结果：每次执行的分支结果、失败重试与定时触发的真实执行。</li>
      </ul>
    </section>
  </section>
}
