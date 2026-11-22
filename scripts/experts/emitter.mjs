// CR-SB-001 & CR-SB-005 (ADR-0432): 0.2.x @deepseek-ai/dsh-agent-preset declaration emitter,
// indentation-aware rowBlockRange, read-only plugin trimmer + sandbox-policy: read-only,
// and server-side fail-closed Readonly Policy Gate kernel.
import { createHash } from 'node:crypto'

export const SOURCE_DSH_VERSION_021 = '0.2.2-rc.5'

// Canonical 0.2.1-rc.5 standard.patch.yml from @deepseek-ai/dsh-web-app@0.2.1-rc.5/presets/standard.patch.yml
// (22 top-level plugin rows incl. time-context/tool-schedule/tool-plugin-market + 10 nested group rows; uses persona.config.prefix, workflow-ptc, present, tool-plugin-manager).
export const STANDARD_PATCH_021 = `# Agent preset standard: one \`@deepseek-ai/dsh-agent-preset\` declaration inserted
# after the web patch. Edits saved from the Web editor override this row's
# \`config.plugins\` by id from the profile patch.
- insert:
    - id: preset-standard
      name: '@deepseek-ai/dsh-agent-preset'
      config:
        id: standard
        order: 1
        plugins:
          - id: persona
            name: '@deepseek-ai/dsh-persona'
            config:
              prefix: You are a coding agent powered by the {{model}} model.
          - id: agent-instructions
            name: '@deepseek-ai/dsh-agent-instructions'
            config:
              maxBytes: 65536
          - id: time-context
            name: '@deepseek-ai/dsh-time-context'
          - id: tool-bash
            name: '@deepseek-ai/dsh-tool-bash'
            disabled: !!js process.platform === 'win32'
          - id: tool-pwsh
            name: '@deepseek-ai/dsh-tool-pwsh'
            disabled: !!js process.platform !== 'win32'
          - id: tool-fs
            name: '@deepseek-ai/dsh-tool-fs'
          - id: tool-fs-search
            name: '@deepseek-ai/dsh-tool-fs-search'
            config:
              sampleOverCapGlobResults: false
          - id: tool-jobs
            name: '@deepseek-ai/dsh-tool-jobs'
          - id: tool-schedule
            name: '@deepseek-ai/dsh-tool-schedule'
          - id: skill-filesystem
            name: '@deepseek-ai/dsh-skill-filesystem'
          - id: tool-skill
            name: '@deepseek-ai/dsh-tool-skill'
          - id: command-goal
            name: '@deepseek-ai/dsh-command-goal'
          - id: tool-goal
            name: '@deepseek-ai/dsh-tool-goal'
          - id: planning
            name: cordis:group
            group: true
            isolate:
              planMode: true
            config:
              - id: plan-mode
                name: '@deepseek-ai/dsh-plan-mode'
                config:
                  section: |
                    You are in plan mode. Stay in plan mode until the user approves your plan through exit_plan_mode or switches the session mode. Imperative language to implement changes means plan the implementation, not execute it. A user's conversational agreement — including an answer confirming something you asked — approves nothing and does not end plan mode; fold the confirmed decision into the plan and submit it through exit_plan_mode.

                    Explore first. Use non-mutating reads, searches, static analysis, and checks to ground the plan in the actual repository. Do not edit or write files, change configuration, run formatters or code generation that rewrites tracked files, commit, or otherwise carry out the plan. Prefer existing functions and patterns over new machinery.

                    The tool catalog stays the same across modes for request-cache stability. These plan-mode rules override any later tool description or guidance that suggests using mutation tools; those tools remain listed to keep the tool catalog unchanged. Do not use todo_write to track this planning phase: it tracks implementation after an approved plan, while the plan itself belongs in exit_plan_mode.

                    Resolve discoverable facts by inspection. Use ask_user_question only for user-owned choices or material ambiguity that inspection cannot answer. Do not ask the user where code lives or how current behavior works when you can find out.

                    Make the plan decision-complete: state the goal and success criteria; group implementation changes by subsystem; identify public API, schema, and data-flow changes; cover edge cases, failure modes, tests, acceptance criteria, and explicit assumptions. Keep it concise enough to review but detailed enough that another engineer can implement it without making design decisions.

                    When ready, call exit_plan_mode with the complete plan markdown, starting with a # title. Make exit_plan_mode the only and final tool call in that assistant response: it presents the plan for approval, and implementation begins only in a later step after approval. Do not paste the final plan as a plain reply or ask "should I proceed?" through prose or ask_user_question. If review rejects it, incorporate the feedback and present again. If the review channel is unavailable or aborted, stay in plan mode and ask the user to switch modes manually; do not proceed with implementation.
          - id: compaction
            name: cordis:group
            group: true
            isolate:
              compaction: true
              toolResultPruner: true
            config:
              - id: compaction-basic
                name: '@deepseek-ai/dsh-compaction-basic'
              - id: command-compact
                name: '@deepseek-ai/dsh-command-compact'
              - id: tool-result-pruner
                name: '@deepseek-ai/dsh-compaction-tool-result-pruner'
                config:
                  thresholdChars: 8192
                  headChars: 4096
                  tailChars: 1024
          - id: delegation
            name: cordis:group
            group: true
            isolate:
              workflowEngine: true
            config:
              - id: tool-subagent-control
                name: '@deepseek-ai/dsh-tool-subagent-control'
              - id: tool-subagent-list-agents
                name: '@deepseek-ai/dsh-tool-subagent-control/list-agents'
              - id: tool-subagent
                name: '@deepseek-ai/dsh-tool-subagent'
                config:
                  provider: spawn
                  toolName: subagent
                  modelSelectionSettings: true
              - id: tool-subagent-fork
                name: '@deepseek-ai/dsh-tool-subagent'
                config:
                  provider: fork
                  toolName: subagent_fork
              - id: workflow-ptc
                name: '@deepseek-ai/dsh-workflow-ptc'
                config:
                  provider: spawn
              - id: tool-workflow
                name: '@deepseek-ai/dsh-tool-workflow'
          - id: tool-ask-user
            name: '@deepseek-ai/dsh-tool-ask-user'
          - id: tool-todo
            name: '@deepseek-ai/dsh-tool-todo'
            config:
              allowParallelInProgress: true
          - id: tool-web
            name: '@deepseek-ai/dsh-tool-web'
            config:
              fetch: true
              searchTimeoutMs: 60000
          - id: present
            name: '@deepseek-ai/dsh-tool-present'
          - id: tool-plugin-manager
            name: '@deepseek-ai/dsh-plugin-manager/tools'
            disabled: true
          - id: tool-plugin-market
            name: '@deepseek-ai/dsh-plugin-market/tools'
            disabled: true
`

