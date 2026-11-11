import { useEffect, useState, type ReactNode } from 'react'

import type { NotificationSettingsValues } from '../../../appservice/contracts.js'
import type { SettingsController, SettingsControllerSnapshot } from './settings-controller.js'

/** S069 (Figma 设置·通知): the notification matrix, the do-not-disturb window and the dock badge.
 *  The notification center keeps every message — these controls only decide the extra reminders.
 *  Push and email columns persist as preferences; no delivery adapter is wired, so the pane says
 *  so instead of implying a message will actually leave the device. */

const MATRIX_ROWS: readonly {
  readonly key: 'needsAction' | 'taskDone' | 'mention' | 'billing'
  readonly label: string
  readonly note: string
}[] = [
  { key: 'needsAction', label: '需要我处理', note: '审批、待补充、待验收、邀请' },
  { key: 'taskDone', label: '任务完成', note: '我负责或参与的任务完成时' },
  { key: 'mention', label: '@ 与指派', note: '被 @ 或被指派时' },
  { key: 'billing', label: '账务', note: 'Credits 偏低、续费、支付结果' },
]

const CHANNELS = [
  { key: 'inApp', label: 'App 内提醒' },
  { key: 'push', label: '系统推送' },
  { key: 'email', label: '邮件' },
] as const

function cellKey(type: string, channel: string): keyof NotificationSettingsValues {
  return `${type}${channel === 'inApp' ? 'InApp' : channel === 'push' ? 'Push' : 'Email'}` as keyof NotificationSettingsValues
}

function matrixValue(values: NotificationSettingsValues, type: string, channel: string): boolean {
  return values[cellKey(type, channel)] as boolean
}

export function NotificationsPane({ settings }: { readonly settings?: SettingsController } = {}): ReactNode {
  const [snapshot, setSnapshot] = useState<SettingsControllerSnapshot | null>(settings?.snapshot() ?? null)
  const [readKind, setReadKind] = useState<'pending' | 'read' | 'unavailable'>(settings === undefined ? 'unavailable' : 'pending')
  const [saveNotice, setSaveNotice] = useState<string | null>(null)

  useEffect(() => {
    if (settings === undefined) return
    const unsubscribe = settings.subscribe((next) => {
      setSnapshot(next)
      setReadKind(next.read.kind === 'read' ? 'read' : 'unavailable')
    })
    void settings.refresh()
    return unsubscribe
  }, [settings])

  const values: NotificationSettingsValues | null =
    snapshot?.read.kind === 'read' ? snapshot.read.value.notifications : null
  const saving = snapshot?.saving ?? false
  const canSave = settings !== undefined && settings.saveNotifications !== undefined && values !== null && !saving

  const persist = (patch: Partial<NotificationSettingsValues>): void => {
    if (settings?.saveNotifications === undefined) {
      setSaveNotice('这个构建没有接线通知设置保存；改动只在当前窗口内有效。')
      return
    }
    void settings.saveNotifications(patch).then((result) => {
      setSaveNotice(result.outcome === 'saved' ? '已保存到本机设置' : '保存未生效：通知设置未通过校验')
    })
  }

  const headerNote = settings === undefined
    ? '通知中心始终保留全部消息；这里只控制是否额外提醒你。本机尚未接入保存。'
    : readKind === 'pending'
      ? '通知中心始终保留全部消息；这里只控制是否额外提醒你。正在读取本机设置…'
      : readKind === 'read'
        ? '通知中心始终保留全部消息；这里只控制是否额外提醒你。修改后保存在本设备。'
        : '通知中心始终保留全部消息；这里只控制是否额外提醒你。本机设置读取不可用。'

  return <section className="settings-observed settings-notifications" aria-label="通知">
    <header>
      <h2>通知</h2>
      <p>{headerNote}</p>
      {saveNotice !== null ? <p className="settings-observed-note" role="status">{saveNotice}</p> : null}
    </header>

    <section className="settings-observed-group" aria-label="通知方式">
      <h3>通知方式</h3>
      <table className="settings-notification-matrix">
        <thead>
          <tr>
            <th scope="col">类型</th>
            {CHANNELS.map((channel) => <th scope="col" key={channel.key}>{channel.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {MATRIX_ROWS.map((row) => (
            <tr key={row.key}>
              <th scope="row">
                {row.label}
                <small>{row.note}</small>
              </th>
              {CHANNELS.map((channel) => {
                const checked = values !== null && matrixValue(values, row.key, channel.key)
                return <td key={channel.key}>
                  <input
                    type="checkbox"
                    aria-label={`${row.label} · ${channel.label}`}
                    checked={checked}
                    disabled={!canSave}
                    onChange={(event) => persist({ [cellKey(row.key, channel.key)]: event.currentTarget.checked })}
                  />
                </td>
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="settings-observed-note">系统推送与邮件通道的投递尚未接入；开关先保存偏好，不会产生实际外发。</p>
    </section>

    <section className="settings-observed-group" aria-label="勿扰时段">
      <h3>勿扰时段</h3>
      <label className="settings-toggle-row">
        <input
          type="checkbox"
          aria-label="启用勿扰时段"
          checked={values?.dndEnabled ?? false}
          disabled={!canSave}
          onChange={(event) => persist({ dndEnabled: event.currentTarget.checked })}
        />
        <span>勿扰期间只保留“需要我处理”的系统推送</span>
      </label>
      <p className="settings-notification-window">
        {values?.dndStart ?? '22:00'} – {values?.dndEnd ?? '08:00'}
        {values !== null ? (
          <>
            {' '}<input type="time" aria-label="勿扰开始时间" value={values.dndStart} disabled={!canSave}
              onChange={(event) => persist({ dndStart: event.currentTarget.value })} />
            {' – '}
            <input type="time" aria-label="勿扰结束时间" value={values.dndEnd} disabled={!canSave}
              onChange={(event) => persist({ dndEnd: event.currentTarget.value })} />
          </>
        ) : null}
      </p>
    </section>

    <section className="settings-observed-group" aria-label="App 图标角标">
      <h3>App 图标角标</h3>
      <label className="settings-toggle-row">
        <input
          type="checkbox"
          aria-label="显示需要我处理的数量"
          checked={values?.badgeNeedsAction ?? false}
          disabled={!canSave}
          onChange={(event) => persist({ badgeNeedsAction: event.currentTarget.checked })}
        />
        <span>显示“需要我处理”的数量</span>
      </label>
    </section>
  </section>
}
