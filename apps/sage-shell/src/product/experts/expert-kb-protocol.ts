/**
 * Bounded `<mcp_knowledge_protocol>` formatter and default external-KB protocol templates.
 * Placed in dynamic tail `<sage_context_bar>` (priority tier 4) to preserve KV prefix stability.
 */

export const MAX_SINGLE_KB_PROTOCOL_CHARS = 1600
export const MAX_TOTAL_KB_PROTOCOL_CHARS = 3200
export const UNBOUND_MCP_ISOLATION_LINE = '【未绑定的外部 MCP 服务仅在用户明确点名时按需调用，不主动作为默认事实来源】'

export type KbProtocolState = 'mounted' | 'unavailable'

export interface KbProtocolBlockInput {
  readonly baseName: string
  readonly serverName: string
  readonly state: KbProtocolState
  readonly protocolBody?: string
  readonly mountedTools?: readonly string[]
  readonly unavailableFallbackText?: string
}

export interface KbProtocolBundleOptions {
  readonly maxTotalChars?: number
  readonly hasUnboundMountedMcp?: boolean
}

const DEFAULT_AD_KB_PROTOCOL = [
  '- 范围：广告投放方法论、诊断框架、本体图谱与历史案例（非实时投放报表）。',
  '- 检索顺序：先调 `kb_search` 定位，再用 `kb_get_card` / `kb_get_qa` 取全文；实体关系走 `kb_graph_search` -> `kb_graph_neighbors` / `kb_graph_path` / `kb_graph_community`。',
  '- 冲突裁决：凡输出含 `[待确认]` 或存在口径争议，先调 `kb_conflicts` 核对裁决结论；已裁决主口径优先，未裁决才并列，引用注明来源路径。',
  '- 写提案边界：仅在用户明确要求外部资料入库时才调用 `kb_ingest_propose` 投递待审队列。',
].join('\n')

const DEFAULT_NATIVE_KB_PROTOCOL = [
  '- 范围：AI 组织变革、岗位契约 / Playbook / Preset Blueprint、场景工单、八阶段协同协议、价值流口径与 Sage 对照案例。',
  '- 必查与先手：涉及上述主题必先调 `kb_search` 再 `kb_read` / `kb_graph`，禁止凭常识补全项目事实；岗位分身执行任务前先检索本岗位 Playbook 与契约。',
  '- 溯源与未知声明：引用附 `source`（如 `来源：qa/agent-network.md Q3`）；覆盖不足明说「知识库仅覆盖到 X」，无命中直说超出范围不猜测；术语保持原文（如「底座运行时」）。',
  '- 冲突与回执飞轮：口径冲突并列各来源；每次采纳或评估检索结果后调用 `kb_feedback(qmid, verdict, comment)`；严禁修改本体资产或泄露凭证。',
].join('\n')

const DEFAULT_CONTENT_AUDIT_PROTOCOL = [
  '- 范围：多模态品牌图文与素材合规判定（支持 1–20 张图片幂等提交，非最终法律放行签章）。',
  '- 调用顺序：先调 `review_describe` / `review_health` 确认规则集与服务状态，再调 `review_submit` 提交幂等审核任务；轮询 `review_get_job`，按游标分页调 `review_get_image` 读取单图明细，需视觉标注时调 `review_get_annotation` 获取 24h 签名图。',
  '- 判定铁律：「未命中 ≠ 合规」——凡命中高危项、置信度不足或模型存疑，必须标记转交人工合规专席签核，严禁自动对外承诺放行。',
  '- 写操作边界：`review_submit` 与 `review_cancel` 须经逐次授权；取消任务仅终止队列作业，绝不代表素材已通过审核。',
].join('\n')

const BUILTIN_TEMPLATES: Readonly<Record<string, string>> = {
  'kb_agent_qa': DEFAULT_AD_KB_PROTOCOL,
  'kb_nativo': DEFAULT_NATIVE_KB_PROTOCOL,
  'content_audit': DEFAULT_CONTENT_AUDIT_PROTOCOL,
  'audit_brand_content': DEFAULT_CONTENT_AUDIT_PROTOCOL,
}

