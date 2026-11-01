import { describe, expect, it } from 'vitest'
import type { SageActionIntentV2 } from '../src/appservice/command-contracts.js'
import { ACTION_AUTHORITY_TABLE } from '../src/main/action-authority-table.js'
import { assembleAuthorizationRequest } from '../src/main/authorization-assembly.js'

const INTENT: SageActionIntentV2 = {
  matterId: 'matter:demo',
  revisionId: 'revision:demo.1',
  actionType: 'start-attempt',
  actionScope: 'revision',
  payload: { note: 'go' },
  origin: 'renderer-action',
}

describe('action authority table (WT-02D.2A)', () => {
  it('freezes the registered table and keeps every entry’s mapping pinned', () => {
    // The table grew from the fixture-anchored v1 entry to a second, custody-side entry
    // (ADR-0201), a third session-family entry (ADR-0275), the governed prepare write
    // (ADR-0290), the six session-control rows (ADR-0317), the two stop/resume control rows
    // (ADR-0370) and the four matter-governance rows (ADR-0320). The pin stays exact on purpose:
    // a new action type must be a deliberate edit.
    expect(Object.keys(ACTION_AUTHORITY_TABLE)).toEqual([
      'start-attempt', 'create-matter', 'session.send', 'session.stop', 'session.resume',
      'session.clarification.answer', 'session.plan-mode.switch',
      'session.side-chat.create', 'session.side-chat.send', 'session.side-chat.read', 'session.side-chat.return',
      'session.attachment.upload', 'session.attachment.cancel',
      'session.correction.submit',
      'session.edits.save', 'session.edits.resend', 'session.edits.verify',
      'session.prepare',
      'session.approval.answer', 'session.approval.withdraw',
      'session.pending.edit', 'session.pending.remove',
      'session.queue.edit', 'session.queue.remove',
      'matter.admin.archive', 'matter.admin.restore', 'matter.admin.batch', 'matter.admin.rename',
      'matter.groups.create', 'matter.groups.rename', 'matter.groups.remove', 'matter.groups.membership',
      'draft.create', 'draft.update', 'draft.cancel', 'draft.reconcile',
      'draft.prepare-confirm', 'draft.convert',
      'workspace.adopt',
      'matter.link.add', 'matter.link.remove', 'matter.link.default.set', 'matter.link.default.clear',
      'action-item.create', 'action-item.update', 'action-item.start', 'action-item.complete',
      'project.create', 'project.assign', 'project.unassign',
      'edit-drafts.update',
      'plan.create', 'plan.accept', 'plan.prepare-step', 'external-link.open',
      'workspace.mutate', 'attachment.pick',
      'edit-drafts.prepare-writeback', 'actions.prepare',
      'session.selections.select', 'session.selections.clear', 'artifact.close', 'artifact.fullscreen', 'artifact.window.open', 'artifact.window.close', 'preferences.save', 'feedback.submit', 'feedback.verify', 'edit-drafts.writeback', 'plan.execute-step',
    ])
    expect(ACTION_AUTHORITY_TABLE['start-attempt']).toEqual({
      requiredRoleRef: 'role:owner',
      operation: 'start-attempt',
      actionScope: 'shopify.orders.read',
      effectClass: 'external-read',
      requiresDecision: true,
    })
    expect(ACTION_AUTHORITY_TABLE['create-matter']).toEqual({
      requiredRoleRef: 'role:owner',
      operation: 'create-matter',
      actionScope: 'matter.create',
      effectClass: 'external-write',
      requiresDecision: false,
    })
    expect(ACTION_AUTHORITY_TABLE['session.send']).toEqual({
      requiredRoleRef: 'role:owner',
      operation: 'session.send',
      actionScope: 'session.prompt',
      effectClass: 'external-write',
      requiresDecision: false,
    })
    expect(ACTION_AUTHORITY_TABLE['session.stop']).toEqual({
      requiredRoleRef: 'role:owner',
      operation: 'session.stop',
      actionScope: 'session.stop',
      effectClass: 'external-write',
      requiresDecision: false,
    })
    expect(ACTION_AUTHORITY_TABLE['session.resume']).toEqual({
      requiredRoleRef: 'role:owner',
      operation: 'session.resume',
      actionScope: 'session.resume',
      effectClass: 'local-write',
      requiresDecision: false,
    })
    expect(ACTION_AUTHORITY_TABLE['session.prepare']).toEqual({
      requiredRoleRef: 'role:owner',
      operation: 'session.prepare',
      actionScope: 'session.prepare',
      effectClass: 'local-write',
      requiresDecision: false,
    })
    for (const [operation, actionScope, effectClass, requiresDecision] of [
      ['session.approval.answer', 'session.approval', 'external-write', true],
      ['session.approval.withdraw', 'session.approval', 'external-write', false],
      ['session.pending.edit', 'session.pending', 'local-write', false],
      ['session.pending.remove', 'session.pending', 'local-write', false],
      ['session.queue.edit', 'session.queue', 'external-write', false],
      ['session.queue.remove', 'session.queue', 'external-write', false],
    ] as const) {
      expect(ACTION_AUTHORITY_TABLE[operation]).toEqual({
        requiredRoleRef: 'role:owner',
        operation,
        actionScope,
        effectClass,
        requiresDecision,
      })
    }
    for (const operation of [
      'matter.admin.archive', 'matter.admin.restore', 'matter.admin.batch', 'matter.admin.rename',
    ] as const) {
      expect(ACTION_AUTHORITY_TABLE[operation]).toEqual({
        requiredRoleRef: 'role:owner',
        operation,
        actionScope: 'matter.admin',
        effectClass: 'local-write',
        requiresDecision: false,
      })
    }
    for (const operation of [
      'matter.groups.create', 'matter.groups.rename', 'matter.groups.remove', 'matter.groups.membership',
    ] as const) {
      expect(ACTION_AUTHORITY_TABLE[operation]).toEqual({
        requiredRoleRef: 'role:owner',
        operation,
        actionScope: 'matter.groups',
        effectClass: 'local-write',
        requiresDecision: false,
      })
    }
    for (const operation of [
      'draft.create', 'draft.update', 'draft.cancel', 'draft.reconcile',
    ] as const) {
      expect(ACTION_AUTHORITY_TABLE[operation]).toEqual({
        requiredRoleRef: 'role:owner',
        operation,
        actionScope: 'draft.custody',
        effectClass: 'local-write',
        requiresDecision: false,
      })
    }
    for (const [operation, actionScope] of [
      ['draft.prepare-confirm', 'draft.confirm'],
      ['draft.convert', 'draft.convert'],
    ] as const) {
      expect(ACTION_AUTHORITY_TABLE[operation]).toEqual({
        requiredRoleRef: 'role:owner',
        operation,
        actionScope,
        effectClass: 'local-write',
        requiresDecision: false,
      })
    }
    expect(ACTION_AUTHORITY_TABLE['workspace.adopt']).toEqual({
      requiredRoleRef: 'role:owner',
      operation: 'workspace.adopt',
      actionScope: 'workspace.adopt',
      effectClass: 'local-write',
      requiresDecision: false,
    })
    for (const operation of [
      'matter.link.add', 'matter.link.remove', 'matter.link.default.set', 'matter.link.default.clear',
    ]) {
      expect(ACTION_AUTHORITY_TABLE[operation]).toEqual({
        requiredRoleRef: 'role:owner', operation, actionScope: 'matter.link', effectClass: 'local-write', requiresDecision: false,
      })
    }
    expect(Object.isFrozen(ACTION_AUTHORITY_TABLE)).toBe(true)
    expect(Object.isFrozen(ACTION_AUTHORITY_TABLE['start-attempt'])).toBe(true)
    expect(Object.isFrozen(ACTION_AUTHORITY_TABLE['create-matter'])).toBe(true)
    expect(Object.isFrozen(ACTION_AUTHORITY_TABLE['session.send'])).toBe(true)
    expect(Object.isFrozen(ACTION_AUTHORITY_TABLE['session.prepare'])).toBe(true)
  })
})

