/**
 * S047–S053 / ADR-0464 follow-up: the file-drop inbox provider — the first REAL adapter.
 *
 * Platform HTTP adapters (Feishu/WeCom) are blocked on a secret-resolution seam the
 * write-only credentials bridge deliberately does not have; until that decision lands,
 * the honest provider is the filesystem: the user drops one JSON file per inbound
 * message into `$SAGE_ROOT/inbox/drop/<channelId>/`. Every poll reads the directory;
 * dedupe on (channelId, externalId) in the message store makes re-reads free, so files
 * may stay in place — the user deletes them when done.
 *
 * File grammar (one message per `.json` file, UTF-8):
 *   { "externalId": "...", "senderName": "...", "text": "...", "receivedAt": "ISO-8601?" }
 * Field bounds mirror `message-record` exactly, so anything this provider accepts the
 * store accepts. A malformed file fails the whole fetch with the named
 * `inbox-drop-file-invalid` — one bad drop must surface as the channel's lastError,
 * not vanish into a partial ingest the user cannot see.
 *
 * This provider is NOT wired as the poller's default: channel records carry no `source`
 * field yet, so wiring it would change every channel's observable lastError semantics.
 * It ships tested and ready for the channel-source contract decision.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import type { InboxChannelRecord } from './inbox-channel-store.js'
import type { InboxInboundMessage, InboxPollFetch, InboxPollProvider } from './inbox-poller.js'

export const INBOX_DROP_DIRNAME = 'drop'

const SAFE_EXTERNAL_ID = /^[A-Za-z0-9][A-Za-z0-9:._/-]{0,255}$/u
const MAX_NAME = 120
const MAX_TEXT = 2000

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function parseDropFile(raw: string): InboxInboundMessage | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (!isRecord(parsed)) return null
  const { externalId, senderName, text, receivedAt } = parsed
  if (typeof externalId !== 'string' || !SAFE_EXTERNAL_ID.test(externalId)) return null
  if (typeof senderName !== 'string' || senderName.trim() === '' || senderName.length > MAX_NAME) return null
  if (typeof text !== 'string' || text.length > MAX_TEXT) return null
  if (receivedAt !== undefined && (typeof receivedAt !== 'string' || Number.isNaN(Date.parse(receivedAt)))) return null
  return {
    externalId,
    senderName: senderName.trim(),
    text,
    ...(receivedAt === undefined ? {} : { receivedAt }),
  }
}

export function inboxDropDir(root: string, channelId: string): string {
  return join(root, 'inbox', INBOX_DROP_DIRNAME, channelId)
}

export function createInboxFileDropProvider(deps: { readonly root: string }): InboxPollProvider {
  return async ({ channel }: { readonly channel: InboxChannelRecord; readonly credentialsRef: string }): Promise<InboxPollFetch> => {
    const dir = inboxDropDir(deps.root, channel.channelId)
    let names: string[]
    try {
      names = readdirSync(dir).filter((name) => name.endsWith('.json')).sort()
    } catch {
      // An absent drop directory is an honest empty inbox for this channel, not an error —
      // the user creates it by dropping the first file.
      return { state: 'fetched', messages: [] }
    }
    const messages: InboxInboundMessage[] = []
    for (const name of names) {
      let raw: string
      try {
        raw = readFileSync(join(dir, name), 'utf8')
      } catch {
        return { state: 'unavailable', code: 'inbox-drop-file-invalid' }
      }
      const message = parseDropFile(raw)
      if (message === null) return { state: 'unavailable', code: 'inbox-drop-file-invalid' }
      messages.push(message)
    }
    return { state: 'fetched', messages }
  }
}
