import { ownBotHost } from '@/lib/bot-hosts'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type {
  CoseatCollabLocalProjectLink,
  CoseatSocialAccessPolicy,
  CoseatSocialAttachmentRef,
  CoseatSocialConversation,
  CoseatSocialDelegation,
  CoseatSocialDelegationPolicy,
  CoseatSocialGroupFile,
  CoseatSocialMessage,
  CoseatSocialSnapshot,
  CoseatSocialTopic,
  CoseatUserLookupResult
} from '../../../../shared/external-agents/coseat-social-types'

export async function callSocialRpc<T>(method: string, params?: unknown): Promise<T> {
  return callRuntimeRpc<T>(ownBotHost().target, method, params)
}

export const coseatSocialApi = {
  snapshot: () =>
    callSocialRpc<{ snapshot: CoseatSocialSnapshot }>('bots.external.social.snapshot'),
  sync: () => callSocialRpc<{ snapshot: CoseatSocialSnapshot }>('bots.external.social.sync'),
  lookupUser: async (query: string) =>
    (
      await callSocialRpc<{ result: CoseatUserLookupResult }>('bots.external.social.lookupUser', {
        query
      })
    ).result,
  sendFriendRequest: (targetUserId: string, message?: string) =>
    callSocialRpc<{ snapshot: CoseatSocialSnapshot }>('bots.external.social.sendFriendRequest', {
      targetUserId,
      message
    }),
  respondFriendRequest: (requestId: string, action: 'accept' | 'reject') =>
    callSocialRpc<{
      dmConversation: CoseatSocialConversation | null
      snapshot: CoseatSocialSnapshot
    }>('bots.external.social.respondFriendRequest', { requestId, action }),
  removeFriend: (targetUserId: string) =>
    callSocialRpc<{ snapshot: CoseatSocialSnapshot }>('bots.external.social.removeFriend', {
      targetUserId
    }),
  blockUser: (targetUserId: string) =>
    callSocialRpc<{ snapshot: CoseatSocialSnapshot }>('bots.external.social.blockUser', {
      targetUserId
    }),
  unblockUser: (targetUserId: string) =>
    callSocialRpc<{ snapshot: CoseatSocialSnapshot }>('bots.external.social.unblockUser', {
      targetUserId
    }),
  createGroup: (input: {
    name: string
    memberUserIds: string[]
    assistants?: {
      sourceKind: 'local' | 'external'
      localSourceId: string
      displayName: string
      avatarUrl?: string | null
      agentType?: string
      policy?: CoseatSocialAccessPolicy
    }[]
    upgradeFromLocalGroupId?: string
    lastLocalSequence?: number
  }) =>
    callSocialRpc<{
      conversation: CoseatSocialConversation
      snapshot: CoseatSocialSnapshot
    }>('bots.external.social.createGroup', input),
  renameGroup: (conversationId: string, name: string) =>
    callSocialRpc<{
      conversation: CoseatSocialConversation
      snapshot: CoseatSocialSnapshot
    }>('bots.external.social.renameGroup', { conversationId, name }),
  inviteMembers: (conversationId: string, memberUserIds: string[]) =>
    callSocialRpc<{
      conversation: CoseatSocialConversation
      snapshot: CoseatSocialSnapshot
    }>('bots.external.social.inviteMembers', { conversationId, memberUserIds }),
  removeMember: (conversationId: string, userId: string) =>
    callSocialRpc<{ snapshot: CoseatSocialSnapshot }>('bots.external.social.removeMember', {
      conversationId,
      userId
    }),
  disbandGroup: (conversationId: string) =>
    callSocialRpc<{ snapshot: CoseatSocialSnapshot }>('bots.external.social.disbandGroup', {
      conversationId
    }),
  addAssistant: (
    conversationId: string,
    assistant: {
      sourceKind: 'local' | 'external'
      localSourceId: string
      displayName: string
      avatarUrl?: string | null
      agentType?: string
      policy?: CoseatSocialAccessPolicy
      remoteDirectEnabled?: boolean
    }
  ) =>
    callSocialRpc<{ snapshot: CoseatSocialSnapshot }>('bots.external.social.addAssistant', {
      conversationId,
      assistant
    }),
  updateAssistantPolicy: (input: {
    conversationId: string
    assistantId: string
    policy: CoseatSocialAccessPolicy
    delegationPolicy?: CoseatSocialDelegationPolicy
    roleSummary?: string
    customWorkspacePath?: string | null
    remoteDirectEnabled?: boolean
  }) =>
    callSocialRpc<{ snapshot: CoseatSocialSnapshot }>(
      'bots.external.social.updateAssistantPolicy',
      input
    ),
  removeAssistant: (conversationId: string, assistantId: string) =>
    callSocialRpc<{ snapshot: CoseatSocialSnapshot }>('bots.external.social.removeAssistant', {
      conversationId,
      assistantId
    }),
  listMessages: async (conversationId: string, afterSeq = 0, topicId?: string | null) =>
    (
      await callSocialRpc<{ messages: CoseatSocialMessage[] }>(
        'bots.external.social.listMessages',
        {
          conversationId,
          afterSeq,
          limit: 200,
          ...(topicId !== undefined ? { topicId } : {})
        }
      )
    ).messages,
  sendMessage: async (input: {
    conversationId: string
    topicId?: string | null
    clientMessageId?: string
    contentMd?: string
    replyToMessageId?: string | null
    mentions?: string[]
    attachmentIds?: string[]
  }) =>
    (
      await callSocialRpc<{ message: CoseatSocialMessage }>(
        'bots.external.social.sendMessage',
        input
      )
    ).message,
  markRead: async (
    conversationId: string,
    lastReadSeq: number,
    topicId?: string | null
  ): Promise<void> => {
    await callSocialRpc('bots.external.social.markRead', {
      conversationId,
      lastReadSeq,
      ...(topicId !== undefined ? { topicId } : {})
    }).catch(() => undefined)
  },
  uploadImage: async (input: {
    conversationId: string
    topicId?: string | null
    fileName: string
    mimeType: string
    base64Data: string
    width?: number | null
    height?: number | null
  }) =>
    (
      await callSocialRpc<{ attachment: CoseatSocialAttachmentRef }>(
        'bots.external.social.uploadImage',
        input
      )
    ).attachment,
  createTopic: (conversationId: string, title: string) =>
    callSocialRpc<{ topic: CoseatSocialTopic; snapshot: CoseatSocialSnapshot }>(
      'bots.external.social.createTopic',
      { conversationId, title }
    ),
  renameTopic: (conversationId: string, topicId: string, title: string) =>
    callSocialRpc<{ topic: CoseatSocialTopic; snapshot: CoseatSocialSnapshot }>(
      'bots.external.social.renameTopic',
      { conversationId, topicId, title }
    ),
  deleteTopic: (conversationId: string, topicId: string) =>
    callSocialRpc<{ deleted: boolean; snapshot: CoseatSocialSnapshot }>(
      'bots.external.social.deleteTopic',
      { conversationId, topicId }
    ),
  listFiles: async (conversationId: string) =>
    (
      await callSocialRpc<{ files: CoseatSocialGroupFile[] }>('bots.external.social.listFiles', {
        conversationId
      })
    ).files,
  uploadGroupFile: async (input: {
    conversationId: string
    fileName: string
    mimeType: string
    base64Data: string
  }) =>
    (
      await callSocialRpc<{ file: CoseatSocialGroupFile }>(
        'bots.external.social.uploadGroupFile',
        input
      )
    ).file,
  deleteGroupFile: async (conversationId: string, attachmentId: string) =>
    (
      await callSocialRpc<{ deleted: boolean }>('bots.external.social.deleteGroupFile', {
        conversationId,
        attachmentId
      })
    ).deleted,
  setLocalProject: (input: {
    conversationId: string
    folderPath: string | null
    allowOwnerAssistants?: boolean
  }) =>
    callSocialRpc<{ link: CoseatCollabLocalProjectLink | null; snapshot: CoseatSocialSnapshot }>(
      'bots.external.social.setLocalProject',
      input
    ),
  toggleReaction: async (conversationId: string, messageId: string, emoji: string) =>
    (
      await callSocialRpc<{ reactions: { emoji: string; userIds: string[] }[] }>(
        'bots.external.social.toggleReaction',
        { conversationId, messageId, emoji }
      )
    ).reactions,
  getAttachment: (attachmentId: string) =>
    callSocialRpc<{ dataUrl: string; mimeType: string }>('bots.external.social.getAttachment', {
      attachmentId
    }),
  decideApproval: (approvalId: string, decision: 'approve' | 'reject') =>
    callSocialRpc<{ ok: boolean; snapshot: CoseatSocialSnapshot }>(
      'bots.external.social.decideApproval',
      { approvalId, decision }
    ),
  cancelDelegation: (conversationId: string, delegationId: string) =>
    callSocialRpc<{ cancelled: CoseatSocialDelegation[]; snapshot: CoseatSocialSnapshot }>(
      'bots.external.social.cancelDelegation',
      { conversationId, delegationId }
    ),
  submitReport: (input: {
    targetType: 'user' | 'group' | 'message'
    targetId: string
    conversationId?: string | null
    reasonCode: 'spam' | 'harassment' | 'illegal_content' | 'security_abuse' | 'other'
    detail?: string
  }) => callSocialRpc<{ reportId: string }>('bots.external.social.submitReport', input)
}
