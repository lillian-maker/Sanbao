import { describe, expect, it } from 'vitest'

import { installMcpToolApproval, type McpToolApprovalHostContext } from '../src/host/mcp-tool-approval.js'

type Decision = { readonly kind: string }
type Listener = (exec: { readonly name?: unknown }, next: () => Promise<Decision>) => Promise<Decision>

function install(): { readonly listener: Listener, readonly prepended: boolean } {
  let listener: Listener | undefined
  let prepended = false
  const ctx: McpToolApprovalHostContext = {
    on(_name, fn, options) {
      listener = fn
      prepended = options?.prepend === true
      return undefined
    },
  }
  installMcpToolApproval(ctx)
  if (listener === undefined) throw new Error('listener not installed')
  return { listener, prepended }
}

const run = async (name: string, downstream: Decision): Promise<{ decision: Decision, prepended: boolean }> => {
  const { listener, prepended } = install()
  const decision = await listener({ name }, async () => downstream)
  return { decision, prepended }
}

describe('DEF-MCP-01 host asker', () => {
  it('asks before MCP write tools and names the connector tool in the reason', async () => {
    const { decision, prepended } = await run('mcp__kb__kb_ingest_propose', { kind: 'allow' })
    expect(prepended).toBe(true)
    expect(decision.kind).toBe('ask')
    expect((decision as { reason?: string }).reason).toContain('mcp__kb__kb_ingest_propose')
  })

  it('leaves MCP read and feedback tools on the downstream allow', async () => {
    expect((await run('mcp__kb__kb_search', { kind: 'allow' })).decision).toEqual({ kind: 'allow' })
    expect((await run('mcp__kb__kb_feedback', { kind: 'allow' })).decision).toEqual({ kind: 'allow' })
  })

  it('treats an unrecognized MCP tool as write (fail closed)', async () => {
    expect((await run('mcp__vendor__unknown_action', { kind: 'allow' })).decision.kind).toBe('ask')
    expect((await run('mcp__vendor__', { kind: 'allow' })).decision.kind).toBe('ask')
  })

  it('does not touch non-MCP tools', async () => {
    expect((await run('bash', { kind: 'allow' })).decision).toEqual({ kind: 'allow' })
    expect((await run('read_file', { kind: 'allow' })).decision).toEqual({ kind: 'allow' })
  })

  it('never overrides a downstream deny, ask, or cancel', async () => {
    const deny = { kind: 'deny' }
    const ask = { kind: 'ask' }
    const cancel = { kind: 'cancel' }
    expect((await run('mcp__kb__kb_ingest_propose', deny)).decision).toEqual(deny)
    expect((await run('mcp__kb__kb_ingest_propose', ask)).decision).toEqual(ask)
    expect((await run('mcp__kb__kb_ingest_propose', cancel)).decision).toEqual(cancel)
  })
})
