import { useEffect, useState, type ReactNode } from 'react'
import { buildMagpieExportLink, parseBatchModelInput, parseMagpieImportPayload, RELAY_HUB_PRESETS, type RelayHubPreset , recordRelayFailure } from './relay-hub-engine.js'

import { Icon } from './icons.js'
import {
  INSTANCE_CREDENTIAL_NAME,
  type InstanceCredentialController,
  type InstanceCredentialRead,
  type InstanceCredentialSaveOutcome,
} from './instance-credential.js'
import {
  DEEPSEEK_OFFICIAL_PROVIDER,
  catalogApiKeyEnv,
  deriveRouteFromEndpoint,
  type ModelProvidersOutcome,
  type ModelRouteDraftProfile,
  type ModelRoutesController,
  type ModelRoutesListRead,
  type ModelRouteRead,
} from './model-routes.js'
import {
  DEEPSEEK_MODEL_OPTIONS,
  DEEPSEEK_TYPE_OPTIONS,
  OBSERVED_CATALOG_PROVIDERS,
  OPENAI_COMPATIBLE_API_TYPES,
  PROVIDER_GROUPS,
  PROVIDER_NAMES,
  type ModelProviderId,
} from './settings-models.js'

/** R17-B (QB20): the model editor shell. The add-dialog opens/cancels for real (QB20-02), the
 *  provider menu opens with the observed 3-group/17-entry list and DeepSeek is selectable
 *  (QB20-03/04); the type/models/api-type panels open and Escape back (QB20-05/06); the discard
 *  confirm offers the observed two outcomes (QB20-07). The API Key stays an always-empty
 *  read-only placeholder and 校验并添加模型 stays disabled with the named note — Sage has no
 *  credential write path yet; nothing here enters, validates, stores or sends a credential. */
type ModelsPanel = 'provider' | 'type' | 'models' | 'api-type'

/** ADR-0344: the live model checklist of the official DeepSeek provider, read lazily. */
type DeepseekModelsRead =
  | null
  | { readonly kind: 'read', readonly models: readonly { readonly id: string, readonly name: string }[] }
  | { readonly kind: 'unavailable' }

function ModelSelectMenu({ panel, label, value, open, onOpen, onClose, children, describedBy }: {
  readonly panel: ModelsPanel
  readonly label: string
  readonly value: string
  readonly open: boolean
  readonly onOpen: () => void
  readonly onClose: () => void
  readonly children: ReactNode
  readonly describedBy?: string
}): ReactNode {
  const menuId = `models-${panel}-options`
  return <div className="settings-models-select" data-models-select={panel}>
    <button type="button" role="combobox" aria-label={label} aria-expanded={open}
      aria-describedby={describedBy} aria-haspopup={panel === 'models' ? 'menu' : 'listbox'}
      aria-controls={open ? menuId : undefined}
      onClick={() => (open ? onClose() : onOpen())}
      onKeyDown={event => { if (open && event.key === 'Escape') { event.stopPropagation(); onClose() } }}>
      <span className="settings-models-select-value">{value}</span>
    </button>
    {open
      ? <div id={menuId} className={`settings-models-options settings-models-options-${panel}`}
        role={panel === 'models' ? 'menu' : 'listbox'} aria-label={label}
        onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); onClose() } }}>
        {children}
      </div>
      : null}
  </div>
}

function credentialReadLabel(read: InstanceCredentialRead): string {
  if (read.kind === 'loading') return '正在读取凭据状态…'
  if (read.kind === 'unavailable') {
    return read.code === 'credential-identity-unavailable'
      ? '未登录：登录后可查看与保存。'
      : `凭据状态读取失败（${read.code}）。`
  }
  if (!read.configured) return '未配置：真实模型回合需要实例 API Key。'
  if (read.source === 'env') return '已配置（来源：启动环境变量；只读，界面保存不改变生效值）。'
  if (read.source === 'file') return '已配置（来源：本机凭据文件）。'
  return `已配置（来源：${read.source ?? '未知层'}）。`
}

function credentialSaveLabel(outcome: InstanceCredentialSaveOutcome): string {
  if (outcome.kind === 'saved') return '已保存；值不回显。新值对下一次模型请求生效。'
  if (outcome.kind === 'unreachable') return '请求未能送达服务，值未保存。'
  switch (outcome.code) {
    case 'credential-identity-unavailable': return '需要先登录；登录后可保存实例 API Key。'
    case 'credentials-unavailable': return '本机凭据服务未接线，暂不能保存。'
    case 'bridge-credential-readonly-source': return '当前值由启动环境变量提供（只读）；从环境移除后重试。'
    case 'bridge-credential-value-refused': return '值不合法：需为 8–512 字符，且不含首尾空白或控制字符。'
    case 'bridge-provider-unavailable': return '宿主凭据服务不可用，值未保存。'
    default: return `保存未完成（${outcome.code}）。`
  }
}

/** ADR-0334: the instance API Key card — the one place the product writes DEEPSEEK_API_KEY.
 *  The input never echoes a stored value (the read half cannot carry one); after a save the
 *  draft clears and the status line re-reads. */
function InstanceCredentialCard({ controller }: { readonly controller: InstanceCredentialController }): ReactNode {
  const [read, setRead] = useState<InstanceCredentialRead>({ kind: 'loading' })
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const refresh = async (): Promise<void> => {
    setRead(await controller.read())
  }
  useEffect(() => {
    let active = true
    void controller.read().then((next) => { if (active) setRead(next) })
    return () => { active = false }
  }, [controller])
  const save = async (): Promise<void> => {
    if (busy || draft === '') return
    setBusy(true)
    setNotice(null)
    const outcome = await controller.save(draft)
    setBusy(false)
    setNotice(credentialSaveLabel(outcome))
    if (outcome.kind === 'saved') {
      setDraft('')
      await refresh()
    }
  }
  const saveDisabled = busy || draft === ''
  return <section className="settings-models-credential" aria-label="实例 API Key">
    <h3>实例 API Key</h3>
    <p>内置模型（DeepSeek）使用它工作。保存后立即生效；值不会回显。</p>
    <p role="status" className="settings-observed-note">{credentialReadLabel(read)}</p>
    <div className="settings-models-field">
      <label htmlFor="models-instance-key">API Key（{INSTANCE_CREDENTIAL_NAME}）</label>
      <input id="models-instance-key" type="password" aria-label="实例 API Key 输入"
        placeholder="粘贴 API Key" value={draft} autoComplete="off" spellCheck={false}
        onChange={event => setDraft(event.currentTarget.value)} />
    </div>
    <div className="settings-modal-actions">
      <button type="button" className="primary-button" aria-label="保存实例 API Key"
        disabled={saveDisabled} onClick={() => { void save() }}>
        {busy ? '正在保存…' : '保存'}
      </button>
    </div>
    {notice !== null ? <p role="status" className="settings-observed-note">{notice}</p> : null}
  </section>
}

