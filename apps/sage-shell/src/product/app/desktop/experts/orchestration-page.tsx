import { useState, type ReactNode } from 'react'
import type { Page } from '../desktop-home-content.js'
import type { DesktopPlaybook, DesktopPlaybookRun, DesktopPlaybookRunStep } from '../client/client.js'
import { EXPERT_REGISTRY } from '../../../expert-registry.generated.js'
import { explainRefusal } from '../ui/reason-copy.js'
import { fetchSessionSubRuns, type DesktopSubRuns } from '../lifecycle-actions.js'
import { OrchestrationEvolutionSection } from './orchestration-evolution-section.js'

const RUN_STEP_STATUS_LABEL: Record<DesktopPlaybookRunStep['status'], string> = {
  unrun: '未执行',
  running: '运行中',
  succeeded: '已完成',
  failed: '失败',
  skipped: '已跳过',
}

interface SwimlaneStepNode {
  readonly ordinal: number
  readonly instruction: string
  readonly expertRef: string | null
  readonly status: DesktopPlaybookRunStep['status']
  readonly outputRef: string | null
  readonly reason: string | null
  readonly dependsOn?: readonly number[]
}

interface PlacedSwimlaneNode extends SwimlaneStepNode {
  readonly laneIndex: number
  readonly waveIndex: number
  readonly x: number
  readonly y: number
}

function buildSwimlaneLayout(steps: readonly SwimlaneStepNode[]): {
  readonly lanes: readonly { readonly key: string, readonly label: string }[]
  readonly nodes: readonly PlacedSwimlaneNode[]
  readonly edges: readonly { readonly from: PlacedSwimlaneNode, readonly to: PlacedSwimlaneNode }[]
  readonly width: number
  readonly height: number
} {
  const laneOrder: string[] = []
  const laneLabels = new Map<string, string>()
  for (const st of steps) {
    const key = st.expertRef ?? '__default__'
    if (!laneLabels.has(key)) {
      laneOrder.push(key)
      if (st.expertRef === null) {
        laneLabels.set(key, '默认通道')
      } else {
        const exp = EXPERT_REGISTRY.experts.find((e) => e.id === st.expertRef)
        laneLabels.set(key, exp !== undefined ? `${exp.alias} · ${exp.title}` : st.expertRef)
      }
    }
  }
  const waveByOrd = new Map<number, number>()
  for (const st of steps) {
    const deps = st.dependsOn !== undefined ? st.dependsOn : (st.ordinal > 1 ? [st.ordinal - 1] : [])
    let maxDepWave = -1
    for (const d of deps) {
      const w = waveByOrd.get(d)
      if (w !== undefined && w > maxDepWave) maxDepWave = w
    }
    waveByOrd.set(st.ordinal, maxDepWave + 1)
  }
  const LANE_HEADER_W = 160
  const WAVE_COL_W = 220
  const LANE_H = 76
  const NODE_H = 48
  const maxWave = Math.max(0, ...waveByOrd.values())
  const width = Math.max(640, LANE_HEADER_W + (maxWave + 1) * WAVE_COL_W + 32)
  const height = Math.max(120, laneOrder.length * LANE_H + 24)

  const nodeByOrd = new Map<number, PlacedSwimlaneNode>()
  const nodes: PlacedSwimlaneNode[] = steps.map((st) => {
    const key = st.expertRef ?? '__default__'
    const laneIndex = Math.max(0, laneOrder.indexOf(key))
    const waveIndex = waveByOrd.get(st.ordinal) ?? 0
    const x = LANE_HEADER_W + waveIndex * WAVE_COL_W + 20
    const y = laneIndex * LANE_H + Math.round((LANE_H - NODE_H) / 2) + 12
    const placed: PlacedSwimlaneNode = { ...st, laneIndex, waveIndex, x, y }
    nodeByOrd.set(st.ordinal, placed)
    return placed
  })

  const edges: { readonly from: PlacedSwimlaneNode, readonly to: PlacedSwimlaneNode }[] = []
  for (const st of nodes) {
    const deps = st.dependsOn !== undefined ? st.dependsOn : (st.ordinal > 1 ? [st.ordinal - 1] : [])
    for (const depOrd of deps) {
      const from = nodeByOrd.get(depOrd)
      if (from !== undefined) edges.push({ from, to: st })
    }
  }
  return {
    lanes: laneOrder.map((key) => ({ key, label: laneLabels.get(key) ?? key })),
    nodes,
    edges,
    width,
    height,
  }
}

