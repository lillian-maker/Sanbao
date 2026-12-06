import { classifyMcpToolClass } from '../base/mcp-tool-classifier.js'

/** DEF-MCP-01: MCP write tools need a per-call user decision. The base's `tools/pre-execute`
 *  waterfall is the only ask seam that covers every registered tool, and MCP tools register in
 *  the same `ctx.tools` registry. This module adds the asker Sage never had; the answerer is the
 *  existing approval relay. It runs first and delegates with `next()` so a downstream deny/ask/
 *  cancel still wins — only a downstream allow is upgraded to ask for an MCP write. */
type Decision = { readonly kind: string }

export interface McpToolApprovalHostContext {
  on(
    name: 'tools/pre-execute',
    listener: (exec: { readonly name?: unknown }, next: () => Promise<Decision>) => Promise<Decision>,
    options?: { readonly prepend?: boolean },
  ): unknown
}

export function installMcpToolApproval(ctx: McpToolApprovalHostContext): void {
  ctx.on('tools/pre-execute', async (exec, next) => {
    const decision = await next()
    if (decision.kind !== 'allow') return decision
    const name = typeof exec.name === 'string' ? exec.name : ''
    if (!name.startsWith('mcp__') || classifyMcpToolClass(name) !== 'write') return decision
    const reason = `外部连接器写操作需要确认：${name}`
    return {
      kind: 'ask',
      reason,
      displayReason: { en: `External connector write requires approval: ${name}`, zh: reason },
    }
  }, { prepend: true })
}