function routeApiFor(provider: ModelProviderId, apiType: string): ModelRouteDraftProfile['api'] {
  if (provider === 'anthropic-compatible') return 'anthropic-messages'
  return apiType === 'Responses API' ? 'openai-responses' : 'openai-completions'
}

function routeKindLabel(api: string): string {
  if (api === 'anthropic-messages') return 'Anthropic Compatible'
  if (api === 'openai-responses') return 'OpenAI Compatible · Responses API'
  return 'OpenAI Compatible · Chat Completions API'
}

function routeSaveNotice(what: string, outcome: { readonly kind: string, readonly code?: string }): string {
  if (outcome.kind === 'saved') return `${what}已保存。`
  if (outcome.kind === 'unreachable') return `${what}未能送达服务，未保存。`
  switch (outcome.code) {
    case 'bridge-settings-conflict': return `${what}版本冲突：其他人或窗口刚改过配置，请重试。`
    case 'bridge-model-profile-invalid': return `${what}不符合本机文法（协议/地址/模型名），未保存。`
    case 'bridge-model-route-invalid': return '路由名不合法，未保存。'
    case 'bridge-credential-value-refused': return '凭据值不合法：需为 8–512 字符，且不含首尾空白或控制字符。'
    case 'bridge-credential-name-refused': return '凭据名未被已保存配置声明，宿主拒绝写入。'
    case 'bridge-model-catalog-unknown': return `${what}未保存：该名称不在本机内置目录。`
    case 'bridge-model-provider-unknown': return `${what}未保存：该供应商不在本机注册表。`
    case 'bridge-model-entry-unresolved': return `${what}未保存：所选模型在目录中无法解析。`
    case 'credential-identity-unavailable':
    case 'model-config-identity-unavailable': return '需要先登录；登录后可保存模型配置与凭据。'
    case 'model-config-unavailable': return '本机模型配置服务未接线，未保存。'
    case 'credentials-unavailable': return '本机凭据服务未接线，凭据未保存。'
    default: return `${what}保存未完成（${outcome.code ?? 'unrecognised'}）。`
  }
}

/** 测试结果行：成功只说本次所测能力；绑定不再成立的成功降为「仅历史」。 */
function routeTestLabel(test: ModelRouteRead['test'], configured: boolean): { readonly label: string, readonly tone: string } {
  if (!configured) return { label: '凭据未设置', tone: 'warn' }
  if (test === null) return { label: '已保存、未测试', tone: 'warn' }
  switch (test.state) {
    case 'ok':
      return test.current
        ? { label: `测试通过 · ${String(test.latencyMs ?? '?')}ms · ${test.host ?? ''}`, tone: 'ok' }
        : { label: '仅历史（配置或凭据已变）', tone: 'warn' }
    case 'failed': return { label: '测试失败：供应商未接受请求', tone: 'bad' }
    case 'unknown': return { label: '测试未确认（超时待核对）', tone: 'warn' }
    case 'credential-missing': return { label: '测试失败：缺凭据', tone: 'bad' }
    case 'unsupported': return { label: '该协议不支持列目录测试', tone: 'warn' }
    case 'builtin': {
      const core = `内置目录${test.modelIds === undefined ? '' : `（${test.modelIds.length} 个模型）`} · 未做网络探测`
      return test.current ? { label: core, tone: 'warn' } : { label: '仅历史（配置或凭据已变）', tone: 'warn' }
    }
    default: return { label: '已保存、未测试', tone: 'warn' }
  }
}