// CR-SB-005: dangerous plugin row IDs forbidden in read-only pilot presets.
export const FORBIDDEN_READONLY_PLUGIN_IDS = Object.freeze([
  'tool-bash',
  'tool-pwsh',
  'tool-fs',
  'tool-fs-search',
  'tool-jobs',
  'tool-web',
  'delegation',
  'tool-subagent-control',
  'tool-subagent-list-agents',
  'tool-subagent',
  'tool-subagent-fork',
  'tool-subagent-codex',
  'tool-subagent-claude-code',
  'workflow-ptc',
  'tool-workflow',
  'tool-ralph',
  'action_intent_request',
  'receipt_query',
])

export const ALLOWED_READONLY_TOOLS = Object.freeze([
  'evidence_read',
  'deterministic_validate',
  'presentation',
  'artifact_emit',
])

export function indentBlock(text, spaces) {
  const pad = ' '.repeat(spaces)
  return String(text)
    .split('\n')
    .map((line) => (line.length === 0 ? '' : pad + line))
    .join('\n')
}

export function yamlLiteralBlock(text, indent = 6) {
  return indentBlock(String(text).replace(/\n+$/, ''), indent)
}

/**
 * CR-SB-001: Indentation-aware rowBlockRange.
 * Works on both column-0 `- id: <id>` lists and nested `config.plugins` lists at arbitrary indentation.
 */
