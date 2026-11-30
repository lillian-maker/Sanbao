import { useEffect, useRef, useState, type ReactNode } from 'react'

import { readDesktopMcpServers, writeDesktopMcp, type DesktopMcpServer } from '../lifecycle-actions.js'
import { explainRefusal } from '../ui/reason-copy.js'
import { FormField } from '../ui/form-field.js'
import { Icon } from '../ui/icons.js'

/** T6 (dsh-mcp-client 挂载): the add-custom-MCP form (O08) — now a REAL save + management face.
 *
 *  保存 writes one `mcp-client` plugin row into the instance-local patch layer through
 *  `/.sage/extensions/mcp`; the row mounts at the next host launch (HMR is disabled in this
 *  composition, so nothing connects mid-session — the list says so verbatim). `mounted` is
 *  reported only when the live tool registry carries `mcp__<serverName>__*` rows — the same
 *  `schemas()` list the model is offered, so "registered" and "model-visible" are one fact.
 *  Tool calls themselves run the composition's standard per-call approval waterfall; this
 *  surface manufactures no separate MCP grant.
 *
 *  Transports: the mounted client supports `stdio` and `streamable-http` only — the SSE option
 *  stays visible from the observed form but save refuses it by name.
 */
export type McpTransport = 'stdio' | 'http' | 'sse'

/** The observed single mapping (sanbao-fixture → sanbao_fixture): dashes to underscores. The
 *  full normalization algorithm was NOT observed and is deliberately not invented here. */
export function serverNamePreview(name: string): string {
  return name.replaceAll('-', '_')
}

let rowId = 0
interface Row { readonly id: number; readonly name: string; readonly value: string }
const newRow = (): Row => ({ id: ++rowId, name: '', value: '' })

const JSON_EXAMPLE = `{
  "mcpServers": {
    "example": {
      "type": "streamable-http",
      "url": "https://example.com/mcp"
    }
  }
}`

export interface McpFormProps {
  /** Called only after the discard confirmation (or when nothing is unsaved). */
  readonly onClose: () => void
  readonly initialName?: string
}

function serverStateText(server: DesktopMcpServer): string {
  switch (server.state) {
    case 'mounted': return `已挂载 · ${String(server.tools.length)} 个工具对模型可见`
    case 'saved-no-tools': return '已挂载 · 命名空间下暂无工具（服务器可能未连接）'
    default: return '已保存 · 下次启动时挂载'
  }
}