describe('authorization assembly (WT-02D.2A)', () => {
  it('assembles the kernel request from intent, session ref and organization clue', () => {
    expect(assembleAuthorizationRequest({
      intent: INTENT,
      sessionRef: 'session-ref-1',
      organizationRef: 'organization:sage',
    })).toEqual({
      kind: 'request',
      request: {
        sessionId: 'session-ref-1',
        requiredRoleRef: 'role:owner',
        operation: 'start-attempt',
        actionPolicy: { actionScope: 'shopify.orders.read', effectClass: 'external-read', requiresDecision: true },
        requestedOrganizationRef: 'organization:sage',
      },
    })
  })

  it('marks an unregistered action type invalid (unknown actions must not reach evaluation)', () => {
    expect(assembleAuthorizationRequest({
      intent: { ...INTENT, actionType: 'answer-clarification' },
      sessionRef: 'session-ref-1',
      organizationRef: 'organization:sage',
    })).toEqual({ kind: 'invalid' })
  })

  it('marks a missing session ref or organization clue unavailable', () => {
    expect(assembleAuthorizationRequest({
      intent: INTENT,
      sessionRef: null,
      organizationRef: 'organization:sage',
    })).toEqual({ kind: 'unavailable' })
    expect(assembleAuthorizationRequest({
      intent: INTENT,
      sessionRef: 'session-ref-1',
      organizationRef: null,
    })).toEqual({ kind: 'unavailable' })
  })

  it('uses the injected table when provided and never mutates its inputs', () => {
    const table = {
      'demo-action': {
        requiredRoleRef: 'role:demo',
        operation: 'demo-op',
        actionScope: 'demo.scope',
        effectClass: 'local-read' as const,
        requiresDecision: false,
      },
    }
    const intent = { ...INTENT, actionType: 'demo-action' }
    const before = structuredClone({ table, intent })

    const assembled = assembleAuthorizationRequest({ intent, sessionRef: 's-ref', organizationRef: 'organization:x', table })

    expect(assembled.kind).toBe('request')
    if (assembled.kind !== 'request') throw new Error('Expected an assembled request.')
    expect(assembled.request.requiredRoleRef).toBe('role:demo')
    expect(assembled.request.actionPolicy).toEqual({ actionScope: 'demo.scope', effectClass: 'local-read', requiresDecision: false })
    expect({ table, intent }).toEqual(before)
  })
})