export function getDefaultKbProtocolTemplate(serverName: string): string | null {
  const key = serverName
    .trim()
    .toLowerCase()
    .replaceAll('-', '_')
    .replace(/^mcp__/u, '')
    .replace(/__$/u, '')
  if (key === '') return null
  const exact = BUILTIN_TEMPLATES[key]
  if (exact !== undefined) return exact
  if (key.startsWith('kb_agent_qa_')) return DEFAULT_AD_KB_PROTOCOL
  if (key.startsWith('kb_nativo_')) return DEFAULT_NATIVE_KB_PROTOCOL
  if (key.startsWith('content_audit_')) return DEFAULT_CONTENT_AUDIT_PROTOCOL
  return null
}

function escapeXmlAttr(value: string): string {
  return value
    .replace(/&/gu, '&amp;')
    .replace(/"/gu, '&quot;')
    .replace(/</gu, '&lt;')
    .replace(/>/gu, '&gt;')
}

function clampBlockWithTags(openTag: string, body: string, closeTag: string, maxChars: number): string {
  const envelopeOverhead = openTag.length + closeTag.length + 2
  if (maxChars <= envelopeOverhead) {
    return `${openTag}\n${closeTag}`.slice(0, Math.max(0, maxChars))
  }
  const budget = maxChars - envelopeOverhead
  const cleanBody = body.trim()
  const boundedBody = cleanBody.length <= budget
    ? cleanBody
    : `${cleanBody.slice(0, Math.max(0, budget - 3)).trimEnd()}...`
  return `${openTag}\n${boundedBody}\n${closeTag}`
}

export function formatProtocolBlock(
  input: KbProtocolBlockInput,
  maxChars: number = MAX_SINGLE_KB_PROTOCOL_CHARS,
): string {
  const openTag = `<mcp_knowledge_protocol base="${escapeXmlAttr(input.baseName)}" server="${escapeXmlAttr(input.serverName)}" state="${input.state}">`
  const closeTag = '</mcp_knowledge_protocol>'

  if (input.state === 'unavailable') {
    const fallback = input.unavailableFallbackText?.trim()
      || '项目知识库暂不可用，请仅基于当前可验证上下文作答，禁止凭常识编造项目事实。'
    const body = `【当前状态：未挂载或暂不可用】回复前须先声明「${fallback}」。`
    return clampBlockWithTags(openTag, body, closeTag, Math.min(maxChars, MAX_SINGLE_KB_PROTOCOL_CHARS))
  }

  const parts: string[] = []
  if (input.mountedTools !== undefined && input.mountedTools.length > 0) {
    parts.push(`可用工具 (${String(input.mountedTools.length)}): ${input.mountedTools.join(', ')}`)
  }
  const resolvedBody = (input.protocolBody ?? getDefaultKbProtocolTemplate(input.serverName) ?? '').trim()
  if (resolvedBody.length > 0) {
    parts.push(resolvedBody)
  }
  return clampBlockWithTags(
    openTag,
    parts.join('\n'),
    closeTag,
    Math.min(maxChars, MAX_SINGLE_KB_PROTOCOL_CHARS),
  )
}

export function formatProtocolBundle(
  entries: readonly KbProtocolBlockInput[],
  options?: KbProtocolBundleOptions,
): string {
  const totalLimit = Math.min(
    options?.maxTotalChars ?? MAX_TOTAL_KB_PROTOCOL_CHARS,
    MAX_TOTAL_KB_PROTOCOL_CHARS,
  )
  const isolationSuffix = options?.hasUnboundMountedMcp === true
    ? UNBOUND_MCP_ISOLATION_LINE
    : ''
  const reservedTail = isolationSuffix.length > 0 ? isolationSuffix.length + 1 : 0
  let remaining = Math.max(0, totalLimit - reservedTail)

  const blocks: string[] = []
  for (const entry of entries) {
    const sepCost = blocks.length > 0 ? 1 : 0
    const available = remaining - sepCost
    if (available < 96) break
    const rendered = formatProtocolBlock(entry, Math.min(MAX_SINGLE_KB_PROTOCOL_CHARS, available))
    if (rendered.length > available) break
    blocks.push(rendered)
    remaining -= sepCost + rendered.length
  }

  if (isolationSuffix.length > 0) {
    if (blocks.length === 0) {
      return isolationSuffix.slice(0, totalLimit)
    }
    blocks.push(isolationSuffix)
  }
  return blocks.join('\n')
}
