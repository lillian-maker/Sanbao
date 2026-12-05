import type { KeyboardEvent } from 'react'

/** WAI-ARIA tabs keyboard for horizontal tablists: ArrowLeft/ArrowRight move with wrap,
 *  Home/End jump to the ends, focus follows selection. Callers keep their own roving tabIndex. */
export function handleTablistKeyDown(event: KeyboardEvent<HTMLElement>): void {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
  const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]:not([disabled])'))
  if (tabs.length === 0) return
  const current = tabs.indexOf(document.activeElement as HTMLElement)
  const next = event.key === 'Home'
    ? 0
    : event.key === 'End'
      ? tabs.length - 1
      : current === -1
        ? 0
        : (current + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length
  event.preventDefault()
  tabs[next]?.focus()
  tabs[next]?.click()
}
