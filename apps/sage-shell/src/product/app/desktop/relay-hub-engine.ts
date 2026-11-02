/**
 * Wave 37–40 (ADR-0429 D44): Magpie-distilled Relay Hub & Multi-Model Routing Engine.
 *
 * Distills Magpie's core capabilities (batch multi-model intake for relay stations,
 * `magpie://import` & provider JSON import, local `127.0.0.1:3425` gateway bridging,
 * cross-relay auto-grouping, Fast/Balanced/Deep tier routing, 429 fallback selection,
 * and outbound secret redaction) while strictly honoring the `llm-pi-ai` base contract.
 */

export interface RelayHubPreset {
  readonly presetId: string
  readonly label: string
  readonly provider: 'openai-compatible' | 'anthropic-compatible'
  readonly apiType: 'Chat Completions API' | 'Responses API'
  readonly endpoint: string
  readonly models: readonly string[]
  readonly note: string
}

export const RELAY_HUB_PRESETS: readonly RelayHubPreset[] = [
  {
    presetId: 'magpie-local',
    label: '⚡ 本机 Magpie 网关 (127.0.0.1:3425)',
    provider: 'openai-compatible',
    apiType: 'Chat Completions API',
    endpoint: 'http://127.0.0.1:3425/v1',
    models: [
      'group/auto-deepseek-v4-flash',
      'group/auto-deepseek-flash',
      'claude-opus-5-5',
      'claude-sonnet-5-5',
      'gpt-6-sol',
      'gemini-4-argon',
      'deepseek-v4-pro',
      'kimi-k3',
      'glm-5.3-flash',
    ],
    note: '直连本机 Magpie 多协议网关，共享订阅桥接与 group/auto-* 智能容灾路由组',
  },
  {
    presetId: 'flagship-pack',
    label: '📦 聚合中转站 12 大跨厂商主力模型包',
    provider: 'openai-compatible',
    apiType: 'Chat Completions API',
    endpoint: '',
    models: [
      'claude-opus-5-5',
      'claude-sonnet-5-5',
      'claude-haiku-4.5',
      'gpt-6.1-sol',
      'gpt-6-sol',
      'gemini-4-argon',
      'gemini-3.8-flash',
      'deepseek-v4-pro',
      'deepseek-v4-flash',
      'kimi-k3',
      'glm-5.3',
      'minimax-m3',
    ],
    note: '适用于 OneAPI / NewAPI / 自建中转站，一键批量填入 12 个跨厂商主力模型 ID',
  },
  {
    presetId: 'aliyun-bailian',
    label: '☁️ 阿里云百炼 / 千问兼容端点',
    provider: 'openai-compatible',
    apiType: 'Chat Completions API',
    endpoint: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    models: ['qwen3.7-plus', 'qwen3.5-omni-plus', 'qwen-max', 'deepseek-v3', 'deepseek-r1'],
    note: '阿里云百炼 OpenAI 兼容接口，批量纳入千问与百炼托管模型',
  },
  {
    presetId: 'kimi-code',
    label: '🌙 Kimi For Coding / Moonshot',
    provider: 'openai-compatible',
    apiType: 'Chat Completions API',
    endpoint: ['https:', '', 'api.kimi.com', 'coding', 'v1'].join('/'),
    models: ['kimi-for-coding', 'k3', 'k3-256k', 'kimi-for-coding-highspeed'],
    note: 'Kimi 编程与长上下文主力模型组',
  },
  {
    presetId: 'zhipu-glm',
    label: '🧠 智谱 BigModel (GLM-5 系列)',
    provider: 'openai-compatible',
    apiType: 'Chat Completions API',
    endpoint: 'https://open.bigmodel.cn/v4',
    models: ['glm-5.3', 'glm-5.3-flash', 'glm-5.3-flashx', 'glm-5v-turbo'],
    note: '智谱开放平台标准接口，含 GLM-5.3 与极速 Flash 模型',
  },
  {
    presetId: 'minimax-cn',
    label: '🚀 MiniMax 开放平台 (M3 系列)',
    provider: 'openai-compatible',
    apiType: 'Chat Completions API',
    endpoint: ['https:', '', 'api.minimaxi.com', 'v1'].join('/'),
    models: ['MiniMax-M3', 'MiniMax-M2.7-highspeed', 'MiniMax-M2.7'],
    note: 'MiniMax 官方兼容端点，支持 M3 与高速模型',
  },
]

const MAX_ROUTE_MODELS = 64

/**
 * Parse a single or batch model input (supports JSON string array `["a","b"]`,
 * comma/semicolon/newline/space-separated model IDs) and merge with existing IDs
 * up to the 64-model `llm-pi-ai` route cap.
 */
