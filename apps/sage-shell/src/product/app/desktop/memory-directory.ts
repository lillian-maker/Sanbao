/** Renderer-side contract for the memory route (`/.sage/memory`, Figma S070).
 *  The wire shapes mirror `src/main/memory-store.ts` records; main owns persistence,
 *  this module owns only the read/write side the settings pane consumes. */

export type MemoryCategory = 'about-me' | 'recent-projects' | 'lessons'

export interface MemorySource {
  readonly kind: string
  readonly refId: string
  readonly label: string
}

export interface MemoryItemEntry {
  readonly memoryId: string
  readonly category: MemoryCategory
  readonly content: string
  readonly source: MemorySource
  readonly status: 'active'
  readonly createdAt: string
  readonly updatedAt: string
}

export interface MemorySettingsEntry {
  readonly autoMemory: boolean
  readonly distillModel: string
}

export type MemoryReadResult =
  | { readonly state: 'read'; readonly items: readonly MemoryItemEntry[]; readonly settings: MemorySettingsEntry; readonly capturedAt?: string }
  | { readonly state: 'unavailable'; readonly code?: string }

export const MEMORY_CATEGORY_LABELS: Readonly<Record<MemoryCategory, string>> = {
  'about-me': '关于我',
  'recent-projects': '近期项目',
  lessons: '经验教训',
}

export async function fetchMemory(): Promise<MemoryReadResult> {
  try {
    const response = await fetch('/.sage/memory')
    const body = await response.json() as { state?: string, code?: string } & Partial<Extract<MemoryReadResult, { state: 'read' }>>
    return body.state === 'read' && Array.isArray(body.items) && body.settings !== undefined
      ? { state: 'read', items: body.items, settings: body.settings, ...(body.capturedAt === undefined ? {} : { capturedAt: body.capturedAt }) }
      : { state: 'unavailable', ...(body.code === undefined ? {} : { code: body.code }) }
  } catch {
    return { state: 'unavailable' }
  }
}

export async function postMemory(body: Record<string, unknown>): Promise<{ readonly state: string, readonly id?: string, readonly code?: string, readonly message?: string }> {
  const response = await fetch('/.sage/memory', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  return await response.json() as { state: string, id?: string, code?: string, message?: string }
}
