import type { ReactNode } from 'react'

import { Icon, type DesktopIconName } from './icons.js'

export type SidebarGroupId = 'work' | 'resources'

export const SIDEBAR_GROUP_TITLES: Readonly<Record<SidebarGroupId, string>> = {
  work: '工作',
  resources: '资源',
}

export interface SidebarNavItemSpec {
  readonly label: string
  readonly icon: DesktopIconName
  readonly group: SidebarGroupId | null
  readonly badge?: number
  readonly shortcut?: string
  readonly ariaLabel?: string
}

export interface SidebarNavGroupsProps {
  readonly items: readonly SidebarNavItemSpec[]
  readonly activeLabel: string
  readonly onSelect: (label: string) => void
}

const GROUP_ORDER: readonly SidebarGroupId[] = ['work', 'resources']

/** SUI-01 (ADR-0589 / ADR-0491 D4): renders ungrouped search then semantic 工作 / 资源 sidebar sections. */
export function SidebarNavGroups({ items, activeLabel, onSelect }: SidebarNavGroupsProps): ReactNode {
  const renderRow = (item: SidebarNavItemSpec): ReactNode => {
    const active = activeLabel === item.label
    return (
      <button
        key={item.label}
        type="button"
        className={`sidebar-row${active ? ' active' : ''}`}
        aria-current={active ? 'page' : undefined}
        aria-label={item.ariaLabel ?? item.label}
        onClick={() => onSelect(item.label)}
      >
        <Icon name={item.icon} size={16} />
        <span>{item.label}</span>
        {item.badge !== undefined && item.badge > 0 ? <span className="sidebar-badge">{String(item.badge)}</span> : null}
        {item.shortcut === undefined ? null : <kbd>{item.shortcut}</kbd>}
      </button>
    )
  }

  const ungrouped = items.filter((item) => item.group === null)

  return (
    <>
      {ungrouped.map(renderRow)}
      {GROUP_ORDER.map((groupId) => {
        const groupItems = items.filter((item) => item.group === groupId)
        if (groupItems.length === 0) return null
        const title = SIDEBAR_GROUP_TITLES[groupId]
        return (
          <div key={groupId} className="sidebar-nav-section" role="group" aria-label={title}>
            <p className="sidebar-group-label" aria-hidden="true">{title}</p>
            {groupItems.map(renderRow)}
          </div>
        )
      })}
    </>
  )
}