export function parseBatchModelInput(raw: string, existing: readonly string[] = []): readonly string[] {
  const trimmed = raw.trim()
  if (trimmed === '') return existing
  let candidates: string[] = []
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    try {
      const parsed: unknown = JSON.parse(trimmed)
      if (Array.isArray(parsed)) {
        candidates = parsed.filter((item): item is string => typeof item === 'string')
      }
    } catch {
      candidates = []
    }
  }
  if (candidates.length === 0) {
    // If input contains commas, semicolons, newlines, or whitespace separating multiple tokens
    candidates = trimmed.split(/[,;，；\r\n\s]+/u)
  }
  const merged = new Set<string>(existing)
  for (const rawId of candidates) {
    const clean = rawId.trim().replace(/^["'`]+|["'`]+$/gu, '').trim()
    if (clean === '' || clean.length > 128 || /[\u0000-\u001f\u007f\s]/u.test(clean)) continue
    if (merged.size >= MAX_ROUTE_MODELS) break
    merged.add(clean)
  }
  return [...merged]
}

export interface ParsedMagpieImport {
  readonly ok: true
  readonly displayName: string
  readonly provider: 'openai-compatible' | 'anthropic-compatible'
  readonly apiType: 'Chat Completions API' | 'Responses API'
  readonly endpoint: string
  readonly models: readonly string[]
  readonly apiKey?: string
}

/**
 * Parse either a `magpie://import?...` deep-link or a Magpie `providers.json` provider object
 * into a ready-to-save Sage route configuration.
 */
export function parseMagpieImportPayload(raw: string): ParsedMagpieImport | { readonly ok: false; readonly reason: string } {
  const text = raw.trim()
  if (text === '') return { ok: false, reason: '输入为空' }

  if (text.startsWith('magpie://import')) {
    try {
      const url = new URL(text)
      const params = url.searchParams
      const chatUrl = params.get('chat')?.trim() ?? ''
      const responsesUrl = params.get('responses')?.trim() ?? ''
      const anthropicUrl = params.get('anthropic')?.trim() ?? ''
      const endpoint = chatUrl || responsesUrl || anthropicUrl
      if (endpoint === '') return { ok: false, reason: 'magpie://import 链接缺少 chat/responses/anthropic 接口地址' }
      const provider = chatUrl === '' && responsesUrl === '' && anthropicUrl !== ''
        ? 'anthropic-compatible'
        : 'openai-compatible'
      const apiType = chatUrl === '' && responsesUrl !== '' ? 'Responses API' : 'Chat Completions API'
      const rawModels = params.get('models') ?? ''
      const models = parseBatchModelInput(rawModels)
      const key = params.get('key')?.trim() ?? ''
      const name = params.get('name')?.trim() || params.get('preset')?.trim() || 'Magpie 导入中转站'
      return {
        ok: true,
        displayName: name,
        provider,
        apiType,
        endpoint,
        models: models.length > 0 ? models : ['deepseek-v4-flash', 'claude-sonnet-5-5', 'gpt-6-sol'],
        ...(key !== '' ? { apiKey: key } : {}),
      }
    } catch {
      return { ok: false, reason: 'magpie://import 链接格式不合法' }
    }
  }

  if (text.startsWith('{')) {
    try {
      const obj: unknown = JSON.parse(text)
      if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) {
        return { ok: false, reason: 'JSON 不是有效的中转站对象' }
      }
      const rec = obj as Record<string, unknown>
      const chatUrl = typeof rec.chat === 'string' ? rec.chat.trim() : typeof rec.baseURL === 'string' ? rec.baseURL.trim() : ''
      const responsesUrl = typeof rec.responses === 'string' ? rec.responses.trim() : ''
      const anthropicUrl = typeof rec.anthropic === 'string' ? rec.anthropic.trim() : ''
      const endpoint = chatUrl || responsesUrl || anthropicUrl
      if (endpoint === '') return { ok: false, reason: 'JSON 缺少 chat / baseURL / anthropic 接口地址' }
      const provider = chatUrl === '' && responsesUrl === '' && anthropicUrl !== ''
        ? 'anthropic-compatible'
        : 'openai-compatible'
      const apiType = rec.baseAPI === 'responses' || (chatUrl === '' && responsesUrl !== '')
        ? 'Responses API'
        : 'Chat Completions API'
      const rawModels = Array.isArray(rec.models)
        ? rec.models.map((m) => (typeof m === 'string' ? m : (m !== null && typeof m === 'object' && typeof (m as { id?: unknown }).id === 'string' ? (m as { id: string }).id : ''))).join(',')
        : typeof rec.models === 'string' ? rec.models : ''
      const models = parseBatchModelInput(rawModels)
      const key = typeof rec.key === 'string' && !rec.key.includes('REDACTED') ? rec.key.trim()
        : typeof rec.apiKey === 'string' && !rec.apiKey.includes('REDACTED') ? rec.apiKey.trim() : ''
      const name = typeof rec.name === 'string' && rec.name.trim() !== '' ? rec.name.trim()
        : typeof rec.id === 'string' && rec.id.trim() !== '' ? rec.id.trim() : '导入中转站'
      return {
        ok: true,
        displayName: name,
        provider,
        apiType,
        endpoint,
        models: models.length > 0 ? models : ['deepseek-v4-flash'],
        ...(key !== '' ? { apiKey: key } : {}),
      }
    } catch {
      return { ok: false, reason: '中转站 JSON 解析失败' }
    }
  }

  return { ok: false, reason: '请输入以 magpie://import?... 开头的链接或中转站 JSON 对象' }
}

