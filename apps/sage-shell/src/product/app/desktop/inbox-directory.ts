/** Renderer-side contract for the inbox-channel route (`/.sage/inbox/channels`,
 *  Figma S051/S052, DB-5). The wire shapes mirror `src/main/inbox-channel-store.ts`
 *  records; main owns persistence, this module owns only the read/write side the
 *  收件 page consumes. credentialsRef is a credential NAME — values never cross. */

import type { InboxChannelStatus, InboxChannelType } from '../../../appservice/contracts.js'

export type { InboxChannelStatus, InboxChannelType } from '../../../appservice/contracts.js'

export interface InboxChannelEntry {
  readonly channelId: string
  readonly type: InboxChannelType
  readonly name: string
  readonly credentialsRef: string | null
  readonly wakePolicy: { readonly mode: 'poll' | 'webhook', readonly intervalSec: number }
  readonly status: InboxChannelStatus
  readonly lastPollAt: string | null
  readonly lastError: string | null
  readonly createdAt: string
  readonly updatedAt: string
}

export type InboxChannelsReadResult =
  | { readonly state: 'read', readonly channels: readonly InboxChannelEntry[], readonly capturedAt?: string }
  | { readonly state: 'unavailable', readonly code?: string }

export const INBOX_CHANNEL_TYPE_LABELS: Readonly<Record<InboxChannelType, string>> = {
  feishu: '飞书',
  wecom: '企业微信',
}

export const INBOX_CHANNEL_STATUS_LABELS: Readonly<Record<InboxChannelStatus, string>> = {
  active: '运行中',
  paused: '已暂停',
  error: '异常',
}

export async function fetchInboxChannels(): Promise<InboxChannelsReadResult> {
  try {
    const response = await fetch('/.sage/inbox/channels')
    const body = await response.json() as { state?: string, code?: string, channels?: unknown } & Record<string, unknown>
    return body.state === 'read' && Array.isArray(body.channels)
      ? { state: 'read', channels: body.channels as readonly InboxChannelEntry[], ...(typeof body.capturedAt === 'string' ? { capturedAt: body.capturedAt } : {}) }
      : { state: 'unavailable', ...(typeof body.code === 'string' ? { code: body.code } : {}) }
  } catch {
    return { state: 'unavailable' }
  }
}

export async function postInboxChannel(body: Record<string, unknown>): Promise<{ readonly state: string, readonly id?: string, readonly code?: string, readonly message?: string }> {
  const response = await fetch('/.sage/inbox/channels', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  return await response.json() as { state: string, id?: string, code?: string, message?: string }
}
