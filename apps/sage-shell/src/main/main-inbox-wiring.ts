/** A13: the inbox poll assembly extracted from `index.ts` (line-count contract, Wave 146).
 *
 * The shipped provider is chosen per channel by `source`:
 * - `file` (the default) reads `$SAGE_ROOT/inbox/drop/<channelId>/*.json` — the first real
 *   source; the user drops one JSON file per inbound message.
 * - `platform` keeps the named `inbox-provider-not-wired` answer until a Feishu/WeCom HTTP
 *   adapter is approved; its credential gate stays in the poller.
 *
 * Scheduling, backoff, the message ledger and arrival delivery are the same for both.
 */
import type { InboxChannelType } from './inbox-channel-store.js'
import { mutateInboxChannels, readInboxChannels } from './inbox-channel-store.js'
import { createInboxArrivalDelivery } from './inbox-delivery.js'
import { mutateInboxMessages } from './inbox-message-store.js'
import { createInboxFileDropProvider } from './inbox-provider-file.js'
import {
  createInboxPoller,
  unavailableInboxPollProvider,
  type InboxCredentialPresence,
  type InboxPollProvider,
} from './inbox-poller.js'

export interface InboxWiringDeps {
  readonly root: string
  readonly credentialPresence: (name: string) => Promise<InboxCredentialPresence>
  readonly deliver: (input: {
    readonly category: 'needsAction'
    readonly kind: 'task'
    readonly title: string
    readonly body: string
  }) => void
  readonly messageDeps: {
    readonly knownChannel: (channelId: string) => InboxChannelType | null
    readonly knownMatter: (matterRef: string) => boolean
  }
  /** Test seam: the poller's clock. Production passes nothing and uses Date.now. */
  readonly now?: () => number
}

export function createInboxWiring(deps: InboxWiringDeps) {
  const fileProvider = createInboxFileDropProvider({ root: deps.root })
  const provider: InboxPollProvider = async (input) =>
    input.channel.source === 'file' ? fileProvider(input) : unavailableInboxPollProvider(input)
  return createInboxPoller({
    channels: () => readInboxChannels(deps.root),
    credentialPresence: deps.credentialPresence,
    provider,
    recordPoll: (channelId, ok, error) => {
      mutateInboxChannels(deps.root, { kind: 'channel-poll-record', channelId, ok, ...(error === undefined ? {} : { error }) })
    },
    recordMessage: (channel, message) => {
      const outcome = mutateInboxMessages(deps.root, {
        kind: 'message-record',
        channelId: channel.channelId,
        channelType: channel.type,
        externalId: message.externalId,
        senderName: message.senderName,
        text: message.text,
        ...(message.receivedAt === undefined ? {} : { receivedAt: message.receivedAt }),
      }, deps.messageDeps)
      return outcome.state === 'saved' && outcome.deduplicated !== true
    },
    deliverArrival: createInboxArrivalDelivery({ deliver: deps.deliver }),
    ...(deps.now === undefined ? {} : { now: deps.now }),
  })
}