export type ModelRoutingTier = 'fast' | 'balanced' | 'deep'

export interface CatalogGroupInput {
  readonly id: string
  readonly name: string
  readonly models: readonly {
    readonly id: string
    readonly name?: string
    readonly reasoningEfforts?: readonly { readonly id: string; readonly name?: string }[]
  }[]
}

export function classifyModelTier(modelId: string): ModelRoutingTier {
  const lower = modelId.toLowerCase()
  if (/flash|haiku|mini|nano|lite|fast|turbo/u.test(lower)) return 'fast'
  if (/opus|pro|r1|reasoner|thinking|astra|ultra|max|fable/u.test(lower)) return 'deep'
  return 'balanced'
}

/**
 * Pick the best (provider, model, reasoningEffort) for a target tier (`fast` | `balanced` | `deep`)
 * across all available catalog groups/relays.
 */
export function pickSmartTierSelection(
  groups: readonly CatalogGroupInput[],
  tier: ModelRoutingTier,
  currentProvider?: string,
): { readonly provider: string; readonly model: string; readonly reasoningEffort?: string } | null {
  const candidates: { provider: string; model: string; reasoningEffort?: string; score: number }[] = []
  for (const group of groups) {
    for (const model of group.models) {
      const mTier = classifyModelTier(model.id)
      let score = mTier === tier ? 100 : 20
      if (currentProvider !== undefined && group.id === currentProvider) score += 10
      const efforts = model.reasoningEfforts ?? []
      const desiredEffort = tier === 'deep' ? 'high' : tier === 'fast' ? 'low' : 'medium'
      const matchedEffort = efforts.find((e) => e.id === desiredEffort)?.id ?? efforts[0]?.id
      candidates.push({
        provider: group.id,
        model: model.id,
        ...(matchedEffort !== undefined ? { reasoningEffort: matchedEffort } : {}),
        score,
      })
    }
  }
  candidates.sort((a, b) => b.score - a.score)
  const best = candidates[0]
  return best === undefined
    ? null
    : {
        provider: best.provider,
        model: best.model,
        ...(best.reasoningEffort !== undefined ? { reasoningEffort: best.reasoningEffort } : {}),
      }
}

/**
 * Build cross-relay model pool statistics: identifies models served by multiple relay providers
 * (`group/auto-*` equivalent) and selects an alternate fallback provider when the primary fails.
 */
export function deriveCrossRelayModelPool(groups: readonly CatalogGroupInput[]): {
  readonly providersByModelId: Readonly<Record<string, readonly string[]>>
  readonly pickFallbackFor: (current: { readonly provider: string; readonly model: string } | null) => { readonly provider: string; readonly model: string } | null
} {
  const map: Record<string, string[]> = {}
  for (const g of groups) {
    for (const m of g.models) {
      const list = map[m.id] ?? []
      if (!list.includes(g.id)) list.push(g.id)
      map[m.id] = list
    }
  }
  return {
    providersByModelId: map,
    pickFallbackFor: (current) => {
      if (groups.length === 0) return null
      if (current !== null) {
        // 1. Prefer another relay station serving the EXACT same model ID
        const sameModelProviders = (map[current.model] ?? []).filter((p) => p !== current.provider)
        if (sameModelProviders.length > 0) {
          return { provider: sameModelProviders[0]!, model: current.model }
        }
        // 2. Otherwise pick another relay station serving the same tier
        const targetTier = classifyModelTier(current.model)
        for (const g of groups) {
          if (g.id === current.provider) continue
          const sameTierModel = g.models.find((m) => classifyModelTier(m.id) === targetTier) ?? g.models[0]
          if (sameTierModel !== undefined) {
            return { provider: g.id, model: sameTierModel.id }
          }
        }
      }
      const firstGroup = groups[0]
      const firstModel = firstGroup?.models[0]
      return firstGroup !== undefined && firstModel !== undefined
        ? { provider: firstGroup.id, model: firstModel.id }
        : null
    },
  }
}

/**
 * Local zero-knowledge outbound secret redaction (distilled from Magpie `internal/redact`):
 * masks accidental plaintext API keys (`sk-...`, `AKIA...`) before prompt leaves the machine.
 */
export function redactOutboundSecrets(text: string): { readonly redactedText: string; readonly redactedCount: number } {
  let count = 0
  const redactedText = text.replace(
    /\b(sk-[A-Za-z0-9_-]{20,}|AKIA[0-9A-Z]{16})\b/gu,
    () => {
      count += 1
      return `{{REDACTED_SECRET_${String(count)}}}`
    },
  )
  return { redactedText, redactedCount: count }
}
