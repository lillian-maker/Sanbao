/** A13: the inbox poll assembly extracted from `index.ts` (line-count contract, Wave 146).
 *
 * The shipped provider is chosen per channel by `source`:
 * - `file` (the default) reads `$SAGE_ROOT/inbox/drop/<channelId>/*.json` — the first real
 *   source; the user drops one JSON file per inbound message.
 * - `platform` runs the ADR-0515 adapter: `feishu` polls the chat history API through the
 *   scoped `credentials/resolve` seam; `wecom` stays the named `inbox-provider-not-wired`
 *   (no honest poll API exists for self-built apps).
 *
 * Scheduling, backoff, the message ledger and arrival delivery are the same for both.
 */
import type { InboxChannelType } from './inbox/inbox-channel-store.js'
import { mutateInboxChannels, readInboxChannels } from './inbox/inbox-channel-store.js'
import { createInboxArrivalDelivery } from './inbox/inbox-delivery.js'
import { mutateInboxMessages } from './inbox/inbox-message-store.js'
import { createInboxFileDropProvider } from './inbox/inbox-provider-file.js'
import { createInboxPlatformProvider } from './inbox/inbox-provider-platform.js'
import type { CredentialResolveOutcome } from './authority/instance-credential.js'
import {
  createInboxPoller,
  type InboxCredentialPresence,
  type InboxPollProvider,
} from './inbox/inbox-poller.js'

export interface InboxWiringDeps {
  readonly root: string
  readonly credentialPresence: (name: string) => Promise<InboxCredentialPresence>
  /** ADR-0515: resolves a platform credential VALUE for the provider call frame only —
   *  the poller and channel records never see it. */
  readonly resolveCredential: (name: string) => Promise<CredentialResolveOutcome>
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
  const platformProvider = createInboxPlatformProvider({ resolveCredential: deps.resolveCredential })
  const provider: InboxPollProvider = async (input) =>
    input.channel.source === 'file' ? fileProvider(input) : platformProvider(input)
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
