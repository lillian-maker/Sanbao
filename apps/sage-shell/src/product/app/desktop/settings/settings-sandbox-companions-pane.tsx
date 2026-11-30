/**
 * Wave 7 B02 + B03 (ADR-0526): Security, Process Sandbox & 0.2.2 Native Capabilities Pane.
 *
 * Mounted inside `Settings › 安全` below the observed structure rows (with zero unsolicited
 * network call on mount so existing settings controller tests remain undisturbed). Persists
 * changes via `createDesktopKnowledgeBase({ kind: 'runtime-capabilities-update', ... })`, which
 * updates `$SAGE_ROOT/preferences/runtime-capabilities.json`, writes `cordis.local.patch.yml`,
 * and re-seals the active generation (`ADR-0518`).
 */
import { useState, type ReactNode } from 'react'
import { createDesktopKnowledgeBase } from '../client/client.js'
import { DESKTOP_COPY } from '../ui/copy-catalog.js'
import { explainRefusal } from '../ui/reason-copy.js'

export interface SandboxCapabilitiesViewState {
  readonly sandboxMode: 'workspace-write' | 'read-only'
  readonly agentTeamEnabled: boolean
  readonly worktreeIsolationEnabled: boolean
  readonly sessionSearchEnabled: boolean
  readonly commerceOperatorsMcpEnabled: boolean
  readonly companionBrowserEnabled: boolean
  readonly pairingCode: string | null
}

const DEFAULT_VIEW: SandboxCapabilitiesViewState = {
  sandboxMode: 'workspace-write',
  agentTeamEnabled: true,
  worktreeIsolationEnabled: false,
  sessionSearchEnabled: false,
  commerceOperatorsMcpEnabled: false,
  companionBrowserEnabled: false,
  pairingCode: null,
}

function PairingCodeVisual({ code }: { readonly code: string }): ReactNode {
  // Deterministic 5x5 visual matrix fingerprint for the 6-digit ephemeral pairing code.
  const seed = Number.parseInt(code, 10) || 135791
  const cells: ReactNode[] = []
  for (let r = 0; r < 5; r += 1) {
    for (let c = 0; c < 5; c += 1) {
      const bit = ((seed >> ((r * 5 + c) % 20)) & 1) === 1 || (r === 0 && c === 0) || (r === 0 && c === 4) || (r === 4 && c === 0)
      if (bit) cells.push(<rect key={`${String(r)}-${String(c)}`} x={c * 6 + 2} y={r * 6 + 2} width={5} height={5} rx={1} fill="currentColor" />)
    }
  }
  return <svg width="34" height="34" viewBox="0 0 34 34" role="img" aria-label={`移动配对码视觉矩阵 ${code}`}>{cells}</svg>
}

