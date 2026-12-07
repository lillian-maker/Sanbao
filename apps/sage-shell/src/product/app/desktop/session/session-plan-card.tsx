import { useState, type ReactNode } from 'react'

import { Icon } from '../ui/icons.js'
import { explainRefusal } from '../ui/reason-copy.js'
import {
  acceptDesktopPlan,
  executeDesktopPlanStep,
  prepareDesktopPlanStep,
  type DesktopPlanStepCard,
} from './plans.js'
import type { DesktopPlans } from './session.js'
import {
  SessionEstimatePanel,
  type EstimatePanelData,
  type EstimatePanelState,
} from './session-estimate-panel.js'

const STEP_READINESS_LABEL: Readonly<Record<'ready' | 'not-ready' | 'unknown', { readonly text: string; readonly tone: 'success' | 'warning' | 'brand' }>> = {
  ready: { text: '已就绪', tone: 'success' },
  'not-ready': { text: '暂未就绪', tone: 'warning' },
  unknown: { text: '待核验', tone: 'brand' },
}

export function SessionPlanCard({ plans, onPlansChanged }: {
  readonly plans?: DesktopPlans | null
  readonly onPlansChanged?: () => void
}): ReactNode {
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [prepared, setPrepared] = useState<{
    readonly planId: string
    readonly planTitle: string
    readonly stepNo: number
    readonly card: DesktopPlanStepCard
  } | null>(null)
  const [estimateStateOverride, setEstimateStateOverride] = useState<EstimatePanelState | null>(null)
  const [wasRejected, setWasRejected] = useState(false)
  const [scopeOverride, setScopeOverride] = useState<string | null>(null)
  const [editingStepKey, setEditingStepKey] = useState<string | null>(null)
  const [editingStepDraft, setEditingStepDraft] = useState('')
  const [stepTitleOverrides, setStepTitleOverrides] = useState<Readonly<Record<string, string>>>({})

  if (plans === undefined || plans === null) return null
  if (plans.state === 'unavailable') {
    return <section className="sage-chat-card-l1 sage-plan-card" aria-label="行动方案">
      <div className="sage-chat-card-head">
        <strong><Icon name="clock" size={14} /> 行动方案</strong>
        <span className="sage-tone-badge" data-tone="warning">暂不可用</span>
      </div>
      <p className="control-note" role="status">方案记录暂时读不出来——不据此断言没有方案。</p>
    </section>
  }
  if (plans.plans.length === 0) return null

  const acceptPlan = async (planId: string) => {
    if (busyKey !== null) return
    setBusyKey(`accept:${planId}`)
    setNote('')
    try {
      const outcome = await acceptDesktopPlan(planId)
      if (outcome.kind === 'ok') {
        setNote('已签收方案（仅确认方案范围，不会自动执行）。')
        onPlansChanged?.()
      } else if (outcome.kind === 'refused') {
        setNote(explainRefusal('签收方案未受理', outcome.code))
      } else {
        setNote('签收超时，请刷新核对当前方案状态。')
      }
    } finally {
      setBusyKey(null)
    }
  }

  const prepareStep = async (planId: string, planTitle: string, stepNo: number) => {
    if (busyKey !== null) return
    setBusyKey(`prepare:${planId}:${String(stepNo)}`)
    setNote('')
    try {
      const outcome = await prepareDesktopPlanStep(planId, stepNo)
      if (outcome.kind === 'prepared') {
        const sameStep = prepared !== null && prepared.planId === planId && prepared.stepNo === stepNo
        if (!sameStep) {
          setWasRejected(false)
          const tuned = stepTitleOverrides[`${planId}:${String(stepNo)}`]
          setScopeOverride(tuned !== undefined ? `${planTitle} · 第 ${String(stepNo)} 步：${tuned}` : null)
        }
        setEstimateStateOverride(null)
        setPrepared({ planId, planTitle, stepNo, card: outcome.card })
        setNote(`第 ${String(stepNo)} 步确认卡已就绪，请核对前置条件。`)
      } else if (outcome.kind === 'refused') {
        setEstimateStateOverride(null)
        setNote(explainRefusal('准备确认卡未受理', outcome.code))
      } else {
        setEstimateStateOverride(null)
        setNote('准备确认卡超时，请刷新后重试。')
      }
    } finally {
      setBusyKey(null)
    }
  }

  const executePrepared = async () => {
    if (prepared === null || busyKey !== null) return
    setBusyKey(`exec:${prepared.planId}:${String(prepared.stepNo)}`)
    setNote('')
    try {
      const outcome = await executeDesktopPlanStep(prepared.planId, prepared.stepNo, prepared.card.confirmationId)
      if (outcome.kind === 'settled') {
        setNote(`第 ${String(prepared.stepNo)} 步已完成执行回执。`)
        onPlansChanged?.()
      } else if (outcome.kind === 'not-ready') {
        setNote(explainRefusal('当前环境尚不支持直接运行此步骤', outcome.code))
      } else if (outcome.kind === 'refused') {
        setNote(explainRefusal('步骤执行未受理', outcome.code))
      } else {
        setNote('步骤执行状态待确认，请刷新方案列表。')
      }
    } finally {
      setBusyKey(null)
    }
  }

  const baseEstimateState: EstimatePanelState = prepared === null
    ? 'unavailable'
    : prepared.card.costEstimate.state === 'estimated'
      ? (wasRejected ? 'rejected-estimated' : 'estimated')
      : 'unavailable'
  const effectiveEstimateState: EstimatePanelState = estimateStateOverride ?? baseEstimateState
  const preparedEstimate: EstimatePanelData | null = prepared === null
    ? null
    : {
        state: effectiveEstimateState,
        scopeSummary: scopeOverride ?? `${prepared.planTitle} · 第 ${String(prepared.stepNo)} 步`,
        estimatedUsageLabel: prepared.card.costEstimate.state === 'estimated' ? prepared.card.costEstimate.label : null,
        code: prepared.card.costEstimate.note,
      }

  const refreshPreparedEstimate = async (): Promise<void> => {
    if (prepared === null) return
    setEstimateStateOverride('checking')
    await prepareStep(prepared.planId, prepared.planTitle, prepared.stepNo)
  }

  return <section className="sage-chat-card-l2 sage-plan-card" data-tone="brand" aria-label="行动方案">
    <div className="sage-chat-card-head">
      <h3><Icon name="check" size={14} /> 行动方案（{String(plans.plans.length)}）</h3>
      {plans.lastStepRun !== undefined && plans.lastStepRun !== null
        ? <span className="sage-tone-badge" data-tone="brand" data-step-state={plans.lastStepRun.state}>最近步骤：{{
          succeeded: '已完成',
          completed: '已完成',
          failed: '未完成',
          running: '执行中',
          skipped: '已跳过',
          cancelled: '已取消',
          blocked: '已拦截',
          accepted: '已受理',
          queued: '排队中',
        }[plans.lastStepRun.state] ?? '已更新'}</span>
        : null}
    </div>
    {plans.plans.map((plan) => (
      <div key={plan.planId} className="sage-plan-item">
        <div className="sage-chat-card-head">
          <strong>{plan.title}</strong>
          <span className="sage-tone-badge" data-tone={plan.state === 'accepted' ? 'success' : 'brand'}>
            {plan.state === 'accepted' ? '已签收' : '待签收'}
          </span>
        </div>
        <ol className="sage-plan-steps">
          {plan.steps.map((step) => {
            const badge = STEP_READINESS_LABEL[step.readiness]
            const stepKey = `${plan.planId}:${String(step.stepNo)}`
            const effectiveTitle = stepTitleOverrides[stepKey] ?? step.title
            const isTuned = stepTitleOverrides[stepKey] !== undefined
            const isEditingStep = editingStepKey === stepKey
            return <li key={step.stepNo} className="sage-plan-step">
              {isEditingStep
                ? <>
                  <input type="text" className="sg-field" aria-label={`微调步骤输入 ${plan.title} 第 ${String(step.stepNo)} 步`}
                    value={editingStepDraft} onChange={(event) => setEditingStepDraft(event.target.value)} />
                  <button type="button" className="text-button" onClick={() => {
                    const trimmed = editingStepDraft.trim()
                    if (trimmed !== '') {
                      setStepTitleOverrides((prev) => ({ ...prev, [stepKey]: trimmed }))
                      if (prepared !== null && prepared.planId === plan.planId && prepared.stepNo === step.stepNo) {
                        setScopeOverride(`${plan.title} · 第 ${String(step.stepNo)} 步：${trimmed}`)
                      }
                      setNote(`已微调第 ${String(step.stepNo)} 步说明（待确认卡执行时生效）。`)
                    }
                    setEditingStepKey(null)
                  }}>应用微调</button>
                  <button type="button" className="text-button" onClick={() => setEditingStepKey(null)}>取消</button>
                </>
                : <>
                  <span className="sage-plan-step-title">{`${String(step.stepNo)}. ${effectiveTitle}`}</span>
                  {isTuned ? <span className="sage-tone-badge" data-tone="brand">已微调</span> : null}
                  <span className="sage-tone-badge" data-tone={badge.tone}>{badge.text}</span>
                  {step.readinessNote !== '' ? <span className="control-note">{step.readinessNote}</span> : null}
                  <button type="button" className="text-button"
                    disabled={busyKey !== null}
                    aria-label={`微调步骤 ${plan.title} 第 ${String(step.stepNo)} 步`}
                    onClick={() => { setEditingStepKey(stepKey); setEditingStepDraft(effectiveTitle) }}>
                    微调
                  </button>
                  <button type="button" className="text-button"
                    disabled={busyKey !== null}
                    aria-label={`准备确认卡 ${plan.title} 第 ${String(step.stepNo)} 步`}
                    onClick={() => { void prepareStep(plan.planId, plan.title, step.stepNo) }}>
                    准备确认卡
                  </button>
                </>}
            </li>
          })}
        </ol>
        {plan.state === 'draft'
          ? <div className="sage-plan-actions">
            <button type="button" className="primary-button"
              disabled={busyKey !== null}
              aria-label={`签收方案 ${plan.title}`}
              onClick={() => { void acceptPlan(plan.planId) }}>
              签收方案
            </button>
            <span className="control-note">签收仅确认方案范围，不会自动执行。</span>
          </div>
          : null}
      </div>
    ))}
    {prepared !== null && preparedEstimate !== null
      ? <div className="sage-plan-confirm">
        <SessionEstimatePanel
          estimate={preparedEstimate}
          busy={busyKey !== null}
          onRequestEstimate={() => { void refreshPreparedEstimate() }}
          onRetryEstimate={() => { void refreshPreparedEstimate() }}
          onApproveEstimate={() => {
            setEstimateStateOverride('approved')
            void executePrepared()
          }}
          onRejectEstimate={() => {
            setWasRejected(true)
            setEstimateStateOverride('rejected-pending-estimate')
          }}
          onEditScope={(nextScope) => {
            if (effectiveEstimateState === 'unavailable') {
              setEstimateStateOverride('unavailable-editing-scope')
              return
            }
            setScopeOverride(nextScope)
            void refreshPreparedEstimate()
          }}
        />
        <div className="sage-plan-actions">
          <button type="button" className="text-button"
            disabled={busyKey !== null}
            aria-label={`提交执行 第 ${String(prepared.stepNo)} 步`}
            onClick={() => { void executePrepared() }}>
            提交执行
          </button>
          <button type="button" className="text-button" onClick={() => setPrepared(null)}>收起确认卡</button>
        </div>
      </div>
      : null}
    {note !== '' ? <p className="control-note" role="status">{note}</p> : null}
  </section>
}