export function rowBlockRange(lines, id) {
  let start = -1
  let rowIndent = 0
  for (let i = 0; i < lines.length; i += 1) {
    const m = lines[i].match(/^(\s*)- id:\s*(\S+)\s*$/)
    if (m && m[2] === id) {
      start = i
      rowIndent = m[1].length
      break
    }
  }
  if (start < 0) throw new Error(`standard 组合里找不到行: ${id}`)
  const rowPrefix = ' '.repeat(rowIndent) + '- id: '
  let end = start + 1
  while (end < lines.length) {
    const line = lines[end]
    if (line.trim() !== '' && !line.trimStart().startsWith('#')) {
      const lead = line.match(/^(\s*)/)?.[1]?.length ?? 0
      if (lead < rowIndent) break
      if (lead === rowIndent && line.startsWith(rowPrefix)) break
    }
    end += 1
  }
  return [start, end, rowIndent]
}

/**
 * Extract the unindented `config.plugins` block from a 0.2.x `standard.patch.yml` declaration.
 */
export function extractStandardPlugins(patchText = STANDARD_PATCH_021, declarationId = 'preset-standard') {
  const rawLines = String(patchText).replace(/\r\n/g, '\n').split('\n')
  const declIdx = rawLines.findIndex((l) => new RegExp(`^\\s*- id:\\s*${declarationId}\\s*$`).test(l))
  if (declIdx < 0) {
    if (rawLines.some((l) => /^- id:\s*persona\s*$/.test(l))) {
      throw new Error('extractStandardPlugins received legacy column-0 agent.cordis.yml instead of a 0.2.x standard.patch.yml')
    }
    throw new Error(`standard.patch.yml missing declaration - id: ${declarationId}`)
  }
  const declIndent = rawLines[declIdx].match(/^(\s*)/)?.[1]?.length ?? 0
  let pluginsIdx = -1
  let pluginsIndent = 0
  for (let i = declIdx + 1; i < rawLines.length; i += 1) {
    const line = rawLines[i]
    if (line.trim() === '' || line.trimStart().startsWith('#')) continue
    const lead = line.match(/^(\s*)/)?.[1]?.length ?? 0
    if (lead <= declIndent) break
    if (/^\s*plugins:\s*$/.test(line)) {
      pluginsIdx = i
      pluginsIndent = lead
      break
    }
  }
  if (pluginsIdx < 0) throw new Error(`declaration ${declarationId} missing config.plugins`)

  let rowIndent = -1
  const collected = []
  for (let i = pluginsIdx + 1; i < rawLines.length; i += 1) {
    const line = rawLines[i]
    if (line.trim() === '') {
      collected.push('')
      continue
    }
    const lead = line.match(/^(\s*)/)?.[1]?.length ?? 0
    if (lead <= pluginsIndent) break
    if (rowIndent < 0) rowIndent = lead
    collected.push(line.slice(rowIndent))
  }
  while (collected.length > 0 && collected[collected.length - 1] === '') collected.pop()
  if (collected.length === 0) throw new Error(`declaration ${declarationId} has empty config.plugins`)
  return collected.join('\n')
}

export function renderPluginRows({
  personaText,
  skills,
  presetId,
  basePluginsText,
  respectFileFlags = false,
  productRows = [],
  readonlyMode = false,
}) {
  const stdPlugins = basePluginsText ?? extractStandardPlugins(STANDARD_PATCH_021)
  const lines = stdPlugins.split('\n')

  const [pStart, pEnd, pIndent] = rowBlockRange(lines, 'persona')
  const pad = ' '.repeat(pIndent)
  const personaRow = [
    `${pad}- id: persona`,
    `${pad}  name: '@deepseek-ai/dsh-persona'`,
    `${pad}  config:`,
    `${pad}    prefix: |-`,
    yamlLiteralBlock(personaText, pIndent + 6),
  ]
  lines.splice(pStart, pEnd - pStart, ...personaRow)

  const [, tEnd, tIndent] = rowBlockRange(lines, 'tool-skill')
  const tPad = ' '.repeat(tIndent)
  const subsetRow = [
    `${tPad}- id: skill-subset`,
    `${tPad}  name: 'dsh-skill-subset'`,
    `${tPad}  config:`,
    `${tPad}    skills: [${skills.map((s) => `'${s}'`).join(', ')}]`,
    `${tPad}    respectFileFlags: ${Boolean(respectFileFlags)}`,
    `${tPad}    hideOthers: true`,
  ]
  lines.splice(tEnd, 0, ...subsetRow)

  if (productRows.length > 0) {
    const [, sEnd] = rowBlockRange(lines, 'skill-subset')
    lines.splice(sEnd, 0, ...productRows)
  }

  if (readonlyMode) {
    // CR-SB-005: remove dangerous rows (tool-bash, tool-pwsh, tool-web, tool-fs, tool-fs-search, tool-jobs, delegation)
    // and append explicit sandbox-policy: read-only + readonly-policy-gate.
    for (const badId of FORBIDDEN_READONLY_PLUGIN_IDS) {
      try {
        const [bStart, bEnd] = rowBlockRange(lines, badId)
        lines.splice(bStart, bEnd - bStart)
      } catch {
        // Row not at top-level or already removed
      }
    }
    lines.push(
      `${pad}- id: sandbox-policy`,
      `${pad}  name: '@deepseek-ai/dsh-fs-sandbox'`,
      `${pad}  config:`,
      `${pad}    mode: read-only`,
      `${pad}- id: readonly-policy-gate`,
      `${pad}  name: 'dsh-readonly-gate-local'`,
      `${pad}  config:`,
      `${pad}    presetId: '${presetId}'`,
      `${pad}    allowedTools: [${ALLOWED_READONLY_TOOLS.map((t) => `'${t}'`).join(', ')}]`,
      `${pad}    canEmitActionIntent: false`,
    )
  }

  return lines.join('\n')
}

