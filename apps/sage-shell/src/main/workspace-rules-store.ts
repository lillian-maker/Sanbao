/**
 * Workspace rules store (Figma 帧 17 — 工作区页「规则」标签).
 *
 * One Sage-owned JSON file under the data root:
 *
 *   $SAGE_ROOT/workspace-rules/rules.json   (0600, entries envelope)
 *
 * A rule is a workspace-scoped convention document the user declares — the Figma
 * frame's examples (「竞品数据只用近 90 天」「回复按工作区规则使用德语」) are
 * declarative conventions, not executable policy. Rules key on the adopted
 * workspace's `workspaceRef`; they never touch workspace files (Sage main has no
 * workspace write verb — see edit-drafts.ts).
 *
 * Versions are append-only: every save and every rollback appends a snapshot, so
 * history can never be rewritten. `versions` keeps the newest MAX_RULE_VERSIONS
 * entries; older snapshots are dropped, which the UI states rather than hides.
 * An absent file is an honest empty read; a malformed file is `unavailable`.
 */
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import type { WorkspaceRuleRecord, WorkspaceRuleVersion, WorkspaceRuleWriteRequest, WorkspaceRuleWriteOutcome } from '../appservice/contracts.js'

export type { WorkspaceRuleRecord, WorkspaceRuleVersion, WorkspaceRuleWriteOutcome } from '../appservice/contracts.js'

export const WORKSPACE_RULES_SCHEMA = 'sage.workspace-rules.v1'
export const MAX_WORKSPACE_RULES = 200
export const MAX_RULE_VERSIONS = 50
export const MAX_RULE_TITLE = 80
export const MAX_RULE_BODY = 16_384

const SAFE_RULE_ID = /^WR-[A-Za-z0-9]{8}$/u
const SAFE_WORKSPACE_REF = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/u

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function parseVersion(value: unknown): WorkspaceRuleVersion | null {
  if (!isRecord(value)) return null
  const { version, body, savedAt } = value
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) return null
  if (typeof body !== 'string' || body.length > MAX_RULE_BODY) return null
  if (typeof savedAt !== 'string' || Number.isNaN(Date.parse(savedAt))) return null
  return { version, body, savedAt }
}

function parseRule(value: unknown): WorkspaceRuleRecord | null {
  if (!isRecord(value)) return null
  const { ruleId, workspaceRef, title, body, status, createdAt, updatedAt, versions } = value
  if (typeof ruleId !== 'string' || !SAFE_RULE_ID.test(ruleId)) return null
  if (typeof workspaceRef !== 'string' || !SAFE_WORKSPACE_REF.test(workspaceRef)) return null
  if (typeof title !== 'string' || title.trim() === '' || title.length > MAX_RULE_TITLE) return null
  if (typeof body !== 'string' || body.length > MAX_RULE_BODY) return null
  if (status !== 'active') return null
  if (typeof createdAt !== 'string' || Number.isNaN(Date.parse(createdAt))) return null
  if (typeof updatedAt !== 'string' || Number.isNaN(Date.parse(updatedAt))) return null
  if (!Array.isArray(versions) || versions.length === 0 || versions.length > MAX_RULE_VERSIONS) return null
  const parsed: WorkspaceRuleVersion[] = []
  for (const entry of versions) {
    const version = parseVersion(entry)
    if (version === null) return null
    parsed.push(version)
  }
  return { ruleId, workspaceRef, title, body, status: 'active', createdAt, updatedAt, versions: parsed }
}

export function workspaceRulesPath(root: string): string {
  return join(root, 'workspace-rules', 'rules.json')
}

function readRules(filePath: string): readonly WorkspaceRuleRecord[] | 'absent' | 'invalid' {
  if (!existsSync(filePath)) return 'absent'
  try {
    const parsed: unknown = JSON.parse(readFileSync(filePath, 'utf8'))
    if (!isRecord(parsed) || parsed.schemaVersion !== WORKSPACE_RULES_SCHEMA || !Array.isArray(parsed.entries)) return 'invalid'
    const entries: WorkspaceRuleRecord[] = []
    for (const item of parsed.entries) {
      const record = parseRule(item)
      if (record === null) return 'invalid'
      entries.push(record)
    }
    return entries
  } catch {
    return 'invalid'
  }
}

function writeRules(filePath: string, entries: readonly WorkspaceRuleRecord[]): boolean {
  const tmp = `${filePath}.${randomUUID()}.tmp`
  try {
    mkdirSync(dirname(filePath), { recursive: true, mode: 0o700 })
    writeFileSync(tmp, `${JSON.stringify({ schemaVersion: WORKSPACE_RULES_SCHEMA, entries }, null, 2)}\n`, { encoding: 'utf8', mode: 0o600, flag: 'wx' })
    renameSync(tmp, filePath)
    return true
  } catch {
    try { rmSync(tmp, { force: true }) } catch {}
    return false
  }
}

