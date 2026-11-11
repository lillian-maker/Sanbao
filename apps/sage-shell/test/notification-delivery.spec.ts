import { describe, expect, it } from 'vitest'

import {
  NOTIFICATION_DEFAULTS,
  readGeneralSettingsValues,
  readNotificationSettingsValues,
  readOnboardingSettingsValues,
  readShortcutSettingsValues,
  readUsageThresholdValues,
  readVoiceSettingsValues,
  type NotificationCategory,
  type NotificationRecord,
  type NotificationSettingsValues,
  type NotificationStatus,
  type NotificationWriteOutcome,
  type NotificationWriteRequest,
} from '../src/appservice/contracts.js'
import { createNotificationDelivery } from '../src/main/notification-delivery.js'
import type { SettingsSnapshot } from '../src/main/settings.js'

const families = (notifications: Partial<NotificationSettingsValues>) => ({
  voice: readVoiceSettingsValues(null),
  general: readGeneralSettingsValues(null),
  shortcuts: readShortcutSettingsValues(null),
  usage: readUsageThresholdValues(null),
  onboarding: readOnboardingSettingsValues(null),
  notifications: readNotificationSettingsValues({ ...NOTIFICATION_DEFAULTS, ...notifications }),
})

const snapshot = (notifications: Partial<NotificationSettingsValues> = {}): SettingsSnapshot => ({
  families: families(notifications),
  savedAt: '2026-11-12T00:00:00.000Z',
  readState: 'read',
  code: null,
})

interface Harness {
  readonly writes: NotificationWriteRequest[]
  readonly pushed: { title: string, body: string }[]
  readonly badges: number[]
  readonly items: NotificationRecord[]
  readonly deliver: (input: { category: NotificationCategory, kind: 'task' | 'service' | 'system', title: string, body: string }) => void
  readonly refreshBadge: () => void
  readonly setPrefs: (next: Partial<NotificationSettingsValues>) => void
}

function harness(initial: Partial<NotificationSettingsValues> = {}, items: readonly NotificationRecord[] = [], at = new Date('2026-11-12T12:00:00')): Harness {
  const writes: NotificationWriteRequest[] = []
  const pushed: { title: string, body: string }[] = []
  const badges: number[] = []
  const state = { prefs: initial, items: [...items] }
  let seq = 0
  const status = (): NotificationStatus => ({ state: 'read', items: state.items, unread: state.items.filter((i) => i.readAt === null).length })
  const write = (request: NotificationWriteRequest): NotificationWriteOutcome => {
    writes.push(request)
    if (request.operation === 'record') {
      const record: NotificationRecord = {
        notificationId: `n-${String(++seq)}`,
        kind: request.kind,
        title: request.title,
        body: request.body,
        readAt: null,
        createdAt: at.toISOString(),
        ...(request.category === undefined ? {} : { category: request.category }),
      }
      state.items.push(record)
      return { state: 'saved', record, changed: 1 }
    }
    return { state: 'saved', record: null, changed: 0 }
  }
  const delivery = createNotificationDelivery({
    record: write,
    snapshot: status,
    settings: () => snapshot(state.prefs),
    push: (title, body) => { pushed.push({ title, body }) },
    setBadge: (count) => { badges.push(count) },
    now: () => at,
  })
  return {
    writes, pushed, badges,
    get items() { return state.items },
    deliver: delivery.deliver,
    refreshBadge: delivery.refreshBadge,
    setPrefs: (next) => { state.prefs = { ...state.prefs, ...next } },
  }
}

const billingEvent = { category: 'billing' as const, kind: 'service' as const, title: '账单估算已生成', body: '2026-11 · CNY 12.5' }