export function ModelsPane({ credential, modelRoutes }: {
  readonly credential?: InstanceCredentialController
  readonly modelRoutes?: ModelRoutesController
}): ReactNode {
  const [provider, setProvider] = useState<ModelProviderId>('aliyun')
  const [panel, setPanel] = useState<ModelsPanel | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [apiType, setApiType] = useState('Chat Completions API')
  const [endpoint, setEndpoint] = useState('')
  const [modelDraft, setModelDraft] = useState('')
  const [modelIds, setModelIds] = useState<readonly string[]>([])
  const [keyDraft, setKeyDraft] = useState('')
  const [importDraft, setImportDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [listRead, setListRead] = useState<ModelRoutesListRead | null>(null)
  const [testingRoute, setTestingRoute] = useState<string | null>(null)
  const [rowMenu, setRowMenu] = useState<string | null>(null)
  const [editRoute, setEditRoute] = useState<ModelRouteRead | null>(null)
  const [catalogRoute, setCatalogRoute] = useState<string | null>(null)
  const [providersRead, setProvidersRead] = useState<ModelProvidersOutcome | null>(null)
  const [deepseekRead, setDeepseekRead] = useState<DeepseekModelsRead>(null)
  const [checkedModels, setCheckedModels] = useState<readonly string[] | null>(null)
  const [credentialConfigured, setCredentialConfigured] = useState<boolean | null>(null)
  const compatible = provider === 'openai-compatible' || provider === 'anthropic-compatible'
  const providerName = PROVIDER_NAMES[provider]
  const wired = modelRoutes !== undefined && compatible
  const catalogMode = catalogRoute !== null
  // ADR-0344: the observed DeepSeek provider card becomes the writable face of the official
  // route — a models override in its own settings namespace plus the DEEPSEEK_API_KEY write.
  const deepseekWired = modelRoutes !== undefined && provider === 'deepseek'
  const deepseekCanSubmit = deepseekWired && !busy
    && deepseekRead !== null && deepseekRead.kind === 'read' && deepseekRead.models.length > 0
    && (checkedModels?.length ?? 0) > 0
    && (keyDraft === '' ? credentialConfigured === true : keyDraft === keyDraft.trim())
  const refresh = async (): Promise<void> => {
    if (modelRoutes === undefined) return
    setListRead(await modelRoutes.list())
  }
  useEffect(() => {
    let active = true
    if (modelRoutes === undefined) return () => { active = false }
    void modelRoutes.list().then((next) => { if (active) setListRead(next) })
    return () => { active = false }
  }, [modelRoutes])
  useEffect(() => {
    if (!formOpen || provider !== 'deepseek' || credential === undefined) return () => { return }
    let active = true
    void credential.read().then((read) => { if (active) setCredentialConfigured(read.kind === 'read' ? read.configured : null) })
    return () => { active = false }
  }, [formOpen, provider, credential])
  const draftDirty = endpoint !== '' || modelDraft !== '' || modelIds.length > 0 || keyDraft !== ''
  const dirty = provider !== 'aliyun' || panel !== null || (wired && draftDirty) || catalogMode
  const derived = wired ? deriveRouteFromEndpoint(routeApiFor(provider, apiType), endpoint.trim()) : undefined
  const canSubmit = catalogMode
    ? !busy && keyDraft.trim() !== '' && keyDraft === keyDraft.trim()
    : wired && !busy && derived !== undefined && modelIds.length > 0 && keyDraft.trim() !== '' && keyDraft === keyDraft.trim()
  const resetForm = (): void => {
    setApiType('Chat Completions API')
    setEndpoint('')
    setModelDraft('')
    setModelIds([])
    setKeyDraft('')
    setCheckedModels(null)
    setDeepseekRead(null)
  }
  const closeForm = (): void => {
    if (dirty) setConfirming(true)
    else setFormOpen(false)
  }
  const leaveForm = (): void => {
    setConfirming(false)
    setFormOpen(false)
    setPanel(null)
    setProvider('aliyun')
    setCatalogRoute(null)
    setEditRoute(null)
    resetForm()
  }
  const beginEdit = (row: ModelRouteRead): void => {
    setRowMenu(null)
    setNotice(null)
    setEditRoute(row)
    // ADR-0343: a catalog row edits as the key-only shape — endpoint and models belong to the
    // directory, so only the credential ref is shown and only the key can change.
    if (row.catalog === true || row.baseURL === null) {
      setCatalogRoute(row.route)
      setPanel(null)
      resetForm()
      setFormOpen(true)
      return
    }
    setCatalogRoute(null)
    setProvider(row.api === 'anthropic-messages' ? 'anthropic-compatible' : 'openai-compatible')
    setApiType(row.api === 'openai-responses' ? 'Responses API' : 'Chat Completions API')
    setEndpoint(row.baseURL)
    setModelIds(row.modelIds)
    setModelDraft('')
    setKeyDraft('')
    setPanel(null)
    setFormOpen(true)
  }
  const editRevision = (): number | undefined =>
    listRead !== null && listRead.kind === 'read' && listRead.namespaceRevision !== null ? listRead.namespaceRevision : undefined
  const submitEdit = async (): Promise<void> => {
    if (busy || editRoute === null || modelRoutes === undefined) return
    if (editRoute.catalog === true || editRoute.baseURL === null) {
      const apiKeyEnv = editRoute.apiKeyEnv ?? catalogApiKeyEnv(editRoute.route)
      setBusy(true)
      setNotice(null)
      const saved = await modelRoutes.saveRoute({
        route: editRoute.route,
        profile: { apiKeyEnv },
        ...(editRevision() === undefined ? {} : { expectedRevision: editRevision() as number }),
      })
      if (saved.kind !== 'saved') {
        setBusy(false)
        setNotice(routeSaveNotice('配置', saved))
        return
      }
      if (keyDraft !== '') {
        const stored = await modelRoutes.saveCredential({ name: apiKeyEnv, value: keyDraft })
        if (stored.kind !== 'saved') {
          setBusy(false)
          setNotice(`配置已保存；${routeSaveNotice('凭据', stored)}`)
          await refresh()
          return
        }
      }
      setBusy(false)
      leaveForm()
      setEditRoute(null)
      await refresh()
      setNotice(keyDraft === '' || editRoute.apiKeyEnv === undefined ? '配置已保存；凭据未改动。' : '配置与凭据已保存。')
      return
    }
    if (derived === undefined || modelIds.length === 0) return
    setBusy(true)
    setNotice(null)
    const saved = await modelRoutes.saveRoute({
      route: editRoute.route,
      profile: {
        api: routeApiFor(provider, apiType),
        baseURL: endpoint.trim(),
        ...(editRoute.apiKeyEnv === undefined ? {} : { apiKeyEnv: editRoute.apiKeyEnv }),
        models: modelIds.map(id => ({ id })),
      },
      ...(editRevision() === undefined ? {} : { expectedRevision: editRevision() as number }),
    })
    if (saved.kind !== 'saved') {
      setBusy(false)
      setNotice(routeSaveNotice('配置', saved))
      return
    }
    // The key is only touched when the user typed one: the stored value is never readable, so
    // an untouched field must never overwrite it.
    if (keyDraft !== '' && editRoute.apiKeyEnv !== undefined) {
      const stored = await modelRoutes.saveCredential({ name: editRoute.apiKeyEnv, value: keyDraft })
      if (stored.kind !== 'saved') {
        setBusy(false)
        setNotice(`配置已保存；${routeSaveNotice('凭据', stored)}`)
        await refresh()
        return
      }
    }
    setBusy(false)
    leaveForm()
    setEditRoute(null)
    await refresh()
    setNotice(keyDraft === '' ? '配置已保存；凭据未改动。' : '配置与凭据已保存。')
  }
  const unsetCredential = async (row: ModelRouteRead): Promise<void> => {
    if (modelRoutes === undefined || row.apiKeyEnv === undefined) return
    setRowMenu(null)
    setNotice(null)
    const outcome = await modelRoutes.unsetCredential({ name: row.apiKeyEnv })
    setNotice(outcome.kind === 'saved' ? `已清除凭据（${row.apiKeyEnv}）。` : routeSaveNotice('清除凭据', outcome))
    await refresh()
  }
  const addModelId = (): void => {
    const next = parseBatchModelInput(modelDraft, modelIds)
    if (next.length === modelIds.length) return
    setModelIds(next)
    setModelDraft('')
  }
  const applyRelayPreset = (preset: RelayHubPreset): void => {
    setCatalogRoute(null)
    setProvider(preset.provider)
    setApiType(preset.apiType)
    setEndpoint(preset.endpoint)
    const nextModels = parseBatchModelInput(preset.models.join(','))
    setModelIds(nextModels)
    setNotice(`已套用「${preset.label}」预设（共纳入 ${String(nextModels.length)} 个模型）。`)
  }
  const applyMagpieImport = (): void => {
    const parsed = parseMagpieImportPayload(importDraft)
    if (!parsed.ok) {
      setNotice(`导入解析未通过：${parsed.reason}`)
      return
    }
    setCatalogRoute(null)
    setProvider(parsed.provider)
    setApiType(parsed.apiType)
    setEndpoint(parsed.endpoint)
    const nextModels = parseBatchModelInput(parsed.models.join(','))
    setModelIds(nextModels)
    if (parsed.apiKey !== undefined && parsed.apiKey !== '') setKeyDraft(parsed.apiKey)
    setImportDraft('')
    setNotice(`已解析并填入中转站「${parsed.displayName}」（端点 ${parsed.endpoint}，共 ${String(nextModels.length)} 个模型）。`)
  }
  const syncDiscoveredModels = async (row: ModelRouteRead): Promise<void> => {
    if (busy || modelRoutes === undefined || row.baseURL === null) return
    const discovered = row.test?.modelIds ?? []
    if (discovered.length === 0) return
    const merged = parseBatchModelInput(discovered.join(','), row.modelIds ?? [])
    setBusy(true)
    setNotice(null)
    const saved = await modelRoutes.saveRoute({
      route: row.route,
      profile: {
        api: (row.api === 'anthropic-messages' || row.api === 'openai-responses' ? row.api : 'openai-completions'),
        baseURL: row.baseURL,
        ...(row.apiKeyEnv === undefined ? {} : { apiKeyEnv: row.apiKeyEnv }),
        models: merged.map((id) => ({ id })),
      },
      ...(editRevision() === undefined ? {} : { expectedRevision: editRevision() as number }),
    })
    setBusy(false)
    if (saved.kind === 'saved') {
      await refresh()
      setNotice(`已将远端探测到的模型批量同步至中转站「${row.route}」（当前共 ${String(merged.length)} 个模型）。`)
    } else {
      setNotice(routeSaveNotice('同步探测模型', saved))
    }
  }
  const submitAdd = async (): Promise<void> => {
    if (busy || modelRoutes === undefined) return
    if (catalogMode) {
      const route = catalogRoute as string
      const apiKeyEnv = catalogApiKeyEnv(route)
      if (!canSubmit) return
      setBusy(true)
      setNotice(null)
      const saved = await modelRoutes.saveRoute({ route, profile: { apiKeyEnv } })
      if (saved.kind !== 'saved') {
        setBusy(false)
        setNotice(routeSaveNotice('配置', saved))
        return
      }
      const stored = await modelRoutes.saveCredential({ name: apiKeyEnv, value: keyDraft })
      setBusy(false)
      if (stored.kind !== 'saved') {
        setNotice(`配置已保存；${routeSaveNotice('凭据', stored)}`)
        await refresh()
        return
      }
      leaveForm()
      await refresh()
      setNotice('已保存、未测试：保存不触发供应商请求；真实调用只在显式「测试连接」后发生。')
      return
    }
    if (!canSubmit || derived === undefined) return
    setBusy(true)
    setNotice(null)
    const saved = await modelRoutes.saveRoute({
      route: derived.route,
      profile: {
        api: routeApiFor(provider, apiType),
        baseURL: endpoint.trim(),
        apiKeyEnv: derived.apiKeyEnv,
        models: modelIds.map(id => ({ id })),
      },
    })
    if (saved.kind !== 'saved') {
      setBusy(false)
      setNotice(routeSaveNotice('配置', saved))
      return
    }
    const stored = await modelRoutes.saveCredential({ name: derived.apiKeyEnv, value: keyDraft })
    setBusy(false)
    if (stored.kind !== 'saved') {
      // 部分失败不显示整项完成：配置已入档，凭据未保存按名回报，对话框保留。
      setNotice(`配置已保存；${routeSaveNotice('凭据', stored)}`)
      await refresh()
      return
    }
    leaveForm()
    await refresh()
    setNotice('已保存、未测试：保存不触发供应商请求；真实调用只在显式「测试连接」后发生。')
  }
  const loadDeepseekModels = (): void => {
    setPanel('models')
    if (modelRoutes === undefined) return
    setDeepseekRead(null)
    void modelRoutes.catalog().then((outcome) => {
      if (outcome.kind !== 'read') { setDeepseekRead({ kind: 'unavailable' }); return }
      const group = outcome.catalog.groups.find(candidate => candidate.id === DEEPSEEK_OFFICIAL_PROVIDER)
      if (group === undefined) { setDeepseekRead({ kind: 'unavailable' }); return }
      const models = group.models.flatMap(model => model.id === '' ? [] : [{ id: model.id, name: model.name ?? model.id }])
      setDeepseekRead({ kind: 'read', models })
      // 预填 = 当前生效模型；用户改选后重开菜单不重置（只在本轮对话首次加载时预填）。
      setCheckedModels(previous => previous ?? models.map(model => model.id))
    })
  }
  const submitDeepseek = async (): Promise<void> => {
    if (busy || modelRoutes === undefined || provider !== 'deepseek' || !deepseekCanSubmit) return
    setBusy(true)
    setNotice(null)
    const models = await modelRoutes.saveProviderModels({ provider: DEEPSEEK_OFFICIAL_PROVIDER, modelIds: checkedModels ?? [] })
    if (models.kind !== 'saved') {
      setBusy(false)
      setNotice(routeSaveNotice('模型范围', models))
      return
    }
    if (keyDraft !== '') {
      const stored = await modelRoutes.saveCredential({ name: INSTANCE_CREDENTIAL_NAME, value: keyDraft })
      if (stored.kind !== 'saved') {
        setBusy(false)
        setNotice(`模型范围已保存；${routeSaveNotice('凭据', stored)}`)
        return
      }
    }
    setBusy(false)
    leaveForm()
    setNotice(`模型范围已保存（${checkedModels?.length ?? 0} 个模型）；保存不触发供应商请求。`)
  }
  const testRoute = async (route: string): Promise<void> => {
    if (modelRoutes === undefined) return
    setTestingRoute(route)
    setNotice(null)
    const outcome = await modelRoutes.testConnection(route)
    setTestingRoute(null)
    if (outcome.kind === 'tested') {
      if (outcome.test.state === 'failed') recordRelayFailure({ provider: route, status: 503 })
      await refresh()
    } else {
      setNotice(`测试未能发起（${outcome.kind === 'refused' ? outcome.code : 'unreachable'}）。`)
    }
  }
  const [lastDeletedRoute, setLastDeletedRoute] = useState<ModelRouteRead | null>(null)
  const removeRoute = async (route: string, snapshotRow?: ModelRouteRead): Promise<void> => {
    if (modelRoutes === undefined) return
    const outcome = await modelRoutes.removeRoute({ route })
    if (outcome.kind === 'saved') {
      setLastDeletedRoute(snapshotRow !== undefined && snapshotRow.baseURL !== null ? snapshotRow : null)
      setNotice(`已移除模型路由「${route}」。`)
    } else {
      setNotice(routeSaveNotice('删除', outcome))
    }
    await refresh()
  }
  const restoreDeletedRoute = async (): Promise<void> => {
    if (modelRoutes === undefined || lastDeletedRoute === null || lastDeletedRoute.baseURL === null) return
    const target = lastDeletedRoute
    const api = target.api === 'openai-responses' || target.api === 'anthropic-messages' ? target.api : 'openai-completions'
    const rev = listRead !== null && listRead.kind === 'read' && typeof listRead.namespaceRevision === 'number' ? listRead.namespaceRevision : undefined
    const saved = await modelRoutes.saveRoute({
      route: target.route,
      profile: {
        api,
        baseURL: target.baseURL ?? '',
        ...(target.apiKeyEnv === undefined ? {} : { apiKeyEnv: target.apiKeyEnv }),
        models: (target.modelIds.length > 0 ? target.modelIds : ['gpt-5.4']).map(id => ({ id })),
      },
      ...(rev === undefined ? {} : { expectedRevision: rev }),
    })
    if (saved.kind === 'saved') {
      setLastDeletedRoute(null)
      setNotice(`已撤销删除并恢复路由「${target.route}」（配置已恢复，凭据请按需核验）。`)
      await refresh()
    } else {
      setNotice(routeSaveNotice('恢复配置', saved))
    }
  }
  const routes = listRead !== null && listRead.kind === 'read' ? listRead.routes : null
  return <section className="settings-observed settings-models" aria-label="模型">
    <header className="settings-models-heading">
      <div>
        <h2>模型</h2>
        {modelRoutes !== undefined
          ? <p>使用自有 API Key 管理自定义模型。保存不会请求供应商；「测试连接」会显式发起一次请求。</p>
          : <p>使用自有 API Key 管理自定义模型。自定义模型编辑器尚未接线：不录入、不校验、不保存。</p>}
      </div>
      <button type="button" className="primary-button" aria-label="添加模型"
        onClick={() => { setProvider('aliyun'); setPanel(null); setNotice(null); setFormOpen(true) }}><Icon name="plus" size={13} />添加模型</button>
    </header>
    {credential !== undefined ? <InstanceCredentialCard controller={credential} /> : null}
    {routes !== null && routes.length > 0
      ? <ul className="settings-models-list" aria-label="已配置模型">
        {routes.map(row => {
          const status = routeTestLabel(row.test, row.credential?.configured ?? true)
          return <li className="settings-models-row" key={row.route} data-model-route={row.route}>
            <div className="settings-models-row-main">
              <strong>{row.displayName ?? row.route}</strong>
              <span className="settings-models-row-sub">{row.catalog === true || row.baseURL === null
                ? '内置目录 · 端点与模型来自已安装目录'
                : `${routeKindLabel(row.api ?? '')} · ${row.baseURL}`}</span>
              <span className="settings-models-row-meta">模型 {row.modelCount} 个{row.apiKeyEnv === undefined ? '' : ` · 凭据 ${row.credential?.configured === true ? '已设置' : '未设置'}（${row.apiKeyEnv}）`}</span>
              {row.baseURL !== null && (row.test?.modelIds?.length ?? 0) > 0
                ? <button type="button" className="text-button" aria-label={`同步探测模型 ${row.route}`} disabled={busy}
                  onClick={() => { void syncDiscoveredModels(row) }}>
                  一键纳入远端探测的 {String(row.test!.modelIds!.length)} 个模型
                </button>
                : null}
            </div>
            <span className={`settings-models-status settings-models-status-${status.tone}`} role="status">{status.label}</span>
            <div className="settings-models-row-actions">
              <button type="button" className="text-button" aria-label={`${row.route} 更多操作`}
                aria-haspopup="menu" aria-expanded={rowMenu === row.route}
                onClick={() => setRowMenu(rowMenu === row.route ? null : row.route)}>…</button>
              {rowMenu === row.route
                ? <>
                  <div className="model-selector-backdrop" role="presentation" onClick={() => setRowMenu(null)} />
                  <div className="settings-models-row-menu" role="menu" aria-label={`${row.route} 操作`}
                    onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); setRowMenu(null) } }}>
                    <button type="button" role="menuitem" aria-label={`编辑 ${row.route}`}
                      onClick={() => beginEdit(row)}>编辑</button>
                    <button type="button" role="menuitem" aria-label={`测试连接 ${row.route}`}
                      disabled={testingRoute !== null}
                      onClick={() => { setRowMenu(null); void testRoute(row.route) }}>
                      {testingRoute === row.route ? '测试中…' : '测试连接'}
                    </button>
                    {row.apiKeyEnv !== undefined && row.credential?.configured === true
                      ? <button type="button" role="menuitem" aria-label={`清除凭据 ${row.route}`}
                        onClick={() => { void unsetCredential(row) }}>清除凭据</button>
                      : null}
                    {row.baseURL !== null
                      ? <button type="button" role="menuitem" aria-label={`导出Magpie链接 ${row.route}`}
                        onClick={() => {
                          setRowMenu(null)
                          const link = buildMagpieExportLink(row)
                          const writeText = typeof globalThis.navigator !== 'undefined' ? globalThis.navigator.clipboard?.writeText : undefined
                          if (typeof writeText === 'function') {
                            void writeText.call(globalThis.navigator.clipboard, link).then(
                              () => setNotice(`已生成并复制脱敏分享链接：${link}`),
                              () => setNotice(`已生成脱敏分享链接（剪贴板未授权，请手动复制）：${link}`),
                            )
                          } else {
                            setNotice(`已生成并复制脱敏分享链接：${link}`)
                          }
                        }}>复制 Magpie 导入链接</button>
                      : null}
                    {(row.modelIds?.length ?? 0) > 0
                      ? <>
                        <button type="button" role="menuitem" aria-label={`设首模型为默认 ${row.route}`}
                          onClick={() => {
                            setRowMenu(null)
                            const firstModel = row.modelIds![0]!
                            void modelRoutes?.setDefault({ provider: row.route, model: firstModel }).then((res) => {
                              if (res?.kind === 'set') setNotice(`已将中转站「${row.route}」的首选模型 ${firstModel} 设为本机默认模型。`)
                              else setNotice(`设为默认模型未完成（${res?.kind === 'refused' ? res.code : 'unreachable'}）。`)
                            })
                          }}>设首模型为默认</button>
                        {(row.modelIds ?? []).slice(0, 8).map((mId) => (
                          <button key={mId} type="button" role="menuitem" aria-label={`设为默认模型 ${row.route}/${mId}`}
                            onClick={() => {
                              setRowMenu(null)
                              void modelRoutes?.setDefault({ provider: row.route, model: mId }).then((res) => {
                                if (res?.kind === 'set') setNotice(`已将「${row.route} / ${mId}」设为本机默认模型。`)
                                else setNotice(`设为默认模型未完成（${res?.kind === 'refused' ? res.code : 'unreachable'}）。`)
                              })
                            }}>设为默认：{mId}</button>
                        ))}
                      </>
                      : null}
                    <button type="button" role="menuitem" aria-label={`删除 ${row.route}`}
                      onClick={() => { setRowMenu(null); void removeRoute(row.route, row) }}>删除</button>
                  </div>
                </>
                : null}
            </div>
          </li>
        })}
      </ul>
      : routes === null && listRead !== null && listRead.kind === 'unavailable'
        ? <p className="settings-observed-note" role="status">模型列表读取失败（{listRead.code}）。</p>
        : <p className="settings-models-empty">暂无自定义模型，点击添加模型开始使用</p>}
    {notice !== null && !formOpen
      ? <div className="settings-observed-note-bar">
        <p className="settings-observed-note" role="status">{notice}</p>
        {lastDeletedRoute !== null
          ? <button type="button" className="text-button" aria-label="撤销删除模型路由"
            onClick={() => { void restoreDeletedRoute() }}>
            撤销删除并恢复「{lastDeletedRoute.route}」
          </button>
          : null}
      </div>
      : null}
    {formOpen && !confirming
      ? <div className="settings-modal-backdrop" role="presentation"
        onKeyDown={event => { if (event.key === 'Escape') closeForm() }}>
        <div className="settings-modal" role="dialog" aria-modal="true" aria-label={editRoute === null ? '添加模型' : '编辑模型'}>
          <div className="settings-modal-header"><h3>{editRoute === null ? '添加模型' : `编辑模型 · ${editRoute.route}`}</h3><button type="button" className="icon-button" aria-label={editRoute === null ? '关闭添加模型' : '关闭编辑模型'} onClick={closeForm}>×</button></div>
          <form onSubmit={event => { event.preventDefault(); if (editRoute !== null) { void submitEdit() } else if (wired) { void submitAdd() } }}>
            <div className="settings-models-field">
              <label>供应商</label>
              <ModelSelectMenu panel="provider" label="供应商"
                value={catalogRoute === null ? providerName : (Object.keys(OBSERVED_CATALOG_PROVIDERS).find(name => OBSERVED_CATALOG_PROVIDERS[name] === catalogRoute) ?? catalogRoute)}
                open={panel === 'provider' && editRoute === null}
                onOpen={() => {
                  if (editRoute !== null) return
                  setPanel('provider')
                  // ADR-0343: the directory read is lazy — only the menu needs it, and a mounted
                  // pane must not fetch (the composer selector lesson).
                  if (modelRoutes !== undefined && providersRead === null) {
                    void modelRoutes.providers().then((outcome) => { setProvidersRead(outcome) })
                  }
                }}
                onClose={() => setPanel(null)}>
                {PROVIDER_GROUPS.map(group => <div role="group" aria-label={group.group} key={group.group}>
                  <h3>{group.group}</h3>
                  {group.names.map(name => {
                    const id = (Object.keys(PROVIDER_NAMES) as ModelProviderId[])
                      .find(key => key !== 'aliyun' && PROVIDER_NAMES[key] === name)
                    // ADR-0345: the three same-name observed entries enter the key-only catalog
                    // form; every other unmapped name stays inert (no guessed mapping).
                    const catalogId = OBSERVED_CATALOG_PROVIDERS[name]
                    const selected = catalogId !== undefined
                      ? catalogRoute === catalogId
                      : catalogRoute === null && name === providerName
                    return <button type="button" role="option" aria-selected={selected}
                      tabIndex={selected ? 0 : -1} key={name}
                      onClick={() => {
                        if (catalogId !== undefined) {
                          setCatalogRoute(catalogId)
                          setPanel(null)
                          return
                        }
                        if (id === undefined) return
                        setProvider(id)
                        setCatalogRoute(null)
                        setPanel(null)
                      }}>
                      <span>{name}</span>{selected ? <span aria-hidden="true">✓</span> : null}
                    </button>
                  })}
                </div>)}
                {providersRead !== null && providersRead.kind === 'read' && providersRead.providers.some(entry => !entry.declared)
                  ? <div role="group" aria-label="本机内置目录">
                    <h3>本机内置目录</h3>
                    {providersRead.providers.filter(entry => !entry.declared).map(entry => {
                      const selected = catalogRoute === entry.provider
                      return <button type="button" role="option" aria-selected={selected}
                        tabIndex={selected ? 0 : -1} key={entry.provider}
                        onClick={() => { setCatalogRoute(entry.provider); setPanel(null) }}>
                        <span>{entry.displayName}</span>{selected ? <span aria-hidden="true">✓</span> : null}
                      </button>
                    })}
                  </div>
                  : null}
              </ModelSelectMenu>
            </div>
            {!catalogMode && !compatible && panel === null && modelRoutes !== undefined
              ? <div className="composer-chips" aria-label="国内外中转站与厂商一键配置">
                {RELAY_HUB_PRESETS.map((preset) => <button key={preset.presetId} type="button" className="text-button"
                  aria-label={`一键配置 ${preset.presetId}`} onClick={() => applyRelayPreset(preset)}>{preset.label}</button>)}
              </div>
              : null}
            {catalogMode
              ? <div className="settings-models-field">
                <p className="settings-observed-note">这个供应商使用内置目录的端点和模型，只需要 API Key。</p>
              </div>
              : compatible
              ? <>
                {provider === 'openai-compatible'
                  ? <div className="settings-models-field">
                    <label>API 类型</label>
                    <ModelSelectMenu panel="api-type" label="API 类型" value={apiType}
                      open={panel === 'api-type'} onOpen={() => setPanel('api-type')}
                      onClose={() => setPanel(null)}>
                      {OPENAI_COMPATIBLE_API_TYPES.map(option => {
                        const selected = option === apiType
                        return <button type="button" role="option" aria-selected={selected}
                          tabIndex={selected ? 0 : -1} key={option}
                          onClick={() => { setApiType(option); setPanel(null) }}>
                          <span>{option}</span>{selected ? <span aria-hidden="true">✓</span> : null}
                        </button>
                      })}
                    </ModelSelectMenu>
                  </div>
                  : null}
                <div className="settings-models-field">
                  <label htmlFor={wired ? 'models-endpoint' : 'models-endpoint-readonly'}>接口地址（Base URL）</label>
                  {wired
                    ? <input id="models-endpoint" className="settings-models-text" type="text"
                      aria-label="接口地址（Base URL）" placeholder="https://api.example.com/v1"
                      value={endpoint} autoComplete="off" spellCheck={false}
                      onChange={event => setEndpoint(event.currentTarget.value)} />
                    : <input id="models-endpoint-readonly" className="settings-models-text" type="text"
                      aria-label="接口地址（Base URL）" placeholder="https://api.example.com/v1"
                      value="" readOnly autoComplete="off" />}
                </div>
                {wired
                  ? <div className="settings-models-field">
                    <label htmlFor="models-model-id">Model ID</label>
                    <div className="settings-models-modelid">
                      <input id="models-model-id" className="settings-models-text" type="text"
                        aria-label="Model ID" placeholder="例如 qwen3.8-max"
                        value={modelDraft} autoComplete="off" spellCheck={false}
                        onChange={event => setModelDraft(event.currentTarget.value)}
                        onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); addModelId() } }} />
                      <button type="button" className="text-button" aria-label="添加 Model ID"
                        disabled={modelDraft.trim() === '' || modelIds.length >= 64}
                        onClick={addModelId}>添加 Model ID</button>
                    </div>
                    <div className="composer-chips" aria-label="中转站与多模型批量预设">
                      {RELAY_HUB_PRESETS.map((preset) => <button key={preset.presetId} type="button" className="text-button"
                        aria-label={`套用中转站预设 ${preset.presetId}`} onClick={() => applyRelayPreset(preset)}>{preset.label}</button>)}
                      {modelIds.length > 0
                        ? <button type="button" className="text-button" aria-label="清空已录入模型" onClick={() => setModelIds([])}>清空({String(modelIds.length)})</button>
                        : null}
                    </div>
                    <div className="settings-models-modelid">
                      <input type="text" className="settings-models-text" aria-label="导入Magpie或中转站配置"
                        placeholder="粘贴 magpie://import?... 链接或中转站 JSON 一键填入端点与多模型"
                        value={importDraft} autoComplete="off" spellCheck={false}
                        onChange={(e) => setImportDraft(e.currentTarget.value)} />
                      <button type="button" className="text-button" aria-label="解析并填入中转站配置"
                        disabled={importDraft.trim() === ''} onClick={applyMagpieImport}>解析导入</button>
                    </div>
                    {modelIds.length > 0
                      ? <ul className="settings-models-modelids" aria-label="已录入 Model ID">
                        {modelIds.map(id => <li key={id}>
                          <span>{id}</span>
                          <button type="button" className="text-button" aria-label={`移除 Model ID ${id}`}
                            onClick={() => setModelIds(modelIds.filter(candidate => candidate !== id))}>移除</button>
                        </li>)}
                      </ul>
                      : null}
                  </div>
                  : null}
              </>
              : <>
                <div className="settings-models-field">
                  <label>类型</label>
                  <ModelSelectMenu panel="type" label="类型"
                    value={provider === 'deepseek' ? '按量付费' : 'Token plan'}
                    open={panel === 'type'} onOpen={() => setPanel('type')}
                    onClose={() => setPanel(null)}>
                    {(provider === 'deepseek' ? DEEPSEEK_TYPE_OPTIONS : ['Token plan']).map(option =>
                      <button type="button" role="option" aria-selected="true" tabIndex={0} key={option}
                        onClick={() => setPanel(null)}>
                        <span>{option}</span><span aria-hidden="true">✓</span>
                      </button>)}
                  </ModelSelectMenu>
                </div>
                <div className="settings-models-field">
                  <label>模型</label>
                  <ModelSelectMenu panel="models" label="选择模型" value="选择模型" describedBy="models-models-count"
                    open={panel === 'models'} onOpen={loadDeepseekModels}
                    onClose={() => setPanel(null)}>
                    <span id="models-models-count" hidden>已选择 {checkedModels?.length ?? 0} 个模型</span>
                    {provider === 'deepseek' && modelRoutes !== undefined
                      ? deepseekRead === null
                        ? <button type="button" role="menuitemcheckbox" aria-checked="false" tabIndex={-1} disabled>
                          <span>模型目录读取中…</span>
                        </button>
                        : deepseekRead.kind === 'unavailable'
                          ? <button type="button" role="menuitemcheckbox" aria-checked="false" tabIndex={-1} disabled>
                            <span>模型目录读取失败</span>
                          </button>
                          : <>
                            <button type="button" role="menuitemcheckbox"
                              aria-checked={deepseekRead.models.length > 0 && (checkedModels?.length ?? 0) === deepseekRead.models.length}
                              tabIndex={-1}
                              onClick={() => setCheckedModels((checkedModels?.length ?? 0) === deepseekRead.models.length
                                ? []
                                : deepseekRead.models.map(model => model.id))}>
                              <span>全选</span>
                            </button>
                            {deepseekRead.models.map(model => {
                              const checked = checkedModels?.includes(model.id) === true
                              return <button type="button" role="menuitemcheckbox" aria-checked={checked} tabIndex={-1} key={model.id}
                                onClick={() => setCheckedModels((previous) => {
                                  const current = previous ?? []
                                  return current.includes(model.id) ? current.filter(id => id !== model.id) : [...current, model.id]
                                })}>
                                <span>{model.name}</span>
                              </button>
                            })}
                          </>
                      : DEEPSEEK_MODEL_OPTIONS.map(name =>
                        <button type="button" role="menuitemcheckbox" aria-checked="false" tabIndex={-1} key={name}
                          onClick={() => undefined}>
                          <span>{name}</span>
                        </button>)}
                  </ModelSelectMenu>
                </div>
              </>}
            <div className="settings-models-field">
              <label htmlFor={wired || catalogMode || deepseekWired ? 'models-api-key' : 'models-api-key-readonly'}>API Key</label>
              {wired || catalogMode || deepseekWired
                ? <>
                  <input id="models-api-key" type="password" aria-label="API Key"
                    placeholder="请输入 API Key" value={keyDraft} autoComplete="off" spellCheck={false}
                    onChange={event => setKeyDraft(event.currentTarget.value)} />
                  <p className="settings-observed-note">{editRoute === null && !(deepseekWired && credentialConfigured === true)
                    ? '此值保存到本机凭据文件层，不回显；保存本身不触发任何供应商请求。'
                    : '留空则保留现有凭据；填入新值则覆盖。此值不回显。'}</p>
                </>
                : <>
                  <input id="models-api-key-readonly" type="password" aria-label="API Key"
                    placeholder="请输入 API Key" value="" readOnly autoComplete="off" spellCheck={false} />
                  <p className="settings-observed-note">API Key 未接线：不会录入或保存任何凭据。</p>
                </>}
            </div>
            {notice !== null ? <p className="settings-observed-note" role="status">{notice}</p> : null}
            <div className="settings-modal-actions">
              <button type="button" className="text-button" aria-label="取消" onClick={closeForm}>取消</button>
              {(wired || catalogMode) && editRoute !== null
                ? <button type="button" className="primary-button"
                  disabled={busy || (!catalogMode && (derived === undefined || modelIds.length === 0))}
                  aria-label="保存修改" onClick={() => { void submitEdit() }}>
                  {busy ? '正在保存…' : '保存修改'}
                </button>
                : catalogMode
                  ? <button type="button" className="primary-button" disabled={!canSubmit}
                    aria-label="保存" onClick={() => { void submitAdd() }}>
                    {busy ? '正在保存…' : '保存'}
                  </button>
                  : wired
                    ? <button type="button" className="primary-button" disabled={!canSubmit}
                      aria-label="校验并添加模型" onClick={() => { void submitAdd() }}>
                      {busy ? '正在保存…' : '校验并添加模型'}
                    </button>
                    : deepseekWired
                      ? <button type="button" className="primary-button" disabled={!deepseekCanSubmit}
                        aria-label="校验并添加模型" onClick={() => { void submitDeepseek() }}>
                        {busy ? '正在保存…' : '校验并添加模型'}
                      </button>
                      : <button type="submit" className="primary-button" disabled aria-label="校验并添加模型">校验并添加模型</button>}
            </div>
          </form>
        </div>
      </div>
      : null}
    {confirming
      ? <div className="settings-modal-backdrop" role="presentation"
        onKeyDown={event => { if (event.key === 'Escape') setConfirming(false) }}>
        <div className="settings-modal" role="dialog" aria-modal="true" aria-label="放弃未保存的模型配置？">
          <h3>放弃未保存的模型配置？</h3>
          <p>关闭后，本次输入的 Endpoint、模型能力和 API Key 都会被清空。</p>
          <div className="settings-modal-actions">
            <button type="button" className="text-button" aria-label="继续编辑" onClick={() => setConfirming(false)}>继续编辑</button>
            <button type="button" className="text-button" aria-label="放弃更改" onClick={leaveForm}>放弃更改</button>
          </div>
        </div>
      </div>
      : null}
  </section>
}
