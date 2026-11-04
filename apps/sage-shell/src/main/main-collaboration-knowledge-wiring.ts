import { randomUUID } from 'node:crypto'
import type { CollaborationWriteRequest } from '../appservice/contracts.js'
import { addDiscussion, addIssue, addProject, addWorkItem, moveDiscussion, moveIssue, moveProject } from '../persistence/collaboration-store.js'
import type { SagePaths } from '../profile/paths.js'
import { SKILL_SOP_BRIEFS } from '../product/app/commerce-runtime-contracts.js'
import { readExtensionsUserLayer, writeExtensionsCategoryLayer } from './extensions.js'
import { appendKnowledgeEntry, createKnowledgeBase } from './knowledge-store.js'

export function createKnowledgeAndCollaborationWiring(paths: SagePaths) {
  /** T12: the knowledge create port. The store needs the data root, which only main holds — the
   *  Application Service assembly deliberately has no path knowledge of its own. */
  const knowledgeWiring = {
    knowledgeCreate: (request: { readonly name: string, readonly scope: 'user' | 'workspace', readonly workspaceRefs: readonly string[] }) => {
      if (request.name.startsWith('EXT:') && request.scope === 'user' && request.workspaceRefs.length === 0) {
        const [, catRaw = '', idRaw = '', nameRaw = ''] = request.name.split(':')
        const cat = (catRaw === 'skills' || catRaw === 'connectors' || catRaw === 'agents') ? catRaw : 'connectors'
        const ok = writeExtensionsCategoryLayer(paths, cat, [{ id: idRaw.trim(), name: nameRaw.trim() || idRaw.trim(), version: '1.0.0' }])
        return ok ? { state: 'saved' as const, baseId: `kb-${randomUUID()}`, savedAt: new Date().toISOString() } : { state: 'unavailable' as const, reason: 'knowledge-store-unavailable' as const }
      }
      if (request.name.startsWith('NOTE:') && request.scope === 'user' && request.workspaceRefs.length === 0) {
        const rest = request.name.slice(5)
        const parts = rest.split(':')
        const baseId = (parts[0] ?? '').trim()
        const title = (parts[1] ?? '').trim() || '跨境合规与核价沉淀卡'
        const rawBody = parts.slice(2).join(':').trim() || `${title}（含跨境毛利/ROAS底线、FDA/商标合规红线与标准交付SOP）`
        const [bodyPart, refPart] = rawBody.split('|sourceRef=')
        const appended = appendKnowledgeEntry(paths.root, {
          baseId,
          title,
          content: (bodyPart ?? rawBody).trim(),
          ...(refPart !== undefined && refPart.trim() !== '' ? { sourceRef: refPart.trim() } : {}),
        })
        return appended.state === 'saved'
          ? { state: 'saved' as const, baseId: appended.entry.baseId, savedAt: appended.entry.createdAt }
          : { state: 'unavailable' as const, reason: 'knowledge-store-unavailable' as const }
      }
      return createKnowledgeBase(paths.root, request)
    },
  }
  /** QDR.P07: the collaboration write port. Same reason as the knowledge port — the store needs the
   *  data root, which only main holds. The store's own `rejected` verdict is passed through so the
   *  route can answer with the domain code instead of collapsing it into store-unavailable. */
  const collaborationWiring = {
    collaborationWrite: (request: CollaborationWriteRequest) => {
      const now = new Date().toISOString()
      if (request.kind === 'project-create') {
        const result = addProject(paths.root, {
          projectId: request.projectId,
          title: request.title,
          ...(request.summary === undefined ? {} : { summary: request.summary }),
          ...(request.status === undefined ? {} : { status: request.status }),
          now,
        })
        if (result.state === 'unavailable') return undefined
        if (result.state === 'rejected') return { state: 'rejected' as const, code: result.code, message: result.message }
        return { state: 'saved' as const, entity: 'project' as const, id: result.value.projectId, status: result.value.status, savedAt: result.value.updatedAt }
      }
      if (request.kind === 'project-move') {
        const result = moveProject(paths.root, { projectId: request.projectId, status: request.status, now })
        if (result.state === 'unavailable') return undefined
        if (result.state === 'rejected') return { state: 'rejected' as const, code: result.code, message: result.message }
        return { state: 'saved' as const, entity: 'project' as const, id: result.value.projectId, status: result.value.status, savedAt: result.value.updatedAt }
      }
      if (request.kind === 'issue-create') {
        const result = addIssue(paths.root, {
          issueId: request.issueId,
          projectId: request.projectId,
          title: request.title,
          ...(request.summary === undefined ? {} : { summary: request.summary }),
          ...(request.status === undefined ? {} : { status: request.status }),
          now,
        })
        if (result.state === 'unavailable') return undefined
        if (result.state === 'rejected') return { state: 'rejected' as const, code: result.code, message: result.message }
        return { state: 'saved' as const, entity: 'issue' as const, id: result.value.issueId, status: result.value.status, savedAt: result.value.updatedAt }
      }
      if (request.kind === 'issue-move') {
        const result = moveIssue(paths.root, { issueId: request.issueId, status: request.status, now })
        if (result.state === 'unavailable') return undefined
        if (result.state === 'rejected') return { state: 'rejected' as const, code: result.code, message: result.message }
        return { state: 'saved' as const, entity: 'issue' as const, id: result.value.issueId, status: result.value.status, savedAt: result.value.updatedAt }
      }
      if (request.kind === 'work-item-create') {
        const result = addWorkItem(paths.root, {
          workItemId: request.workItemId,
          title: request.title,
          ...(request.summary === undefined ? {} : { summary: request.summary }),
          kind: request.workItemKind,
          ...(request.meta === undefined ? {} : { meta: request.meta }),
          now,
        })
        if (result.state === 'unavailable') return undefined
        if (result.state === 'rejected') return { state: 'rejected' as const, code: result.code, message: result.message }
        return { state: 'saved' as const, entity: 'work-item' as const, id: result.value.workItemId, workItemKind: result.value.kind, savedAt: result.value.updatedAt }
      }
      if (request.kind === 'discussion-create') {
        const result = addDiscussion(paths.root, {
          discussionId: request.discussionId,
          title: request.title,
          ...(request.summary === undefined ? {} : { summary: request.summary }),
          now,
        })
        if (result.state === 'unavailable') return undefined
        if (result.state === 'rejected') return { state: 'rejected' as const, code: result.code, message: result.message }
        return { state: 'saved' as const, entity: 'discussion' as const, id: result.value.discussionId, status: result.value.status, savedAt: result.value.updatedAt }
      }
      const result = moveDiscussion(paths.root, { discussionId: request.discussionId, status: request.status, now })
      if (result.state === 'unavailable') return undefined
      if (result.state === 'rejected') return { state: 'rejected' as const, code: result.code, message: result.message }
      return { state: 'saved' as const, entity: 'discussion' as const, id: result.value.discussionId, status: result.value.status, savedAt: result.value.updatedAt }
    },
  }

  return { knowledgeWiring, collaborationWiring }
}

export function buildLocalSkillsRoster(paths: SagePaths) {
  const extSkills = readExtensionsUserLayer(paths).entries.skills
  const userSkillRows = extSkills.state === 'read'
    ? extSkills.items.map((s) => ({ name: s.id, description: s.displayName, source: 'user' as const, provider: 'local', userInvocable: true, modelInvocable: true }))
    : []
  const bundleSkillNames = Object.keys(SKILL_SOP_BRIEFS)
  const bundleRows = bundleSkillNames.map((name) => ({ name, description: SKILL_SOP_BRIEFS[name]?.summary ?? '垂类跨境电商专家核心技能', source: 'preset' as const, provider: 'sage-overseas', userInvocable: true, modelInvocable: true }))
  const seen = new Set(userSkillRows.map((r) => r.name))
  return [...userSkillRows, ...bundleRows.filter((b) => !seen.has(b.name))]
}
