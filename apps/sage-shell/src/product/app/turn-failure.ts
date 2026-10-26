/**
 * QDR.S12（收窄版）：把失败的原始 code 变成用户能读的分类与下一步。
 *
 * 源工作台（`SessionResilienceWorkbench`）有四条：配额耗尽、模型限制、许可证不可用、网络不可用。
 * 但那是静态 fixture 的文案，不是从真实数据派生的——Sage 的 code 集合里并没有
 * `QUOTA_EXHAUSTED` / `RATE_LIMITED` / `LICENSE_UNAVAILABLE`，`HostQuota` 也还没接路由。
 *
 * 所以本文件只做一件事：**解释 Sage 真的知道的失败**。拿不到的类别不编。
 *
 * 两条不能折扣的规则：
 *  1. 原始 code 与 message 必须保留。分类是给人看的层，不是把机器事实藏起来。
 *  2. 恢复动作只说 Sage 真能做到的。「去设置里配置凭证」可行；「重试配额」不可行——
 *     配额读数都没接，怎么知道配额恢复了。
 */

/** 用户可读的失败类别。封闭集合：新增一类要同时给出文案与恢复动作。 */
export type TurnFailureKind =
  | 'network'
  | 'timeout'
  | 'model-unavailable'
  | 'credential'
  | 'local-filesystem'
  | 'aborted'
  | 'unknown'

export interface TurnFailureExplanation {
  readonly kind: TurnFailureKind
  readonly label: string
  /** 一句话说清发生了什么，用用户的语言，不用 code。 */
  readonly summary: string
  /** 下一步能做什么。null = 本地没有可执行的恢复动作，不画假按钮。 */
  readonly nextStep: string | null
}

/** code → 类别。只映射真实出现过的 code（见 docs/notes/.../2026-10-26-b-tier-observation-s12.md）。
 *  未列出的 code 落到 unknown，并原样展示——不猜。 */
const KIND_BY_CODE: Readonly<Record<string, TurnFailureKind>> = {
  TRANSPORT: 'network',
  EPIPE: 'network',
  ETIMEDOUT: 'network',
  ENOTFOUND: 'network',
  ECONNREFUSED: 'network',
  ECONNRESET: 'network',
  TIMEOUT: 'timeout',
  LLM_DOWN: 'model-unavailable',
  MISSING_CREDENTIAL: 'credential',
  EACCES: 'local-filesystem',
  EROFS: 'local-filesystem',
  ENOSPC: 'local-filesystem',
  ASK_ABORTED: 'aborted',
}

const EXPLANATION: Readonly<Record<TurnFailureKind, Omit<TurnFailureExplanation, 'kind'>>> = {
  network: {
    label: '网络中断',
    summary: '与模型服务的连接断了，这一轮没有完成。',
    nextStep: '检查网络后重新发送。',
  },
  timeout: {
    label: '请求超时',
    summary: '等待模型响应超过时限，这一轮没有完成。',
    nextStep: '可以重新发送；若反复超时，换一个更小的请求试试。',
  },
  'model-unavailable': {
    label: '模型不可用',
    summary: '当前模型暂时无法响应，这一轮没有完成。',
    nextStep: '换一个模型，或稍后重新发送。',
  },
  credential: {
    label: '缺少凭证',
    summary: '这次调用没有可用的凭证，请求没有发出去。',
    nextStep: '到设置的模型配置里补上凭证后重新发送。',
  },
  'local-filesystem': {
    label: '本地文件不可写',
    summary: '写入本地文件时被拒绝（权限或只读），这一轮没有完成。',
    nextStep: '检查目标目录的权限后再试。',
  },
  aborted: {
    label: '已停止',
    summary: '这一轮是你主动停止的，不是故障。',
    nextStep: null,
  },
  unknown: {
    label: '回合失败',
    summary: '这一轮以失败结束，但没有拿到可识别的失败原因。',
    nextStep: '可以重新发送；若重复出现，把下面的原始信息一起反馈。',
  },
}

/** 从 `reply.error` 得到解释。error 缺失时给 unknown，不假装成功也不猜原因。 */
export function explainTurnFailure(error: { readonly code: string, readonly message: string } | undefined): TurnFailureExplanation {
  const kind = error === undefined ? 'unknown' : (KIND_BY_CODE[error.code] ?? 'unknown')
  const base = EXPLANATION[kind]
  return { kind, label: base.label, summary: base.summary, nextStep: base.nextStep }
}

/** 给 UI 的一行原始信息。保留 code 与 message，让用户和排查都能对上日志。 */
export function rawTurnFailureLine(error: { readonly code: string, readonly message: string } | undefined): string | null {
  if (error === undefined) return null
  return `${error.code} · ${error.message}`
}

/** 一行给 UI 的失败说明：分类 + 发生了什么 + 能做什么 + 原始信息。
 *
 *  抽成函数而不是内联在组件里，是因为这条句子有三处容易做错：
 *  没有下一步时不能留下空尾巴、原始信息不能丢、aborted 不能被写成故障。 */
export function turnFailureSentence(error: { readonly code: string, readonly message: string } | undefined): string {
  const explained = explainTurnFailure(error)
  const raw = rawTurnFailureLine(error)
  const head = `${explained.label}：${explained.summary}`
  if (explained.nextStep === null) return head
  return raw === null ? `${head} ${explained.nextStep}` : `${head} ${explained.nextStep}（原始信息 ${raw}）`
}
