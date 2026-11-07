import { useState, type ReactNode } from 'react'
import type { Page } from './desktop-home-content.js'
import type { DesktopPlaybook } from './client.js'

/** 编排视图（帧 21）与存为 Playbook（帧 22）。
 *
 *  当前**没有编排或 Playbook 的领域事实**：`contracts.ts` 没有 Playbook 类型，没有编排路由，
 *  也没有多专家并行执行的运行时记录。产品里唯一相关的是一条提示词模板
 *  （`composer-context-extras.tsx` 的「WakerFlow 编排」，生成一段 Markdown 填进草稿）——
 *  那是文本生成，不是可保存、可选择、可运行的编排对象。
 *
 *  所以本页不画泳道画布，也不给「存为 Playbook」。画出来的泳道只能是写死的占位，而「存为」
 *  按下去没有落盘目标。这里改为说明真实缺口与现有能力的边界，让用户知道现在能做什么。 */

export function OrchestrationPage({ navigate, playbooks, onSaved }: {
  readonly navigate?: (page: Page) => void
  readonly playbooks?: readonly DesktopPlaybook[]
  /** Present only when the store is writable; absent keeps the honest "not wired" answer. */
  readonly onSaved?: (request: { readonly name: string; readonly steps: readonly { readonly instruction: string, readonly expertRef: string | null }[] }) => Promise<string | null>
}): ReactNode {
  const [name, setName] = useState('')
  const [steps, setSteps] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const parsedSteps = steps.split('\n').map(line => line.trim()).filter(line => line !== '')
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
      <p className="page-note">把一段编排存下来，之后在自动化编辑里选中并运行（帧 22 → 59）。</p>
      <label className="workspace-create-field">名称
        <input aria-label="Playbook 名称" value={name} disabled={onSaved === undefined || busy}
          placeholder="例如：每晚上架前检查" onChange={event => setName(event.currentTarget.value)} />
      </label>
      <label className="workspace-create-field">步骤（每行一步）
        <textarea aria-label="Playbook 步骤" rows={4} value={steps} disabled={onSaved === undefined || busy}
          placeholder={'核对库存与价格\n生成上架文案\n交付前复核资质'} onChange={event => setSteps(event.currentTarget.value)} />
      </label>
      <button type="button" className="send-button" aria-label="存为 Playbook"
        disabled={!canSave}
        onClick={() => {
          if (onSaved === undefined) return
          setBusy(true); setNote('')
          void onSaved({
            name: name.trim(),
            steps: parsedSteps.map(instruction => ({ instruction, expertRef: null })),
          }).then((code) => {
            setBusy(false)
            if (code === null) { setNote('已保存。可以在自动化编辑里选中它。'); setName(''); setSteps('') }
            else setNote(`保存被拒绝（${code}）。`)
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
    </section>
    <section className="usage-card" aria-label="现在可以做什么">
      <h2>现在可以做什么</h2>
      <ul className="style-matrix-list">
        <li>在新建任务里用 @ 指定一位专家，交办目标会带入该专家的技能与工作方式。</li>
        <li>在输入区「编排」菜单里生成 WakerFlow 七要素草稿：那是一段提示词文本，不是可保存的编排对象。</li>
        <li>做好的编排如果想留用，目前只能复制文本自行保存。</li>
      </ul>
    </section>
    <section className="usage-card" aria-label="还需要什么">
      <h2>编排视图与 Playbook 还需要什么</h2>
      <ul className="style-matrix-list">
        <li>泳道编排：每位专家的步骤、依赖与产出位置的可视化与编辑。</li>
        <li>Playbook 存储：可命名保存、可被自动化引用、可运行的编排对象。</li>
        <li>运行记录：每次编排执行的分支结果与失败重试。</li>
      </ul>
    </section>
  </section>
}