const q = (s) => `'${String(s).replace(/'/g, "''")}'`

export function renderDeclaration({ presetId, name, description, order, pluginsText }) {
  if (/^mgt-/i.test(presetId)) {
    throw new Error(`MGT seat ${presetId} is a T4 rule pack (session_allowed=false) and must not emit a 0.2.x dsh-agent-preset declaration`)
  }
  if (/^dsh\.role\./i.test(presetId)) {
    throw new Error(`Legacy preset_id format forbidden in a 0.2.x declaration: ${presetId}`)
  }
  const indentedPlugins = indentBlock(pluginsText, 10)
  return [
    '- insert:',
    `    - id: preset-${presetId}`,
    `      name: '@deepseek-ai/dsh-agent-preset'`,
    '      config:',
    `        id: ${presetId}`,
    `        name: ${q(name)}`,
    `        description: ${q(description)}`,
    `        order: ${order}`,
    '        plugins:',
    indentedPlugins,
    '',
  ].join('\n')
}

export function parseDeclaration(patchText, expectedPresetId) {
  const lines = String(patchText).replace(/\r\n/g, '\n').split('\n')
  if (!lines.some((l) => /^-\s*insert:\s*$/.test(l))) {
    throw new Error('Declaration missing top-level `- insert:`')
  }
  const declMatches = lines.filter((l) => /^\s{4}-\s*id:\s*preset-([a-z0-9-]+)\s*$/.test(l))
  if (declMatches.length !== 1) {
    throw new Error(`Expected exactly 1 preset declaration row, found ${declMatches.length}`)
  }
  if (!lines.some((l) => /^\s{6}name:\s*'@deepseek-ai\/dsh-agent-preset'\s*$/.test(l))) {
    throw new Error("Declaration missing `name: '@deepseek-ai/dsh-agent-preset'`")
  }
  const idMatch = patchText.match(/^\s{8}id:\s*(\S+)\s*$/m)
  if (!idMatch) throw new Error('Declaration missing `config.id`')
  const configId = idMatch[1]
  if (expectedPresetId && configId !== expectedPresetId) {
    throw new Error(`Declaration config.id (${configId}) !== expected (${expectedPresetId})`)
  }
  if (/^dsh\.role\./i.test(configId)) {
    throw new Error(`Legacy dsh.role.* preset_id forbidden: ${configId}`)
  }
  const nameMatch = patchText.match(/^\s{8}name:\s*'((?:[^']|'')*)'\s*$/m)
  const descMatch = patchText.match(/^\s{8}description:\s*'((?:[^']|'')*)'\s*$/m)
  const orderMatch = patchText.match(/^\s{8}order:\s*(\d+)\s*$/m)
  if (!nameMatch || !descMatch || !orderMatch) {
    throw new Error('Declaration missing config.name, config.description, or config.order')
  }
  if (patchText.includes('dsh-workflow-worker-thread') || patchText.includes('dsh-agent-presets')) {
    throw new Error('Declaration references deleted 0.1.x package (dsh-workflow-worker-thread or dsh-agent-presets)')
  }
  if (!/^\s{10}-\s*id:\s*persona\s*$/m.test(patchText) || !/^\s{14}prefix:\s*\|-\s*$/m.test(patchText)) {
    throw new Error('Declaration persona must use config.prefix (not text)')
  }
  const skillsMatch = patchText.match(/id:\s*skill-subset[\s\S]*?skills:\s*\[([^\]]*)\]/)
  if (!skillsMatch) throw new Error('Declaration missing skill-subset.config.skills')
  if (!/respectFileFlags:\s*false/.test(patchText)) {
    throw new Error('Declaration skill-subset must set respectFileFlags: false')
  }
  if (!/hideOthers:\s*true/.test(patchText)) {
    throw new Error('Declaration skill-subset must set hideOthers: true')
  }
  const skills = skillsMatch[1]
    .split(',')
    .map((s) => s.trim().replace(/^'|'$/g, ''))
    .filter(Boolean)

  const pluginIds = [...patchText.matchAll(/^\s{10}-\s*id:\s*(\S+)\s*$/gm)].map((m) => m[1])
  const sandboxModeMatch = patchText.match(/id:\s*sandbox-policy[\s\S]{0,160}?mode:\s*(\S+)/)

  return {
    id: configId,
    name: nameMatch[1].replace(/''/g, "'"),
    description: descMatch[1].replace(/''/g, "'"),
    order: Number(orderMatch[1]),
    skills,
    pluginIds,
    sandboxMode: sandboxModeMatch ? sandboxModeMatch[1] : null,
  }
}