export function SettingsSandboxCompanionsSection({
  initialState,
}: {
  readonly initialState?: Partial<SandboxCapabilitiesViewState> | undefined
}): ReactNode {
  const [state, setState] = useState<SandboxCapabilitiesViewState>(() => ({
    ...DEFAULT_VIEW,
    ...initialState,
  }))
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  const applyPatch = (
    patch: {
      readonly sandboxMode?: 'workspace-write' | 'read-only'
      readonly agentTeamEnabled?: boolean
      readonly worktreeIsolationEnabled?: boolean
      readonly sessionSearchEnabled?: boolean
      readonly commerceOperatorsMcpEnabled?: boolean
      readonly companionBrowserEnabled?: boolean
      readonly mobilePairingAction?: 'mint' | 'revoke'
    },
    successNote: string,
  ) => {
    setBusy(true)
    setNote('')
    void createDesktopKnowledgeBase({ kind: 'runtime-capabilities-update', ...patch }).then((outcome) => {
      setBusy(false)
      if (!outcome.ok) {
        setNote(explainRefusal('安全与基座策略更新未生效', outcome.code ?? 'knowledge-store-unavailable'))
        return
      }
      setState((prev) => ({
        sandboxMode: patch.sandboxMode ?? prev.sandboxMode,
        agentTeamEnabled: patch.agentTeamEnabled ?? prev.agentTeamEnabled,
        worktreeIsolationEnabled: patch.worktreeIsolationEnabled ?? prev.worktreeIsolationEnabled,
        sessionSearchEnabled: patch.sessionSearchEnabled ?? prev.sessionSearchEnabled,
        commerceOperatorsMcpEnabled: patch.commerceOperatorsMcpEnabled ?? prev.commerceOperatorsMcpEnabled,
        companionBrowserEnabled: patch.companionBrowserEnabled ?? prev.companionBrowserEnabled,
        pairingCode: patch.mobilePairingAction === 'mint'
          ? (outcome.baseId?.startsWith('PAIR:') ? outcome.baseId.slice(5) : '已签发')
          : patch.mobilePairingAction === 'revoke'
            ? null
            : prev.pairingCode,
      }))
      setNote(successNote)
    })
  }

  return (
    <section className="settings-observed-group" aria-label="文件与工具安全权限">
      <h3>{DESKTOP_COPY.settings.sandboxTitle}</h3>
      <ul>
        <li className="settings-observed-row">
          <span className="settings-row-text">
            <strong>文件与命令读写权限</strong>
            <small>默认只允许读写已授权的工作区文件夹；切到「只读保护」后只查看不改文件。</small>
          </span>
          <div className="page-tabs" role="group" aria-label="文件权限模式选择">
            <button type="button" aria-pressed={state.sandboxMode === 'workspace-write'} disabled={busy}
              className={state.sandboxMode === 'workspace-write' ? 'active' : ''}
              onClick={() => applyPatch({ sandboxMode: 'workspace-write' }, '已切到「工作区读写」，重启应用后生效。')}>
              工作区读写
            </button>
            <button type="button" aria-pressed={state.sandboxMode === 'read-only'} disabled={busy}
              className={state.sandboxMode === 'read-only' ? 'active' : ''}
              onClick={() => applyPatch({ sandboxMode: 'read-only' }, '已切到「只读保护」，重启应用后生效。')}>
              只读保护
            </button>
          </div>
        </li>
        <li className="settings-observed-row">
          <span className="settings-row-text">
            <strong>多专家共同处理同一任务</strong>
            <small>允许多个岗位专家共享任务进度并协同推进。</small>
          </span>
          <input type="checkbox" aria-label="启用多专家共享任务板" checked={state.agentTeamEnabled} disabled={busy}
            onChange={(e) => applyPatch({ agentTeamEnabled: e.currentTarget.checked }, e.currentTarget.checked ? '已开启多专家协同。' : '已关闭多专家协同。')} />
        </li>
        <li className="settings-observed-row">
          <span className="settings-row-text">
            <strong>多任务并行改文件隔离</strong>
            <small>多位专家同时修改文件时各自建副本，互不覆盖原文件。</small>
          </span>
          <input type="checkbox" aria-label="启用并行改文件隔离" checked={state.worktreeIsolationEnabled} disabled={busy}
            onChange={(e) => applyPatch({ worktreeIsolationEnabled: e.currentTarget.checked }, e.currentTarget.checked ? '已开启并行改文件隔离，重启后生效。' : '已关闭并行改文件隔离。')} />
        </li>
        <li className="settings-observed-row">
          <span className="settings-row-text">
            <strong>历史对话全文快搜</strong>
            <small>首次搜索时建立本地索引，加快翻查过往任务记录。</small>
          </span>
          <input type="checkbox" aria-label="启用历史对话全文快搜" checked={state.sessionSearchEnabled} disabled={busy}
            onChange={(e) => applyPatch({ sessionSearchEnabled: e.currentTarget.checked }, e.currentTarget.checked ? '已开启历史对话快搜。' : '已关闭历史对话快搜。')} />
        </li>
        <li className="settings-observed-row">
          <span className="settings-row-text">
            <strong>跨境电商利润与运费计算工具</strong>
            <small>提供毛利、材积重、1688 到仓成本和站点合规检查计算工具。</small>
          </span>
          <input type="checkbox" aria-label="启用跨境电商计算工具" checked={state.commerceOperatorsMcpEnabled} disabled={busy}
            onChange={(e) => applyPatch({ commerceOperatorsMcpEnabled: e.currentTarget.checked }, e.currentTarget.checked ? '已开启跨境计算工具，重启后生效。' : '已停用跨境计算工具。')} />
        </li>
        <li className="settings-observed-row">
          <span className="settings-row-text">
            <strong>对话内受控网页浏览</strong>
            <small>开启后可在任务旁打开隔离网页窗口查看店铺或竞品页面。</small>
          </span>
          <input type="checkbox" aria-label="启用受控网页浏览" checked={state.companionBrowserEnabled} disabled={busy}
            onChange={(e) => applyPatch({ companionBrowserEnabled: e.currentTarget.checked }, e.currentTarget.checked ? '已开启受控网页浏览。' : '已关闭受控网页浏览。')} />
        </li>
        <li className="settings-observed-row">
          <span className="settings-row-text">
            <strong>局域网手机审批一次性配对码</strong>
            <small>{state.pairingCode !== null ? `当前 6 位配对码：${state.pairingCode}（10 分钟内有效）` : '默认关闭；点击生成 10 分钟有效的一次性 6 位配对码。'}</small>
          </span>
          {state.pairingCode !== null ? <PairingCodeVisual code={state.pairingCode} /> : null}
          {state.pairingCode === null ? (
            <button type="button" className="text-button" disabled={busy} aria-label="生成手机配对码"
              onClick={() => applyPatch({ mobilePairingAction: 'mint' }, '已生成 6 位配对码（10 分钟内有效）。')}>
              生成配对码
            </button>
          ) : (
            <button type="button" className="text-button" disabled={busy} aria-label="停用手机配对码"
              onClick={() => applyPatch({ mobilePairingAction: 'revoke' }, '已停用当前配对码。')}>
              停用配对
            </button>
          )}
        </li>
        <li className="settings-observed-row">
          <span className="settings-row-text">
            <strong>桌面自动点击控制</strong>
            <small>涉及系统辅助功能与录屏高权限，当前默认锁定关闭。</small>
          </span>
          <span className="settings-observed-state">默认锁定</span>
        </li>
      </ul>
      {note !== '' ? <p className="page-note" role="status">{note}</p> : null}
    </section>
  )
}
