import React from 'react'
import type { Bot } from '../../../shared/bot-types'
import type { BotGroup } from '../../../shared/bots/bot-group'
import type {
  CoseatSocialConversation,
  CoseatSocialPeer
} from '../../../shared/external-agents/coseat-social-types'
import type { ExternalAgentRecord } from '../../../shared/external-agents/external-agent-types'
import type { AssistantHubTab } from './AssistantHubDialog'
import { ImGroupEditorDialog } from './ImGroupEditorDialog'
import { ImGuestSignInGateDialog } from './ImGuestSignInGateDialog'
import type { UnifiedCloudGroupCreateFn } from './social/ImGroupEditorFriendsSection'
import type { ImGroupEditorState } from './use-im-group-editor-gate'

export function ImGroupModalsHost({
  groupEditor,
  guestGroupGateOpen,
  eligibleLocalGroupCount,
  bots,
  externalAgents,
  friends,
  onCloseGroupEditor,
  onSavedGroup,
  onCreateCloudGroup,
  onCloudGroupCreated,
  onOpenAssistantHub,
  onCloseGuestGroupGate,
  onGuestGateSignedIn
}: {
  groupEditor: ImGroupEditorState
  guestGroupGateOpen: boolean
  eligibleLocalGroupCount: number
  bots: readonly Bot[]
  externalAgents: readonly ExternalAgentRecord[]
  friends: readonly CoseatSocialPeer[]
  onCloseGroupEditor: () => void
  onSavedGroup: (group: BotGroup) => void
  onCreateCloudGroup?: UnifiedCloudGroupCreateFn
  onCloudGroupCreated: (conv: CoseatSocialConversation) => void
  onOpenAssistantHub: (tab: AssistantHubTab) => void
  onCloseGuestGroupGate: () => void
  onGuestGateSignedIn: () => void
}): React.JSX.Element {
  return (
    <>
      {groupEditor !== null ? (
        <ImGroupEditorDialog
          key={groupEditor.mode === 'edit' ? `edit:${groupEditor.group.id}` : 'create'}
          open={true}
          group={groupEditor.mode === 'edit' ? groupEditor.group : undefined}
          bots={bots}
          externalAgents={externalAgents}
          friends={friends}
          initialLocalBotIds={
            groupEditor.mode === 'create' ? groupEditor.initialMembers?.localBotIds : undefined
          }
          initialRemoteBotKeys={
            groupEditor.mode === 'create' ? groupEditor.initialMembers?.remoteBotKeys : undefined
          }
          initialExternalIds={
            groupEditor.mode === 'create' ? groupEditor.initialMembers?.externalIds : undefined
          }
          onOpenChange={(open) => {
            if (!open) {
              onCloseGroupEditor()
            }
          }}
          onSaved={onSavedGroup}
          onCreateCloudGroup={onCreateCloudGroup}
          onCloudGroupCreated={onCloudGroupCreated}
          onOpenAssistantHub={onOpenAssistantHub}
        />
      ) : null}
      <ImGuestSignInGateDialog
        open={guestGroupGateOpen}
        currentGroupCount={eligibleLocalGroupCount}
        onOpenChange={(open) => {
          if (!open) {
            onCloseGuestGroupGate()
          }
        }}
        onSignedIn={onGuestGateSignedIn}
      />
    </>
  )
}