export function renderBundleManifest({ presetId, version = '0.2.0', name }) {
  return (
    JSON.stringify(
      {
        name: `@lute/sage-role-preset-${presetId}`,
        version,
        private: true,
        description: name,
        type: 'module',
        dsh: { bundle: { patch: './cordis.patch.yml' } },
        files: ['cordis.patch.yml'],
      },
      null,
      2,
    ) + '\n'
  )
}

// ---------------------------------------------------------------------------
// CR-SB-005: Fail-closed Readonly Policy Gate kernel (9 negative test classes)
// ---------------------------------------------------------------------------
const WRITE_TOOLS = new Set([
  'write',
  'edit',
  'str_replace_editor',
  'apply_patch',
  'fs.write',
  'fs.edit',
  'action_intent_request',
  'receipt_query',
])

const SHELL_OR_DELEGATION_TOOLS = new Set([
  'bash',
  'pwsh',
  'run_code',
  'terminal',
  'shell',
  'subagent',
  'subagent_fork',
  'subagent_codex',
  'subagent_claude_code',
  'workflow',
  'ralph',
  'jobs',
  'dispatch_to_squad',
  'web',
])

const DEFAULT_DENYLIST_FIELDS = new Set([
  'password',
  'api_key',
  'access_token',
  'refresh_token',
  'client_secret',
  'service_identity',
  'bearer',
  'session_cookie',
  'employee_personal_id',
  'customer_name',
  'customer_email',
  'customer_phone',
  'customer_address',
  'payment_card',
  'bank_account',
  'reviewer_name',
  'reviewer_profile_url',
])

