import type { DesktopAcceptance, DesktopArtifacts, DesktopReviews } from '../client/client.js'
import { explainTurnFailure } from '../../turn-failure.js'
import type { DeliveryAcceptanceViewModel, ReviewReportViewModel } from './session-assembly.js'
import type { DeliverableContractCheck } from './delivery-acceptance-card.js'
import type { DesktopTurnStream } from './session-turns.js'

const DESKTOP_LICENSE_AUTH_PATTERN = /\b(?:403|permission|forbidden|license|subscription|seat|entitlement|plan)\b|许可证|权限|订阅|席位/iu

/** ADR-0409 (QDR.S12): map canonical base LLM failure codes to user-readable explanations. */
export function explainDesktopTurnFailure(error: { readonly code: string, readonly message: string } | undefined): {
  readonly kind: string
  readonly label: string
  readonly summary: string
  readonly nextStep: string | null
} {
  if (error !== undefined) {
    if (error.code === 'QUOTA' || error.code === 'ACCOUNT_QUOTA') {
      return {
        kind: 'quota',
        label: '配额耗尽',
        summary: '当前模型服务商报告配额或余额不足，这一轮没有完成。',
        nextStep: '到模型设置里切换到其他可用模型，或在服务商侧补充额度后再发送。',
      }
    }
    if (error.code === 'RATE_LIMIT') {
      return {
        kind: 'throttled',
        label: '请求受限',
        summary: '模型服务提示请求太频繁，这一轮没有完成。',
        nextStep: '稍等几秒再发送，或在模型设置里换一个服务商。',
      }
    }
    if (error.code === 'AUTH') {
      if (DESKTOP_LICENSE_AUTH_PATTERN.test(error.message)) {
        return {
          kind: 'license',
          label: '账号授权受限',
          summary: '当前账号或套餐没有调用权限，这一轮没有完成。',
          nextStep: '去「设置 › 模型」检查授权，或改用其他模型。',
        }
      }
      return {
        kind: 'credential',
        label: '缺少凭证',
        summary: '这次调用提供的凭证未被模型服务接受，这一轮没有完成。',
        nextStep: '到设置的模型配置里核对凭证后重新发送。',
      }
    }
    if (error.code === 'INVALID_CREDENTIAL' || error.code === 'ACCOUNT_SIGN_IN_REQUIRED' || error.code === 'ACCOUNT_TOKEN_INVALID') {
      return {
        kind: 'credential',
        label: '缺少凭证',
        summary: '这次调用没有可用的有效凭证，请求没有发出去。',
        nextStep: '到设置的模型配置里补上凭证后重新发送。',
      }
    }
    if (error.code === 'SERVER') {
      return {
        kind: 'model-unavailable',
        label: '模型不可用',
        summary: '当前模型暂时无法响应，这一轮没有完成。',
        nextStep: '换一个模型，或稍后重新发送。',
      }
    }
  }
  return explainTurnFailure(error)
}

export function turnFailureSummary(error: { readonly code: string, readonly message: string } | undefined): string {
  const explained = explainDesktopTurnFailure(error)
  return explained.nextStep === null ? explained.summary : `${explained.summary} ${explained.nextStep}`
}

export function buildDeliveryAcceptanceViewModel(params: {
  readonly artifacts?: DesktopArtifacts
  readonly visibleTurns: readonly DesktopTurnStream[]
  readonly messagesCount: number
  readonly lastAssistantIndex: number
  readonly matterRef?: string
  readonly acceptance?: DesktopAcceptance
}): DeliveryAcceptanceViewModel | null {
  const { artifacts, visibleTurns, messagesCount, lastAssistantIndex, matterRef, acceptance } = params
  if (
    artifacts?.state !== 'read'
    || artifacts.cards.length === 0
    || (visibleTurns.length === 0 && !(messagesCount > 0 && lastAssistantIndex === messagesCount - 1))
  ) {
    return null
  }
  return {
    ...(matterRef === undefined ? {} : { matterRef }),
    summary: `本轮共生成 ${String(artifacts.cards.length)} 份成果`,
    verdict: matterRef !== undefined && acceptance?.state === 'read' && acceptance.locks.some((l) => l.matterRef === matterRef)
      ? 'locked'
      : matterRef !== undefined && acceptance?.state === 'read'
        ? (acceptance.decisions.filter((d) => d.matterRef === matterRef).at(-1)?.outcome ?? 'pending')
        : acceptance?.state === 'unavailable' ? 'unavailable' : 'pending',
    items: artifacts.cards.map((c) => ({ name: c.name, state: c.state })),
  }
}

export function buildReviewReportViewModel(
  reviews: DesktopReviews | undefined,
  matterRef: string | undefined,
): ReviewReportViewModel | null {
  const scopedReports = reviews?.state === 'read' && matterRef !== undefined
    ? reviews.reports.filter((r) => r.matterId === matterRef)
    : []
  return scopedReports.length > 0 && reviews?.state === 'read'
    ? { report: scopedReports[0]!, findings: reviews.findings.filter((f) => f.reportId === scopedReports[0]!.reportId) }
    : null
}

export function deriveDeliverableContractFromArtifacts(artifacts: DesktopArtifacts | undefined): DeliverableContractCheck | undefined {
  if (artifacts?.state !== 'read' || artifacts.cards.length === 0) return undefined
  const checkedCards = artifacts.cards.filter((card) => card.preflight !== undefined)
  if (checkedCards.length === 0) return undefined
  return {
    items: checkedCards.map((card) => ({
      label: `${card.name} · ${card.preflight!.summary}`,
      satisfied: card.preflight!.status === 'passed',
      required: card.preflight!.status === 'failed',
    })),
  }
}
