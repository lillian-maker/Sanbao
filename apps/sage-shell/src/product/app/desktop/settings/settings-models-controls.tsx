import { useEffect, useState, type ReactNode } from 'react'
import { INSTANCE_CREDENTIAL_NAME, type InstanceCredentialController, type InstanceCredentialRead, type InstanceCredentialSaveOutcome } from './instance-credential.js'
import type { ModelRouteDraftProfile, ModelRouteRead } from './model-routes.js'
import type { ModelProviderId } from './settings-models.js'
import { explainRefusal } from '../ui/reason-copy.js'

export type ModelsPanel = 'provider' | 'type' | 'models' | 'api-type'

/** ADR-0344: the live model checklist of the official DeepSeek provider, read lazily. */
export type DeepseekModelsRead =
  | null
  | { readonly kind: 'read', readonly models: readonly { readonly id: string, readonly name: string }[] }
  | { readonly kind: 'unavailable' }

export function ModelSelectMenu({ panel, label, value, open, onOpen, onClose, children, describedBy }: {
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
      : explainRefusal('凭据状态读取失败', read.code)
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
    default: return explainRefusal('保存未完成', outcome.code)
  }
}

/** ADR-0334: the instance API Key card — the one place the product writes DEEPSEEK_API_KEY.
 *  The input never echoes a stored value (the read half cannot carry one); after a save the
 *  draft clears and the status line re-reads. */
export function InstanceCredentialCard({ controller }: { readonly controller: InstanceCredentialController }): ReactNode {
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
        placeholder="粘贴 API Key" value={draft} autoComplete="off" spellCheck={false} autoFocus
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

export function routeApiFor(provider: ModelProviderId, apiType: string): ModelRouteDraftProfile['api'] {
  if (provider === 'anthropic-compatible') return 'anthropic-messages'
  return apiType === 'Responses API' ? 'openai-responses' : 'openai-completions'
}

export function routeKindLabel(api: string): string {
  if (api === 'anthropic-messages') return 'Anthropic Compatible'
  if (api === 'openai-responses') return 'OpenAI Compatible · Responses API'
  return 'OpenAI Compatible · Chat Completions API'
}

export function routeSaveNotice(what: string, outcome: { readonly kind: string, readonly code?: string }): string {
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
    default: return explainRefusal(`${what}保存未完成`, outcome.code ?? 'unrecognised')
  }
}

/** 测试结果行：成功只说本次所测能力；绑定不再成立的成功降为「仅历史」。 */
export function routeTestLabel(test: ModelRouteRead['test'], configured: boolean): { readonly label: string, readonly tone: string } {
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

