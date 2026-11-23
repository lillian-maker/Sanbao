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
import { createDesktopKnowledgeBase } from './client.js'
import { explainRefusal } from './reason-copy.js'
import { readCompanionBrowserEnabled, writeCompanionBrowserEnabled } from './session-companion-browser.js'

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
    companionBrowserEnabled: readCompanionBrowserEnabled(),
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
      if (patch.companionBrowserEnabled !== undefined) {
        writeCompanionBrowserEnabled(patch.companionBrowserEnabled)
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
    <section className="settings-observed-group" aria-label="沙盒档位与 0.2.2 原生能力控制">
      <h3>进程沙盒与 0.2.2 基座能力（重启宿主生效）</h3>
      <ul>
        <li className="settings-observed-row">
          <span className="settings-row-text">
            <strong>进程沙盒默认档位</strong>
            <small>控制本机文件与命令默认边界；切换为严格只读将同步写入 sandbox-policy 与 DSH_PERMISSION_MODE。</small>
          </span>
          <div className="page-tabs" role="group" aria-label="进程沙盒档位选择">
            <button type="button" aria-pressed={state.sandboxMode === 'workspace-write'} disabled={busy}
              className={state.sandboxMode === 'workspace-write' ? 'active' : ''}
              onClick={() => applyPatch({ sandboxMode: 'workspace-write' }, '已切换为「工作区受控读写」，下次启动自动生效。')}>
              工作区读写
            </button>
            <button type="button" aria-pressed={state.sandboxMode === 'read-only'} disabled={busy}
              className={state.sandboxMode === 'read-only' ? 'active' : ''}
              onClick={() => applyPatch({ sandboxMode: 'read-only' }, '已切换为「严格只读沙盒」，本机代际已重封。')}>
              严格只读
            </button>
          </div>
        </li>
        <li className="settings-observed-row">
          <span className="settings-row-text">
            <strong>多专家共享任务板（Agent Team）</strong>
            <small>0.2.2 基座内置 dsh-agent-team 共享任务协调服务。</small>
          </span>
          <input type="checkbox" aria-label="启用多专家共享任务板" checked={state.agentTeamEnabled} disabled={busy}
            onChange={(e) => applyPatch({ agentTeamEnabled: e.currentTarget.checked }, e.currentTarget.checked ? '已启用多专家共享任务板。' : '已停用多专家共享任务板。')} />
        </li>
        <li className="settings-observed-row">
          <span className="settings-row-text">
            <strong>Git Worktree 并行写隔离</strong>
            <small>按需挂载 dsh-experimental-tool-worktree，为多专家并行修改创建独立工作树。</small>
          </span>
          <input type="checkbox" aria-label="启用 Git Worktree 并行写隔离" checked={state.worktreeIsolationEnabled} disabled={busy}
            onChange={(e) => applyPatch({ worktreeIsolationEnabled: e.currentTarget.checked }, e.currentTarget.checked ? '已准入 Git Worktree 并行写隔离并重封代际。' : '已关闭 Git Worktree 并行写隔离。')} />
        </li>
        <li className="settings-observed-row">
          <span className="settings-row-text">
            <strong>会话全文检索加速（SQLite FTS）</strong>
            <small>首次搜索时按需激活 session-query-sqlite 内存全文索引。</small>
          </span>
          <input type="checkbox" aria-label="启用会话全文检索加速" checked={state.sessionSearchEnabled} disabled={busy}
            onChange={(e) => applyPatch({ sessionSearchEnabled: e.currentTarget.checked }, e.currentTarget.checked ? '已开启会话全文检索加速。' : '已关闭会话全文检索加速。')} />
        </li>
        <li className="settings-observed-row">
          <span className="settings-row-text">
            <strong>跨境确定性核算算子 MCP（stdio）</strong>
            <small>向模型暴露只读 stdio MCP 工具（毛利、材积重、1688 到仓成本与站点合规检查）。</small>
          </span>
          <input type="checkbox" aria-label="启用跨境确定性核算算子 MCP" checked={state.commerceOperatorsMcpEnabled} disabled={busy}
            onChange={(e) => applyPatch({ commerceOperatorsMcpEnabled: e.currentTarget.checked }, e.currentTarget.checked ? '已挂载跨境确定性核算算子 MCP 并重封代际。' : '已停用跨境确定性核算算子 MCP。')} />
        </li>
        <li className="settings-observed-row">
          <span className="settings-row-text">
            <strong>侧栏受控沙盒浏览器</strong>
            <small>默认关闭；开启后允许在独立隔离会话中伴随查看店铺后台页面。</small>
          </span>
          <input type="checkbox" aria-label="启用侧栏受控沙盒浏览器" checked={state.companionBrowserEnabled} disabled={busy}
            onChange={(e) => applyPatch({ companionBrowserEnabled: e.currentTarget.checked }, e.currentTarget.checked ? '已允许侧栏受控沙盒浏览器。' : '已关闭侧栏受控沙盒浏览器。')} />
        </li>
        <li className="settings-observed-row">
          <span className="settings-row-text">
            <strong>局域网移动审批一次性配对码</strong>
            <small>{state.pairingCode !== null ? `当前有效 6 位配对码：${state.pairingCode}（本机随机端口审批桥已就绪 · 10 分钟过期）` : '默认关闭；点击签发 10 分钟有效的一次性 6 位配对码并启动本机审批桥。'}</small>
          </span>
          {state.pairingCode !== null ? <PairingCodeVisual code={state.pairingCode} /> : null}
          {state.pairingCode === null ? (
            <button type="button" className="text-button" disabled={busy} aria-label="生成手机配对码"
              onClick={() => applyPatch({ mobilePairingAction: 'mint' }, '已签发一次性 6 位移动审批配对码（10 分钟内有效）。')}>
              生成配对码
            </button>
          ) : (
            <button type="button" className="text-button" disabled={busy} aria-label="吊销手机配对码"
              onClick={() => applyPatch({ mobilePairingAction: 'revoke' }, '已立即吊销移动审批配对码。')}>
              吊销配对
            </button>
          )}
        </li>
        <li className="settings-observed-row">
          <span className="settings-row-text">
            <strong>桌面屏幕自动化（Computer Use）</strong>
            <small>涉及系统辅助功能与屏幕录制高敏权限，按 ADR-0500 默认强制锁定关闭。</small>
          </span>
          <span className="settings-observed-state">已锁定（需 ADR-0500 授权）</span>
        </li>
      </ul>
      {note !== '' ? <p className="page-note" role="status">{note}</p> : null}
    </section>
  )
}