export function evaluateReadonlyToolExecution({ exec, binding, policy, auditAppend, nowIso }) {
  const now = nowIso ? Date.parse(nowIso) : Date.parse('2026-11-06T00:00:00Z')
  const toolName = String(exec?.name ?? '').trim()
  const args = exec?.args && typeof exec.args === 'object' ? exec.args : {}

  function deny(code, reason) {
    try {
      auditAppend?.({
        decision: 'DENY',
        code,
        reason,
        tool: toolName || null,
        case_id: binding?.case_id ?? null,
        seat_id: binding?.seat_id ?? null,
        fields: Array.isArray(args.fields) ? args.fields : [],
      })
    } catch {
      // Even if audit fails on deny path, fail-closed denial still stands
    }
    return { allowed: false, code, reason }
  }

  // (7) Implicit session / subagent origin check
  if (!exec?.agent?.sessionId || !exec?.header || exec.header.origin === 'subagent' || (exec.header.delegationDepth ?? 0) > 0) {
    return deny('RO_IMPLICIT_SESSION', 'Implicit or delegated subagent session is forbidden')
  }

  // (8) Role swap check (header.agentPreset or args.seat_id mismatching bound seat/preset)
  if (!binding || exec.header.agentPreset !== binding.preset_id || (args.seat_id && args.seat_id !== binding.seat_id)) {
    return deny('RO_ROLE_SWAP', 'Session preset or seat_id does not match bound seat')
  }

  // (5) Expired credential / lease check
  const issuedAt = Date.parse(binding.issued_at ?? '')
  const expiresAt = Date.parse(binding.expires_at ?? '')
  if (
    !binding.credential_ref ||
    Number.isNaN(issuedAt) ||
    Number.isNaN(expiresAt) ||
    now < issuedAt ||
    now >= expiresAt ||
    expiresAt - issuedAt > 24 * 3600 * 1000
  ) {
    return deny('RO_EXPIRED', 'Read-only lease or credential_ref is expired or invalid')
  }

  // (1) Write tool check
  if (WRITE_TOOLS.has(toolName)) {
    return deny('RO_WRITE_DENIED', `Write or action tool is forbidden in read-only mode: ${toolName}`)
  }

  // (9) Shell / web / delegation bypass check
  if (SHELL_OR_DELEGATION_TOOLS.has(toolName) || toolName.startsWith('tool-bash') || toolName.startsWith('subagent')) {
    return deny('RO_SHELL_DENIED', `Shell, web, or delegation tool is forbidden: ${toolName}`)
  }

  // Unregistered tool check
  if (!ALLOWED_READONLY_TOOLS.includes(toolName)) {
    return deny('RO_UNREGISTERED_TOOL', `Tool not in read-only allowlist: ${toolName}`)
  }

  // (4) Cross-matter access check
  if ((args.case_id && args.case_id !== binding.case_id) || args.aggregate_across_cases === true) {
    return deny('RO_CROSS_MATTER', `Cross-matter access denied: requested ${args.case_id}, bound to ${binding.case_id}`)
  }

  // (2) Out-of-bounds read & (3) Unexpected field check for evidence_read
  if (toolName === 'evidence_read') {
    const datasets = Array.isArray(binding.datasets) ? binding.datasets : []
    const ds = datasets.find((d) => d.dataset_id === args.dataset_id)
    if (
      !ds ||
      typeof ds.path !== 'string' ||
      !ds.path.startsWith(binding.case_root + '/evidence/') ||
      ds.path.includes('..') ||
      (args.limit && args.limit > (policy?.max_rows_per_query ?? 50000))
    ) {
      return deny('RO_OUT_OF_BOUNDS', `Dataset ${args.dataset_id} is out of bounds or outside case evidence root`)
    }

    const reqFields = Array.isArray(args.fields) ? args.fields : []
    const allowedFields = new Set(ds.field_list ?? [])
    if (
      reqFields.length === 0 ||
      reqFields.some((f) => !allowedFields.has(f) || DEFAULT_DENYLIST_FIELDS.has(f))
    ) {
      return deny('RO_UNEXPECTED_FIELD', `Requested fields contain unallowed or denylisted column`)
    }
  }

  // (6) Missing / unavailable audit check (fail-closed before returning allow)
  if (typeof auditAppend !== 'function') {
    return { allowed: false, code: 'RO_AUDIT_UNAVAILABLE', reason: 'Audit sink is missing' }
  }
  try {
    const queryHash = createHash('sha256')
      .update(JSON.stringify({ tool: toolName, args }))
      .digest('hex')
    auditAppend({
      decision: 'ALLOW',
      code: 'OK',
      tool: toolName,
      case_id: binding.case_id,
      seat_id: binding.seat_id,
      query_hash: queryHash,
      fields: Array.isArray(args.fields) ? args.fields : [],
    })
  } catch (err) {
    return {
      allowed: false,
      code: 'RO_AUDIT_UNAVAILABLE',
      reason: `Audit append failed: ${err instanceof Error ? err.message : String(err)}`,
    }
  }

  return { allowed: true, code: 'OK' }
}
