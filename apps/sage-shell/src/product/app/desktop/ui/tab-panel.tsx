import type { ReactNode } from 'react'

/** One tabpanel wrapper. `display: contents` keeps the page layout unchanged while the
 *  explicit role keeps the tab↔panel relationship in the accessibility tree. */
export function TabPanel({ id, labelledBy, children }: {
  readonly id: string
  readonly labelledBy: string
  readonly children: ReactNode
}): ReactNode {
  return <div role="tabpanel" id={id} aria-labelledby={labelledBy} className="sg-tab-panel">{children}</div>
}