export type WorkspaceRulesStoreRead =
  | { readonly state: 'read'; readonly rules: readonly WorkspaceRuleRecord[]; readonly capturedAt: string }
  | { readonly state: 'unavailable' }

export function readWorkspaceRules(root: string): WorkspaceRulesStoreRead {
  const rules = readRules(workspaceRulesPath(root))
  if (rules === 'invalid') return { state: 'unavailable' }
  return { state: 'read', rules: rules === 'absent' ? [] : rules, capturedAt: new Date().toISOString() }
}

function mintId(taken: ReadonlySet<string>): string {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const id = `WR-${randomUUID().replaceAll('-', '').slice(0, 8).toUpperCase()}`
    if (!taken.has(id)) return id
  }
  throw new Error('id-mint-exhausted')
}

const bounded = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.trim() !== '' && value.length <= max

export function mutateWorkspaceRules(root: string, request: WorkspaceRuleWriteRequest): WorkspaceRuleWriteOutcome {
  const filePath = workspaceRulesPath(root)
  const current = readRules(filePath)
  if (current === 'invalid') return { state: 'unavailable' }
  const rules = current === 'absent' ? [] : [...current]
  const now = new Date().toISOString()

  if (request.kind === 'rule-create') {
    if (!SAFE_WORKSPACE_REF.test(request.workspaceRef) || !bounded(request.title, MAX_RULE_TITLE) || typeof request.body !== 'string' || request.body.length > MAX_RULE_BODY) {
      return { state: 'rejected', code: 'rule-field-invalid', message: '工作区、标题与正文必填且长度有上限' }
    }
    if (rules.length >= MAX_WORKSPACE_RULES) {
      return { state: 'rejected', code: 'rule-capacity-exceeded', message: '规则数量超出上限。' }
    }
    const ruleId = mintId(new Set(rules.map((rule) => rule.ruleId)))
    const versions = appendVersionSnapshot([], request.body, now)
    const record: WorkspaceRuleRecord = {
      ruleId, workspaceRef: request.workspaceRef, title: request.title.trim(), body: request.body,
      status: 'active', createdAt: now, updatedAt: now, versions,
    }
    if (!writeRules(filePath, [...rules, record])) return { state: 'unavailable' }
    return { state: 'saved', entity: 'rule', id: ruleId, savedAt: now }
  }

  const index = rules.findIndex((rule) => rule.ruleId === request.ruleId)
  if (index === -1) return { state: 'rejected', code: 'rule-not-found', message: '规则不存在' }
  const existing = rules[index] as WorkspaceRuleRecord

  if (request.kind === 'rule-remove') {
    const next = [...rules.slice(0, index), ...rules.slice(index + 1)]
    if (!writeRules(filePath, next)) return { state: 'unavailable' }
    return { state: 'saved', entity: 'rule', id: existing.ruleId, savedAt: now }
  }

  if (request.kind === 'rule-rollback') {
    const target = existing.versions.find((entry) => entry.version === request.version)
    if (target === undefined) return { state: 'rejected', code: 'rule-version-unknown', message: '该版本不存在' }
    const versions = appendVersionSnapshot(existing.versions, target.body, now)
    const record: WorkspaceRuleRecord = { ...existing, body: target.body, updatedAt: now, versions }
    const next = [...rules.slice(0, index), record, ...rules.slice(index + 1)]
    if (!writeRules(filePath, next)) return { state: 'unavailable' }
    return { state: 'saved', entity: 'rule', id: existing.ruleId, savedAt: now }
  }

  // rule-update
  const nextTitle = request.title === undefined ? existing.title : (bounded(request.title, MAX_RULE_TITLE) ? request.title.trim() : undefined)
  const nextBody = request.body === undefined ? existing.body : (typeof request.body === 'string' && request.body.length <= MAX_RULE_BODY ? request.body : undefined)
  if (nextTitle === undefined || nextBody === undefined || (request.title === undefined && request.body === undefined)) {
    return { state: 'rejected', code: 'rule-field-invalid', message: '标题与正文必填且长度有上限' }
  }
  const versions = nextBody === existing.body ? existing.versions : appendVersionSnapshot(existing.versions, nextBody, now)
  const record: WorkspaceRuleRecord = { ...existing, title: nextTitle, body: nextBody, updatedAt: now, versions }
  const next = [...rules.slice(0, index), record, ...rules.slice(index + 1)]
  if (!writeRules(filePath, next)) return { state: 'unavailable' }
  return { state: 'saved', entity: 'rule', id: existing.ruleId, savedAt: now }
}

/** Append a snapshot; `version` is always max(retained)+1 so truncation never reuses a number. */
function appendVersionSnapshot(versions: readonly WorkspaceRuleVersion[], body: string, now: string): WorkspaceRuleVersion[] {
  const highest = versions.reduce((max, entry) => Math.max(max, entry.version), 0)
  const next = [...versions, { version: highest + 1, body, savedAt: now }]
  return next.length > MAX_RULE_VERSIONS ? next.slice(next.length - MAX_RULE_VERSIONS) : next
}