describe('notification delivery', () => {
  it('writes the in-app ledger record under defaults and never pushes', () => {
    const h = harness()
    h.deliver(billingEvent)
    expect(h.writes).toHaveLength(1)
    expect(h.writes[0]).toMatchObject({ operation: 'record', category: 'billing', kind: 'service' })
    expect(h.pushed).toHaveLength(0)
    expect(h.items[0]?.category).toBe('billing')
  })

  it('fires the OS push only when the matrix push key is on', () => {
    const h = harness({ billingPush: true })
    h.deliver(billingEvent)
    expect(h.pushed).toEqual([{ title: '账单估算已生成', body: '2026-11 · CNY 12.5' }])
  })

  it('suppresses push inside the DND window but still records in-app', () => {
    const h = harness({ billingPush: true, dndEnabled: true, dndStart: '09:00', dndEnd: '17:00' }, [], new Date('2026-11-12T12:00:00'))
    h.deliver(billingEvent)
    expect(h.pushed).toHaveLength(0)
    expect(h.writes).toHaveLength(1)
  })

  it('lets the needsAction push through the DND window per the pane copy', () => {
    const h = harness({ needsActionPush: true, dndEnabled: true, dndStart: '09:00', dndEnd: '17:00' }, [], new Date('2026-11-12T12:00:00'))
    h.deliver({ category: 'needsAction', kind: 'task', title: '需要处理', body: '有一条待确认' })
    expect(h.pushed).toEqual([{ title: '需要处理', body: '有一条待确认' }])
  })

  it('honours a DND window that wraps midnight', () => {
    const night = harness({ billingPush: true, dndEnabled: true, dndStart: '22:00', dndEnd: '08:00' }, [], new Date('2026-11-12T23:30:00'))
    night.deliver(billingEvent)
    expect(night.pushed).toHaveLength(0)
    const noon = harness({ billingPush: true, dndEnabled: true, dndStart: '22:00', dndEnd: '08:00' }, [], new Date('2026-11-12T12:00:00'))
    noon.deliver(billingEvent)
    expect(noon.pushed).toHaveLength(1)
  })

  it('skips the ledger write when the in-app key is off but still pushes', () => {
    const h = harness({ billingInApp: false, billingPush: true })
    h.deliver(billingEvent)
    expect(h.writes).toHaveLength(0)
    expect(h.pushed).toHaveLength(1)
  })

  it('badges only unread needsAction records and clears when the pref is off', () => {
    const items: NotificationRecord[] = [
      { notificationId: 'a', kind: 'task', title: 't', body: 'b', readAt: null, createdAt: '2026-11-12T01:00:00.000Z', category: 'needsAction' },
      { notificationId: 'b', kind: 'task', title: 't', body: 'b', readAt: null, createdAt: '2026-11-12T02:00:00.000Z', category: 'billing' },
      { notificationId: 'c', kind: 'task', title: 't', body: 'b', readAt: '2026-11-12T03:00:00.000Z', createdAt: '2026-11-12T02:30:00.000Z', category: 'needsAction' },
      { notificationId: 'd', kind: 'task', title: 't', body: 'b', readAt: null, createdAt: '2026-11-12T02:45:00.000Z' },
    ]
    const h = harness({}, items)
    h.refreshBadge()
    expect(h.badges).toEqual([1])
    h.setPrefs({ badgeNeedsAction: false })
    h.refreshBadge()
    expect(h.badges).toEqual([1, 0])
  })

  it('leaves the badge untouched when the ledger is unavailable', () => {
    const badges: number[] = []
    const delivery = createNotificationDelivery({
      record: () => ({ state: 'unavailable', reason: 'notification-store-unavailable' }),
      snapshot: () => ({ state: 'unavailable', reason: 'notification-store-unavailable' }),
      settings: () => snapshot({}),
      setBadge: (count) => { badges.push(count) },
    })
    delivery.refreshBadge()
    expect(badges).toHaveLength(0)
  })

  it('delivers without a push or badge surface without failing', () => {
    const writes: NotificationWriteRequest[] = []
    const delivery = createNotificationDelivery({
      record: (request) => { writes.push(request); return { state: 'saved', record: null, changed: 1 } },
      snapshot: () => ({ state: 'read', items: [], unread: 0 }),
      settings: () => snapshot({ billingPush: true }),
    })
    expect(() => delivery.deliver(billingEvent)).not.toThrow()
    expect(writes).toHaveLength(1)
  })
})
