/** WT-02D.2A v1 action authority table: the product-owned mapping from an intent actionType to
 * the kernel authorization dimensions (role / operation / action policy). Anchored to the
 * fixture revision's declared actionPolicies (`shopify.orders.read` / external-read /
 * requiresDecision) and the WT-02B.2E instance-operator role. Code constant by ruling; the
 * entry shape already separates actionType from operation so a future config / Registry form
 * can take over without changing consumers. */
import type { EffectClass } from '../domain/business-matter.js'

export interface ActionAuthorityEntry {
  readonly requiredRoleRef: string
  readonly operation: string
  /** Kernel-level canonical action scope (distinct from the intent's matter|revision transport axis). */
  readonly actionScope: string
  readonly effectClass: EffectClass
  readonly requiresDecision: boolean
}

export const ACTION_AUTHORITY_TABLE: Readonly<Record<string, ActionAuthorityEntry>> = Object.freeze({
  'start-attempt': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'start-attempt',
    actionScope: 'shopify.orders.read',
    effectClass: 'external-read',
    requiresDecision: true,
  } satisfies ActionAuthorityEntry),
  // Creation is custody-side (ADR-0005: every formal matter is hosted; a client must never mint
  // one locally and merge later), so it carries its own scope and an external-write effect class.
  // Registering it is what lets a create request reach the creation branch instead of dying as
  // an unregistered action type; whether it then succeeds depends on a real custodian port.
  'create-matter': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'create-matter',
    actionScope: 'matter.create',
    effectClass: 'external-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  // T05 first cut (ADR-0275): the session-family prompt is the matter's baseline work, so it is
  // registered with its own scope and an external-write effect class (user content leaves the
  // machine for the model). Chat continuation is not a per-message governed decision; a later
  // policy generation can tighten this without changing the consumers.
  'session.send': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'session.send',
    actionScope: 'session.prompt',
    effectClass: 'external-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  // P1-T4 (ADR-0370): stop/resume are control acts over the same governed session family. The
  // four dimensions are not free choices: the fresh-root provisioning sample (ADR-0352 D2,
  // 2026-10-15 Note) already ships the exact grants, so these entries must match it field for
  // field or every real-policy stop/resume answers denied. The sample classifies stop as
  // external-write (it cancels the model run) and resume as local-write (it only replays inputs
  // that already passed their own send admission); neither asks for a per-action decision.
  'session.stop': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'session.stop',
    actionScope: 'session.stop',
    effectClass: 'external-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'session.resume': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'session.resume',
    actionScope: 'session.resume',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'session.clarification.answer': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'session.clarification.answer',
    actionScope: 'session.clarification',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'session.plan-mode.switch': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'session.plan-mode.switch',
    actionScope: 'session.plan-mode',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'session.side-chat.create': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'session.side-chat.create',
    actionScope: 'session.side-chat',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'session.side-chat.send': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'session.side-chat.send',
    actionScope: 'session.side-chat',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'session.side-chat.read': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'session.side-chat.read',
    actionScope: 'session.side-chat',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'session.side-chat.return': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'session.side-chat.return',
    actionScope: 'session.side-chat',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'session.attachment.upload': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'session.attachment.upload',
    actionScope: 'attachment.upload',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'session.attachment.cancel': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'session.attachment.cancel',
    actionScope: 'attachment.cancel',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'session.correction.submit': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'session.correction.submit',
    actionScope: 'session.correction',
    effectClass: 'external-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'session.edits.save': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'session.edits.save',
    actionScope: 'session.edits',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'session.edits.resend': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'session.edits.resend',
    actionScope: 'session.edits',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'session.edits.verify': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'session.edits.verify',
    actionScope: 'session.edits',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  // T05 prepare (ADR-0290): entering the first working revision is a local audit write. It
  // touches only the Sage-owned store, so it registers with a local-write class of its own —
  // a distinct grant from the external-write send it prepares for.
  'session.prepare': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'session.prepare',
    actionScope: 'session.prepare',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  // B batch (ADR-0317): the session-control write path. Answering a wait IS itself a decision
  // that releases an external effect, so it carries requiresDecision; withdrawing merely closes
  // the wait. Pending-input edits touch only the Sage-owned store (local-write, same class as
  // session.prepare); queue edits change content queued for the model (external-write).
  'session.approval.answer': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'session.approval.answer',
    actionScope: 'session.approval',
    effectClass: 'external-write',
    requiresDecision: true,
  } satisfies ActionAuthorityEntry),
  'session.approval.withdraw': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'session.approval.withdraw',
    actionScope: 'session.approval',
    effectClass: 'external-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'session.pending.edit': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'session.pending.edit',
    actionScope: 'session.pending',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'session.pending.remove': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'session.pending.remove',
    actionScope: 'session.pending',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'session.queue.edit': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'session.queue.edit',
    actionScope: 'session.queue',
    effectClass: 'external-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'session.queue.remove': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'session.queue.remove',
    actionScope: 'session.queue',
    effectClass: 'external-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  // L1-A (ADR-0320): the matter-governance family — local writes over Sage-owned stores.
  'matter.admin.archive': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'matter.admin.archive',
    actionScope: 'matter.admin',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'matter.admin.restore': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'matter.admin.restore',
    actionScope: 'matter.admin',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'matter.admin.batch': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'matter.admin.batch',
    actionScope: 'matter.admin',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'matter.admin.rename': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'matter.admin.rename',
    actionScope: 'matter.admin',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  // L1-B (ADR-0320): the group commands — same family, same local-write class.
  'matter.groups.create': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'matter.groups.create',
    actionScope: 'matter.groups',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'matter.groups.rename': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'matter.groups.rename',
    actionScope: 'matter.groups',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'matter.groups.remove': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'matter.groups.remove',
    actionScope: 'matter.groups',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'matter.groups.membership': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'matter.groups.membership',
    actionScope: 'matter.groups',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  // L1-C (ADR-0323): the draft-custody family — local writes over the Sage-owned draft store.
  'draft.create': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'draft.create',
    actionScope: 'draft.custody',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'draft.update': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'draft.update',
    actionScope: 'draft.custody',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'draft.cancel': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'draft.cancel',
    actionScope: 'draft.custody',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'draft.reconcile': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'draft.reconcile',
    actionScope: 'draft.custody',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  // B2 (D2a): the confirmation pipeline's two steps. Prepare mints the single-use card, convert
  // spends it — both are local writes over the Sage-owned draft store, distinct from the four
  // custody commands. Their own grant is necessary but, for convert, not sufficient: the convert
  // additionally requires the creation grant below (D2b, layered not merged).
  'draft.prepare-confirm': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'draft.prepare-confirm',
    actionScope: 'draft.confirm',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'draft.convert': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'draft.convert',
    actionScope: 'draft.convert',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'workspace.adopt': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'workspace.adopt',
    actionScope: 'workspace.adopt',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'matter.link.add': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'matter.link.add',
    actionScope: 'matter.link',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'matter.link.remove': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'matter.link.remove',
    actionScope: 'matter.link',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'matter.link.default.set': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'matter.link.default.set',
    actionScope: 'matter.link',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'matter.link.default.clear': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'matter.link.default.clear',
    actionScope: 'matter.link',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'action-item.create': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'action-item.create',
    actionScope: 'action-item',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'action-item.update': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'action-item.update',
    actionScope: 'action-item',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'action-item.start': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'action-item.start',
    actionScope: 'action-item',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'action-item.complete': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'action-item.complete',
    actionScope: 'action-item',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'project.create': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'project.create',
    actionScope: 'project',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'project.assign': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'project.assign',
    actionScope: 'project',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'project.unassign': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'project.unassign',
    actionScope: 'project',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'edit-drafts.update': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'edit-drafts.update',
    actionScope: 'edit-drafts',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'plan.create': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'plan.create',
    actionScope: 'plan',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'plan.accept': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'plan.accept',
    actionScope: 'plan',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'plan.prepare-step': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'plan.prepare-step',
    actionScope: 'plan',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'external-link.open': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'external-link.open',
    actionScope: 'external-link',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'workspace.mutate': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'workspace.mutate',
    actionScope: 'workspace.mutate',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'attachment.pick': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'attachment.pick',
    actionScope: 'attachment.pick',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'edit-drafts.prepare-writeback': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'edit-drafts.prepare-writeback',
    actionScope: 'edit-drafts',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'actions.prepare': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'actions.prepare',
    actionScope: 'actions.prepare',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'session.selections.select': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'session.selections.select',
    actionScope: 'session.selections',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'session.selections.clear': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'session.selections.clear',
    actionScope: 'session.selections',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'artifact.close': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'artifact.close',
    actionScope: 'artifact.preview',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'artifact.fullscreen': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'artifact.fullscreen',
    actionScope: 'artifact.preview',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'artifact.window.open': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'artifact.window.open',
    actionScope: 'artifact.window',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'artifact.window.close': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'artifact.window.close',
    actionScope: 'artifact.window',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'preferences.save': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'preferences.save',
    actionScope: 'preferences',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'feedback.submit': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'feedback.submit',
    actionScope: 'feedback',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'feedback.verify': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'feedback.verify',
    actionScope: 'feedback',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'edit-drafts.writeback': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'edit-drafts.writeback',
    actionScope: 'edit-drafts',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
  'plan.execute-step': Object.freeze({
    requiredRoleRef: 'role:owner',
    operation: 'plan.execute-step',
    actionScope: 'plan',
    effectClass: 'local-write',
    requiresDecision: false,
  } satisfies ActionAuthorityEntry),
})
