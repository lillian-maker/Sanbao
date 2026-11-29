/** W2 (2026-11-20): the home surface's two matter sections — 需要你处理 (the `action`
 *  partition, matters waiting on the user) above 进行中 — built from the one `matterList`
 *  projection (P-07: the badge, the partition page and this section cannot disagree).
 *  Extracted from page.tsx when the sub-800 census (paper-tiger Wave 137/140/144) left no
 *  headroom; the page keeps only the spread, the filtering and row mapping live here. */
import { matterTriggerText } from './matter/matter-trigger-copy.js'
import type { DesktopReadState } from './session/session-controller.js'

export function homeMatterSections(
  state: DesktopReadState,
  onViewAllNeedsAction: () => void,
  onViewAllInProgress: () => void,
  onOpenMatter: (matterRef: string) => void,
) {
  if (state.kind !== 'read' || state.matterList === undefined || state.matterList.state !== 'read') return {}
  const list = state.matterList
  const openable = (partition: 'action' | 'in-progress') => list.items
    .filter((item) => item.partition === partition && item.lifecycle === 'active' && item.matterRef !== null)
    .slice(0, 3)
  return {
    ...(list.counts.action > 0
      ? {
          needsAction: {
            count: list.counts.action,
            items: openable('action').map((item) => ({
              matterRef: item.matterRef!, title: item.title, workspaceTitle: item.workspaceTitle,
              triggerText: matterTriggerText(item.triggers), updatedAt: item.updatedAt,
            })),
            onViewAll: onViewAllNeedsAction,
            onOpen: onOpenMatter,
          },
        }
      : {}),
    ...(list.counts.inProgress > 0
      ? {
          inProgress: {
            count: list.counts.inProgress,
            items: openable('in-progress').map((item) => ({
              matterRef: item.matterRef!, title: item.title, workspaceTitle: item.workspaceTitle, updatedAt: item.updatedAt,
            })),
            onViewAll: onViewAllInProgress,
            onOpen: onOpenMatter,
          },
        }
      : {}),
  }
}
