import React from 'react'
import type { Bot } from '../../../../shared/bot-types'
import type { CoseatSocialConversation } from '../../../../shared/external-agents/coseat-social-types'
import type { ExternalAgentRecord } from '../../../../shared/external-agents/external-agent-types'
import { CloudConversationStage } from './CloudConversationStage'
import { CloudGroupInspector } from './CloudGroupInspector'
import type { ReportAbuseTarget } from './ReportAbuseDialog'
import type { useCoseatSocial } from './use-coseat-social'

function resolveEffectiveTopicId(
  conversation: CoseatSocialConversation,
  requestedTopicId: string | null | undefined
): string | null {
  if (!requestedTopicId || conversation.kind !== 'collab_group') {
    return null
  }
  return (conversation.topics ?? []).some((t) => t.id === requestedTopicId)
    ? requestedTopicId
    : null
}

export function ImCloudStagePanel({
  conversation,
  social,
  bots,
  inspectorOpen,
  reserveWindowControls,
  onToggleInspector,
  onReportTarget
}: {
  conversation: CoseatSocialConversation
  social: ReturnType<typeof useCoseatSocial>
  bots: readonly Bot[]
  inspectorOpen: boolean
  reserveWindowControls: boolean
  onToggleInspector: () => void
  onReportTarget: (target: ReportAbuseTarget) => void
}): React.JSX.Element {
  const activeTopicId = resolveEffectiveTopicId(
    conversation,
    social.activeTopicByConvId[conversation.id]
  )

  return (
    <CloudConversationStage
      conversation={conversation}
      meId={social.snapshot.me?.id ?? null}
      bots={bots}
      connected={social.snapshot.connected}
      revision={social.snapshot.revision}
      activeTopicId={activeTopicId}
      inspectorOpen={inspectorOpen}
      reserveWindowControls={reserveWindowControls}
      pendingApprovals={social.snapshot.pendingApprovals}
      liveActivities={social.snapshot.liveActivities}
      onToggleInspector={onToggleInspector}
      onSelectTopic={(topicId) => social.setActiveTopic(conversation.id, topicId)}
      onCreateTopic={social.createTopic}
      onListMessages={social.listMessages}
      onSendMessage={social.sendMessage}
      onMarkRead={social.markRead}
      onUploadImage={social.uploadImage}
      onGetAttachment={social.getAttachment}
      onToggleReaction={social.toggleReaction}
      onDecideApproval={social.decideApproval}
      onCancelDelegation={social.cancelDelegation}
      onReportTarget={onReportTarget}
    />
  )
}

export function ImCloudInspectorPanel({
  conversation,
  social,
  bots,
  externalAgents,
  overlay,
  maxOverlayWidth,
  onClose,
  onCreateGroupWithFriend,
  onReportTarget
}: {
  conversation: CoseatSocialConversation
  social: ReturnType<typeof useCoseatSocial>
  bots: readonly Bot[]
  externalAgents: readonly ExternalAgentRecord[]
  overlay: boolean
  maxOverlayWidth?: number
  onClose: () => void
  onCreateGroupWithFriend: (friendId: string) => void
  onReportTarget: (target: ReportAbuseTarget) => void
}): React.JSX.Element {
  const activeTopicId = resolveEffectiveTopicId(
    conversation,
    social.activeTopicByConvId[conversation.id]
  )
  const localProjectLink =
    social.snapshot.localProjectLinks.find((link) => link.conversationId === conversation.id) ??
    null

  return (
    <CloudGroupInspector
      conversation={conversation}
      meId={social.snapshot.me?.id ?? null}
      revision={social.snapshot.revision}
      friends={social.snapshot.friends}
      bots={bots}
      externalAgents={externalAgents}
      assistantPolicies={social.snapshot.assistantPolicies}
      activeTopicId={activeTopicId}
      localProjectLink={localProjectLink}
      overlay={overlay}
      maxOverlayWidth={maxOverlayWidth}
      onClose={onClose}
      onSelectTopic={(topicId) => social.setActiveTopic(conversation.id, topicId)}
      onCreateTopic={social.createTopic}
      onRenameTopic={social.renameTopic}
      onDeleteTopic={social.deleteTopic}
      onListFiles={social.listFiles}
      onUploadFile={social.uploadGroupFile}
      onDeleteFile={social.deleteGroupFile}
      onGetAttachment={social.getAttachment}
      onSetLocalProject={social.setLocalProject}
      onRenameGroup={social.renameGroup}
      onInviteMembers={social.inviteMembers}
      onRemoveMember={social.removeMember}
      onDisbandGroup={social.disbandGroup}
      onAddAssistant={social.addAssistant}
      onUpdateAssistantPolicy={social.updateAssistantPolicy}
      onRemoveAssistant={social.removeAssistant}
      onRemoveFriend={social.removeFriend}
      onBlockUser={social.blockUser}
      onCreateGroupWithFriend={onCreateGroupWithFriend}
      onReportTarget={onReportTarget}
    />
  )
}