/** 编排视图（帧 21）与存为 Playbook（帧 22）。
 *
 *  ADR-0441 / B6 之后 Playbook 域已存在：`PlaybookRecord`（name + steps[{ordinal,instruction,
 *  expertRef}] + savedFrom）经 `POST /.sage/playbook` 存取，自动化定义可绑定并发起运行记录。
 *  ADR-0493 P1 建立步级状态契约（unrun / running / succeeded / failed / skipped）：在多专家
 *  执行引擎（P2）接通前，运行记录中各步骤诚实呈现为「未执行」，不伪造完成状态。 */

export function OrchestrationPage({ navigate, playbooks, playbookRuns, onSaved, onRunPlaybook }: {
  readonly navigate?: (page: Page) => void
  readonly playbooks?: readonly DesktopPlaybook[]
  readonly playbookRuns?: readonly DesktopPlaybookRun[]
  /** Present only when the store is writable; absent keeps the honest "not wired" answer. */
  readonly onSaved?: (request: { readonly name: string; readonly steps: readonly { readonly instruction: string, readonly expertRef: string | null, readonly dependsOn?: readonly number[] }[] }) => Promise<string | null>
  readonly onRunPlaybook?: (playbookRef: string) => Promise<string | null>
}): ReactNode {
  const [name, setName] = useState('')
  const [steps, setSteps] = useState('')
  const [stepExperts, setStepExperts] = useState<Record<number, string>>({})
  const [stepDeps, setStepDeps] = useState<Record<number, string>>({})
  const [selectedCanvasTarget, setSelectedCanvasTarget] = useState<string>('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const parsedSteps = steps.split('\n').map(line => line.trim()).filter(line => line !== '')
  const resolveStepDeps = (idx: number): readonly number[] | undefined => {
    const mode = stepDeps[idx] ?? ''
    if (mode === '' || idx === 0) return undefined
    if (mode === 'parallel') return []
    if (mode === 'all-prev') return Array.from({ length: idx }, (_, i) => i + 1)
    if (mode.startsWith('dep:')) {
      const n = Number(mode.slice(4))
      if (Number.isSafeInteger(n) && n >= 1 && n <= idx) return [n]
    }
    return undefined
  }
  const resolveStepExpert = (instruction: string, idx: number): { readonly instruction: string, readonly expertRef: string | null, readonly dependsOn?: readonly number[] } => {
    const dependsOn = resolveStepDeps(idx)
    const depField = dependsOn === undefined ? {} : { dependsOn }
    const picked = stepExperts[idx]
    if (picked !== undefined && picked !== '') return { instruction, expertRef: picked, ...depField }
    const m = instruction.match(/^@([^\s:：]+)[:：\s]+(.+)$/u)
    if (m !== null) {
      const target = m[1]!.trim()
      const found = EXPERT_REGISTRY.experts.find((e) => e.id === target || e.alias === target || e.title === target)
      if (found !== undefined) return { instruction: m[2]!.trim(), expertRef: found.id, ...depField }
    }
    return { instruction, expertRef: null, ...depField }
  }
  const formatDepsTag = (ordinal: number, dependsOn?: readonly number[]): string => {
    if (dependsOn === undefined) return ''
    if (dependsOn.length === 0) return ordinal > 1 ? ' [∥并行]' : ''
    return ` [依赖#${dependsOn.join(',#')}]`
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
      {(playbookRuns ?? []).length > 0
        ? `已读取 ${String(playbookRuns!.length)} 条 Playbook 运行记录：下方展示各步执行状态、产出回执与专家泳道拓扑（DAG）。`
        : '编排视图尚未接通实时流式画布：本机没有多专家并行执行的运行时记录。Playbook 可以保存、配置步骤依赖（DAG）与运行，见下方。'}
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
            {idx > 0
              ? <select aria-label={`步骤 ${String(idx + 1)} 依赖关系`} value={stepDeps[idx] ?? ''} disabled={busy}
                onChange={(event) => { const val = event.currentTarget.value; setStepDeps((prev) => ({ ...prev, [idx]: val })) }}>
                <option value="">{`顺承步骤 ${String(idx)}`}</option>
                <option value="parallel">无前置依赖（并行启动）</option>
                {idx >= 2 ? <option value="all-prev">{`汇聚全部前序（步骤 1–${String(idx)}）`}</option> : null}
                {Array.from({ length: idx }, (_, depIdx) => <option key={depIdx + 1} value={`dep:${String(depIdx + 1)}`}>{`仅依赖步骤 ${String(depIdx + 1)}`}</option>)}
              </select>
              : null}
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
            if (code === null) { setNote('已保存。可以在自动化编辑里选中它。'); setName(''); setSteps(''); setStepExperts({}); setStepDeps({}) }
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
                return `${st.ordinal}. ${exp !== undefined && exp !== null ? `[${exp.alias}] ` : ''}${st.instruction}${formatDepsTag(st.ordinal, st.dependsOn)}`
              }).join(' → ')}</small>
            </div>
            <span className="control-item-badge">{`${String(book.steps.length)} 步`}</span>
            {onRunPlaybook !== undefined
              ? <button type="button" className="text-button" aria-label={`运行 Playbook ${book.name}`} disabled={busy}
                onClick={() => {
                  setBusy(true); setNote('')
                  void onRunPlaybook(book.playbookRef).then((code) => {
                    setBusy(false)
                    setNote(code === null ? `已按顺序执行「${book.name}」并记录各步结果。` : explainRefusal('运行被拒绝', code))
                  })
                }}>立即运行</button>
              : null}
          </li>)}
        </ul>
        : null}
      {playbookRuns !== undefined && playbookRuns.length > 0
        ? <div aria-label="Playbook 运行记录与步级状态">
          <h3>最近运行记录（步级状态）</h3>
          <ul className="workspace-list" aria-label="Playbook 运行记录列表">
            {playbookRuns.map((run) => <li key={run.runRef} className="matter-row partition-row">
              <div className="partition-row-main">
                <strong>{`${run.playbookName} · ${run.startedAt}`}</strong>
                <small>
                  {(run.steps ?? []).length === 0
                    ? `共 ${String(run.stepCount)} 步 · 未执行`
                    : (run.steps ?? []).map((st) => {
                      const exp = st.expertRef === null ? null : EXPERT_REGISTRY.experts.find((e) => e.id === st.expertRef)
                      // ADR-0493 D12: an ack is shown as delivery, never as completion.
                      const ack = st.ackRef === undefined || st.ackRef === null ? '' : ` · 已投递 ${st.ackRef}`
                      const detail = st.outputRef !== null
                        ? ` · 产出 ${st.outputRef}`
                        : `${st.reason !== null ? ` · ${st.reason}` : ''}${ack}`
                      return `${String(st.ordinal)}. ${exp !== undefined && exp !== null ? `[${exp.alias}] ` : ''}${st.instruction}${formatDepsTag(st.ordinal, st.dependsOn)}（${RUN_STEP_STATUS_LABEL[st.status]}${detail}）`
                    }).join(' → ')}
                </small>
              </div>
              <span className="control-item-badge">{`${String(run.stepCount)} 步`}</span>
            </li>)}
          </ul>
        </div>
        : null}
      {playbookRuns !== undefined && playbookRuns.length > 0
        ? <OrchestrationEvolutionSection runs={playbookRuns} />
        : null}
      {(() => {
        const hasRuns = playbookRuns !== undefined && playbookRuns.length > 0
        const hasBooks = playbooks !== undefined && playbooks.length > 0
        if (!hasRuns && !hasBooks) return null
        const targetOptions: { readonly id: string, readonly label: string, readonly steps: readonly SwimlaneStepNode[] }[] = [
          ...(playbookRuns ?? []).filter((r) => (r.steps ?? []).length > 0).map((r) => ({
            id: `run:${r.runRef}`,
            label: `运行记录：${r.playbookName}（${r.startedAt}）`,
            steps: (r.steps ?? []).map((st) => ({
              ordinal: st.ordinal,
              instruction: st.instruction,
              expertRef: st.expertRef,
              status: st.status,
              outputRef: st.outputRef,
              reason: st.reason,
              ...(st.dependsOn === undefined ? {} : { dependsOn: st.dependsOn }),
            })),
          })),
          ...(playbooks ?? []).map((b) => ({
            id: `book:${b.playbookRef}`,
            label: `Playbook 定义：${b.name}`,
            steps: b.steps.map((st) => ({
              ordinal: st.ordinal,
              instruction: st.instruction,
              expertRef: st.expertRef,
              status: 'unrun' as const,
              outputRef: null,
              reason: null,
              ...(st.dependsOn === undefined ? {} : { dependsOn: st.dependsOn }),
            })),
          })),
        ]
        if (targetOptions.length === 0) return null
        const activeOption = targetOptions.find((o) => o.id === selectedCanvasTarget) ?? targetOptions[0]!
        const swimlane = buildSwimlaneLayout(activeOption.steps)
        return <div aria-label="编排泳道画布">
          <div className="partition-header">
            <h3>专家泳道与依赖拓扑（DAG）</h3>
            {targetOptions.length > 1
              ? <select aria-label="切换泳道视图对象" value={activeOption.id}
                onChange={(event) => setSelectedCanvasTarget(event.currentTarget.value)}>
                {targetOptions.map((opt) => <option key={opt.id} value={opt.id}>{opt.label}</option>)}
              </select>
              : null}
          </div>
          <svg viewBox={`0 0 ${String(swimlane.width)} ${String(swimlane.height)}`} role="img"
            aria-label={`编排泳道拓扑图：${String(swimlane.lanes.length)} 条专家泳道，${String(swimlane.nodes.length)} 个步骤`}>
            {swimlane.lanes.map((lane, idx) => {
              const y = idx * 76 + 12
              return <g key={lane.key} data-lane-key={lane.key}>
                <rect x={0} y={y} width={swimlane.width} height={68} rx={8} fill="var(--sage-surface-subtle, rgba(128,128,128,0.06))" />
                <text x={12} y={y + 38} fontSize={12} fontWeight={600} fill="var(--sage-text, currentColor)">{lane.label}</text>
              </g>
            })}
            {swimlane.edges.map(({ from, to }) => {
              const x1 = from.x + 176
              const y1 = from.y + 24
              const x2 = to.x
              const y2 = to.y + 24
              const cx = Math.round((x1 + x2) / 2)
              return <path key={`edge-${String(from.ordinal)}-${String(to.ordinal)}`}
                d={`M ${String(x1)} ${String(y1)} C ${String(cx)} ${String(y1)}, ${String(cx)} ${String(y2)}, ${String(x2)} ${String(y2)}`}
                fill="none" stroke="var(--sage-border-strong, #888)" strokeWidth={1.5} />
            })}
            {swimlane.nodes.map((node) => {
              const titleText = node.instruction.length > 10 ? `${node.instruction.slice(0, 10)}…` : node.instruction
              const statusText = RUN_STEP_STATUS_LABEL[node.status]
              return <g key={node.ordinal} data-step-ordinal={node.ordinal} data-step-status={node.status}>
                <rect x={node.x} y={node.y} width={176} height={48} rx={8}
                  fill="var(--sage-surface, #fff)" stroke="var(--sage-border, #ccc)" strokeWidth={1.2} />
                <text x={node.x + 10} y={node.y + 20} fontSize={12} fontWeight={600} fill="var(--sage-text, currentColor)">
                  {`#${String(node.ordinal)} ${titleText}`}
                </text>
                <text x={node.x + 10} y={node.y + 38} fontSize={11} fill="var(--sage-text-muted, #666)">
                  {`${statusText}${node.outputRef !== null ? ` · ${node.outputRef}` : node.reason !== null ? ` · ${node.reason}` : ''}`}
                </text>
              </g>
            })}
          </svg>
        </div>
      })()}
    </section>
    <details className="matter-admin-details">
      <summary>编排说明与边界</summary>
      <section className="usage-card" aria-label="现在可以做什么">
        <h2>现在可以做什么</h2>
        <ul className="style-matrix-list">
          <li>在新建任务里用 @ 指定一位专家，交办目标会带入该专家的技能与工作方式。</li>
          <li>在上方「存为 Playbook」中按步绑定负责专家与前置依赖（顺承 / 并行启动 / 汇聚前序），一键发起波次执行并查看专家泳道拓扑图。</li>
          <li>在输入区「编排」菜单里生成编排草稿：那是一段提示词文本，不是可保存的编排对象。</li>
          <li>做好的编排草稿文本如果想留用，目前只能复制文本自行保存，或粘贴到上方步骤框存为 Playbook。</li>
        </ul>
      </section>
      <section className="usage-card" aria-label="还需要什么">
        <h2>编排视图与 Playbook 还需要什么</h2>
        <ul className="style-matrix-list">
          <li>泳道编排：画布内直接拖拽改写专家步骤与连线（当前泳道画布为基于真实定义的只读拓扑视图）。</li>
          <li>步骤执行：单步失败后的原地重试与断点续跑（当前前置步骤失败会将下游依赖步骤标记为已跳过）。</li>
          <li>运行结果：定时调度器到期后的无人值守自动编排执行与分支条件路由。</li>
        </ul>
      </section>
    </details>
    <SubRunsPanel />
