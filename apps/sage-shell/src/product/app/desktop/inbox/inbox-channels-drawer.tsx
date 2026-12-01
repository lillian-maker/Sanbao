import type { ReactNode } from 'react'

import { IconButton } from '../ui/button.js'
import { Modal } from '../ui/dialog.js'
import { InboxChannelsSection } from './inbox-channels-section.js'
import { InboxMessagesSection, type InboxMatterOption } from './inbox-messages-section.js'

export interface InboxChannelsDrawerProps {
  readonly open: boolean
  readonly onClose: () => void
  readonly matters?: readonly InboxMatterOption[]
  readonly messagesSlot?: ReactNode
  readonly channelsSlot?: ReactNode
}

/** SUI-03 (ADR-0589): hosts channel setup and inbound-message triage inside a focus-trapped drawer. */
export function InboxChannelsDrawer({
  open,
  onClose,
  matters = [],
  messagesSlot,
  channelsSlot,
}: InboxChannelsDrawerProps): ReactNode {
  if (!open) return null

  return (
    <Modal
      label="收件渠道接入"
      className="inbox-channels-drawer"
      onClose={onClose}
      closeOnEsc={true}
      closeOnBackdrop={true}
      restoreFocus={true}
    >
      <div className="inbox-channels-drawer-head">
        <h2>渠道接入与外部消息</h2>
        <IconButton icon="close" label="关闭渠道接入" onClick={onClose} />
      </div>
      <div className="inbox-channels-drawer-body">
        {messagesSlot ?? <InboxMessagesSection matters={matters} />}
        {channelsSlot ?? <InboxChannelsSection />}
      </div>
    </Modal>
  )
}