export function McpForm({ onClose, initialName }: McpFormProps): ReactNode {
  const [tab, setTab] = useState<'form' | 'json'>('form')
  const [name, setName] = useState(initialName ?? '')
  const [transport, setTransport] = useState<McpTransport | ''>('')
  const [url, setUrl] = useState('')
  const [command, setCommand] = useState('')
  const [workdir, setWorkdir] = useState('')
  const [argumentRows, setArgumentRows] = useState<readonly Row[]>([])
  const [environmentRows, setEnvironmentRows] = useState<readonly Row[]>([])
  const [headerRows, setHeaderRows] = useState<readonly Row[]>([])
  const [json, setJson] = useState(JSON_EXAMPLE)
  const [notice, setNotice] = useState('')
  const [discardOpen, setDiscardOpen] = useState(false)
  const [servers, setServers] = useState<readonly DesktopMcpServer[] | null>(null)
  const [catalogNote, setCatalogNote] = useState('')
  const [pending, setPending] = useState<string | null>(null)
  const addArgumentRef = useRef<HTMLButtonElement>(null)
  const addEnvironmentRef = useRef<HTMLButtonElement>(null)
  const addHeaderRef = useRef<HTMLButtonElement>(null)
  const keepEditingRef = useRef<HTMLButtonElement>(null)

  const dirty = name !== '' || transport !== '' || url !== '' || command !== '' || workdir !== ''
    || argumentRows.length > 0 || environmentRows.length > 0 || headerRows.length > 0
    || json !== JSON_EXAMPLE

  const refreshServers = async (): Promise<void> => {
    const catalog = await readDesktopMcpServers()
    if (catalog.state === 'read') {
      setServers(catalog.servers)
      setCatalogNote(catalog.mountNote)
    } else {
      setServers(null)
      setCatalogNote(explainRefusal('工具连接服务暂时连不上', catalog.code))
    }
  }

  useEffect(() => {
    if (discardOpen) keepEditingRef.current?.focus()
  }, [discardOpen])

  useEffect(() => { void refreshServers() }, [])

  const requestClose = () => { if (dirty) setDiscardOpen(true); else onClose() }

  const save = async (): Promise<void> => {
    setNotice('')
    const serverName = serverNamePreview(name.trim())
    if (name.trim() === '' || serverName === '' || !/^[A-Za-z0-9_-]{1,32}$/.test(serverName)) {
      setNotice('请填写名称（1–32 位字母、数字、下划线或连字符）。')
      return
    }
    if (transport === '') {
      setNotice('请选择传输类型。')
      return
    }
    if (transport === 'sse') {
      setNotice('仅可使用本地命令（STDIO）或 HTTP 连接，SSE 暂不可保存。')
      return
    }
    const rows = (list: readonly Row[]): Record<string, string> | undefined => {
      const filled = list.filter((row) => row.name.trim() !== '')
      return filled.length === 0 ? undefined : Object.fromEntries(filled.map((row) => [row.name.trim(), row.value]))
    }
    const request = transport === 'stdio'
      ? (() => {
        const env = rows(environmentRows)
        return {
          action: 'save' as const,
          serverName,
          transport: 'stdio' as const,
          command: command.trim(),
          args: argumentRows.map((row) => row.value).filter((arg) => arg !== ''),
          ...(env === undefined ? {} : { env }),
          ...(workdir.trim() === '' ? {} : { cwd: workdir.trim() }),
        }
      })()
      : (() => {
        const headers = rows(headerRows)
        return {
          action: 'save' as const,
          serverName,
          transport: 'streamable-http' as const,
          url: url.trim(),
          ...(headers === undefined ? {} : { headers }),
        }
      })()
    setPending('save')
    const outcome = await writeDesktopMcp(request)
    setPending(null)
    if (outcome.kind === 'saved') {
      setNotice(`已保存 ${outcome.server.serverName}，重启应用后生效。`)
      await refreshServers()
      return
    }
    if (outcome.kind === 'refused') {
      setNotice(explainRefusal('保存没成功', outcome.code))
      return
    }
    if (outcome.kind === 'unavailable') {
      setNotice(explainRefusal('工具连接服务暂时连不上', outcome.code, '本次没有保存。'))
      return
    }
    setNotice('保存结果异常，请刷新列表后再试。')
  }

  const remove = async (server: DesktopMcpServer): Promise<void> => {
    setPending(server.id)
    setNotice('')
    const outcome = await writeDesktopMcp({ action: 'delete', id: server.id })
    setPending(null)
    if (outcome.kind === 'deleted') {
      setNotice(`已删除 ${server.serverName}，重启应用后生效。`)
      await refreshServers()
      return
    }
    if (outcome.kind === 'refused') {
      setNotice(explainRefusal('删除没成功', outcome.code))
      return
    }
    if (outcome.kind === 'unavailable') {
      setNotice(explainRefusal('工具连接服务暂时连不上', outcome.code))
      return
    }
    setNotice('删除结果异常，请刷新列表后再试。')
  }

  const previewJson = (): void => {
    try {
      const parsed = JSON.parse(json) as { mcpServers?: Record<string, unknown> }
      if (parsed && typeof parsed === 'object' && parsed.mcpServers && typeof parsed.mcpServers === 'object') {
        const keys = Object.keys(parsed.mcpServers).filter((k) => k.trim() !== '')
        if (keys.length > 0) {
          const firstKey = keys[0]!
          const firstCfg = parsed.mcpServers[firstKey]
          if (firstCfg && typeof firstCfg === 'object') {
            const cfg = firstCfg as Record<string, unknown>
            setName(firstKey)
            if (typeof cfg.url === 'string' && cfg.url.trim() !== '') {
              setTransport('http')
              setUrl(cfg.url.trim())
            } else if (typeof cfg.command === 'string' && cfg.command.trim() !== '') {
              setTransport('stdio')
              setCommand(cfg.command.trim())
              if (Array.isArray(cfg.args)) {
                setArgumentRows(cfg.args.filter((a): a is string => typeof a === 'string').map((v) => ({ id: ++rowId, name: '', value: v })))
              }
            }
          }
          setNotice(`已识别 ${String(keys.length)} 个 MCP 候选：${keys.join('、')}；请切回表单逐项确认后保存。`)
          return
        }
      }
      setNotice('JSON 中没有可识别的 mcpServers 项。')
    } catch {
      setNotice('JSON 语法解析失败；本次修改不会保存或导入。')
    }
  }
  const rowList = (
    rows: readonly Row[], set: (next: readonly Row[]) => void, prefix: string, removePrefix: string,
    namePlaceholder: string, valuePlaceholder: string, addRef: React.RefObject<HTMLButtonElement | null>,
  ): ReactNode => <div className="mcp-rows">
    {rows.map((row, index) => <div className="mcp-row" key={row.id}>
      <input
        aria-label={`${prefix} ${String(index + 1)} 名称`}
        placeholder={namePlaceholder}
        value={row.name}
        onChange={(event) => set(rows.map((item) => item.id === row.id ? { ...item, name: event.target.value } : item))}
      />
      <input
        aria-label={`${prefix} ${String(index + 1)} 值`}
        placeholder={valuePlaceholder}
        value={row.value}
        onChange={(event) => set(rows.map((item) => item.id === row.id ? { ...item, value: event.target.value } : item))}
      />
      <button type="button" className="text-button" aria-label={`${removePrefix} ${String(index + 1)}`}
        onClick={() => set(rows.filter((item) => item.id !== row.id))}>移除</button>
    </div>)}
  </div>

  return <div className="mcp-form" role="region" aria-label="添加自定义 MCP">
    <header className="mcp-form-header">
      <div className="mcp-tabs" role="tablist" aria-label="配置方式">
        <button type="button" role="tab" aria-label="表单" aria-selected={tab === 'form'} className={tab === 'form' ? 'active' : ''}
          onClick={() => setTab('form')}>表单</button>
        <button type="button" role="tab" aria-label="JSON" aria-selected={tab === 'json'} className={tab === 'json' ? 'active' : ''}
          onClick={() => setTab('json')}>JSON</button>
      </div>
      <button type="button" className="icon-button" aria-label="关闭" onClick={requestClose}><Icon name="close" size={16} /></button>
    </header>
    <section className="mcp-servers" aria-label="已保存的 MCP 服务器">
      <p className="mcp-hint">{catalogNote === '' ? '正在读取已保存的 MCP 服务器…' : catalogNote}</p>
      {servers === null
        ? null
        : servers.length === 0
          ? <p className="page-note">还没有保存过 MCP 服务器。</p>
          : <ul className="extensions-list" aria-label="MCP 服务器列表">
            {servers.map((server) => <li key={server.id} className="extensions-row" data-server-id={server.id} data-state={server.state}>
              <span className="extensions-row-name">{server.serverName}</span>
              <span className="extensions-row-origin">{server.transport}</span>
              <small className="control-item-badge">{serverStateText(server)}</small>
              {server.tools.length > 0
                ? <small title={server.tools.join(' | ')}>工具：{server.tools.join(', ')}</small>
                : null}
              <button type="button" className="text-button" aria-label={`删除 MCP 服务器 ${server.serverName}`}
                disabled={pending !== null} onClick={() => void remove(server)}>删除</button>
            </li>)}
          </ul>}
    </section>
    {tab === 'form'
      ? <div className="mcp-form-body">
        <FormField label="名称" variant="mcp">
          <input aria-label="名称" placeholder="例如 github-search" value={name}
            onChange={(event) => setName(event.target.value)} />
        </FormField>
        {name !== '' ? <p className="mcp-name-preview">工具标识：{serverNamePreview(name)}</p> : null}
        <FormField label="连接方式" variant="mcp">
          <select aria-label="传输类型" value={transport}
            onChange={(event) => setTransport(event.target.value as McpTransport | '')}>
            <option value="" disabled>选择连接方式</option>
            <option value="stdio">本地命令（STDIO）</option>
            <option value="http">HTTP 地址</option>
            <option value="sse">SSE（暂不保存）</option>
          </select>
        </FormField>
        {transport === 'http' || transport === 'sse'
          ? <>
            <FormField label="服务地址" variant="mcp">
              <input aria-label="服务地址" placeholder="https://example.com/mcp" value={url}
                onChange={(event) => setUrl(event.target.value)} />
            </FormField>
            <p className="mcp-hint">请填 HTTPS 或 HTTP 地址，不要把密钥直接拼在网址里。</p>
            {transport === 'http'
              ? <div className="mcp-rows-section">
                {rowList(headerRows, setHeaderRows, 'Header', '移除 Header', 'Header 名称', 'Header 值', addHeaderRef)}
                <button type="button" className="text-button" aria-label="添加 Header" ref={addHeaderRef}
                  onClick={() => { setHeaderRows([...headerRows, newRow()]); addHeaderRef.current?.focus() }}>添加 Header</button>
              </div>
              : null}
          </>
          : null}
        {transport === 'stdio'
          ? <>
            <FormField label="命令" variant="mcp">
              <input aria-label="命令" placeholder="例如 npx 或 python" value={command}
                onChange={(event) => setCommand(event.target.value)} />
            </FormField>
            <div className="mcp-rows-section">
              {argumentRows.map((row, index) => <div className="mcp-row" key={row.id}>
                <input aria-label={`参数 ${String(index + 1)}`} placeholder="输入一个参数" value={row.value}
                  onChange={(event) => setArgumentRows(argumentRows.map((item) => item.id === row.id ? { ...item, value: event.target.value } : item))} />
                <button type="button" className="text-button" aria-label={`移除参数 ${String(index + 1)}`}
                  onClick={() => setArgumentRows(argumentRows.filter((item) => item.id !== row.id))}>移除</button>
              </div>)}
              <button type="button" className="text-button" aria-label="添加参数" ref={addArgumentRef}
                onClick={() => { setArgumentRows([...argumentRows, newRow()]); addArgumentRef.current?.focus() }}>添加参数</button>
            </div>
            <FormField label="工作目录" variant="mcp">
              <input aria-label="工作目录" placeholder="/absolute/path" value={workdir}
                onChange={(event) => setWorkdir(event.target.value)} />
            </FormField>
            <p className="mcp-hint">只接受绝对路径。</p>
            <div className="mcp-rows-section">
              {rowList(environmentRows, setEnvironmentRows, '环境变量', '移除环境变量', '变量名', '变量值', addEnvironmentRef)}
              <button type="button" className="text-button" aria-label="添加变量" ref={addEnvironmentRef}
                onClick={() => { setEnvironmentRows([...environmentRows, newRow()]); addEnvironmentRef.current?.focus() }}>添加变量</button>
            </div>
          </>
          : null}
      </div>
      : <div className="mcp-form-body">
        <textarea aria-label="MCP JSON" rows={10} value={json} onChange={(event) => setJson(event.target.value)} />
        <p className="mcp-hint">示例：标准 MCP JSON。预览导入只读取结构，不解析实际配置。</p>
      </div>}
    {notice !== '' ? <p className="mcp-notice" role="status">{notice}</p> : null}
    <footer className="mcp-form-footer">
      <button type="button" className="text-button" aria-label="取消" onClick={requestClose}>取消</button>
      {tab === 'form'
        ? <button type="button" className="text-button" aria-label="保存 MCP 服务器" disabled={pending !== null}
          onClick={() => void save()}>{pending === 'save' ? '保存中…' : '保存'}</button>
        : <button type="button" className="text-button" aria-label="预览导入草稿" onClick={previewJson}>识别候选</button>}
    </footer>
    {discardOpen
      ? <div className="mcp-discard" role="alertdialog" aria-label="放弃未保存的修改？">
        <p>放弃未保存的修改？</p>
        <p className="mcp-hint">关闭后，本次表单或 JSON 修改不会保留。</p>
        <div className="mcp-discard-actions">
          <button type="button" className="text-button" aria-label="继续编辑" ref={keepEditingRef}
            onClick={() => setDiscardOpen(false)}>继续编辑</button>
          <button type="button" className="text-button mcp-discard-confirm" aria-label="放弃修改"
            onClick={onClose}>放弃修改</button>
        </div>
      </div>
      : null}
  </div>
}
