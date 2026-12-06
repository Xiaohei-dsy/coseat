import React from 'react'
import type { Bot } from '../../../../shared/bot-types'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import type { CoseatSocialConversation } from '../../../../shared/external-agents/coseat-social-types'
import type { ExternalAgentRecord } from '../../../../shared/external-agents/external-agent-types'
import { AddFriendDialog } from './AddFriendDialog'
import { CreateOrUpgradeCloudGroupDialog } from './CreateOrUpgradeCloudGroupDialog'
import { ReportAbuseDialog, type ReportAbuseTarget } from './ReportAbuseDialog'
import type { useCoseatSocial } from './use-coseat-social'

export function ImSocialModalsHost({
  social,
  bots,
  externalAgents,
  addFriendModal,
  cloudGroupModal,
  reportTarget,
  onCloseAddFriend,
  onCloseCloudGroup,
  onCloseReport,
  onSignInCloud,
  onOpenFriendDm,
  onCloudGroupCreated
}: {
  social: ReturnType<typeof useCoseatSocial>
  bots: readonly Bot[]
  externalAgents: readonly ExternalAgentRecord[]
  addFriendModal: { open: boolean; tab: 'search' | 'requests' | 'blocked' }
  cloudGroupModal: { open: boolean; upgradeFrom: BotGroup | null; initialFriendIds: string[] }
  reportTarget: ReportAbuseTarget | null
  onCloseAddFriend: () => void
  onCloseCloudGroup: () => void
  onCloseReport: () => void
  onSignInCloud: () => void
  onOpenFriendDm: (userId: string) => void
  onCloudGroupCreated: (conversation: CoseatSocialConversation) => void
}): React.JSX.Element {
  return (
    <>
      <AddFriendDialog
        open={addFriendModal.open}
        initialTab={addFriendModal.tab}
        signedIn={social.snapshot.signedIn}
        meId={social.snapshot.me?.id ?? null}
        friendRequests={social.snapshot.friendRequests}
        blockedUsers={social.snapshot.blockedUsers}
        onOpenChange={(open) => {
          if (!open) {
            onCloseAddFriend()
          }
        }}
        onSignIn={onSignInCloud}
        onLookupUser={social.lookupUser}
        onSendFriendRequest={social.sendFriendRequest}
        onRespondFriendRequest={social.respondFriendRequest}
        onUnblockUser={social.unblockUser}
        onOpenDmWithUser={onOpenFriendDm}
      />
      <CreateOrUpgradeCloudGroupDialog
        open={cloudGroupModal.open}
        upgradeFromLocalGroup={cloudGroupModal.upgradeFrom}
        initialFriendIds={cloudGroupModal.initialFriendIds}
        friends={social.snapshot.friends}
        bots={bots}
        externalAgents={externalAgents}
        onOpenChange={(open) => {
          if (!open) {
            onCloseCloudGroup()
          }
        }}
        onCreateGroup={social.createGroup}
        onCreated={onCloudGroupCreated}
      />
      <ReportAbuseDialog
        target={reportTarget}
        onOpenChange={(open) => {
          if (!open) {
            onCloseReport()
          }
        }}
        onSubmit={social.submitReport}
      />
    </>
  )
}
