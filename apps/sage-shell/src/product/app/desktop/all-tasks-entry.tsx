import type { ReactNode } from 'react'
import type { DesktopReadState } from './session/session-controller.js'
import type { Page } from './desktop-home-content.js'
import { AllTasksPage } from './all-tasks-page.js'

/** W3 (ADR-0508): the 全部任务 page's wiring, extracted from page.tsx for the <800 census.
 *  The entry owns the read-gating: list/admin only exist on a read state, and rows open only
 *  while the roster read succeeded AND a CAS generation is bound — the same triple gate
 *  `sidebarOpenMatter` uses in page.tsx. */
export function AllTasksEntry({ state, navigate, onRetry, onChanged, openMatter, onRestoreMatter }: {
  readonly state: DesktopReadState
  readonly navigate: (page: Page) => void
  readonly onRetry: () => void
  readonly onChanged: () => void
  readonly openMatter: (matterRef: string) => void
  readonly onRestoreMatter: (matterRef: string) => void
}): ReactNode {
  const read = state.kind === 'read' ? state : null
  const canOpen = read !== null && read.matterList?.state === 'read'
    && read.activeContext?.contextGeneration != null
  return <AllTasksPage
    list={read?.matterList}
    admin={read?.matterAdmin}
    navigate={navigate} onRetry={onRetry} onChanged={onChanged}
    onRestoreMatter={onRestoreMatter}
    {...(canOpen ? { onOpenMatter: openMatter } : {})} />
}