</section>
}

/** A10: the active session's subagent children. The route binds the active matter itself, so the
 *  panel is about "this conversation", not about one historic run. */
function SubRunsPanel(): ReactNode {
  const [read, setRead] = useState<DesktopSubRuns | null>(null)
  const [busy, setBusy] = useState(false)
  const load = async (): Promise<void> => {
    setBusy(true)
    try { setRead(await fetchSessionSubRuns()) } finally { setBusy(false) }
  }
  const LABEL: Record<string, string> = { running: '进行中', completed: '已完成', failed: '失败', unreadable: '读不到' }
  return <details className="workspace-note" aria-label="当前会话的子运行">
    <summary>当前会话的子运行</summary>
    <button type="button" className="text-button" aria-label="刷新子运行" disabled={busy} onClick={() => { void load() }}>
      {busy ? '正在读取…' : '读取子运行'}
    </button>
    {read === null ? <p className="page-note">读取后显示这次会话派出的子运行；没有子运行时也会明说。</p>
      : read.state === 'unavailable' ? <p className="page-note" role="status">{explainRefusal('读不到子运行', read.code, '这不代表没有子运行。')}</p>
        : read.subRuns.length === 0 ? <p className="page-note" role="status">这次会话还没有派出子运行。</p>
          : <ul className="workspace-list" aria-label="子运行列表">
            {read.subRuns.map((run) => <li key={run.sessionId} className="matter-row partition-row" data-sub-run-id={run.sessionId}>
              <span className="control-item-badge">{LABEL[run.state] ?? run.state}</span>
              <strong>{run.sessionId}</strong>
              <small className="page-note">{run.excerpt ?? '还没有输出摘要'}</small>
            </li>)}
          </ul>}
  </details>
}
